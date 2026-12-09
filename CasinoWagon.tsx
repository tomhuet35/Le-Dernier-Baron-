/**
 * The Conductor's Gold (shared/wagon.ts) : la machine du Contrôleur, dans la gare du Baron Express. Le serveur tire tout
 * le tour, bonus compris ; ici on le rejoue : les rouleaux, les pierres qui remplissent les trois wagons, leurs
 * explosions et leurs jeux (free games, choix des jackpots), et le bonus du Contrôleur, tour par tour (au doigt du joueur) : les pièces qui restent, le Contrôleur qui se pose et encaisse, les
 * billets d'or qui montent dans l'échelle et le font grandir, jusqu'au 5 × 5 où tout paie.
 */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import {
  BILLETS_PAR_PALIER,
  COTE_BONUS_WG,
  GAINS_WG,
  JACKPOTS_WG,
  JAUGES_VIDES,
  MISES_WG,
  ORDRE_JACKPOTS_WG,
  RANGEES_WG,
  TOURS_GRATUITS_WG,
  MULTI_GRATUITS_WG,
  WAGONS_WG,
  PIERRES_WG,
  SACOCHES_CHOIX,
  ROULEAUX_WG,
  TAILLES_WG,
  TOURS_BONUS_WG,
  TOURS_PALIER_WG,
  type BonusWG,
  type JaugesWG,
  type PierreWG,
  type SacocheChoix,
  type CaseWG,
  type GrilleWG,
  type JackpotWG,
  type ObjetWG,
  type PayantWG,
  type SymboleWG,
  type TourWG,
  type WagonWG,
} from '../../shared/wagon';
import type { VueCasino } from '../../shared/casino';
import type { Appel } from './App';
import { BarreMachine } from './BarreMachine';
import { annoncerGain, fermerAnnonceGain, palierAnnonce } from './AnnonceGain';
import { abonnerReglages, changerReglages, lireReglages } from './reglages';
import { dollarsCourt, GainDefilant, misesDuJoueur, misesVerrouillees, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
import { EN, tr } from './traduction';
import { jouerEffet, mouvementReduit } from './ui';
import './wagon.css';

const CLE_MISE = 'baron-wg-mise';
const CLE_TURBO = 'baron-wg-turbo';
const CLE_SON = 'baron-son-avant';
const pause = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));

/** Les images du jeu (wg-*.webp). */
export const IMAGES_WG = {
  logo: 'wg-logo',
  fond: 'wg-fond-paysage',
  fondPortrait: 'wg-fond-portrait',
  fondBonus: 'wg-fond-bonus-paysage',
  fondBonusPortrait: 'wg-fond-bonus-portrait',
  cadre: 'wg-cadre',
  cadreBonus: 'wg-cadre-bonus',
  wagonVide: 'wg-wagon-vide',
  piece: 'wg-piece',
  sacoche: 'wg-sacoche',
  billet: 'wg-billet',
  joker: 'wg-joker',
  ctlFier: 'wg-ctl-fier',
  ctlAttrape: 'wg-ctl-attrape',
  ctlSifflet: 'wg-ctl-sifflet',
  tunnelP: 'wg-tunnel-p',
  tunnelV: 'wg-tunnel-v',
  loco: 'wg-loco',
  phare: 'wg-phare',
  vapeur: 'wg-vapeur',
  etincelles: 'wg-etincelles',
  ctlDebout: 'wg-ctl-debout',
  plaqueRubis: 'wg-plaque-gratuits',
  plaqueOr: 'wg-plaque-bonus',
  plaqueEmeraude: 'wg-plaque-jackpots',
  casquette: 'wg-casquette',
  lanterne: 'wg-lanterne',
  montre: 'wg-montre',
  valise: 'wg-valise',
  a: 'wg-a',
  k: 'wg-k',
  q: 'wg-q',
  j: 'wg-j',
  plusTour: 'wg-plus-tour',
  tapis: 'wg-tapis',
  ticketOr: 'wg-ticket-or',
  compteur: 'wg-compteur',
  iconeGain: 'wg-icone-gain',
  rubis: 'wg-pierre-rubis',
  pepite: 'wg-pierre-pepite',
  emeraude: 'wg-pierre-emeraude',
};
const IMG = (n: keyof typeof IMAGES_WG | string) => `/cartes/${(IMAGES_WG as Record<string, string>)[n] ?? n}.webp`;
/** Les images à charger avant le jeu (liste de ressourcesJeux.ts). */
/** Les couches d'un wagon chargé (sur la toile du wagon vide) : le fond, le grand tas, ce qui déborde. */
const COUCHES_WAGON = ['bas', 'tas', 'deborde'] as const;
const COUCHE = (w: WagonWG, c: (typeof COUCHES_WAGON)[number]) => `/cartes/wg-wagon-${w}-${c}.webp`;
export const IMAGES_WG_NOMS = [...new Set(Object.values(IMAGES_WG)), ...WAGONS_WG.flatMap((w) => COUCHES_WAGON.map((c) => `wg-wagon-${w}-${c}`)), 'wg-jp-mini', 'wg-jp-minor', 'wg-jp-major', 'wg-jp-grand', ...WAGONS_WG.map((w) => `wg-eclat-${w}`), 'wg-eclat-or'];

/** Les décors et les cadres, passés au CSS. */
const DECORS = {
  '--wg-fond': `url(${IMG('fond')})`,
  '--wg-fond-p': `url(${IMG('fondPortrait')})`,
  '--wg-fond-b': `url(${IMG('fondBonus')})`,
  '--wg-fond-bp': `url(${IMG('fondBonusPortrait')})`,
  '--wg-cadre': `url(${IMG('cadre')})`,
  '--wg-cadre-b': `url(${IMG('cadreBonus')})`,
  '--wg-tapis': `url(${IMG('tapis')})`,
  '--wg-ticket-or': `url(${IMG('ticketOr')})`,
  '--wg-compteur': `url(${IMG('compteur')})`,
  '--wg-eclat-or': `url(/cartes/wg-eclat-or.webp)`,
} as CSSProperties;

const NOMS_SYMBOLES: Record<PayantWG, [string, string]> = {
  casquette: ['Casquette', 'Cap'],
  lanterne: ['Lanterne', 'Lantern'],
  montre: ['Montre', 'Watch'],
  valise: ['Valise', 'Suitcase'],
  a: ['As', 'Ace'],
  k: ['Roi', 'King'],
  q: ['Dame', 'Queen'],
  j: ['Valet', 'Jack'],
};
const NOMS_WAGONS: Record<WagonWG, [string, string]> = { rubis: ['Wagon rubis', 'Ruby wagon'], or: ['Wagon d’or', 'Gold wagon'], emeraude: ['Wagon émeraude', 'Emerald wagon'] };
/** Ce que fait exploser chaque wagon (son étiquette). */
const JEUX_WAGONS: Record<WagonWG, [string, string]> = { rubis: ['Free games', 'Free games'], or: ['Bonus', 'Bonus'], emeraude: ['Jackpots', 'Jackpots'] };
/** La pierre de chaque wagon. */
const PIERRE_DU_WAGON: Record<WagonWG, PierreWG> = { rubis: 'rubis', or: 'pepite', emeraude: 'emeraude' };
/** La plaque sous chaque wagon. */
const PLAQUE_DU_WAGON: Record<WagonWG, keyof typeof IMAGES_WG> = { rubis: 'plaqueRubis', or: 'plaqueOr', emeraude: 'plaqueEmeraude' };
const NOMS_JACKPOTS: Record<JackpotWG, string> = { mini: 'MINI', minor: 'MINOR', major: 'MAJOR', grand: 'GRAND' };

/** « 1,5 M », « 300 k » : la valeur d'une pièce, posée dessus. */
function court(n: number): string {
  const f = (x: number) => x.toLocaleString(EN ? 'en-US' : 'fr-FR', { maximumFractionDigits: x < 10 ? 1 : 0 });
  if (n >= 1e9) return `${f(n / 1e9)}${EN ? 'B' : ' Md'}`;
  if (n >= 1e6) return `${f(n / 1e6)}M`;
  if (n >= 1e3) return `${f(n / 1e3)}k`;
  return f(n);
}

const SYMBOLES_AU_HASARD: SymboleWG[] = ['casquette', 'lanterne', 'montre', 'valise', 'a', 'k', 'q', 'j', 'a', 'k', 'q', 'j', 'piece'];
function caseAuHasard(r: number, gratuit = false): CaseWG {
  const s = SYMBOLES_AU_HASARD[Math.floor(Math.random() * (SYMBOLES_AU_HASARD.length - (gratuit ? 1 : 0)))];
  if (!gratuit && Math.random() < 0.03) return { s: PIERRES_WG[Math.floor(Math.random() * 3)] };
  if (s === 'piece') return { s, valeur: [0.5, 1, 2][Math.floor(Math.random() * 3)] };
  if (r >= 1 && r <= 3 && Math.random() < (gratuit ? 0.2 : 0.05)) return { s: 'joker' };
  return { s };
}
const grilleDepart = (): GrilleWG =>
  Array.from({ length: ROULEAUX_WG }, (_, r) => Array.from({ length: RANGEES_WG }, (_, l) => ({ s: (['casquette', 'a', 'lanterne', 'k', 'montre', 'q', 'valise', 'j'] as SymboleWG[])[(r * 2 + l * 3) % 8] })));

