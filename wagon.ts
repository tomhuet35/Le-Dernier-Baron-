/**
 * The Conductor's Gold : la machine du Contrôleur (5 rouleaux × 3 rangées, 243 voies), dans la gare du Baron Express.
 *
 * - Les symboles paient de gauche à droite sur 3, 4 ou 5 rouleaux qui se suivent (243 voies). Le joker remplace tous
 *   les symboles sauf la pièce et les pierres ; il ne tombe que sur les rouleaux 2 à 4.
 * - Les pierres (rubis, pépite d'or, émeraude) tombent sur les rouleaux et volent dans leur wagon, qui se remplit d'un
 *   tour à l'autre (un remplissage par mise, gardé avec le salon du joueur). Plein, il explose :
 *   - le wagon rubis : 10 free games, tous les gains doublés, avec bien plus de jokers et de grands symboles (5 fois
 *     plus de gros gains) ;
 *   - le wagon d'or : le bonus du Contrôleur, lancé avec les pièces du tour (au moins 3) ;
 *   - le wagon émeraude : le choix des jackpots, 12 sacoches, le premier jackpot trouvé 3 fois est gagné.
 * - Le bonus du Contrôleur : une grille 5 × 5 et 5 tours. Les pièces qui tombent restent à leur place. Le Contrôleur
 *   (2 × 2) part du milieu et ne bouge que pour aller chercher les billets d'or et les +1 SPIN tombés : il marche case
 *   par case (en diagonale aussi), le plus proche d'abord ; sans rien à ramasser, il reste où il est. À chaque arrêt, il
 *   encaisse tout ce qui est dans son cadre, qui quitte la grille : les pièces, et les sacoches (leur jackpot, du MINI
 *   au GRAND). Un +1 SPIN donne un tour de plus (25 au plus). Tous les 3 billets, il grandit (3 × 3 : +3 tours, 4 × 4 :
 *   +2, 5 × 5 : +1 tour, où il couvre toute la grille : tout paie).
 * - Le premier tour d'un joueur sur la machine lui offre le bonus du Contrôleur (une fois).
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
export const MISES_WG = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000];
/** Plafond d'un tour, bonus compris (en multiples de la mise). */
export const GAIN_MAX_WG = 5_000;

export type SymboleWG = 'joker' | 'casquette' | 'lanterne' | 'montre' | 'valise' | 'a' | 'k' | 'q' | 'j' | 'piece' | PierreWG;
/** Les pierres qui remplissent les wagons : rubis (free games), pépite (bonus), émeraude (jackpots). */
export type PierreWG = 'rubis' | 'pepite' | 'emeraude';
export const PIERRES_WG: PierreWG[] = ['rubis', 'pepite', 'emeraude'];
export const PAYANTS_WG = ['casquette', 'lanterne', 'montre', 'valise', 'a', 'k', 'q', 'j'] as const;
export type PayantWG = (typeof PAYANTS_WG)[number];
export type JackpotWG = 'mini' | 'minor' | 'major' | 'grand';
/** Les jackpots, en multiples de la mise. */
export const JACKPOTS_WG: Record<JackpotWG, number> = { mini: 10, minor: 25, major: 100, grand: 1_000 };
export const ORDRE_JACKPOTS_WG: JackpotWG[] = ['grand', 'major', 'minor', 'mini'];
export type WagonWG = 'rubis' | 'or' | 'emeraude';
/** Le wagon de chaque pierre. */
export const WAGON_DE: Record<PierreWG, WagonWG> = { rubis: 'rubis', pepite: 'or', emeraude: 'emeraude' };
export const WAGONS_WG: WagonWG[] = ['rubis', 'or', 'emeraude'];

export interface CaseWG {
  s: SymboleWG;
  /** La valeur d'une pièce, en multiples de la mise. */
  valeur?: number;
}
/** [rouleau][rangée], rangée 0 en haut. */
export type GrilleWG = CaseWG[][];

