/**
 * Jungle Crown : la machine de la jungle (5 rouleaux × 4 rangées, 1 024 voies).
 *
 * - Les symboles paient de gauche à droite sur 3, 4 ou 5 rouleaux qui se suivent, quelle que soit la rangée
 *   (1 024 voies). Mise par voie = mise / 1 024 ; une combinaison paie mise par voie × coefficient × nombre de voies.
 * - Le WILD remplace tous les symboles sauf la COURONNE, le SCATTER et le TIGRE. Les voies faites uniquement de WILD
 *   paient la table du WILD (jamais en double avec un autre symbole).
 * - Le TIGRE : dès qu'il apparaît, il traverse la grille et change des rangées entières en WILD avant le calcul des
 *   gains (bronze : 1 rangée, argent : 2, royal : les 4). Son niveau dépend du nombre de tigres sur la grille.
 * - 3 SCATTERS ou plus : la roue de la fortune (8 secteurs), puis 10 tours gratuits (+5 ou +10 selon la roue, +5 à
 *   chaque nouveau trio de scatters). Le multiplicateur de la roue s'applique une seule fois, au total des tours.
 *   « Tigre royal » : un des tours gratuits est un tigre royal assuré. « Couronne » : le Temple Royal après les tours.
 * - 3 COURONNES ou plus (jeu de base) : le Temple Royal. 3 choix, une porte parmi 3 à chaque fois ; les récompenses
 *   sont tirées par le moteur, la porte touchée ne fait que les montrer. Gains fixes et tigre royal sont multipliés par
 *   les multiplicateurs trouvés ; le coffre royal donne un jackpot (MINI à GRAND), jamais multiplié.
 * - Les jackpots sont fixes (des multiples de la mise), pas progressifs.
 * - Le serveur tire tout le tour, bonus compris ; le client le rejoue (aucune valeur n'est décidée par l'animation).
 *   Retour moyen et fréquences : voir jungle.test.ts. Toutes les valeurs sont dans CONFIG_JC.
 */

export type SymboleJC = 'couronne' | 'emeraude' | 'temple' | 'masque' | 'fleur' | 'serpent' | 'compas' | 'tigre' | 'scatter' | 'wild';
export const PAYANTS_JC = ['couronne', 'emeraude', 'temple', 'masque', 'fleur', 'serpent', 'compas'] as const;
export type PayantJC = (typeof PAYANTS_JC)[number];
export type NiveauTigre = 'bronze' | 'argent' | 'royal';
export type JackpotJC = 'mini' | 'minor' | 'major' | 'grand';
export type SecteurJC = { type: 'multi'; x: 2 | 3 | 5 | 10 } | { type: 'tours'; n: 5 | 10 } | { type: 'tigre' } | { type: 'couronne' };
export type RecompenseTemple = { type: 'gain'; x: number } | { type: 'multi'; x: 2 | 3 | 5 } | { type: 'tigre' } | { type: 'coffre'; jackpot: JackpotJC };

type Poids = Record<SymboleJC, number>;
const poids = (p: Partial<Poids>): Poids => ({ couronne: 0, emeraude: 0, temple: 0, masque: 0, fleur: 0, serpent: 0, compas: 0, tigre: 0, scatter: 0, wild: 0, ...p });
// En pourcentages (avec le WILD et le TIGRE, chaque rouleau fait environ 100).
const BASE: Partial<Poids> = { couronne: 1.7, emeraude: 7, temple: 9, masque: 11, fleur: 21, serpent: 23, compas: 24, scatter: 1.9 };
/** Rouleaux 2 à 4 : les petits symboles y sont plus rares (moins de petits gains, plus de beaux). */
const MILIEU: Partial<Poids> = { couronne: 1.7, emeraude: 13, temple: 15, masque: 17, fleur: 16, serpent: 16, compas: 17, scatter: 1.9 };
const LIBRES: Partial<Poids> = { couronne: 2.5, emeraude: 9, temple: 10, masque: 12, fleur: 20, serpent: 21, compas: 22, scatter: 1.2 };

