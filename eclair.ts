/**
 * La Roulette Éclair du Baron : une roulette européenne en direct (un seul zéro, sans la partage), présentée par un
 * animateur, avec la foudre.
 *
 * - Toutes les mises de la roulette du salon (shared/rouletteCasino.ts), payées comme d'habitude, sauf le plein :
 *   29 contre 1 au lieu de 35.
 * - Quand les mises sont closes, la foudre frappe 1 à 5 numéros (jamais deux fois le même), chacun avec un
 *   multiplicateur de ×50 à ×1 000. Si la bille tombe sur un numéro foudroyé, les pleins de ce numéro sont payés au
 *   multiplicateur (×300 : 300 contre 1).
 * - Le retour au joueur est le même pour toutes les mises : 36/37 ≈ 97,3 % (vérifié par shared/eclair.test.ts).
 *
 * Le serveur (server/eclairCasino.ts) tire les éclairs et le numéro avec crypto.randomInt ; une seule manche à la
 * fois pour tout le salon, qui tourne tant qu'au moins un joueur la regarde.
 */
import { MISES_ROULETTE } from './rouletteCasino';

/** Un nombre au hasard dans [0, 1). */
export type HasardEclair = () => number;

/** Le plein payé hors foudre (29 contre 1). */
export const PAIEMENT_PLEIN_ECLAIR = 29;

/** Combien de numéros la foudre frappe, et avec quel poids (moyenne 2,35). */
export const NOMBRE_ECLAIRS: { n: number; poids: number }[] = [
  { n: 1, poids: 30 },
  { n: 2, poids: 30 },
  { n: 3, poids: 22 },
  { n: 4, poids: 11 },
  { n: 5, poids: 7 },
];

/** Les multiplicateurs de la foudre, avec leur poids (sur 100). Le ×1 000 est « la Foudre du Baron ». */
export const MULTIPLICATEURS_ECLAIR: { x: number; poids: number }[] = [
  { x: 50, poids: 40 },
  { x: 100, poids: 26 },
  { x: 150, poids: 14 },
  { x: 200, poids: 9 },
  { x: 250, poids: 4.5 },
  { x: 300, poids: 3 },
  { x: 400, poids: 1.8 },
  { x: 500, poids: 1.2 },
  { x: 1000, poids: 0.5 },
];
/** Le multiplicateur de la Foudre du Baron (l'animateur en fait toute une histoire). */
export const FOUDRE_DU_BARON = 1000;

export interface Eclair {
  /** Le numéro foudroyé (0 à 36). */
  n: number;
  /** Son multiplicateur (le plein est payé x contre 1). */
  x: number;
}

function piocher<T extends { poids: number }>(liste: T[], h: HasardEclair): T {
  const total = liste.reduce((s, e) => s + e.poids, 0);
  let r = h() * total;
  for (const e of liste) {
    r -= e.poids;
    if (r < 0) return e;
  }
  return liste[liste.length - 1];
}

/** La foudre de la manche : 1 à 5 numéros différents, chacun avec son multiplicateur. */
export function tirerEclairs(h: HasardEclair): Eclair[] {
  const n = piocher(NOMBRE_ECLAIRS, h).n;
  const tas = Array.from({ length: 37 }, (_, k) => k);
  const res: Eclair[] = [];
  for (let k = 0; k < n; k++) {
    const numero = tas.splice(Math.min(tas.length - 1, Math.floor(h() * tas.length)), 1)[0];
    res.push({ n: numero, x: piocher(MULTIPLICATEURS_ECLAIR, h).x });
  }
  return res;
}

/** Le gain pour 1 misé (la mise est rendue en plus) d'une mise de la Roulette Éclair, hors foudre. */
export function paiementEclair(cle: string): number | null {
  const m = MISES_ROULETTE.get(cle);
  if (!m) return null;
  return m.type === 'plein' ? PAIEMENT_PLEIN_ECLAIR : m.paiement;
}