/** Gains d'une voie pour 3, 4 et 5 rouleaux, en multiples de la mise (multipliés par le nombre de voies). */
export const GAINS_WG: Record<PayantWG, [number, number, number]> = {
  casquette: [0.34, 0.8, 2.7],
  lanterne: [0.27, 0.67, 2],
  montre: [0.2, 0.53, 1.36],
  valise: [0.17, 0.4, 1],
  a: [0.1, 0.2, 0.53],
  k: [0.1, 0.2, 0.53],
  q: [0.067, 0.17, 0.4],
  j: [0.067, 0.17, 0.4],
};
/** Les free games paient sur leur propre table (avant leur ×2), plus généreuse que celle du jeu de base. */
export const GAINS_GRATUITS_WG: Record<PayantWG, [number, number, number]> = {
  casquette: [0.7, 1.7, 5.6],
  lanterne: [0.56, 1.4, 4.2],
  montre: [0.42, 1.1, 2.8],
  valise: [0.35, 0.84, 2.1],
  a: [0.21, 0.42, 1.1],
  k: [0.21, 0.42, 1.1],
  q: [0.14, 0.35, 0.84],
  j: [0.14, 0.35, 0.84],
};

/** Poids de chaque symbole par rouleau (le joker ne tombe que sur les rouleaux 2 à 4 ; les pierres sont posées à part). */
type Tirable = Exclude<SymboleWG, PierreWG>;
const BASE: Record<Exclude<Tirable, 'joker'>, number> = { casquette: 3, lanterne: 4, montre: 5, valise: 6, a: 9, k: 9, q: 10, j: 10, piece: 2.6 };
export const POIDS_WG: Record<Tirable, number>[] = [0, 5, 5, 5, 0].map((joker) => ({ ...BASE, joker }));
/**
 * Les free games : ni pièce ni pierre ; cinq fois plus de jokers, les grands symboles deux fois plus fréquents et un
 * peu moins de cartes : un tour sur 8 fait un gros gain (10 fois la mise ou plus), contre 1 sur 40 avec les poids
 * d'avant (5 fois plus) ; tous les gains doublés.
 */
const GRATUITS: Record<Exclude<Tirable, 'joker'>, number> = { casquette: 6, lanterne: 8, montre: 10, valise: 12, a: 6.9, k: 6.9, q: 7.7, j: 7.7, piece: 0 };
export const POIDS_GRATUITS_WG: Record<Tirable, number>[] = [0, 10, 10, 10, 0].map((joker) => ({ ...GRATUITS, joker }));
export const TOURS_GRATUITS_WG = 10;
export const MULTI_GRATUITS_WG = 2;

/**
 * Les pierres : la chance qu'il en tombe une de chaque sorte à un tour, et combien il en faut en moyenne pour remplir
 * son wagon (chaque pierre le remplit d'un pas tiré au hasard, de 0,5 à 1,5 fois la moyenne).
 */
export const CHANCE_PIERRE: Record<PierreWG, number> = { rubis: 0.1, pepite: 0.058, emeraude: 0.042 };
/**
 * Un wagon peut payer avant d'être plein : à chaque tour, il explose quand même avec la chance
 * SURPRISE_WG.chance × (son remplissage)² (à partir d'un quart rempli). Plus il est rempli, plus c'est probable.
 */
export const SURPRISE_WG = { chance: 0.008, min: 0.25 };
export const PIERRES_POUR_REMPLIR: Record<WagonWG, number> = { rubis: 23, or: 15, emeraude: 15 };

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

