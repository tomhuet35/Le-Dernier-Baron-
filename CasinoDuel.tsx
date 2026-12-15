/**
 * Le Duel du Baron (shared/duel.ts), en direct : le Baron sort deux cartes du sabot, une pour le Dragon (à gauche),
 * une pour le Tigre (à droite), et les retourne l'une après l'autre ; la plus haute gagne. Les cartes sont dessinées
 * ici (le cadre, le dos, les figures et les as sont des images ; les rangs et les points sont en SVG). Tout est décidé
 * par le serveur (« casino_dt ») ; cet écran met en scène la vue reçue et envoie les mises.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { miseMaxNiveau } from '../../shared/profilCasino';
import type { VueCasino } from '../../shared/casino';
import { JETONS_ROULETTE } from '../../shared/rouletteCasino';
import { couleurDuel, DUREES_DUEL, issueDuel, misesGagnantesDuel, PAIEMENTS_DUEL, rangDuel, type CleDuel, type IssueDuel, type VueDuel } from '../../shared/duel';
import type { Appel } from './App';
import { annoncerGain, palierAnnonce } from './AnnonceGain';
import { dollars, LINGOTS_PALIER, misesVerrouillees, niveauJoueur, palierDe, PluieLingots, useSoldeAnime, useSoldeJeu, Verrou } from './casinoOutils';
import { court, imageJeton, useSens } from './CasinoRoulette';
import { socket } from './socket';
import { EN, tr } from './traduction';
import { Fenetre, jouerEffet, mouvementReduit } from './ui';
import './blackjack.css';
import './duel.css';

const CLE_JETON = 'ldb-dt-jeton';
const pour = <T,>(liste: T[], graine: number) => liste[Math.abs(Math.imul(graine + 7, 2654435761)) % liste.length];

type Pose = 'accueil' | 'donne' | 'joie';
const IMAGES_POSES: Record<Pose, string> = { accueil: '/cartes/dt-baron.webp', donne: '/cartes/dt-baron-donne.webp', joie: '/cartes/dt-baron-joie.webp' };
const BIENVENUES: [string, string][] = [
  ['En garde ! Dragon ou Tigre ?', 'En garde! Dragon or Tiger?'],
  ['Une carte chacun, la plus haute l’emporte. Faites vos jeux !', 'One card each, the highest wins. Place your bets!'],
  ['Le Dragon a soif de revanche… et vous ?', 'The Dragon wants revenge… do you?'],
  ['L’égalité paie 11 fois la mise. Qui ose ?', 'A tie pays 11 to 1. Who dares?'],
  ['Le Tigre rôde… Choisissez votre camp !', 'The Tiger is prowling… Pick your side!'],
];
const NOMS_COTE: Record<IssueDuel, [string, string]> = { dragon: ['Le Dragon', 'The Dragon'], tigre: ['Le Tigre', 'The Tiger'], egalite: ['Égalité', 'Tie'] };
const RANGS_FR = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R'];
const RANGS_EN = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const NOMS_RANGS_FR = ['', 'As', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi'];
const NOMS_RANGS_EN = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const nomRang = (c: number) => (EN ? NOMS_RANGS_EN : NOMS_RANGS_FR)[rangDuel(c)];

// ---------------------------------------------------------------------------------------------------------------
// Les cartes

/** Les quatre couleurs, dessinées dans une boîte de 10 × 10 (♠ ♥ ♦ ♣). */
function Symbole({ c, x, y, t, renverse }: { c: number; x: number; y: number; t: number; renverse?: boolean }) {
  const s = t / 10;
  const tr0 = `translate(${x - t / 2} ${y - t / 2}) scale(${s})${renverse ? ' rotate(180 5 5)' : ''}`;
  if (c === 1) return <path transform={tr0} d="M5 9.6C5 9.6 0 6 0 3.1 0 1.3 1.3 0 2.8 0 3.9 0 4.6.7 5 1.6 5.4.7 6.1 0 7.2 0 8.7 0 10 1.3 10 3.1 10 6 5 9.6 5 9.6Z" />;
  if (c === 2) return <path transform={tr0} d="M5 0 8.6 5 5 10 1.4 5Z" />;
  if (c === 0) return <path transform={tr0} d="M5 0C5 0 10 3.6 10 6.1 10 7.7 8.8 8.7 7.5 8.7 6.6 8.7 5.9 8.3 5.5 7.7L6.4 10H3.6L4.5 7.7C4.1 8.3 3.4 8.7 2.5 8.7 1.2 8.7 0 7.7 0 6.1 0 3.6 5 0 5 0Z" />;
  return (
    <g transform={tr0}>
      <circle cx="5" cy="2.6" r="2.45" />
      <circle cx="2.5" cy="6.1" r="2.45" />
      <circle cx="7.5" cy="6.1" r="2.45" />
      <path d="M4.4 5.6 3.5 10H6.5L5.6 5.6Z" />
    </g>
  );
}

