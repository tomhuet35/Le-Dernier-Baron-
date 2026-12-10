/**
 * The Smuggler's Fortune : la configuration du jeu, à part du moteur (contrebande.ts) et de l'écran
 * (CasinoContrebande.tsx). Les gains, les poids des symboles, les lignes, les bonus, les multiplicateurs, les jackpots et
 * les mises se règlent ici, sans réécrire le jeu.
 *
 * Toute modification se vérifie par la simulation (tests/contrebande.test.ts et contrebandeSimulation.ts) : retour
 * moyen visé de 96 % à 96,5 %, gain plafonné à 5 000 fois la mise. Les valeurs ci-dessous sont celles que la simulation
 * a validées ; les chiffres en commentaire viennent d'elle.
 */

export const ROULEAUX_SF = 5;
export const RANGEES_SF = 3;

/** Les 20 lignes fixes : la rangée (0 en haut, 2 en bas) de chaque rouleau, de gauche à droite. */
export const LIGNES_SF: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 0, 2, 0, 0],
  [2, 2, 0, 2, 2],
  [0, 2, 2, 2, 0],
];
export const NB_LIGNES_SF = LIGNES_SF.length;

/** Les mises du casino (en dollars fictifs), de la mise minimale à la mise maximale réglées ici. */
export const MISE_MIN_SF = 1_000;
export const MISE_MAX_SF = 10_000_000_000;
const TOUTES_LES_MISES = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000];
export const MISES_SF = TOUTES_LES_MISES.filter((m) => m >= MISE_MIN_SF && m <= MISE_MAX_SF);

/** Plafond de ce qu'un tour peut rapporter, bonus compris, en multiples de la mise. */
export const GAIN_MAX_SF = 5_000;

// ---------------------------------------------------------------------------------------------------------------
// Les symboles

/** Les quatre personnages (symboles premium), puis les cinq marchandises. */
export const PAYANTS_SF = ['baron', 'duchesse', 'docker', 'inspecteur', 'bijoux', 'automobile', 'montre', 'caisse', 'bouteille'] as const;
export type PayantSF = (typeof PAYANTS_SF)[number];
/** Les jetons de bonus : 3 jetons du même bonus (ou plus), n'importe où, le déclenchent. */
export const JETONS_SF = ['convoi', 'braquage', 'descente'] as const;
export type JetonSF = (typeof JETONS_SF)[number];
/** wild : le Médaillon du Baron ; scatter : le Manifeste secret. */
export type SymboleSF = PayantSF | 'wild' | 'scatter' | JetonSF;

/**
 * Le gain d'une ligne pour 3, 4 et 5 symboles identiques qui se suivent depuis le rouleau de gauche, en multiples de la
 * mise par ligne (la mise ÷ 20).
 */
export const GAINS_SF: Record<PayantSF, [number, number, number]> = {
  baron: [50, 250, 1200],
  duchesse: [40, 160, 700],
  docker: [30, 120, 450],
  inspecteur: [30, 100, 350],
  bijoux: [20, 60, 250],
  automobile: [15, 50, 180],
  montre: [12, 40, 150],
  caisse: [10, 30, 100],
  bouteille: [10, 30, 100],
};

/** Les Manifestes (scatters) : 3, 4 ou 5 n'importe où paient (multiples de la mise totale) et donnent des Free Spins. */
export const SCATTER_SF = { gains: [2, 10, 50] as [number, number, number], tours: [10, 12, 15] as [number, number, number] };

/**
 * Le jeu de base : le poids de chaque symbole dans une case, rouleau par rouleau (le Médaillon ne tombe que sur les
 * rouleaux 2 à 5 : une ligne commence toujours par un vrai symbole).
 */
const BASE: Record<PayantSF, number> = { baron: 4, duchesse: 5, docker: 6, inspecteur: 6, bijoux: 9, automobile: 10, montre: 11, caisse: 12, bouteille: 12 };
export const POIDS_BASE_SF: Record<PayantSF | 'wild', number>[] = [0, 4, 4, 4, 4].map((wild) => ({ ...BASE, wild }));
/** La chance qu'un rouleau montre un Manifeste (au plus un par rouleau). */
export const CHANCE_SCATTER_SF = 0.082;
/** La chance qu'un rouleau montre un jeton de chaque bonus (au plus un jeton par rouleau, jamais sur le Manifeste). */
export const CHANCE_JETONS_SF: Record<JetonSF, number> = { convoi: 0.088, braquage: 0.074, descente: 0.078 };

// ---------------------------------------------------------------------------------------------------------------
// Free Spins

/**
 * Les Free Spins : plus de personnages, plus de bouteilles (elles laissent leur place aux grands symboles), aucun jeton de
 * bonus ; les Médaillons sont plus rares qu'au jeu de base, car chacun fait monter le multiplicateur.
 */
const GRATUITS: Record<PayantSF, number> = { baron: 6, duchesse: 7, docker: 8, inspecteur: 8, bijoux: 10, automobile: 10, montre: 10, caisse: 8, bouteille: 0 };
export const POIDS_GRATUITS_SF: Record<PayantSF | 'wild', number>[] = [0, 0.4, 0.4, 0.4, 0.4].map((wild) => ({ ...GRATUITS, wild }));
export const CHANCE_SCATTER_GRATUITS_SF = 0.06;
/** 3 Manifestes ou plus pendant les Free Spins : des tours en plus (jamais plus de TOURS_GRATUITS_MAX_SF en tout). */
export const RELANCE_GRATUITS_SF = 5;
export const TOURS_GRATUITS_MAX_SF = 50;
/**
 * Le multiplicateur des Free Spins : chaque Médaillon (Wild) qui tombe le fait monter d'un cran, avant le calcul des
 * gains du tour ; il ne redescend pas avant la fin des Free Spins. Il multiplie les gains des lignes (pas les Manifestes).
 */
