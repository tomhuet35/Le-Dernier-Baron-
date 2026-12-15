/**
 * Le Keno du Baron (au Bar) : le joueur choisit de 1 à 10 numéros sur 80, puis la sphère du club en tire 20.
 * Le gain dépend du nombre de numéros choisis et du nombre de bons (la table de gains ci-dessous).
 *
 * - Boules d'or : 1 à 3 des 20 boules tirées sont dorées, chacune avec son multiplicateur (×2, ×3 ou ×5). Si un bon
 *   numéro tombe sur une boule d'or, le gain est multiplié par le plus fort de ces multiplicateurs.
 * - Frénésie : à chaque tirage payé, une chance sur 150 d'ouvrir 5 tirages offerts, avec les mêmes numéros et la même
 *   mise, multipliés par ×1, ×2, ×3, ×4 puis ×5.
 * - Grille parfaite : tous les numéros bons, sur une grille de 8 numéros ou plus, gagne en plus le jackpot commun
 *   (nourri par 1 % de chaque mise ; la part d'une mise est plafonnée à 25 000 fois la mise).
 *
 * Les tables sont réglées au calcul exact (rtpKeno) : chaque grille, de 1 à 10 numéros, rend environ 95 % des mises
 * (boules d'or et Frénésie comprises), plus le 1 % du jackpot qui revient aux joueurs.
 */

export type Hasard = (n: number) => number;

export const NUMEROS_KENO = 80;
export const TIRES_KENO = 20;
export const CHOIX_MAX_KENO = 10;
export const MISES_KENO = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000];

/** La table de gains : pour n numéros choisis, le multiplicateur de la mise selon le nombre de bons (mise rendue comprise). */
export const GAINS_KENO: Record<number, Record<number, number>> = {
  1: { 1: 3.05 },
  2: { 2: 11.4 },
  3: { 2: 1.5, 3: 31.5 },
  4: { 2: 1, 3: 4.8, 4: 67 },
  5: { 3: 1.5, 4: 12, 5: 455 },
  6: { 3: 1, 4: 4.6, 5: 46, 6: 1160 },
  7: { 3: 1, 4: 2, 5: 12, 6: 147, 7: 2540 },
  8: { 4: 2, 5: 6.4, 6: 51, 7: 520, 8: 8500 },
  9: { 4: 1, 5: 3.2, 6: 20, 7: 170, 8: 2100, 9: 8500 },
  10: { 0: 2, 5: 2.1, 6: 10, 7: 74, 8: 520, 9: 3700, 10: 10000 },
};
export const multiplicateurKeno = (choix: number, bons: number) => GAINS_KENO[choix]?.[bons] ?? 0;

/** Les boules d'or : combien (1, 2 ou 3, sur 100 : 50 / 35 / 15) et leurs multiplicateurs (×2, ×3, ×5 : 60 / 30 / 10). */
export const NB_OR_KENO: [number, number][] = [
  [1, 50],
  [2, 35],
  [3, 15],
];
export const MULT_OR_KENO: [number, number][] = [
  [2, 60],
  [3, 30],
  [5, 10],
];
/** La Frénésie : sa chance (sur 150 tirages payés), et les multiplicateurs des tirages offerts. */
export const CHANCE_FRENESIE = 150;
export const FRENESIE_KENO = [1, 2, 3, 4, 5];
/** Le jackpot « Grille parfaite » : la part de chaque mise, le pot de départ, la part maximale d'une mise. */
export const PART_JACKPOT_KENO = 0.01;
export const JACKPOT_KENO_DEPART = 50_000_000;
export const JACKPOT_KENO_MAX_X = 25_000;
export const CHOIX_JACKPOT_KENO = 8;
export const grilleParfaite = (choix: number, bons: number) => choix >= CHOIX_JACKPOT_KENO && bons === choix;
export const partJackpotKeno = (pot: number, mise: number) => Math.min(Math.floor(pot), Math.floor(mise * JACKPOT_KENO_MAX_X));

/** Une grille valable : 1 à 10 numéros différents, entiers de 1 à 80. */
export function grilleValide(x: unknown): x is number[] {
  if (!Array.isArray(x) || x.length < 1 || x.length > CHOIX_MAX_KENO) return false;
  if (!x.every((n) => Number.isInteger(n) && n >= 1 && n <= NUMEROS_KENO)) return false;
  return new Set(x).size === x.length;
}