/** Toutes les valeurs de la machine (une seule configuration ; le moteur et l'écran ne lisent que celle-ci). */
export const CONFIG_JC = {
  rouleaux: 5,
  rangees: 4,
  voies: 1024,
  mises: [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000],
  /** Coefficients pour 3, 4 et 5 rouleaux, en mises par voie (gain d'une voie = mise / 1 024 × coefficient). */
  gains: {
    couronne: [116, 434, 1449],
    emeraude: [72, 232, 724],
    temple: [58, 174, 522],
    masque: [44, 130, 376],
    fleur: [17, 47, 130],
    serpent: [14, 38, 110],
    compas: [11, 32, 93],
  } as Record<PayantJC, [number, number, number]>,
  /** Les voies faites seulement de WILD (tigre royal : toute la grille, 1 024 voies). */
  gainsWild: [6, 11, 23] as [number, number, number],
  /** Poids des symboles, rouleau par rouleau (jeu de base). Le WILD ne tombe pas sur le 1er rouleau ; le TIGRE sur les rouleaux 2 à 4. */
  poids: [0, 1, 2, 3, 4].map((r) => poids({ ...(r >= 1 && r <= 3 ? MILIEU : BASE), wild: r === 0 ? 0 : 2, tigre: r >= 1 && r <= 3 ? 0.18 : 0 })),
  /** Pendant les tours gratuits : un peu plus de WILD et de tigres. */
  poidsGratuits: [0, 1, 2, 3, 4].map((r) => poids({ ...LIBRES, wild: r === 0 ? 0 : 4, tigre: r >= 1 && r <= 3 ? 0.8 : 0 })),
  /** Le niveau du tigre selon le nombre de tigres sur la grille (poids bronze, argent, royal). */
  tigre: {
    rangees: { bronze: 1, argent: 2, royal: 4 } as Record<NiveauTigre, number>,
    niveaux: { 1: [88, 11.5, 0.5], 2: [45, 50, 5], 3: [0, 70, 30] } as Record<1 | 2 | 3, [number, number, number]>,
  },
  scattersPourRoue: 3,
  couronnesPourTemple: 3,
  /** La roue : 8 secteurs dans l'ordre affiché (dans le sens des aiguilles d'une montre depuis le haut) et leur poids. */
  roue: [
    [{ type: 'multi', x: 2 }, 22],
    [{ type: 'tours', n: 5 }, 18],
    [{ type: 'multi', x: 3 }, 15],
    [{ type: 'tigre' }, 11],
    [{ type: 'multi', x: 5 }, 9],
    [{ type: 'tours', n: 10 }, 12],
    [{ type: 'multi', x: 10 }, 3],
    [{ type: 'couronne' }, 10],
  ] as [SecteurJC, number][],
  toursGratuits: 10,
  /** 3 scatters ou plus pendant les tours gratuits : +5 tours (50 tours au plus). */
  relance: 5,
  toursMax: 50,
  portes: 3,
  choixTemple: 3,
  /** Les récompenses du temple et leur poids. */
  temple: [
    [{ type: 'gain', x: 2 }, 18],
    [{ type: 'gain', x: 3 }, 16],
    [{ type: 'gain', x: 5 }, 12],
    [{ type: 'gain', x: 8 }, 7],
    [{ type: 'gain', x: 12 }, 3],
    [{ type: 'multi', x: 2 }, 12],
    [{ type: 'multi', x: 3 }, 5],
    [{ type: 'multi', x: 5 }, 1.5],
    [{ type: 'tigre' }, 4],
    [{ type: 'coffre', jackpot: 'mini' }, 5],
    [{ type: 'coffre', jackpot: 'minor' }, 1.6],
    [{ type: 'coffre', jackpot: 'major' }, 0.35],
    [{ type: 'coffre', jackpot: 'grand' }, 0.03],
  ] as [RecompenseTemple, number][],
  /** Le multiplicateur du temple ne dépasse jamais x10 (les multiplicateurs trouvés se multiplient). */
  multiTempleMax: 10,
  /** Jackpots fixes, en multiples de la mise. */
  jackpots: { mini: 10, minor: 25, major: 100, grand: 1000 } as Record<JackpotJC, number>,
  /** Plafond d'un tour, bonus compris, en multiples de la mise. */
  gainMax: 5000,
  /** Durées des animations (ms), lues par l'écran. */
  durees: { rouleau: 900, ecartRouleaux: 180, turbo: 0.45, tigre: 3200, tigreRoyal: 4600, roue: 5200, entreeBonus: 1600, porte: 1700, gainPresente: 1400 },
};