export const MULTIS_GRATUITS_SF = [1, 2, 3, 5, 10, 20];
/**
 * La Livraison du Baron (événement des Free Spins) : sa voiture traverse l'écran et dépose des Médaillons sur les
 * rouleaux 2 à 5. Elle ouvre toujours les Free Spins (premier tour, `ouverture`), puis peut revenir à chaque tour
 * (`chance`). Le nombre de Médaillons déposés, avec leurs poids.
 */
export const LIVRAISON_SF = { chance: 0.02, ouverture: true, wilds: [[1, 60], [2, 30], [3, 10]] as [number, number][] };

// ---------------------------------------------------------------------------------------------------------------
// Bonus 1 : le Convoi clandestin

/**
 * Autant de voitures que de jetons (3, 4 ou 5). Chacune transporte une cargaison avec son multiplicateur ; elle arrive à
 * l'entrepôt (chance `arrivee`) ou se fait arrêter en route. Gain = la mise × la somme des multiplicateurs des voitures
 * arrivées ; si toutes arrivent (convoi complet), le gain est doublé.
 */
export const CONVOI_SF = {
  multis: [[2, 40], [3, 30], [5, 20], [10, 10]] as [number, number][],
  arrivee: 0.81,
  complet: 2,
};
export const COULEURS_CONVOI_SF = ['noire', 'bordeaux', 'verte'] as const;
export type CouleurConvoiSF = (typeof COULEURS_CONVOI_SF)[number];

// ---------------------------------------------------------------------------------------------------------------
// Bonus 2 : le Braquage du port

/**
 * 9 caisses fermées (3 × 3). Le joueur en ouvre autant que de jetons (3, 4 ou 5) ; une caisse « +1 CHOIX » (le bonus
 * supplémentaire) en donne une de plus. Ce que cachent les 9 caisses :
 * - 4 gains immédiats (multiples de la mise, tirés dans `gains`) ;
 * - 2 multiplicateurs (tirés dans `multis`) : ceux trouvés s'additionnent (×2 et ×3 font ×5 ; ×1 si aucun) et
 *   multiplient la somme des gains immédiats à la fin ;
 * - 1 caisse +1 CHOIX ;
 * - 1 caisse vide ;
 * - 1 caisse rare (chance `rare`, sinon une deuxième caisse vide) : un jackpot (jamais multiplié).
 */
export const BRAQUAGE_SF = {
  caisses: 9,
  gains: [[2, 20], [3, 22], [5, 22], [8, 16], [10, 10], [15, 6], [25, 4]] as [number, number][],
  multis: [[2, 55], [3, 30], [5, 15]] as [number, number][],
  rare: 0.3,
};

// ---------------------------------------------------------------------------------------------------------------
// Bonus 3 : la Descente de police

/**
 * Le Baron s'enfuit avec un butin (multiples de la mise, tiré dans `butins`), rangé dans sa mallette : il est sécurisé,
 * la police ne peut pas le prendre. À chaque étape, le joueur choisit :
 * - SÉCURISER : il encaisse le butin × le multiplicateur atteint ;
 * - CONTINUER : il tente l'étape suivante (multiplicateur plus haut). Réussie, le multiplicateur monte ; ratée, la
 *   police saisit tout ce qui n'est pas sécurisé : il ne garde que le butin de la mallette (× 1).
 * L'échelle : ×2, ×3, ×5, ×10, ×20. 3 sirènes : départ à ×2 ; 4 : à ×3 ; 5 : à ×5. Au sommet (×20), il s'échappe.
 * Les chances de réussir (fractions exactes) sont équilibrées : continuer rapporte en moyenne autant que sécuriser,
 * quel que soit le choix du joueur (le retour du jeu ne dépend pas de sa façon de jouer).
 */
export const DESCENTE_SF = {
  echelle: [2, 3, 5, 10, 20],
  /** Réussite de chaque passage d'un cran au suivant : [numérateur, dénominateur]. p × suivant + (1 − p) × 1 = actuel. */
  reussite: [
    [1, 2],
    [1, 2],
    [4, 9],
    [9, 19],
  ] as [number, number][],
  /** Le cran de départ selon le nombre de sirènes (3, 4, 5). */
  depart: [0, 1, 2],
  butins: [[5, 28], [8, 26], [10, 20], [15, 13], [20, 8], [30, 5]] as [number, number][],
};

// ---------------------------------------------------------------------------------------------------------------
// Jackpots

export const JACKPOTS_LISTE_SF = ['mini', 'minor', 'major', 'grand'] as const;
export type JackpotSF = (typeof JACKPOTS_LISTE_SF)[number];
/**
 * Les quatre jackpots (montants fictifs de démonstration, en multiples de la mise). Ils se cachent dans la caisse rare
 * du Braquage du port (`poids` : la chance de chacun). `actifs` : false les désactive (la caisse rare donne alors un
 * butin rare de la même valeur, sans annonce de jackpot ; le retour du jeu ne change pas).
 */
export const JACKPOTS_SF = {
  actifs: true,
  montants: { mini: 20, minor: 50, major: 200, grand: 1_000 } as Record<JackpotSF, number>,
  poids: [['mini', 59], ['minor', 29], ['major', 10], ['grand', 2]] as [JackpotSF, number][],
};
