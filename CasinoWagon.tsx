/**
 * The Conductor's Gold (shared/wagon.ts) : la machine du Contrôleur, dans la gare du Baron Express. Le serveur tire tout
 * le tour, bonus compris ; ici on le rejoue : les rouleaux, les trois wagons qui ramassent les pièces, et le bonus du
 * Contrôleur, tour par tour (au doigt du joueur) : les pièces qui restent, le Contrôleur qui se pose et encaisse, les
 * billets d'or qui montent dans l'échelle et le font grandir, jusqu'au 5 × 5 où tout paie.
 */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import {
  BILLETS_PAR_PALIER,
  COTE_BONUS_WG,
  GAINS_WG,
  JACKPOTS_WG,
  MISES_WG,
  ORDRE_JACKPOTS_WG,
  RANGEES_WG,
  ROULEAUX_WG,
  TAILLES_WG,
  TOURS_BONUS_WG,
  TOURS_PALIER_WG,
  type BonusWG,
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
import { dollarsCourt, GainDefilant, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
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
  wagonRubis: 'wg-wagon-rubis',
  wagonOr: 'wg-wagon-or',
  wagonEmeraude: 'wg-wagon-emeraude',
  piece: 'wg-piece',
  sacoche: 'wg-sacoche',
  billet: 'wg-billet',
  joker: 'wg-joker',
  ctlFier: 'wg-ctl-fier',
  ctlAttrape: 'wg-ctl-attrape',
  ctlSifflet: 'wg-ctl-sifflet',
  entree: 'wg-entree',
  ctlDebout: 'wg-ctl-debout',
  casquette: 'wg-casquette',
  lanterne: 'wg-lanterne',
  montre: 'wg-montre',
  valise: 'wg-valise',
  a: 'wg-a',
  k: 'wg-k',
  q: 'wg-q',
  j: 'wg-j',
};
const IMG = (n: keyof typeof IMAGES_WG | string) => `/cartes/${(IMAGES_WG as Record<string, string>)[n] ?? n}.webp`;
/** Les images à charger avant le jeu (liste de ressourcesJeux.ts). */
export const IMAGES_WG_NOMS = [...new Set(Object.values(IMAGES_WG)), 'wg-jp-mini', 'wg-jp-minor', 'wg-jp-major', 'wg-jp-grand'];

/** Les décors et les cadres, passés au CSS. */
const DECORS = {
  '--wg-fond': `url(${IMG('fond')})`,
  '--wg-fond-p': `url(${IMG('fondPortrait')})`,
  '--wg-fond-b': `url(${IMG('fondBonus')})`,
  '--wg-fond-bp': `url(${IMG('fondBonusPortrait')})`,
  '--wg-cadre': `url(${IMG('cadre')})`,
  '--wg-cadre-b': `url(${IMG('cadreBonus')})`,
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
const IMAGE_WAGON: Record<WagonWG, keyof typeof IMAGES_WG> = { rubis: 'wagonRubis', or: 'wagonOr', emeraude: 'wagonEmeraude' };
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
function caseAuHasard(r: number): CaseWG {
  const s = SYMBOLES_AU_HASARD[Math.floor(Math.random() * SYMBOLES_AU_HASARD.length)];
  if (s === 'piece') return { s, valeur: [0.5, 1, 2][Math.floor(Math.random() * 3)] };
  if (r >= 1 && r <= 3 && Math.random() < 0.05) return { s: 'joker' };
  return { s };
}
const grilleDepart = (): GrilleWG =>
  Array.from({ length: ROULEAUX_WG }, (_, r) => Array.from({ length: RANGEES_WG }, (_, l) => ({ s: (['casquette', 'a', 'lanterne', 'k', 'montre', 'q', 'valise', 'j'] as SymboleWG[])[(r * 2 + l * 3) % 8] })));

function Case({ c, mise, className = '', style }: { c: CaseWG; mise: number; className?: string; style?: CSSProperties }) {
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

function Objet({ o, mise, className = '', style }: { o: ObjetWG | { type: 'billet' }; mise: number; className?: string; style?: CSSProperties }) {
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
 * - les trois wagons (235 de large, tous les 265), centrés 78 à droite du milieu du cadre, en haut à 10 ; leur rail et
 *   leurs étiquettes à 156 ;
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
  const logoX = Math.max(8 / s, cL - 200);
  const logoW = 323;
  const xw = Math.max(cL + cw / 2 + 78, logoX + logoW + 382 + 10);
  // Le Contrôleur : 610 de haut, le bas juste sous le haut du marbre (il descend quand le cadre s'agrandit).
  const ctH = 610;
  const jy = 160 + 0.087 * ch;
  const jh = 0.845 * ch;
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
    '--wa-x': X(xw - 397.5),
    '--wa-y': Y(10),
    '--wa-w': L(795),
    '--wa-h': L(175),
    '--wa-p': L(265),
    '--wa-i': L(235),
    '--wa-t': L(20),
    '--jp-x': X(cL + cw + 21),
    '--jp-y': Y(jy),
    '--jp-w': L(jw),
    '--jp-h': L(jh),
    '--jp-i': L(Math.min(jw * 0.88, (jh / 4) * 2.55)),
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
      // rouleaux, le cadre fait 7,04 cases de large (ses proportions) ; au bonus, 1,12 u.
      const u = enBonus ? (grand ? Math.min(W / 8.8, H / 8.05) : Math.min(W / 6.95, H / 9)) : Math.min(W / 7.2, H / 6.45);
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
interface VueBonus {
  cases: Record<string, ObjetWG>;
  /** Ce qui vient de tomber (les billets s'envolent vers l'échelle). */
  nouvelles: Record<string, ObjetWG | { type: 'billet' }>;
  ctl: { c: number; r: number; t: number; cle: number } | null;
  encaisse: string[];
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
    if (MISES_WG.includes(m)) return m;
    const ok = MISES_WG.filter((x) => x <= Math.max(MISES_WG[0], vue.solde / 50));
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
  /** Le wagon qui s'ouvre : il s'allume, les pièces y volent (rubis, émeraude) ou il lance le bonus (or). */
  const [wagon, setWagon] = useState<{ type: WagonWG; multi: number; etape: 'allume' | 'multi' | 'vole'; cle: number } | null>(null);
  const [bonus, setBonus] = useState<VueBonus | null>(null);
  const [entree, setEntree] = useState<number | null>(null);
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
   * Les tours du bonus, au doigt du joueur : chacun attend qu'il touche TOURNER (ou la grille, ou Espace). AUTO enchaîne
   * la suite ; pendant les tours automatiques du jeu, le bonus s'enchaîne seul.
   */
  const [attenteTour, setAttenteTour] = useState(false);
  const [autoBonus, setAutoBonus] = useState(false);
  const autoBonusRef = useRef(false);
  const autoTours = useRef(false);
  const reveilTour = useRef<(() => void) | null>(null);
  const attendreTour = () =>
    autoBonusRef.current || autoTours.current || !vivant.current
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
  const basculerAutoBonus = () => {
    const v = !(autoBonusRef.current || autoTours.current);
    autoBonusRef.current = v;
    setAutoBonus(v);
    if (v) reveilTour.current?.();
  };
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

  /** Le bonus du Contrôleur, tour par tour. */
  const jouerBonus = async (b: BonusWG, m: number) => {
    const rythme = turbo ? 0.7 : 1;
    const p = (ms: number) => pause(reduit ? Math.min(ms, 250) : Math.round(ms * rythme));
    setBonus({ cases: { ...b.depart }, nouvelles: {}, ctl: null, encaisse: [], billets: 0, taille: TAILLES_WG[0], tour: 0, tours: TOURS_BONUS_WG, cumul: 0, gainTour: null, annonce: { texte: tr('Bonus du Contrôleur', 'Conductor’s Bonus'), sous: tr(`${TOURS_BONUS_WG} tours · il encaisse les pièces sous lui`, `${TOURS_BONUS_WG} spins · he cashes the coins beneath him`), cle: cle.current++ }, roule: false, tetes: 'fier', fin: null });
    jouerEffet('bw_sifflet');
    await p(2200);
    majBonus(() => ({ annonce: null }));
    for (const [i, e] of b.etapes.entries()) {
      if (!vivant.current) return;
      await attendreTour();
      if (!vivant.current) return;
      // La grille tourne : le Contrôleur se retire, ce qui tombe arrive.
      majBonus(() => ({ roule: true, ctl: null, encaisse: [], gainTour: null, tour: i + 1, annonce: null }));
      jouerEffet('ex_tchou');
      await p(650);
      const nouvelles = Object.fromEntries(e.nouvelles.map((n) => [n.cle, n.objet]));
      majBonus((x) => ({ roule: false, nouvelles, cases: { ...x.cases, ...Object.fromEntries(e.nouvelles.filter((n) => n.objet.type !== 'billet').map((n) => [n.cle, n.objet as ObjetWG])) } }));
      if (e.nouvelles.some((n) => n.objet.type !== 'billet')) jouerEffet('jeton');
      await p(e.nouvelles.length ? 750 : 250);
      // Les billets montent dans l'échelle.
      if (e.nouvelles.some((n) => n.objet.type === 'billet')) {
        jouerEffet('bw_poincon');
        majBonus(() => ({ billets: e.billets }));
        await p(700);
      }
      // À 5 × 5, il couvre toute la grille : tout paie.
      if (e.taille === COTE_BONUS_WG) {
        majBonus(() => ({ annonce: { texte: tr('Tout paie !', 'All pay!'), cle: cle.current++, classe: 'or' } }));
        jouerEffet('casino_annonce');
        await p(1200);
        majBonus(() => ({ annonce: null }));
      }
      // Le Contrôleur se pose et encaisse ce qui est sous lui.
      majBonus(() => ({ nouvelles: {}, ctl: { c: e.colonne, r: e.rangee, t: e.taille, cle: cle.current++ }, tetes: e.encaisse.cles.length ? 'attrape' : 'fier' }));
      jouerEffet('bw_sifflet', { volume: 0.6 });
      await p(650);
      const valeur = e.encaisse.pieces + e.encaisse.jackpots.reduce((s, j) => s + JACKPOTS_WG[j], 0);
      if (e.encaisse.cles.length) {
        majBonus(() => ({ encaisse: e.encaisse.cles, cumul: e.cumul, gainTour: { valeur, cle: cle.current++ } }));
        jouerEffet(valeur >= 10 ? 'bandit_gain' : 'cf_encaisse');
        await p(900);
        for (const j of e.encaisse.jackpots) {
          majBonus(() => ({ annonce: { texte: 'JACKPOT', sous: `+${dollarsCourt(Math.round(JACKPOTS_WG[j] * m))}`, cle: cle.current++, classe: 'jackpot', plaque: j } }));
          jouerEffet('bw_jackpot');
          await p(1800);
        }
        // Les sacoches encaissées partent.
        if (e.encaisse.jackpots.length)
          majBonus((x) => ({ annonce: null, cases: Object.fromEntries(Object.entries(x.cases).filter(([k, o]) => !(o.type === 'sacoche' && e.encaisse.cles.includes(k)))) }));
      } else await p(500);
      // Il grandit : plus grand, et des tours en plus.
      if (e.tailleApres > e.taille) {
        const gagnes = e.tours - (i === 0 ? TOURS_BONUS_WG : b.etapes[i - 1].tours);
        majBonus(() => ({ taille: e.tailleApres, tours: e.tours, tetes: 'sifflet', annonce: { texte: tr(`Le Contrôleur grandit : ${e.tailleApres} × ${e.tailleApres}`, `The Conductor grows: ${e.tailleApres} × ${e.tailleApres}`), sous: tr(`+${gagnes} tour${gagnes > 1 ? 's' : ''}`, `+${gagnes} spin${gagnes > 1 ? 's' : ''}`), cle: cle.current++, classe: 'grandit' } }));
        jouerEffet('bw_jackpot');
        await p(1900);
        majBonus(() => ({ annonce: null }));
      }
      await p(350);
    }
    if (!vivant.current) return;
    // La fin : le Contrôleur encaisse le total.
    majBonus(() => ({ ctl: null, encaisse: [], fin: b.total, tetes: 'sifflet' }));
    jouerEffet('bandit_jackpot');
    await p(3200);
  };

  const lancer = async () => {
    if (occupe) return;
    if (mise > vue.solde) return setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough money for this bet.'));
    setOccupe(true);
    setErreur(null);
    setResultat(null);
    setGagnantes(new Set());
    setWagon(null);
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
    setMasque(t.gain);
    if (r.casino) onVue(r.casino);

    // Les rouleaux : chacun s'arrête un peu après le précédent.
    if (!reduit) {
      const durees: number[] = [];
      let fin = turbo ? 380 : 820;
      for (let k = 0; k < ROULEAUX_WG; k++) {
        if (k) fin += turbo ? 100 : 230;
        durees.push(fin);
      }
      const bandes = t.grille.map((finale, k) => {
        const n = Math.min(36, Math.round(durees[k] / 60));
        return [...grille[k], ...Array.from({ length: n }, () => caseAuHasard(k)), ...finale];
      });
      setDefile({ bandes, durees, cle: cle.current++ });
      setGrille(t.grille);
      setArretes(0);
      setRoule(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setRoule(true)));
      durees.forEach((d, k) =>
        window.setTimeout(() => {
          if (!vivant.current) return;
          setArretes(k + 1);
          jouerEffet(t.grille[k].some((c) => c.s === 'piece') ? 'jeton' : 'machine_arret');
        }, d),
      );
      await pause(durees[ROULEAUX_WG - 1] + 160);
      if (!vivant.current) return;
    }
    setDefile(null);
    setGrille(t.grille);
    setArretes(ROULEAUX_WG);

    // Les gains des voies.
    const gainVoies = t.voies.reduce((s, v) => s + v.gain, 0);
    if (gainVoies > 0) {
      setGagnantes(new Set(t.voies.flatMap((v) => v.cases)));
      const meilleure = [...t.voies].sort((a, b) => b.gain - a.gain)[0];
      setResultat({ gain: gainVoies, texte: t.voies.length > 1 ? tr(`${t.voies.length} symboles gagnants`, `${t.voies.length} winning symbols`) : tr(`${NOMS_SYMBOLES[meilleure.symbole][0]} sur ${meilleure.rouleaux} rouleaux · ${meilleure.voies} voie${meilleure.voies > 1 ? 's' : ''}`, `${NOMS_SYMBOLES[meilleure.symbole][1]} on ${meilleure.rouleaux} reels · ${meilleure.voies} way${meilleure.voies > 1 ? 's' : ''}`) });
      jouerEffet(gainVoies >= 5 * m ? 'bandit_gain' : 'machine_pieces');
      await pause(t.wagon ? 1200 : 300);
    }
    // Un wagon s'ouvre.
    if (t.wagon && vivant.current) {
      const w = t.wagon;
      setGagnantes(new Set(t.pieces.cles));
      setWagon({ type: w.type, multi: w.multi, etape: 'allume', cle: cle.current++ });
      if (w.type !== 'or') setResultat({ gain: gainVoies, texte: tr(`Le ${NOMS_WAGONS[w.type][0].toLowerCase()} s’ouvre !`, `The ${NOMS_WAGONS[w.type][1].toLowerCase()} opens!`) });
      jouerEffet(w.type === 'or' ? 'bw_jackpot' : 'bw_vapeur');
      await pause(reduit ? 200 : 1100);
      if (w.type === 'emeraude') {
        setWagon((x) => x && { ...x, etape: 'multi' });
        jouerEffet('bw_multi');
        await pause(reduit ? 200 : 1200);
      }
      if (w.type !== 'or') {
        setWagon((x) => x && { ...x, etape: 'vole' });
        jouerEffet('cf_encaisse');
        window.setTimeout(() => vivant.current && jouerEffet('machine_pieces'), 900);
        await pause(reduit ? 200 : 1500);
        setResultat({ gain: gainVoies + w.gain, texte: w.type === 'rubis' ? tr(`Le wagon rubis ramasse les pièces : +${dollarsCourt(w.gain)}`, `The ruby wagon collects the coins: +${dollarsCourt(w.gain)}`) : tr(`Le wagon émeraude : pièces ×${w.multi}, +${dollarsCourt(w.gain)}`, `The emerald wagon: coins ×${w.multi}, +${dollarsCourt(w.gain)}`) });
        setGagnantes(new Set());
      }
    }
    // Le wagon d'or : le bonus du Contrôleur.
    if (t.bonus && vivant.current) {
      setResultat({ gain: gainVoies, texte: tr('Le wagon d’or ouvre le bonus du Contrôleur !', 'The gold wagon opens the Conductor’s bonus!') });
      await pause(reduit ? 200 : 900);
      if (!reduit) {
        setEntree(cle.current++);
        jouerEffet('ex_tunnel');
        await attendreEntree(2600);
      }
      if (!vivant.current) return;
      setWagon(null);
      setGagnantes(new Set());
      await jouerBonus(t.bonus, m);
      setEntree(null);
      if (!vivant.current) return;
      setBonus(null);
      setResultat({ gain: t.gain, texte: tr(`Bonus du Contrôleur : +${dollarsCourt(t.gainBonus)}`, `Conductor’s bonus: +${dollarsCourt(t.gainBonus)}`) });
    }
    if (!vivant.current) return;
    setMasque(0);
    if (t.gain > 0) setResultat((x) => x ?? { gain: t.gain, texte: '' });
    await feter(t.gain);
    if (!vivant.current) return;
    delaiAuto.current = turbo ? (t.gain > 0 ? 450 : 120) : t.gain > 0 ? 900 : 350;
    setOccupe(false);
  };

  const tours = useToursAuto({ pret: !occupe, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: false, fermerFete: fermerAnnonceGain });
  autoTours.current = tours.auto.actif;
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
        <span key={j} className={`wg-jackpot ${j}`}>
          <img src={`/cartes/wg-jp-${j}.webp`} alt={NOMS_JACKPOTS[j]} draggable={false} />
          <b>{court(JACKPOTS_WG[j] * mise)}</b>
        </span>
      ))}
    </div>
  );

  /** Les trois wagons au-dessus des rouleaux. */
  const wagons = (
    <div className="wg-wagons">
      <i className="wg-rail" aria-hidden="true" />
      {(['rubis', 'or', 'emeraude'] as WagonWG[]).map((w) => {
        const actif = wagon?.type === w;
        return (
          <div key={w} className={`wg-wagon ${w} ${actif ? `actif ${wagon.etape}` : ''}`} aria-label={tr(...NOMS_WAGONS[w])}>
            <img src={IMG(IMAGE_WAGON[w])} alt="" draggable={false} />
            {actif && wagon.etape !== 'allume' && wagon.multi > 1 && <b key={wagon.cle} className="wg-wagon-multi">×{wagon.multi}</b>}
            <small>{w === 'rubis' ? tr('Ramasse', 'Collect') : w === 'or' ? tr('Bonus', 'Bonus') : tr('×2 à ×5', '×2 to ×5')}</small>
          </div>
        );
      })}
    </div>
  );

  /** La colonne du wagon vers lequel volent les pièces (0 à 4 : rubis au-dessus du 1er rouleau, or du 3e, émeraude du 5e). */
  const cible = wagon?.type === 'rubis' ? 0.5 : wagon?.type === 'emeraude' ? 4.5 : 2.5;

  const machine = (
    <div className="wg-machine">
      {grandEcran && (
        <>
          <img className="wg-logo-machine" src={IMG('logo')} alt="The Conductor’s Gold" draggable={false} />
          <div className="wg-ctl-place" aria-hidden="true">
            <img className={`wg-ctl-debout ${wagon ? 'presente' : ''}`} src={IMG('ctlDebout')} alt="" draggable={false} />
          </div>
        </>
      )}
      {wagons}
      <div className="wg-cadre">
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
                    const vole = wagon && wagon.type !== 'or' && wagon.etape === 'vole' && c.s === 'piece';
                    const classes = defile ? '' : `${gagnantes.size ? (gagnantes.has(cleCase) ? 'gagne' : 'eteinte') : ''} ${vole ? 'vole' : ''} ${wagon?.etape === 'multi' && c.s === 'piece' ? 'multipliee' : ''}`;
                    const vers = { '--dx': `${(cible - (k + 0.5)) * 100}%`, '--dy': `${(-1.1 - l) * 100}%`, '--ordre': k * 3 + l } as CSSProperties;
                    return <Case key={l} c={c.s === 'piece' && wagon?.etape !== 'allume' && wagon?.multi && wagon.multi > 1 && wagon.type === 'emeraude' ? { ...c, valeur: (c.valeur ?? 0) * wagon.multi } : c} mise={mise} className={classes} style={vers} />;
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
        </div>
      </div>
      {jackpots}
    </div>
  );

  /** L'échelle des billets : 3 billets par palier, du 3 × 3 au 5 × 5. */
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
            <span>
              {Array.from({ length: BILLETS_PAR_PALIER }, (_, n) => (
                <i key={n} className={bonus.billets >= (palier - 1) * BILLETS_PAR_PALIER + n + 1 ? 'plein' : ''}>
                  <img src={IMG('billet')} alt="" draggable={false} />
                </i>
              ))}
            </span>
            <small>+{TOURS_PALIER_WG[palier - 1]}</small>
          </div>
        );
      })}
      <div className={`wg-palier depart atteint`}>
        <b>2×2</b>
      </div>
    </div>
  );

  const grilleBonus = bonus && (
    <div className="wg-bonus">
      <div className="wg-bonus-haut">
        <div className="wg-compteur">
          <small>{tr('Tours', 'Spins')}</small>
          <b>
            {bonus.tour} / {bonus.tours}
          </b>
        </div>
        <div className="wg-cumul">
          <small>{tr('Gain du bonus', 'Bonus win')}</small>
          <b>{dollarsCourt(Math.round(bonus.cumul * mise))}</b>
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
              const nouv = bonus.nouvelles[k];
              const style = { '--c': c, '--r': r } as CSSProperties;
              return (
                <div key={k} className={`wg-cellule ${bonus.encaisse.includes(k) ? 'encaisse' : ''}`} style={style}>
                  {o && <Objet o={o} mise={mise} className={nouv ? 'nouvelle' : ''} />}
                  {nouv?.type === 'billet' && <Objet o={nouv} mise={mise} className="monte" />}
                </div>
              );
            })}
            {bonus.ctl && (
              <div key={bonus.ctl.cle} className={`wg-controleur t${bonus.ctl.t}`} style={{ '--c': bonus.ctl.c, '--r': bonus.ctl.r, '--t': bonus.ctl.t } as CSSProperties}>
                <img src={IMG(bonus.tetes === 'attrape' ? 'ctlAttrape' : bonus.tetes === 'sifflet' ? 'ctlSifflet' : 'ctlFier')} alt="" draggable={false} />
                {bonus.gainTour && (
                  <b key={bonus.gainTour.cle} className="wg-gain-tour">
                    +{dollarsCourt(Math.round(bonus.gainTour.valeur * mise))}
                  </b>
                )}
              </div>
            )}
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
              <GainDefilant gain={Math.round(bonus.fin * mise)} duree={1800} />
            </div>
          )}
        </div>
        {echelle}
      </div>
    </div>
  );

  return (
    <div className={`cas-ecran wg-ecran ${enBonus ? 'en-bonus' : ''} ${grandEcran ? 'grand' : ''}`} style={DECORS}>
      <SoldeJeu solde={solde} />
      <div className="wg-decor" aria-hidden="true" />
      <img className="wg-logo" src={IMG('logo')} alt="The Conductor’s Gold" draggable={false} />
      <section className="wg-scene" ref={scene}>
        {enBonus ? grilleBonus : machine}
      </section>

      {!enBonus && (
        <>
          <div className={`wg-resultat ${!resultat?.texte && !occupe ? 'repos' : ''}`} aria-live="polite">
            {resultat?.texte ? (
              <span>{resultat.texte}</span>
            ) : occupe ? (
              <span>{tours.auto.actif ? tr('Tours automatiques…', 'Auto spins…') : tr('Les rouleaux tournent…', 'Reels spinning…')}</span>
            ) : (
              <span>{tr('243 voies · les wagons ramassent les pièces', '243 ways · the wagons collect the coins')}</span>
            )}
          </div>
          <BarreMachine
            mise={mise}
            mises={MISES_WG}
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
          <button type="button" className={`cf-relancer-auto ${autoBonus || tours.auto.actif ? 'actif' : ''}`} aria-pressed={autoBonus || tours.auto.actif} onClick={basculerAutoBonus}>
            {tr('Auto', 'Auto')}
          </button>
        </div>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      {entree !== null && !enBonus && (
        <div key={entree} className="wg-entree" onClick={() => reveilEntree.current?.()} role="status">
          <img src={IMG('entree')} alt="" draggable={false} />
          <div className="wg-entree-bandeau">
            <small>{tr('Le wagon d’or', 'The gold wagon')}</small>
            <b>{tr('Bonus du Contrôleur', 'Conductor’s Bonus')}</b>
          </div>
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
              <img className="wg-mini" src={IMG('piece')} alt="" /> {tr('Les pièces portent une valeur. Quand il en tombe, un wagon peut s’ouvrir : le wagon rubis ramasse toutes les pièces, le wagon émeraude les multiplie par 2 à 5 puis les ramasse, le wagon d’or lance le bonus du Contrôleur (plus il y a de pièces, plus il a de chances).', 'Coins carry a value. When they land, a wagon may open: the ruby wagon collects every coin, the emerald wagon multiplies them by 2 to 5 then collects them, the gold wagon starts the Conductor’s bonus (more coins, better odds).')}
            </p>
            <p>
              {tr(
                `Le bonus du Contrôleur : une grille 5 × 5 et ${TOURS_BONUS_WG} tours. Les pièces restent à leur place. À chaque tour, le Contrôleur se pose au hasard et encaisse toutes les pièces sous lui (elles repaient s’il revient dessus). Les sacoches donnent leur jackpot. Tous les 3 billets d’or, il grandit : 3 × 3 (+3 tours), 4 × 4 (+2), 5 × 5 (+1 tour où tout paie).`,
                `The Conductor’s bonus: a 5 × 5 grid and ${TOURS_BONUS_WG} spins. Coins stay where they land. Each spin, the Conductor lands at random and cashes every coin beneath him (they pay again if he lands on them again). Mail bags award their jackpot. Every 3 golden tickets he grows: 3 × 3 (+3 spins), 4 × 4 (+2), 5 × 5 (+1 spin where everything pays).`,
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