/** Les points de chaque carte (de 2 à 10), dans le cadre de 100 × 150. */
const POINTS: Record<number, [number, number][]> = {
  2: [[50, 32], [50, 118]],
  3: [[50, 32], [50, 75], [50, 118]],
  4: [[32, 32], [68, 32], [32, 118], [68, 118]],
  5: [[32, 32], [68, 32], [50, 75], [32, 118], [68, 118]],
  6: [[32, 32], [68, 32], [32, 75], [68, 75], [32, 118], [68, 118]],
  7: [[32, 32], [68, 32], [50, 53], [32, 75], [68, 75], [32, 118], [68, 118]],
  8: [[32, 32], [68, 32], [50, 53], [32, 75], [68, 75], [50, 97], [32, 118], [68, 118]],
  9: [[32, 32], [68, 32], [32, 61], [68, 61], [50, 75], [32, 89], [68, 89], [32, 118], [68, 118]],
  10: [[32, 32], [68, 32], [50, 47], [32, 61], [68, 61], [32, 89], [68, 89], [50, 103], [32, 118], [68, 118]],
};
const FIGURES: Record<number, string> = { 11: 'valet', 12: 'dame', 13: 'roi' };
const AS = ['pique', 'coeur', 'carreau', 'trefle'];

/** Le recto d'une carte : le cadre ivoire (image), les coins, et les points, la figure ou l'as. */
export function RectoDuel({ carte }: { carte: number }) {
  const r = rangDuel(carte);
  const c = couleurDuel(carte);
  const rouge = c === 1 || c === 2;
  const rang = (EN ? RANGS_EN : RANGS_FR)[r];
  let centre: ReactNode;
  if (r === 1) centre = <image href={`/cartes/dt-as-${AS[c]}.webp`} x="20" y="40" width="60" height="70" preserveAspectRatio="xMidYMid meet" />;
  else if (r > 10) {
    const img = `/cartes/dt-${FIGURES[r]}-${rouge ? 'rouge' : 'noir'}.webp`;
    centre = (
      <g>
        <clipPath id={`dt-fig-${carte}`}>
          <rect x="19" y="19" width="62" height="112" rx="2" />
        </clipPath>
        <g clipPath={`url(#dt-fig-${carte})`}>
          <image href={img} x="19" y="19" width="62" height="62" preserveAspectRatio="xMidYMin slice" />
          <g transform="rotate(180 50 75)">
            <image href={img} x="19" y="19" width="62" height="62" preserveAspectRatio="xMidYMin slice" />
          </g>
        </g>
        <line x1="19" y1="75" x2="81" y2="75" className="dt-figure-trait" />
        <rect x="19" y="19" width="62" height="112" rx="2" className="dt-figure-cadre" />
        <Symbole c={c} x={74} y={27} t={7} />
        <Symbole c={c} x={26} y={123} t={7} renverse />
      </g>
    );
  } else centre = POINTS[r].map(([x, y], i) => <Symbole key={i} c={c} x={x} y={y} t={r >= 9 ? 15 : 17} renverse={y > 75} />);
  return (
    <svg className={`dt-recto ${rouge ? 'rouge' : 'noire'}`} viewBox="0 0 100 150" role="img" aria-label={`${nomRang(carte)}`}>
      <image href="/cartes/dt-carte.webp" x="0" y="0" width="100" height="150" preserveAspectRatio="none" />
      {centre}
      <g className="dt-coin">
        <text x="10.5" y="17" textAnchor="middle">
          {rang}
        </text>
        <Symbole c={c} x={10.5} y={25} t={7.5} />
      </g>
      <g className="dt-coin" transform="rotate(180 50 75)">
        <text x="10.5" y="17" textAnchor="middle">
          {rang}
        </text>
        <Symbole c={c} x={10.5} y={25} t={7.5} />
      </g>
    </svg>
  );
}

