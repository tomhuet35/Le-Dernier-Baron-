/**
 * The Conductor's Gold : la machine du Contrôleur (5 rouleaux × 3 rangées, 243 voies), dans la gare du Baron Express.
 *
 * - Les symboles paient de gauche à droite sur 3, 4 ou 5 rouleaux qui se suivent (243 voies). Le joker remplace tous
 *   les symboles sauf la pièce ; il ne tombe que sur les rouleaux 2 à 4.
 * - Les pièces portent une valeur (en multiples de la mise). Quand il en tombe, l'un des trois wagons au-dessus des
 *   rouleaux peut s'ouvrir : le wagon rubis ramasse toutes les pièces, le wagon émeraude les multiplie (×2 à ×5) puis
 *   les ramasse, le wagon d'or lance le bonus du Contrôleur. Sans wagon, les pièces ne paient pas.
 * - Le bonus du Contrôleur : une grille 5 × 5 et 5 tours. Les pièces qui tombent restent à leur place. À chaque tour, le
 *   Contrôleur (2 × 2) se pose au hasard et encaisse toutes les pièces sous lui (elles restent, et repaieront s'il revient
 *   dessus) ; les sacoches sous lui donnent leur jackpot, du MINI au GRAND (une fois, puis elles partent). Les billets d'or montent dans
 *   l'échelle : tous les 3 billets, le Contrôleur grandit (3 × 3 : +3 tours, 4 × 4 : +2, 5 × 5 : +1 tour, où il couvre
 *   toute la grille : tout paie).
 * - Le serveur tire tout le tour, bonus compris ; le client le rejoue. Retour moyen ≈ 96 % (voir wagon.test.ts).
 *   Jamais de rubis à gagner : tout se paie en dollars.
 */

export const ROULEAUX_WG = 5;
export const RANGEES_WG = 3;
export const COTE_BONUS_WG = 5;
export const TOURS_BONUS_WG = 5;
/** Le Contrôleur grandit tous les 3 billets : sa taille, et les tours gagnés en grandissant. */
export const BILLETS_PAR_PALIER = 3;
export const TAILLES_WG = [2, 3, 4, 5];
export const TOURS_PALIER_WG = [3, 2, 1];
export const MISES_WG = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000];
/** Plafond d'un tour, bonus compris (en multiples de la mise). */
export const GAIN_MAX_WG = 5_000;

export type SymboleWG = 'joker' | 'casquette' | 'lanterne' | 'montre' | 'valise' | 'a' | 'k' | 'q' | 'j' | 'piece';
export const PAYANTS_WG = ['casquette', 'lanterne', 'montre', 'valise', 'a', 'k', 'q', 'j'] as const;
export type PayantWG = (typeof PAYANTS_WG)[number];
export type JackpotWG = 'mini' | 'minor' | 'major' | 'grand';
/** Les jackpots, en multiples de la mise. */
export const JACKPOTS_WG: Record<JackpotWG, number> = { mini: 10, minor: 25, major: 100, grand: 1_000 };
export const ORDRE_JACKPOTS_WG: JackpotWG[] = ['grand', 'major', 'minor', 'mini'];
export type WagonWG = 'rubis' | 'or' | 'emeraude';

export interface CaseWG {
  s: SymboleWG;
  /** La valeur d'une pièce, en multiples de la mise. */
  valeur?: number;
}
/** [rouleau][rangée], rangée 0 en haut. */
export type GrilleWG = CaseWG[][];

/** Gains d'une voie pour 3, 4 et 5 rouleaux, en multiples de la mise (multipliés par le nombre de voies). */
export const GAINS_WG: Record<PayantWG, [number, number, number]> = {
  casquette: [0.7, 1.7, 5.6],
  lanterne: [0.56, 1.4, 4.2],
  montre: [0.42, 1.1, 2.8],
  valise: [0.35, 0.84, 2.1],
  a: [0.21, 0.42, 1.1],
  k: [0.21, 0.42, 1.1],
  q: [0.14, 0.35, 0.84],
  j: [0.14, 0.35, 0.84],
};

