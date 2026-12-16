/**
 * Le Carnet du Baron (shared/passe.ts) : la piste de 50 paliers, la voie gratuite et la voie Prestige, les défis de la
 * semaine et ce qui rapporte des points. Tout est compté et versé par le serveur ; l'écran ne fait que montrer et
 * demander.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { formatDollars, type VueCasino } from '../../shared/casino';
import { texteContrat } from '../../shared/contrats';
import { CADRES_PASSE, PALIERS_PASSE, PLAFOND_JEU_JOUR, POINTS_BONUS, POINTS_CONTRAT, POINTS_DEFI, POINTS_GROS_COUP, POINTS_PALIER, POINTS_TOUS_CONTRATS, PRIX_PRESTIGE, type ObjetPasse, type VuePasse, type Voie } from '../../shared/passe';
import { tenue as tenueDe } from '../../shared/tailleur';
import type { Appel } from './App';
import { dollarsCourt } from './casinoOutils';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './passe.css';

const IMG = (n: string) => `/cartes/${n}.webp`;
const IMAGES_COFFRE = { bronze: 'passe-coffre-bronze', or: 'passe-coffre-or', bonus: 'passe-cadeau' } as const;

/** L'image et le libellé court d'une récompense. */
function Objet({ o, petit }: { o: ObjetPasse; petit?: boolean }) {
  let image: string | null = null;
  let texte = '';
  let titre = '';
  if (o.type === 'dollars') {
    image = 'bq-dollars-liasse';
    texte = dollarsCourt(o.n);
    titre = tr('Dollars', 'Dollars');
  } else if (o.type === 'rubis') {
    image = 'rubis-icone';
    texte = `${o.n}`;
    titre = tr('Rubis', 'Rubies');
  } else if (o.type === 'morceau') {
    image = 'icone-album';
    texte = o.n > 1 ? `×${o.n}` : '';
    titre = tr('Morceau d’album', 'Album piece');
  } else if (o.type === 'boost') {
    texte = `${o.minutes} min`;
    titre = tr('Boost des machines', 'Machine boost');
  } else if (o.type === 'cadre') {
    texte = tr('Cadre', 'Frame');
    titre = tr(`Cadre « ${tr(...(CADRES_PASSE[o.id] ?? [o.id, o.id]))} »`, `“${tr(...(CADRES_PASSE[o.id] ?? [o.id, o.id]))}” frame`);
  } else if (o.type === 'tenue') {
    image = `avatar-${o.n}`;
    const t = tenueDe(o.n);
    texte = tr('Tenue', 'Outfit');
    titre = t ? tr(...t.nom) : '';
  } else {
    image = IMAGES_COFFRE[o.sorte];
    titre = o.sorte === 'or' ? tr('Coffre d’or', 'Gold chest') : o.sorte === 'bonus' ? tr('Coffre bonus', 'Bonus chest') : tr('Coffre', 'Chest');
  }
  return (
    <span className={`ps-objet ${o.type} ${petit ? 'petit' : ''}`} title={titre}>
      {o.type === 'boost' ? (
        <i className="ps-boost" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M13.5 2.5 5 13.5h6l-1.5 8 9-11.5h-6.2z" />
          </svg>
        </i>
      ) : o.type === 'cadre' ? (
        <i className={`ps-cadre-apercu special-${o.id}`} aria-hidden="true" />
      ) : (
        image && <img src={IMG(image)} alt="" draggable={false} />
      )}
      {texte && !(petit && o.type === 'cadre') && <b>{texte}</b>}
    </span>
  );
}

function compteARebours(fin: number, maintenant: number) {
  const ms = Math.max(0, fin - maintenant);
  const j = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  return j > 0 ? tr(`${j} j ${h} h`, `${j}d ${h}h`) : tr(`${h} h ${Math.floor((ms % 3_600_000) / 60_000)} min`, `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m`);
}