function Case({ c, mise, className = '', style, cle }: { c: CaseWG; mise: number; className?: string; style?: CSSProperties; cle?: string }) {
  if (PIERRES_WG.includes(c.s as PierreWG))
    return (
      <div className={`wg-case pierre ${c.s} ${className}`} style={style} data-cle={cle}>
        <img src={IMG(c.s)} alt="" draggable={false} />
      </div>
    );
  if (c.s === 'piece')
    return (
      <div className={`wg-case piece ${className}`} style={style}>
        <img src={IMG('piece')} alt="" draggable={false} />
        <b>{court((c.valeur ?? 0) * mise)}</b>
      </div>
    );
  return (
    <div className={`wg-case ${c.s} ${className}`} style={style}>
      <img src={IMG(c.s)} alt={c.s === 'joker' ? 'WILD' : ''} draggable={false} />
    </div>
  );
}

/** Ce qui peut être posé sur la grille du bonus : pièces, sacoches, billets d'or et +1 SPIN (ces deux-là attendent le Contrôleur). */
type ObjetVue = ObjetWG | { type: 'billet' } | { type: 'tour' };

function Objet({ o, mise, className = '', style }: { o: ObjetVue; mise: number; className?: string; style?: CSSProperties }) {
  if (o.type === 'tour')
    return (
      <div className={`wg-objet tour ${className}`} style={style}>
        <img src={IMG('plusTour')} alt="+1 SPIN" draggable={false} />
      </div>
    );
  if (o.type === 'billet')
    return (
      <div className={`wg-objet billet ${className}`} style={style}>
        <img src={IMG('billet')} alt="" draggable={false} />
      </div>
    );
  if (o.type === 'sacoche')
    return (
      <div className={`wg-objet sacoche ${o.jackpot} ${className}`} style={style}>
        <img src={IMG('sacoche')} alt="" draggable={false} />
        <b>{NOMS_JACKPOTS[o.jackpot]}</b>
      </div>
    );
  return (
    <div className={`wg-objet piece ${o.valeur >= 10 ? 'grosse' : ''} ${className}`} style={style}>
      <img src={IMG('piece')} alt="" draggable={false} />
      <b>{court(o.valeur * mise)}</b>
    </div>
  );
}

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
 * Grand écran : la mise en page de la maquette (1672 × 941), en pixels. La zone de jeu va du bas de la barre du haut au
 * haut du marbre de la console ; sur la maquette, elle fait 1672 × 750 (le repère, en « px de maquette ») :
 * - le logo en (cL − 200, 5), 323 de large ; le Contrôleur debout, 442 × 610, sa main ouverte sur le bord gauche du
 *   cadre (cL + 75), le bas derrière la console ;
 * - les trois wagons (30 % de la largeur du cadre), au-dessus des rouleaux 1, 3 et 5, le bas (roues et rails) caché
 *   derrière le haut du cadre ; leurs plaques (Free games, Bonus, Jackpots) sur leur devant ; le logo, à leur gauche,
 *   rétrécit s'il le faut ;
 * - le cadre des rouleaux en (cL, 160), cw × ch (930 × 517) ; la colonne des jackpots à 21 à sa droite, jw de large
 *   (336), de 8,7 % à 93,2 % de sa hauteur ; une marge mr (90) à droite ;
 * - le résultat du tour sous le cadre, centré 65 à droite de son milieu, 320 × 43 (plus large si son texte l'est).
 * L'échelle s suit la hauteur de la zone. Sur un écran plus large que la maquette, le cadre s'élargit un peu (jusqu'à
 * 960) et le tout reste centré. Sur un écran moins large, on serre dans l'ordre la marge de droite (12), le cadre (jusqu'à
 * 838 : ses proportions), sa place à gauche (280) et les jackpots (300) ; puis l'échelle suit la largeur, et la hauteur
 * qui reste agrandit le cadre (jusqu'à des cases carrées) avant d'être partagée en haut et en bas.
 */
export function miseEnPageWG(Wz: number, Hz: number): Record<string, string> {
  const sh = Hz / 750;
  const Wr = Wz / sh;
  let cL = 295;
  let cw = 930;
  let jw = 336;
  let mr = 90;
  let s = sh;
  if (Wr >= 1672) cw += Math.min(30, (Wr - 1672) * 0.3);
  else {
    let manque = 1672 - Wr;
    const serrer = (v: number, min: number) => {
      const d = Math.min(manque, v - min);
      manque -= d;
      return v - d;
    };
    mr = serrer(mr, 12);
    cw = serrer(cw, 838);
    cL = serrer(cL, 280);
    jw = serrer(jw, 300);
    if (manque > 0) s = Wz / (cL + cw + 21 + jw + mr);
  }
  const Wc = cL + cw + 21 + jw + mr;
  // La hauteur qui reste agrandit le cadre (des cases au plus carrées : 0,87 cw / 5 = 0,7 ch / 3).
  const reste = Math.max(0, Hz / s - 750);
  const dh = Math.min(reste * 0.7, Math.max(0, (0.87 * cw * 3) / (5 * 0.699) - 517));
  const ch = 517 + dh;
  const ox = (Wz - Wc * s) / 2;
  const oy = Math.max(0, (Hz - (750 + dh) * s) / 2);
  const X = (x: number) => `${Math.round(ox + x * s)}px`;
  const Y = (y: number) => `${Math.round(oy + y * s)}px`;
  const L = (l: number) => `${Math.round(l * s * 10) / 10}px`;
  // Les wagons au-dessus des rouleaux 1, 3 et 5 (l'ouverture du cadre commence à 6,46 % de sa largeur, chaque rouleau
  // en fait 17,4 %) ; le logo tient à leur gauche.
  const pas = 0.348 * cw;
  const wi = Math.min(0.3 * cw, pas - 8);
  // L'image d'un wagon (1485 × 1005) : ses 12,5 % du bas (les rails) sont coupés, et la coupe passe derrière le
  // tuyau du haut du cadre (son bord opaque est à 2,7 % de sa hauteur, qui vaut ch).
  const wh = wi / 1.4776;
  const wy = 160 + 0.045 * ch - 0.875 * wh;
  const x1 = cL + 0.0646 * cw + 0.087 * cw;
  const logoX = Math.max(8 / s, cL - 265);
  const logoW = Math.max(220, Math.min(323, x1 - wi / 2 - 10 - logoX));
  // Le Contrôleur : 610 de haut, le bas juste sous le haut du marbre (il descend quand le cadre s'agrandit).
  const ctH = 610;
  const jy = 160 + 0.01 * ch;
  const jh = 0.98 * ch;
  return {
    '--u': `${Math.max(20, Math.floor(((0.699 * ch) / 3) * s))}px`,
    '--fwg': L(cw),
    '--ca-x': X(cL),
    '--ca-y': Y(160),
    '--lg-x': X(logoX),
    '--lg-y': Y(5),
    '--lg-w': L(logoW),
    '--ct-x': X(cL + 75 - ctH * 0.725),
    '--ct-y': Y(750 + dh + 10 - ctH),
    '--ct-w': L(ctH * 0.725),
    '--wa-x': X(x1 - pas / 2),
    '--wa-y': Y(wy),
    '--wa-w': L(3 * pas),
    '--wa-h': L(wh),
    '--wa-p': L(pas),
    '--wa-i': L(wi),
    '--wa-t': L(20),
    '--jp-x': X(cL + cw + 21),
    '--jp-y': Y(jy),
    '--jp-w': L(jw),
    '--jp-h': L(jh),
    '--jp-i': L(Math.min(jw * 0.86, (jh / 4) * 2.5)),
    '--re-x': X(cL + cw / 2 + 65),
    '--re-y': Y(160 + ch),
    '--re-w': L(320),
    '--re-h': L(43),
    '--re-t': L(22),
  };
}

/**
 * La taille d'une case (--u), en pixels d'après la place de la scène : la machine (les wagons, le cadre 5 × 3 et les
 * jackpots au-dessus, sur téléphone) ou le bonus (la grille 5 × 5 et l'échelle) y tiennent ; sur grand écran hors du
 * bonus, toute la mise en page de la maquette (miseEnPageWG). Calculée ici plutôt qu'en CSS (Safari calcule mal les
 * longues formules en unités d'écran).
 */
function useCase(scene: RefObject<HTMLDivElement | null>, grand: boolean, enBonus: boolean) {
  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    const ecran = el.parentElement;
    const poses: string[] = [];
    const placer = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (!W || !H) return;
      for (const k of poses.splice(0)) {
        el.style.removeProperty(k);
        ecran?.style.removeProperty(k);
      }
      if (grand && !enBonus) {
        // La zone de jeu : du haut de la scène au haut du marbre de la console (les trois quarts du bas de la console).
        const console = ecran?.querySelector('.bm-large');
        const hc = console ? console.getBoundingClientRect().height : 120;
        const Hz = window.innerHeight - 0.754 * hc - el.getBoundingClientRect().top;
        if (Hz < 100) return;
        const vars = miseEnPageWG(W, Hz);
        for (const [k, v] of Object.entries(vars)) {
          el.style.setProperty(k, v);
          poses.push(k);
        }
        // Le résultat du tour est hors de la scène : ses coordonnées passent sur l'écran du jeu, décalées de la scène.
        if (ecran) {
          const px = (v: string) => Number(v.replace('px', ''));
          ecran.style.setProperty('--re-x', `${px(vars['--re-x']) + el.offsetLeft}px`);
          ecran.style.setProperty('--re-y', `${px(vars['--re-y']) + el.offsetTop}px`);
          for (const k of ['--re-w', '--re-h', '--re-t', '--u']) ecran.style.setProperty(k, vars[k]);
        }
        return;
      }
      // Les cases sont plus larges que hautes (--cw) et remplissent l'ouverture des cadres (87 % de leur largeur) : aux
      // rouleaux, le cadre fait 7,04 cases de large (ses proportions), et la machine 7,8 de haut (jackpots, wagons, cadre) ;
      // au bonus, 1,12 u (sur grand écran : les compteurs à gauche, la grille, l'échelle à droite : 12,7 u de large ; le
      // cadre de la grille fait 7 u de haut).
      const u = enBonus ? (grand ? Math.min(W / 13.1, H / 7.3) : Math.min(W / 6.95, H / 9.3)) : Math.min(W / 7.2, H / 7.8);
      for (const x of [el, ecran]) {
        // Posée aussi sur l'écran du jeu : le logo (hors de la scène) suit la même mesure.
        x?.style.setProperty('--u', `${Math.max(30, Math.floor(u))}px`);
      }
    };
    placer();
    // La scène, la page (la barre du haut peut changer de hauteur) et la fenêtre ; une relecture après la mise en place.
    const ro = new ResizeObserver(placer);
    ro.observe(el);
    ro.observe(document.body);
    window.addEventListener('resize', placer);
    const t = window.setTimeout(placer, 400);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
      window.removeEventListener('resize', placer);
    };
  }, [scene, grand, enBonus]);
}

