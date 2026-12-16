/**
 * Le Carnet du Baron (shared/passe.ts) : la piste de 50 paliers, la voie gratuite et la voie Prestige, les défis de la
 * semaine et ce qui rapporte des points. Tout est compté et versé par le serveur ; l'écran ne fait que montrer et
 * demander.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { formatDollars, type VueCasino } from '../../shared/casino';
import { modeleContrat, texteContrat } from '../../shared/contrats';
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

/** Petits pictos dorés (24 × 24) des défis et des façons de gagner des points. */
const PICTOS: Record<string, string> = {
  rouleaux: 'M3 5h18v14H3zM9 5v14M15 5v14M5.5 10.5h1.5M11.5 12.5h1.5M17 10.5h1.5',
  cartes: 'M4 6.5 11 4l4 13-7 2.5zM13 4.5 20 7l-4.2 12.4M7.4 10.6l1 3',
  trophee: 'M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5',
  pieces: 'M12 7.5a7 2.5 0 1 0 0.01 0M5 7.5v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4M5 11.5v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4',
  cheval: 'M7 20l1.5-6.5L6 11l2-6 3 1 4-2 3 4-2.5 1.5L17 20M10 9h.1',
  grille: 'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',
  roue: 'M12 3a9 9 0 1 0 .01 0M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4',
  calendrier: 'M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 16.5h2M11 16.5h2',
  contrat: 'M6 3h9l3 3v15H6zM15 3v3h3M9 9h6M9 12.5h6M9 16h4',
  etoile: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
};
function Picto({ nom }: { nom: string }) {
  return (
    <svg className="ps-picto" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PICTOS[nom] ?? PICTOS.etoile} />
    </svg>
  );
}
const pictoDefi = (id: string) => {
  const m = modeleContrat(id);
  if (!m) return 'etoile';
  if (m.jeu === 'keno') return 'grille';
  if (m.jeu === 'course') return 'cheval';
  if (m.jeu === 'blackjack' || m.jeu === 'duel' || m.jeu === 'poker') return 'cartes';
  if (m.jeu === 'roulette' || m.jeu === 'baronWheel' || m.jeu === 'sicbo') return 'roue';
  if (m.mesure === 'mise' || m.mesure === 'gain') return 'pieces';
  if (m.mesure === 'victoires' || m.mesure === 'gros' || m.mesure === 'evenement') return 'trophee';
  return 'rouleaux';
};
const Lauriers = ({ children }: { children: ReactNode }) => (
  <span className="ps-lauriers">
    <img src="/cartes/passe-laurier.webp" alt="" aria-hidden="true" />
    {children}
    <img className="miroir" src="/cartes/passe-laurier.webp" alt="" aria-hidden="true" />
  </span>
);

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
      else setErreur(r.erreur ?? tr('Le Pass ne répond pas.', 'The Pass is not responding.'));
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
      <div className="ps-ecran" role="dialog" aria-label={tr('Le Pass du Baron', 'The Baron’s Pass')}>
        <div className="ps-fond" />
        <header className="ps-haut">
          <button type="button" className="ps-retour" onClick={onFermer} aria-label={tr('Retour', 'Back')}>
            ‹
          </button>
        </header>
        <p className="ps-attente">{erreur ?? tr('Ouverture du Pass…', 'Opening the Pass…')}</p>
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
    <div className="ps-ecran" role="dialog" aria-label={tr('Le Pass du Baron', 'The Baron’s Pass')}>
      <div className="ps-fond" />
      <header className="ps-haut">
        <button type="button" className="ps-retour" onClick={onFermer} aria-label={tr('Retour', 'Back')}>
          ‹
        </button>
        <div className="ps-titre">
          <small>{tr('Le Pass du Baron', 'The Baron’s Pass')}</small>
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
          <Lauriers>
            <span className="ps-palier">
              <small>{tr('Palier', 'Tier')}</small>
              <b>{v.palier}</b>
              <em>/ {PALIERS_PASSE}</em>
            </span>
          </Lauriers>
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
          <h3>
            <Lauriers>{tr('Défis de la semaine', 'Weekly challenges')}</Lauriers>
          </h3>
          <ul>
            {defis.map((d) => (
              <li key={d.id} className={d.fait ? 'fait' : ''}>
                <Picto nom={pictoDefi(d.id)} />
                <span>
                  {tr(...texteContrat(d, formatDollars))}
                  <i className="ps-defi-jauge">
                    <s style={{ width: `${Math.min(1, d.progres / d.cible) * 100}%` }} />
                  </i>
                </span>
                <em className="ps-pilule">{d.fait ? '✓' : <>+{POINTS_DEFI.toLocaleString('fr-FR')}<small>pts</small></>}</em>
              </li>
            ))}
          </ul>
        </div>
        <div className="ps-points">
          <h3>
            <Lauriers>{tr('Gagner des points', 'Earning points')}</Lauriers>
          </h3>
          <ul>
            <li>
              <Picto nom="calendrier" />
              <span>{tr('En jouant (aujourd’hui)', 'Playing (today)')}</span>
              <em>
                {v.jeuJour.toLocaleString('fr-FR')} / {PLAFOND_JEU_JOUR.toLocaleString('fr-FR')}
              </em>
            </li>
            <li>
              <Picto nom="contrat" />
              <span>{tr('Un contrat du jour', 'A daily contract')}</span>
              <em>+{POINTS_CONTRAT}</em>
            </li>
            <li>
              <Picto nom="rouleaux" />
              <span>{tr('Les 3 contrats du jour', 'All 3 daily contracts')}</span>
              <em>+{POINTS_TOUS_CONTRATS}</em>
            </li>
            <li>
              <Picto nom="trophee" />
              <span>{tr('Un gros coup de la semaine', 'A weekly big score')}</span>
              <em>+{POINTS_GROS_COUP.toLocaleString('fr-FR')}</em>
            </li>
            <li>
              <Picto nom="etoile" />
              <span>{tr('Le jeu à l’affiche', 'The featured game')}</span>
              <em>×2</em>
            </li>
          </ul>
        </div>
        <div className="ps-coin">
        <img className="ps-gros-cadeau" src={IMG('passe-gros-cadeau')} alt="" aria-hidden="true" />
        <button type="button" className="ps-tout" disabled={!v.aReclamer || occupe} onClick={() => void agir('casino_passe_reclamer', { tout: true })}>
          {v.aReclamer ? tr(`Tout réclamer (${v.aReclamer})`, `Claim all (${v.aReclamer})`) : tr('Rien à réclamer', 'Nothing to claim')}
        </button>
        </div>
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