const tirerPoids = (h: Hasard, t: [number, number][]) => {
  let r = h(100);
  for (const [v, p] of t) {
    if (r < p) return v;
    r -= p;
  }
  return t[t.length - 1][0];
};

/** Un tirage : les 20 boules (dans l'ordre de sortie), les boules d'or (numéro → multiplicateur). */
export interface TirageKeno {
  boules: number[];
  or: Record<number, number>;
}
export function tirerKeno(h: Hasard): TirageKeno {
  const urne = Array.from({ length: NUMEROS_KENO }, (_, i) => i + 1);
  const boules: number[] = [];
  for (let i = 0; i < TIRES_KENO; i++) {
    const k = i + h(NUMEROS_KENO - i);
    [urne[i], urne[k]] = [urne[k], urne[i]];
    boules.push(urne[i]);
  }
  const nb = tirerPoids(h, NB_OR_KENO);
  const places = Array.from({ length: TIRES_KENO }, (_, i) => i);
  const or: Record<number, number> = {};
  for (let i = 0; i < nb; i++) {
    const k = i + h(TIRES_KENO - i);
    [places[i], places[k]] = [places[k], places[i]];
    or[boules[places[i]]] = tirerPoids(h, MULT_OR_KENO);
  }
  return { boules, or };
}

/** Le résultat d'une grille sur un tirage : les bons numéros, le multiplicateur d'or, le multiplicateur total. */
export function resultatKeno(grille: number[], t: TirageKeno, bonusFrenesie = 1) {
  const sortis = new Set(t.boules);
  const bons = grille.filter((n) => sortis.has(n));
  const base = multiplicateurKeno(grille.length, bons.length);
  const or = base > 0 ? Math.max(1, ...bons.map((n) => t.or[n] ?? 1)) : 1;
  return { bons, base, or, x: base * or * bonusFrenesie };
}
/** Le gain d'une mise à ce multiplicateur, en dollars entiers. */
export const gainKeno = (mise: number, x: number) => Math.floor((mise * Math.round(x * 100)) / 100);

/** Un tirage joué, vu par le téléphone. */
export interface CoupKeno {
  boules: number[];
  or: Record<number, number>;
  bons: number[];
  /** Le multiplicateur de la table, celui de l'or, celui de la Frénésie (1 hors Frénésie). */
  base: number;
  multOr: number;
  frenesie: number;
  gain: number;
}
export interface ResultatKeno {
  mise: number;
  grille: number[];
  coups: CoupKeno[];
  /** Le jackpot gagné (0 sinon), et le gain total (tous les tirages, jackpot compris). */
  jackpot: number;
  total: number;
  /** La Frénésie s'est ouverte à ce tirage. */
  frenesie: boolean;
}

// ---------------------------------------------------------------------------------------------------------------
// Le calcul exact du retour (les tests vérifient chaque table)

const comb = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};
/** La chance d'avoir k bons sur n numéros choisis. */
export const chanceBons = (n: number, k: number) => (comb(n, k) * comb(NUMEROS_KENO - n, TIRES_KENO - k)) / comb(NUMEROS_KENO, TIRES_KENO);
/** L'espérance du multiplicateur d'or quand on a k bons. */
function esperanceOr(k: number): number {
  const total = MULT_OR_KENO.reduce((s, [, p]) => s + p, 0);
  const emax = (j: number) => {
    if (j === 0) return 1;
    let e = 0;
    for (const [v] of MULT_OR_KENO) {
      const le = MULT_OR_KENO.filter(([w]) => w <= v).reduce((s, [, p]) => s + p, 0) / total;
      const lt = MULT_OR_KENO.filter(([w]) => w < v).reduce((s, [, p]) => s + p, 0) / total;
      e += v * (le ** j - lt ** j);
    }
    return e;
  };
  let e = 0;
  for (const [g, pg] of NB_OR_KENO)
    for (let j = 0; j <= Math.min(g, k); j++) e += (pg / 100) * (comb(k, j) * comb(TIRES_KENO - k, g - j) / comb(TIRES_KENO, g)) * emax(j);
  return e;
}
/** Ce que rend en moyenne une grille de n numéros (boules d'or et Frénésie comprises, sans le jackpot). */
export function rtpKeno(n: number): number {
  let r = 0;
  for (const [k, m] of Object.entries(GAINS_KENO[n] ?? {})) r += m * chanceBons(n, Number(k)) * (Number(k) > 0 ? esperanceOr(Number(k)) : 1);
  return r * (1 + FRENESIE_KENO.reduce((s, x) => s + x, 0) / CHANCE_FRENESIE);
}
