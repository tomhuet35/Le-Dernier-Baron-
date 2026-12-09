/**
 * The Golden Heist : la Chambre forte du Baron (shared/chambreForte.ts). Le serveur tire tout le tour, bonus compris ;
 * ici on le rejoue : les rouleaux (avec suspense quand le bonus approche), les pièces, le Baron qui les ramasse, la porte
 * du coffre qui se ferme puis s'ouvre sur la grille 5 × 5, relance par relance, et le grand encaissement.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  GAINS_CF,
  JACKPOTS_CF,
  MISES_CF,
  ORDRE_JACKPOTS,
  PALIER_COMPLICES,
  PALIER_GRAND_CASSE,
  PIECES_BONUS_CF,
  PIECES_COMPLICES,
  RELANCES_CF,
  ROULEAUX_CF,
  butinCF,
  type BonusCF,
  type CaseCF,
  type EtatBonusCF,
  type EvenementCF,
  type GrilleCF,
  type JackpotCF,
  type PayantCF,
  type PieceCF,
  type SymboleCF,
  type TourCF,
  type TypePiece,
} from '../../shared/chambreForte';
import type { VueCasino } from '../../shared/casino';
import type { Appel } from './App';
import { BarreMachine } from './BarreMachine';
import { annoncerGain, fermerAnnonceGain, palierAnnonce } from './AnnonceGain';
import { abonnerReglages, changerReglages, lireReglages } from './reglages';
import { dollars, dollarsCourt, GainDefilant, misesDuJoueur, misesVerrouillees, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
import { EN, tr } from './traduction';
import { jouerEffet, mouvementReduit } from './ui';
import './chambreForte.css';

const CLE_MISE = 'baron-cf-mise';
const CLE_TURBO = 'baron-cf-turbo';
const CLE_SON = 'baron-son-avant';
const IMG = (n: string) => `/cartes/${n}.webp`;
const pause = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));
/** Le rythme de la Chambre forte : chaque temps du bonus dure un peu plus longtemps, pour qu'on le savoure. */
const RYTHME_BONUS = 1.45;
const pauseBonus = (ms: number) => pause(Math.round(ms * RYTHME_BONUS));

const SYMBOLES: Record<Exclude<SymboleCF, 'piece'>, string> = {
  baron: 'cf-baron',
  lingots: 'cf-lingots',
  tiare: 'cf-tiare',
  montre: 'cf-montre',
  champagne: 'cf-champagne',
  pique: 'cf-pique',
  coeur: 'cf-coeur',
  carreau: 'cf-carreau',
  trefle: 'cf-trefle',
};
const PIECES: Record<TypePiece, string> = { bordeaux: 'cf-piece', emeraude: 'cf-piece-emeraude', rubis: 'cf-piece-rubis', saphir: 'cf-piece-saphir', or: 'cf-piece-or' };
const NOMS_JACKPOT: Record<JackpotCF, [string, string]> = { mini: ['MINI', 'MINI'], mineur: ['MINOR', 'MINOR'], majeur: ['MAJOR', 'MAJOR'], maxi: ['MAXI', 'MAXI'], grand: ['GRAND', 'GRAND'] };
const NOMS_SYMBOLES: Record<PayantCF, [string, string]> = {
  lingots: ['Lingots', 'Gold bars'],
  tiare: ['Tiare', 'Tiara'],
  montre: ['Montre', 'Watch'],
  champagne: ['Champagne', 'Champagne'],
  pique: ['Pique', 'Spade'],
  coeur: ['Cœur', 'Heart'],
  carreau: ['Carreau', 'Diamond'],
  trefle: ['Trèfle', 'Club'],
};
/** Les plaques du bandeau des jackpots (cf-jackpots.webp), en % de l'image. */
const PLAQUES: Record<JackpotCF, [number, number, number, number]> = {
  mini: [5.3, 40, 13.2, 31],
  mineur: [21.9, 40, 12.3, 31],
  grand: [38.1, 36, 26.6, 37],
  majeur: [68.6, 40, 11.3, 31],
  maxi: [83.2, 40, 11.7, 31],
};
const TOUTES_IMAGES = [
  ...Object.values(SYMBOLES),
  ...Object.values(PIECES),
  'cf-coffre',
  'cf-coffre-ouvert',
  'cf-case-bonus',
  'cf-baron-collecte',
  'cf-baron-pose',
  'cf-complices',
  'cf-verrou',
  'cf-grand-casse',
  'cf-jackpots',
  'cf-bouton',
  'cf-logo',
  'cf-volant',
  'cf-eclat',
  'cf-cadre',
  'cf-cadre-coffre',
  'cf-fond',
];

/**
 * La porte du coffre (cf-porte-tel en portrait, cf-porte-pc en paysage, avec la salle du trésor derrière), en px de son
 * image : sa taille, le centre et la taille du volant (cf-volant), la taille d'une pièce dans sa serrure, et les 6
 * serrures (les 3 du battant gauche, puis les 3 du droit).
 */
interface GeoPorte {
  img: string;
  salle: string;
  l: number;
  h: number;
  cx: number;
  cy: number;
  volant: number;
  serrure: number;
  serrures: [number, number][];
}
const PORTES: Record<'tel' | 'pc', GeoPorte> = {
  tel: { img: 'cf-porte-tel', salle: 'cf-salle-tel', l: 940, h: 1672, cx: 470, cy: 771, volant: 405, serrure: 148, serrures: [[298.5, 499], [171.5, 770.5], [301.5, 1044], [641.5, 499], [768.5, 770.5], [638.5, 1044]] },
  pc: { img: 'cf-porte-pc', salle: 'cf-salle-pc', l: 1672, h: 941, cx: 836, cy: 467, volant: 313, serrure: 114, serrures: [[706.5, 280.5], [597.5, 466.5], [707.5, 668.5], [965.5, 280.5], [1074.5, 466.5], [964.5, 668.5]] },
};
const geoPorte = () => PORTES[document.documentElement.clientWidth / document.documentElement.clientHeight < 1 ? 'tel' : 'pc'];
/** La porte posée sur l'écran (elle le couvre) : l'échelle et le décalage de son image. */
interface PlanPorte {
  geo: GeoPorte;
  s: number;
  ox: number;
  oy: number;
  w: number;
}
function planPorte(): PlanPorte {
  const w = document.documentElement.clientWidth;
  const h = document.documentElement.clientHeight;
  const geo = geoPorte();
  const s = Math.max(w / geo.l, h / geo.h);
  return { geo, s, ox: (w - geo.l * s) / 2, oy: (h - geo.h * s) / 2, w };
}
/**
 * Les étapes de la porte. À l'entrée de la Chambre forte : elle se ferme, les pièces se logent dans les serrures, le
 * volant tourne, la lumière passe par la fente, les battants s'ouvrent sur la salle du trésor, on y entre (flash), et
 * la grille apparaît. À la sortie : elle se ferme et se rouvre sur la machine.
 */
type EtapePorte = 'arrive' | 'ferme' | 'pieces' | 'volant' | 'fente' | 'ouvre' | 'entre' | 'fin' | 'repart';
/** Une pièce qui vole de la grille (ou de la jauge) jusqu'à sa serrure, en px de l'écran. */
interface PieceVol {
  id: number;
  src: string;
  x: number;
  y: number;
  taille: number;
  tx: number;
  ty: number;
  k: number;
  sens: -1 | 1;
  d: number;
  serrure: number;
}
interface VuePorte {
  etape: EtapePorte;
  plan: PlanPorte;
  pieces: PieceVol[];
  entree: boolean;
}
/** Le vol d'une pièce jusqu'à sa serrure, et l'écart entre deux pièces. */
const VOL_PIECE = 600;
const ECART_PIECES = 110;

/** Un montant court sur une pièce : 500K, 1,5M, 2Md. */
function court(n: number): string {
  const f = (x: number, u: string) => `${x.toLocaleString(EN ? 'en-US' : 'fr-FR', { maximumFractionDigits: x < 10 ? 1 : 0 })}${u}`;
  if (n >= 1e12) return f(n / 1e12, EN ? 'T' : 'Bn');
  if (n >= 1e9) return f(n / 1e9, EN ? 'B' : 'Md');
  if (n >= 1e6) return f(n / 1e6, 'M');
  if (n >= 1e3) return f(n / 1e3, 'K');
  return String(n);
}

