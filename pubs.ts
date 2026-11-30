/**
 * Les publicités facultatives (vidéos récompensées) : le joueur choisit de regarder une vidéo contre une récompense.
 * Jamais imposées, jamais au milieu d'une partie. Chaque emplacement a sa limite par jour (heure de Paris).
 *
 * - roue : retourner la roue du jour (une fois, après le tour gratuit) ;
 * - dollars : des dollars gratuits à la Boutique ;
 * - depannage : le dépannage du solde à sec, sans payer ses rubis ;
 * - semaine : doubler le cadeau du jour de la Semaine du Baron ;
 * - rubis : un rubis (les rubis ne viennent jamais du jeu, mais une vidéo n'est pas un jeu).
 *
 * Tant qu'aucune régie n'est branchée, le client montre une fausse vidéo ; le serveur exige qu'elle ait duré
 * DUREE_PUB_MS entre le début et la fin, et ne verse la récompense qu'à la fin.
 */
export const TYPES_PUB = ['roue', 'dollars', 'depannage', 'semaine', 'rubis'] as const;
export type TypePub = (typeof TYPES_PUB)[number];
export const estTypePub = (x: unknown): x is TypePub => TYPES_PUB.includes(x as TypePub);

/** Vidéos par jour, par emplacement. */
export const LIMITES_PUB: Record<TypePub, number> = { roue: 1, dollars: 3, depannage: 1, semaine: 1, rubis: 3 };
/** Durée de la vidéo (la fausse vidéo, et le minimum exigé par le serveur, à une seconde près). */
export const DUREE_PUB_MS = 15_000;
/** Une vidéo « dollars gratuits » : environ 4 % de la Liasse à 0,99 € (350 M $) ; 3 par jour, 45 M $ au plus. */
export const DOLLARS_PUB = 15_000_000;
export const RUBIS_PUB = 1;

/** Les vidéos vues aujourd'hui (remis à zéro chaque jour). */
export interface EtatPubs {
  jour: string;
  vus: Partial<Record<TypePub, number>>;
}
export const pubsVides = (): EtatPubs => ({ jour: '', vus: {} });

export function normaliserPubs(v: unknown): EtatPubs {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const vus: Partial<Record<TypePub, number>> = {};
  const brut = (o.vus && typeof o.vus === 'object' ? o.vus : {}) as Record<string, unknown>;
  for (const t of TYPES_PUB) {
    const n = Number(brut[t]);
    if (Number.isInteger(n) && n > 0) vus[t] = Math.min(n, LIMITES_PUB[t]);
  }
  return { jour: typeof o.jour === 'string' ? o.jour.slice(0, 20) : '', vus };
}

/** Les vidéos encore possibles aujourd'hui, par emplacement. */
export function pubsRestantes(e: EtatPubs, jour: string): Record<TypePub, number> {
  const r = {} as Record<TypePub, number>;
  for (const t of TYPES_PUB) r[t] = Math.max(0, LIMITES_PUB[t] - (e.jour === jour ? (e.vus[t] ?? 0) : 0));
  return r;
}

/** Compte une vidéo vue (remet le compteur à zéro si le jour a changé). */
export function compterPub(e: EtatPubs, type: TypePub, jour: string): EtatPubs {
  const vus = e.jour === jour ? { ...e.vus } : {};
  vus[type] = (vus[type] ?? 0) + 1;
  return { jour, vus };
}