/** Ce qui revient au joueur pour une mise (mise comprise) : 0 si elle perd. Pas de partage sur le zéro. */
export function retourEclair(cle: string, montant: number, sorti: number, eclairs: readonly Eclair[]): number {
  const m = MISES_ROULETTE.get(cle);
  if (!m || !m.numeros.includes(sorti)) return 0;
  if (m.type === 'plein') {
    const e = eclairs.find((x) => x.n === sorti);
    return montant * ((e ? e.x : PAIEMENT_PLEIN_ECLAIR) + 1);
  }
  return montant * (m.paiement + 1);
}

/** Le retour exact d'un plein (pour 1 misé), d'après les poids : ≈ 0,973. */
export function rtpPleinEclair(): number {
  const totalN = NOMBRE_ECLAIRS.reduce((s, e) => s + e.poids, 0);
  const moyenneN = NOMBRE_ECLAIRS.reduce((s, e) => s + e.n * e.poids, 0) / totalN;
  const totalX = MULTIPLICATEURS_ECLAIR.reduce((s, e) => s + e.poids, 0);
  const moyenneX = MULTIPLICATEURS_ECLAIR.reduce((s, e) => s + e.x * e.poids, 0) / totalX;
  // Le numéro sorti est foudroyé avec la probabilité (nombre d'éclairs) / 37.
  const p = moyenneN / 37;
  return ((1 - p) * (PAIEMENT_PLEIN_ECLAIR + 1) + p * (moyenneX + 1)) / 37;
}

// ---------------------------------------------------------------------------------------------------------------
// Le direct

export type PhaseEclair = 'mises' | 'foudre' | 'tour' | 'resultat';

/**
 * Les durées d'une manche (ms) : les mises, la foudre (une entrée, puis chaque éclair l'un après l'autre), la bille,
 * le résultat (plus long quand un numéro foudroyé sort).
 */
export const DUREES_ECLAIR = { mises: 18_000, foudreEntree: 1_600, parEclair: 1_150, foudreFin: 900, tour: 7_200, resultat: 6_000, resultatFoudre: 8_500 };
export const dureeFoudre = (nb: number, d: typeof DUREES_ECLAIR = DUREES_ECLAIR) => d.foudreEntree + nb * d.parEclair + d.foudreFin;

export interface JoueurEclair {
  nom: string;
  avatar: number;
  mise: number;
  /** Ce que la manche lui rend (0 s'il perd), une fois la bille tombée. */
  gain: number | null;
  /** Il a touché un numéro foudroyé : le multiplicateur. */
  foudre?: number;
  moi?: true;
}

export interface VueEclair {
  numero: number;
  phase: PhaseEclair;
  /** Temps restant de la phase et sa durée (ms). */
  reste: number | null;
  duree: number | null;
  /** La foudre de la manche (à partir de la phase « foudre »), dans l'ordre où elle frappe. */
  eclairs: Eclair[];
  /** Le numéro tiré (pendant que la bille tourne, puis au résultat). */
  tirage: number | null;
  /** Mes jetons, regroupés par mise. */
  mesJetons: { cle: string; montant: number }[];
  peutRefaire: boolean;
  bilan: { mise: number; gain: number; foudre?: number } | null;
  /** Les joueurs de la manche (moi, mes amis et les habitués du salon), les plus gros gains d'abord. */
  joueurs: JoueurEclair[];
  /** Les derniers numéros, du plus récent au plus ancien (x : sorti foudroyé). */
  historique: { n: number; x?: number }[];
  spectateurs: number;
  solde: number;
}

/** Les mises possibles des figurants : souvent des pleins (la foudre !), parfois une simple ou une douzaine. */
export const MISES_EXTERIEURES_ECLAIR = ['rouge', 'noir', 'pair', 'impair', 'manque', 'passe', 'douzaine-1', 'douzaine-2', 'douzaine-3'];