/** Des cases au hasard pour les bandes qui défilent (le vrai tirage vient du serveur). */
const DEFILE: SymboleCF[] = ['lingots', 'tiare', 'montre', 'champagne', 'pique', 'coeur', 'carreau', 'trefle', 'pique', 'coeur', 'carreau', 'trefle', 'piece', 'piece', 'baron'];
const VALEURS_DEFILE = [0.5, 1, 1, 1.5, 2, 3, 5, 10];
function caseAuHasard(r: number): CaseCF {
  let s = DEFILE[Math.floor(Math.random() * DEFILE.length)];
  if (s === 'baron' && r === 0) s = 'lingots';
  return s === 'piece' ? { s, piece: { type: 'bordeaux', valeur: VALEURS_DEFILE[Math.floor(Math.random() * VALEURS_DEFILE.length)] } } : { s };
}
const grilleDepart = (): GrilleCF =>
  [
    ['lingots', 'pique', 'coeur', 'montre', 'trefle'],
    ['tiare', 'baron', 'carreau', 'piece', 'coeur'],
    ['montre', 'piece', 'trefle', 'lingots', 'pique'],
    ['champagne', 'coeur', 'pique', 'tiare', 'carreau'],
    ['carreau', 'lingots', 'tiare', 'champagne', 'baron'],
  ].map((col) => col.map((s) => (s === 'piece' ? { s: 'piece' as const, piece: { type: 'bordeaux' as const, valeur: 2 } } : { s: s as SymboleCF })));

/** Le vol d'une traînée de lumière, d'une pièce à la jauge (ms). */
const DUREE_TRAINEE = 620 + 7 * 24;

/** Le Baron qui ramasse (cf-baron-collecte) : où est sa mallette, en fractions de la machine (il occupe sa droite). */
const MALLETTE = { x: 0.87, y: 0.25 };

function Case({ c, mise, className = '', style }: { c: CaseCF | null; mise: number; className?: string; style?: CSSProperties }) {
  if (!c) return <div className={`cf-case vide ${className}`} style={style} />;
  if (c.piece) return <Piece p={c.piece} mise={mise} className={className} style={style} />;
  return (
    <div className={`cf-case ${c.s} ${className}`} style={style}>
      <img src={IMG(SYMBOLES[c.s as Exclude<SymboleCF, 'piece'>])} alt="" draggable={false} />
    </div>
  );
}
function Piece({ p, mise, className = '', style }: { p: PieceCF; mise: number; className?: string; style?: CSSProperties }) {
  return (
    <div className={`cf-case piece ${p.type} ${className}`} style={style}>
      <img src={IMG(PIECES[p.type])} alt="" draggable={false} />
      <b className={p.jackpot ? 'jackpot' : ''}>{p.jackpot ? tr(...NOMS_JACKPOT[p.jackpot]) : court(Math.round(p.valeur * mise))}</b>
    </div>
  );
}

interface Defile {
  bandes: CaseCF[][];
  durees: number[];
  suspense: boolean[];
  cle: number;
}
interface VueBonus {
  etat: EtatBonusCF;
  nouvelles: string[];
  roule: boolean;
  eclair: boolean;
  coffreBat: number;
  annonce: { texte: string; cle: number; classe?: string } | null;
  fin: BonusCF | null;
}

/** La porte du coffre (deux battants, le volant, les serrures), et à l'entrée les pièces, la salle et la lumière. */
function Porte({ porte, onPasser }: { porte: VuePorte; onPasser: () => void }) {
  const { etape, plan, pieces, entree } = porte;
  const { geo, s, ox, oy, w } = plan;
  const V = geo.volant * s;
  const T = geo.serrure * s * 1.3;
  const allumage = Object.fromEntries(pieces.map((p) => [p.serrure, p.d + VOL_PIECE]));
  const style = { '--cx': `${ox + geo.cx * s}px`, '--cy': `${oy + geo.cy * s}px` } as CSSProperties;
  return (
    <div className={`cf-porte e-${etape} ${entree ? 'entree' : ''}`} style={style} onClick={entree ? onPasser : undefined} aria-hidden="true">
      {entree && <img className="cf-porte-salle" src={IMG(geo.salle)} alt="" draggable={false} />}
      {entree && <i className="cf-porte-lueur" />}
      {entree && <img className="cf-porte-eclat" src={IMG('cf-eclat')} alt="" draggable={false} />}
      {(['g', 'd'] as const).map((c) => (
        <div key={c} className={`cf-porte-battant ${c}`}>
          <div className="cf-porte-plan" style={{ left: ox - (c === 'd' ? w / 2 : 0), top: oy, width: geo.l * s, height: geo.h * s }}>
            <img className="cf-porte-image" src={IMG(geo.img)} alt="" draggable={false} />
            {geo.serrures.map(([x, y], i) =>
              (c === 'g') === i < 3 && allumage[i] !== undefined ? (
                <i key={i} className="cf-porte-serrure" style={{ left: x * s - T / 2, top: y * s - T / 2, width: T, height: T, '--d': `${allumage[i]}ms` } as CSSProperties} />
              ) : null,
            )}
            <img className="cf-porte-volant" src={IMG('cf-volant')} alt="" draggable={false} style={{ left: geo.cx * s - V / 2, top: geo.cy * s - V / 2, width: V, height: V }} />
          </div>
        </div>
      ))}
      {pieces.map((p) => (
        <img
          key={p.id}
          className="cf-porte-piece"
          src={p.src}
          alt=""
          draggable={false}
          style={{ left: p.x - p.taille / 2, top: p.y - p.taille / 2, width: p.taille, height: p.taille, '--tx': `${p.tx}px`, '--ty': `${p.ty}px`, '--k': p.k, '--sens': p.sens, '--d': `${p.d}ms` } as CSSProperties}
        />
      ))}
      {(etape === 'ouvre' || etape === 'entre') && <img className="cf-porte-logo" src={IMG('cf-logo')} alt="" draggable={false} />}
      {entree && <i className="cf-porte-flash" />}
    </div>
  );
}

