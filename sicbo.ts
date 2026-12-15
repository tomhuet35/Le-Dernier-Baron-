/**
 * Le Sic Bo du Baron : trois dés secoués sous une cloche de verre, en direct (une seule manche pour tout le salon).
 * On parie sur le total, les petits ou les grands, pair ou impair, un double, un triple, deux faces (le domino) ou une
 * face. Toutes les mises possibles sont listées une fois pour toutes : le téléphone n'envoie que la clé d'une mise
 * (« total-11 », « domino-2-5 »…), le serveur la retrouve ici et la paie.
 *
 * Petit, Grand, Pair et Impair perdent sur un triple (c'est l'avantage de la maison). Les gains sont donnés « contre 1 »
 * (la mise est rendue en plus) ; le retour au joueur de chaque mise est entre 87,5 % et 97,2 % (shared/sicbo.test.ts).
 */

export type Des = [number, number, number];
/** Un nombre au hasard dans [0, 1). */
export type HasardSicBo = () => number;

export type TypeMiseSicBo = 'petit' | 'grand' | 'pair' | 'impair' | 'total' | 'triple' | 'tripleAuChoix' | 'double' | 'domino' | 'face';

export interface MiseSicBo {
  cle: string;
  type: TypeMiseSicBo;
  /** Le total, la face, ou les deux faces du domino. */
  valeurs: number[];
  /** Le gain pour 1 misé (pour une face : sortie une fois ; voir PAIEMENT_FACE). */
  paiement: number;
}

/** Ce que paie chaque total (4 et 17, 5 et 16…), contre 1. */
export const PAIEMENT_TOTAL: Record<number, number> = { 4: 66, 5: 33, 6: 20, 7: 13, 8: 9, 9: 7, 10: 6, 11: 6, 12: 7, 13: 9, 14: 13, 15: 20, 16: 33, 17: 66 };
/** Une face : 1 contre 1 si elle sort une fois, 2 contre 1 deux fois, 10 contre 1 trois fois. */
export const PAIEMENT_FACE = [0, 1, 2, 10];
export const PAIEMENT_TRIPLE = 200;
export const PAIEMENT_TRIPLE_AU_CHOIX = 34;
export const PAIEMENT_DOUBLE = 12;
export const PAIEMENT_DOMINO = 6;

function construire(): Map<string, MiseSicBo> {
  const m = new Map<string, MiseSicBo>();
  const ajouter = (cle: string, type: TypeMiseSicBo, valeurs: number[], paiement: number) => m.set(cle, { cle, type, valeurs, paiement });
  ajouter('petit', 'petit', [], 1);
  ajouter('grand', 'grand', [], 1);
  ajouter('pair', 'pair', [], 1);
  ajouter('impair', 'impair', [], 1);
  for (let t = 4; t <= 17; t++) ajouter(`total-${t}`, 'total', [t], PAIEMENT_TOTAL[t]);
  ajouter('triple', 'tripleAuChoix', [], PAIEMENT_TRIPLE_AU_CHOIX);
  for (let f = 1; f <= 6; f++) ajouter(`triple-${f}`, 'triple', [f], PAIEMENT_TRIPLE);
  for (let f = 1; f <= 6; f++) ajouter(`double-${f}`, 'double', [f], PAIEMENT_DOUBLE);
  for (let a = 1; a <= 6; a++) for (let b = a + 1; b <= 6; b++) ajouter(`domino-${a}-${b}`, 'domino', [a, b], PAIEMENT_DOMINO);
  for (let f = 1; f <= 6; f++) ajouter(`face-${f}`, 'face', [f], 1);
  return m;
}

/** Toutes les mises possibles, par clé. */
export const MISES_SICBO = construire();

export const estTriple = (d: readonly number[]) => d[0] === d[1] && d[1] === d[2];
export const totalDes = (d: readonly number[]) => d[0] + d[1] + d[2];
const combien = (d: readonly number[], f: number) => d.filter((x) => x === f).length;

