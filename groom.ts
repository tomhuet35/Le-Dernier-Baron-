/**
 * Le Groom du Baron's Fortune : le petit boulot des joueurs à sec.
 *
 * Des pourboires (pièces, billets, jetons) tombent du balcon ; le groom les rattrape sur son plateau et évite les coupes
 * de champagne (3 coupes brisées : la partie s'arrête). Ouvert seulement sous le seuil du dépannage, 5 parties par jour,
 * une pause entre deux parties, et une partie parfaite ne rapporte qu'un quart du dépannage : de quoi se relancer,
 * jamais de quoi s'enrichir. Pas d'XP, pas de rubis, pas de contrats.
 *
 * Le serveur tire la pluie de la partie (instants, places, objets) et compte lui-même les points de ce que le joueur dit
 * avoir rattrapé : un objet n'est compté que s'il existe, n'est pas une coupe, et a eu le temps de tomber.
 */

export type ObjetGroom = 'piece' | 'billet' | 'jeton' | 'diamant' | 'coupe';

/** Un objet qui tombe : son numéro, quand il part du balcon (ms depuis le début), où (0 à 1 de la largeur), sa durée de chute (ms). */
export interface ChuteGroom {
  id: number;
  t: number;
  x: number;
  objet: ObjetGroom;
  d: number;
}

export const GROOM = {
  /** Durée d'une partie (ms). */
  duree: 40_000,
  /** Coupes brisées avant la fin. */
  vies: 3,
  /** Parties par jour, et pause entre deux parties (ms). */
  partiesJour: 5,
  pause: 120_000,
  /** Une partie parfaite (ou presque : la cible en part des points possibles) rapporte cette part du dépannage. */
  part: 0.25,
  cible: 0.6,
  /** Ce qu'une partie commencée garde de validité (ms) : passé ce délai, elle ne paie plus. */
  validite: 90_000,
} as const;

export const POINTS_GROOM: Record<Exclude<ObjetGroom, 'coupe'>, number> = { piece: 1, billet: 3, jeton: 5, diamant: 12 };

/** La pluie d'une partie : plus serrée, plus rapide et plus traîtresse (plus de coupes) au fil des 40 secondes. */
export function tirerChutesGroom(h: () => number): ChuteGroom[] {
  const chutes: ChuteGroom[] = [];
  let t = 700;
  let id = 0;
  let xAvant = 0.5;
  while (true) {
    const p = Math.min(1, t / GROOM.duree);
    const d = Math.round(2700 - 1000 * p + 200 * (h() - 0.5));
    if (t + d > GROOM.duree - 300) break;
    const r = h();
    const coupe = r < 0.1 + 0.2 * p;
    const s = h();
    const objet: ObjetGroom = coupe ? 'coupe' : s < 0.52 ? 'piece' : s < 0.78 ? 'billet' : s < 0.95 ? 'jeton' : 'diamant';
    // Pas deux objets l'un sur l'autre : un écart d'au moins 0,12 avec le précédent.
    let x = 0.08 + 0.84 * h();
    if (Math.abs(x - xAvant) < 0.12) x = x < 0.5 ? Math.min(0.92, x + 0.3) : Math.max(0.08, x - 0.3);
    xAvant = x;
    chutes.push({ id: id++, t: Math.round(t), x: Math.round(x * 1000) / 1000, objet, d });
    t += 900 - 480 * p + 160 * (h() - 0.5);
  }
  return chutes;
}

/** Les points possibles d'une partie (tous les pourboires rattrapés). */
export const pointsPossibles = (chutes: ChuteGroom[]) => chutes.reduce((s, c) => s + (c.objet === 'coupe' ? 0 : POINTS_GROOM[c.objet]), 0);

/**
 * Les points d'une partie, comptés par le serveur : les pourboires dits rattrapés (une fois chacun), arrivés en bas avant
 * la fin réelle de la partie (`ecoule` ms depuis son début, avec une marge) et avant la 3e coupe brisée.
 */
export function compterGroom(chutes: ChuteGroom[], attrapes: unknown, brisees: unknown, ecoule: number): { points: number; coupes: number } {
  const parId = new Map(chutes.map((c) => [c.id, c]));
  const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x)))] : []);
  const arrivee = (c: ChuteGroom) => c.t + c.d;
  const coupes = ids(brisees)
    .map((i) => parId.get(i))
    .filter((c): c is ChuteGroom => !!c && c.objet === 'coupe')
    .sort((a, b) => arrivee(a) - arrivee(b));
  const fin = Math.min(ecoule + 1500, GROOM.duree, coupes.length >= GROOM.vies ? arrivee(coupes[GROOM.vies - 1]) : Infinity);
  let points = 0;
  for (const i of ids(attrapes)) {
    const c = parId.get(i);
    if (!c || c.objet === 'coupe' || arrivee(c) > fin) continue;
    points += POINTS_GROOM[c.objet];
  }
  return { points, coupes: Math.min(GROOM.vies, coupes.length) };
}

/** Le pourboire d'une partie, en dollars (arrondi au millier) : sa part du plafond, plafonnée à une partie parfaite. */
export function gainGroom(points: number, possibles: number, gainMax: number): number {
  const part = Math.min(1, points / Math.max(1, possibles * GROOM.cible));
  return Math.round((gainMax * part) / 1000) * 1000;
}