/** L'ordinateur (paysage large) : la jauge s'y dresse à côté de la grille, au lieu d'être au-dessus. */
const MQ_GRAND_ECRAN = '(min-aspect-ratio: 5 / 4) and (min-width: 900px)';
function useGrandEcran() {
  const [grand, setGrand] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(MQ_GRAND_ECRAN).matches);
  useEffect(() => {
    const m = window.matchMedia?.(MQ_GRAND_ECRAN);
    if (!m) return;
    const f = () => setGrand(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return grand;
}

/**
 * Ordinateur et tablette en paysage : la mise en page de la maquette (1821 × 864), en pixels d'après la taille de la
 * fenêtre. Les mêmes formules sont dans chambreForte.css, mais Safari sur iPad calcule mal ces longues chaînes de
 * min()/max() en unités d'écran : le jeu pose donc ces valeurs sur .cf-ecran, recalculées à chaque changement de taille.
 * hcf : la console ; P : le panneau ; gs × gh : la fenêtre de la grille, en haut à gt, centrée sur cx ; gF : le cadre ;
 * bw : le bandeau des jackpots ; bh, btop, bleft : le Baron ; sb, bmt, bml : la grille du bonus ; rt : le bas du cadre.
 */
export function miseEnPageCF(W: number, H: number): Record<string, string> {
  const borne = (bas: number, v: number, haut: number) => Math.max(bas, Math.min(v, haut));
  const hcf = borne(76, Math.min(0.208 * H, 0.099 * W), 320);
  const P = Math.min(borne(170, 0.132 * W, 300), (0.784 * H - 0.754 * hcf - 20) * 0.574);
  const R = P + 0.026 * W + 75;
  const L = 0.15 * W;
  const wt0 = Math.max(0.252 * H, 82 + 0.078 * W);
  const bas = H - 0.754 * hcf - 40;
  const gs = Math.max(160, Math.min(0.914 * H, (bas - wt0) * 1.708, (W - R - L) / 1.0957, 1300));
  const gh = gs / 1.708;
  const gt = wt0 + (bas - wt0 - gh) / 2;
  const gF = gs * 1.0957;
  const cx = Math.max(L + gF / 2, Math.min(W / 2, W - R - gF / 2));
  const gauche = cx - gF / 2 - 8;
  const bh = Math.max(0, Math.min(0.96 * H, gauche / 0.219));
  // Le bonus (maquette) : le bandeau des jackpots et le cadre de la grille au milieu de l'écran, du dessous de la barre
  // du haut jusqu'à la console ; les cases 1,1 fois plus larges que hautes (kb) ; le tableau à droite (19,3 % de la
  // largeur, à 1,4 % du bord), le Baron à gauche en pleine lumière. La grille fait sb de haut et kb × sb de large ; le
  // bandeau dépasse de (0,008 + 0,39 kb) sb au-dessus d'elle, le cadre de 0,1247 sb au-dessous.
  const kb = 1.1;
  const hautB = (W < 1200 ? 56 : 80) + 4;
  const basB = H - 0.754 * hcf - 14;
  const Pb = Math.max(170, Math.min(0.193 * W, 0.46 * (basB - hautB), 340));
  const dessus = 0.008 + 0.39 * kb;
  const sb = Math.max(160, Math.min((basB - hautB) / (dessus + 1.1247), (W - 2 * (Pb + 0.039 * W)) / (1.2294 * kb), 900));
  const px = (n: number) => `${Math.round(n * 10) / 10}px`;
  return {
    '--hcf': px(hcf),
    '--P': px(P),
    '--R': px(R),
    '--L': px(L),
    '--gs': px(gs),
    '--gh': px(gh),
    '--gt': px(gt),
    '--gF': px(gF),
    '--cx': px(cx),
    '--gml': px(cx - gs / 2),
    '--rt': px(gt + gh * 1.038),
    '--bw': px(Math.max(0, Math.min(0.406 * W, 0.83 * gF, (gt - 0.02 * gh - 82) / 0.2408))),
    '--bh': px(bh),
    '--btop': px(0.226 * H - 0.005 * bh),
    '--bleft': px(Math.min(0.25 * H - 0.311 * bh, gauche - 0.381 * bh)),
    '--sb': px(sb),
    '--sbw': px(kb * sb),
    '--kb': String(kb),
    '--Pb': px(Pb),
    '--bmt': px(hautB + (basB - hautB - (dessus + 1.1247) * sb) / 2 + dessus * sb),
    '--bml': px(W / 2 - (kb * sb) / 2),
  };
}
function useMiseEnPageCF(actif: boolean) {
  const lire = () => miseEnPageCF(window.innerWidth, window.innerHeight);
  const [vars, setVars] = useState<Record<string, string> | undefined>(() => (actif && typeof window !== 'undefined' ? lire() : undefined));
  useEffect(() => {
    if (!actif) {
      setVars(undefined);
      return;
    }
    const f = () => setVars(lire());
    // Sur iPad, la taille de la fenêtre n'est pas toujours à jour au moment où l'écran pivote : on relit un peu après.
    let minuteur = 0;
    const pivote = () => {
      f();
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(f, 350);
    };
    f();
    window.addEventListener('resize', pivote);
    window.addEventListener('orientationchange', pivote);
    window.visualViewport?.addEventListener('resize', pivote);
    return () => {
      window.clearTimeout(minuteur);
      window.removeEventListener('resize', pivote);
      window.removeEventListener('orientationchange', pivote);
      window.visualViewport?.removeEventListener('resize', pivote);
    };
  }, [actif]);
  return vars as CSSProperties | undefined;
}

export function JeuChambreForte({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  const [mise, setMise] = useState(() => {
    const m = Number(localStorage.getItem(CLE_MISE));
    if (misesDuJoueur(MISES_CF).includes(m)) return m;
    const ok = misesDuJoueur(MISES_CF).filter((x) => x <= Math.max(MISES_CF[0], vue.solde / 50));
    return ok[ok.length - 1] ?? MISES_CF[0];
  });
  const [grille, setGrille] = useState<GrilleCF>(grilleDepart);
  const [defile, setDefile] = useState<Defile | null>(null);
  const [roule, setRoule] = useState(false);
  const [arretes, setArretes] = useState(5);
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [gagnantes, setGagnantes] = useState<Set<string>>(new Set());
  const [declencheurs, setDeclencheurs] = useState<Set<string>>(new Set());
  const [collecte, setCollecte] = useState<number | null>(null);
  /** Les pièces que le Baron vient de ramasser : elles restent éteintes jusqu'au tour suivant. */
  const [ramassees, setRamassees] = useState(false);
  /**
   * La jauge du coffre affichée (la part remplie, 0 à 1 : elle suit la vue quand rien ne tourne), les traînées de
   * lumière des pièces qui la remplissent, son éclat quand elles arrivent, et le moment où elle est pleine.
   */
  const [jauge, setJauge] = useState(vue.contrats?.jaugeCF ?? 0);
  const [trainees, setTrainees] = useState<{ id: number; x: number; y: number; dx: number; dy: number; d: number }[]>([]);
  const [eclat, setEclat] = useState(0);
  const [jaugePleine, setJaugePleine] = useState(false);
  const refFenetre = useRef<HTMLDivElement>(null);
  const refTube = useRef<HTMLDivElement>(null);
  const grandEcran = useGrandEcran();
  const miseEnPage = useMiseEnPageCF(grandEcran);
  /** Turbo : les rouleaux s'arrêtent deux fois plus vite (le bonus garde son rythme). */
  const [turbo, setTurbo] = useState(() => localStorage.getItem(CLE_TURBO) === '1');
  const basculerTurbo = () =>
    setTurbo((t) => {
      try {
        localStorage.setItem(CLE_TURBO, t ? '0' : '1');
      } catch {
        /* le réglage vaut pour cette visite */
      }
      return !t;
    });
  const [sonActif, setSonActif] = useState(() => lireReglages().effets > 0 || lireReglages().musique > 0);
  useEffect(() => abonnerReglages((r) => setSonActif(r.effets > 0 || r.musique > 0)), []);
  const basculerSon = () => {
    const r = lireReglages();
    if (r.effets > 0 || r.musique > 0) {
      try {
        localStorage.setItem(CLE_SON, JSON.stringify({ effets: r.effets, musique: r.musique }));
      } catch {
        /* rien */
      }
      changerReglages({ effets: 0, musique: 0 });
    } else {
      let avant = { effets: 100, musique: 100 };
      try {
        avant = { ...avant, ...JSON.parse(localStorage.getItem(CLE_SON) ?? '{}') };
      } catch {
        /* les valeurs par défaut */
      }
      changerReglages({ effets: avant.effets || 100, musique: avant.musique || 100 });
    }
  };
  /**
   * Les sirènes du décor (les deux lampes rouges) : « fort » pour un gain d'au moins 10 fois la mise, l'ouverture de la
   * Chambre forte, ses jackpots et le Grand Casse ; « calme » tout le long du bonus (elles tournent alors aux deux coins
   * du haut de la salle du coffre). Sans son de sirène.
   */
  const [sirenes, setSirenes] = useState<'fort' | 'calme' | null>(null);
  const sireneId = useRef(0);
  /**
   * Les relances de la Chambre forte : chacune attend que le joueur touche TOURNER (ou la grille, ou Espace), sauf s'il a
   * mis le bonus en AUTO (les relances s'enchaînent seules). Les tours automatiques du jeu s'arrêtent quand la Chambre
   * forte s'ouvre.
   */
  const [attenteTour, setAttenteTour] = useState(false);
  const [autoBonus, setAutoBonus] = useState(false);
  const autoBonusRef = useRef(false);
  const reveilTour = useRef<(() => void) | null>(null);
  const attendreTour = () =>
    !vivant.current
      ? Promise.resolve()
      : autoBonusRef.current
        ? pause(mouvementReduit() ? 200 : 650)
        : new Promise<void>((ok) => {
          setAttenteTour(true);
          reveilTour.current = () => {
            reveilTour.current = null;
            if (vivant.current) setAttenteTour(false);
            ok();
          };
        });
  const tournerBonus = () => {
    if (!reveilTour.current) return;
    jouerEffet('machine_levier');
    reveilTour.current();
  };
  const basculerAutoBonus = () => {
    const v = !autoBonusRef.current;
    autoBonusRef.current = v;
    setAutoBonus(v);
    if (v) reveilTour.current?.();
  };
  const dansBonus = useRef(false);
  const allumerSirenes = (mode: 'fort' | 'calme' | null, pendantMs?: number) => {
    const id = ++sireneId.current;
    setSirenes(mode);
    if (pendantMs) window.setTimeout(() => vivant.current && sireneId.current === id && setSirenes(dansBonus.current ? 'calme' : null), pendantMs);
  };
  const [resultat, setResultat] = useState<{ gain: number; texte: string } | null>(null);
  const [bonus, setBonus] = useState<VueBonus | null>(null);
  const [porte, setPorte] = useState<VuePorte | null>(null);
  /** Toucher l'écran pendant l'ouverture la fait passer : `reveil` interrompt l'attente en cours. */
  const passer = useRef(false);
  const reveil = useRef<(() => void) | null>(null);
  const [jackpotVu, setJackpotVu] = useState<JackpotCF | null>(null);
  const [table, setTable] = useState(false);
  const vivant = useRef(true);
  const delaiAuto = useRef(400);
  const cle = useRef(1);
  useEffect(() => {
    vivant.current = true;
    const g = geoPorte();
    for (const n of [...TOUTES_IMAGES, g.img, g.salle]) new Image().src = IMG(n);
    return () => {
      vivant.current = false;
      reveilTour.current?.();
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_MISE, String(mise));
    } catch {
      /* rien */
    }
  }, [mise]);

  const solde = vue.solde - masque;
  const jaugeVue = vue.contrats?.jaugeCF ?? 0;
  useEffect(() => {
    if (!occupe) setJauge(jaugeVue);
  }, [jaugeVue, occupe]);
  const soldeAffiche = useSoldeAnime(solde);
  const reduit = mouvementReduit();

  /** Les gros gains : l'annonce commune à tous les jeux (BIG, SUPER, MASSIVE, LEGENDARY WIN), qu'on attend. */
  const feter = async (gain: number) => {
    if (!palierAnnonce(gain, mise) || !vivant.current) return;
    // Les sirènes s'allument d'abord, puis l'annonce ; elles tournent encore un peu après.
    allumerSirenes('fort');
    if (!reduit) await pause(1100);
    await annoncerGain(gain, mise);
    if (vivant.current) allumerSirenes('fort', 1600);
  };

  const etapePorte = (etape: EtapePorte) => setPorte((p) => p && { ...p, etape });
  /** Une attente que le toucher (passer l'ouverture) écourte. */
  const attendre = (ms: number) =>
    passer.current
      ? Promise.resolve()
      : new Promise<void>((ok) => {
          const fin = () => {
            window.clearTimeout(t);
            reveil.current = null;
            ok();
          };
          const t = window.setTimeout(fin, ms);
          reveil.current = fin;
        });
  const passerPorte = () => {
    passer.current = true;
    reveil.current?.();
  };

  /** La porte du coffre se ferme et se rouvre sur ce que `pendant` a mis en place (la sortie de la Chambre forte). */
  const passerLaPorte = async (pendant: () => void) => {
    if (reduit) return pendant();
    setPorte({ etape: 'arrive', plan: planPorte(), pieces: [], entree: false });
    await pause(40);
    etapePorte('ferme');
    jouerEffet('entree_portes');
    await pause(720);
    jouerEffet('wri_clang');
    await pause(350);
    pendant();
    await pause(120);
    etapePorte('repart');
    jouerEffet('coffre_ouvre');
    await pause(780);
    if (vivant.current) setPorte(null);
  };

  /** Les pièces qui ouvrent la Chambre forte : celles de la grille (6 au plus), complétées par la jauge. */
  const piecesVersSerrures = (plan: PlanPorte): PieceVol[] => {
    const { geo, s, ox, oy } = plan;
    const cases = refFenetre.current ? [...refFenetre.current.querySelectorAll<HTMLElement>('.cf-bande.fixe .cf-case.piece')] : [];
    const sources = cases.slice(0, 6).map((c) => {
      const r = c.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, taille: r.width * 0.92, src: c.querySelector('img')?.getAttribute('src') ?? IMG(PIECES.bordeaux) };
    });
    const tube = refTube.current?.getBoundingClientRect();
    const debout = !!tube && tube.height > tube.width;
    while (sources.length < 6) sources.push({ x: tube ? (debout ? tube.left + tube.width / 2 : tube.right - 12) : plan.w / 2, y: tube ? (debout ? tube.top + 12 : tube.top + tube.height / 2) : 80, taille: 44, src: IMG(PIECES.bordeaux) });
    const ordre = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x - b.x || a.y - b.y;
    sources.sort(ordre);
    const serrures = geo.serrures.map(([x, y], i) => ({ i, x: ox + x * s, y: oy + y * s })).sort(ordre);
    return sources.map((p, n) => {
      const c = serrures[n];
      return { id: cle.current++, src: p.src, x: p.x, y: p.y, taille: p.taille, tx: c.x - p.x, ty: c.y - p.y, k: (geo.serrure * s) / p.taille, sens: c.i < 3 ? -1 : 1, d: n * ECART_PIECES, serrure: c.i };
    });
  };

  /**
   * L'entrée dans la Chambre forte : la porte se ferme, les pièces se logent dans les serrures, le volant tourne, les
   * battants s'entrouvrent sur une lumière aveuglante puis s'ouvrent sur la salle du trésor, on y entre et la grille
   * apparaît dans un flash. Un toucher passe directement à la grille.
   */
  const ouvrirLaChambre = async (pendant: () => void) => {
    if (reduit) return pendant();
    const plan = planPorte();
    const pieces = piecesVersSerrures(plan);
    passer.current = false;
    setPorte({ etape: 'arrive', plan, pieces, entree: true });
    const aller = async (etape: EtapePorte, ms: number, son?: Parameters<typeof jouerEffet>[0]) => {
      if (passer.current || !vivant.current) return;
      etapePorte(etape);
      if (son) jouerEffet(son);
      await attendre(ms);
    };
    await pause(40);
    await aller('ferme', 720, 'entree_portes');
    if (!passer.current) jouerEffet('wri_clang');
    await attendre(260);
    if (!passer.current)
      for (const p of pieces) window.setTimeout(() => vivant.current && !passer.current && jouerEffet('jeton'), p.d + VOL_PIECE);
    await aller('pieces', pieces[pieces.length - 1].d + VOL_PIECE + 380);
    if (!passer.current) for (const [k, t] of [0, 140, 270, 390, 500, 600, 690, 770, 840, 900, 960].entries()) window.setTimeout(() => vivant.current && !passer.current && jouerEffet(k === 10 ? 'wri_clang' : 'roulette_tic'), 120 + t * 1.35);
    await aller('volant', 1550);
    await aller('fente', 760, 'cf_ouvre');
    await aller('ouvre', 1150, 'casino_annonce');
    await aller('entre', 820, 'lingots_pluie');
    pendant();
    if (!vivant.current) return;
    etapePorte('fin');
    await pause(passer.current ? 300 : 650);
    passer.current = false;
    if (vivant.current) setPorte(null);
  };

  const annoncer = (texte: string, classe?: string) => setBonus((b) => b && { ...b, annonce: { texte, cle: cle.current++, classe } });

  /** Un événement de la Chambre forte, montré à l'écran. */
  const montrer = async (ev: EvenementCF, nouvelles: { cle: string; piece: PieceCF }[]) => {
    if (ev.type === 'emeraude') {
      jouerEffet('cf_butin');
      annoncer(tr(`Émeraude : +${dollarsCourt(Math.round(ev.valeur * mise))} au coffre`, `Emerald: +${dollarsCourt(Math.round(ev.valeur * mise))} to the safe`), 'emeraude');
      setBonus((b) => b && { ...b, coffreBat: cle.current++, etat: { ...b.etat, coffre: b.etat.coffre + ev.valeur } });
      await pauseBonus(1000);
    } else if (ev.type === 'rubis') {
      jouerEffet('bw_multi');
      annoncer(tr('Rubis : la rangée passe ×2 !', 'Ruby: the row turns ×2!'), 'rubis');
      setBonus((b) => b && { ...b, etat: { ...b.etat, zones: b.etat.zones.includes(ev.rangee) ? b.etat.zones : [...b.etat.zones, ev.rangee] } });
      await pauseBonus(1000);
    } else if (ev.type === 'saphir') {
      jouerEffet('bw_multi');
      annoncer(tr('Saphir : toutes les pièces ×2 !', 'Sapphire: every coin ×2!'), 'saphir');
      setBonus((b) => b && { ...b, eclair: true, etat: { ...b.etat, pieces: Object.fromEntries(Object.entries(b.etat.pieces).map(([k, p]) => [k, p.type === 'or' ? p : { ...p, valeur: p.valeur * 2 }])) } });
      await pauseBonus(1100);
      setBonus((b) => b && { ...b, eclair: false });
    } else if (ev.type === 'jackpot' || ev.type === 'grand') {
      const j: JackpotCF = ev.type === 'grand' ? 'grand' : ev.jackpot;
      jouerEffet('bw_jackpot');
      setJackpotVu(j);
      if (j !== 'mini') allumerSirenes('fort', 2800);
      annoncer(tr(`Jackpot ${NOMS_JACKPOT[j][0]} !`, `${NOMS_JACKPOT[j][1]} jackpot!`), `jackpot ${j}`);
      await pauseBonus(j === 'grand' ? 2200 : 1300);
      setJackpotVu(null);
    } else if (ev.type === 'complices') {
      jouerEffet('bw_coffre');
      annoncer(tr(`Les Complices ! +${ev.cles.length} pièces`, `The Accomplices! +${ev.cles.length} coins`), 'complices');
      setBonus((b) => b && { ...b, etat: { ...b.etat, complices: true } });
      await pauseBonus(800);
      const ajout = nouvelles.filter((n) => ev.cles.includes(n.cle));
      jouerEffet('cf_butin');
      setBonus((b) => b && { ...b, nouvelles: ajout.map((n) => n.cle), etat: { ...b.etat, relances: RELANCES_CF, pieces: { ...b.etat.pieces, ...Object.fromEntries(ajout.map((n) => [n.cle, n.piece])) } } });
      await pauseBonus(1000);
    } else if (ev.type === 'grandCasse') {
      jouerEffet('bandit_jackpot');
      allumerSirenes('fort', 2800);
      annoncer(tr('Le Grand Casse ! Tout le butin ×2', 'The Big Heist! All loot ×2'), 'grand-casse');
      setBonus((b) => b && { ...b, etat: { ...b.etat, grandCasse: true } });
      await pauseBonus(1500);
    }
  };

  /** La Chambre forte, relance par relance. */
  const jouerBonus = async (b: BonusCF) => {
    await ouvrirLaChambre(() => {
      setGagnantes(new Set());
      setDeclencheurs(new Set());
      setBonus({ etat: b.depart, nouvelles: Object.keys(b.depart.pieces), roule: false, eclair: false, coffreBat: 0, annonce: null, fin: null });
      allumerSirenes('calme');
    });
    tours.arreter();
    await pauseBonus(900);
    annoncer(tr('3 relances : chaque pièce les remet à 3 !', '3 respins: every coin resets them!'));
    await pauseBonus(1300);
    for (const e of b.etapes) {
      if (!vivant.current) return;
      await attendreTour();
      if (!vivant.current) return;
      setBonus((x) => x && { ...x, roule: true, nouvelles: [], annonce: null });
      jouerEffet('roulette_tic');
      await pause(reduit ? 100 : 620 * RYTHME_BONUS);
      const comp = e.evenements.find((v): v is Extract<EvenementCF, { type: 'complices' }> => v.type === 'complices');
      const nv = e.nouvelles.filter((n) => !comp?.cles.includes(n.cle));
      setBonus((x) => x && { ...x, roule: false, nouvelles: nv.map((n) => n.cle), etat: { ...x.etat, relances: nv.length ? RELANCES_CF : x.etat.relances - 1, pieces: { ...x.etat.pieces, ...Object.fromEntries(nv.map((n) => [n.cle, { ...n.piece }])) } } });
      jouerEffet(nv.length ? 'cf_butin' : 'machine_arret');
      await pauseBonus(nv.length ? 750 : 450);
      for (const ev of e.evenements) {
        if (!vivant.current) return;
        await montrer(ev, e.nouvelles);
      }
      setBonus((x) => x && { ...x, eclair: false, etat: e.etat });
      await pauseBonus(200);
    }
    if (!vivant.current) return;
    // L'encaissement : le Baron ramasse tout, le coffre s'ouvre.
    await pauseBonus(500);
    jouerEffet('cf_encaisse');
    setBonus((x) => x && { ...x, annonce: null, fin: b });
    await pause(reduit ? 400 : 3200 * RYTHME_BONUS);
  };

  /** Les traînées de lumière, des pièces de la grille vers la jauge ; rend le moment où la dernière arrive (ms). */
  const envoyerTrainees = (part: number): number => {
    const tube = refTube.current?.getBoundingClientRect();
    const cases = refFenetre.current ? [...refFenetre.current.querySelectorAll('.cf-bande.fixe .cf-case.piece')] : [];
    if (!tube || !cases.length) return 0;
    // Le bout de l'or : à droite du tube couché (téléphone), en haut du tube debout (ordinateur).
    const k = Math.max(0.04, Math.min(1, part));
    const debout = tube.height > tube.width;
    const x1 = debout ? tube.left + tube.width / 2 : tube.left + k * tube.width;
    const y1 = debout ? tube.bottom - k * tube.height : tube.top + tube.height / 2;
    const nouvelles = cases.slice(0, 12).map((c, i) => {
      const r = c.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return { id: cle.current++, x, y, dx: x1 - x, dy: y1 - y, d: i * 70 };
    });
    setTrainees(nouvelles);
    const fin = DUREE_TRAINEE + (nouvelles.length - 1) * 70;
    window.setTimeout(() => vivant.current && setTrainees((tr0) => tr0.filter((x) => !nouvelles.includes(x))), fin + 400);
    return fin;
  };

  const lancer = async () => {
    if (occupe) return;
    if (mise > vue.solde) return setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough money for this bet.'));
    setOccupe(true);
    setErreur(null);
    setResultat(null);
    setGagnantes(new Set());
    setDeclencheurs(new Set());
    setCollecte(null);
    setRamassees(false);
    jouerEffet('machine_levier');
    const r = (await appel('casino_cf', { mise })) as { ok: boolean; erreur?: string; cf?: TourCF & { mise: number }; casino?: VueCasino };
    if (!vivant.current) return;
    if (!r.ok || !r.cf) {
      setOccupe(false);
      tours.arreter();
      if (r.casino) onVue(r.casino);
      return setErreur(r.erreur ?? tr('Pas de réponse de la machine : vérifie ta connexion et réessaie.', 'No answer from the machine: check your connection and try again.'));
    }
    const t = r.cf;
    setMasque(t.gain);
    if (r.casino) onVue(r.casino);

    // Les rouleaux : chacun s'arrête un peu après le précédent ; quand le bonus approche, les suivants font durer.
    if (!reduit) {
      const durees: number[] = [];
      const suspense: boolean[] = [];
      let fin = turbo ? 380 : 820;
      let pieces = 0;
      for (let k = 0; k < 5; k++) {
        // Suspense : il ne manque pas plus d'une pièce par rouleau restant pour ouvrir la Chambre forte.
        const sus = k >= 2 && pieces < PIECES_BONUS_CF && pieces >= PIECES_BONUS_CF - (5 - k);
        if (k) fin += sus ? (turbo ? 800 : 1350) : turbo ? 100 : 240;
        durees.push(fin);
        suspense.push(sus);
        pieces += t.grille[k].filter((c) => c.piece).length;
      }
      const bandes = t.grille.map((finale, k) => {
        const n = Math.min(40, Math.round(durees[k] / 60));
        return [...grille[k], ...Array.from({ length: n }, () => caseAuHasard(k)), ...finale];
      });
      setDefile({ bandes, durees, suspense, cle: cle.current++ });
      setGrille(t.grille);
      setArretes(0);
      setRoule(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setRoule(true)));
      durees.forEach((d, k) =>
        window.setTimeout(() => {
          if (!vivant.current) return;
          setArretes(k + 1);
          jouerEffet(t.grille[k].some((c) => c.piece) ? 'jeton' : 'machine_arret');
          if (suspense[k + 1]) jouerEffet(k >= 3 ? 'suspense_fort' : 'suspense');
        }, d),
      );
      await pause(durees[4] + 160);
      if (!vivant.current) return;
    }
    setDefile(null);
    setGrille(t.grille);
    setArretes(5);

    // La jauge du coffre : chaque pièce part en traînée de lumière jusqu'au bout de l'or de la jauge, qui monte à leur
    // arrivée (sans retenir le tour, sauf quand elle est pleine).
    if (t.jauge.ajout > 0) {
      const part = t.jauge.apres;
      const arrivee = reduit ? 0 : envoyerTrainees(part);
      window.setTimeout(() => {
        if (!vivant.current) return;
        setJauge(part);
        setEclat((x) => x + 1);
        jouerEffet('jeton');
      }, arrivee);
      if (t.jauge.pleine) await pause(arrivee + 150);
    }

    // Les gains des voies.
    const gainVoies = t.voies.reduce((s, v) => s + v.gain, 0);
    if (gainVoies > 0) {
      setGagnantes(new Set(t.voies.flatMap((v) => v.cases)));
      const meilleure = [...t.voies].sort((a, b) => b.gain - a.gain)[0];
      setResultat({ gain: gainVoies, texte: t.voies.length > 1 ? tr(`${t.voies.length} symboles gagnants`, `${t.voies.length} winning symbols`) : tr(`${NOMS_SYMBOLES[meilleure.symbole][0]} sur ${meilleure.rouleaux} rouleaux · ${meilleure.voies} voie${meilleure.voies > 1 ? 's' : ''}`, `${NOMS_SYMBOLES[meilleure.symbole][1]} on ${meilleure.rouleaux} reels · ${meilleure.voies} way${meilleure.voies > 1 ? 's' : ''}`) });
      jouerEffet(gainVoies >= 5 * t.mise ? 'bandit_gain' : 'machine_pieces');
      await pause(t.collecte || t.bonus ? 1300 : 300);
    }
    // Le Baron du dernier rouleau ramasse les pièces.
    if (t.collecte && vivant.current) {
      setGagnantes(new Set(t.collecte.cases));
      setResultat({ gain: gainVoies, texte: tr('Le Baron ramasse les pièces !', 'The Baron grabs the coins!') });
      setCollecte(cle.current++);
      jouerEffet('cf_encaisse');
      window.setTimeout(() => vivant.current && jouerEffet('machine_pieces'), 1300);
      await pause(reduit ? 200 : 2300);
      setRamassees(true);
      setGagnantes(new Set());
      setResultat({ gain: gainVoies + t.collecte.gain, texte: tr(`Le Baron ramasse ${t.collecte.cases.length} pièce${t.collecte.cases.length > 1 ? 's' : ''} : +${dollarsCourt(t.collecte.gain)}`, `The Baron grabs ${t.collecte.cases.length} coin${t.collecte.cases.length > 1 ? 's' : ''}: +${dollarsCourt(t.collecte.gain)}`) });
      setCollecte(null);
    }
    // 6 pièces : la Chambre forte.
    if (t.bonus && vivant.current) {
      const cles: string[] = [];
      t.grille.forEach((col, k) => col.forEach((c, l) => c.piece && cles.push(`${k}-${l}`)));
      setDeclencheurs(new Set(cles));
      dansBonus.current = true;
      allumerSirenes('fort');
      if (t.jauge.pleine) {
        setJaugePleine(true);
        setResultat({ gain: gainVoies, texte: tr('La jauge est pleine : la Chambre forte s’ouvre !', 'The gauge is full: the Vault opens!') });
        jouerEffet('bandit_jackpot');
        await pause(reduit ? 300 : 2200);
      } else {
        setResultat({ gain: gainVoies, texte: tr(`${cles.length} pièces : la Chambre forte s'ouvre !`, `${cles.length} coins: the Vault opens!`) });
        jouerEffet('casino_annonce');
        await pause(reduit ? 200 : 1500);
      }
      await jouerBonus(t.bonus);
      if (!vivant.current) return;
      setResultat({ gain: t.gain, texte: tr(`Chambre forte : +${dollarsCourt(t.gainBonus)}`, `Vault: +${dollarsCourt(t.gainBonus)}`) });
    }
    if (!vivant.current) return;
    setMasque(0);
    if (t.gain > 0) setResultat((x) => x ?? { gain: t.gain, texte: '' });
    await feter(t.gain);
    if (t.bonus && vivant.current)
      await passerLaPorte(() => {
        setBonus(null);
        setJaugePleine(false);
        setJauge(0);
        dansBonus.current = false;
        allumerSirenes(null);
      });
    if (!vivant.current) return;
    delaiAuto.current = turbo ? (t.gain > 0 ? 450 : 120) : t.gain > 0 ? 900 : 350;
    setOccupe(false);
  };

  const tours = useToursAuto({ pret: !occupe, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: false, fermerFete: fermerAnnonceGain });
  // Espace ou Entrée lance la relance qui attend (ordinateur).
  useEffect(() => {
    if (!attenteTour) return;
    const f = (ev: KeyboardEvent) => {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      ev.preventDefault();
      tournerBonus();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [attenteTour]);

  const enBonus = !!bonus;
  /** La ligne du Baron sur le dernier rouleau (là où les pièces volent sur téléphone). */
  const ligneBaron = Math.max(0, grille[ROULEAUX_CF - 1].findIndex((c) => c?.s === 'baron'));
  const nbPieces = bonus ? Object.keys(bonus.etat.pieces).length : 0;
  const butin = bonus ? Math.round(butinCF(bonus.etat) * mise) : 0;
  const enSuspense = defile && arretes < 5 && defile.suspense[arretes];

  // Les cases de la grille 5 × 5.
  const grilleBonus = bonus && (
    <div className={`cf-grille-bonus ${bonus.roule ? 'roule' : ''} ${bonus.eclair ? 'eclair' : ''} ${bonus.fin ? 'fin' : ''} ${attenteTour ? 'attend' : ''}`} onClick={attenteTour ? tournerBonus : undefined}>
      {Array.from({ length: 25 }, (_, n) => {
        const c = n % 5;
        const r = Math.floor(n / 5);
        const k = `${c}-${r}`;
        const p = bonus.etat.pieces[k];
        const classes = `${bonus.etat.zones.includes(r) ? 'zone' : ''} ${bonus.nouvelles.includes(k) ? 'nouvelle' : ''} ${bonus.fin ? 'ramassee' : ''}`;
        const style = { '--c': c, '--r': r, '--ordre': Math.max(0, bonus.nouvelles.indexOf(k)) } as CSSProperties;
        return p ? <Piece key={k} p={p} mise={mise} className={classes} style={style} /> : <div key={k} className={`cf-case vide ${classes}`} style={style} />;
      })}
      {bonus.annonce && (
        <div key={bonus.annonce.cle} className={`cf-annonce ${bonus.annonce.classe ?? ''}`} aria-live="assertive">
          <span>{bonus.annonce.texte}</span>
        </div>
      )}
      {bonus.fin && (
        <div className="cf-encaisse" aria-live="assertive">
          <img className="cf-encaisse-baron" src={IMG('cf-baron-collecte')} alt="" draggable={false} />
          <div className="cf-encaisse-total">
            <small>{tr('Le Baron encaisse', 'The Baron cashes in')}</small>
            <GainDefilant gain={Math.round(bonus.fin.total * mise)} duree={1800} />
            <ul>
              <li>
                {tr('Pièces', 'Coins')} <b>{dollarsCourt(Math.round(bonus.fin.pieces * mise))}</b>
              </li>
              {bonus.fin.coffre > 0 && (
                <li>
                  {tr('Coffre du Baron', 'Baron’s safe')} <b>{dollarsCourt(Math.round(bonus.fin.coffre * mise))}</b>
                </li>
              )}
              {bonus.fin.grandCasse && <li className="or">{tr('Grand Casse : ×2', 'Big Heist: ×2')}</li>}
              {bonus.fin.grand && <li className="or">{tr(`Jackpot GRAND : ${dollarsCourt(JACKPOTS_CF.grand * mise)}`, `GRAND jackpot: ${dollarsCourt(JACKPOTS_CF.grand * mise)}`)}</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );

  /** Le panneau du bonus (relances, coffre, Complices, Grand Casse, butin). */
  const panneauBonus = bonus && (
  <div className="cf-panneau">
    <div className="cf-relances" aria-label={tr(`${bonus.etat.relances} relances`, `${bonus.etat.relances} respins`)}>
      <small>{tr('Relances', 'Respins')}</small>
      <span>
        {Array.from({ length: RELANCES_CF }, (_, n) => (
          <i key={n} className={n < bonus.etat.relances ? 'allume' : ''} />
        ))}
      </span>
    </div>
    <div key={bonus.coffreBat} className={`cf-coffre ${bonus.coffreBat ? 'bat' : ''}`}>
      <img src={IMG(bonus.fin ? 'cf-coffre-ouvert' : 'cf-coffre')} alt="" draggable={false} />
      <small>{tr('Coffre du Baron', 'Baron’s safe')}</small>
      <b>{dollarsCourt(Math.round(bonus.etat.coffre * mise))}</b>
    </div>
    <div className={`cf-palier ${bonus.etat.complices ? 'ouvert' : ''}`}>
      <img src={IMG(bonus.etat.complices ? 'cf-complices' : 'cf-verrou')} alt="" draggable={false} />
      <small>{tr('Les Complices', 'Accomplices')}</small>
      <b>{bonus.etat.complices ? `+${PIECES_COMPLICES}` : `${Math.min(nbPieces, PALIER_COMPLICES)}/${PALIER_COMPLICES}`}</b>
    </div>
    <div className={`cf-palier ${bonus.etat.grandCasse ? 'ouvert' : ''}`}>
      <img src={IMG(bonus.etat.grandCasse ? 'cf-grand-casse' : 'cf-verrou')} alt="" draggable={false} />
      <small>{tr('Le Grand Casse', 'The Big Heist')}</small>
      <b>{bonus.etat.grandCasse ? '×2' : `${Math.min(nbPieces, PALIER_GRAND_CASSE)}/${PALIER_GRAND_CASSE}`}</b>
    </div>
    <div className="cf-butin">
      <small>{tr('Butin', 'Loot')}</small>
      <b>{dollarsCourt(bonus.etat.grandCasse ? butin * 2 : butin)}</b>
    </div>
  </div>
  );
  /** Sur téléphone : le logo et les deux règles. */
  const infoTelephone = (
  <div className="cf-info">
    <img src={IMG('cf-logo')} alt={tr('La Chambre forte', 'The Vault')} draggable={false} />
    <p>
      <img src={IMG('cf-piece')} alt="" /> {tr(`${PIECES_BONUS_CF} pièces ouvrent la Chambre forte`, `${PIECES_BONUS_CF} coins open the Vault`)}
    </p>
    <p>
      <img src={IMG('cf-baron')} alt="" /> {tr('sur le dernier rouleau, le Baron ramasse les pièces', 'on the last reel, the Baron grabs the coins')}
    </p>
  </div>
  );
  /** Sur ordinateur, la carte du panneau : la clé et la règle, et le Baron qui ramasse. */
  const infoCoffre = (
    <div className="cf-tableau-info">
      <p className="cf-tableau-cle">
        <img src={IMG('cf-cle')} alt="" draggable={false} />
        <span>{tr(`${PIECES_BONUS_CF} pièces ouvrent la Chambre forte`, `${PIECES_BONUS_CF} coins open the Vault`)}</span>
      </p>
      <i className="cf-tableau-sep" />
      <p>{tr('Sur le dernier rouleau, le Baron ramasse les pièces.', 'On the last reel, the Baron grabs the coins.')}</p>
    </div>
  );

  /** La jauge du coffre : couchée au-dessus de la grille (téléphone), debout contre le cadre (ordinateur). */
  const jaugeCoffre = (
    <div className={`cf-jauge ${grandEcran ? 'debout' : ''} ${jaugePleine ? 'pleine' : ''}`} aria-label={tr('La jauge du coffre : pleine, elle ouvre la Chambre forte', 'The vault gauge: when full, it opens the Vault')}>
      <img className="cf-jauge-piece" src={IMG('cf-piece')} alt="" draggable={false} />
      <div className="cf-jauge-tube" ref={refTube}>
        <i style={{ '--part': Math.min(1, Math.max(0, jauge)) } as CSSProperties}>{eclat > 0 && <em key={eclat} className="cf-jauge-eclat" />}</i>
        {jaugePleine && <span>{tr('Pleine !', 'Full!')}</span>}
      </div>
      <img className="cf-jauge-coffre" src={IMG(jaugePleine ? 'cf-coffre-ouvert' : 'cf-coffre')} alt="" draggable={false} />
    </div>
  );

  /** Le bandeau des jackpots, posé sur le haut du cadre : ils ne font qu'un. */
  const bandeauJackpots = (
    <div className="cf-jackpots" aria-label={tr('Les jackpots', 'The jackpots')}>
      <img src={IMG('cf-jackpots')} alt="" draggable={false} />
      {ORDRE_JACKPOTS.map((j) => {
        const [x, y, w, h] = PLAQUES[j];
        return (
          <span key={j} className={`cf-plaque ${j} ${jackpotVu === j ? 'vu' : ''}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}>
            <small>{tr(...NOMS_JACKPOT[j])}</small>
            <b>{court(JACKPOTS_CF[j] * mise)}</b>
          </span>
        );
      })}
    </div>
  );

  return (
    <div className={`cas-ecran cf-ecran ${enBonus ? 'en-bonus' : ''}`} style={miseEnPage}>
      <SoldeJeu solde={solde} />
      <div className={`cf-sirenes ${sirenes ?? ''}`} aria-hidden="true">
        {(['g', 'd'] as const).map((c) => (
          <span key={c} className={`cf-sirene ${c}`}>
            <i />
            <b />
          </span>
        ))}
      </div>


      {!enBonus && !grandEcran && jaugeCoffre}

      <section className="cf-scene">
        <div className="cf-cote gauche" aria-hidden="true">
          {grandEcran ? <img className="cf-baron-assis" src={IMG('cf-baron-assis')} alt="" draggable={false} /> : <img className="cf-baron-pose" src={IMG('cf-baron-pose')} alt="" draggable={false} />}
        </div>
        <div className="cf-centre">
          <div className={`cf-machine ${enBonus ? 'bonus' : ''} ${enSuspense ? 'suspense' : ''}`}>
            {enBonus ? (
              grilleBonus
            ) : (
              <div className="cf-fenetre" ref={refFenetre}>
                {grille.map((colonne, k) => {
                  const bande = defile?.bandes[k];
                  const n = bande?.length ?? 5;
                  const arrete = !defile || k < arretes;
                  return (
                    <div key={k} className={`cf-rouleau ${defile && k >= arretes && defile.suspense[k] && k === arretes ? 'attente' : ''}`}>
                      {/* Les 5 cases du résultat : toujours là (leurs images se chargent pendant que la bande tourne par-dessus). */}
                      <div className={`cf-bande fixe ${arrete ? '' : 'cachee'}`}>
                        {colonne.map((c, l) => {
                          const cleCase = `${k}-${l}`;
                          const classes = defile ? '' : ramassees && c.piece ? 'ramassee' : `${gagnantes.size ? (gagnantes.has(cleCase) ? 'gagne' : 'eteinte') : ''} ${declencheurs.has(cleCase) ? 'declenche' : ''} ${collecte && c.piece ? 'vole' : ''}`;
                          // Une pièce ramassée vole jusqu'à la mallette du Baron (sur grand écran) ou jusqu'au symbole Baron du
                          // dernier rouleau (sur téléphone), en cases depuis la sienne.
                          const vers = { '--dx': `${(MALLETTE.x * 5 - (k + 0.5)) * 100}%`, '--dy': `${(MALLETTE.y * 5 - (l + 0.5)) * 100}%`, '--dxb': `${(ROULEAUX_CF - 1 - k) * 100}%`, '--dyb': `${(ligneBaron - l) * 100}%`, '--ordre': k * 5 + l } as CSSProperties;
                          const ramasseur = !defile && collecte !== null && k === ROULEAUX_CF - 1 && l === ligneBaron;
                          return <Case key={l} c={c} mise={mise} className={ramasseur ? 'ramasseur' : classes} style={vers} />;
                        })}
                      </div>
                      {bande && !arrete && (
                        <div
                          key={defile.cle}
                          className="cf-bande tourne"
                          style={{ '--n': n, transitionDuration: `${defile.durees[k]}ms`, transform: roule ? `translateY(${(-(n - 5) / n) * 100}%)` : 'none' } as CSSProperties}
                        >
                          {bande.map((c, l) => (
                            <Case key={l} c={c} mise={mise} />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {collecte !== null && <img key={collecte} className="cf-collecteur" src={IMG('cf-baron-collecte')} alt="" draggable={false} />}
            {!enBonus && grandEcran && jaugeCoffre}
            {bandeauJackpots}
          </div>
        </div>
        <aside className="cf-cote droite">
          {grandEcran ? (
            <div className={`cf-tableau ${enBonus ? 'bonus' : ''}`}>
              <div className="cf-tableau-titre">
                <b>
                  <small>{tr('La', 'The')}</small> {tr('Chambre forte', 'Vault')}
                </b>
              </div>
              <div className="cf-tableau-carte">{enBonus && bonus ? panneauBonus : infoCoffre}</div>
            </div>
          ) : enBonus && bonus ? (
            panneauBonus
          ) : (
            infoTelephone
          )}
        </aside>
      </section>

      {!enBonus && (
        <>
          <div className={`cf-resultat ${!resultat?.texte && !occupe ? 'repos' : ''}`} aria-live="polite">
            {resultat?.texte ? (
              <span>{resultat.texte}</span>
            ) : occupe ? (
              <span>{enSuspense ? tr('Encore une pièce…', 'One more coin…') : tours.auto.actif ? tr('Tours automatiques…', 'Auto spins…') : tr('Les rouleaux tournent…', 'Reels spinning…')}</span>
            ) : (
              <span>{tr('3 125 voies · 6 pièces ouvrent la Chambre forte', '3,125 ways · 6 coins open the Vault')}</span>
            )}
          </div>
          <BarreMachine
            mise={mise}
            mises={misesDuJoueur(MISES_CF)}
            verrouillees={misesVerrouillees(MISES_CF)}
            setMise={setMise}
            solde={vue.solde}
            occupe={occupe}
            gain={resultat?.gain ?? null}
            auto={tours.auto}
            onAuto={tours.demarrer}
            onStop={tours.arreter}
            onTourner={() => void lancer()}
            onGains={() => setTable(true)}
            large
            portrait={!grandEcran}
            son={sonActif}
            onSon={basculerSon}
            turbo={turbo}
            onTurbo={basculerTurbo}
          />
        </>
      )}
      {enBonus && bonus && !bonus.fin && (
        <div className="cf-relancer">
          <button type="button" className={`cf-relancer-bouton ${attenteTour ? 'pret' : ''}`} disabled={!attenteTour} onClick={tournerBonus}>
            <b>{tr('Tourner', 'Spin')}</b>
            <small>{tr(`${bonus.etat.relances} relance${bonus.etat.relances > 1 ? 's' : ''}`, `${bonus.etat.relances} respin${bonus.etat.relances > 1 ? 's' : ''}`)}</small>
          </button>
          <button type="button" className={`cf-relancer-auto ${autoBonus ? 'actif' : ''}`} aria-pressed={autoBonus} onClick={basculerAutoBonus}>
            {tr('Auto', 'Auto')}
          </button>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      {trainees.map((t) => (
        <span key={t.id} className="cf-trainee" style={{ left: t.x, top: t.y, '--dx': `${t.dx}px`, '--dy': `${t.dy}px`, '--d': `${t.d}ms` } as CSSProperties} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <i key={k} style={{ '--k': k } as CSSProperties}>
              <b />
            </i>
          ))}
        </span>
      ))}

      {porte && <Porte porte={porte} onPasser={passerPorte} />}


      {table && (
        <div className="voile" onClick={() => setTable(false)}>
          <div className="fenetre cf-table" onClick={(e) => e.stopPropagation()}>
            <h2>{tr('Table des gains', 'Pay table')}</h2>
            <p>{tr(`3 125 voies : 3, 4 ou 5 rouleaux qui se suivent depuis la gauche, à ta mise de ${dollarsCourt(mise)} (par voie) :`, `3,125 ways: 3, 4 or 5 adjacent reels from the left, at your ${dollarsCourt(mise)} bet (per way):`)}</p>
            <ul>
              {(Object.keys(GAINS_CF) as PayantCF[]).map((s) => (
                <li key={s}>
                  <img src={IMG(SYMBOLES[s])} alt={tr(...NOMS_SYMBOLES[s])} />
                  {GAINS_CF[s].map((g, k) => (
                    <span key={k}>
                      <small>{k + 3}×</small> {dollarsCourt(Math.round(g * mise))}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p>
              <img className="cf-mini" src={IMG('cf-baron')} alt="" /> {tr('Le Baron remplace tous les symboles (sauf la pièce). Sur le dernier rouleau, il ramasse toutes les pièces visibles.', 'The Baron replaces every symbol (except coins). On the last reel, he grabs every visible coin.')}
            </p>
            <p>
              <img className="cf-mini" src={IMG('cf-piece')} alt="" /> {tr(`${PIECES_BONUS_CF} pièces ou plus ouvrent la Chambre forte : grille 5 × 5, 3 relances, chaque nouvelle pièce les remet à 3.`, `${PIECES_BONUS_CF}+ coins open the Vault: a 5 × 5 grid, 3 respins, every new coin resets them to 3.`)}
            </p>
            <p>{tr(`La jauge du coffre : les pièces qui tombent la remplissent. Quand elle est pleine, elle ouvre la Chambre forte (le Baron complète à ${PIECES_BONUS_CF} pièces).`, `The vault gauge: falling coins fill it. When it is full, it opens the Vault (the Baron tops up to ${PIECES_BONUS_CF} coins).`)}</p>
            <p>
              <img className="cf-mini" src={IMG('cf-piece-emeraude')} alt="" /> {tr('Émeraude : sa valeur va aussi dans le coffre du Baron.', 'Emerald: its value also goes into the Baron’s safe.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-rubis')} alt="" /> {tr('Rubis : sa rangée devient une zone ×2.', 'Ruby: its row becomes a ×2 zone.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-saphir')} alt="" /> {tr('Saphir : double toutes les pièces posées.', 'Sapphire: doubles every coin on the grid.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-or')} alt="" /> {tr('Or : un jackpot Mini, Minor, Major ou Maxi.', 'Gold: a Mini, Minor, Major or Maxi jackpot.')}
            </p>
            <p>
              {tr(
                `${PALIER_COMPLICES} pièces : les Complices apportent ${PIECES_COMPLICES} pièces. ${PALIER_GRAND_CASSE} pièces : le Grand Casse double tout le butin. Les 25 cases : jackpot GRAND (${dollarsCourt(JACKPOTS_CF.grand * mise)}).`,
                `${PALIER_COMPLICES} coins: the Accomplices bring ${PIECES_COMPLICES} coins. ${PALIER_GRAND_CASSE} coins: the Big Heist doubles all loot. All 25 cells: GRAND jackpot (${dollarsCourt(JACKPOTS_CF.grand * mise)}).`,
              )}
            </p>
            <p className="discret">{tr('Argent fictif, sans valeur réelle.', 'Play money, no real value.')}</p>
            <button type="button" className="principal" onClick={() => setTable(false)}>
              {tr('Fermer', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