/** Une carte du duel : distribuée face cachée, puis retournée. */
function CarteDuel({ carte, retournee, cote, gagne, cle }: { carte: number | null; retournee: boolean; cote: 'dragon' | 'tigre'; gagne: boolean | null; cle: string }) {
  return (
    <div key={cle} className={`dt-carte3d ${cote} ${carte === null ? 'vide' : 'donnee'} ${retournee ? 'retournee' : ''} ${gagne === true ? 'gagne' : gagne === false ? 'perd' : ''}`}>
      <div className="dt-carte-int">
        <img className="dt-face-dos" src="/cartes/dt-dos.webp" alt="" draggable={false} />
        <div className="dt-face-recto">{carte !== null && <RectoDuel carte={carte} />}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// La table

const N = (k: number) => `${k}:1`;
function Table({ v, ouvertes, onMiser }: { v: VueDuel; ouvertes: boolean; onMiser: (cle: CleDuel) => void }) {
  const mes = new Map(v.mesJetons.map((j) => [j.cle, j.montant]));
  const resultat = v.phase === 'resultat' && !!v.cartes;
  const gagnantes = new Set(resultat && v.cartes ? misesGagnantesDuel(v.cartes) : []);
  const egalite = resultat && v.cartes && issueDuel(v.cartes) === 'egalite';
  const zone = (cle: CleDuel, contenu: ReactNode, className: string, paie: string) => {
    const m = mes.get(cle);
    const g = gagnantes.has(cle);
    const moitie = egalite && (cle === 'dragon' || cle === 'tigre');
    return (
      <button type="button" className={`dt-zone ${className} ${g ? 'gagne' : moitie ? 'moitie' : resultat ? 'eteinte' : ''}`} onClick={() => onMiser(cle)} disabled={!ouvertes} data-cle={cle}>
        <span className="dt-zone-contenu">{contenu}</span>
        <em className="dt-paie">{paie}</em>
        {m && (
          <span className={`dt-jeton ${resultat ? (g ? 'gagne' : moitie ? '' : 'perd') : ''}`}>
            <img src={`/cartes/jeton-${imageJeton(m)}.webp`} alt="" />
            <i>{court(m)}</i>
          </span>
        )}
      </button>
    );
  };
  const part = (k: 'dragon' | 'tigre') => (v.phase === 'mises' && (v.parts.dragon || v.parts.tigre) ? <small className="dt-part">{v.parts[k]} %</small> : null);
  return (
    <div className={`dt-table ${ouvertes ? '' : 'fermee'}`} role="group" aria-label={tr('La table du duel', 'The duel table')}>
      {zone('dragon', <><img src="/cartes/dt-dragon.webp" alt="" /><b>{tr('DRAGON', 'DRAGON')}</b>{part('dragon')}</>, 'grande dragon', N(1))}
      <div className="dt-centre">
        {zone('egalite', <b>{tr('ÉGALITÉ', 'TIE')}</b>, 'egalite', N(PAIEMENTS_DUEL.egalite))}
        {zone('assortie', <b>{tr('ÉGALITÉ ASSORTIE', 'SUITED TIE')}</b>, 'assortie', N(PAIEMENTS_DUEL.assortie))}
      </div>
      {zone('tigre', <><img src="/cartes/dt-tigre.webp" alt="" /><b>{tr('TIGRE', 'TIGER')}</b>{part('tigre')}</>, 'grande tigre', N(1))}
      <div className="dt-petites dragon">
        {zone('dragon-grand', <><b>{tr('GRAND', 'BIG')}</b><small>8 – {EN ? 'K' : 'R'}</small></>, 'petite dragon', N(1))}
        {zone('dragon-petit', <><b>{tr('PETIT', 'SMALL')}</b><small>A – 6</small></>, 'petite dragon', N(1))}
      </div>
      <div className="dt-petites tigre">
        {zone('tigre-petit', <><b>{tr('PETIT', 'SMALL')}</b><small>A – 6</small></>, 'petite tigre', N(1))}
        {zone('tigre-grand', <><b>{tr('GRAND', 'BIG')}</b><small>8 – {EN ? 'K' : 'R'}</small></>, 'petite tigre', N(1))}
      </div>
    </div>
  );
}

/** Le tableau des tendances : les dernières issues, colonne après colonne (six par colonne). */
function Tendances({ historique, compact }: { historique: IssueDuel[]; compact?: boolean }) {
  const liste = compact ? historique.slice(-36) : historique.slice(-60);
  const nb = { dragon: historique.filter((x) => x === 'dragon').length, tigre: historique.filter((x) => x === 'tigre').length, egalite: historique.filter((x) => x === 'egalite').length };
  return (
    <div className={`dt-tendances ${compact ? 'compact' : ''}`}>
      <div className="dt-tendances-grille" aria-label={tr('Les dernières manches', 'Last rounds')}>
        {liste.map((x, i) => (
          <i key={i} className={x}>
            {x === 'dragon' ? (EN ? 'D' : 'D') : x === 'tigre' ? 'T' : '='}
          </i>
        ))}
      </div>
      <p>
        <span className="dragon">D {nb.dragon}</span>
        <span className="tigre">T {nb.tigre}</span>
        <span className="egalite">= {nb.egalite}</span>
      </p>
    </div>
  );
}

function nomMise(cle: string): string {
  const noms: Record<CleDuel, [string, string]> = {
    dragon: ['Le Dragon gagne · 1:1 (moitié rendue sur une égalité)', 'Dragon wins · 1:1 (half back on a tie)'],
    tigre: ['Le Tigre gagne · 1:1 (moitié rendue sur une égalité)', 'Tiger wins · 1:1 (half back on a tie)'],
    egalite: ['Même rang des deux côtés · 11:1', 'Same rank on both sides · 11:1'],
    assortie: ['Même rang et même couleur · 50:1', 'Same rank and same suit · 50:1'],
    'dragon-grand': ['Carte du Dragon de 8 à Roi · 1:1 (perd sur un 7)', 'Dragon card 8 to King · 1:1 (loses on a 7)'],
    'dragon-petit': ['Carte du Dragon de l’As à 6 · 1:1 (perd sur un 7)', 'Dragon card Ace to 6 · 1:1 (loses on a 7)'],
    'tigre-grand': ['Carte du Tigre de 8 à Roi · 1:1 (perd sur un 7)', 'Tiger card 8 to King · 1:1 (loses on a 7)'],
    'tigre-petit': ['Carte du Tigre de l’As à 6 · 1:1 (perd sur un 7)', 'Tiger card Ace to 6 · 1:1 (loses on a 7)'],
  };
  const n = noms[cle as CleDuel];
  return n ? tr(...n) : '';
}

// ---------------------------------------------------------------------------------------------------------------
// L'écran

function useMaintenant(actif: boolean) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    if (!actif) return;
    const id = window.setInterval(() => setT(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [actif]);
  return t;
}

export function JeuDuel({ vue, appel }: { vue: VueCasino; appel: Appel; onRetour: () => void }) {
  const sens = useSens();
  const [v, setV] = useState<VueDuel | null>(null);
  const [recu, setRecu] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [regles, setRegles] = useState(false);
  const jetons = JETONS_ROULETTE.filter((j, k) => k === 0 || j <= miseMaxNiveau(niveauJoueur()));
  const jetonsVerrouilles = misesVerrouillees(JETONS_ROULETTE);
  const [jeton, setJeton] = useState<number>(() => {
    try {
      const x = Number(localStorage.getItem(CLE_JETON));
      return JETONS_ROULETTE.includes(x) ? x : JETONS_ROULETTE[1];
    } catch {
      return JETONS_ROULETTE[1];
    }
  });
  useEffect(() => {
    if (!jetons.includes(jeton)) setJeton(jetons[jetons.length - 1]);
    try {
      localStorage.setItem(CLE_JETON, String(jeton));
    } catch {
      /* préférence non gardée */
    }
  }, [jeton, jetons]);
  useEffect(() => window.scrollTo(0, 0), []);

  useEffect(() => {
    let vivant = true;
    const recevoir = (x: VueDuel) => {
      setV(x);
      setRecu(Date.now());
    };
    const entrer = async (essai = 0): Promise<void> => {
      const r = (await appel('casino_dt_entrer')) as { ok: boolean; erreur?: string; duel?: VueDuel };
      if (!vivant) return;
      if (r.ok && r.duel) {
        setErreur(null);
        return recevoir(r.duel);
      }
      if (essai < 5) return void window.setTimeout(() => void entrer(essai + 1), 1200);
      setErreur(r.erreur ?? tr('La table est indisponible pour le moment.', 'The table is unavailable right now.'));
    };
    void entrer();
    const surConnexion = () => window.setTimeout(() => void entrer(), 2600);
    socket.on('casino_dt', recevoir);
    socket.on('connect', surConnexion);
    return () => {
      vivant = false;
      socket.off('casino_dt', recevoir);
      socket.off('connect', surConnexion);
      socket.emit('casino_dt_quitter');
    };
  }, [appel]);

  const maintenant = useMaintenant(!!v);
  const debut = v && v.reste !== null && v.duree !== null ? recu - (v.duree - v.reste) : recu;
  const ecoule = maintenant - debut;
  const reste = v && v.reste !== null ? Math.max(0, v.reste - (maintenant - recu)) : 0;
  const ouvertes = !!v && v.phase === 'mises' && reste > 300;
  const maMise = v ? v.mesJetons.reduce((s, j) => s + j.montant, 0) : 0;
  useSoldeJeu(v?.solde ?? vue.solde);
  const solde = useSoldeAnime(v?.solde ?? vue.solde);

  // Les cartes : distribuées au début du tirage, retournées l'une après l'autre.
  const tirage = v?.phase === 'tirage';
  const dragonVue = !!v?.cartes && (v.phase === 'resultat' || ecoule >= DUREES_DUEL.carteDragon);
  const tigreVue = !!v?.cartes && (v.phase === 'resultat' || ecoule >= DUREES_DUEL.carteTigre);
  const issue = v?.cartes && tigreVue ? issueDuel(v.cartes) : null;

  // ----- La mise en scène -----
  const [phrase, setPhrase] = useState<{ texte: [string, string]; id: number } | null>(null);
  const [pose, setPose] = useState<Pose>('accueil');
  const [pluie, setPluie] = useState<{ n: number; id: number } | null>(null);
  const dire = (texte: [string, string]) => setPhrase({ texte, id: Date.now() + Math.random() });
  const vus = useRef({ numero: -1, phase: '', dernieres: false, dragon: false, tigre: false });
  useEffect(() => {
    if (!v) return;
    const a = vus.current;
    const neuf = a.numero !== v.numero || a.phase !== v.phase;
    if (neuf) {
      if (a.numero !== v.numero) {
        a.dragon = false;
        a.tigre = false;
      }
      a.numero = v.numero;
      a.phase = v.phase;
      a.dernieres = false;
      if (v.phase === 'mises') {
        setPose('accueil');
        setErreur(null);
        dire(pour(BIENVENUES, v.numero));
      } else if (v.phase === 'tirage') {
        setPose('donne');
        jouerEffet('bj_carte');
        window.setTimeout(() => jouerEffet('bj_carte'), 260);
        dire(['Les jeux sont faits ! Carte du Dragon…', 'Bets are closed! The Dragon’s card…']);
      } else if (v.phase === 'resultat' && v.cartes && v.bilan) {
        const { gain, mise } = v.bilan;
        if (palierAnnonce(gain, mise)) {
          void annoncerGain(gain, mise);
          jouerEffet('rl_gros');
          const n = LINGOTS_PALIER[palierDe(gain, mise)];
          if (n) setPluie({ n, id: Date.now() });
        } else if (gain > mise) jouerEffet('rl_gain');
        else if (gain < mise) jouerEffet('rl_perdu');
      }
    }
    if (v.phase === 'mises' && reste < 3500 && reste > 0 && !a.dernieres && !neuf) {
      a.dernieres = true;
      dire(['Dernières mises !', 'Last bets!']);
    }
    if (v.cartes && dragonVue && !a.dragon) {
      a.dragon = true;
      jouerEffet('gd_retourne');
      if (tirage) dire([`${nomRang(v.cartes.dragon)} pour le Dragon… et pour le Tigre ?`, `${nomRang(v.cartes.dragon)} for the Dragon… and the Tiger?`]);
    }
    if (v.cartes && tigreVue && !a.tigre) {
      a.tigre = true;
      jouerEffet('gd_retourne');
      const i = issueDuel(v.cartes);
      const assortie = i === 'egalite' && couleurDuel(v.cartes.dragon) === couleurDuel(v.cartes.tigre);
      window.setTimeout(() => {
        jouerEffet(i === 'egalite' ? 'fci_bravo' : 'gd_eclat');
        setPose(i === 'egalite' || (v.mesJetons.some((j) => j.cle === i) && i !== null) ? 'joie' : 'accueil');
      }, 350);
      const d = nomRang(v.cartes.dragon);
      const t = nomRang(v.cartes.tigre);
      dire(
        assortie
          ? ['ÉGALITÉ ASSORTIE ! 50 contre 1, quel coup !', 'SUITED TIE! 50 to 1, what a hit!']
          : i === 'egalite'
            ? [`Égalité, ${d} contre ${t} ! Dragon et Tigre rendent la moitié.`, `Tie, ${d} against ${t}! Dragon and Tiger get half back.`]
            : i === 'dragon'
              ? [`Le Dragon l’emporte, ${d} contre ${t} !`, `The Dragon wins, ${d} against ${t}!`]
              : [`Le Tigre l’emporte, ${t} contre ${d} !`, `The Tiger wins, ${t} against ${d}!`],
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, reste < 3500, dragonVue, tigreVue]);

  const envoyer = async (evt: string, data?: unknown) => {
    setErreur(null);
    const r = await appel(evt, data);
    if (!r.ok) setErreur(r.erreur ?? tr('Action impossible.', 'Action not allowed.'));
    return r.ok;
  };
  const miser = async (cle: CleDuel) => {
    if (!ouvertes || !v) return;
    if (jeton > v.solde) return setErreur(tr('Solde insuffisant pour ce jeton.', 'Not enough money for this chip.'));
    if (await envoyer('casino_dt_miser', { cle, montant: jeton })) jouerEffet('jeton');
  };
  const table = useMemo(() => (v ? <Table v={v} ouvertes={ouvertes} onMiser={(c) => void miser(c)} /> : null), [v, ouvertes, jeton]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!v)
    return (
      <div className={`cas-ecran dt-ecran dt-${sens} dt-attente`}>
        <div className="dt-chargement">
          <img src="/cartes/lg-dt.webp" alt={tr('Le Duel du Baron', 'The Baron’s Duel')} />
          <p>{erreur ?? tr('Connexion à la table…', 'Joining the table…')}</p>
        </div>
      </div>
    );

  const part = v.duree ? reste / v.duree : 0;
  const montrer = v.phase !== 'mises' && !!v.cartes;
  let statut;
  if (v.phase === 'mises') statut = reste > 300 ? <strong>{tr('Faites vos jeux', 'Place your bets')}</strong> : <strong className="ferme">{tr('Les jeux sont faits', 'No more bets')}</strong>;
  else if (!issue) statut = <strong>{tr('Le Baron retourne les cartes…', 'The Baron turns the cards…')}</strong>;
  else statut = <strong className={`dt-issue ${issue}`}>{issue === 'egalite' ? tr('Égalité !', 'Tie!') : tr(`${NOMS_COTE[issue][0]} gagne !`, `${NOMS_COTE[issue][1]} wins!`)}</strong>;

  return (
    <div className={`cas-ecran dt-ecran dt-${sens} phase-${v.phase} ${issue ? `issue-${issue}` : ''}`}>
      <header className="dt-entete">
        <span className="dt-direct">
          <i aria-hidden="true" />
          <b>{tr('En direct', 'Live')}</b>
          <small>{tr(`${v.spectateurs} joueur${v.spectateurs > 1 ? 's' : ''}`, `${v.spectateurs} player${v.spectateurs > 1 ? 's' : ''}`)}</small>
        </span>
        <img className="dt-logo" src="/cartes/lg-dt.webp" alt={tr('Le Duel du Baron', 'The Baron’s Duel')} draggable={false} />
        <span className="dt-solde">
          <small>{tr('Solde', 'Balance')}</small>
          <b>{dollars(solde)}</b>
        </span>
      </header>

      <section className="dt-scene" aria-label={tr('Le duel', 'The duel')}>
        <div className="dt-cote dragon">
          <img className="dt-embleme" src="/cartes/dt-dragon.webp" alt={tr('Le Dragon', 'The Dragon')} />
          <CarteDuel cle={`d-${v.numero}`} carte={montrer ? v.cartes!.dragon : null} retournee={dragonVue} cote="dragon" gagne={issue ? issue === 'dragon' : null} />
        </div>
        <div className={`dt-baron pose-${pose}`}>
          {phrase && (
            <p key={phrase.id} className="dt-bulle" role="status">
              {tr(...phrase.texte)}
            </p>
          )}
          <img key={pose} src={IMAGES_POSES[pose]} onError={(e) => ((e.currentTarget as HTMLImageElement).src = IMAGES_POSES.accueil)} alt={tr('Le Baron', 'The Baron')} draggable={false} />
          <img className="dt-sabot" src="/cartes/dt-sabot.webp" alt="" draggable={false} />
        </div>
        <div className="dt-cote tigre">
          <img className="dt-embleme" src="/cartes/dt-tigre.webp" alt={tr('Le Tigre', 'The Tiger')} />
          <CarteDuel cle={`t-${v.numero}`} carte={montrer ? v.cartes!.tigre : null} retournee={tigreVue} cote="tigre" gagne={issue ? issue === 'tigre' : null} />
        </div>
        <div className="dt-statut" role="status">
          {statut}
          {v.phase === 'mises' && reste > 0 && (
            <span className="dt-minuteur">
              <span className="dt-barre" aria-hidden="true">
                <span style={{ transform: `scaleX(${part})` }} className={part < 0.3 ? 'presse' : ''} />
              </span>
              <em>{Math.ceil(reste / 1000)} s</em>
            </span>
          )}
          {v.bilan && (
            <span className={`dt-bilan ${v.bilan.gain > v.bilan.mise ? 'gagne' : 'perdu'}`}>
              {v.bilan.gain > v.bilan.mise ? tr(`+${dollars(v.bilan.gain)}`, `+${dollars(v.bilan.gain)}`) : v.bilan.gain > 0 ? tr(`${dollars(v.bilan.gain)} rendus`, `${dollars(v.bilan.gain)} back`) : tr(`−${dollars(v.bilan.mise)}`, `−${dollars(v.bilan.mise)}`)}
            </span>
          )}
        </div>
      </section>

      <section className="dt-table-zone">{table}</section>

      <section className="dt-commandes" role="group" aria-label={tr('Tes mises', 'Your bets')}>
        <div className="bj-jetons">
          {jetons.map((j) => (
            <button key={j} type="button" className={`bj-jeton ${j === jeton ? 'choisi' : ''}`} onClick={() => (setJeton(j), jouerEffet('jeton'))} disabled={j > v.solde && j !== jeton} aria-pressed={j === jeton} aria-label={dollars(j)}>
              <img src={`/cartes/jeton-${imageJeton(j)}.webp`} alt="" />
              <span>{court(j)}</span>
            </button>
          ))}
          {jetonsVerrouilles.map((j) => (
            <button key={j} type="button" className="bj-jeton verrouille" disabled aria-label={dollars(j)}>
              <img src={`/cartes/jeton-${imageJeton(j)}.webp`} alt="" />
              <span>{court(j)}</span>
              <Verrou mise={j} />
            </button>
          ))}
        </div>
        <p className="dt-mise">
          {tr('Ta mise', 'Your bet')} <strong>{dollars(maMise)}</strong>
        </p>
        <div className="dt-boutons">
          <button type="button" onClick={() => void envoyer('casino_dt_annuler')} disabled={!ouvertes || !maMise}>
            {tr('Annuler', 'Undo')}
          </button>
          <button type="button" className="dt-effacer" onClick={() => void envoyer('casino_dt_annuler', { tout: true })} disabled={!ouvertes || !maMise}>
            {tr('Effacer', 'Clear')}
          </button>
          <button type="button" onClick={() => void envoyer('casino_dt_doubler').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !maMise}>
            {tr('Doubler', 'Double')}
          </button>
          <button type="button" className="dt-principal" onClick={() => void envoyer('casino_dt_refaire').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !!maMise || !v.peutRefaire}>
            {tr('Refaire', 'Rebet')}
          </button>
          <button type="button" className="dt-aide" onClick={() => setRegles(true)} aria-label={tr('Les règles', 'Rules')}>
            ?
          </button>
        </div>
        {erreur && <p className="cas-erreur">{erreur}</p>}
      </section>

      <aside className="dt-droite">
        <Tendances historique={v.historique} compact={sens === 'v'} />
        <small className="dt-sabot-reste">{tr(`Sabot : ${v.restantes} cartes`, `Shoe: ${v.restantes} cards`)}</small>
        <ul className="dt-joueurs" aria-label={tr('Les joueurs de la manche', 'Players this round')}>
          {v.joueurs.map((j, i) => (
            <li key={`${j.nom}-${i}`} className={j.moi ? 'moi' : ''}>
              <img src={`/cartes/avatar-${j.avatar}.webp`} alt="" />
              <strong>{j.moi ? tr('Toi', 'You') : j.nom}</strong>
              {j.gain !== null ? <em className={j.gain > j.mise ? 'gagne' : ''}>{j.gain > 0 ? `+${dollars(j.gain)}` : '—'}</em> : <em>{dollars(j.mise)}</em>}
            </li>
          ))}
        </ul>
      </aside>

      {pluie && <PluieLingots key={pluie.id} n={pluie.n} />}
      {!mouvementReduit() && issue && v.phase !== 'mises' && <span key={`eclat-${v.numero}`} className={`dt-eclat ${issue}`} aria-hidden="true" />}

      {regles && (
        <Fenetre titre={tr('Le Duel du Baron', 'The Baron’s Duel')} onFermer={() => setRegles(false)}>
          <div className="dt-regles">
            <p>{tr('Une carte pour le Dragon, une carte pour le Tigre : la plus haute gagne. L’As est la plus petite, le Roi la plus grande ; les couleurs ne comptent pas. Sabot de 8 jeux.', 'One card for the Dragon, one for the Tiger: the highest wins. Ace is lowest, King highest; suits don’t count. 8-deck shoe.')}</p>
            <ul>
              <li>{tr('Dragon ou Tigre : 1:1. Sur une égalité, la moitié de la mise est rendue.', 'Dragon or Tiger: 1:1. On a tie, half the bet is returned.')}</li>
              <li>{tr(`Égalité : ${N(PAIEMENTS_DUEL.egalite)} · Égalité assortie (même couleur) : ${N(PAIEMENTS_DUEL.assortie)}.`, `Tie: ${N(PAIEMENTS_DUEL.egalite)} · Suited tie (same suit): ${N(PAIEMENTS_DUEL.assortie)}.`)}</li>
              <li>{tr('Grand (8 à Roi) ou Petit (As à 6) pour chaque côté : 1:1, perdus sur un 7.', 'Big (8 to King) or Small (Ace to 6) for each side: 1:1, lost on a 7.')}</li>
            </ul>
            <p>{tr('Retour au joueur : 96,3 % sur le Dragon et le Tigre, 92,3 % sur Grand et Petit, 89,6 % sur l’égalité, 86 % sur l’égalité assortie.', 'Return to player: 96.3% on Dragon and Tiger, 92.3% on Big and Small, 89.6% on tie, 86% on suited tie.')}</p>
          </div>
        </Fenetre>
      )}
      <AideSurvol />
    </div>
  );
}

function AideSurvol() {
  const [aide, setAide] = useState<{ texte: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const sur = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const b = (e.target as Element | null)?.closest?.('.dt-zone') as HTMLElement | null;
      if (!b) return setAide(null);
      const r = b.getBoundingClientRect();
      setAide({ texte: nomMise(b.dataset.cle ?? ''), x: r.left + r.width / 2, y: r.top });
    };
    document.addEventListener('pointerover', sur);
    return () => document.removeEventListener('pointerover', sur);
  }, []);
  if (!aide?.texte) return null;
  return (
    <span className="dt-aide-zone" style={{ left: aide.x, top: aide.y }}>
      {aide.texte}
    </span>
  );
}
