/**
 * Le Grand Prix de Monaco 1929 : la configuration du jeu, à part du moteur (grandprix.ts) et de l'écran
 * (CasinoGrandPrix.tsx). Les gains, les poids des symboles, les hauteurs des rouleaux, les fonctions, la course, les
 * jackpots et les mises se règlent ici, sans réécrire le jeu.
 *
 * Toute modification se vérifie par la simulation (rtp-grandprix.ts et tests/grandprix.test.ts) : retour moyen visé
 * de 96 % environ, gain plafonné à GAIN_MAX_GP fois la mise. Les chiffres en commentaire viennent de la simulation.
 */

/** 6 rouleaux ; la tribune (une rangée de 4 cases) surmonte les rouleaux 2 à 5. */
export const ROULEAUX_GP = 6;
export const TRIBUNE_GP = 4;
/** Les rouleaux sous la tribune (index 1 à 4). */
export const SOUS_TRIBUNE_GP = [1, 2, 3, 4];

/** Les mises (en dollars fictifs). */
const TOUTES_LES_MISES = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000];
export const MISES_GP = TOUTES_LES_MISES;

/** Plafond de ce qu'un tour peut rapporter (bonus compris), en multiples de la mise. */
export const GAIN_MAX_GP = 10_000;

// ---------------------------------------------------------------------------------------------------------------
// Les symboles

/** Quatre symboles forts, puis cinq plaques émaillées. */
export const PAYANTS_GP = ['pilote', 'bolide', 'trophee', 'casque', 'a', 'r', 'd', 'v', 'dix'] as const;
export type PayantGP = (typeof PAYANTS_GP)[number];
export const FORTS_GP: PayantGP[] = ['pilote', 'bolide', 'trophee', 'casque'];
/** wild : le Baron au volant (tribune seulement) ; feu : les feux de départ (la course) ; cle : la clé (les stands). */
export type SymboleGP = PayantGP | 'wild' | 'feu' | 'cle';

/**
 * Le gain d'une combinaison de 3, 4, 5 et 6 rouleaux qui se suivent depuis la gauche, en multiples de la mise, POUR UNE
 * FAÇON de gagner : il est multiplié par le nombre de façons (le produit, rouleau par rouleau, des cases qui portent
 * le symbole ou le Baron au volant).
 */
export const GAINS_GP: Record<PayantGP, [number, number, number, number]> = {
  pilote: [0.5, 1.5, 4, 10],
  bolide: [0.4, 1, 3, 7.5],
  trophee: [0.3, 0.75, 2, 5],
  casque: [0.25, 0.6, 1.5, 4],
  a: [0.15, 0.3, 0.6, 1.5],
  r: [0.15, 0.3, 0.6, 1.5],
  d: [0.1, 0.2, 0.5, 1.2],
  v: [0.1, 0.2, 0.4, 1],
  dix: [0.1, 0.2, 0.4, 1],
};
/**
 * Un réglage d'ensemble des gains (la simulation l'ajuste pour viser le retour moyen). Simulation (rtp-grandprix.ts,
 * 14 millions de tours) : retour moyen ≈ 96 % — jeu de base 50 %, course 26 % (1 tour sur 550, 143 fois la mise en
 * moyenne), Pole Position 11 % (1 sur 165), jackpots 6 %, Stands 3 % (1 sur 310). Le Turbo passe 1 tour sur 29.
 */
export const ECHELLE_GAINS_GP = 0.169;

/**
 * La hauteur de chaque rouleau à chaque tour (avec ses poids) : de 2 à 7 cases pour les rouleaux 1 et 6, de 2 à 6 pour
 * les rouleaux 2 à 5 (la tribune en ajoute une : 3 à 7). Au plus 7 × 7 × 7 × 7 × 7 × 7 = 117 649 façons de gagner.
 */
export const HAUTEURS_BORDS_GP: [number, number][] = [[2, 10], [3, 22], [4, 26], [5, 21], [6, 13], [7, 8]];
export const HAUTEURS_MILIEU_GP: [number, number][] = [[2, 12], [3, 24], [4, 28], [5, 22], [6, 14]];
/** Pendant la course : les mêmes hauteurs (le multiplicateur fait le spectacle). */
export const HAUTEURS_BORDS_COURSE_GP: [number, number][] = [[2, 10], [3, 22], [4, 26], [5, 21], [6, 13], [7, 8]];
export const HAUTEURS_MILIEU_COURSE_GP: [number, number][] = [[2, 12], [3, 24], [4, 28], [5, 22], [6, 14]];