export function EcranPasse({ appel, onVue, onFermer }: { appel: Appel; onVue: (v: VueCasino) => void; onFermer: () => void }) {
  const [v, setV] = useState<VuePasse | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [gain, setGain] = useState<{ objets: ObjetPasse[]; cle: number } | null>(null);
  const [achat, setAchat] = useState(false);
  const [maintenant, setMaintenant] = useState(Date.now());
  const piste = useRef<HTMLDivElement>(null);
  const place = useRef(false);

  useEffect(() => {
    void (async () => {
      const r = (await appel('casino_passe')) as { ok: boolean; passe?: VuePasse; erreur?: string };
      if (r.passe) setV(r.passe);
      else setErreur(r.erreur ?? tr('Le carnet ne répond pas.', 'The notebook is not responding.'));
    })();
    const m = window.setInterval(() => setMaintenant(Date.now()), 30_000);
    return () => window.clearInterval(m);
  }, [appel]);

  // À l'ouverture : la piste s'arrête sur le palier en cours.
  useEffect(() => {
    if (!v || place.current || !piste.current) return;
    place.current = true;
    const c = piste.current.querySelector<HTMLElement>(`[data-palier="${Math.max(1, Math.min(PALIERS_PASSE, v.palier + 1))}"]`);
    if (c) piste.current.scrollLeft = Math.max(0, c.offsetLeft - piste.current.clientWidth / 2 + c.clientWidth / 2);
  }, [v]);

  const agir = async (evt: string, data?: unknown) => {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    const r = (await appel(evt, data)) as { ok: boolean; erreur?: string; passe?: VuePasse; casino?: VueCasino; objets?: ObjetPasse[] };
    setOccupe(false);
    if (r.passe) setV(r.passe);
    if (r.casino) onVue(r.casino);
    if (!r.ok) return setErreur(r.erreur ?? tr('Action impossible.', 'Action not allowed.')), false;
    if (r.objets?.length) {
      setGain({ objets: r.objets, cle: Date.now() });
      jouerEffet('bw_multi');
    }
    return true;
  };

  const defis = useMemo(() => v?.defis ?? [], [v]);
  if (!v)
    return (
      <div className="ps-ecran" role="dialog" aria-label={tr('Le Carnet du Baron', 'The Baron’s Notebook')}>
        <div className="ps-fond" />
        <header className="ps-haut">
          <button type="button" className="ps-retour" onClick={onFermer} aria-label={tr('Retour', 'Back')}>
            ‹
          </button>
        </header>
        <p className="ps-attente">{erreur ?? tr('Ouverture du carnet…', 'Opening the notebook…')}</p>
      </div>
    );

  const dansPalier = v.palier >= PALIERS_PASSE ? (v.points - PALIERS_PASSE * POINTS_PALIER) % POINTS_BONUS : v.points - v.palier * POINTS_PALIER;
  const taillePalier = v.palier >= PALIERS_PASSE ? POINTS_BONUS : POINTS_PALIER;
  const bonusRestants = v.bonusDisponibles - v.bonus;
  const etat = (voie: Voie, k: number) => {
    const pris = (voie === 'libre' ? v.libre : v.prestigeReclames).includes(k);
    if (pris) return 'pris';
    if (k > v.palier) return 'loin';
    if (voie === 'prestige' && !v.prestige) return 'ferme';
    return 'pret';
  };

  return (
    <div className="ps-ecran" role="dialog" aria-label={tr('Le Carnet du Baron', 'The Baron’s Notebook')}>
      <div className="ps-fond" />
      <header className="ps-haut">
        <button type="button" className="ps-retour" onClick={onFermer} aria-label={tr('Retour', 'Back')}>
          ‹
        </button>
        <div className="ps-titre">
          <small>{tr('Le Carnet du Baron', 'The Baron’s Notebook')}</small>
          <strong>{tr(...v.saison.nom)}</strong>
        </div>
        <span className="ps-fin">
          <small>{tr('Fin dans', 'Ends in')}</small>
          {compteARebours(v.fin, maintenant)}
        </span>
        <span className="ps-rubis">
          <img src={IMG('rubis-icone')} alt={tr('Rubis', 'Rubies')} />
          {v.rubis}
        </span>
      </header>

      <section className="ps-bandeau" style={{ '--couverture': `url(/cartes/${v.saison.couverture}.webp)` } as CSSProperties}>
        <div className="ps-bandeau-texte">
          <span className="ps-palier">
            <small>{tr('Palier', 'Tier')}</small>
            <b>{v.palier}</b>
            <em>/ {PALIERS_PASSE}</em>
          </span>
          <span className="ps-jauge" aria-label={tr(`${dansPalier} points sur ${taillePalier}`, `${dansPalier} of ${taillePalier} points`)}>
            <i style={{ width: `${(dansPalier / taillePalier) * 100}%` }} />
            <small>
              {dansPalier.toLocaleString(tr('fr-FR', 'en-US'))} / {taillePalier.toLocaleString(tr('fr-FR', 'en-US'))}
            </small>
          </span>
          {v.prestige ? (
            <span className="ps-prestige-ok">
              <img src={IMG('passe-sceau')} alt="" />
              {tr('Voie Prestige', 'Prestige track')}
            </span>
          ) : (
            <button type="button" className="ps-prestige" onClick={() => setAchat(true)}>
              <img src={IMG('passe-sceau')} alt="" />
              <span>
                {tr('Voie Prestige', 'Prestige track')}
                <small>
                  {PRIX_PRESTIGE} <img src={IMG('rubis-icone')} alt={tr('rubis', 'rubies')} />
                </small>
              </span>
            </button>
          )}
        </div>
      </section>

      <section className="ps-piste-zone">
        <div className="ps-voies" aria-hidden="true">
          <span>{tr('Gratuit', 'Free')}</span>
          <span className="prestige">Prestige</span>
        </div>
        <div className="ps-piste" ref={piste}>
          {v.piste.map((p, i) => {
            const k = i + 1;
            const atteint = k <= v.palier;
            return (
              <div key={k} className={`ps-colonne ${atteint ? 'atteint' : ''} ${k === v.palier ? 'courant' : ''} ${k % 10 === 0 ? 'majeur' : ''}`} data-palier={k}>
                {(['libre', 'prestige'] as const).map((voie) => {
                  const e = etat(voie, k);
                  return (
                    <button
                      key={voie}
                      type="button"
                      className={`ps-case ${voie} ${e}`}
                      disabled={e !== 'pret' || occupe}
                      onClick={() => void agir('casino_passe_reclamer', { voie, palier: k })}
                      aria-label={tr(`Palier ${k}, voie ${voie === 'libre' ? 'gratuite' : 'Prestige'}`, `Tier ${k}, ${voie === 'libre' ? 'free' : 'Prestige'} track`)}
                    >
                      {(voie === 'libre' ? p.libre : p.prestige).map((o, j) => (
                        <Objet key={j} o={o} petit={(voie === 'libre' ? p.libre : p.prestige).length > 1} />
                      ))}
                      {e === 'pris' && <span className="ps-coche">✓</span>}
                      {e === 'ferme' && <span className="ps-verrou" aria-hidden="true" />}
                    </button>
                  );
                })}
                <span className="ps-numero">
                  {k === v.palier && <img className="ps-pion" src={IMG('passe-pion')} alt="" />}
                  <b>{k}</b>
                </span>
              </div>
            );
          })}
          <div className="ps-colonne bonus" data-palier={PALIERS_PASSE + 1}>
            <button type="button" className={`ps-case libre bonus ${bonusRestants > 0 ? 'pret' : 'loin'}`} disabled={bonusRestants <= 0 || occupe} onClick={() => void agir('casino_passe_reclamer', { voie: 'libre', palier: 0 })}>
              <Objet o={{ type: 'coffre', sorte: 'bonus' }} />
              {bonusRestants > 0 && <span className="ps-pastille">{bonusRestants}</span>}
            </button>
            <p className="ps-bonus-texte">{tr(`Après le palier 50 : un coffre bonus tous les ${POINTS_BONUS.toLocaleString('fr-FR')} points`, `After tier 50: a bonus chest every ${POINTS_BONUS.toLocaleString('en-US')} points`)}</p>
          </div>
        </div>
      </section>

      <section className="ps-bas">
        <div className="ps-defis">
          <h3>{tr('Défis de la semaine', 'Weekly challenges')}</h3>
          <ul>
            {defis.map((d) => (
              <li key={d.id} className={d.fait ? 'fait' : ''}>
                <span>{tr(...texteContrat(d, formatDollars))}</span>
                <i className="ps-defi-jauge">
                  <s style={{ width: `${Math.min(1, d.progres / d.cible) * 100}%` }} />
                </i>
                <em>{d.fait ? '✓' : `+${POINTS_DEFI.toLocaleString('fr-FR')}`}</em>
              </li>
            ))}
          </ul>
        </div>
        <div className="ps-points">
          <h3>{tr('Gagner des points', 'Earning points')}</h3>
          <ul>
            <li>
              <span>{tr('En jouant (aujourd’hui)', 'Playing (today)')}</span>
              <em>
                {v.jeuJour.toLocaleString('fr-FR')} / {PLAFOND_JEU_JOUR.toLocaleString('fr-FR')}
              </em>
            </li>
            <li>
              <span>{tr('Un contrat du jour', 'A daily contract')}</span>
              <em>+{POINTS_CONTRAT}</em>
            </li>
            <li>
              <span>{tr('Les 3 contrats du jour', 'All 3 daily contracts')}</span>
              <em>+{POINTS_TOUS_CONTRATS}</em>
            </li>
            <li>
              <span>{tr('Un gros coup de la semaine', 'A weekly big score')}</span>
              <em>+{POINTS_GROS_COUP.toLocaleString('fr-FR')}</em>
            </li>
            <li>
              <span>{tr('Le jeu à l’affiche', 'The featured game')}</span>
              <em>×2</em>
            </li>
          </ul>
        </div>
        <button type="button" className="ps-tout principal" disabled={!v.aReclamer || occupe} onClick={() => void agir('casino_passe_reclamer', { tout: true })}>
          {v.aReclamer ? tr(`Tout réclamer (${v.aReclamer})`, `Claim all (${v.aReclamer})`) : tr('Rien à réclamer', 'Nothing to claim')}
        </button>
      </section>
      {erreur && <p className="ps-erreur">{erreur}</p>}

      {achat && (
        <div className="ps-voile" onClick={() => setAchat(false)}>
          <div className="ps-achat" onClick={(e) => e.stopPropagation()}>
            <img src={IMG('passe-sceau')} alt="" />
            <h3>{tr('La voie Prestige', 'The Prestige track')}</h3>
            <p>{tr(`Pour toute la saison « ${tr(...v.saison.nom)} » : 300 rubis rendus avant le palier 30, des boosts, des coffres d’or, un cadre d’avatar, et au palier 50 ${v.saison.tenue ? 'une tenue exclusive' : '100 rubis et un coffre d’or'}. Les paliers déjà franchis se réclament tout de suite.`, `For the whole “${tr(...v.saison.nom)}” season: 300 rubies back before tier 30, boosts, gold chests, an avatar frame, and at tier 50 ${v.saison.tenue ? 'an exclusive outfit' : '100 rubies and a gold chest'}. Tiers already reached can be claimed at once.`)}</p>
            <div className="ps-achat-boutons">
              <button type="button" onClick={() => setAchat(false)}>
                {tr('Plus tard', 'Later')}
              </button>
              <button type="button" className="principal" disabled={occupe || v.rubis < PRIX_PRESTIGE} onClick={() => void agir('casino_passe_prestige').then((ok) => ok && (setAchat(false), jouerEffet('casino_annonce')))}>
                {tr(`Acheter · ${PRIX_PRESTIGE}`, `Buy · ${PRIX_PRESTIGE}`)} <img src={IMG('rubis-icone')} alt={tr('rubis', 'rubies')} />
              </button>
            </div>
            {v.rubis < PRIX_PRESTIGE && <p className="ps-manque">{tr(`Il te manque ${PRIX_PRESTIGE - v.rubis} rubis.`, `You need ${PRIX_PRESTIGE - v.rubis} more rubies.`)}</p>}
          </div>
        </div>
      )}
      {gain && (
        <div className="ps-voile" key={gain.cle} onClick={() => setGain(null)}>
          <div className="ps-gain" onClick={(e) => e.stopPropagation()}>
            <h3>{tr('Récompense', 'Reward')}</h3>
            <div className="ps-gain-objets">
              {gain.objets.map((o, i) => (
                <Objet key={i} o={o} />
              ))}
            </div>
            <button type="button" className="principal" onClick={() => setGain(null)}>
              {tr('Merci, Baron', 'Thank you, Baron')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