interface Defile {
  bandes: CaseWG[][];
  durees: number[];
  cle: number;
}
/** Le choix des jackpots : 12 sacoches ; ce que chacune montre (null : fermée). */
interface VueChoix {
  sacoches: (SacocheChoix | null)[];
  /** Les sacoches ouvertes par le joueur (les autres se montrent à la fin). */
  ouvertes: number[];
  trouves: Record<JackpotWG, number>;
  gagne: JackpotWG | null;
  attend: boolean;
}
const AUCUN_TROUVE: Record<JackpotWG, number> = { mini: 0, minor: 0, major: 0, grand: 0 };

interface VueBonus {
  cases: Record<string, ObjetVue>;
  /** Ce qui vient de tomber (ça tombe en place). */
  nouvelles: Set<string>;
  /** Ce que le Contrôleur vient de ramasser : billets (vers l'échelle) et +1 SPIN (vers le compteur des tours). */
  partent: Record<string, 'billet' | 'tour'>;
  /** Le Contrôleur : sa case en haut à gauche et sa taille ; marche : il est en route. */
  ctl: { c: number; r: number; t: number };
  marche: boolean;
  encaisse: string[];
  /** Le compteur des tours qui vient de gagner un tour (+1 SPIN). */
  plusTour: number;
  billets: number;
  taille: number;
  tour: number;
  tours: number;
  cumul: number;
  gainTour: { valeur: number; cle: number } | null;
  annonce: { texte: string; sous?: string; cle: number; classe?: string; plaque?: JackpotWG } | null;
  roule: boolean;
  tetes: 'fier' | 'attrape' | 'sifflet';
  fin: number | null;
}