/** Le poids de chaque symbole dans une case des rouleaux (jeu de base). */
export const POIDS_BASE_GP: Record<PayantGP | 'feu' | 'cle', number> = { pilote: 4, bolide: 5, trophee: 6, casque: 7, a: 11, r: 11, d: 12, v: 12, dix: 12, feu: 1.75, cle: 0.9 };
/** Pendant la course : les mêmes symboles, pas de clés. */
export const POIDS_COURSE_GP: Record<PayantGP | 'feu' | 'cle', number> = { pilote: 4, bolide: 5, trophee: 6, casque: 7, a: 11, r: 11, d: 12, v: 12, dix: 12, feu: 1.6, cle: 0 };
/** La tribune : le Baron au volant y tombe (jamais de feux ni de clés). */
export const POIDS_TRIBUNE_GP: Record<PayantGP | 'wild', number> = { pilote: 4, bolide: 5, trophee: 5, casque: 7, a: 11, r: 11, d: 12, v: 12, dix: 12, wild: 6 };
export const POIDS_TRIBUNE_COURSE_GP: Record<PayantGP | 'wild', number> = { pilote: 4, bolide: 5, trophee: 5, casque: 7, a: 11, r: 11, d: 12, v: 12, dix: 12, wild: 6 };

// ---------------------------------------------------------------------------------------------------------------
// Les fonctions du jeu de base

/** Le Turbo : un bolide traverse l'écran et change un rouleau entier (tribune comprise) en un symbole fort. */
export const TURBO_GP = { chance: 0.035, poids: [['pilote', 15], ['bolide', 25], ['trophee', 30], ['casque', 30]] as [PayantGP, number][] };

/**
 * Les Stands : 3 clés ou plus (sur la grille finale, cascades comprises) ouvrent le mini-jeu des pneus. Trois pneus
 * cachent trois gains (multiples de la mise) ; le joueur en choisit un.
 */
export const STANDS_GP: Record<3 | 4 | 5, [number, number][]> = {
  3: [[5, 30], [8, 30], [10, 22], [15, 12], [20, 6]],
  4: [[10, 30], [15, 28], [20, 22], [30, 13], [50, 7]],
  5: [[20, 32], [30, 28], [50, 22], [75, 12], [100, 6]],
};

/** Le drapeau à damier : un par cascade enchaînée au jeu de base, à partir de la troisième cascade gagnante d'un tour ; à DRAPEAUX_GP, un tour « Pole Position » est offert. */
export const DRAPEAUX_GP = 40;
/** La Pole Position : tous les rouleaux à 7 cases (117 649 façons), et un multiplicateur qui part de ×1 et monte d'un cran à chaque cascade. */
export const MULTI_POLE_GP = 1;

// ---------------------------------------------------------------------------------------------------------------
// La course (les tours gratuits)

/** 4, 5, 6 feux de départ : le nombre de tours de circuit (tours gratuits). */
export const FEUX_GP: Record<4 | 5 | 6, number> = { 4: 10, 5: 12, 6: 15 };
/** 4 feux ou plus pendant la course : des tours en plus (jamais plus de TOURS_MAX_GP en tout). */
export const RELANCE_GP = 5;
export const TOURS_MAX_GP = 50;

export type RepereGP = 'sainteDevote' | 'casino' | 'tunnel' | 'chicane' | 'port' | 'arrivee';
/**
 * Le circuit : chaque cascade gagnante fait avancer le bolide d'une case. Les repères :
 * - Sainte-Dévote : +1 au multiplicateur ;
 * - le Casino : le multiplicateur double ;
 * - le Tunnel : 3 tours en plus ;
 * - la Chicane : un dépassement, de +1 à +5 au multiplicateur ;
 * - le Port : rien, la ligne droite ;
 * - l'Arrivée : la Coupe du Prince (un gain en multiples de la mise), puis un nouveau tour de circuit.
 */
export const CIRCUIT_GP: (RepereGP | null)[] = [null, null, 'sainteDevote', null, null, 'casino', null, null, 'tunnel', null, null, 'chicane', null, null, 'port', null, null, 'arrivee'];
export const DEPASSEMENT_GP: [number, number][] = [[1, 30], [2, 28], [3, 22], [4, 13], [5, 7]];
export const COUPE_GP: [number, number][] = [[10, 34], [15, 28], [20, 20], [30, 12], [50, 6]];
/** Le podium à la fin de la course (multiples de la mise) : 1re place si la Coupe a été gagnée, 2e passé la Chicane, 3e sinon. */
export const PODIUM_GP = { premier: 10, deuxieme: 5, troisieme: 2 };

// ---------------------------------------------------------------------------------------------------------------
// Les jackpots

export const JACKPOTS_LISTE_GP = ['bronze', 'argent', 'or', 'grandPrix'] as const;
export type JackpotGP = (typeof JACKPOTS_LISTE_GP)[number];
/** Les montants (multiples de la mise, jamais multipliés). */
export const JACKPOTS_GP: Record<JackpotGP, number> = { bronze: 20, argent: 50, or: 200, grandPrix: 1_000 };
/** Le Podium (bronze, argent, or) tombe au hasard pendant un tour de jeu de base, avec ces chances. */
export const CHANCES_PODIUM_GP: [JackpotGP, number][] = [['bronze', 1 / 1_500], ['argent', 1 / 8_000], ['or', 1 / 60_000]];
/** Le jackpot Grand Prix : la tribune remplie de 4 trophées (à n'importe quelle étape des cascades). */