/** Le gain pour 1 misé d'une mise, pour ces dés (0 : la mise est perdue ; sinon la mise est rendue en plus). */
export function gainSicBo(cle: string, d: readonly number[]): number {
  const m = MISES_SICBO.get(cle);
  if (!m) return 0;
  const t = totalDes(d);
  const triple = estTriple(d);
  switch (m.type) {
    case 'petit':
      return !triple && t >= 4 && t <= 10 ? 1 : 0;
    case 'grand':
      return !triple && t >= 11 && t <= 17 ? 1 : 0;
    case 'pair':
      return !triple && t % 2 === 0 ? 1 : 0;
    case 'impair':
      return !triple && t % 2 === 1 ? 1 : 0;
    case 'total':
      return t === m.valeurs[0] ? m.paiement : 0;
    case 'tripleAuChoix':
      return triple ? m.paiement : 0;
    case 'triple':
      return triple && d[0] === m.valeurs[0] ? m.paiement : 0;
    case 'double':
      return combien(d, m.valeurs[0]) >= 2 ? m.paiement : 0;
    case 'domino':
      return combien(d, m.valeurs[0]) >= 1 && combien(d, m.valeurs[1]) >= 1 ? m.paiement : 0;
    case 'face':
      return PAIEMENT_FACE[combien(d, m.valeurs[0])];
  }
}

/** Ce qui revient au joueur pour une mise (mise comprise) : 0 si elle perd. */
export const retourSicBo = (cle: string, montant: number, d: readonly number[]) => {
  const g = gainSicBo(cle, d);
  return g > 0 ? Math.floor(montant * (g + 1)) : 0;
};

/** Le retour au joueur exact d'une mise (sur les 216 tirages possibles). */
export function rtpSicBo(cle: string): number {
  let s = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) s += retourSicBo(cle, 1, [a, b, c]);
  return s / 216;
}

/** Trois dés. */
export const lancerDes = (h: HasardSicBo): Des => [0, 0, 0].map(() => 1 + Math.min(5, Math.floor(h() * 6))) as Des;

/** Les mises gagnantes de ces dés (pour les allumer sur la table). */
export const misesGagnantes = (d: readonly number[]) => [...MISES_SICBO.keys()].filter((k) => gainSicBo(k, d) > 0);

// ---------------------------------------------------------------------------------------------------------------
// Le direct

export type PhaseSicBo = 'mises' | 'secousse' | 'resultat';
/** Les durées d'une manche (ms) : les mises, la cloche qui secoue les dés, le résultat. */
export const DUREES_SICBO = { mises: 16_000, secousse: 4_200, resultat: 7_000 };

export interface JoueurSicBo {
  nom: string;
  avatar: number;
  mise: number;
  /** Ce que la manche lui rend (0 s'il perd), une fois les dés sortis. */
  gain: number | null;
  moi?: true;
}

export interface VueSicBo {
  numero: number;
  phase: PhaseSicBo;
  reste: number | null;
  duree: number | null;
  /** Les dés (au résultat seulement). */
  des: Des | null;
  /** Mes jetons, regroupés par mise. */
  mesJetons: { cle: string; montant: number }[];
  peutRefaire: boolean;
  bilan: { mise: number; gain: number } | null;
  joueurs: JoueurSicBo[];
  /** Les derniers tirages, du plus récent au plus ancien. */
  historique: Des[];
  spectateurs: number;
  solde: number;
}

/** Les mises des habitués : surtout Petit/Grand, Pair/Impair, parfois un total, un domino ou un triple. */
export const MISES_HABITUES_SICBO = ['petit', 'grand', 'petit', 'grand', 'pair', 'impair', 'total-10', 'total-11', 'total-9', 'total-12', 'domino-1-2', 'domino-5-6', 'double-6', 'triple', 'face-6', 'face-1'];