/** Poids de chaque symbole par rouleau (le joker ne tombe que sur les rouleaux 2 à 4). */
const BASE: Record<Exclude<SymboleWG, 'joker'>, number> = { casquette: 3, lanterne: 4, montre: 5, valise: 6, a: 9, k: 9, q: 10, j: 10, piece: 4.2 };
export const POIDS_WG: Record<SymboleWG, number>[] = [0, 2, 2, 2, 0].map((joker) => ({ ...BASE, joker }));

/** Valeurs des pièces (en multiples de la mise) et leurs poids. */
export const VALEURS_PIECE_WG: [number, number][] = [
  [0.2, 26],
  [0.5, 26],
  [1, 20],
  [2, 12],
  [3, 7],
  [5, 5],
  [10, 3],
  [25, 1],
];

/**
 * Les wagons, quand il tombe des pièces : la chance que chacun s'ouvre (un seul à la fois). Le wagon d'or a d'autant plus
 * de chances que les pièces sont nombreuses.
 */
export const CHANCE_RUBIS = 0.088;
export const CHANCE_EMERAUDE = 0.015;
export const CHANCE_OR_PAR_PIECE = 0.006;
export const MULTIS_EMERAUDE: [number, number][] = [
  [2, 60],
  [3, 25],
  [4, 10],
  [5, 5],
];

/** Le bonus : la chance qu'une case libre reçoive une pièce, un billet ou une sacoche à chaque tour. */
export const CHANCE_PIECE_BONUS = 0.08;
export const CHANCE_BILLET = 0.0395;
export const CHANCE_SACOCHE = 0.004;
export const SACOCHES: [JackpotWG, number][] = [
  ['mini', 72],
  ['minor', 24],
  ['major', 4],
  ['grand', 0.15],
];
/** Les pièces du bonus : un peu plus lourdes que dans le jeu de base. */
export const VALEURS_PIECE_BONUS: [number, number][] = [
  [0.2, 22],
  [0.5, 26],
  [1, 22],
  [2, 13],
  [3, 8],
  [5, 5],
  [10, 3],
  [25, 0.6],
];

const tirer = <T>(table: [T, number][], h: () => number): T => {
  const total = table.reduce((s, [, p]) => s + p, 0);
  let x = h() * total;
  for (const [v, p] of table) {
    if (x < p) return v;
    x -= p;
  }
  return table[table.length - 1][0];
};

export function tirerGrilleWG(h: () => number): GrilleWG {
  return POIDS_WG.map((poids) =>
    Array.from({ length: RANGEES_WG }, () => {
      const s = tirer(Object.entries(poids) as [SymboleWG, number][], h);
      return s === 'piece' ? { s, valeur: tirer(VALEURS_PIECE_WG, h) } : { s };
    }),
  );
}

export interface VoieWG {
  symbole: PayantWG;
  rouleaux: number;
  voies: number;
  /** En dollars. */
  gain: number;
  /** Les cases gagnantes : « rouleau-rangée ». */
  cases: string[];
}