export const MISES_JC = CONFIG_JC.mises;
export const ORDRE_JACKPOTS_JC: JackpotJC[] = ['grand', 'major', 'minor', 'mini'];

export type GrilleJC = SymboleJC[][];

export interface VoieJC {
  symbole: PayantJC | 'wild';
  rouleaux: number;
  voies: number;
  /** En dollars. */
  gain: number;
  /** Les cases gagnantes : « rouleau-rangée ». */
  cases: string[];
}

export interface TigreJC {
  niveau: NiveauTigre;
  /** Les rangées devenues WILD (0 en haut). */
  rangees: number[];
}

export interface SpinJC {
  /** La grille telle qu'elle s'arrête. */
  grille: GrilleJC;
  tigre: TigreJC | null;
  /** La grille après le passage du tigre (c'est elle qui paie). */
  finale: GrilleJC;
  voies: VoieJC[];
  /** Gain des voies, en dollars (avant tout multiplicateur de bonus). */
  gain: number;
  scatters: string[];
  couronnes: string[];
}

export interface GratuitsJC {
  tours: (SpinJC & { relance: number; restants: number })[];
  multi: number;
  /** Somme des tours (avant le multiplicateur). */
  brut: number;
  /** Le total, multiplicateur appliqué une fois. */
  gain: number;
  /** Le tour au tigre royal assuré par la roue (son index), ou -1. */
  tigreRoyal: number;
}

export interface ChoixTemple {
  /** La récompense montrée derrière la porte touchée. */
  recompense: RecompenseTemple;
  /** Ce que cachaient les deux autres portes (montré ensuite). */
  autres: [RecompenseTemple, RecompenseTemple];
  /** Le tour du tigre royal quand la récompense est « tigre ». */
  spin?: SpinJC;
}

export interface TempleJC {
  source: 'couronnes' | 'roue';
  choix: ChoixTemple[];
  /** Gains fixes et tigres royaux (en dollars), avant multiplicateur. */
  brut: number;
  multi: number;
  jackpots: JackpotJC[];
  /** En dollars : brut × multi + jackpots. */
  gain: number;
}

export interface TourJC {
  base: SpinJC;
  roue: { index: number; secteur: SecteurJC } | null;
  gratuits: GratuitsJC | null;
  temple: TempleJC | null;
  /** Tout ce que le tour rapporte, en dollars (plafonné). */
  gain: number;
  plafonne: boolean;
}

const tirer = <T>(table: [T, number][], h: () => number): T => {
  const total = table.reduce((s, [, p]) => s + p, 0);
  let x = h() * total;
  for (const [v, p] of table) {
    if (x < p) return v;
    x -= p;
  }
  return table[table.length - 1][0];
};

const arrondir = (x: number) => Math.round(x);

export function tirerGrilleJC(h: () => number, gratuit = false): GrilleJC {
  return (gratuit ? CONFIG_JC.poidsGratuits : CONFIG_JC.poids).map((p) => Array.from({ length: CONFIG_JC.rangees }, () => tirer(Object.entries(p) as [SymboleJC, number][], h)));
}

const cles = (g: GrilleJC, s: SymboleJC) => g.flatMap((col, r) => col.flatMap((x, k) => (x === s ? [`${r}-${k}`] : [])));

/** Le passage du tigre : son niveau (selon le nombre de tigres) et les rangées qui deviennent WILD. */
export function tigreJC(g: GrilleJC, h: () => number, forcer?: NiveauTigre): TigreJC | null {
  const n = g.flat().filter((s) => s === 'tigre').length;
  if (!n && !forcer) return null;
  const [b, a, r] = CONFIG_JC.tigre.niveaux[Math.min(3, Math.max(1, n)) as 1 | 2 | 3];
  const niveau: NiveauTigre = forcer ?? tirer<NiveauTigre>([['bronze', b], ['argent', a], ['royal', r]], h);
  const toutes = Array.from({ length: CONFIG_JC.rangees }, (_, k) => k);
  for (let i = toutes.length - 1; i > 0; i--) {
    const k = Math.floor(h() * (i + 1));
    [toutes[i], toutes[k]] = [toutes[k], toutes[i]];
  }
  return { niveau, rangees: toutes.slice(0, CONFIG_JC.tigre.rangees[niveau]).sort((x, y) => x - y) };
}

