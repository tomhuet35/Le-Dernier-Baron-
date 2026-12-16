/**
 * Le Grand Prix de Monaco 1929 (shared/grandprix.ts) : la Riviera, la machine aux rouleaux variables (6 rouleaux de 2 à
 * 6 cases et la tribune, jusqu'à 46 656 façons de gagner), ses cascades, le Turbo, les Stands, le drapeau à damier
 * et sa Pole Position, la course sur le circuit (le multiplicateur qui ne redescend jamais, les repères, le podium) et
 * les jackpots. Le Baron, en pilote, veille sur la machine ; la radio commente.
 *
 * Le serveur tire tout le tour (bonus compris) avant la moindre animation : l'écran le rejoue sans jamais rien y changer.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  cleGP,
  cleTribuneGP,
  CIRCUIT_GP,
  COUPE_GP,
  DEPASSEMENT_GP,
  DRAPEAUX_GP,
  FEUX_GP,
  GAIN_MAX_GP,
  GAINS_GP,
  ECHELLE_GAINS_GP,
  JACKPOTS_GP,
  JACKPOTS_LISTE_GP,
  MISES_GP,
  MULTI_POLE_GP,
  nombreFaconsGP,
  PAYANTS_GP,
  PODIUM_GP,
  RELANCE_GP,
  ROULEAUX_GP,
  STANDS_GP,
  TOURS_MAX_GP,
  type ChuteGP,
  type CourseGP,
  type ForcerGP,
  type GainGP,
  type GrilleGP,
  type HistoriqueGP,
  type JackpotGP,
  type PayantGP,
  type RepereGP,
  type StandsGP,
  type SymboleGP,
  type TourServeurGP,
} from '../../shared/grandprix';
import type { VueCasino } from '../../shared/casino';
import type { Appel } from './App';
import { BarreMachine } from './BarreMachine';
import { annoncerGain, fermerAnnonceGain, palierAnnonce } from './AnnonceGain';
import { abonnerReglages, changerReglages, lireReglages } from './reglages';
import { dollars, dollarsCourt, misesDuJoueur, misesVerrouillees, PluieLingots, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
import { tr } from './traduction';
import { Fenetre, jouerEffet, mouvementReduit } from './ui';
import './grandprix.css';

const CLE_MISE = 'baron-gp-mise';
const CLE_TURBO = 'baron-gp-turbo';
const CLE_SON = 'baron-gp-son';
const CLE_CODE = 'baron-gp-code-test';
const pause = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));
const IMG = (n: string) => `/cartes/${n}.webp`;
const court = (n: number) => dollarsCourt(n);

const IMAGE_SYMBOLE: Record<SymboleGP, string> = {
  pilote: 'gp-sym-pilote',
  bolide: 'gp-sym-bolide',
  trophee: 'gp-sym-trophee',
  casque: 'gp-sym-casque',
  a: 'gp-sym-a',
  r: 'gp-sym-r',
  d: 'gp-sym-d',
  v: 'gp-sym-v',
  dix: 'gp-sym-10',
  wild: 'gp-sym-wild',
  feu: 'gp-sym-feu',
  cle: 'gp-sym-cle',
};
const NOMS: Record<PayantGP, [string, string]> = {
  pilote: ['Pilote', 'Driver'],
  bolide: ['Bolide', 'Racer'],
  trophee: ['Trophée', 'Trophy'],
  casque: ['Casque', 'Helmet'],
  a: ['As', 'Ace'],
  r: ['Roi', 'King'],
  d: ['Dame', 'Queen'],
  v: ['Valet', 'Jack'],
  dix: ['Dix', 'Ten'],
};
const nomSymbole = (s: PayantGP) => tr(NOMS[s][0], NOMS[s][1]);
const NOMS_JP: Record<JackpotGP, [string, string]> = { bronze: ['BRONZE', 'BRONZE'], argent: ['ARGENT', 'SILVER'], or: ['OR', 'GOLD'], grandPrix: ['GRAND PRIX', 'GRAND PRIX'] };
const NOMS_REPERES: Record<RepereGP, [string, string]> = {
  sainteDevote: ['Sainte-Dévote', 'Sainte-Dévote'],
  casino: ['Le Casino', 'The Casino'],
  tunnel: ['Le Tunnel', 'The Tunnel'],
  chicane: ['La Chicane', 'The Chicane'],
  port: ['Le Port', 'The Harbour'],
  arrivee: ['L’Arrivée', 'The Finish'],
};

/** Toutes les images du jeu (préchargées à l'arrivée). */
export const IMAGES_GP = [
  'gp-fond-paysage', 'gp-fond-portrait', 'lg-gp', 'gp-baron', 'gp-baron-joie', 'gp-drapeau', 'gp-voiture-dessus', 'gp-carte-fond',
  ...Object.values(IMAGE_SYMBOLE),
  'gp-tribune', 'gp-pneu', 'gp-stand-fond', 'gp-podium', 'gp-coupe', 'gp-tsf',
  'gp-jp-bronze', 'gp-jp-argent', 'gp-jp-or', 'gp-jp-grandPrix',
  'gp-rep-sainteDevote', 'gp-rep-casino', 'gp-rep-tunnel', 'gp-rep-chicane', 'gp-rep-port', 'gp-rep-arrivee',
];

// « ?test » lu dès le chargement du site (avant que l'appli ne réécrive l'adresse), et retenu pour la session.
const TEST_A_L_OUVERTURE = typeof location !== 'undefined' && /test/i.test(location.search + location.hash);
try {
  if (TEST_A_L_OUVERTURE) sessionStorage.setItem('gp-test-dispo', '1');
} catch {
  /* navigation privée */
}

/** La hauteur d'un rouleau, en cases : les rouleaux 1 et 6 vont jusqu'en haut (à côté de la tribune, un peu plus haute). */
const HAUTEUR_ROULEAU = (r: number) => (r === 0 || r === ROULEAUX_GP - 1 ? 6.25 : 5);
const ALEA: SymboleGP[] = [...PAYANTS_GP, ...PAYANTS_GP, 'feu', 'cle'];
const ALEA_COURSE: SymboleGP[] = [...PAYANTS_GP, ...PAYANTS_GP, 'feu'];
const ALEA_TRIBUNE: SymboleGP[] = [...PAYANTS_GP, 'wild'];
const auHasard = (l: SymboleGP[]) => l[Math.floor(Math.random() * l.length)];

