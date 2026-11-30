/**
 * La Roue de luxe (Boutique) : un tour se paie en rubis. Chaque case vaut au moins ce qu'a coûté le tour (30 rubis,
 * environ 1,50 € ; 20 rubis valent 0,99 €, comme 350 M $). Les probabilités sont affichées au joueur.
 * Jamais de rubis à gagner (règle du salon : les rubis ne viennent jamais du jeu).
 */
export const PRIX_ROUE_LUXE = 30;

export type CaseLuxe = { type: 'dollars'; dollars: number; poids: number } | { type: 'tenue'; poids: number };

/** Les 8 cases, dans l'ordre de la roue (sens des aiguilles d'une montre, depuis le haut). Poids sur 1 000. */
export const CASES_LUXE: CaseLuxe[] = [
  { type: 'dollars', dollars: 25_000_000_000, poids: 5 },
  { type: 'dollars', dollars: 750_000_000, poids: 250 },
  { type: 'dollars', dollars: 1_000_000_000, poids: 140 },
  { type: 'tenue', poids: 40 },
  { type: 'dollars', dollars: 500_000_000, poids: 450 },
  { type: 'dollars', dollars: 2_000_000_000, poids: 80 },
  { type: 'dollars', dollars: 10_000_000_000, poids: 10 },
  { type: 'dollars', dollars: 5_000_000_000, poids: 25 },
];
export const POIDS_TOTAL_LUXE = CASES_LUXE.reduce((s, c) => s + c.poids, 0);

/** Les tenues de prestige qu'offre la case « Tenue » ; si on les a toutes, la case paie TENUE_REPLI_LUXE. */
export const TENUES_LUXE = [17, 18, 19, 20];
export const TENUE_REPLI_LUXE = 2_000_000_000;

/** Tire une case : hasard entier dans [0, POIDS_TOTAL_LUXE). */
export function tirerCaseLuxe(tirage: number): number {
  let t = ((Math.floor(tirage) % POIDS_TOTAL_LUXE) + POIDS_TOTAL_LUXE) % POIDS_TOTAL_LUXE;
  for (let i = 0; i < CASES_LUXE.length; i++) {
    if (t < CASES_LUXE[i].poids) return i;
    t -= CASES_LUXE[i].poids;
  }
  return CASES_LUXE.length - 1;
}

/** Le lot d'une case : la tenue offerte (une tenue de prestige pas encore portée), ou des dollars. */
export function lotLuxe(i: number, tenuesPossedees: readonly number[], tirageTenue: number): { dollars: number; tenue: number | null } {
  const c = CASES_LUXE[i];
  if (c.type === 'dollars') return { dollars: c.dollars, tenue: null };
  const libres = TENUES_LUXE.filter((n) => !tenuesPossedees.includes(n));
  if (!libres.length) return { dollars: TENUE_REPLI_LUXE, tenue: null };
  return { dollars: 0, tenue: libres[Math.abs(Math.floor(tirageTenue)) % libres.length] };
}

/** Probabilité d'une case, en pourcentage (pour l'affichage). */
export const chanceLuxe = (i: number) => (CASES_LUXE[i].poids * 100) / POIDS_TOTAL_LUXE;