export function appliquerTigre(g: GrilleJC, t: TigreJC | null): GrilleJC {
  return g.map((col) => col.map((s, k) => (t?.rangees.includes(k) ? 'wild' : s)));
}

/**
 * Les gains des 1 024 voies. Pour chaque symbole : les rouleaux qui se suivent depuis la gauche avec ce symbole ou un
 * WILD ; voies = produit des cases ; les voies faites seulement de WILD sont retirées (elles paient la table du WILD).
 */
export function voiesJC(g: GrilleJC, mise: number): VoieJC[] {
  const parVoie = mise / CONFIG_JC.voies;
  const out: VoieJC[] = [];
  const nbWild = g.map((col) => col.filter((s) => s === 'wild').length);
  for (const s of PAYANTS_JC) {
    const remplace = s !== 'couronne';
    let rouleaux = 0;
    let voies = 1;
    let voiesWild = 1;
    for (const col of g) {
      const n = col.filter((x) => x === s || (remplace && x === 'wild')).length;
      if (!n) break;
      rouleaux++;
      voies *= n;
      voiesWild *= remplace ? nbWild[rouleaux - 1] : 0;
    }
    const vraies = voies - voiesWild;
    if (rouleaux < 3 || vraies <= 0) continue;
    const cases = g.slice(0, rouleaux).flatMap((col, r) => col.flatMap((x, k) => (x === s || (remplace && x === 'wild') ? [`${r}-${k}`] : [])));
    out.push({ symbole: s, rouleaux, voies: vraies, gain: parVoie * CONFIG_JC.gains[s][rouleaux - 3] * vraies, cases });
  }
  // Les voies faites seulement de WILD.
  let rw = 0;
  let vw = 1;
  for (const n of nbWild) {
    if (!n) break;
    rw++;
    vw *= n;
  }
  if (rw >= 3) out.push({ symbole: 'wild', rouleaux: rw, voies: vw, gain: parVoie * CONFIG_JC.gainsWild[rw - 3] * vw, cases: g.slice(0, rw).flatMap((col, r) => col.flatMap((x, k) => (x === 'wild' ? [`${r}-${k}`] : []))) });
  return out;
}

export function spinJC(mise: number, h: () => number, gratuit = false, forcerTigre?: NiveauTigre): SpinJC {
  const grille = tirerGrilleJC(h, gratuit);
  const tigre = tigreJC(grille, h, forcerTigre);
  const finale = appliquerTigre(grille, tigre);
  const voies = voiesJC(finale, mise);
  return { grille, tigre, finale, voies, gain: voies.reduce((s, v) => s + v.gain, 0), scatters: cles(grille, 'scatter'), couronnes: cles(grille, 'couronne') };
}

/** Le tour du tigre royal du temple : une grille entière de WILD. */
function spinRoyal(mise: number, h: () => number): SpinJC {
  const grille = tirerGrilleJC(h, true);
  const tigre: TigreJC = { niveau: 'royal', rangees: [0, 1, 2, 3] };
  const finale = appliquerTigre(grille, tigre);
  const voies = voiesJC(finale, mise);
  return { grille, tigre, finale, voies, gain: voies.reduce((s, v) => s + v.gain, 0), scatters: [], couronnes: [] };
}

export function jouerGratuitsJC(mise: number, h: () => number, secteur: SecteurJC | null): GratuitsJC {
  let total = CONFIG_JC.toursGratuits + (secteur?.type === 'tours' ? secteur.n : 0);
  const multi = secteur?.type === 'multi' ? secteur.x : 1;
  const tigreRoyal = secteur?.type === 'tigre' ? Math.floor(h() * total) : -1;
  const tours: GratuitsJC['tours'] = [];
  for (let i = 0; i < total && i < CONFIG_JC.toursMax; i++) {
    const s = spinJC(mise, h, true, i === tigreRoyal ? 'royal' : undefined);
    const relance = s.scatters.length >= CONFIG_JC.scattersPourRoue ? Math.min(CONFIG_JC.relance, CONFIG_JC.toursMax - total) : 0;
    total += relance;
    tours.push({ ...s, relance, restants: Math.min(total, CONFIG_JC.toursMax) - i - 1 });
  }
  const brut = tours.reduce((s, t) => s + t.gain, 0);
  return { tours, multi, brut, gain: brut * multi, tigreRoyal };
}

