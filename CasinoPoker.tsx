/**
 * Le Poker du Salon (shared/poker.ts, server/tablesPoker.ts) côté téléphone : la fenêtre des tables (choisir sa table,
 * sa cave, publique ou privée) et la table elle-même, vue de dessus. Six places autour du tapis, ma place toujours en bas ; au
 * centre le board et le pot ; en bas la barre d'actions (se coucher, parole, suivre, relancer, tapis).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { VueCasino } from '../../shared/casino';
import { CAVE_MAX_BB, CAVE_MIN_BB, NOMS_MAINS_PK, PALIERS_PK, palierOuvert, type PlaceVuePK, type VueTablePK } from '../../shared/poker';
import { miseMaxNiveau } from '../../shared/profilCasino';
import type { Appel } from './App';
import { CarteJeu } from './CasinoBlackjack';
import { FenetreInviter } from './CasinoRoulette';
import { dollars, dollarsCourt, niveauJoueur } from './casinoOutils';
import { tr } from './traduction';
import { Fenetre, jouerEffet } from './ui';
import './poker.css';

const court = (n: number) => dollarsCourt(n);

// ---------------------------------------------------------------------------------------------------------------
// La fenêtre des tables

export function FenetrePoker({ vue, appel, onTable, onVue, onFermer }: { vue: VueCasino; appel: Appel; onTable: (t: { jeu: 'poker'; v: VueTablePK }) => void; onVue: (v: VueCasino) => void; onFermer: () => void }) {
  const miseMax = miseMaxNiveau(niveauJoueur());
  const ouverts = PALIERS_PK.map((_, i) => palierOuvert(i, miseMax));
  const [palier, setPalier] = useState(() => Math.max(0, ouverts.lastIndexOf(true)));
  const [caveBB, setCaveBB] = useState(CAVE_MAX_BB);
  const [privee, setPrivee] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      void appel('casino_vue').then((r) => {
        const casino = (r as unknown as { casino?: VueCasino }).casino;
        if (r.ok && casino) onVue(casino);
      });
    }, 3000);
    return () => window.clearInterval(t);
  }, [appel, onVue]);
  const bb = PALIERS_PK[palier].bb;
  const cave = caveBB * bb;
  const ouvrir = async (action: 'creer' | 'rejoindre', data: Record<string, unknown>) => {
    setErreur(null);
    setOccupe(true);
    const r = (await appel(`casino_pk_${action}`, data)) as { ok: boolean; erreur?: string; table?: VueTablePK };
    setOccupe(false);
    if (r.ok && r.table) onTable({ jeu: 'poker', v: r.table });
    else setErreur(r.erreur ?? tr('Table indisponible.', 'Table unavailable.'));
  };
  const liste = vue.tablesPoker ?? [];
  return (
    <Fenetre titre={tr('Poker · Texas Hold’em', 'Poker · Texas Hold’em')} onFermer={onFermer}>
      <img className="po-fenetre-logo" src="/cartes/lg-pk.webp" alt="" />
      {liste.length > 0 && (
        <ul className="cas-tables">
          {liste.map((t) => {
            const b = PALIERS_PK[t.palier];
            const ok = palierOuvert(t.palier, miseMax);
            return (
              <li key={t.code}>
                <span className="cas-tables-avatars">
                  {t.joueurs.map((j, i) => (
                    <img key={i} src={`/cartes/avatar-${j.avatar}.webp`} alt="" title={j.nom} />
                  ))}
                </span>
                <span className="cas-tables-noms">
                  <strong>
                    {court(b.sb)} / {court(b.bb)}
                  </strong>
                  <small>
                    {t.joueurs.map((j) => j.nom).join(', ')}{' '}
                    · {t.joueurs.length}/{t.max}
                  </small>
                </span>
                <button type="button" className="petit" disabled={!ok || occupe} onClick={() => void ouvrir('rejoindre', { code: t.code, cave: CAVE_MAX_BB * b.bb })}>
                  {ok ? tr('S’asseoir', 'Sit') : '🔒'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="po-nouvelle">
        <span className="po-etiquette">{tr('Blindes de la table', 'Table blinds')}</span>
        <div className="po-paliers">
          {PALIERS_PK.map((p, i) => (
            <button key={i} type="button" className={`${i === palier ? 'actif' : ''}`} disabled={!ouverts[i]} onClick={() => setPalier(i)}>
              {ouverts[i] ? '' : '🔒 '}
              {court(p.sb)} / {court(p.bb)}
            </button>
          ))}
        </div>
        <span className="po-etiquette">
          {tr('Ta cave', 'Your buy-in')} : <b>{dollars(cave)}</b> <small>({caveBB} {tr('grosses blindes', 'big blinds')})</small>
        </span>
        <input type="range" min={CAVE_MIN_BB} max={CAVE_MAX_BB} step={5} value={caveBB} onChange={(e) => setCaveBB(Number(e.target.value))} aria-label={tr('Ta cave', 'Your buy-in')} />
        <label className="po-privee">
          <input type="checkbox" checked={privee} onChange={(e) => setPrivee(e.target.checked)} />
          <span>
            <b>{tr('Table privée', 'Private table')}</b>
            <small>{tr('Seuls les amis que tu invites peuvent s’asseoir.', 'Only the friends you invite can sit.')}</small>
          </span>
        </label>
        <button type="button" className="principal large" disabled={occupe || !ouverts[palier] || vue.solde < cave} onClick={() => void ouvrir('creer', { palier, cave, privee })}>
          {vue.solde < cave ? tr('Solde insuffisant', 'Not enough money') : privee ? tr('Ouvrir ma table privée', 'Open my private table') : tr('Lancer la table', 'Start a table')}
        </button>
      </div>
      <p className="discret">
        {tr(
          'Texas Hold’em sans limite, 6 places. Tu t’assois avec ta cave et tu récupères ton tapis en te levant. Le casino prend 3 % des pots qui voient le flop (3 grosses blindes au plus). Les tables plus hautes s’ouvrent avec ton niveau.',
          'No-limit Texas Hold’em, 6 seats. You sit with your buy-in and get your stack back when you stand up. The house takes 3% of pots that see the flop (3 big blinds at most). Higher tables open with your level.',
        )}
      </p>
      {erreur && <p className="cas-erreur">{erreur}</p>}
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// La table

/** Les six places autour du tapis (en % de la scène), ma place d'abord (en bas), puis dans le sens des aiguilles. */
const POSITIONS: Record<'paysage' | 'portrait', [number, number][]> = {
  paysage: [
    [50, 97],
    [8, 72],
    [8, 27],
    [47, 3],
    [92, 27],
    [92, 72],
  ],
  portrait: [
    [50, 92],
    [4, 71],
    [4, 29],
    [50, 4],
    [96, 29],
    [96, 71],
  ],
};