export function JeuWagon({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  void onRetour;
  const [mise, setMise] = useState(() => {
    const m = Number(localStorage.getItem(CLE_MISE));
    if (misesDuJoueur(MISES_WG).includes(m)) return m;
    const ok = misesDuJoueur(MISES_WG).filter((x) => x <= Math.max(MISES_WG[0], vue.solde / 50));
    return ok[ok.length - 1] ?? MISES_WG[0];
  });
  const [grille, setGrille] = useState<GrilleWG>(grilleDepart);
  const [defile, setDefile] = useState<Defile | null>(null);
  const [roule, setRoule] = useState(false);
  const [arretes, setArretes] = useState(ROULEAUX_WG);
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [gagnantes, setGagnantes] = useState<Set<string>>(new Set());
  const [resultat, setResultat] = useState<{ gain: number; texte: string } | null>(null);
  /** Le remplissage montré des wagons pendant un tour (null : celui de la vue, pour la mise). */
  const [niveaux, setNiveaux] = useState<JaugesWG | null>(null);
  /** Le wagon qui explose. */
  const [explose, setExplose] = useState<{ w: WagonWG; cle: number } | null>(null);
  /** Les pierres qui volent jusqu'à leur wagon (en px dans la scène), et les cases qu'elles ont quittées. */
  const [vols, setVols] = useState<{ cle: string; pierre: PierreWG; x: number; y: number; l: number; h: number; dx: number; dy: number }[]>([]);
  const [parties, setParties] = useState<Set<string>>(new Set());
  const [gratuits, setGratuits] = useState<{ tour: number; total: number } | null>(null);
  const [choix, setChoix] = useState<VueChoix | null>(null);
  /** L'annonce posée sur les rouleaux (free games, jackpots). */
  const [flash, setFlash] = useState<{ texte: string; sous?: string; classe: string; plaque?: JackpotWG; cle: number } | null>(null);
  const grilleActuelle = useRef<GrilleWG>(grille);
  const [bonus, setBonus] = useState<VueBonus | null>(null);
  const [entree, setEntree] = useState<number | null>(null);
  /** L'entrée se termine (passée d'un toucher, ou après l'éclair) : elle s'efface sur la grille du bonus. */
  const [entreeFin, setEntreeFin] = useState(false);
  const [table, setTable] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const grandEcran = useGrandEcran();
  useCase(scene, grandEcran, !!bonus);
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
  const vivant = useRef(true);
  const delaiAuto = useRef(400);
  const cle = useRef(1);
  useEffect(() => {
    vivant.current = true;
    for (const n of IMAGES_WG_NOMS) new Image().src = `/cartes/${n}.webp`;
    return () => {
      vivant.current = false;
      reveilTour.current?.();
      reveilEntree.current?.();
      reveilChoix.current?.(0);
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_MISE, String(mise));
    } catch {
      /* rien */
    }
  }, [mise]);

  /**
   * Les mini-jeux se jouent toujours au doigt du joueur, jamais en automatique : chaque tour du bonus attend qu'il
   * touche TOURNER (ou la grille, ou Espace), chaque sacoche qu'il la touche. Les tours automatiques s'arrêtent quand un
   * mini-jeu commence.
   */
  const [attenteTour, setAttenteTour] = useState(false);
  const reveilTour = useRef<(() => void) | null>(null);
  const attendreTour = () =>
    !vivant.current
      ? Promise.resolve()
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
  const reveilChoix = useRef<((i: number) => void) | null>(null);
  const attendreChoix = () =>
    !vivant.current
      ? Promise.resolve(0)
      : new Promise<number>((ok) => {
          reveilChoix.current = (i) => {
            reveilChoix.current = null;
            ok(i);
          };
        });
  /** L'entrée du bonus se passe d'un toucher. */
  const reveilEntree = useRef<(() => void) | null>(null);
  const attendreEntree = (ms: number) =>
    new Promise<void>((ok) => {
      const fin = () => {
        window.clearTimeout(t);
        reveilEntree.current = null;
        ok();
      };
      const t = window.setTimeout(fin, ms);
      reveilEntree.current = fin;
    });

  const solde = vue.solde - masque;
  useSoldeAnime(solde);
  const reduit = mouvementReduit();

  /** Les gros gains : l'annonce commune à tous les jeux (BIG, SUPER, MASSIVE, LEGENDARY WIN), qu'on attend. */
  const feter = async (gain: number) => {
    if (!palierAnnonce(gain, mise) || !vivant.current) return;
    if (!reduit) await pause(500);
    await annoncerGain(gain, mise);
  };

  const majBonus = (f: (b: VueBonus) => Partial<VueBonus>) => setBonus((b) => (b ? { ...b, ...f(b) } : b));

  /**
   * Le bonus du Contrôleur, tour par tour, au doigt du joueur. À chaque tour, ce qui tombe tombe ; puis le Contrôleur
   * marche case par case vers chaque billet et chaque +1 SPIN (le plus proche d'abord) ; à chaque arrêt, il encaisse
   * ce qui est dans son cadre, qui quitte la grille. Sans rien à ramasser, il reste où il est.
   */
  const jouerBonus = async (b: BonusWG, m: number) => {
    tours.arreter();
    const rythme = turbo ? 0.65 : 1;
    const p = (ms: number) => pause(reduit ? Math.min(ms, 250) : Math.round(ms * rythme));
    const N = COTE_BONUS_WG;
    let pos = { ...b.debut };
    setBonus({
      cases: { ...b.depart },
      nouvelles: new Set(),
      partent: {},
      ctl: { ...pos, t: TAILLES_WG[0] },
      marche: false,
      encaisse: [],
      plusTour: 0,
      billets: 0,
      taille: TAILLES_WG[0],
      tour: 0,
      tours: TOURS_BONUS_WG,
      cumul: 0,
      gainTour: null,
      annonce: { texte: tr('Bonus du Contrôleur', 'Conductor’s Bonus'), sous: tr('Il va chercher les billets d’or et les +1 SPIN, et encaisse tout ce qui est dans son cadre', 'He fetches the golden tickets and +1 SPINs, and cashes everything in his frame'), cle: cle.current++ },
      roule: false,
      tetes: 'fier',
      fin: null,
    });
    jouerEffet('bw_sifflet');
    await p(3000);
    majBonus(() => ({ annonce: null }));
    for (const [i, e] of b.etapes.entries()) {
      if (!vivant.current) return;
      await attendreTour();
      if (!vivant.current) return;
      const t = e.taille;
      pos = { c: Math.min(pos.c, N - t), r: Math.min(pos.r, N - t) };
      // La grille tourne : ce qui est posé tremble.
      majBonus(() => ({ roule: true, encaisse: [], gainTour: null, tour: i + 1, annonce: null, nouvelles: new Set(), partent: {}, tetes: 'fier' }));
      jouerEffet('ex_tchou');
      await p(1100);
      // Ce qui tombe.
      majBonus((x) => ({ roule: false, nouvelles: new Set(e.nouvelles.map((n) => n.cle)), cases: { ...x.cases, ...Object.fromEntries(e.nouvelles.map((n) => [n.cle, n.objet as ObjetVue])) } }));
      if (e.nouvelles.length) jouerEffet(e.nouvelles.some((n) => n.objet.type === 'billet' || n.objet.type === 'tour') ? 'bw_cloche' : 'jeton');
      await p(e.nouvelles.length ? 1300 : 600);
      // À 5 × 5, il couvre toute la grille : tout paie.
      if (t === N) {
        majBonus(() => ({ annonce: { texte: tr('Tout paie !', 'All pay!'), cle: cle.current++, classe: 'or' } }));
        jouerEffet('casino_annonce');
        await p(1500);
        majBonus(() => ({ annonce: null }));
      }
      // Il marche jusqu'à chaque arrêt, puis encaisse son cadre.
      let fait = -1;
      for (const a of e.arrets) {
        if (!vivant.current) return;
        if (a.pas > fait) {
          majBonus(() => ({ marche: true, tetes: 'fier', gainTour: null, encaisse: [] }));
          for (let k = fait + 1; k <= a.pas; k++) {
            pos = e.chemin[k];
            const ici = pos;
            majBonus((x) => ({ ctl: { ...x.ctl, c: ici.c, r: ici.r } }));
            jouerEffet('tic', { volume: 0.35 });
            await p(460);
          }
          fait = a.pas;
          majBonus(() => ({ marche: false }));
          await p(250);
        }
        const valeur = a.pieces + a.jackpots.reduce((s, j) => s + JACKPOTS_WG[j], 0);
        const ramasse = [...a.billets, ...a.plus];
        majBonus((x) => ({
          tetes: a.cles.length || ramasse.length ? 'attrape' : 'fier',
          encaisse: a.cles,
          partent: Object.fromEntries([...a.billets.map((k) => [k, 'billet' as const]), ...a.plus.map((k) => [k, 'tour' as const])]),
          cumul: x.cumul + valeur,
          gainTour: valeur > 0 ? { valeur, cle: cle.current++ } : x.gainTour,
        }));
        if (valeur > 0) jouerEffet(valeur >= 10 ? 'bandit_gain' : 'cf_encaisse');
        if (ramasse.length) jouerEffet('bw_poincon');
        await p(valeur > 0 || ramasse.length ? 1300 : 500);
        // Les billets sont montés dans l'échelle, les +1 SPIN dans le compteur des tours.
        majBonus((x) => ({
          billets: a.echelle,
          tours: a.tours,
          plusTour: a.plus.length ? x.plusTour + 1 : x.plusTour,
          partent: {},
          cases: Object.fromEntries(Object.entries(x.cases).filter(([k]) => !ramasse.includes(k) && !a.cles.includes(k))),
        }));
        if (a.plus.length) {
          majBonus(() => ({ annonce: { texte: tr(`+${a.plus.length} tour${a.plus.length > 1 ? 's' : ''}`, `+${a.plus.length} spin${a.plus.length > 1 ? 's' : ''}`), cle: cle.current++, classe: 'grandit' } }));
          jouerEffet('bw_multi');
          await p(1300);
          majBonus(() => ({ annonce: null }));
        }
        for (const j of a.jackpots) {
          majBonus(() => ({ annonce: { texte: 'JACKPOT', sous: `+${dollarsCourt(Math.round(JACKPOTS_WG[j] * m))}`, cle: cle.current++, classe: 'jackpot', plaque: j } }));
          jouerEffet('bw_jackpot');
          await p(2200);
          majBonus(() => ({ annonce: null }));
        }
        await p(350);
      }
      majBonus(() => ({ cumul: e.cumul, encaisse: [] }));
      // Il grandit : plus grand, et des tours en plus.
      if (e.tailleApres > e.taille) {
        const ta = e.tailleApres;
        const gagnes = TOURS_PALIER_WG[TAILLES_WG.indexOf(ta) - 1];
        pos = { c: Math.min(pos.c, N - ta), r: Math.min(pos.r, N - ta) };
        const ici = pos;
        majBonus(() => ({ taille: ta, tours: e.tours, ctl: { c: ici.c, r: ici.r, t: ta }, tetes: 'sifflet', annonce: { texte: tr(`Le Contrôleur grandit : ${ta} × ${ta}`, `The Conductor grows: ${ta} × ${ta}`), sous: tr(`+${gagnes} tour${gagnes > 1 ? 's' : ''}`, `+${gagnes} spin${gagnes > 1 ? 's' : ''}`), cle: cle.current++, classe: 'grandit' } }));
        jouerEffet('bw_jackpot');
        await p(2400);
        majBonus(() => ({ annonce: null }));
      } else majBonus(() => ({ tours: e.tours }));
      await p(500);
    }
    if (!vivant.current) return;
    // La fin : le Contrôleur encaisse le total.
    majBonus(() => ({ encaisse: [], gainTour: null, fin: b.total, tetes: 'sifflet' }));
    jouerEffet('bandit_jackpot');
    await p(3800);
  };

  /** Les rouleaux tournent jusqu'à la grille donnée ; chacun s'arrête un peu après le précédent. */
  const tourner = async (finale: GrilleWG, gratuit = false) => {
    if (!reduit) {
      const durees: number[] = [];
      let fin = turbo ? 380 : gratuit ? 700 : 820;
      for (let k = 0; k < ROULEAUX_WG; k++) {
        if (k) fin += turbo ? 100 : gratuit ? 190 : 230;
        durees.push(fin);
      }
      const depart = grilleActuelle.current;
      const bandes = finale.map((f, k) => {
        const n = Math.min(36, Math.round(durees[k] / 60));
        // Les pierres du tour d'avant sont parties dans leur wagon : leur case ne revient pas.
        const haut = depart[k].map((c) => (PIERRES_WG.includes(c.s as PierreWG) ? caseAuHasard(k, true) : c));
        return [...haut, ...Array.from({ length: n }, () => caseAuHasard(k, gratuit)), ...f];
      });
      setDefile({ bandes, durees, cle: cle.current++ });
      setGrille(finale);
      grilleActuelle.current = finale;
      setArretes(0);
      setRoule(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setRoule(true)));
      durees.forEach((d, k) =>
        window.setTimeout(() => {
          if (!vivant.current) return;
          setArretes(k + 1);
          jouerEffet(finale[k].some((c) => PIERRES_WG.includes(c.s as PierreWG)) ? 'fc_ting' : finale[k].some((c) => c.s === 'piece') ? 'jeton' : 'machine_arret');
        }, d),
      );
      await pause(durees[ROULEAUX_WG - 1] + 160);
      if (!vivant.current) return;
    }
    setDefile(null);
    setGrille(finale);
    grilleActuelle.current = finale;
    setArretes(ROULEAUX_WG);
  };

  /** Une annonce sur les rouleaux, le temps donné. */
  const annonceRouleaux = async (f: Omit<NonNullable<typeof flash>, 'cle'>, ms: number) => {
    setFlash({ ...f, cle: cle.current++ });
    await pause(reduit ? Math.min(ms, 400) : ms);
    if (vivant.current) setFlash(null);
  };

  /** Les pierres volent jusqu'à leur wagon, qui se remplit. */
  const envoyerPierres = async (t: TourWG) => {
    const sc = scene.current;
    if (sc && !reduit) {
      const base = sc.getBoundingClientRect();
      const v = t.pierres.flatMap((p) => {
        const c = sc.querySelector(`.wg-bande.fixe [data-cle="${p.cle}"] img`);
        const w = sc.querySelector(`.wg-wagon.${p.wagon} .wg-wagon-img`);
        if (!c || !w) return [];
        const a = c.getBoundingClientRect();
        const b = w.getBoundingClientRect();
        const [r, l] = p.cle.split('-').map(Number);
        return [{ cle: p.cle, pierre: grilleActuelle.current[r][l].s as PierreWG, x: a.left - base.left, y: a.top - base.top, l: a.width, h: a.height, dx: b.left + b.width / 2 - (a.left + a.width / 2), dy: b.top + b.height * 0.27 - (a.top + a.height / 2) }];
      });
      setVols(v);
      setParties(new Set(t.pierres.map((p) => p.cle)));
      jouerEffet('diamants');
      await pause(950 + (v.length - 1) * 110);
      if (!vivant.current) return;
      setVols([]);
    }
    setNiveaux(t.jauges.pleins);
    jouerEffet('fc_ting');
    await pause(reduit ? 150 : 750);
  };

  /** Un wagon plein explose : il se vide. */
  const exploser = async (w: WagonWG) => {
    setExplose({ w, cle: cle.current++ });
    jouerEffet('bw_vapeur');
    await pause(reduit ? 100 : 700);
    jouerEffet('ev_fracas');
    jouerEffet('gd_eclat');
    await pause(reduit ? 0 : 80);
    setNiveaux((n) => {
      const x = [...(n ?? JAUGES_VIDES)] as JaugesWG;
      x[WAGONS_WG.indexOf(w)] = 0;
      return x;
    });
    await pause(reduit ? 150 : 1100);
    if (vivant.current) setExplose(null);
  };

  /** Les free games : 10 tours tout seuls, gains doublés. */
  const jouerGratuits = async (g: NonNullable<TourWG['gratuits']>, m: number, avant: number) => {
    setGagnantes(new Set());
    setGratuits({ tour: 0, total: 0 });
    setResultat({ gain: avant, texte: tr(`Free games : ${TOURS_GRATUITS_WG} tours, gains ×${MULTI_GRATUITS_WG}`, `Free games: ${TOURS_GRATUITS_WG} spins, wins ×${MULTI_GRATUITS_WG}`) });
    jouerEffet('casino_annonce');
    await annonceRouleaux({ texte: 'FREE GAMES', sous: tr(`${TOURS_GRATUITS_WG} tours · gains ×${MULTI_GRATUITS_WG}`, `${TOURS_GRATUITS_WG} spins · wins ×${MULTI_GRATUITS_WG}`), classe: 'rubis' }, 1700);
    let total = 0;
    for (const [i, f] of g.tours.entries()) {
      if (!vivant.current) return;
      setGratuits({ tour: i + 1, total });
      setGagnantes(new Set());
      jouerEffet('machine_levier');
      await tourner(f.grille, true);
      if (!vivant.current) return;
      if (f.gain > 0) {
        total += f.gain;
        setGagnantes(new Set(f.voies.flatMap((v) => v.cases)));
        setGratuits({ tour: i + 1, total });
        setResultat({ gain: avant + total, texte: tr(`Free games ${i + 1} / ${TOURS_GRATUITS_WG} : +${dollarsCourt(f.gain)} (×${MULTI_GRATUITS_WG})`, `Free games ${i + 1} / ${TOURS_GRATUITS_WG}: +${dollarsCourt(f.gain)} (×${MULTI_GRATUITS_WG})`) });
        jouerEffet(f.gain >= 5 * m ? 'bandit_gain' : 'machine_pieces');
        await pause(reduit ? 250 : turbo ? 650 : 1150);
      } else {
        setResultat({ gain: avant + total, texte: tr(`Free games ${i + 1} / ${TOURS_GRATUITS_WG}`, `Free games ${i + 1} / ${TOURS_GRATUITS_WG}`) });
        await pause(reduit ? 100 : turbo ? 180 : 380);
      }
    }
    if (!vivant.current) return;
    setGagnantes(new Set());
    setResultat({ gain: avant + g.gain, texte: tr(`Free games : +${dollarsCourt(g.gain)}`, `Free games: +${dollarsCourt(g.gain)}`) });
    jouerEffet('bandit_jackpot');
    await annonceRouleaux({ texte: dollarsCourt(g.gain), sous: tr('Gain des free games', 'Free games win'), classe: 'rubis gros' }, 2200);
    setGratuits(null);
  };

  /** Le choix des jackpots : le joueur ouvre les sacoches jusqu'à trouver 3 fois le même jackpot. */
  const jouerChoix = async (c: NonNullable<TourWG['choix']>, m: number, avant: number) => {
    tours.arreter();
    const sacoches: (SacocheChoix | null)[] = Array.from({ length: SACOCHES_CHOIX }, () => null);
    const trouves = { ...AUCUN_TROUVE };
    const ouvertes: number[] = [];
    setGagnantes(new Set());
    setResultat({ gain: avant, texte: tr('Ouvre les sacoches : 3 fois le même jackpot', 'Open the bags: 3 of the same jackpot') });
    jouerEffet('casino_annonce');
    await annonceRouleaux({ texte: 'JACKPOTS', sous: tr(`${SACOCHES_CHOIX} sacoches`, `${SACOCHES_CHOIX} mail bags`), classe: 'emeraude' }, 1500);
    setChoix({ sacoches: [...sacoches], ouvertes: [], trouves: { ...trouves }, gagne: null, attend: false });
    for (let n = 0; n < c.ouvertes; n++) {
      if (!vivant.current) return;
      setChoix((x) => x && { ...x, attend: true });
      const i = await attendreChoix();
      if (!vivant.current) return;
      const o = c.ordre[n];
      sacoches[i] = o;
      ouvertes.push(i);
      if (o !== 'vide') trouves[o]++;
      setChoix((x) => x && { ...x, sacoches: [...sacoches], ouvertes: [...ouvertes], trouves: { ...trouves }, attend: false });
      jouerEffet(o === 'vide' ? 'cf_perdu' : trouves[o] === 3 ? 'bw_jackpot' : trouves[o] === 2 ? 'bw_poincon' : 'gd_retourne');
      await pause(reduit ? 120 : 420);
    }
    if (!vivant.current) return;
    setChoix((x) => x && { ...x, gagne: c.jackpot });
    await pause(reduit ? 200 : 900);
    // Les sacoches qui restent se montrent.
    let k = c.ouvertes;
    sacoches.forEach((x, i) => {
      if (x === null) sacoches[i] = c.ordre[k++];
    });
    setChoix((x) => x && { ...x, sacoches: [...sacoches] });
    await pause(reduit ? 200 : 900);
    setResultat({ gain: avant + c.gain, texte: tr(`Jackpot ${NOMS_JACKPOTS[c.jackpot]} : +${dollarsCourt(c.gain)}`, `${NOMS_JACKPOTS[c.jackpot]} jackpot: +${dollarsCourt(c.gain)}`) });
    jouerEffet('bandit_jackpot');
    await annonceRouleaux({ texte: 'JACKPOT', sous: `+${dollarsCourt(Math.round(JACKPOTS_WG[c.jackpot] * m))}`, classe: 'jackpot', plaque: c.jackpot }, 2600);
    setChoix(null);
  };

  const lancer = async () => {
    if (occupe) return;
    if (mise > vue.solde) return setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough money for this bet.'));
    setOccupe(true);
    setErreur(null);
    setResultat(null);
    setGagnantes(new Set());
    setParties(new Set());
    jouerEffet('machine_levier');
    const r = (await appel('casino_wagon', { mise })) as { ok: boolean; erreur?: string; wagon?: TourWG & { mise: number }; casino?: VueCasino };
    if (!vivant.current) return;
    if (!r.ok || !r.wagon) {
      setOccupe(false);
      tours.arreter();
      if (r.casino) onVue(r.casino);
      return setErreur(r.erreur ?? tr('Pas de réponse de la machine : vérifie ta connexion et réessaie.', 'No answer from the machine: check your connection and try again.'));
    }
    const t = r.wagon;
    const m = t.mise;
    // Les wagons restent comme avant le tour jusqu'à ce que les pierres y arrivent.
    setNiveaux(t.jauges.avant);
    setMasque(t.gain);
    if (r.casino) onVue(r.casino);

    await tourner(t.grille);
    if (!vivant.current) return;

    // Les gains des voies.
    const gainVoies = t.voies.reduce((s, v) => s + v.gain, 0);
    if (gainVoies > 0) {
      setGagnantes(new Set(t.voies.flatMap((v) => v.cases)));
      const meilleure = [...t.voies].sort((a, b) => b.gain - a.gain)[0];
      setResultat({ gain: gainVoies, texte: t.voies.length > 1 ? tr(`${t.voies.length} symboles gagnants`, `${t.voies.length} winning symbols`) : tr(`${NOMS_SYMBOLES[meilleure.symbole][0]} sur ${meilleure.rouleaux} rouleaux · ${meilleure.voies} voie${meilleure.voies > 1 ? 's' : ''}`, `${NOMS_SYMBOLES[meilleure.symbole][1]} on ${meilleure.rouleaux} reels · ${meilleure.voies} way${meilleure.voies > 1 ? 's' : ''}`) });
      jouerEffet(gainVoies >= 5 * m ? 'bandit_gain' : 'machine_pieces');
      await pause(t.pierres.length ? 900 : 300);
    }
    // Les pierres remplissent leur wagon.
    if (t.pierres.length && vivant.current) {
      setGagnantes(new Set());
      await envoyerPierres(t);
    }
    // Les wagons pleins explosent, chacun lance son jeu : free games (rubis), bonus du Contrôleur (or), jackpots (émeraude).
    let cumul = gainVoies;
    for (const w of t.explosent) {
      if (!vivant.current) return;
      const surprise = t.surprises.includes(w);
      setResultat({ gain: cumul, texte: (surprise ? tr('Surprise ! ', 'Surprise! ') : '') + (w === 'rubis' ? tr('Le wagon rubis explose : free games !', 'The ruby wagon explodes: free games!') : w === 'or' ? tr('Le wagon d’or explose : le bonus du Contrôleur !', 'The gold wagon explodes: the Conductor’s bonus!') : tr('Le wagon émeraude explose : les jackpots !', 'The emerald wagon explodes: the jackpots!')) });
      await exploser(w);
      if (!vivant.current) return;
      if (w === 'rubis' && t.gratuits) {
        await jouerGratuits(t.gratuits, m, cumul);
        cumul += t.gratuits.gain;
      } else if (w === 'or' && t.bonus) {
        // L'entrée : le phare au fond du tunnel, la locomotive fonce sur le joueur, la vapeur, l'éclair ; puis la
        // grille du bonus apparaît dessous pendant que l'entrée s'efface.
        if (!reduit) {
          setEntreeFin(false);
          setEntree(cle.current++);
          jouerEffet('ex_tunnel');
          const sons = [window.setTimeout(() => jouerEffet('bw_sifflet'), 500), window.setTimeout(() => jouerEffet('ev_fracas'), 2500)];
          await attendreEntree(3300);
          sons.forEach((x) => window.clearTimeout(x));
          if (vivant.current) {
            setEntreeFin(true);
            window.setTimeout(() => vivant.current && setEntree(null), 900);
          }
        }
        if (!vivant.current) return;
        setGagnantes(new Set());
        await jouerBonus(t.bonus, m);
        setEntree(null);
        if (!vivant.current) return;
        setBonus(null);
        cumul += t.gainBonus;
        setResultat({ gain: cumul, texte: tr(`Bonus du Contrôleur : +${dollarsCourt(t.gainBonus)}`, `Conductor’s bonus: +${dollarsCourt(t.gainBonus)}`) });
        await pause(reduit ? 100 : 500);
      } else if (w === 'emeraude' && t.choix) {
        await jouerChoix(t.choix, m, cumul);
        cumul += t.choix.gain;
      }
    }
    if (!vivant.current) return;
    setNiveaux(null);
    setMasque(0);
    if (t.gain > 0) setResultat((x) => ({ gain: t.gain, texte: x?.texte ?? '' }));
    await feter(t.gain);
    if (!vivant.current) return;
    delaiAuto.current = turbo ? (t.gain > 0 ? 450 : 120) : t.gain > 0 ? 900 : 350;
    setOccupe(false);
  };

  const tours = useToursAuto({ pret: !occupe, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: false, fermerFete: fermerAnnonceGain });
  // Espace ou Entrée lance le tour du bonus qui attend (ordinateur).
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

  /** Les jackpots : une plaque par jackpot. */
  const jackpots = (
    <div className="wg-jackpots" aria-label={tr('Les jackpots', 'The jackpots')}>
      {ORDRE_JACKPOTS_WG.map((j) => (
        <span key={j} className={`wg-jackpot ${j} ${choix?.gagne === j ? 'gagne' : choix?.gagne ? 'eteint' : ''}`}>
          <img src={`/cartes/wg-jp-${j}.webp`} alt={NOMS_JACKPOTS[j]} draggable={false} />
          <b>
            {choix && (
              <span className="wg-pips" aria-label={`${choix.trouves[j]} / 3`}>
                {[0, 1, 2].map((n) => (
                  <i key={n} className={choix.trouves[j] > n ? 'plein' : ''} />
                ))}
              </span>
            )}
            {court(JACKPOTS_WG[j] * mise)}
          </b>
        </span>
      ))}
    </div>
  );

  /** Les trois wagons au-dessus des rouleaux : leur chargement monte avec les pierres ; plein, le wagon explose. */
  const jauges = niveaux ?? vue.contrats?.wagonsWG?.[String(mise)] ?? JAUGES_VIDES;
  const wagons = (
    <div className="wg-wagons">
      {WAGONS_WG.map((w, i) => {
        const niv = jauges[i];
        const ex = explose?.w === w ? explose : null;
        // Le fond se remplit d'abord (jusqu'à 30 %), puis le grand tas monte au-dessus du bord.
        const p1 = Math.min(1, niv / 0.3);
        const p2 = Math.max(0, Math.min(1, (niv - 0.3) / 0.7));
        return (
          <div key={w} className={`wg-wagon ${w} ${ex ? 'explose' : niv >= 0.75 ? 'presque' : ''} ${niv >= 1 ? 'plein' : ''}`} style={{ '--p1': p1.toFixed(3), '--p2': p2.toFixed(3) } as CSSProperties} aria-label={tr(`${NOMS_WAGONS[w][0]} (${JEUX_WAGONS[w][0]}) : rempli à ${Math.round(niv * 100)} %`, `${NOMS_WAGONS[w][1]} (${JEUX_WAGONS[w][1]}): ${Math.round(niv * 100)}% full`)}>
            <div className="wg-wagon-img">
              <img src={IMG('wagonVide')} alt="" draggable={false} />
              <span className="wg-wagon-fond">
                <img className="wg-wagon-bas" src={COUCHE(w, 'bas')} alt="" draggable={false} />
              </span>
              <span className="wg-wagon-dessus">
                <img className="wg-wagon-tas" src={COUCHE(w, 'tas')} alt="" draggable={false} />
              </span>
              <img className="wg-wagon-deborde" src={COUCHE(w, 'deborde')} alt="" draggable={false} />
            </div>
            {ex && (
              <span key={ex.cle} className="wg-eclat" aria-hidden="true">
                {/* Le cœur de l'explosion, l'onde, l'éclat (deux fois, l'un retourné) et les pierres projetées. */}
                <s />
                <b />
                <img src={`/cartes/wg-eclat-${w}.webp`} alt="" draggable={false} />
                <img src={`/cartes/wg-eclat-${w}.webp`} alt="" draggable={false} />
                {Array.from({ length: 16 }, (_, n) => {
                  const a = (n / 16) * Math.PI * 2 + (n % 2) * 0.25;
                  const v = 0.75 + ((n * 37) % 10) / 18;
                  return <i key={n} style={{ '--gx': (Math.cos(a) * v).toFixed(2), '--gy': (Math.sin(a) * v * 0.75 - 0.3).toFixed(2), '--r': `${(n * 47) % 360}deg`, '--t': `${(n % 4) * 40}ms`, '--pierre': `url(${IMG(PIERRE_DU_WAGON[w])})` } as CSSProperties} />;
                })}
              </span>
            )}
            <img className="wg-plaque" src={IMG(PLAQUE_DU_WAGON[w])} alt={tr(...JEUX_WAGONS[w])} draggable={false} />
          </div>
        );
      })}
    </div>
  );

  /** Le choix des jackpots, sur les rouleaux : 12 sacoches. */
  const sacoches = choix && (
    <div className={`wg-choix ${choix.attend ? 'attend' : ''} ${choix.gagne ? 'fini' : ''}`} role="group" aria-label={tr('Les sacoches', 'The mail bags')}>
      {choix.sacoches.map((o, i) => {
        const ouverte = o !== null;
        const reste = ouverte && !choix.ouvertes.includes(i);
        return (
          <button
            key={i}
            type="button"
            style={{ '--i': i } as CSSProperties}
            className={`wg-sac ${ouverte ? `ouverte ${o}` : ''} ${reste ? 'reste' : ''} ${o !== null && o !== 'vide' && choix.gagne === o && !reste ? 'gagne' : ''}`}
            disabled={ouverte || !choix.attend}
            onClick={() => reveilChoix.current?.(i)}
            aria-label={ouverte ? (o === 'vide' ? tr('Vide', 'Empty') : NOMS_JACKPOTS[o]) : tr(`Sacoche ${i + 1}`, `Bag ${i + 1}`)}
          >
            {!ouverte ? <img src={IMG('sacoche')} alt="" draggable={false} /> : o === 'vide' ? <span className="wg-sac-vide">{tr('Vide', 'Empty')}</span> : <img src={`/cartes/wg-jp-${o}.webp`} alt="" draggable={false} />}
          </button>
        );
      })}
    </div>
  );

  const machine = (
    <div className="wg-machine">
      {grandEcran && (
        <>
          <img className="wg-logo-machine" src={IMG('logo')} alt="The Conductor’s Gold" draggable={false} />
          <div className="wg-ctl-place" aria-hidden="true">
            <img className={`wg-ctl-debout ${explose ? 'presente' : ''}`} src={IMG('ctlDebout')} alt="" draggable={false} />
          </div>
        </>
      )}
      {wagons}
      <div className={`wg-cadre ${gratuits ? 'gratuits' : ''}`}>
        {gratuits && (
          <div className="wg-fg" aria-live="polite">
            <b>FREE GAMES</b>
            <span>
              {gratuits.tour} / {TOURS_GRATUITS_WG}
            </span>
            <small>×{MULTI_GRATUITS_WG}</small>
          </div>
        )}
        <div className="wg-fenetre">
          {grille.map((colonne, k) => {
            const bande = defile?.bandes[k];
            const n = bande?.length ?? RANGEES_WG;
            const arrete = !defile || k < arretes;
            return (
              <div key={k} className="wg-rouleau">
                <div className={`wg-bande fixe ${arrete ? '' : 'cachee'}`}>
                  {colonne.map((c, l) => {
                    const cleCase = `${k}-${l}`;
                    const classes = defile ? '' : `${gagnantes.size ? (gagnantes.has(cleCase) ? 'gagne' : 'eteinte') : ''} ${parties.has(cleCase) ? 'partie' : ''}`;
                    return <Case key={l} c={c} mise={mise} className={classes} cle={cleCase} />;
                  })}
                </div>
                {bande && !arrete && (
                  <div key={defile.cle} className="wg-bande tourne" style={{ '--n': n, transitionDuration: `${defile.durees[k]}ms`, transform: roule ? `translateY(${(-(n - RANGEES_WG) / n) * 100}%)` : 'none' } as CSSProperties}>
                    {bande.map((c, l) => (
                      <Case key={l} c={c} mise={mise} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {sacoches}
        </div>
        {flash && (
          <div key={flash.cle} className={`wg-annonce ${flash.classe}`} aria-live="assertive">
            <span>{flash.texte}</span>
            {flash.plaque && <img src={`/cartes/wg-jp-${flash.plaque}.webp`} alt={NOMS_JACKPOTS[flash.plaque]} draggable={false} />}
            {flash.sous && <small>{flash.sous}</small>}
          </div>
        )}
      </div>
      {jackpots}
    </div>
  );

  /** L'échelle des billets : un ticket par palier (3 billets chacun), du 3 × 3 au 5 × 5. */
  const echelle = bonus && (
    <div className="wg-echelle" aria-label={tr(`${bonus.billets} billets d’or`, `${bonus.billets} golden tickets`)}>
      {[...TAILLES_WG.slice(1)].reverse().map((t) => {
        const palier = t - TAILLES_WG[0];
        const atteint = bonus.taille >= t;
        return (
          <div key={t} className={`wg-palier ${atteint ? 'atteint' : ''} ${bonus.taille + 1 === t ? 'prochain' : ''}`}>
            <b>
              {t}×{t}
            </b>
            <small>+{TOURS_PALIER_WG[palier - 1]}</small>
            <span>
              {Array.from({ length: BILLETS_PAR_PALIER }, (_, n) => (
                <i key={n} className={bonus.billets >= (palier - 1) * BILLETS_PAR_PALIER + n + 1 ? 'plein' : ''}>
                  <img src={IMG('billet')} alt="" draggable={false} />
                </i>
              ))}
            </span>
          </div>
        );
      })}
      <div className="wg-palier depart atteint">
        <b>2×2</b>
      </div>
    </div>
  );

  const grilleBonus = bonus && (
    <div className="wg-bonus">
      <div className="wg-bonus-haut">
        <div className="wg-compteur">
          <img src={IMG('casquette')} alt="" draggable={false} />
          <span>
            <small>{tr('Tours', 'Spins')}</small>
            <b key={bonus.plusTour} className={bonus.plusTour ? 'plus' : ''}>
              {bonus.tour} / {bonus.tours}
            </b>
          </span>
        </div>
        <div className="wg-cumul">
          <img src={IMG('iconeGain')} alt="" draggable={false} />
          <span>
            <small>{tr('Gain du bonus', 'Bonus win')}</small>
            <b>{dollarsCourt(Math.round(bonus.cumul * mise))}</b>
          </span>
        </div>
      </div>
      <div className="wg-bonus-corps">
        <div className={`wg-cadre-bonus ${attenteTour ? 'attend' : ''}`} onClick={attenteTour ? tournerBonus : undefined}>
          <div className={`wg-grille-bonus ${bonus.roule ? 'roule' : ''}`}>
            {Array.from({ length: COTE_BONUS_WG * COTE_BONUS_WG }, (_, n) => {
              const c = n % COTE_BONUS_WG;
              const r = Math.floor(n / COTE_BONUS_WG);
              const k = `${c}-${r}`;
              const o = bonus.cases[k];
              const part = bonus.partent[k];
              // Ce qu'il encaisse vole jusqu'à lui (au milieu de son cadre) et quitte la grille.
              const style = { '--c': c, '--r': r, '--vx': bonus.ctl.c + bonus.ctl.t / 2 - 0.5 - c, '--vy': bonus.ctl.r + bonus.ctl.t / 2 - 0.5 - r } as CSSProperties;
              return (
                <div key={k} className={`wg-cellule ${bonus.encaisse.includes(k) ? 'encaisse' : ''}`} style={style}>
                  {o && <Objet o={o} mise={mise} className={`${bonus.nouvelles.has(k) ? 'nouvelle' : ''} ${part === 'billet' ? 'monte' : part === 'tour' ? 'compte' : ''}`} />}
                </div>
              );
            })}
            <div className={`wg-controleur t${bonus.ctl.t} ${bonus.marche ? 'marche' : ''}`} style={{ '--c': bonus.ctl.c, '--r': bonus.ctl.r, '--t': bonus.ctl.t } as CSSProperties}>
              <img src={IMG(bonus.tetes === 'attrape' ? 'ctlAttrape' : bonus.tetes === 'sifflet' ? 'ctlSifflet' : 'ctlFier')} alt={tr('Le Contrôleur', 'The Conductor')} draggable={false} />
              {bonus.gainTour && (
                <b key={bonus.gainTour.cle} className="wg-gain-tour">
                  +{dollarsCourt(Math.round(bonus.gainTour.valeur * mise))}
                </b>
              )}
            </div>
          </div>
          {bonus.annonce && (
            <div key={bonus.annonce.cle} className={`wg-annonce ${bonus.annonce.classe ?? ''}`} aria-live="assertive">
              <span>{bonus.annonce.texte}</span>
              {bonus.annonce.plaque && <img src={`/cartes/wg-jp-${bonus.annonce.plaque}.webp`} alt={NOMS_JACKPOTS[bonus.annonce.plaque]} draggable={false} />}
              {bonus.annonce.sous && <small>{bonus.annonce.sous}</small>}
            </div>
          )}
          {bonus.fin !== null && (
            <div className="wg-fin" aria-live="assertive">
              <img src={IMG('ctlSifflet')} alt="" draggable={false} />
              <small>{tr('Le Contrôleur encaisse', 'The Conductor cashes in')}</small>
              <GainDefilant gain={Math.round(bonus.fin * mise)} duree={2200} />
            </div>
          )}
        </div>
        {echelle}
      </div>
    </div>
  );

  return (
    <div className={`cas-ecran wg-ecran ${enBonus ? 'en-bonus' : ''} ${grandEcran ? 'grand' : ''} ${explose ? 'secoue' : ''}`} style={DECORS}>
      {explose && <div key={explose.cle} className={`wg-flash-ecran ${explose.w}`} aria-hidden="true" />}
      <SoldeJeu solde={solde} />
      <div className="wg-decor" aria-hidden="true" />
      <img className="wg-logo" src={IMG('logo')} alt="The Conductor’s Gold" draggable={false} />
      <section className="wg-scene" ref={scene}>
        {enBonus ? grilleBonus : machine}
        {vols.length > 0 && (
          <div className="wg-vols" aria-hidden="true">
            {vols.map((v, n) => (
              <img key={v.cle} className="wg-vol" src={IMG(v.pierre)} alt="" draggable={false} style={{ left: v.x, top: v.y, width: v.l, height: v.h, '--dx': `${Math.round(v.dx)}px`, '--dy': `${Math.round(v.dy)}px`, animationDelay: `${n * 110}ms` } as CSSProperties} />
            ))}
          </div>
        )}
      </section>

      {!enBonus && (
        <>
          <div className={`wg-resultat ${!resultat?.texte && !occupe ? 'repos' : ''}`} aria-live="polite">
            {resultat?.texte ? (
              <span>{resultat.texte}</span>
            ) : occupe ? (
              <span>{tours.auto.actif ? tr('Tours automatiques…', 'Auto spins…') : tr('Les rouleaux tournent…', 'Reels spinning…')}</span>
            ) : (
              <span>{tr('243 voies · remplis les wagons', '243 ways · fill the wagons')}</span>
            )}
          </div>
          <BarreMachine
            mise={mise}
            mises={misesDuJoueur(MISES_WG)}
            verrouillees={misesVerrouillees(MISES_WG)}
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
      {enBonus && bonus && bonus.fin === null && (
        <div className="cf-relancer wg-relancer">
          <button type="button" className={`cf-relancer-bouton ${attenteTour ? 'pret' : ''}`} disabled={!attenteTour} onClick={tournerBonus}>
            <b>{tr('Tourner', 'Spin')}</b>
            <small>{tr(`Tour ${Math.min(bonus.tour + 1, bonus.tours)} / ${bonus.tours}`, `Spin ${Math.min(bonus.tour + 1, bonus.tours)} / ${bonus.tours}`)}</small>
          </button>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      {entree !== null && (
        <div key={entree} className={`wg-entree ${entreeFin ? 'fin' : ''}`} onClick={() => reveilEntree.current?.()} role="status" aria-label={tr('Bonus du Contrôleur', 'Conductor’s Bonus')}>
          {/* Le tunnel (paysage ou portrait), et dedans, au point de fuite : le phare, puis la locomotive qui fonce. */}
          <div className="wg-tunnel">
            <img className="wg-tunnel-fond p" src={IMG('tunnelP')} alt="" draggable={false} />
            <img className="wg-tunnel-fond v" src={IMG('tunnelV')} alt="" draggable={false} />
            <img className="wg-tunnel-phare" src={IMG('phare')} alt="" draggable={false} />
            <img className="wg-tunnel-loco" src={IMG('loco')} alt="" draggable={false} />
          </div>
          <img className="wg-tunnel-etincelles g" src={IMG('etincelles')} alt="" draggable={false} />
          <img className="wg-tunnel-etincelles d" src={IMG('etincelles')} alt="" draggable={false} />
          <img className="wg-tunnel-vapeur a" src={IMG('vapeur')} alt="" draggable={false} />
          <img className="wg-tunnel-vapeur b" src={IMG('vapeur')} alt="" draggable={false} />
          <img className="wg-tunnel-vapeur c" src={IMG('vapeur')} alt="" draggable={false} />
          <div className="wg-entree-bandeau">
            <small>{tr('Le wagon d’or', 'The gold wagon')}</small>
            <b>{tr('Bonus du Contrôleur', 'Conductor’s Bonus')}</b>
          </div>
          <i className="wg-tunnel-flash" />
        </div>
      )}

      {table && (
        <div className="voile" onClick={() => setTable(false)}>
          <div className="fenetre wg-table" onClick={(e) => e.stopPropagation()}>
            <h2>{tr('Table des gains', 'Pay table')}</h2>
            <p>{tr(`243 voies : 3, 4 ou 5 rouleaux qui se suivent depuis la gauche, à ta mise de ${dollarsCourt(mise)} (par voie) :`, `243 ways: 3, 4 or 5 adjacent reels from the left, at your ${dollarsCourt(mise)} bet (per way):`)}</p>
            <ul>
              {(Object.keys(GAINS_WG) as PayantWG[]).map((s) => (
                <li key={s}>
                  <img src={IMG(s)} alt={tr(...NOMS_SYMBOLES[s])} />
                  {GAINS_WG[s].map((g, k) => (
                    <span key={k}>
                      <small>{k + 3}×</small> {dollarsCourt(Math.round(g * mise))}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p>
              <img className="wg-mini" src={IMG('joker')} alt="" /> {tr('Le joker (rouleaux 2 à 4) remplace tous les symboles, sauf la pièce.', 'The wild (reels 2 to 4) replaces every symbol except coins.')}
            </p>
            <p>
              <img className="wg-mini" src={IMG('rubis')} alt="" /> <img className="wg-mini" src={IMG('pepite')} alt="" /> <img className="wg-mini" src={IMG('emeraude')} alt="" />{' '}
              {tr(
                `Les rubis, les pépites d’or et les émeraudes remplissent leur wagon, d’un tour à l’autre (chaque mise a ses wagons). Plein, le wagon explose (et il peut aussi exploser plus tôt, par surprise : plus il est rempli, plus c’est probable) : le wagon rubis donne ${TOURS_GRATUITS_WG} free games aux gains ×${MULTI_GRATUITS_WG} (avec bien plus de jokers et de grands symboles), le wagon d’or le bonus du Contrôleur, le wagon émeraude le choix des jackpots.`,
                `Rubies, gold nuggets and emeralds fill their wagon, spin after spin (each bet has its own wagons). When full, the wagon explodes (it can also explode earlier, by surprise: the fuller, the likelier): the ruby wagon gives ${TOURS_GRATUITS_WG} free games with wins ×${MULTI_GRATUITS_WG} (with many more wilds and high symbols), the gold wagon the Conductor’s bonus, the emerald wagon the jackpot pick.`,
              )}
            </p>
            <p>
              <img className="wg-mini" src={IMG('piece')} alt="" /> {tr('Les pièces portent une valeur : elles partent avec toi dans le bonus du Contrôleur.', 'Coins carry a value: they come with you into the Conductor’s bonus.')}
            </p>
            <p>
              <img className="wg-mini" src={IMG('sacoche')} alt="" /> {tr(`Le choix des jackpots : ${SACOCHES_CHOIX} sacoches. Ouvre-les une à une : le premier jackpot trouvé 3 fois est gagné.`, `The jackpot pick: ${SACOCHES_CHOIX} mail bags. Open them one by one: the first jackpot found 3 times is yours.`)}
            </p>
            <p>
              {tr(
                `Le bonus du Contrôleur : une grille 5 × 5 et ${TOURS_BONUS_WG} tours. Les pièces restent à leur place jusqu’à ce qu’il les encaisse. À chaque tour, le Contrôleur ne bouge que pour aller chercher les billets d’or et les +1 SPIN tombés : il marche case par case, le plus proche d’abord, et encaisse à chaque arrêt tout ce qui est dans son cadre (pièces et sacoches quittent la grille). Sans rien à ramasser, il reste où il est et encaisse ce qui tombe dans son cadre. Les sacoches donnent leur jackpot, chaque +1 SPIN un tour de plus. Tous les 3 billets d’or, il grandit : 3 × 3 (+3 tours), 4 × 4 (+2), 5 × 5 (+1, il couvre tout).`,
                `The Conductor’s bonus: a 5 × 5 grid and ${TOURS_BONUS_WG} spins. Coins stay where they land until he cashes them. Each spin, the Conductor only moves to fetch the golden tickets and +1 SPIN tokens that landed: he walks square by square, nearest first, and at each stop cashes everything in his frame (coins and mail bags leave the grid). With nothing to fetch, he stays put and cashes what lands in his frame. Mail bags award their jackpot, each +1 SPIN one more spin. Every 3 golden tickets he grows: 3 × 3 (+3 spins), 4 × 4 (+2), 5 × 5 (+1, he covers everything).`,
              )}
            </p>
            <p>{tr(`Jackpots : MINI ×${JACKPOTS_WG.mini}, MINOR ×${JACKPOTS_WG.minor}, MAJOR ×${JACKPOTS_WG.major}, GRAND ×${JACKPOTS_WG.grand} la mise.`, `Jackpots: MINI ×${JACKPOTS_WG.mini}, MINOR ×${JACKPOTS_WG.minor}, MAJOR ×${JACKPOTS_WG.major}, GRAND ×${JACKPOTS_WG.grand} the bet.`)}</p>
            <p className="discret">{tr('Retour moyen d’environ 96 %. Argent fictif, sans valeur réelle.', 'Average return about 96%. Play money, no real value.')}</p>
            <button type="button" className="principal" onClick={() => setTable(false)}>
              {tr('Fermer', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