function grilleDepart(): GrilleGP {
  return {
    rouleaux: [
      ['a', 'pilote', 'dix', 'casque', 'r'],
      ['trophee', 'v', 'bolide', 'd'],
      ['r', 'casque', 'feu', 'pilote', 'v'],
      ['bolide', 'dix', 'trophee'],
      ['d', 'a', 'cle', 'pilote', 'r'],
      ['v', 'trophee', 'r', 'bolide', 'casque', 'a'],
    ],
    tribune: ['pilote', 'wild', 'trophee', 'bolide'],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Le circuit (la carte de la course) : 18 cases, du départ au port, dans une boîte de 300 × 200.

const BRUT: [number, number][] = [
  [150, 132], [175, 134], [200, 128], [205, 105], [212, 82], [225, 58], [248, 55], [262, 75], [255, 105],
  [240, 150], [215, 165], [185, 170], [160, 172], [135, 168], [110, 160], [90, 150], [95, 135], [115, 130],
];
const POINTS: [number, number][] = BRUT.map(([x, y]) => [26 + ((x - 90) / 172) * 248, 22 + ((y - 55) / 117) * 156]);
/** Le tracé lissé (Catmull-Rom fermé, en courbes de Bézier). */
const TRACE = (() => {
  const n = POINTS.length;
  const P = (i: number) => POINTS[(i + n) % n];
  let d = `M ${P(0)[0].toFixed(1)} ${P(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + ' Z';
})();
const angleVers = (i: number) => {
  const [a, b] = [POINTS[i], POINTS[(i + 1) % POINTS.length]];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
};

// ---------------------------------------------------------------------------------------------------------------
// La radio : le commentateur de Radio Monte-Carlo.

const RADIO: Record<string, [string, string][]> = {
  depart: [
    ['Les moteurs grondent sur le port… et c’est parti !', 'Engines roar across the harbour… and they’re off!'],
    ['Drapeau baissé ! Le Baron s’élance dans les rues de Monaco !', 'Flag down! The Baron storms into the streets of Monaco!'],
  ],
  sainteDevote: [['Sainte-Dévote, freinage tardif… quel aplomb !', 'Sainte-Dévote, braking late… what nerve!']],
  casino: [['Place du Casino ! La foule se lève, le multiplicateur double !', 'Casino Square! The crowd rises, the multiplier doubles!']],
  tunnel: [['Dans le tunnel, le moteur résonne… trois tours de plus !', 'Into the tunnel, the engine echoes… three more laps!']],
  chicane: [['La chicane ! Il plonge à l’intérieur… DÉPASSEMENT !', 'The chicane! He dives inside… OVERTAKE!']],
  port: [['Le long du port, les yachts saluent le Baron.', 'Along the harbour, the yachts salute the Baron.']],
  arrivee: [['Il franchit la ligne ! La Coupe du Prince est à lui !', 'He crosses the line! The Prince’s Cup is his!']],
  multi: [['Ça accélère, ça accélère !', 'Faster and faster!'], ['Le Baron ne lève pas le pied !', 'The Baron keeps his foot down!']],
  turbo: [['Un bolide surgit, plein gaz !', 'A racer bursts through, full throttle!']],
  stands: [['Arrêt aux stands ! Les mécaniciens s’affairent…', 'Pit stop! The mechanics rush in…']],
  pole: [['Pole Position ! Toute la grille est à lui !', 'Pole Position! The whole grid is his!']],
  podium: [['Le podium ! Champagne pour le Baron !', 'The podium! Champagne for the Baron!']],
  jackpot: [['Incroyable ! La tribune est en délire !', 'Unbelievable! The grandstand goes wild!']],
};

// ---------------------------------------------------------------------------------------------------------------
// Mise en page

const MQ_GRAND = '(min-aspect-ratio: 5 / 4) and (min-width: 640px)';
function useGrandEcran() {
  const [grand, setGrand] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(MQ_GRAND).matches);
  useEffect(() => {
    const m = window.matchMedia?.(MQ_GRAND);
    if (!m) return;
    const f = () => setGrand(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return grand;
}

/** La taille d'une case (--ch, --cw), d'après la place de la scène : la machine fait 6 rouleaux de large et 6 cases de haut. */
function useMiseEnPage(ecran: RefObject<HTMLDivElement | null>, scene: RefObject<HTMLDivElement | null>, grand: boolean, course: boolean) {
  useEffect(() => {
    const placer = () => {
      const sc = scene.current;
      const ec = ecran.current;
      if (!sc || !ec) return;
      const W = sc.clientWidth;
      const H = sc.clientHeight;
      if (W > 0 && H > 0) {
        // Grand écran : le Baron (ou la carte de la course), la machine et les jackpots côte à côte.
        // Téléphone : les jackpots (ou la course), la légende et la machine les uns sous les autres.
        const ch = Math.max(22, Math.floor(grand ? Math.min(H / 8.6, W / (course ? 16.6 : 15.5)) : Math.min(H / (course ? 11.15 : 9.85), W / 8.3)));
        ec.style.setProperty('--ch', `${ch}px`);
        ec.style.setProperty('--cw', `${Math.floor(ch * 1.25)}px`);
      }
    };
    placer();
    const ro = new ResizeObserver(placer);
    if (scene.current) ro.observe(scene.current);
    window.addEventListener('resize', placer);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', placer);
    };
  }, [ecran, scene, grand, course]);
}

// ---------------------------------------------------------------------------------------------------------------
// Petits morceaux

function Symbole({ s }: { s: SymboleGP }) {
  return <img className={`gp-symbole s-${s}`} src={IMG(IMAGE_SYMBOLE[s])} alt={s === 'wild' ? 'Wild' : s === 'feu' ? tr('Feux de départ', 'Starting lights') : s === 'cle' ? tr('Clé', 'Wrench') : nomSymbole(s)} draggable={false} />;
}

/** L'éclat doré (rayons Art déco qui tournent), derrière un gain. */
function Eclat({ className = '' }: { className?: string }) {
  return (
    <span className={`gp-eclat ${className}`} aria-hidden="true">
      <i />
      <s />
    </span>
  );
}

/** Le décor : la terrasse de Monte-Carlo, entre ses rideaux de velours. */
function Decor({ course }: { course: boolean }) {
  return (
    <div className={`gp-decor ${course ? 'course' : ''}`} aria-hidden="true">
      <div className="gp-decor-boite" />
    </div>
  );
}

/** La carte du circuit : le tracé, les repères, le bolide à sa case. */
function Carte({ position, tour, eclaire }: { position: number; tour: number; eclaire: RepereGP | null }) {
  const [x, y] = POINTS[position];
  return (
    <div className="gp-carte" aria-label={tr('Le circuit de Monaco', 'The Monaco circuit')}>
      <img className="gp-carte-fond" src={IMG('gp-carte-fond')} alt="" draggable={false} />
      <svg className="gp-carte-trace" viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true">
        <path d={TRACE} className="bord" />
        <path d={TRACE} className="piste" />
        <path d={TRACE} className="ligne" />
        <line x1={(POINTS[17][0] + POINTS[0][0]) / 2} y1={(POINTS[17][1] + POINTS[0][1]) / 2 - 7} x2={(POINTS[17][0] + POINTS[0][0]) / 2} y2={(POINTS[17][1] + POINTS[0][1]) / 2 + 7} className="damier" />
      </svg>
      {CIRCUIT_GP.map((r, i) =>
        r ? (
          <span key={i} className={`gp-repere ${r} ${eclaire === r ? 'eclaire' : ''}`} style={{ left: `${(POINTS[i][0] / 300) * 100}%`, top: `${(POINTS[i][1] / 200) * 100}%` }} title={tr(...NOMS_REPERES[r])}>
            <img src={IMG(`gp-rep-${r}`)} alt="" draggable={false} />
          </span>
        ) : null,
      )}
      <img className="gp-carte-voiture" src={IMG('gp-voiture-dessus')} alt="" draggable={false} style={{ left: `${(x / 300) * 100}%`, top: `${(y / 200) * 100}%`, rotate: `${angleVers(position)}deg` }} />
      <span className="gp-carte-tour">{tr(`Tour de circuit ${tour}`, `Circuit lap ${tour}`)}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Les règles, l'historique, le test

function Regles({ mise, onFermer, onReglages, onHistorique }: { mise: number; onFermer: () => void; onReglages: () => void; onHistorique: () => void }) {
  const g = (s: PayantGP, n: number) => court(GAINS_GP[s][n - 3] * ECHELLE_GAINS_GP * mise);
  const bornes = (t: [number, number][]) => `${court(Math.min(...t.map(([x]) => x)) * mise)} – ${court(Math.max(...t.map(([x]) => x)) * mise)}`;
  return (
    <Fenetre titre={tr('Règles et gains', 'Rules and payouts')} onFermer={onFermer} large>
      <div className="gp-regles">
        <div className="gp-regles-acces">
          <button type="button" onClick={onReglages}>
            {tr('⚙ Paramètres', '⚙ Settings')}
          </button>
          <button type="button" onClick={onHistorique}>
            {tr('Historique des tours', 'Spin history')}
          </button>
        </div>
        <p>
          {tr(
            `6 rouleaux de 2 à 6 cases (2 à 5 sous la tribune), et la tribune (4 cases) au-dessus des rouleaux 2 à 5 : jusqu'à 46 656 façons de gagner. Un symbole paie s'il se trouve sur 3 rouleaux qui se suivent ou plus, depuis le rouleau de gauche, n'importe où sur chaque rouleau. Le gain est multiplié par le nombre de façons (le produit, rouleau par rouleau, des cases qui portent le symbole). Gains d'une façon pour ta mise de ${dollars(mise)} :`,
            `6 reels of 2 to 6 cells (2 to 5 under the grandstand), and the grandstand (4 cells) above reels 2 to 5: up to 46,656 ways to win. A symbol pays when it lands on 3 adjacent reels or more, from the leftmost reel, anywhere on each reel. The win is multiplied by the number of ways (the product, reel by reel, of the cells showing the symbol). Payout of one way for your ${dollars(mise)} bet:`,
          )}
        </p>
        <div className="gp-table-gains">
          {PAYANTS_GP.map((s) => (
            <div key={s} className="gp-gain-ligne">
              <img src={IMG(IMAGE_SYMBOLE[s])} alt="" />
              <b>{nomSymbole(s)}</b>
              {[6, 5, 4, 3].map((n) => (
                <span key={n}>
                  {n}× <em>{g(s, n)}</em>
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="gp-regle">
          <img src={IMG('gp-sym-wild')} alt="" />
          <p>{tr('WILD, le Baron au volant : il ne tombe que dans la tribune, et remplace tous les symboles qui paient.', 'WILD, the Baron at the wheel: he only lands in the grandstand, and replaces every paying symbol.')}</p>
        </div>
        <div className="gp-regle">
          <span className="gp-regle-icone">⇣</span>
          <p>{tr('LES CASCADES : les symboles gagnants disparaissent, ceux du dessus tombent et de nouveaux arrivent. On recompte, tant que ça gagne.', 'CASCADES: winning symbols vanish, the ones above fall and new ones drop in. Wins are counted again, as long as they keep coming.')}</p>
        </div>
        <div className="gp-regle">
          <img src={IMG('gp-voiture-dessus')} alt="" className="tourne" />
          <p>{tr('LE TURBO : à n’importe quel tour, un bolide peut traverser un rouleau (2 à 5) et le changer entier, tribune comprise, en un symbole fort.', 'TURBO: on any spin, a racer may race through a reel (2 to 5) and turn all of it, grandstand included, into a high symbol.')}</p>
        </div>
        <div className="gp-regle">
          <img src={IMG('gp-sym-cle')} alt="" />
          <p>
            {tr(
              `LES STANDS : 3 clés ou plus (après les cascades). Trois pneus, choisis-en un : 3 clés ${bornes(STANDS_GP[3])}, 4 clés ${bornes(STANDS_GP[4])}, 5 clés ${bornes(STANDS_GP[5])}.`,
              `THE PITS: 3 wrenches or more (after the cascades). Three tyres, pick one: 3 wrenches ${bornes(STANDS_GP[3])}, 4 wrenches ${bornes(STANDS_GP[4])}, 5 wrenches ${bornes(STANDS_GP[5])}.`,
            )}
          </p>
        </div>
        <div className="gp-regle">
          <img src={IMG('gp-drapeau')} alt="" />
          <p>
            {tr(
              `LE DRAPEAU À DAMIER : à partir de la 3e cascade gagnante d’un tour, chaque cascade donne un drapeau. Ils sont gardés d’une visite à l’autre ; au ${DRAPEAUX_GP}e, un tour POLE POSITION : tous les rouleaux au plus haut (46 656 façons), et un multiplicateur qui part de ×2 et monte d’un cran à chaque cascade.`,
              `THE CHEQUERED FLAG: from the 3rd winning cascade of a spin, every cascade earns a flag. They are kept from one visit to the next; at ${DRAPEAUX_GP}, a POLE POSITION spin: every reel at full height (46,656 ways), and a multiplier that starts at ×2 and climbs at every cascade.`,
            )}
          </p>
        </div>
        <div className="gp-regle">
          <img src={IMG('gp-sym-feu')} alt="" />
          <p>
            {tr(
              `LA COURSE : 4, 5 ou 6 feux de départ (après les cascades) lancent ${FEUX_GP[4]}, ${FEUX_GP[5]} ou ${FEUX_GP[6]} tours gratuits. Le multiplicateur monte d’un cran à chaque cascade gagnante et ne redescend jamais ; à chaque cascade, le bolide avance d’une case sur le circuit : Sainte-Dévote +1 au multiplicateur, le Casino le double, le Tunnel +3 tours, la Chicane un dépassement (+${DEPASSEMENT_GP[0][0]} à +${DEPASSEMENT_GP[DEPASSEMENT_GP.length - 1][0]}), l’Arrivée la Coupe du Prince (${bornes(COUPE_GP)}). 4 feux pendant la course : +${RELANCE_GP} tours (${TOURS_MAX_GP} au plus). À la fin, le podium : 1re place (Coupe gagnée) ${court(PODIUM_GP.premier * mise)}, 2e (Chicane passée) ${court(PODIUM_GP.deuxieme * mise)}, 3e ${court(PODIUM_GP.troisieme * mise)}.`,
              `THE RACE: 4, 5 or 6 starting lights (after the cascades) launch ${FEUX_GP[4]}, ${FEUX_GP[5]} or ${FEUX_GP[6]} free laps. The multiplier climbs at every winning cascade and never goes down; at every cascade the racer moves one square on the circuit: Sainte-Dévote +1 to the multiplier, the Casino doubles it, the Tunnel +3 laps, the Chicane an overtake (+${DEPASSEMENT_GP[0][0]} to +${DEPASSEMENT_GP[DEPASSEMENT_GP.length - 1][0]}), the Finish the Prince’s Cup (${bornes(COUPE_GP)}). 4 lights during the race: +${RELANCE_GP} laps (${TOURS_MAX_GP} at most). At the end, the podium: 1st (Cup won) ${court(PODIUM_GP.premier * mise)}, 2nd (Chicane passed) ${court(PODIUM_GP.deuxieme * mise)}, 3rd ${court(PODIUM_GP.troisieme * mise)}.`,
            )}
          </p>
        </div>
        <div className="gp-jackpots-regle">
          {JACKPOTS_LISTE_GP.map((j) => (
            <span key={j}>
              <img src={IMG(`gp-jp-${j}`)} alt="" />
              <b>{tr(...NOMS_JP[j])}</b> {court(JACKPOTS_GP[j] * mise)}
            </span>
          ))}
        </div>
        <p>
          {tr(
            'Les jackpots du Podium (Bronze, Argent, Or) tombent au hasard sur n’importe quel tour. Le jackpot GRAND PRIX : la tribune remplie de 4 trophées, à n’importe quelle cascade.',
            'The Podium jackpots (Bronze, Silver, Gold) drop at random on any spin. The GRAND PRIX jackpot: the grandstand filled with 4 trophies, on any cascade.',
          )}
        </p>
        <p>
          {tr(
            'Bienvenue sur la piste : pendant tes 50 premiers tours au Grand Prix, tu vois chaque bonus au moins une fois (Turbo, Stands, course et Pole Position).',
            'Welcome to the track: during your first 50 spins on the Grand Prix, you get every bonus at least once (Turbo, Pits, race and Pole Position).',
          )}
        </p>
        <p className="gp-petit">
          {tr(
            `Retour moyen au joueur : 96 % environ (vérifié sur 10 millions de tours simulés). Gain plafonné à ${GAIN_MAX_GP.toLocaleString('fr-FR')} fois la mise par tour. Tous les résultats, la course et le pneu des Stands compris, sont tirés par le serveur avant l'animation. Argent fictif : rien ne se gagne ni ne se perd pour de vrai.`,
            `Return to player: about 96% (checked over 10 million simulated spins). Wins are capped at ${GAIN_MAX_GP.toLocaleString('en-US')} times the bet per spin. Every result, the race and the pit tyre included, is drawn by the server before the animation. Play money: nothing is won or lost for real.`,
          )}
        </p>
      </div>
    </Fenetre>
  );
}