export function jouerTempleJC(mise: number, h: () => number, source: TempleJC['source']): TempleJC {
  const choix: ChoixTemple[] = [];
  for (let i = 0; i < CONFIG_JC.choixTemple; i++) {
    const [recompense, a, b] = [0, 1, 2].map(() => tirer(CONFIG_JC.temple, h));
    choix.push({ recompense, autres: [a, b], spin: recompense.type === 'tigre' ? spinRoyal(mise, h) : undefined });
  }
  let brut = 0;
  let multi = 1;
  const jackpots: JackpotJC[] = [];
  for (const c of choix) {
    const r = c.recompense;
    if (r.type === 'gain') brut += r.x * mise;
    else if (r.type === 'multi') multi = Math.min(CONFIG_JC.multiTempleMax, multi * r.x);
    else if (r.type === 'tigre') brut += c.spin!.gain;
    else jackpots.push(r.jackpot);
  }
  const gain = brut * multi + jackpots.reduce((s, j) => s + CONFIG_JC.jackpots[j] * mise, 0);
  return { source, choix, brut, multi, jackpots, gain };
}

/** Un tour complet : jeu de base, tigre, puis roue et tours gratuits, puis temple (dans cet ordre, un seul temple). */
export function jouerJC(mise: number, h: () => number, forcer: { roue?: boolean; temple?: boolean } = {}): TourJC {
  const base = spinJC(mise, h);
  if (forcer.roue && base.scatters.length < CONFIG_JC.scattersPourRoue) forcerSymboles(base, 'scatter', h, mise);
  if (forcer.temple && base.couronnes.length < CONFIG_JC.couronnesPourTemple) forcerSymboles(base, 'couronne', h, mise);
  let roue: TourJC['roue'] = null;
  let gratuits: GratuitsJC | null = null;
  if (base.scatters.length >= CONFIG_JC.scattersPourRoue) {
    const index = tirerIndex(CONFIG_JC.roue.map(([, p]) => p), h);
    roue = { index, secteur: CONFIG_JC.roue[index][0] };
    gratuits = jouerGratuitsJC(mise, h, roue.secteur);
  }
  const versTemple = base.couronnes.length >= CONFIG_JC.couronnesPourTemple ? 'couronnes' : roue?.secteur.type === 'couronne' ? 'roue' : null;
  const temple = versTemple ? jouerTempleJC(mise, h, versTemple) : null;
  const brut = base.gain + (gratuits?.gain ?? 0) + (temple?.gain ?? 0);
  const max = CONFIG_JC.gainMax * mise;
  return { base, roue, gratuits, temple, gain: arrondir(Math.min(brut, max)), plafonne: brut > max };
}

function tirerIndex(p: number[], h: () => number): number {
  const total = p.reduce((s, x) => s + x, 0);
  let x = h() * total;
  for (let i = 0; i < p.length; i++) {
    if (x < p[i]) return i;
    x -= p[i];
  }
  return p.length - 1;
}

/** Place des scatters ou des couronnes (tests, bonus de découverte) sur des rouleaux différents, puis recalcule le spin. */
function forcerSymboles(s: SpinJC, sym: 'scatter' | 'couronne', h: () => number, mise: number) {
  for (let r = 0; r < CONFIG_JC.rouleaux && cles(s.grille, sym).length < 3; r++) {
    if (s.grille[r].includes(sym)) continue;
    const libres = s.grille[r].flatMap((x, k) => (x === 'tigre' || x === 'scatter' || x === 'couronne' ? [] : [k]));
    if (!libres.length) continue;
    s.grille[r][libres[Math.floor(h() * libres.length)]] = sym;
  }
  s.finale = appliquerTigre(s.grille, s.tigre);
  s.voies = voiesJC(s.finale, mise);
  s.gain = s.voies.reduce((t, v) => t + v.gain, 0);
  s.scatters = cles(s.grille, 'scatter');
  s.couronnes = cles(s.grille, 'couronne');
}