/** Les gains des voies (243) : pour chaque symbole, les rouleaux qui se suivent depuis la gauche. */
export function voiesWG(g: GrilleWG, mise: number): VoieWG[] {
  const out: VoieWG[] = [];
  for (const s of PAYANTS_WG) {
    const cases: string[] = [];
    let voies = 1;
    let r = 0;
    for (; r < ROULEAUX_WG; r++) {
      const ici = g[r].map((c, k) => (c.s === s || c.s === 'joker' ? k : -1)).filter((k) => k >= 0);
      if (!ici.length) break;
      voies *= ici.length;
      for (const k of ici) cases.push(`${r}-${k}`);
    }
    if (r >= 3) out.push({ symbole: s, rouleaux: r, voies, gain: Math.round(GAINS_WG[s][r - 3] * voies * mise), cases });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Le bonus du Contrôleur

/** Ce qui est posé sur une case du bonus : une pièce (elle reste) ou une sacoche (son jackpot, une fois). */
export type ObjetWG = { type: 'piece'; valeur: number } | { type: 'sacoche'; jackpot: JackpotWG };

export interface EtapeWG {
  /** Ce qui tombe à ce tour (billets compris : ils montent aussitôt dans l'échelle). */
  nouvelles: { cle: string; objet: ObjetWG | { type: 'billet' } }[];
  /** Le Contrôleur : sa case en haut à gauche et sa taille. */
  colonne: number;
  rangee: number;
  taille: number;
  /** Ce qu'il encaisse : les cases, la somme des pièces et les jackpots (en multiples de la mise). */
  encaisse: { cles: string[]; pieces: number; jackpots: JackpotWG[] };
  /** Les billets dans l'échelle après ce tour (0 à 9), et la taille du Contrôleur pour le tour suivant. */
  billets: number;
  tailleApres: number;
  /** Les tours du bonus après ce tour (il en gagne en grandissant). */
  tours: number;
  /** Le total du bonus après ce tour, en multiples de la mise. */
  cumul: number;
}

export interface BonusWG {
  /** Les objets posés au départ (« colonne-rangée »). */
  depart: Record<string, ObjetWG>;
  etapes: EtapeWG[];
  /** Le total en multiples de la mise (plafonné). */
  total: number;
}

const cle = (c: number, r: number) => `${c}-${r}`;

/** Le bonus du Contrôleur, joué d'un bout à l'autre. `depart` : les pièces du tour qui l'a lancé (au moins 3 posées). */
export function jouerBonusWG(nbPieces: number, h: () => number, valeurs: number[] = []): BonusWG {
  const cases: Record<string, ObjetWG> = {};
  const toutes = Array.from({ length: COTE_BONUS_WG * COTE_BONUS_WG }, (_, i) => cle(i % COTE_BONUS_WG, Math.floor(i / COTE_BONUS_WG)));
  const libres = [...toutes];
  for (let i = 0; i < Math.max(3, Math.min(8, nbPieces)); i++) {
    const k = libres.splice(Math.floor(h() * libres.length), 1)[0];
    cases[k] = { type: 'piece', valeur: valeurs[i] ?? tirer(VALEURS_PIECE_BONUS, h) };
  }
  const depart = Object.fromEntries(Object.entries(cases).map(([k, o]) => [k, { ...o }]));
  const etapes: EtapeWG[] = [];
  let tours = TOURS_BONUS_WG;
  let palier = 0;
  let billets = 0;
  let cumul = 0;
  for (let t = 0; t < tours; t++) {
    const taille = TAILLES_WG[palier];
    const nouvelles: EtapeWG['nouvelles'] = [];
    for (const k of toutes) {
      if (cases[k]) continue;
      const x = h();
      if (x < CHANCE_PIECE_BONUS) {
        const o: ObjetWG = { type: 'piece', valeur: tirer(VALEURS_PIECE_BONUS, h) };
        cases[k] = o;
        nouvelles.push({ cle: k, objet: { ...o } });
      } else if (x < CHANCE_PIECE_BONUS + CHANCE_BILLET && palier < TAILLES_WG.length - 1) {
        billets++;
        nouvelles.push({ cle: k, objet: { type: 'billet' } });
      } else if (x < CHANCE_PIECE_BONUS + CHANCE_BILLET + CHANCE_SACOCHE) {
        const o: ObjetWG = { type: 'sacoche', jackpot: tirer(SACOCHES, h) };
        cases[k] = o;
        nouvelles.push({ cle: k, objet: { ...o } });
      }
    }
    const colonne = Math.floor(h() * (COTE_BONUS_WG - taille + 1));
    const rangee = Math.floor(h() * (COTE_BONUS_WG - taille + 1));
    const cles: string[] = [];
    let pieces = 0;
    const jackpots: JackpotWG[] = [];
    for (let r = rangee; r < rangee + taille; r++)
      for (let c = colonne; c < colonne + taille; c++) {
        const k = cle(c, r);
        const o = cases[k];
        if (!o) continue;
        cles.push(k);
        if (o.type === 'piece') pieces += o.valeur;
        else {
          jackpots.push(o.jackpot);
          delete cases[k];
        }
      }
    cumul += pieces + jackpots.reduce((s, j) => s + JACKPOTS_WG[j], 0);
    // Tous les 3 billets, le Contrôleur grandit et gagne des tours (une fois par palier).
    while (palier < TAILLES_WG.length - 1 && billets >= BILLETS_PAR_PALIER * (palier + 1)) {
      tours += TOURS_PALIER_WG[palier];
      palier++;
    }
    if (palier >= TAILLES_WG.length - 1) billets = Math.min(billets, BILLETS_PAR_PALIER * palier);
    cumul = Math.round(cumul * 100) / 100;
    etapes.push({ nouvelles, colonne, rangee, taille, encaisse: { cles, pieces: Math.round(pieces * 100) / 100, jackpots }, billets, tailleApres: TAILLES_WG[palier], tours, cumul });
  }
  return { depart, etapes, total: Math.min(GAIN_MAX_WG, cumul) };
}

// ---------------------------------------------------------------------------------------------------------------
// Un tour

export interface TourWG {
  grille: GrilleWG;
  voies: VoieWG[];
  /** Les pièces visibles (« rouleau-rangée ») et leur somme, en multiples de la mise. */
  pieces: { cles: string[]; valeur: number };
  /** Le wagon qui s'ouvre (null : aucun), et ce qu'il rapporte en dollars (rubis, émeraude). */
  wagon: { type: WagonWG; multi: number; gain: number } | null;
  bonus: BonusWG | null;
  /** Le gain du bonus en dollars. */
  gainBonus: number;
  /** Tout ce que le tour rapporte, en dollars. */
  gain: number;
}

/** Le wagon qui s'ouvre quand il tombe `n` pièces (un seul à la fois). */
export function tirerWagon(n: number, h: () => number): WagonWG | null {
  if (n <= 0) return null;
  const x = h();
  const or = Math.min(0.5, CHANCE_OR_PAR_PIECE * n);
  if (x < or) return 'or';
  if (x < or + CHANCE_RUBIS) return 'rubis';
  if (x < or + CHANCE_RUBIS + CHANCE_EMERAUDE) return 'emeraude';
  return null;
}

export function jouerWG(mise: number, h: () => number): TourWG {
  const grille = tirerGrilleWG(h);
  const voies = voiesWG(grille, mise);
  const cles: string[] = [];
  const valeurs: number[] = [];
  grille.forEach((col, r) => col.forEach((c, k) => c.s === 'piece' && (cles.push(`${r}-${k}`), valeurs.push(c.valeur ?? 0))));
  const valeur = Math.round(valeurs.reduce((s, v) => s + v, 0) * 100) / 100;
  const type = tirerWagon(cles.length, h);
  let wagon: TourWG['wagon'] = null;
  let bonus: BonusWG | null = null;
  if (type === 'or') {
    bonus = jouerBonusWG(cles.length, h, valeurs);
    wagon = { type, multi: 1, gain: 0 };
  } else if (type) {
    const multi = type === 'emeraude' ? tirer(MULTIS_EMERAUDE, h) : 1;
    wagon = { type, multi, gain: Math.round(valeur * multi * mise) };
  }
  const gainBonus = bonus ? Math.round(bonus.total * mise) : 0;
  const brut = voies.reduce((s, v) => s + v.gain, 0) + (wagon?.gain ?? 0) + gainBonus;
  return { grille, voies, pieces: { cles, valeur }, wagon, bonus, gainBonus, gain: Math.min(brut, GAIN_MAX_WG * mise) };
}
