/**
 * Le Duel du Baron (le Dragon Tiger des casinos) : une carte pour le Dragon, une carte pour le Tigre, la plus haute
 * gagne. L'As est la plus petite carte, le Roi la plus grande ; les couleurs ne comptent pas (sauf pour l'égalité
 * assortie). En direct, une manche toutes les douze secondes environ, tirée d'un sabot de 8 jeux mélangé par le serveur.
 *
 * Mises : le Dragon ou le Tigre (1:1 ; sur une égalité, la moitié de la mise est rendue), l'Égalité (11:1), l'Égalité
 * assortie (même rang et même couleur, 50:1), et pour chaque côté Grand (8 à Roi) ou Petit (As à 6), 1:1, perdus sur un 7.
 * Les cartes sont des nombres de 0 à 51, comme au blackjack (shared/blackjack.ts : rangCarte, couleurCarte).
 */

export type CoteDuel = 'dragon' | 'tigre';
export type IssueDuel = CoteDuel | 'egalite';
export type CleDuel = 'dragon' | 'tigre' | 'egalite' | 'assortie' | 'dragon-grand' | 'dragon-petit' | 'tigre-grand' | 'tigre-petit';
export const CLES_DUEL: CleDuel[] = ['dragon', 'tigre', 'egalite', 'assortie', 'dragon-grand', 'dragon-petit', 'tigre-grand', 'tigre-petit'];
export const PAIEMENTS_DUEL: Record<CleDuel, number> = { dragon: 1, tigre: 1, egalite: 11, assortie: 50, 'dragon-grand': 1, 'dragon-petit': 1, 'tigre-grand': 1, 'tigre-petit': 1 };

export const JEUX_SABOT_DUEL = 8;
/** On remélange le sabot quand il reste moins de cartes que cela (la carte de coupe). */
export const COUPE_DUEL = 60;

export const rangDuel = (c: number) => (c % 13) + 1;
export const couleurDuel = (c: number) => Math.floor(c / 13) % 4;

export interface CartesDuel {
  dragon: number;
  tigre: number;
}

export function issueDuel(c: CartesDuel): IssueDuel {
  const d = rangDuel(c.dragon);
  const t = rangDuel(c.tigre);
  return d > t ? 'dragon' : t > d ? 'tigre' : 'egalite';
}

/** Ce qui revient au joueur pour une mise (mise comprise) : 0 si elle perd. */
export function retourDuel(cle: string, montant: number, c: CartesDuel): number {
  const issue = issueDuel(c);
  switch (cle as CleDuel) {
    case 'dragon':
    case 'tigre':
      return issue === cle ? montant * 2 : issue === 'egalite' ? Math.floor(montant / 2) : 0;
    case 'egalite':
      return issue === 'egalite' ? montant * (PAIEMENTS_DUEL.egalite + 1) : 0;
    case 'assortie':
      return issue === 'egalite' && couleurDuel(c.dragon) === couleurDuel(c.tigre) ? montant * (PAIEMENTS_DUEL.assortie + 1) : 0;
    case 'dragon-grand':
    case 'dragon-petit':
    case 'tigre-grand':
    case 'tigre-petit': {
      const [cote, taille] = cle.split('-') as [CoteDuel, 'grand' | 'petit'];
      const r = rangDuel(c[cote]);
      if (r === 7) return 0;
      return (taille === 'grand') === r > 7 ? montant * 2 : 0;
    }
    default:
      return 0;
  }
}

/** Le retour au joueur exact d'une mise, sur un sabot plein (deux cartes tirées sans remise). */
export function rtpDuel(cle: CleDuel): number {
  const n = 52 * JEUX_SABOT_DUEL;
  let s = 0;
  // Chaque carte (rang, couleur) existe JEUX_SABOT_DUEL fois.
  for (let a = 0; a < 52; a++)
    for (let b = 0; b < 52; b++) {
      const p = (JEUX_SABOT_DUEL / n) * ((a === b ? JEUX_SABOT_DUEL - 1 : JEUX_SABOT_DUEL) / (n - 1));
      s += p * retourDuel(cle, 1, { dragon: a, tigre: b });
    }
  return s;
}

/** Un sabot neuf, mélangé (Fisher-Yates). `hasard(n)` rend un entier dans [0, n). */
export function nouveauSabot(hasard: (n: number) => number): number[] {
  const s: number[] = [];
  for (let j = 0; j < JEUX_SABOT_DUEL; j++) for (let c = 0; c < 52; c++) s.push(c);
  for (let i = s.length - 1; i > 0; i--) {
    const k = hasard(i + 1);
    [s[i], s[k]] = [s[k], s[i]];
  }
  return s;
}

/** Les mises gagnantes d'un tirage (pour les allumer sur la table). */
export const misesGagnantesDuel = (c: CartesDuel) => CLES_DUEL.filter((k) => retourDuel(k, 2, c) > 2);

// ---------------------------------------------------------------------------------------------------------------
// Le direct

export type PhaseDuel = 'mises' | 'tirage' | 'resultat';
/** Les durées d'une manche (ms). Pendant le tirage, la carte du Dragon se retourne d'abord, puis celle du Tigre. */
export const DUREES_DUEL = { mises: 8_000, tirage: 3_400, resultat: 3_600, carteDragon: 900, carteTigre: 2_100 };

export interface JoueurDuel {
  nom: string;
  avatar: number;
  mise: number;
  gain: number | null;
  moi?: true;
}

export interface VueDuel {
  numero: number;
  phase: PhaseDuel;
  reste: number | null;
  duree: number | null;
  /** Les deux cartes (à partir du tirage). */
  cartes: CartesDuel | null;
  mesJetons: { cle: string; montant: number }[];
  peutRefaire: boolean;
  bilan: { mise: number; gain: number } | null;
  joueurs: JoueurDuel[];
  /** Les dernières issues, de la plus ancienne à la plus récente (le tableau des tendances). */
  historique: IssueDuel[];
  /** Les cartes qui restent dans le sabot. */
  restantes: number;
  /** Les parts du salon sur chaque côté (pourcentage des mises), pendant les mises. */
  parts: { dragon: number; tigre: number; egalite: number };
  spectateurs: number;
  solde: number;
}

/** Les mises des habitués : le Dragon et le Tigre surtout, parfois l'égalité ou un Grand/Petit. */
export const MISES_HABITUES_DUEL: CleDuel[] = ['dragon', 'tigre', 'dragon', 'tigre', 'dragon', 'tigre', 'egalite', 'dragon-grand', 'tigre-petit', 'tigre-grand', 'dragon-petit'];