const NOMS_BONUS: Record<string, [string, string]> = { turbo: ['Turbo', 'Turbo'], stands: ['Stands', 'Pits'], course: ['Course', 'Race'], pole: ['Pole Position', 'Pole Position'] };
function Historique({ liste, onFermer }: { liste: HistoriqueGP[]; onFermer: () => void }) {
  return (
    <Fenetre titre={tr('Historique des tours', 'Spin history')} onFermer={onFermer}>
      {!liste.length && <p>{tr('Aucun tour pour le moment.', 'No spins yet.')}</p>}
      <ul className="gp-historique">
        {liste.map((h) => (
          <li key={h.id} className={h.gain > 0 ? 'gagne' : ''}>
            <span>
              <b>{new Date(h.t).toLocaleTimeString(tr('fr-FR', 'en-GB'), { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b>
              <small title={h.id}>#{h.id.slice(0, 8)}</small>
            </span>
            <span>
              {tr('Mise', 'Bet')} {court(h.mise)}
            </span>
            <span className="gp-histo-gain">{h.gain > 0 ? `+${court(h.gain)}` : '—'}</span>
            <span className="gp-histo-bonus">
              {h.bonus.map((b) => (
                <i key={b}>{b.startsWith('jackpot-') ? `JACKPOT ${tr(...NOMS_JP[b.slice(8) as JackpotGP])}` : tr(...(NOMS_BONUS[b] ?? [b, b]))}</i>
              ))}
              {h.test && <i className="test">TEST</i>}
            </span>
          </li>
        ))}
      </ul>
    </Fenetre>
  );
}

function PanneauTest({ code, setCode, appel, onLancer, onFermer }: { code: string; setCode: (c: string) => void; appel: Appel; onLancer: (f: ForcerGP) => void; onFermer: () => void }) {
  const [etat, setEtat] = useState<string | null>(null);
  const verifier = async () => {
    const r = await appel('casino_grandprix_test', { code });
    setEtat(r.ok ? tr('Code accepté.', 'Code accepted.') : (r.erreur ?? tr('Refusé.', 'Refused.')));
  };
  const B = ({ f, children }: { f: ForcerGP; children: ReactNode }) => (
    <button type="button" onClick={() => onLancer(f)} disabled={!code}>
      {children}
    </button>
  );
  return (
    <Fenetre titre={tr('Interface de test', 'Test panel')} onFermer={onFermer}>
      <p className="gp-petit">{tr('Réservée aux essais : le serveur exige son code secret. Un tour de test ne débite ni ne verse rien.', 'For testing only: the server requires its secret code. A test spin neither debits nor pays anything.')}</p>
      <div className="gp-test-code">
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder={tr('Code secret', 'Secret code')} autoComplete="off" />
        <button type="button" onClick={() => void verifier()} disabled={!code}>
          {tr('Vérifier', 'Check')}
        </button>
      </div>
      {etat && <p>{etat}</p>}
      <div className="gp-test-boutons">
        <B f={{ turbo: true }}>Turbo</B>
        {[3, 4, 5].map((n) => (
          <B key={`s${n}`} f={{ stands: n as 3 | 4 | 5 }}>
            {tr('Stands', 'Pits')} ({n})
          </B>
        ))}
        {[4, 5, 6].map((n) => (
          <B key={`c${n}`} f={{ course: n as 4 | 5 | 6 }}>
            {tr('Course', 'Race')} ({n})
          </B>
        ))}
        <B f={{ pole: true }}>Pole Position</B>
        {JACKPOTS_LISTE_GP.map((j) => (
          <B key={j} f={{ jackpot: j }}>
            Jackpot {tr(...NOMS_JP[j])}
          </B>
        ))}
        <B f={{ course: 4, stands: 3, turbo: true }}>{tr('Tout à la fois', 'Everything at once')}</B>
      </div>
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Le jeu

type Defile = { bandes: SymboleGP[][]; tribunes: SymboleGP[][]; nf: number[]; nd: number[]; durees: number[]; cle: number };
interface HudCourse {
  tour: number;
  total: number;
  multi: number;
  monte: number;
  gain: number;
  plus: number;
  position: number;
  boucle: number;
  eclaire: RepereGP | null;
}
interface VueStands {
  s: StandsGP;
  choisi: number | null;
  revele: boolean;
  fin: boolean;
}
type Annonce = { titre: string; sous?: string; classe: string; cle: number; image?: string };

export function JeuGrandPrix({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  void onRetour;
  const [mise, setMise] = useState(() => {
    const m = Number(localStorage.getItem(CLE_MISE));
    if (misesDuJoueur(MISES_GP).includes(m)) return m;
    const ok = misesDuJoueur(MISES_GP).filter((x) => x <= Math.max(MISES_GP[0], vue.solde / 50));
    return ok[ok.length - 1] ?? MISES_GP[0];
  });
  const [grille, setGrille] = useState<GrilleGP>(grilleDepart);
  const grilleAffichee = useRef<GrilleGP>(grille);
  grilleAffichee.current = grille;
  const [defile, setDefile] = useState<Defile | null>(null);
  const [roule, setRoule] = useState(false);
  const [arretes, setArretes] = useState(ROULEAUX_GP);
  const [attente, setAttente] = useState<number[]>([]);
  const [chutes, setChutes] = useState<{ d: Record<string, number>; cle: number } | null>(null);
  const [explose, setExplose] = useState<Set<string>>(new Set());
  const [gagnantes, setGagnantes] = useState<Set<string>>(new Set());
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<{ gain: number; texte: string } | null>(null);
  const [drapeaux, setDrapeaux] = useState(0);
  const [drapeauPose, setDrapeauPose] = useState(0);
  const [turboRoute, setTurboRoute] = useState<{ rouleau: number; cle: number } | null>(null);
  const [turboCol, setTurboCol] = useState<number | null>(null);
  const [course, setCourse] = useState<HudCourse | null>(null);
  const [pole, setPole] = useState<{ multi: number; monte: number } | null>(null);
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const [feux, setFeux] = useState<{ n: number; tours: number; allumes: number; vert: boolean; cle: number } | null>(null);
  const [stands, setStands] = useState<VueStands | null>(null);
  const [podium, setPodium] = useState<{ c: CourseGP; cle: number } | null>(null);
  const [jackpot, setJackpot] = useState<{ j: JackpotGP; montant: number; cle: number } | null>(null);
  const [radio, setRadio] = useState<{ texte: string; cle: number } | null>(null);
  const [joie, setJoie] = useState(false);
  const [fete, setFete] = useState<{ cle: number; n: number } | null>(null);
  const [panneau, setPanneau] = useState<'regles' | 'reglages' | 'historique' | 'test' | null>(null);
  const [historique, setHistorique] = useState<HistoriqueGP[]>([]);
  const [modeTest, setModeTest] = useState(false);
  const testDispo = useMemo(() => {
    try {
      return TEST_A_L_OUVERTURE || sessionStorage.getItem('gp-test-dispo') === '1';
    } catch {
      return TEST_A_L_OUVERTURE;
    }
  }, []);
  const [codeTest, setCodeTestBrut] = useState(() => {
    try {
      return sessionStorage.getItem(CLE_CODE) ?? '';
    } catch {
      return '';
    }
  });
  const setCodeTest = (c: string) => {
    setCodeTestBrut(c);
    try {
      sessionStorage.setItem(CLE_CODE, c);
    } catch {
      /* rien */
    }
  };
  const ecranRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const grand = useGrandEcran();
  useMiseEnPage(ecranRef, sceneRef, grand, !!course);
  const [turbo, setTurbo] = useState(() => localStorage.getItem(CLE_TURBO) === '1');
  const basculerTurbo = () =>
    setTurbo((t) => {
      try {
        localStorage.setItem(CLE_TURBO, t ? '0' : '1');
      } catch {
        /* rien */
      }
      return !t;
    });
  const [reglages, setReglages] = useState(lireReglages);
  useEffect(() => abonnerReglages(setReglages), []);
  const sonActif = reglages.effets > 0 || reglages.musique > 0;
  const basculer = (quoi: 'effets' | 'musique' | 'tout') => {
    const r = lireReglages();
    let avant = { effets: 100, musique: 100 };
    try {
      avant = { ...avant, ...JSON.parse(localStorage.getItem(CLE_SON) ?? '{}') };
    } catch {
      /* valeurs par défaut */
    }
    const garder = (v: { effets: number; musique: number }) => {
      try {
        localStorage.setItem(CLE_SON, JSON.stringify(v));
      } catch {
        /* rien */
      }
    };
    if (quoi === 'tout') {
      if (r.effets > 0 || r.musique > 0) {
        garder({ effets: r.effets || avant.effets, musique: r.musique || avant.musique });
        changerReglages({ effets: 0, musique: 0 });
      } else changerReglages({ effets: avant.effets || 100, musique: avant.musique || 100 });
      return;
    }
    if (r[quoi] > 0) {
      garder({ ...avant, [quoi]: r[quoi] });
      changerReglages({ [quoi]: 0 });
    } else changerReglages({ [quoi]: avant[quoi] || 100 });
  };

  const vivant = useRef(true);
  const delaiAuto = useRef(400);
  const cle = useRef(1);
  const reveilClic = useRef<(() => void) | null>(null);
  const reveilPneu = useRef<((i: number) => void) | null>(null);
  const radioMinuterie = useRef(0);
  useEffect(() => {
    vivant.current = true;
    for (const n of IMAGES_GP) new Image().src = IMG(n);
    return () => {
      vivant.current = false;
      reveilClic.current?.();
      reveilPneu.current?.(0);
      window.clearTimeout(radioMinuterie.current);
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_MISE, String(mise));
    } catch {
      /* rien */
    }
  }, [mise]);

  const reduit = mouvementReduit();
  const rapide = () => turbo || reduit;
  const attendre = (ms: number) => pause(rapide() ? Math.round(ms * 0.45) : ms);
  const attendreClic = (delai?: number) =>
    new Promise<void>((ok) => {
      let fait = false;
      const fin = () => {
        if (fait) return;
        fait = true;
        reveilClic.current = null;
        ok();
      };
      reveilClic.current = fin;
      if (delai) window.setTimeout(fin, delai);
    });
  const toucher = () => reveilClic.current?.();
  const solde = useSoldeAnime(Math.max(0, vue.solde - masque));

  /** Le commentateur de la radio : une phrase, quelques secondes. */
  const commenter = (quoi: keyof typeof RADIO) => {
    const l = RADIO[quoi];
    const k = cle.current++;
    const [fr, en] = l[k % l.length];
    setRadio({ texte: tr(fr, en), cle: k });
    window.clearTimeout(radioMinuterie.current);
    radioMinuterie.current = window.setTimeout(() => vivant.current && setRadio(null), 3600);
  };

  // ----- Les rouleaux -----

  const effacer = () => {
    setGagnantes(new Set());
    setExplose(new Set());
  };

  /** Fait tourner les rouleaux (et la tribune) jusqu'à la grille donnée. */
  const tourner = async (finale: GrilleGP, opts: { course?: boolean; pole?: boolean } = {}) => {
    setChutes(null);
    effacer();
    if (reduit) {
      setGrille(finale);
      setArretes(ROULEAUX_GP);
      jouerEffet('machine_arret');
      await pause(150);
      return;
    }
    // L'attente : 3 feux de départ déjà là (ou 2 clés), les rouleaux suivants tournent plus longtemps.
    const durees: number[] = [];
    const chauds: number[] = [];
    let fin = turbo ? 420 : opts.course ? 720 : 860;
    let f = 0;
    let c = 0;
    for (let r = 0; r < ROULEAUX_GP; r++) {
      if (r) fin += turbo ? 110 : opts.course ? 190 : 230;
      if (!turbo && (f >= 3 || (!opts.course && c >= 2))) {
        fin += 950;
        chauds.push(r);
      }
      durees.push(fin);
      f += finale.rouleaux[r].filter((s) => s === 'feu').length;
      c += finale.rouleaux[r].filter((s) => s === 'cle').length;
    }
    const depart = grilleAffichee.current;
    const alea = opts.course ? ALEA_COURSE : ALEA;
    const bandes = finale.rouleaux.map((col, r) => {
      const n = 9 + r * 3 + (chauds.includes(r) ? 8 : 0);
      return [...col, ...Array.from({ length: n }, () => auHasard(alea)), ...(depart.rouleaux[r] ?? col)];
    });
    const tribunes = finale.tribune.map((s, i) => [s, ...Array.from({ length: 8 + (i + 1) * 3 + (chauds.includes(i + 1) ? 8 : 0) }, () => auHasard(ALEA_TRIBUNE)), depart.tribune[i] ?? s]);
    setArretes(0);
    setAttente([]);
    setDefile({ bandes, tribunes, nf: finale.rouleaux.map((col) => col.length), nd: finale.rouleaux.map((col, r) => (depart.rouleaux[r] ?? col).length), durees, cle: cle.current++ });
    setRoule(false);
    await pause(40);
    setRoule(true);
    const t0 = performance.now();
    for (let r = 0; r < ROULEAUX_GP; r++) {
      if (chauds[0] === r) {
        setAttente(chauds);
        jouerEffet('suspense');
      }
      await pause(Math.max(0, durees[r] - (performance.now() - t0)));
      if (!vivant.current) return;
      setArretes(r + 1);
      setGrille((g) => ({ rouleaux: g.rouleaux.map((col, k) => (k === r ? finale.rouleaux[r] : col)), tribune: g.tribune.map((s, i) => (i === r - 1 ? finale.tribune[i] : s)) }));
      const col = finale.rouleaux[r];
      jouerEffet(col.includes('feu') ? 'fc_ting' : col.includes('cle') ? 'bw_poincon' : 'machine_arret');
    }
    setAttente([]);
    setGrille(finale);
    setDefile(null);
    setRoule(false);
    void opts.pole;
    await pause(120);
  };

  /** Une cascade : les gagnants brillent, éclatent, et la grille d'après tombe (de combien de cases chacune). */
  const cascader = async (avant: GrilleGP, cases: string[], apres: GrilleGP) => {
    const retirer = new Set(cases);
    setExplose(retirer);
    jouerEffet('jeton');
    await attendre(420);
    if (!vivant.current) return;
    const d: Record<string, number> = {};
    avant.rouleaux.forEach((col, r) => {
      const restent = col.map((_, l) => l).filter((l) => !retirer.has(cleGP(r, l)));
      const k = col.length - restent.length;
      for (let j = 0; j < col.length; j++) d[cleGP(r, j)] = j < k ? k : j - restent[j - k];
    });
    avant.tribune.forEach((_, i) => {
      if (retirer.has(cleTribuneGP(i))) d[cleTribuneGP(i)] = 1;
    });
    setExplose(new Set());
    setGagnantes(new Set());
    setChutes({ d, cle: cle.current++ });
    setGrille(apres);
    await attendre(reduit ? 120 : 460);
  };

  const texteGains = (gains: GainGP[], multi: number) => {
    const tri = [...gains].sort((a, b) => b.gain - a.gain);
    const p = tri
      .slice(0, 2)
      .map((x) => tr(`${x.longueur}× ${nomSymbole(x.symbole)} · ${x.facons.toLocaleString('fr-FR')} façon${x.facons > 1 ? 's' : ''}`, `${x.longueur}× ${nomSymbole(x.symbole)} · ${x.facons.toLocaleString('en-US')} way${x.facons > 1 ? 's' : ''}`))
      .join('  +  ');
    return `${p}${tri.length > 2 ? '  …' : ''}${multi > 1 ? `  ×${multi}` : ''}`;
  };

  /**
   * Joue les cascades d'une chute. `apresEtape(i)` : ce qui suit chaque cascade (les drapeaux, le bolide sur le
   * circuit…). Rend le gain des cascades.
   */
  const jouerEtapes = async (c: ChuteGP, cumulAvant: number, apresEtape?: (i: number, cumul: number) => Promise<void>, extra: () => number = () => 0) => {
    let cumul = cumulAvant;
    let g = c.turbo?.grille ?? c.depart;
    if (c.grandPrix?.etape === -1) await feterJackpot('grandPrix', c.grandPrix.gain);
    for (const [i, e] of c.etapes.entries()) {
      if (!vivant.current) return cumul;
      setGagnantes(new Set(e.cases));
      cumul += e.gain;
      setResultat({ gain: cumul + extra(), texte: `${texteGains(e.gains, e.multi)}  ·  +${court(e.gain)}` });
      jouerEffet(e.gain >= 5 * mise ? 'bandit_gain' : 'machine_pieces');
      if (e.gain >= 10 * mise) setFete({ cle: cle.current++, n: e.gain >= 40 * mise ? 26 : 10 });
      await attendre(950);
      if (!vivant.current) return cumul;
      await cascader(g, e.cases, e.apres);
      g = e.apres;
      if (apresEtape) await apresEtape(i, cumul);
      if (c.grandPrix?.etape === i) await feterJackpot('grandPrix', c.grandPrix.gain);
    }
    return cumul;
  };

  // ----- Les fonctions -----

  /** Le Turbo : le bolide descend un rouleau ; derrière lui, les cases changent. */
  const jouerTurbo = async (t: NonNullable<ChuteGP['turbo']>) => {
    commenter('turbo');
    setTurboRoute({ rouleau: t.rouleau, cle: cle.current++ });
    jouerEffet('ev_passage');
    await attendre(520);
    if (!vivant.current) return;
    setTurboCol(t.rouleau);
    setGrille(t.grille);
    setResultat((r) => ({ gain: r?.gain ?? 0, texte: tr(`TURBO ! Rouleau ${t.rouleau + 1} : ${nomSymbole(t.symbole)}`, `TURBO! Reel ${t.rouleau + 1}: ${nomSymbole(t.symbole)}`) }));
    await attendre(900);
    setTurboRoute(null);
    setTurboCol(null);
  };

  const feterJackpot = async (j: JackpotGP, montant: number) => {
    commenter('jackpot');
    setJackpot({ j, montant, cle: cle.current++ });
    setJoie(true);
    jouerEffet('bw_jackpot');
    window.setTimeout(() => vivant.current && jouerEffet('course_foule'), 600);
    await attendreClic(rapide() ? 2600 : 5200);
    setJackpot(null);
  };

  /** Une annonce au milieu de l'écran (Course, Pole Position, Stands…). */
  const annoncer = async (a: Omit<Annonce, 'cle'>, ms: number) => {
    setAnnonce({ ...a, cle: cle.current++ });
    jouerEffet('casino_annonce');
    await attendreClic(rapide() ? Math.round(ms * 0.6) : ms);
    setAnnonce(null);
  };

  /** Les Stands : trois pneus ; le joueur touche celui qu'il veut, le serveur a déjà tiré ce qu'il contient. */
  const jouerStands = async (s: StandsGP) => {
    commenter('stands');
    jouerEffet('ex_freins');
    setStands({ s, choisi: null, revele: false, fin: false });
    const auto = tours.auto.actif || modeTestRef.current;
    const choisi = await new Promise<number>((ok) => {
      let fait = false;
      const f = (i: number) => {
        if (fait) return;
        fait = true;
        reveilPneu.current = null;
        ok(i);
      };
      reveilPneu.current = f;
      window.setTimeout(() => f(Math.floor(Math.random() * 3)), auto ? 1400 : 15000);
    });
    if (!vivant.current) return;
    setStands((v) => (v ? { ...v, choisi } : v));
    jouerEffet('cf_ouvre');
    await pause(650);
    setStands((v) => (v ? { ...v, revele: true } : v));
    jouerEffet(s.x >= 20 ? 'bandit_gain' : 'machine_pieces');
    await attendre(1300);
    setStands((v) => (v ? { ...v, fin: true } : v));
    await attendreClic(rapide() ? 1300 : 2600);
    setStands(null);
  };

  /** La course : les feux de départ, puis les tours gratuits, le bolide sur le circuit, et le podium. */
  const jouerCourse = async (c: CourseGP, cumulAvant: number) => {
    effacer();
    tours.arreter();
    // Les feux de départ : trois feux rouges s'allument, puis le vert.
    const k = cle.current++;
    setFeux({ n: c.depart, tours: c.depart, allumes: 0, vert: false, cle: k });
    jouerEffet('course_foule');
    for (let i = 1; i <= 3; i++) {
      await attendre(620);
      if (!vivant.current) return cumulAvant;
      setFeux((f) => (f ? { ...f, allumes: i } : f));
      jouerEffet('bw_poincon');
    }
    await attendre(700);
    setFeux((f) => (f ? { ...f, vert: true } : f));
    jouerEffet('course_depart');
    window.setTimeout(() => vivant.current && jouerEffet('ev_moteur'), 250);
    commenter('depart');
    await attendreClic(rapide() ? 900 : 1700);
    setFeux(null);
    let cumul = cumulAvant;
    let gainCourse = 0;
    let total = c.depart;
    setCourse({ tour: 0, total, multi: 1, monte: 0, gain: 0, plus: 0, position: 0, boucle: 1, eclaire: null });
    for (const [i, t] of c.tours.entries()) {
      if (!vivant.current) return cumul;
      setCourse((h) => (h ? { ...h, tour: i + 1, plus: 0, eclaire: null } : h));
      jouerEffet('machine_levier');
      await tourner(t.chute.depart, { course: true });
      if (!vivant.current) return cumul;
      let coupe = 0;
      const avant = cumul;
      cumul = await jouerEtapes(t.chute, cumul, async (j, enCours) => {
        const p = t.pas[j];
        setCourse((h) => (h ? { ...h, gain: gainCourse + enCours - avant + coupe } : h));
        // Le bolide avance d'une case ; le multiplicateur monte (et le repère fait son effet).
        setCourse((h) => (h ? { ...h, position: p.case, multi: p.multi, monte: h.monte + 1, eclaire: p.repere, boucle: h.boucle + (p.repere === 'arrivee' ? 1 : 0) } : h));
        jouerEffet('bw_multi');
        if (p.repere) {
          commenter(p.repere);
          const n = NOMS_REPERES[p.repere];
          const effet =
            p.repere === 'sainteDevote'
              ? '+1'
              : p.repere === 'casino'
                ? '×2'
                : p.repere === 'tunnel'
                  ? tr(`+${p.tours ?? 0} TOURS`, `+${p.tours ?? 0} LAPS`)
                  : p.repere === 'chicane'
                    ? tr(`DÉPASSEMENT +${p.depassement}`, `OVERTAKE +${p.depassement}`)
                    : p.repere === 'arrivee'
                      ? `+${court((p.coupe ?? 0) * miseTour.current)}`
                      : '';
          setResultat((r) => ({ gain: r?.gain ?? cumul, texte: `${tr(...n).toUpperCase()}${effet ? `  ${effet}` : ''}` }));
          jouerEffet(p.repere === 'tunnel' ? 'ex_tunnel' : p.repere === 'arrivee' ? 'fn_fanfare' : p.repere === 'casino' ? 'course_foule' : 'ev_passage');
          if (p.tours) {
            total += p.tours;
            setCourse((h) => (h ? { ...h, total, plus: p.tours ?? 0 } : h));
          }
          if (p.coupe) {
            coupe += p.coupe * miseTour.current;
            setResultat({ gain: enCours + coupe, texte: tr(`COUPE DU PRINCE  +${court(p.coupe * miseTour.current)}`, `PRINCE’S CUP  +${court(p.coupe * miseTour.current)}`) });
            setFete({ cle: cle.current++, n: 18 });
          }
          await attendre(p.repere === 'arrivee' ? 1500 : 900);
        } else await attendre(260);
      }, () => coupe);
      cumul += coupe + (t.chute.grandPrix ? t.chute.grandPrix.gain : 0);
      gainCourse += cumul - avant;
      if (t.total > total) {
        const n = t.total - total;
        total = t.total;
        setCourse((h) => (h ? { ...h, total, plus: n } : h));
        setResultat({ gain: cumul, texte: tr(`FEUX DE DÉPART : +${n} TOURS`, `STARTING LIGHTS: +${n} LAPS`) });
        jouerEffet('casino_annonce');
        await attendre(1200);
      }
      setCourse((h) => (h ? { ...h, gain: gainCourse, eclaire: null } : h));
      if (t.chute.etapes.length === 0) await attendre(350);
    }
    if (!vivant.current) return cumul;
    // Le podium.
    commenter('podium');
    setJoie(true);
    setPodium({ c, cle: cle.current++ });
    jouerEffet(c.podium.place === 1 ? 'fn_fanfare' : 'fci_bravo');
    window.setTimeout(() => vivant.current && jouerEffet('course_foule'), 500);
    await attendreClic(rapide() ? 2600 : 5000);
    setPodium(null);
    setCourse(null);
    setJoie(false);
    return cumul + c.podium.gain;
  };

  // ----- Un tour -----

  const modeTestRef = useRef(false);
  const miseTour = useRef(mise);
  const lancer = async (forcer?: ForcerGP) => {
    if (occupe) return;
    if (!forcer && mise > vue.solde) {
      setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough balance for this bet.'));
      tours.arreter();
      return;
    }
    setOccupe(true);
    setErreur(null);
    effacer();
    setResultat(null);
    setJoie(false);
    jouerEffet('machine_levier');
    const r = (await appel('casino_grandprix', forcer ? { mise, test: { code: codeTest, forcer } } : { mise })) as { ok: boolean; erreur?: string; grandprix?: TourServeurGP; casino?: VueCasino };
    if (!vivant.current) return;
    if (!r.ok || !r.grandprix) {
      if (r.casino) onVue(r.casino);
      setErreur(r.erreur ?? tr('La machine ne répond pas.', 'The machine is not responding.'));
      tours.arreter();
      setOccupe(false);
      return;
    }
    const t = r.grandprix;
    miseTour.current = t.mise;
    setModeTest(t.test);
    modeTestRef.current = t.test;
    if (!t.test) setMasque(t.gain);
    if (r.casino) onVue(r.casino);
    const bonus = [...(t.base.turbo ? ['turbo'] : []), ...(t.stands ? ['stands'] : []), ...(t.course ? ['course'] : []), ...(t.pole ? ['pole'] : []), ...(t.podium ? [`jackpot-${t.podium.j}`] : []), ...(t.base.grandPrix || t.pole?.grandPrix || t.course?.tours.some((x) => x.chute.grandPrix) ? ['jackpot-grandPrix'] : [])];
    setHistorique((h) => [{ id: t.id, t: Date.now(), mise: t.mise, gain: t.gain, bonus, ...(t.test ? { test: true as const } : {}) }, ...h].slice(0, 30));
    setDrapeaux(t.drapeaux.avant);
    await tourner(t.base.depart);
    if (!vivant.current) return;
    if (t.base.turbo) await jouerTurbo(t.base.turbo);
    if (!vivant.current) return;
    let cumul = await jouerEtapes(t.base, 0, async (i) => {
      // Le drapeau à damier : dès la 3e cascade gagnante.
      if (i >= 2) {
        setDrapeaux((d) => Math.min(DRAPEAUX_GP, d + 1));
        setDrapeauPose((n) => n + 1);
        jouerEffet('fc_ting');
        if (i === 2) commenter('multi');
      }
    });
    cumul += t.base.grandPrix?.gain ?? 0;
    if (!vivant.current) return;
    // Les feux et les clés qui lancent un bonus brillent un instant.
    const declencheurs = [...(t.base.feux.length >= 4 ? t.base.feux : []), ...(t.base.cles.length >= 3 ? t.base.cles : [])];
    if (declencheurs.length) {
      setGagnantes(new Set(declencheurs));
      setResultat({
        gain: cumul,
        texte: [t.course ? tr(`${t.base.feux.length} FEUX : LA COURSE !`, `${t.base.feux.length} LIGHTS: THE RACE!`) : '', t.stands ? tr(`${t.base.cles.length} CLÉS : LES STANDS !`, `${t.base.cles.length} WRENCHES: THE PITS!`) : ''].filter(Boolean).join('  ·  '),
      });
      jouerEffet('casino_annonce');
      await attendre(1500);
      setGagnantes(new Set());
    }
    if (t.podium) {
      await feterJackpot(t.podium.j, t.podium.gain);
      cumul += t.podium.gain;
    }
    if (!vivant.current) return;
    if (t.stands) {
      await jouerStands(t.stands);
      cumul += t.stands.gain;
      setResultat({ gain: cumul, texte: tr(`STANDS  +${court(t.stands.gain)}`, `PITS  +${court(t.stands.gain)}`) });
    }
    if (!vivant.current) return;
    if (t.course) cumul = await jouerCourse(t.course, cumul);
    if (!vivant.current) return;
    if (t.pole) {
      tours.arreter();
      setDrapeaux(DRAPEAUX_GP);
      commenter('pole');
      await annoncer({ titre: 'POLE POSITION', sous: tr('46 656 façons · multiplicateur dès ×2, il monte à chaque cascade', '46,656 ways · multiplier from ×2, climbing at every cascade'), classe: 'pole', image: 'gp-drapeau' }, 2600);
      setDrapeaux(0);
      setPole({ multi: MULTI_POLE_GP, monte: 0 });
      await tourner(t.pole.depart, { pole: true });
      cumul = await jouerEtapes(t.pole, cumul, async (i) => {
        setPole((p) => (p ? { multi: (t.pole!.etapes[i]?.multi ?? 1) + 1, monte: p.monte + 1 } : p));
        jouerEffet('bw_multi');
      });
      cumul += t.pole.grandPrix?.gain ?? 0;
      await attendre(700);
      setPole(null);
    }
    if (!vivant.current) return;
    setDrapeaux(t.drapeaux.apres);
    effacer();
    setMasque(0);
    setResultat(t.gain > 0 ? { gain: t.gain, texte: t.plafonne ? tr(`Gain plafonné à ${GAIN_MAX_GP.toLocaleString('fr-FR')} fois la mise`, `Win capped at ${GAIN_MAX_GP.toLocaleString('en-US')}× the bet`) : '' } : null);
    if (t.gain >= 20 * t.mise) setJoie(true);
    if (!t.test && palierAnnonce(t.gain, t.mise) && vivant.current) await annoncerGain(t.gain, t.mise);
    if (!vivant.current) return;
    delaiAuto.current = turbo ? (t.gain > 0 ? 450 : 150) : t.gain > 0 ? 900 : 380;
    setOccupe(false);
  };

  /** L'historique et les drapeaux à damier de ce joueur (gardés par le serveur). */
  useEffect(() => {
    void (async () => {
      const r = (await appel('casino_grandprix_vue')) as { ok: boolean; grandprix?: { historique: HistoriqueGP[]; drapeaux: number } };
      if (!vivant.current || !r.ok || !r.grandprix) return;
      setHistorique(r.grandprix.historique);
      setDrapeaux(r.grandprix.drapeaux);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enScene = !!(annonce || feux || stands || podium || jackpot);
  const tours = useToursAuto({ pret: !occupe && !enScene, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: false, fermerFete: fermerAnnonceGain });

  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      const cible = ev.target as HTMLElement | null;
      if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'BUTTON' || cible.isContentEditable)) return;
      if (panneau) return;
      ev.preventDefault();
      if (reveilClic.current) toucher();
      else if (!occupe && !enScene) void lancer();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  // ----- L'affichage -----

  const facons = nombreFaconsGP(grille);
  const nFeux = defile ? 0 : grille.rouleaux.flat().filter((s) => s === 'feu').length;
  const nCles = defile ? 0 : grille.rouleaux.flat().filter((s) => s === 'cle').length;

  const jackpots = (
    <div className="gp-jackpots" aria-label={tr('Les jackpots', 'The jackpots')}>
      {[...JACKPOTS_LISTE_GP].reverse().map((j) => (
        <span key={j} className={`gp-jackpot ${j}`}>
          <img src={IMG(`gp-jp-${j}`)} alt="" draggable={false} />
          <b>
            <small>{tr(...NOMS_JP[j])}</small>
            {court(JACKPOTS_GP[j] * mise)}
          </b>
        </span>
      ))}
    </div>
  );

  const multiCourant = course?.multi ?? pole?.multi ?? 1;
  const hud = course ? (
    <div className="gp-hud">
      <span className="gp-hud-case">
        <small>{tr('TOURS', 'LAPS')}</small>
        <b>
          {course.tour} / {course.total}
        </b>
        {course.plus > 0 && <em key={`${course.total}`}>+{course.plus}</em>}
      </span>
      <span key={course.monte} className={`gp-hud-multi ${course.monte ? 'monte' : ''}`}>
        ×{multiCourant}
      </span>
      <span className="gp-hud-case">
        <small>{tr('COURSE', 'RACE')}</small>
        <b>{court(course.gain)}</b>
      </span>
    </div>
  ) : pole ? (
    <div className="gp-hud">
      <span className="gp-hud-case">
        <small>POLE</small>
        <b>{tr('46 656', '46,656')}</b>
      </span>
      <span key={pole.monte} className={`gp-hud-multi ${pole.monte ? 'monte' : ''}`}>
        ×{multiCourant}
      </span>
    </div>
  ) : (
    <div className="gp-legende" aria-label={tr('Les fonctions', 'The features')}>
      <span className={`gp-puce feu ${nFeux >= 3 ? 'chaude' : ''} ${nFeux >= 4 ? 'pleine' : ''}`}>
        <img src={IMG('gp-sym-feu')} alt="" />
        <span className="gp-puce-texte">
          <b>{tr('COURSE', 'RACE')}</b>
          <i aria-label={`${nFeux} / 4`}>
            {[0, 1, 2, 3].map((n) => (
              <s key={n} className={nFeux > n ? 'on' : ''} />
            ))}
          </i>
        </span>
      </span>
      <span className="gp-facons" aria-label={tr(`${facons} façons de gagner`, `${facons} ways to win`)}>
        <b key={facons}>{facons.toLocaleString(tr('fr-FR', 'en-US'))}</b>
        <small>{tr('FAÇONS DE GAGNER', 'WAYS TO WIN')}</small>
      </span>
      <span className={`gp-puce cle ${nCles >= 2 ? 'chaude' : ''} ${nCles >= 3 ? 'pleine' : ''}`}>
        <img src={IMG('gp-sym-cle')} alt="" />
        <span className="gp-puce-texte">
          <b>{tr('STANDS', 'PITS')}</b>
          <i aria-label={`${nCles} / 3`}>
            {[0, 1, 2].map((n) => (
              <s key={n} className={nCles > n ? 'on' : ''} />
            ))}
          </i>
        </span>
      </span>
    </div>
  );

  const jaugeDrapeaux = (
    <div className={`gp-drapeaux ${drapeaux >= DRAPEAUX_GP ? 'pleine' : ''}`} aria-label={tr(`Drapeaux à damier : ${drapeaux} sur ${DRAPEAUX_GP}`, `Chequered flags: ${drapeaux} of ${DRAPEAUX_GP}`)}>
      <span className="gp-drapeaux-haut">
        <img key={drapeauPose} className={drapeauPose ? 'pose' : ''} src={IMG('gp-drapeau')} alt="" draggable={false} />
        <b>
          {Math.min(drapeaux, DRAPEAUX_GP)}/{DRAPEAUX_GP}
        </b>
        <small>POLE</small>
      </span>
      <span className="gp-drapeaux-pilules" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => {
          const n = Math.min(drapeaux, DRAPEAUX_GP) - (i * DRAPEAUX_GP) / 10;
          return <i key={i} className={n >= DRAPEAUX_GP / 10 ? 'on' : n > 0 ? 'mi' : ''} />;
        })}
      </span>
    </div>
  );

  const caseVue = (k: string, s: SymboleGP, extra: string) => {
    const d = chutes?.d[k];
    const gagne = gagnantes.has(k);
    return (
      <div
        key={`${k}-${d !== undefined && d > 0 ? chutes!.cle : 0}`}
        className={`gp-case ${extra} ${gagne ? 'gagne' : gagnantes.size && !gagne ? 'eteinte' : ''} ${explose.has(k) ? 'explose' : ''} ${d ? 'tombe' : ''}`}
        style={d ? ({ '--d': d } as CSSProperties) : undefined}
      >
        <Symbole s={s} />
      </div>
    );
  };

  const fenetre = (
    <div className="gp-fenetre">
      {grille.rouleaux.map((col, r) => {
        const bande = defile?.bandes[r];
        const tourne = !!bande && arretes <= r;
        const H = HAUTEUR_ROULEAU(r);
        let strip: ReactNode = null;
        if (tourne && bande && defile) {
          const nf = defile.nf[r];
          const nd = defile.nd[r];
          const tot = (bande.length - nd) / nf + 1;
          strip = (
            <div
              key={defile.cle}
              className="gp-bande tourne"
              style={{ '--tot': tot, transform: roule ? 'translateY(0)' : `translateY(calc(var(--hr) * ${-(tot - 1)}))`, transitionDuration: `${defile.durees[r]}ms` } as CSSProperties}
            >
              {bande.map((s, i) => (
                <div key={i} className="gp-case" style={{ height: `calc(var(--hr) / ${i < bande.length - nd ? nf : nd})` }}>
                  <Symbole s={s} />
                </div>
              ))}
            </div>
          );
        }
        return (
          <div key={r} className={`gp-rouleau r${r} ${attente.includes(r) && arretes <= r ? 'attente' : ''} ${arretes === r + 1 && defile ? 'pose' : ''} ${turboCol === r ? 'turbo' : ''}`} style={{ '--hr': `calc(var(--ch) * ${H})`, '--n': col.length } as CSSProperties}>
            <div className={`gp-bande ${tourne ? 'cachee' : ''}`}>{col.map((s, l) => caseVue(cleGP(r, l), s, ''))}</div>
            {strip}
          </div>
        );
      })}
      {grille.tribune.map((s, i) => {
        const bande = defile?.tribunes[i];
        const tourne = !!bande && arretes <= i + 1;
        return (
          <div key={`t${i}`} className={`gp-tribune t${i} ${turboCol === i + 1 ? 'turbo' : ''}`}>
            <div className={`gp-bande ${tourne ? 'cachee' : ''}`}>{caseVue(cleTribuneGP(i), s, 'tribune')}</div>
            {tourne && bande && defile && (
              <div key={defile.cle} className="gp-bande tourne" style={{ '--tot': bande.length, '--hr': 'var(--ch)', transform: roule ? 'translateY(0)' : `translateY(calc(var(--ch) * ${-(bande.length - 1)}))`, transitionDuration: `${defile.durees[i + 1]}ms` } as CSSProperties}>
                {bande.map((x, k) => (
                  <div key={k} className="gp-case tribune">
                    <Symbole s={x} />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {turboRoute && (
        <div key={turboRoute.cle} className="gp-turbo-route" style={{ '--r': turboRoute.rouleau } as CSSProperties} aria-hidden="true">
          <img src={IMG('gp-voiture-dessus')} alt="" />
        </div>
      )}
    </div>
  );

  const pneus = stands ? [0, 1, 2].map((i) => (i === stands.choisi ? stands.s.x : stands.s.autres[i < (stands.choisi ?? 0) ? i : i - 1])) : [];

  return (
    <div ref={ecranRef} className={`cas-ecran gp-ecran ${grand ? 'grand' : ''} ${course ? 'en-course' : ''} ${pole ? 'en-pole' : ''} ${turbo ? 'turbo' : ''}`}>
      <SoldeJeu solde={solde} />
      <Decor course={!!course} />
      <header className="gp-haut">
        <img className="gp-logo" src={IMG('lg-gp')} alt="Le Grand Prix de Monaco 1929" draggable={false} />
        {radio && (
          <div className="gp-radio" key={radio.cle} role="status">
            <img src={IMG('gp-tsf')} alt="" draggable={false} />
            <span>
              <small>RADIO MONTE-CARLO</small>
              {radio.texte}
            </span>
          </div>
        )}
        <div className="gp-boutons-haut">
          {testDispo && (
            <button type="button" className="gp-rond test" onClick={() => setPanneau('test')} aria-label={tr('Interface de test', 'Test panel')}>
              T
            </button>
          )}
        </div>
      </header>

      <section className="gp-scene" ref={sceneRef}>
        <div className="gp-machine">
          {grand && (
            <div className="gp-gauche">
              {course ? (
                <Carte position={course.position} tour={course.boucle} eclaire={course.eclaire} />
              ) : (
                <div className="gp-baron-place" aria-hidden="true">
                  <img key={joie ? 'joie' : 'calme'} className={`gp-baron ${joie ? 'joie' : ''}`} src={IMG(joie ? 'gp-baron-joie' : 'gp-baron')} alt="" draggable={false} />
                </div>
              )}
            </div>
          )}
          {!grand && course && (
            <div className="gp-carte-place">
              <Carte position={course.position} tour={course.boucle} eclaire={course.eclaire} />
            </div>
          )}
          <div className="gp-droite">
            {jackpots}
            {jaugeDrapeaux}
          </div>
          <div className="gp-centre">
            {hud}
            <div className={`gp-cadre ${course ? 'course' : ''} ${pole ? 'pole' : ''} ${resultat && resultat.gain >= 10 * mise && gagnantes.size ? 'brille' : ''}`}>
              {fenetre}
              {/* Le toit de la tribune, au-dessus des rouleaux 2 à 5. */}
              <img className="gp-tribune-toit" src={IMG('gp-tribune')} alt="" draggable={false} />
              {modeTest && <span className="gp-ruban-test">{tr('MODE TEST · ni mise ni gain', 'TEST MODE · no bet, no win')}</span>}
              {resultat?.texte && (
                <div className="gp-resultat" key={resultat.texte} aria-live="polite">
                  <span>{resultat.texte}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <BarreMachine
        mise={mise}
        mises={misesDuJoueur(MISES_GP)}
        verrouillees={misesVerrouillees(MISES_GP)}
        setMise={setMise}
        solde={vue.solde}
        occupe={occupe || enScene}
        gain={resultat?.gain ?? null}
        auto={tours.auto}
        onAuto={tours.demarrer}
        onStop={tours.arreter}
        onTourner={() => void lancer()}
        onGains={() => setPanneau('regles')}
        info={course ? { titre: tr('Course', 'Race'), valeur: `${course.tour}/${course.total}` } : null}
        large
        portrait={!grand}
        son={sonActif}
        onSon={() => basculer('tout')}
        turbo={turbo}
        onTurbo={basculerTurbo}
      />
      {erreur && <p className="erreur gp-erreur">{erreur}</p>}
      {fete && <PluieLingots key={fete.cle} n={fete.n} objets={['lingot', 'billet']} />}

      {annonce && (
        <div className={`gp-annonce ${annonce.classe}`} key={annonce.cle} onClick={toucher}>
          <Eclat className="grand" />
          {annonce.image && <img src={IMG(annonce.image)} alt="" />}
          <b>{annonce.titre}</b>
          {annonce.sous && <small>{annonce.sous}</small>}
        </div>
      )}
      {feux && (
        <div className={`gp-depart ${feux.vert ? 'vert' : ''}`} key={feux.cle} onClick={toucher}>
          <div className="gp-portique" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`gp-lampe ${feux.vert ? 'verte' : feux.allumes > i ? 'rouge' : ''}`} />
            ))}
          </div>
          <b>{feux.vert ? tr('PARTEZ !', 'GO!') : tr('LA COURSE', 'THE RACE')}</b>
          <small>{tr(`${feux.tours} TOURS GRATUITS`, `${feux.tours} FREE LAPS`)}</small>
        </div>
      )}
      {stands && (
        <div className={`gp-stands ${stands.fin ? 'fin' : ''}`} onClick={() => stands.fin && toucher()}>
          <div className="gp-stands-fond" />
          <b className="gp-stands-titre">{tr('LES STANDS', 'THE PITS')}</b>
          <small className="gp-stands-sous">{stands.choisi === null ? tr('Choisis un pneu', 'Pick a tyre') : stands.revele ? tr(`${stands.s.cles} clés`, `${stands.s.cles} wrenches`) : '…'}</small>
          <div className="gp-pneus">
            {[0, 1, 2].map((i) => (
              <button
                type="button"
                key={i}
                className={`gp-pneu ${stands.choisi === i ? 'choisi' : ''} ${stands.revele ? (stands.choisi === i ? 'gagne' : 'autre') : ''}`}
                disabled={stands.choisi !== null}
                onClick={(e) => {
                  e.stopPropagation();
                  reveilPneu.current?.(i);
                }}
                aria-label={tr(`Pneu ${i + 1}`, `Tyre ${i + 1}`)}
              >
                {stands.choisi === i && stands.revele && <Eclat />}
                <img src={IMG('gp-pneu')} alt="" draggable={false} />
                {stands.revele && <em>{court(pneus[i] * miseTour.current)}</em>}
              </button>
            ))}
          </div>
          {stands.fin && <strong className="gp-stands-total">+{dollars(stands.s.gain)}</strong>}
        </div>
      )}
      {podium && (
        <div className={`gp-podium p${podium.c.podium.place}`} key={podium.cle} onClick={toucher}>
          <Eclat className="grand" />
          <img className="gp-podium-image" src={IMG('gp-podium')} alt="" draggable={false} />
          <img className="gp-podium-coupe" src={IMG('gp-coupe')} alt="" draggable={false} />
          <b>{podium.c.podium.place === 1 ? tr('1re PLACE !', '1st PLACE!') : podium.c.podium.place === 2 ? tr('2e PLACE', '2nd PLACE') : tr('3e PLACE', '3rd PLACE')}</b>
          <small>{tr(`Podium +${court(podium.c.podium.gain)}`, `Podium +${court(podium.c.podium.gain)}`)}</small>
          <strong>{dollars(podium.c.gain)}</strong>
          <small>{tr('Gain total de la course', 'Total race win')}</small>
          <PluieLingots n={podium.c.podium.place === 1 ? 40 : 18} objets={['lingot', 'billet']} />
        </div>
      )}
      {jackpot && (
        <div className={`gp-jackpot-fete ${jackpot.j}`} key={jackpot.cle} onClick={(e) => (e.stopPropagation(), toucher())}>
          <Eclat className="grand" />
          <img src={IMG(`gp-jp-${jackpot.j}`)} alt="" />
          <b>JACKPOT {tr(...NOMS_JP[jackpot.j])}</b>
          <strong>{dollars(jackpot.montant)}</strong>
          <PluieLingots n={jackpot.j === 'grandPrix' || jackpot.j === 'or' ? 64 : 30} objets={['lingot', 'billet', 'rubis']} />
        </div>
      )}

      {panneau === 'regles' && <Regles mise={mise} onFermer={() => setPanneau(null)} onReglages={() => setPanneau('reglages')} onHistorique={() => setPanneau('historique')} />}
      {panneau === 'historique' && <Historique liste={historique} onFermer={() => setPanneau(null)} />}
      {panneau === 'test' && (
        <PanneauTest
          code={codeTest}
          setCode={setCodeTest}
          appel={appel}
          onFermer={() => setPanneau(null)}
          onLancer={(f) => {
            setPanneau(null);
            if (!occupe && !enScene) void lancer(f);
          }}
        />
      )}
      {panneau === 'reglages' && (
        <Fenetre titre={tr('Paramètres', 'Settings')} onFermer={() => setPanneau(null)}>
          <div className="gp-reglages">
            <label>
              <input type="checkbox" checked={reglages.effets > 0} onChange={() => basculer('effets')} /> {tr('Effets sonores', 'Sound effects')}
            </label>
            <label>
              <input type="checkbox" checked={reglages.musique > 0} onChange={() => basculer('musique')} /> {tr('Musique', 'Music')}
            </label>
            <label>
              <input type="checkbox" checked={turbo} onChange={basculerTurbo} /> {tr('Tours rapides (turbo)', 'Quick spins (turbo)')}
            </label>
            <button type="button" onClick={() => setPanneau('historique')}>
              {tr('Historique des tours', 'Spin history')}
            </button>
            <button type="button" onClick={() => setPanneau('regles')}>
              {tr('Règles et gains', 'Rules and payouts')}
            </button>
          </div>
        </Fenetre>
      )}
    </div>
  );
}