function useOrientation(): 'paysage' | 'portrait' {
  const lire = (): 'paysage' | 'portrait' => (window.innerWidth >= window.innerHeight * 1.05 ? 'paysage' : 'portrait');
  const [o, setO] = useState(lire);
  useEffect(() => {
    const f = () => setO(lire());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return o;
}

const ACTIONS: Record<string, [string, string]> = {
  coucher: ['Couché', 'Fold'],
  parole: ['Parole', 'Check'],
  suivre: ['Suit', 'Call'],
  relancer: ['Relance', 'Raise'],
  tapis: ['Tapis !', 'All-in!'],
  blinde: ['Blinde', 'Blind'],
};

function Chrono({ reste, duree }: { reste: number; duree: number }) {
  // Le cercle se vide en `reste` ms (partant de la part déjà écoulée).
  const depart = Math.max(0, Math.min(1, reste / duree));
  return (
    <svg className="po-chrono" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" pathLength={100} style={{ '--depart': depart * 100, animationDuration: `${reste}ms` } as CSSProperties} />
    </svg>
  );
}

/** Où se pose la mise de chaque place (en % de la table), entre le joueur et le board. */
const MISES: Record<'paysage' | 'portrait', [number, number][]> = {
  paysage: [
    [50, 80],
    [24, 66],
    [24, 33],
    [50, 22],
    [76, 33],
    [76, 66],
  ],
  portrait: [
    [50, 80],
    [27, 64],
    [27, 36],
    [50, 20],
    [73, 36],
    [73, 64],
  ],
};

function Place({ p, pos, mise, v, tour, horizontale }: { p: PlaceVuePK; pos: [number, number]; mise: [number, number]; v: VueTablePK; tour: boolean; horizontale?: boolean }) {
  const [mx, my] = mise;
  const gagne = (p.gain ?? 0) > 0;
  return (
    <>
      <div className={`po-place ${horizontale ? 'horizontale' : ''} ${p.moi ? 'moi' : ''} ${p.couche ? 'couche' : ''} ${tour ? 'tour' : ''} ${gagne ? 'gagne' : ''} ${p.absent ? 'absent' : ''}`} style={{ left: `${pos[0]}%`, top: `${pos[1]}%` }}>
        {!p.moi && p.cartes.length > 0 && (
          <div className="po-cartes-place">
            {p.cartes.map((c, i) => (
              <CarteJeu key={i} carte={c} petite className={c !== null && v.phase === 'fin' ? 'po-montree' : ''} />
            ))}
          </div>
        )}
        <div className="po-avatar">
          <img className="po-portrait" src={`/cartes/avatar-${p.avatar}.webp`} alt="" draggable={false} />
          {tour && v.reste !== null && v.duree && <Chrono key={`${v.numero}-${v.tour}-${v.board.length}`} reste={v.reste} duree={v.duree} />}
          {p.bouton && <img className="po-bouton" src="/cartes/pk-bouton.webp" alt={tr('Bouton', 'Dealer')} />}
        </div>
        <div className="po-plaque">
          <span className="po-nom">{p.nom}</span>
          <b className="po-tapis">{p.tapis > 0 ? court(p.tapis) : p.attente ? '—' : tr('Tapis', 'All-in')}</b>
        </div>
        {p.action && !gagne && <span className={`po-action ${p.action}`}>{tr(...ACTIONS[p.action])}</span>}
        {p.attente && !p.moi && <span className="po-action attente">{tr('Attend', 'Waiting')}</span>}
        {gagne && <span className="po-gain">+{court(p.gain!)}</span>}
        {p.main && <span className={`po-main ${gagne ? 'gagnante' : ''}`}>{tr(...NOMS_MAINS_PK[p.main.categorie])}</span>}
      </div>
      {p.mise > 0 && (
        <div className="po-mise" style={{ left: `${mx}%`, top: `${my}%` }}>
          <img src="/cartes/jeton-rouge.webp" alt="" />
          <span>{court(p.mise)}</span>
        </div>
      )}
    </>
  );
}

export function TablePoker({ v, appel, onQuitter }: { v: VueTablePK; appel: Appel; onQuitter: () => void }) {
  const orientation = useOrientation();
  const moi = v.places.find((p) => p.moi);
  const [erreur, setErreur] = useState<string | null>(null);
  const [relance, setRelance] = useState<number | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [inviter, setInviter] = useState(false);
  const precedente = useRef<VueTablePK | null>(null);

  // Ma place en bas, les autres dans l'ordre de la table.
  const places = useMemo(() => {
    const i = Math.max(0, v.places.findIndex((p) => p.moi));
    return [...v.places.slice(i), ...v.places.slice(0, i)];
  }, [v.places]);

  // Les sons : une carte posée au board, ma parole, un pot ramassé.
  useEffect(() => {
    const a = precedente.current;
    precedente.current = v;
    if (!a) return;
    if (v.board.length > a.board.length) jouerEffet('bj_carte');
    if (v.numero !== a.numero) jouerEffet('bj_carte');
    if (v.choix && !a.choix) jouerEffet('bj_tour');
    if (v.phase === 'fin' && a.phase !== 'fin') {
      if ((moi?.gain ?? 0) > 0) jouerEffet('bj_gain');
      else jouerEffet('jeton');
    }
    const misesAvant = a.places.reduce((s, p) => s + p.mise, 0);
    const misesApres = v.places.reduce((s, p) => s + p.mise, 0);
    if (misesApres > misesAvant && v.numero === a.numero) jouerEffet('jeton', { volume: 0.5 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  useEffect(() => {
    if (!v.choix) setRelance(null);
  }, [v.choix]);

  const agir = async (type: string, total?: number) => {
    if (envoi) return;
    setEnvoi(true);
    setErreur(null);
    const r = (await appel('casino_pk_action', { type, total })) as { ok: boolean; erreur?: string };
    setEnvoi(false);
    setRelance(null);
    if (!r.ok) setErreur(r.erreur ?? tr('Action impossible.', 'Action not allowed.'));
  };
  const recaver = async () => {
    const r = (await appel('casino_pk_recaver', {})) as { ok: boolean; erreur?: string };
    if (!r.ok) setErreur(r.erreur ?? tr('Recave impossible.', 'Cannot rebuy.'));
  };
  useEffect(() => {
    if (!erreur) return;
    const t = window.setTimeout(() => setErreur(null), 3500);
    return () => window.clearTimeout(t);
  }, [erreur]);

  const c = v.choix;
  const bb = v.blindes.bb;
  const dansLaMain = !!moi && !moi.attente && v.phase !== 'fin' && v.phase !== 'attente';
  const peutRecaver = !!moi && !dansLaMain && moi.tapis < bb * CAVE_MAX_BB && v.solde > 0;
  const pos = POSITIONS[orientation];
  const pot = v.pot;
  const presets = c?.relance
    ? [
        { nom: tr('Min', 'Min'), total: c.relance.min },
        { nom: tr('½ pot', '½ pot'), total: Math.round((v.places.reduce((m, p) => Math.max(m, p.mise), 0) + pot / 2) / bb) * bb },
        { nom: tr('Pot', 'Pot'), total: Math.round((v.places.reduce((m, p) => Math.max(m, p.mise), 0) + pot) / bb) * bb },
      ].map((x) => ({ ...x, total: Math.max(c.relance!.min, Math.min(c.relance!.max, x.total)) }))
    : [];

  return (
    <div className={`cas-ecran po-ecran ${orientation}`}>
      <header className="po-entete">
        <button type="button" className="po-lever" onClick={onQuitter}>
          {tr('Se lever', 'Stand up')}
        </button>
        <span className="po-infos">
          <img src="/cartes/po-titre.webp" alt="Poker" />
          <small>
            {tr('Blindes', 'Blinds')} {court(v.blindes.sb)} / {court(v.blindes.bb)}
          </small>
        </span>
        <span className="po-droite">
          {peutRecaver && (
            <button type="button" className="po-recave" onClick={() => void recaver()}>
              {tr('Recaver', 'Rebuy')}
            </button>
          )}
          <button type="button" className="po-inviter" onClick={() => setInviter(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="9" cy="8" r="4" />
              <path d="M1.5 21c0-4.2 3.4-7.5 7.5-7.5s7.5 3.3 7.5 7.5z" />
              <path d="M19 7v8M15 11h8" />
            </svg>
            <span className="po-inviter-texte">{tr('Inviter', 'Invite')}</span>
          </button>
        </span>
      </header>

      <div className="po-scene">
        <div className="po-table">
          <img className="po-tapis-img" src={`/cartes/pk-table-${orientation}.webp`} alt="" draggable={false} />
          <div className="po-centre">
            <div className="po-board">
              {Array.from({ length: 5 }, (_, i) =>
                v.board[i] !== undefined ? <CarteJeu key={`${v.numero}-${i}`} carte={v.board[i]} className="po-carte-board" /> : <span key={i} className="po-emplacement" />,
              )}
            </div>
            {pot > 0 && (
              <div className="po-pot">
                <img src="/cartes/pk-pot.webp" alt="" />
                <b>{court(pot)}</b>
              </div>
            )}
            {v.phase === 'attente' && <p className="po-attente">{v.places.length < 2 ? tr('Invite un ami pour commencer.', 'Invite a friend to start.') : tr('En attente des joueurs…', 'Waiting for players…')}</p>}
          </div>
          {places.map((p, k) => (
            <Place key={p.id} p={p} pos={pos[k] ?? pos[0]} mise={MISES[orientation][k] ?? MISES[orientation][0]} v={v} tour={v.tour === p.id} horizontale={orientation === 'paysage' && (k === 0 || k === 3)} />
          ))}
        </div>
      </div>

      <footer className="po-barre">
        {/* Ordinateur, tablette : ma place est dans la barre (médaillon, nom, tapis), la table garde toute sa place. */}
        {moi && (
          <div className={`po-moi ${moi.couche ? 'couche' : ''} ${v.tour === moi.id ? 'tour' : ''} ${(moi.gain ?? 0) > 0 ? 'gagne' : ''}`}>
            <div className="po-avatar">
              <img className="po-portrait" src={`/cartes/avatar-${moi.avatar}.webp`} alt="" draggable={false} />
              {v.tour === moi.id && v.reste !== null && v.duree && <Chrono key={`moi-${v.numero}-${v.board.length}`} reste={v.reste} duree={v.duree} />}
              {moi.bouton && <img className="po-bouton" src="/cartes/pk-bouton.webp" alt={tr('Bouton', 'Dealer')} />}
            </div>
            <div className="po-plaque">
              <span className="po-nom">{moi.nom}</span>
              <b className="po-tapis">{moi.tapis > 0 ? court(moi.tapis) : moi.attente ? '—' : tr('Tapis', 'All-in')}</b>
            </div>
          </div>
        )}
        {moi && moi.cartes.length > 0 && (
          <div className={`po-mes-cartes ${moi.couche ? 'couche' : ''}`}>
            {moi.cartes.map((x, i) => (
              <CarteJeu key={`${v.numero}-${i}`} carte={x} className="po-ma-carte" />
            ))}
            {v.maForce !== null && !moi.couche && <span className="po-ma-force">{tr(...NOMS_MAINS_PK[v.maForce])}</span>}
          </div>
        )}
        <div className="po-actions">
          {c && relance === null && (
            <>
              <button type="button" className="po-btn coucher" disabled={envoi} onClick={() => void agir('coucher')}>
                {tr('Se coucher', 'Fold')}
              </button>
              {c.parole ? (
                <button type="button" className="po-btn parole" disabled={envoi} onClick={() => void agir('parole')}>
                  {tr('Parole', 'Check')}
                </button>
              ) : (
                <button type="button" className="po-btn suivre" disabled={envoi} onClick={() => void agir(c.suivre >= c.tapis ? 'tapis' : 'suivre')}>
                  {c.suivre >= c.tapis ? tr(`Tapis ${court(c.tapis)}`, `All-in ${court(c.tapis)}`) : tr(`Suivre ${court(c.suivre)}`, `Call ${court(c.suivre)}`)}
                </button>
              )}
              {c.relance && (
                <button type="button" className="po-btn relancer" disabled={envoi} onClick={() => setRelance(c.relance!.min)}>
                  {c.parole ? tr('Miser', 'Bet') : tr('Relancer', 'Raise')}
                </button>
              )}
            </>
          )}
          {c && relance !== null && c.relance && (
            <div className="po-relance">
              <div className="po-presets">
                {presets.map((x) => (
                  <button key={x.nom} type="button" className={relance === x.total ? 'actif' : ''} onClick={() => setRelance(x.total)}>
                    {x.nom}
                  </button>
                ))}
                <button type="button" className={relance === c.relance.max ? 'actif' : ''} onClick={() => setRelance(c.relance!.max)}>
                  {tr('Tapis', 'All-in')}
                </button>
              </div>
              <input type="range" min={c.relance.min} max={c.relance.max} step={bb} value={relance} onChange={(e) => setRelance(Number(e.target.value))} aria-label={tr('Montant de la relance', 'Raise amount')} />
              <div className="po-relance-boutons">
                <button type="button" className="po-btn coucher" onClick={() => setRelance(null)}>
                  {tr('Annuler', 'Cancel')}
                </button>
                <button type="button" className="po-btn relancer" disabled={envoi} onClick={() => void agir(relance >= c.relance!.max ? 'tapis' : 'relancer', relance)}>
                  {relance >= c.relance.max ? tr(`Tapis ${court(relance)}`, `All-in ${court(relance)}`) : tr(`${c.parole ? 'Miser' : 'Relancer à'} ${court(relance)}`, `${c.parole ? 'Bet' : 'Raise to'} ${court(relance)}`)}
                </button>
              </div>
            </div>
          )}
          {!c && (
            <p className="po-statut">
              {moi && !moi.attente && !moi.couche && v.phase !== 'fin' && v.tour && (
                <span className="po-attente-points" aria-hidden="true">
                  {Array.from({ length: 8 }, (_, i) => (
                    <i key={i} style={{ '--i': i } as CSSProperties} />
                  ))}
                </span>
              )}
              {!moi
                ? ''
                : moi.attente
                  ? moi.tapis < bb
                    ? tr('Recave pour rejouer à la prochaine main.', 'Rebuy to play the next hand.')
                    : tr('Tu joueras à la prochaine main.', 'You will play the next hand.')
                  : v.phase === 'fin'
                    ? (moi.gain ?? 0) > 0
                      ? tr(`Tu remportes ${court(moi.gain!)} !`, `You win ${court(moi.gain!)}!`)
                      : tr('Main suivante dans un instant…', 'Next hand in a moment…')
                    : moi.couche
                      ? tr('Couché : main suivante bientôt.', 'Folded: next hand soon.')
                      : v.tour
                        ? tr(`${v.places.find((p) => p.id === v.tour)?.nom ?? ''} réfléchit…`, `${v.places.find((p) => p.id === v.tour)?.nom ?? ''} is thinking…`)
                        : tr('Les cartes sont distribuées…', 'Dealing the cards…')}
            </p>
          )}
        </div>
        {erreur && <p className="cas-erreur po-erreur">{erreur}</p>}
      </footer>
      {inviter && <FenetreInviter appel={appel} onFermer={() => setInviter(false)} />}
    </div>
  );
}