/** Le bonus : la chance qu'une case libre reçoive une pièce, un billet ou une sacoche à chaque tour. */
export const CHANCE_PIECE_BONUS = 0.1;
export const CHANCE_BILLET = 0.0395;
export const CHANCE_SACOCHE = 0.004;
/** Le bonus : la chance qu'une case libre reçoive un tour en plus (+1 SPIN) ; le Contrôleur va le chercher. */
export const CHANCE_TOUR_BONUS = 0.005;
/** Le bonus ne dépasse pas ce nombre de tours. */
export const TOURS_MAX_BONUS_WG = 25;
export const SACOCHES: [JackpotWG, number][] = [
  ['mini', 72],
  ['minor', 24],
  ['major', 5],
  ['grand', 0.25],
];
/** Le choix des jackpots (wagon émeraude) : le jackpot gagné. */
export const JACKPOTS_CHOIX: [JackpotWG, number][] = [
  ['mini', 50],
  ['minor', 31],
  ['major', 17],
  ['grand', 2],
];
/**
 * Les pièces du bonus (en multiples de la mise) et leurs poids : plus lourdes que dans le jeu de base, car le Contrôleur
 * ne les encaisse qu'une fois (elles quittent la grille).
 */
export const VALEURS_PIECE_BONUS: [number, number][] = [
  [0.5, 20],
  [1, 24],
  [2, 20],
  [3, 13],
  [5, 10],
  [10, 6],
  [20, 2.5],
  [50, 0.4],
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

export function tirerGrilleWG(h: () => number, gratuit = false): GrilleWG {
  const g: GrilleWG = (gratuit ? POIDS_GRATUITS_WG : POIDS_WG).map((poids) =>
    Array.from({ length: RANGEES_WG }, () => {
      const s = tirer(Object.entries(poids) as [SymboleWG, number][], h);
      return s === 'piece' ? { s, valeur: tirer(VALEURS_PIECE_WG, h) } : { s };
    }),
  );
  if (gratuit) return g;
  // Les pierres : au plus une de chaque sorte, sur une case qui n'est ni une pièce ni une autre pierre.
  for (const p of PIERRES_WG) {
    if (h() >= CHANCE_PIERRE[p]) continue;
    const libres: [number, number][] = [];
    g.forEach((col, r) => col.forEach((c, k) => c.s !== 'piece' && !PIERRES_WG.includes(c.s as PierreWG) && libres.push([r, k])));
    if (!libres.length) continue;
    const [r, k] = libres[Math.floor(h() * libres.length)];
    g[r][k] = { s: p };
  }
  return g;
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
export function voiesWG(g: GrilleWG, mise: number, gains: Record<PayantWG, [number, number, number]> = GAINS_WG): VoieWG[] {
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
    if (r >= 3) out.push({ symbole: s, rouleaux: r, voies, gain: Math.round(gains[s][r - 3] * voies * mise), cases });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Le bonus du Contrôleur

/** Ce qui est posé sur une case du bonus : une pièce (elle reste) ou une sacoche (son jackpot, une fois). */
export type ObjetWG = { type: 'piece'; valeur: number } | { type: 'sacoche'; jackpot: JackpotWG };

/** Une place du Contrôleur : la case de son coin en haut à gauche. */
export interface PosWG {
  c: number;
  r: number;
}

/** Un arrêt du Contrôleur : ce qu'il encaisse dans son cadre et les billets qu'il y ramasse. */
export interface ArretWG {
  /** Le pas du chemin où il s'arrête (-1 : là où il était au début du tour). */
  pas: number;
  cles: string[];
  /** La somme des pièces (en multiples de la mise) et les jackpots des sacoches. */
  pieces: number;
  jackpots: JackpotWG[];
  /** Les billets ramassés à cet arrêt, et ceux de l'échelle après lui. */
  billets: string[];
  echelle: number;
  /** Les tours en plus (+1 SPIN) ramassés à cet arrêt, et le nombre de tours du bonus après lui. */
  plus: string[];
  tours: number;
}

export interface EtapeWG {
  /** Ce qui tombe à ce tour. Les billets et les tours en plus restent sur la grille jusqu'à ce que le Contrôleur passe les prendre. */
  nouvelles: { cle: string; objet: ObjetWG | { type: 'billet' } | { type: 'tour' } }[];
  /**
   * Le Contrôleur ne bouge que pour aller chercher les billets et les tours en plus tombés : il marche case par case
   * (en diagonale aussi), le plus proche d'abord ; sans rien à ramasser, il reste où il est. À chaque arrêt, il encaisse
   * tout ce qui est dans son cadre, qui quitte la grille.
   */
  chemin: PosWG[];
  arrets: ArretWG[];
  /** Sa place à la fin du tour et sa taille pendant le tour. */
  colonne: number;
  rangee: number;
  taille: number;
  /** Tout ce qu'il encaisse à ce tour. */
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
  /** Les objets posés au départ (« colonne-rangée »), et la place du Contrôleur au départ (au milieu). */
  depart: Record<string, ObjetWG>;
  debut: PosWG;
  etapes: EtapeWG[];
  /** Le total en multiples de la mise (plafonné). */
  total: number;
}

const cle = (c: number, r: number) => `${c}-${r}`;
const cr = (k: string) => k.split('-').map(Number) as [number, number];
const borne = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

/** Le bonus du Contrôleur, joué d'un bout à l'autre. `depart` : les pièces du tour qui l'a lancé (au moins 3 posées). */
export function jouerBonusWG(nbPieces: number, h: () => number, valeurs: number[] = []): BonusWG {
  const N = COTE_BONUS_WG;
  const cases: Record<string, ObjetWG> = {};
  const billetsGrille = new Set<string>();
  const plusGrille = new Set<string>();
  const toutes = Array.from({ length: N * N }, (_, i) => cle(i % N, Math.floor(i / N)));
  const libres = [...toutes];
  for (let i = 0; i < Math.max(3, Math.min(8, nbPieces)); i++) {
    const k = libres.splice(Math.floor(h() * libres.length), 1)[0];
    cases[k] = { type: 'piece', valeur: valeurs[i] ?? tirer(VALEURS_PIECE_BONUS, h) };
  }
  const depart = Object.fromEntries(Object.entries(cases).map(([k, o]) => [k, { ...o }]));
  const debut: PosWG = { c: Math.floor((N - TAILLES_WG[0]) / 2), r: Math.floor((N - TAILLES_WG[0]) / 2) };
  let pos = { ...debut };
  const etapes: EtapeWG[] = [];
  let tours = TOURS_BONUS_WG;
  let palier = 0;
  let billets = 0;
  let cumul = 0;
  for (let t = 0; t < tours; t++) {
    const taille = TAILLES_WG[palier];
    pos = { c: Math.min(pos.c, N - taille), r: Math.min(pos.r, N - taille) };
    const nouvelles: EtapeWG['nouvelles'] = [];
    for (const k of toutes) {
      if (cases[k] || billetsGrille.has(k) || plusGrille.has(k)) continue;
      const x = h();
      if (x < CHANCE_PIECE_BONUS) {
        const o: ObjetWG = { type: 'piece', valeur: tirer(VALEURS_PIECE_BONUS, h) };
        cases[k] = o;
        nouvelles.push({ cle: k, objet: { ...o } });
      } else if (x < CHANCE_PIECE_BONUS + CHANCE_BILLET) {
        // Plus de billet une fois au 5 × 5.
        if (palier < TAILLES_WG.length - 1) {
          billetsGrille.add(k);
          nouvelles.push({ cle: k, objet: { type: 'billet' } });
        }
      } else if (x < CHANCE_PIECE_BONUS + CHANCE_BILLET + CHANCE_SACOCHE) {
        const o: ObjetWG = { type: 'sacoche', jackpot: tirer(SACOCHES, h) };
        cases[k] = o;
        nouvelles.push({ cle: k, objet: { ...o } });
      } else if (x < CHANCE_PIECE_BONUS + CHANCE_BILLET + CHANCE_SACOCHE + CHANCE_TOUR_BONUS) {
        if (tours + plusGrille.size < TOURS_MAX_BONUS_WG) {
          plusGrille.add(k);
          nouvelles.push({ cle: k, objet: { type: 'tour' } });
        }
      }
    }
    // Le Contrôleur marche, s'arrête et encaisse son cadre.
    const chemin: PosWG[] = [];
    const arrets: ArretWG[] = [];
    const dans = (k: string) => {
      const [c, r] = cr(k);
      return c >= pos.c && c < pos.c + taille && r >= pos.r && r < pos.r + taille;
    };
    const distance = (k: string) => {
      const [c, r] = cr(k);
      return Math.max(0, pos.c - c, c - (pos.c + taille - 1), pos.r - r, r - (pos.r + taille - 1));
    };
    const aller = (k: string) => {
      const [c, r] = cr(k);
      const cible = { c: borne(borne(pos.c, c - taille + 1, c), 0, N - taille), r: borne(borne(pos.r, r - taille + 1, r), 0, N - taille) };
      while (pos.c !== cible.c || pos.r !== cible.r) {
        pos = { c: pos.c + Math.sign(cible.c - pos.c), r: pos.r + Math.sign(cible.r - pos.r) };
        chemin.push(pos);
      }
    };
    const arreter = () => {
      const a: ArretWG = { pas: chemin.length - 1, cles: [], pieces: 0, jackpots: [], billets: [], echelle: 0, plus: [], tours: 0 };
      for (const k of toutes) {
        if (!dans(k)) continue;
        if (billetsGrille.has(k)) {
          billetsGrille.delete(k);
          a.billets.push(k);
          billets++;
        }
        if (plusGrille.has(k)) {
          plusGrille.delete(k);
          a.plus.push(k);
          tours = Math.min(TOURS_MAX_BONUS_WG, tours + 1);
        }
        // Ce qu'il encaisse quitte la grille (pièces et sacoches).
        const o = cases[k];
        if (!o) continue;
        a.cles.push(k);
        if (o.type === 'piece') a.pieces += o.valeur;
        else a.jackpots.push(o.jackpot);
        delete cases[k];
      }
      a.pieces = Math.round(a.pieces * 100) / 100;
      a.echelle = Math.min(billets, BILLETS_PAR_PALIER * (TAILLES_WG.length - 1));
      a.tours = tours;
      arrets.push(a);
    };
    // Les billets et les tours en plus, le plus proche d'abord.
    while (billetsGrille.size || plusGrille.size) {
      const k = [...billetsGrille, ...plusGrille].sort((a, b) => distance(a) - distance(b))[0];
      aller(k);
      arreter();
    }
    // Rien à ramasser : il ne bouge pas, et encaisse ce qui est tombé dans son cadre.
    if (!arrets.length) arreter();
    const cles = arrets.flatMap((a) => a.cles);
    const pieces = Math.round(arrets.reduce((s, a) => s + a.pieces, 0) * 100) / 100;
    const jackpots = arrets.flatMap((a) => a.jackpots);
    cumul += pieces + jackpots.reduce((s, j) => s + JACKPOTS_WG[j], 0);
    // Tous les 3 billets, le Contrôleur grandit et gagne des tours (une fois par palier).
    while (palier < TAILLES_WG.length - 1 && billets >= BILLETS_PAR_PALIER * (palier + 1)) {
      tours = Math.min(TOURS_MAX_BONUS_WG, tours + TOURS_PALIER_WG[palier]);
      palier++;
    }
    if (palier >= TAILLES_WG.length - 1) billets = Math.min(billets, BILLETS_PAR_PALIER * palier);
    cumul = Math.round(cumul * 100) / 100;
    etapes.push({ nouvelles, chemin, arrets, colonne: pos.c, rangee: pos.r, taille, encaisse: { cles, pieces, jackpots }, billets, tailleApres: TAILLES_WG[palier], tours, cumul });
  }
  return { depart, debut, etapes, total: Math.min(GAIN_MAX_WG, cumul) };
}

// ---------------------------------------------------------------------------------------------------------------
// Le choix des jackpots (wagon émeraude)

export type SacocheChoix = JackpotWG | 'vide';
export interface ChoixWG {
  /** Ce que cachent les 12 sacoches, dans l'ordre où le joueur les ouvre (le jeu les montre là où il touche). */
  ordre: SacocheChoix[];
  /** Combien de sacoches il ouvre : jusqu'au 3e exemplaire du jackpot gagné. */
  ouvertes: number;
  jackpot: JackpotWG;
}
export const SACOCHES_CHOIX = 12;

/** 3 fois le jackpot gagné, 2 fois chacun des autres, une sacoche vide : le premier trouvé 3 fois est le gagné. */
export function jouerChoixWG(h: () => number): ChoixWG {
  // 12 sacoches : 3 de chaque jackpot (4 jackpots). L'ordre est mélangé jusqu'à ce que le jackpot tiré soit le premier
  // trouvé 3 fois (une chance sur 4 à chaque mélange) ; au pire, sa 3ᵉ sacoche passe juste avant la 3ᵉ d'un autre.
  const jackpot = tirer(JACKPOTS_CHOIX, h);
  const premierA3 = (o: SacocheChoix[]) => {
    const n: Partial<Record<SacocheChoix, number>> = {};
    for (let i = 0; i < o.length; i++) if ((n[o[i]] = (n[o[i]] ?? 0) + 1) === 3) return i;
    return o.length - 1;
  };
  let ordre: SacocheChoix[] = [];
  for (let essai = 0; essai < 64; essai++) {
    ordre = ORDRE_JACKPOTS_WG.flatMap((j) => [j, j, j]);
    for (let i = ordre.length - 1; i > 0; i--) {
      const k = Math.floor(h() * (i + 1));
      [ordre[i], ordre[k]] = [ordre[k], ordre[i]];
    }
    if (ordre[premierA3(ordre)] === jackpot) break;
  }
  const p = premierA3(ordre);
  if (ordre[p] !== jackpot) {
    // (très rare) la 3ᵉ sacoche du jackpot prend la place de la 3ᵉ de l'autre
    const q = ordre.lastIndexOf(jackpot);
    [ordre[p], ordre[q]] = [ordre[q], ordre[p]];
  }
  return { ordre, ouvertes: premierA3(ordre) + 1, jackpot };
}

// ---------------------------------------------------------------------------------------------------------------
// Un tour

/** Les wagons d'une mise : leur remplissage (0 à 1), rubis, or, émeraude. */
export type JaugesWG = [number, number, number];
export const JAUGES_VIDES: JaugesWG = [0, 0, 0];

export interface GratuitWG {
  grille: GrilleWG;
  voies: VoieWG[];
  /** Gains de voies doublés, en dollars. */
  gain: number;
}

export interface TourWG {
  grille: GrilleWG;
  voies: VoieWG[];
  /** Les pièces visibles (« rouleau-rangée ») et leur somme, en multiples de la mise. */
  pieces: { cles: string[]; valeur: number };
  /** Les pierres tombées (« rouleau-rangée ») et leur wagon. */
  pierres: { cle: string; wagon: WagonWG }[];
  /** Les wagons de la mise : avant le tour, une fois les pierres dedans (1 : plein), et après les explosions. */
  jauges: { avant: JaugesWG; pleins: JaugesWG; apres: JaugesWG };
  /** Les wagons qui explosent, dans l'ordre où leur jeu se joue. */
  explosent: WagonWG[];
  /** Les wagons qui explosent sans être pleins (surprise). */
  surprises: WagonWG[];
  gratuits: { tours: GratuitWG[]; gain: number } | null;
  bonus: BonusWG | null;
  choix: (ChoixWG & { gain: number }) | null;
  /** Le gain du bonus du Contrôleur en dollars. */
  gainBonus: number;
  /** Tout ce que le tour rapporte, en dollars. */
  gain: number;
}

const arrondi = (x: number) => Math.round(x * 10_000) / 10_000;

/**
 * Un tour. `forcer.bonus` : une pépite tombe et remplit d'un coup le wagon d'or (le bonus du Contrôleur offert).
 * `forcer.wagons` : la pierre de chacun de ces wagons tombe et le remplit d'un coup (les bonus offerts aux premiers tours).
 */
export function jouerWG(mise: number, h: () => number, jauges: JaugesWG = JAUGES_VIDES, forcer: { bonus?: boolean; wagons?: WagonWG[] } = {}): TourWG {
  const grille = tirerGrilleWG(h);
  const forces = new Set<WagonWG>([...(forcer.wagons ?? []), ...(forcer.bonus ? (['or'] as WagonWG[]) : [])]);
  for (const w of forces) {
    const pierre = PIERRES_WG.find((p) => WAGON_DE[p] === w)!;
    if (grille.flat().some((c) => c.s === pierre)) continue;
    const libres: [number, number][] = [];
    grille.forEach((col, r) => col.forEach((c, k) => c.s !== 'piece' && !PIERRES_WG.includes(c.s as PierreWG) && libres.push([r, k])));
    const [r, k] = libres[Math.floor(h() * libres.length)];
    grille[r][k] = { s: pierre };
  }
  const voies = voiesWG(grille, mise);
  const cles: string[] = [];
  const valeurs: number[] = [];
  const pierres: TourWG['pierres'] = [];
  grille.forEach((col, r) =>
    col.forEach((c, k) => {
      if (c.s === 'piece') {
        cles.push(`${r}-${k}`);
        valeurs.push(c.valeur ?? 0);
      } else if (PIERRES_WG.includes(c.s as PierreWG)) pierres.push({ cle: `${r}-${k}`, wagon: WAGON_DE[c.s as PierreWG] });
    }),
  );
  const valeur = Math.round(valeurs.reduce((s, v) => s + v, 0) * 100) / 100;
  // Les pierres remplissent leur wagon ; plein (1), il explose et repart de zéro.
  const avant = jauges.map((x) => Math.max(0, Math.min(0.999, x))) as JaugesWG;
  const pleins = [...avant] as JaugesWG;
  for (const p of pierres) {
    const i = WAGONS_WG.indexOf(p.wagon);
    const x = forces.has(p.wagon) ? 1 : arrondi(pleins[i] + (0.5 + h()) / PIERRES_POUR_REMPLIR[p.wagon]);
    pleins[i] = x >= 1 ? 1 : Math.min(0.999, x);
  }
  // Un wagon qui n'est pas plein peut exploser quand même (surprise).
  const surprises = WAGONS_WG.filter((_, i) => pleins[i] < 1 && pleins[i] >= SURPRISE_WG.min && h() < SURPRISE_WG.chance * pleins[i] * pleins[i]);
  const explosent = WAGONS_WG.filter((w, i) => pleins[i] >= 1 || surprises.includes(w));
  const apres = pleins.map((x, i) => (explosent.includes(WAGONS_WG[i]) ? 0 : x)) as JaugesWG;
  let gratuits: TourWG['gratuits'] = null;
  if (explosent.includes('rubis')) {
    const tours: GratuitWG[] = [];
    for (let i = 0; i < TOURS_GRATUITS_WG; i++) {
      const g = tirerGrilleWG(h, true);
      const v = voiesWG(g, mise, GAINS_GRATUITS_WG);
      tours.push({ grille: g, voies: v, gain: v.reduce((s, x) => s + x.gain, 0) * MULTI_GRATUITS_WG });
    }
    gratuits = { tours, gain: tours.reduce((s, t) => s + t.gain, 0) };
  }
  const bonus = explosent.includes('or') ? jouerBonusWG(cles.length, h, valeurs) : null;
  const c = explosent.includes('emeraude') ? jouerChoixWG(h) : null;
  const choix = c ? { ...c, gain: Math.round(JACKPOTS_WG[c.jackpot] * mise) } : null;
  const gainBonus = bonus ? Math.round(bonus.total * mise) : 0;
  const brut = voies.reduce((s, v) => s + v.gain, 0) + (gratuits?.gain ?? 0) + gainBonus + (choix?.gain ?? 0);
  return { grille, voies, pieces: { cles, valeur }, pierres, jauges: { avant, pleins, apres }, explosent, surprises, gratuits, bonus, choix, gainBonus, gain: Math.min(brut, GAIN_MAX_WG * mise) };
}
