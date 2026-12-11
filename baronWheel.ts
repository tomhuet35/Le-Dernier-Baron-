/**
 * The Baron's Wheel (Salon privé) : une roue géante de 30 cases, en direct pour tout le salon, avec quatre bonus.
 *
 * Une manche : mises (10 s) → les multiplicateurs (3 à 7 cases de la roue, au hasard, ×5 à ×100) → la roue tourne (8 s) →
 * le résultat. Si la roue s'arrête sur un bonus, son mini-jeu commence ; ceux qui ont misé sur ce bonus font leurs
 * choix (chacun les siens), les autres regardent.
 *
 * - La roue : 9 cases « 1X », 6 « 2X », 4 « 5X », 2 « 10X », 2 BARON, 2 PICKPOCKET, 2 CHAUDIÈRE, 2 BRAQUAGE, 1 EXPRESS.
 *   Toutes les cases ont la même chance (1 sur 30). Les cases chiffres paient ×2, ×3, ×5 et ×10 (mise comprise) ;
 *   les bonus, plus rares, paient gros (×5 à ×1 000) : ce que les petites cases ont perdu en passant de ×2,7 et ×3,3 à
 *   ×2 et ×3 a été rendu aux bonus, sous forme de nouveaux gros multiples (voir rtpBW).
 * - Les multiplicateurs : une fois les mises fermées, le Top Slot pose un multiplicateur (×2 à ×200) sur un type de case.
 *   Si la roue s'arrête sur l'une d'elles, ses gains sont multipliés (pour un bonus : tous ses multiplicateurs, sauf les
 *   jackpots, qui restent fixes). Choix du créateur : un jeu honnête, comme un vrai show ; multiplicateurs compris,
 *   chaque case rend en moyenne environ 97 % de ce qu'on y mise (rtpBW).
 * - Tout est tiré par le serveur avant les animations : la case d'arrêt au départ de la roue, et toutes les récompenses
 *   cachées d'un bonus dès qu'il commence. Les choix du joueur désignent l'une de ces récompenses cachées ; aucune
 *   animation ne décide de rien.
 * - Les jackpots (MINI ×25, MINOR ×50, MAJOR ×100, GRAND ×500 la mise) sont des récompenses fixes, rares, cachées dans
 *   le bonus du Baron. Ils ne sont pas progressifs.
 * - Grande ouverture (la première semaine) : l'XP compte double sur la roue (et un cadeau d'ouverture dans le salon).
 */

// ---------------------------------------------------------------------------------------------------------------
// La roue

export type ChiffreBW = 'x1' | 'x2' | 'x5' | 'x10';
export type BonusBW = 'controleur' | 'course' | 'chaudiere' | 'restaurant' | 'express';
export type CaseBW = ChiffreBW | BonusBW;
export const CHIFFRES_BW: ChiffreBW[] = ['x1', 'x2', 'x5', 'x10'];
export const BONUS_BW: BonusBW[] = ['controleur', 'course', 'chaudiere', 'restaurant', 'express'];
export const CASES_BW: CaseBW[] = [...CHIFFRES_BW, ...BONUS_BW];
export const estBonusBW = (c: CaseBW): c is BonusBW => (BONUS_BW as string[]).includes(c);

/** Combien de cases de chaque sorte sur la roue (30 en tout). */
export const COMPOSITION_BW: Record<CaseBW, number> = { x1: 9, x2: 6, x5: 4, x10: 2, controleur: 2, course: 2, chaudiere: 2, restaurant: 2, express: 1 };
export const NB_CASES_BW = 30;
export const DEGRES_CASE_BW = 360 / NB_CASES_BW;
/**
 * L'ordre des 30 cases, dans le sens des aiguilles d'une montre depuis le haut (la roue ne change jamais) : deux ou
 * trois chiffres, un bonus… Jamais deux cases pareilles côte à côte, les deux 10X face à face, et la case unique de
 * l'Express parmi les chiffres.
 */
export const ROUE_BW: CaseBW[] = (() => {
  // La roue est symétrique autour de l'Express (en haut, entre deux Baron) : la moitié droite, puis son miroir ; le ×2
  // du bas, face à l'Express, fait le lien. Les bonus reviennent toutes les 4 cases.
  const moitie: CaseBW[] = ['controleur', 'x1', 'x2', 'x1', 'course', 'x5', 'x1', 'x2', 'chaudiere', 'x1', 'x10', 'x2', 'restaurant', 'x5'];
  return ['express', ...moitie, 'x1', ...[...moitie].reverse()];
})();

/** Ce que paie une case chiffre (mise comprise) : ×2 pour 1 000 $ misés sur le 1X, 2 000 $ reçus. */
export const GAINS_CHIFFRES_BW: Record<ChiffreBW, number> = { x1: 2, x2: 3, x5: 5, x10: 10 };

/** Les mises : jetons (jusqu'à 10 000 000 000 $, le plafond d'une case : on la remplit d'un seul jeton), plafond par case
 * et par manche (10 000 000 000 $). Les anciens jetons (5 000, 25 000) restent acceptés. */
export const JETONS_BW = [1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000];
export const JETONS_VALIDES_BW = [...JETONS_BW, 5_000, 25_000];
export const MAX_CASE_BW = 100_000_000_000;
export const MAX_MANCHE_BW = 100_000_000_000;

// ---------------------------------------------------------------------------------------------------------------
// Les multiplicateurs : le Top Slot, une fois les mises fermées

/**
 * Le Top Slot : au-dessus de la roue, deux rouleaux s'arrêtent sur une case et un multiplicateur ; toutes les cases de
 * ce type sur la roue reçoivent ce multiplicateur. Un seul multiplicateur par manche.
 *
 * La roue est un jeu honnête, comme un vrai show : chaque case rend environ 97 % de ce qu'on y mise (la maison garde
 * 3 %). Pour cela, le Top Slot ne tombe pas aussi souvent sur chaque case : souvent sur les petites cases (qui en ont
 * besoin), rarement sur le Contrôleur (son trésor cache déjà un jackpot) et presque jamais sur le Rapide de Minuit.
 */
/** Les multiplicateurs du Top Slot (×2 à ×200), et leur poids : ×4,2 en moyenne. */
export const MULTIPLICATEURS_BW: [number, number][] = [
  [2, 64],
  [3, 20],
  [5, 11],
  [10, 5.5],
  [20, 2.2],
  [50, 0.9],
  [100, 0.3],
  [200, 0.1],
];
/** Sur quelle case tombe le Top Slot (sur 1 000) : chaque case y trouve juste de quoi rendre 97 %. */
export const CASES_TOP_SLOT_BW: TableBW<CaseBW> = [
  ['x1', 193],
  ['x2', 193],
  ['x5', 142],
  ['x10', 142],
  ['controleur', 22],
  ['course', 101],
  ['chaudiere', 101],
  ['restaurant', 104],
  ['express', 4],
];
/** Un tirage du Top Slot : la case multipliée et son multiplicateur. */
export interface TirageTopSlotBW {
  c: CaseBW;
  x: number;
}
/** Une case de la roue (son indice, 0 à 39) et son multiplicateur. */
export interface BoostBW {
  i: number;
  x: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Les jackpots et les tables de récompenses

export type JackpotBW = 'mini' | 'minor' | 'major' | 'grand';
export const JACKPOTS_BW: JackpotBW[] = ['mini', 'minor', 'major', 'grand'];
/** Ce que paie chaque jackpot (fois la mise du bonus, mise comprise). */
export const VALEUR_JACKPOT_BW: Record<JackpotBW, number> = { mini: 25, minor: 50, major: 100, grand: 500 };

/** Une récompense : un multiplicateur (mise comprise), éventuellement un jackpot (son multiplicateur fixe). */
export interface RecompenseBW {
  x: number;
  jackpot?: JackpotBW;
}
/** Une table pondérée : [valeur, poids]. */
export type TableBW<T> = [T, number][];
export type Hasard = () => number;

export function tirerTable<T>(t: TableBW<T>, h: Hasard): T {
  const total = t.reduce((s, [, p]) => s + p, 0);
  let u = h() * total;
  for (const [v, p] of t) {
    if (u < p) return v;
    u -= p;
  }
  return t[t.length - 1][0];
}
export const esperanceTable = (t: TableBW<number>) => t.reduce((s, [v, p]) => s + v * p, 0) / t.reduce((s, [, p]) => s + p, 0);
const jackpot = (j: JackpotBW): RecompenseBW => ({ x: VALEUR_JACKPOT_BW[j], jackpot: j });
const esperanceRecompenses = (t: TableBW<RecompenseBW>) => t.reduce((s, [r, p]) => s + r.x * p, 0) / t.reduce((s, [, p]) => s + p, 0);
/** Remplace la valeur « jackpot » d'une table par le jackpot tiré dans une seconde table. */
function avecJackpots(t: TableBW<number | 'jackpot'>, jackpots: TableBW<JackpotBW>): TableBW<RecompenseBW> {
  const total = jackpots.reduce((s, [, p]) => s + p, 0);
  return t.flatMap(([v, p]): TableBW<RecompenseBW> => (v === 'jackpot' ? jackpots.map(([j, q]) => [jackpot(j), (p * q) / total]) : [[{ x: v }, p]]));
}

/**
 * LE CONTRÔLEUR : chacun se cache dans l'un des huit compartiments de la voiture-lits ; le contrôleur les ouvre tous, un
 * à un, dans un ordre tiré au hasard (et feint parfois d'ouvrir une porte, pour rien). Celui qu'il débusque garde le
 * palier atteint : plus il a ouvert de portes avant la sienne, plus il gagne. Le dernier compartiment fermé cache le
 * trésor : le dernier palier et un jackpot.
 */
export const NB_COMPARTIMENTS = 8;
export const PALIERS_CONTROLEUR = [2, 3, 4, 5, 7, 10, 15, 25];
/** Les feintes : il écoute à la porte, frappe ou prend la poignée… et repart. */
export type FeinteCT = 'ecoute' | 'frappe' | 'poignee';
export interface PassageCT {
  porte: number;
  /** null : il ouvre ; sinon la feinte qu'il fait devant cette porte (sans l'ouvrir). */
  feinte: FeinteCT | null;
}
/** L'ordre où il ouvre les compartiments (sans les feintes). */
export const ordreControleur = (tournee: PassageCT[]) => tournee.filter((p) => p.feinte === null).map((p) => p.porte);

/** Un moment de la tournée : il marche d'une porte à l'autre, ouvre une porte, ou feint devant. */
export interface SegmentCT {
  t0: number;
  t1: number;
  type: 'marche' | 'ouvre' | 'feinte';
  porte: number;
  /** marche : d'où il part et où il va (en travées ; la porte k est au milieu de la travée k). */
  de: number;
  vers: number;
  /** ouvre : la place de cette porte dans l'ordre d'ouverture. */
  i: number;
  feinte: FeinteCT | null;
}
/** Où il se tient : devant la porte, un peu à gauche (il la regarde) ; d'où il part (l'entrée du couloir). */
export const DEVANT_CT = -0.3;
export const DEPART_CT = -1.1;
/**
 * Le calendrier de la tournée, à son rythme (ms) : le même sur tous les écrans, et l'étape dure ce qu'il dure (il n'est
 * jamais pressé). Il marche d'un pas tranquille (les longs trajets un peu plus vite), et prend de plus en plus son temps
 * devant les portes : la tension monte.
 */
export function calendrierControleur(tournee: PassageCT[]): { segments: SegmentCT[]; fin: number } {
  const segments: SegmentCT[] = [];
  let t = 0;
  let x = DEPART_CT;
  let i = 0;
  for (const p of tournee) {
    const cible = p.porte + 0.5 + DEVANT_CT;
    const d = Math.abs(cible - x);
    if (d > 0.01) {
      const dt = Math.round(420 + 760 * Math.sqrt(d));
      segments.push({ t0: t, t1: t + dt, type: 'marche', porte: p.porte, de: x, vers: cible, i: -1, feinte: null });
      t += dt;
      x = cible;
    }
    const dt = p.feinte ? 1600 : 1700 + 110 * i;
    segments.push({ t0: t, t1: t + dt, type: p.feinte ? 'feinte' : 'ouvre', porte: p.porte, de: x, vers: x, i: p.feinte ? -1 : i, feinte: p.feinte });
    t += dt;
    if (!p.feinte) i += 1;
  }
  return { segments, fin: t };
}
/** Le temps laissé après la dernière porte (le trésor), avant la révélation. */
export const FIN_TOURNEE_CT = 900;

/** LE CHOIX DU BARON (la Grande Donne : il a quitté la roue de l'Express, le Contrôleur a pris ses cases, et rejoindra la roue du Bal) : le Baron distribue neuf cartes, chacune tirée dans cette table (la carte du Baron cache un jackpot). */
export const NB_CARTES_BARON = 9;
export const CARTES_BARON: TableBW<number | 'jackpot'> = [
  [5, 4700],
  [7, 2100],
  [10, 1400],
  [15, 850],
  [25, 500],
  [50, 250],
  [100, 75],
  [250, 36],
  ['jackpot', 125],
];
export const JACKPOTS_BARON: TableBW<JackpotBW> = [
  ['mini', 7000],
  ['minor', 2200],
  ['major', 700],
  ['grand', 100],
];
export const TABLE_CARTES_BARON = avecJackpots(CARTES_BARON, JACKPOTS_BARON);

/**
 * LA COURSE DES DRAISINES : quatre draisines (Rubis, Saphir, Émeraude, Or), chacune avec sa cote affichée avant le
 * départ. On choisit la sienne ; la gagnante paie sa cote, les trois autres la prime d'arrivée (×2). Les cotes sont
 * justes : une draisine à la cote c gagne avec la chance (11 − 2) / (c − 2), si bien que l'espérance est ×11 quelle que
 * soit la draisine choisie (comme à la Chaudière). Chaque course tire une grille de cotes, répartie au hasard sur les
 * quatre voies.
 */
export const NB_DRAISINES = 4;
export const PRIME_COURSE_BW = 2;
export const ESPERANCE_COURSE_BW = 11;
export const GRILLES_COURSE_BW: TableBW<number[]> = [
  [[20, 38, 56, 110], 30],
  [[20, 29, 110, 110], 18],
  [[20, 38, 74, 74], 18],
  [[32, 32, 32, 92], 14],
  [[14, 74, 92, 362], 15],
  [[12, 182, 227, 902], 5],
];
/** La chance de gagner d'une draisine à la cote `c`. */
export const chanceCourseBW = (c: number) => (ESPERANCE_COURSE_BW - PRIME_COURSE_BW) / (c - PRIME_COURSE_BW);
/** La chance qu'une draisine (pas la gagnante) déraille pendant la course. */
export const DERAILLEMENT_BW = 0.55;

/**
 * THE BIG THEFT : le Pickpocket vole un gros multiplicateur et le cache dans l'une des trois mallettes ; les deux autres
 * gardent un petit. Il a quitté la roue de l'Express (la Course des draisines a pris ses cases) et rejoindra la roue du
 * Bal : son écran (CasinoPickpocket) et ses tables restent ici en attendant.
 */
export const BUTIN_PICKPOCKET: TableBW<number> = [
  [15, 3800],
  [20, 2600],
  [25, 1800],
  [35, 1200],
  [60, 450],
  [150, 110],
  [500, 30],
];
export const PETITES_MALLETTES: TableBW<number> = [
  [2, 3000],
  [3, 3500],
  [5, 2500],
  [7, 1000],
];

/**
 * LA ROUE DE MINUIT (le Bal masqué, la case unique de la roue du Bal ; au penthouse) : une roue géante de 32 cases et
 * trois masques-pointeurs (Argent, Or, Rubis) en haut. Chacun choisit son masque. La roue tourne : chaque masque lit sa
 * case. Un multiplicateur : c'est le gain de ce masque. « Double » ou « Triple » : toutes les cases de ce masque doublent
 * ou triplent, et la roue repart (tant qu'un masque attend ; au plus six tours, après quoi il paie le ×200 multiplié).
 * Chaque masque lit une case uniforme à chaque tour : les trois valent pareil, ≈ ×23,8 en moyenne (≈ 97 % sur la case
 * unique de la roue du Bal à 54 cases, avec la petite roue).
 */
export type CaseMinuit = number | 'double' | 'triple';
export const CASES_MINUIT: CaseMinuit[] = [
  3, 8, 3, 12, 3, 'double', 8, 3, 20, 3, 12, 200, 3, 8, 12, 3, 'double', 8, 40, 3, 12, 'triple', 8, 20, 3, 12, 100, 'double', 8, 3, 20, 8,
];
export const NB_CASES_MINUIT = CASES_MINUIT.length;
/** Où sont les trois masques (en cases, depuis le haut de la roue) : Argent, Or, Rubis. */
export const POINTEURS_MINUIT = [-4, 0, 4];
export const MAX_TOURS_MINUIT = 6;
const PLAFOND_MINUIT = 200;
const facteurCase = (c: CaseMinuit) => (c === 'double' ? 2 : c === 'triple' ? 3 : 1);
/** La case lue par le masque p quand la roue s'est arrêtée sur r (la case sous le masque du milieu). */
export const caseMinuit = (r: number, p: number): CaseMinuit => CASES_MINUIT[(((r + POINTEURS_MINUIT[p]) % NB_CASES_MINUIT) + NB_CASES_MINUIT) % NB_CASES_MINUIT];
/** Le parcours d'un masque : son facteur avant chaque tour, le tour où il s'arrête (null : jamais) et son gain. */
export function parcoursMinuit(tours: number[], p: number): { facteurs: number[]; fin: number | null; gain: number } {
  const facteurs: number[] = [];
  let f = 1;
  for (let k = 0; k < tours.length; k++) {
    facteurs.push(f);
    const c = caseMinuit(tours[k], p);
    if (typeof c === 'number') return { facteurs, fin: k, gain: c * f };
    f *= facteurCase(c);
  }
  return { facteurs, fin: null, gain: PLAFOND_MINUIT * f };
}
/** Les tours de roue du bonus : on relance tant qu'un masque attend (au plus six tours). */
export function tirerToursMinuit(h: Hasard): number[] {
  const t: number[] = [];
  do t.push(Math.floor(h() * NB_CASES_MINUIT));
  while (t.length < MAX_TOURS_MINUIT && POINTEURS_MINUIT.some((_, p) => parcoursMinuit(t, p).fin === null));
  return t;
}
export const gainMinuit = (tours: number[], p: number) => parcoursMinuit(tours, p).gain;
/** L'espérance d'un masque (avant la petite roue). */
export function esperanceMinuit(): number {
  const n = NB_CASES_MINUIT;
  const a = CASES_MINUIT.reduce<number>((x, c) => x + (typeof c === 'number' ? c : 0), 0) / n;
  const d = CASES_MINUIT.reduce<number>((x, c) => x + (typeof c === 'number' ? 0 : facteurCase(c)), 0) / n;
  let e = 0;
  for (let k = 0; k < MAX_TOURS_MINUIT; k++) e += a * d ** k;
  return e + PLAFOND_MINUIT * d ** MAX_TOURS_MINUIT;
}

/**
 * LES CHAISES MUSICALES (elles rejoindront la roue du Bal) : quatre invités dansent autour de trois chaises. À chaque
 * arrêt de la musique, l'invité resté debout quitte la piste et l'on retire une chaise (trois arrêts). Chacun a parié sur
 * un invité : il gagne selon le moment où son invité sort (×2, ×6, ×10), ×30 s'il est le dernier assis.
 * L'ordre de sortie est tiré au hasard : chaque invité vaut ×12 en moyenne (≈ 97 % sur la roue du Bal à 54 cases).
 */
export const INVITES_CHAISES = ['comtesse', 'colonel', 'charleston', 'magnat'] as const;
export const GAINS_CHAISES = [2, 6, 10, 30];
/** L'ordre de sortie : les trois premiers quittent la piste l'un après l'autre, le dernier reste assis. */
export function tirerOrdreChaises(h: Hasard): number[] {
  const o = INVITES_CHAISES.map((_, i) => i);
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(h() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}
/** Le multiplicateur gagné (avant celui de la roue) par qui a parié sur l'invité `mien`. */
export const gainChaises = (ordre: number[], mien: number) => GAINS_CHAISES[ordre.indexOf(mien)];
export const esperanceChaises = () => GAINS_CHAISES.reduce((a, x) => a + x, 0) / GAINS_CHAISES.length;

/**
 * LA FONTAINE DE CHAMPAGNE (elle rejoindra la roue du Bal) : un plinko de coupes. Une pyramide de huit étages, une coupe
 * au sommet, huit en bas. Le maître d'hôtel verse au sommet ; à chaque étage, la coupe pleine déborde à gauche ou à
 * droite (une chance sur deux), et le champagne finit dans l'une des huit coupes du bas. Personne ne choisit : tout le
 * monde gagne le multiplicateur de cette coupe.
 * Deux coupes du bas sont des coupes « Double » : si le champagne y finit, tous les multiplicateurs doublent, on vide la
 * pyramide et le maître reverse (au plus six versements ; au sixième, la coupe Double paie le multiplicateur du bord).
 * Les chances vont de 1 sur 128 (les bords, ×200) à 35 sur 128 (les deux coupes du centre, ×6) ; les coupes Double
 * (7 sur 128 chacune) font monter la moyenne de 9,36 à ≈ ×12 : sur la roue du Bal (54 cases, deux pour la Fontaine,
 * petite roue ≈ ×2,2 en moyenne), la case rend ≈ 97 %.
 */
export const ETAGES_FONTAINE = 8;
export type CoupeFontaine = number | 'double';
export const COUPES_FONTAINE: CoupeFontaine[] = [200, 'double', 9, 6, 6, 9, 'double', 200];
export const NB_COUPES_FONTAINE = COUPES_FONTAINE.length;
/** Au plus six versements (cinq doubles : les multiplicateurs ×32). */
export const MAX_VERSEMENTS_FONTAINE = 6;
/** Ce que paie la coupe Double au dernier versement permis : le multiplicateur du bord. */
const DOUBLE_AU_DERNIER = 200;
/** Le chemin du champagne : à chaque étage sous le sommet, 0 s'il déborde à gauche, 1 à droite. */
export const tirerCheminFontaine = (h: Hasard): number[] => Array.from({ length: ETAGES_FONTAINE - 1 }, () => (h() < 0.5 ? 0 : 1));
/** La coupe du bas où finit le champagne (0 : tout à gauche). */
export const coupeFinaleFontaine = (chemin: number[]) => chemin.reduce((a, d) => a + d, 0);
export const estDoubleFontaine = (k: number) => COUPES_FONTAINE[k] === 'double';
/** Tous les versements du bonus : on reverse tant que le champagne finit dans une coupe Double. */
export function tirerVersementsFontaine(h: Hasard): number[][] {
  const v: number[][] = [];
  do v.push(tirerCheminFontaine(h));
  while (v.length < MAX_VERSEMENTS_FONTAINE && estDoubleFontaine(coupeFinaleFontaine(v[v.length - 1])));
  return v;
}
/** Le multiplicateur affiché sur la coupe k au versement n (0 : le premier) : doublé à chaque Double. */
export function multiFontaine(k: number, n: number): CoupeFontaine {
  const c = COUPES_FONTAINE[k];
  return c === 'double' ? 'double' : c * 2 ** n;
}
/** Le multiplicateur gagné (avant celui de la roue), le même pour tous. */
export function gainFontaine(versements: number[][]): number {
  const n = versements.length - 1;
  const c = COUPES_FONTAINE[coupeFinaleFontaine(versements[n])];
  return (c === 'double' ? DOUBLE_AU_DERNIER : c) * 2 ** n;
}
/** La chance que le champagne finisse dans la coupe k du bas. */
export function chanceCoupeFontaine(k: number): number {
  const n = ETAGES_FONTAINE - 1;
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c / 2 ** n;
}
/** L'espérance de la Fontaine (avant le multiplicateur de la roue), relances comprises. */
export function esperanceFontaine(): number {
  const pD = COUPES_FONTAINE.reduce<number>((a, c, k) => a + (c === 'double' ? chanceCoupeFontaine(k) : 0), 0);
  const base = COUPES_FONTAINE.reduce<number>((a, c, k) => a + (c === 'double' ? 0 : chanceCoupeFontaine(k) * c), 0);
  let e = 0;
  for (let n = 0; n < MAX_VERSEMENTS_FONTAINE; n++) e += pD ** n * 2 ** n * base;
  return e + pD ** MAX_VERSEMENTS_FONTAINE * 2 ** (MAX_VERSEMENTS_FONTAINE - 1) * DOUBLE_AU_DERNIER;
}

/**
 * LA COURSE-POURSUITE (l'Évasion) : trois itinéraires ; plus le risque d'arrestation est grand, plus le butin l'est aussi.
 * Elle a quitté la roue de l'Express (l'Aiguillage a pris ses cases) et rejoindra la roue du Casse : son écran
 * (CasinoEvasion) et ses tables restent ici en attendant.
 */
export type RouteBW = 'boulevard' | 'ruelles' | 'souterrains';
export const ROUTES_BW: RouteBW[] = ['boulevard', 'ruelles', 'souterrains'];
export const ITINERAIRES_BW: Record<RouteBW, { arrestation: number; gains: TableBW<number> }> = {
  boulevard: {
    arrestation: 0.39,
    gains: [
      [10, 3000],
      [15, 3500],
      [20, 2500],
      [30, 1000],
      [50, 437],
    ],
  },
  ruelles: {
    arrestation: 0.74,
    gains: [
      [20, 3500],
      [30, 3000],
      [50, 2500],
      [100, 1000],
      [200, 211],
    ],
  },
  souterrains: {
    arrestation: 0.917,
    gains: [
      [50, 4000],
      [100, 3500],
      [200, 2000],
      [500, 500],
      [1000, 120],
    ],
  },
};
/**
 * Le calendrier de la course à trois (millisecondes depuis le début de la poursuite, pour une poursuite de 24 s) :
 * les trois voitures démarrent ensemble, puis se séparent ; la caméra suit alors la voiture du joueur jusqu'à la sortie
 * de Paris (issue) : le barrage de police qui l'arrête, ou le saut du pont-levis par-dessus le barrage.
 */
export const COURSE_BW = { depart: 2_600, separe: 1_600, issue: 19_000 };
/**
 * Le calendrier de la Grande Donne (millisecondes depuis le début de chaque étape) : à la donne, le Baron mélange puis
 * distribue les neuf cartes ; au retournement, les autres cartes se retournent en vague, puis la mienne, au centre.
 */
export const DONNE_BW = { melange: 2_600, carte: 290, vol: 420, vague: 500, pas: 300, centre: 3_300, mienne: 4_000 };
export interface IssueRouteBW {
  evade: boolean;
  /** Le butin du Baron s'il s'évade (et celui qu'il aurait eu s'il est arrêté). */
  x: number;
}

/**
 * L'AIGUILLAGE : le train part de Paris avec ×1 au compteur, passe trois aiguillages et arrive à l'un des quatre
 * terminus. Le réseau est un treillis : après l'aiguillage n° l (1 à 3), le train est à la gare (l, k), k = le nombre de
 * fois où il a pris à droite (0 à l). À chaque aiguillage, des deux gares suivantes, l'une est éclairée (sa prime est
 * visible : +×1 à +×3) et l'autre sous bâche (+×0, « travaux sur la voie », à +×20, révélée au passage du train). Les
 * gares éclairées alternent d'une case à l'autre d'un même niveau : chaque aiguillage propose une gare de chaque sorte.
 * Les gares du niveau 3 sont les terminus (Rome, Venise, Istanbul, Vienne) : leur prime s'ajoute, puis leur
 * multiplicateur (montré dès le départ) multiplie le compteur. Ce soir-là, Venise et Istanbul (au milieu du réseau)
 * se partagent ×1,5 et ×2, Rome et Vienne (aux bords) ×1 et ×1,25.
 * Gain = (1 + les primes des trois gares) × le multiplicateur du terminus. Les primes éclairées et sous bâche valent
 * autant en moyenne : choisir entre elles, c'est choisir son risque ; le vrai choix, c'est la route vers le meilleur
 * terminus. Le joueur qui ne choisit pas à temps suit le conseil de l'aiguilleur (le meilleur choix en moyenne).
 */
export const NB_AIGUILLAGES = 3;
export const COMPTEUR_DEPART_AIGUILLAGE = 1;
export const PRIMES_ECLAIREES: TableBW<number> = [
  [1, 72],
  [2, 22],
  [3, 6],
];
export const PRIMES_BACHEES: TableBW<number> = [
  [0, 68],
  [1, 12],
  [2, 8],
  [5, 6],
  [10, 4],
  [20, 2],
];
/** Les terminus, de gauche à droite (k = 0 à 3), et les multiplicateurs qu'ils se partagent (bords, puis milieu). */
export const TERMINUS_AIGUILLAGE = ['rome', 'venise', 'istanbul', 'vienne'] as const;
export type TerminusAiguillage = (typeof TERMINUS_AIGUILLAGE)[number];
export const MULTIS_BORDS_AIGUILLAGE = [1, 1.25];
export const MULTIS_MILIEU_AIGUILLAGE = [1.5, 2];
export interface TirageAiguillageBW {
  type: 'aiguillage';
  /** gares[l - 1][k] : la prime de la gare (l, k) ; le niveau 3, ce sont les terminus. */
  gares: number[][];
  /** eclairees[l - 1][k] : la gare est-elle éclairée (sa prime visible dès le départ) ? */
  eclairees: boolean[][];
  /** Le multiplicateur de chaque terminus (k = 0 à 3). */
  terminus: number[];
}
/** La position (k) du train après les choix faits (0 : à gauche, 1 : à droite). */
export const positionAiguillage = (choix: number[]) => choix.reduce((k, c) => k + (c ? 1 : 0), 0);
/** Le compteur du train après les choix faits (sans le multiplicateur du terminus). */
export function compteurAiguillage(t: TirageAiguillageBW, choix: number[]): number {
  let k = 0;
  let s = COMPTEUR_DEPART_AIGUILLAGE;
  choix.forEach((c, l) => {
    k += c ? 1 : 0;
    s += t.gares[l][k];
  });
  return s;
}
/**
 * Le conseil de l'aiguilleur au r-ième aiguillage (r = le nombre de choix déjà faits) : la direction (0 ou 1) qui mène
 * au plus gros gain en moyenne, sachant ce qui est visible (les gares déjà passées et les gares éclairées ; une gare
 * sous bâche encore à venir vaut sa moyenne).
 */
export function conseilAiguillage(t: TirageAiguillageBW, choix: number[]): number {
  const r = choix.length;
  const mu = esperanceTable(PRIMES_BACHEES);
  const k0 = positionAiguillage(choix);
  const s0 = compteurAiguillage(t, choix);
  let meilleur = { e: -1, c: 0 };
  for (let m = 0; m < 1 << (NB_AIGUILLAGES - r); m++) {
    let k = k0;
    let s = s0;
    for (let j = 0; j < NB_AIGUILLAGES - r; j++) {
      k += (m >> j) & 1;
      const l = r + j;
      s += t.eclairees[l][k] ? t.gares[l][k] : mu;
    }
    const e = s * t.terminus[k];
    if (e > meilleur.e + 1e-9) meilleur = { e, c: m & 1 };
  }
  return meilleur.c;
}
function tirerAiguillage(h: Hasard): TirageAiguillageBW {
  const eclairees: boolean[][] = [];
  const gares: number[][] = [];
  for (let l = 1; l <= NB_AIGUILLAGES; l++) {
    const decale = h() < 0.5 ? 0 : 1;
    eclairees.push(Array.from({ length: l + 1 }, (_, k) => (k + decale) % 2 === 0));
    gares.push(eclairees[l - 1].map((e) => tirerTable(e ? PRIMES_ECLAIREES : PRIMES_BACHEES, h)));
  }
  const bords = h() < 0.5 ? [...MULTIS_BORDS_AIGUILLAGE] : [...MULTIS_BORDS_AIGUILLAGE].reverse();
  const milieu = h() < 0.5 ? [...MULTIS_MILIEU_AIGUILLAGE] : [...MULTIS_MILIEU_AIGUILLAGE].reverse();
  return { type: 'aiguillage', gares, eclairees, terminus: [bords[0], milieu[0], milieu[1], bords[1]] };
}
/** Le multiple gagné à l'Aiguillage d'après les trois choix. */
export const gainAiguillage = (t: TirageAiguillageBW, choix: number[]) => compteurAiguillage(t, choix) * t.terminus[positionAiguillage(choix)];
/** L'espérance de l'Aiguillage en suivant les conseils de l'aiguilleur (calculée une fois, sur un tirage fixe). */
let esperanceAiguillageCache: number | null = null;
export function esperanceAiguillage(): number {
  if (esperanceAiguillageCache !== null) return esperanceAiguillageCache;
  let graine = 20261123;
  const h: Hasard = () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let x = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const N = 200_000;
  let somme = 0;
  for (let n = 0; n < N; n++) {
    const t = tirerAiguillage(h);
    const choix: number[] = [];
    for (let r = 0; r < NB_AIGUILLAGES; r++) choix.push(conseilAiguillage(t, choix));
    somme += gainAiguillage(t, choix);
  }
  esperanceAiguillageCache = somme / N;
  return esperanceAiguillageCache;
}

/**
 * LA CHAUDIÈRE : la pression monte dans la chaudière de la locomotive, et le multiplicateur avec elle : ×10 au départ,
 * ×100 au bout de 10 s, ×1 000 (la pleine pression) au bout de 20 s. Chaque joueur tire le sifflet quand il veut pour
 * encaisser le multiplicateur du moment ; si la chaudière explose avant, il perd. Le serveur a tiré le point
 * d'explosion dès le début : P(explosion après ×m) = 11 / m (jamais avant ×11). Siffler à ×m rapporte donc ×11 en
 * moyenne, quel que soit m : siffler tôt ou tard, c'est choisir son risque, pas son rendement. Sans sifflet, il siffle
 * automatiquement à ×20 ; à pleine pression, tous ceux qui n'ont pas sifflé encaissent ×1 000.
 * Le joueur ne voit le multiplicateur que là où le serveur en est (le point d'explosion reste caché jusqu'à l'explosion).
 */
/**
 * retard : l'écran montre la pression avec ce retard (ms) sur le serveur, pour que le message de l'explosion arrive
 * toujours avant que le compteur ne la dépasse ; le sifflet paie ce que l'écran montrait (la pression d'il y a `retard`),
 * et reste refusé dès que la chaudière a explosé.
 */
/**
 * chauffe : la mise en chauffe (ms). La pression part de ×0 et monte d'un trait jusqu'à ×10 (depart) : rien ne peut
 * exploser et le sifflet reste fermé, le temps de comprendre le jeu ; puis la vraie montée commence (×10 de plus tous
 * les `decade` ms). La pente est la même des deux côtés de ×10 (à peu près) : la montée ne marque pas d'à-coup.
 */
export const CHAUDIERE_BW = { depart: 10, plancher: 11, max: 1000, auto: 20, decade: 10_000, retard: 450, chauffe: 4_000 };
/** Le multiplicateur de la chaudière au bout de `ms` millisecondes de montée en pression (chauffe comprise). */
export const multiplicateurChaudiere = (ms: number) => {
  const t = Math.max(0, ms);
  if (t < CHAUDIERE_BW.chauffe) return (CHAUDIERE_BW.depart * t) / CHAUDIERE_BW.chauffe;
  return Math.min(CHAUDIERE_BW.max, CHAUDIERE_BW.depart * 10 ** ((t - CHAUDIERE_BW.chauffe) / CHAUDIERE_BW.decade));
};
/** Le temps (ms) qu'il faut à la pression pour atteindre le multiplicateur `m` (chauffe comprise). */
export const tempsChaudiere = (m: number) =>
  m <= CHAUDIERE_BW.depart
    ? (Math.max(0, m) / CHAUDIERE_BW.depart) * CHAUDIERE_BW.chauffe
    : CHAUDIERE_BW.chauffe + Math.log10(Math.min(m, CHAUDIERE_BW.max) / CHAUDIERE_BW.depart) * CHAUDIERE_BW.decade;
/** Le multiplicateur encaissé (arrondi par défaut : au dixième sous ×100, à l'unité au-delà). */
export const arrondiChaudiere = (m: number) => (m < 100 ? Math.floor(m * 10 + 1e-9) / 10 : Math.floor(m + 1e-9));
export interface TirageChaudiereBW {
  type: 'chaudiere';
  /** Le multiplicateur où la chaudière explose (au-delà de la pleine pression : elle n'explose pas). */
  explosion: number;
}
/** Le multiple gagné à la Chaudière, d'après le sifflet (null : le sifflet automatique). */
export function gainChaudiere(t: TirageChaudiereBW, sifflet: number | null): number {
  const cible = Math.min(sifflet ?? CHAUDIERE_BW.auto, CHAUDIERE_BW.max);
  return cible < t.explosion ? cible : 0;
}

/**
 * LE WAGON-RESTAURANT : le chef pose six cloches d'argent sur la table ; chacun choisit la sienne. Sous chaque cloche,
 * un plat du menu (le même tirage pour tous), et le Baron passe parfois dorer une cloche : son plat compte double. Le
 * chef soulève ensuite les cloches de la moins chère à la plus chère (le meilleur pour la fin).
 */
export const NB_CLOCHES = 6;
/** Les plats du menu et leur multiplicateur, du velouté au Plat du Baron. */
export const PLATS_RESTAURANT = ['veloute', 'coq', 'homard', 'caviar', 'piece', 'faisan', 'baron'] as const;
export type PlatBW = (typeof PLATS_RESTAURANT)[number];
export const MENU_RESTAURANT: Record<PlatBW, number> = { veloute: 3, coq: 5, homard: 10, caviar: 25, piece: 50, faisan: 150, baron: 500 };
export const TABLE_RESTAURANT: TableBW<PlatBW> = [
  ['veloute', 4600],
  ['coq', 2950],
  ['homard', 1450],
  ['caviar', 620],
  ['piece', 250],
  ['faisan', 105],
  ['baron', 25],
];
/** La chance que le Baron passe dorer une cloche (son plat compte double). */
export const DOUBLE_RESTAURANT = 0.6;
/** Le plat vedette de la manche : le plus cher des six (le chef le prépare en cuisine, sous les yeux de tous). */
export const vedetteRestaurant = (plats: PlatBW[]): PlatBW => plats.reduce((a, p) => (MENU_RESTAURANT[p] > MENU_RESTAURANT[a] ? p : a), plats[0]);

/**
 * LE BRAQUAGE (il a quitté la roue de l'Express : le Wagon-Restaurant a pris ses cases ; il rejoindra la roue du Casse,
 * son écran CasinoBraquage et ses tables restent ici en attendant) : une seule perceuse pour tout le salon, et aucun choix. Elle perce la banque sous-sol après sous-sol ;
 * chaque sous-sol atteint vaut son multiple, le même pour tout le monde, jusqu'à ce que l'alarme sonne et que la bande
 * file avec le butin. Le premier sous-sol est toujours atteint ; le cinquième, le Coffre du Siècle, cache en plus un
 * jackpot (sa valeur fixe s'ajoute au multiple).
 */
export const ETAGES_BRAQUAGE = [3, 6, 12, 30, 150];
/** Le sous-sol où s'arrête la perceuse (l'alarme sonne pendant qu'elle perce le suivant) ; 5 : le Coffre du Siècle. */
export const ARRET_BRAQUAGE: TableBW<number> = [
  [1, 5100],
  [2, 2580],
  [3, 1390],
  [4, 690],
  [5, 240],
];
/** Le jackpot caché dans le Coffre du Siècle. */
export const JACKPOTS_BRAQUAGE: TableBW<JackpotBW> = [
  ['mini', 5000],
  ['minor', 3000],
  ['major', 1500],
  ['grand', 500],
];

/**
 * Le calendrier de la descente (millisecondes depuis son début), commun au serveur (la durée de l'étape) et aux
 * téléphones (l'animation). La perceuse traverse la dalle au-dessus du sous-sol k à perceeCasse(k) ; le sous-sol est
 * acquis `acquis` ms plus tard. Arrêtée au sous-sol k : l'alarme sonne `alarme` ms après sa percée, puis la fuite dure
 * `fuite` ms. Au Coffre du Siècle, la porte s'ouvre et la fête dure `siecle` ms.
 */
export const CASSE_BW = { premiere: 5000, etage: 5000, acquis: 500, alarme: 3700, fuite: 8000, siecle: 10000 };
export const perceeCasseBW = (k: number) => CASSE_BW.premiere + (k - 1) * CASSE_BW.etage;
/** La durée de la descente quand la perceuse s'arrête au sous-sol `etage` (au calendrier réel). */
export const descenteCasseBW = (etage: number) => perceeCasseBW(etage) + (etage >= ETAGES_BRAQUAGE.length ? CASSE_BW.siecle : CASSE_BW.alarme + CASSE_BW.fuite);

/**
 * Le Top Slot d'une manche : une case et son multiplicateur. À l'heure de pointe, le multiplicateur vaut au moins ×3
 * (une table sans ×2, avec moins de très gros) : la roue rend autant en moyenne.
 */
export function tirerTopSlotBW(h: Hasard, pointe = false): TirageTopSlotBW[] {
  const c = tirerTable(CASES_TOP_SLOT_BW, h);
  return [{ c, x: tirerTable(pointe ? MULTIPLICATEURS_POINTE_BW : MULTIPLICATEURS_BW, h) }];
}
/** Les cases de la roue multipliées par le Top Slot (toutes celles du type tiré). */
export const boostsDuTopSlotBW = (t: TirageTopSlotBW[]): BoostBW[] => ROUE_BW.flatMap((c, i) => t.filter((x) => x.c === c).map((x) => ({ i, x: x.x })));
/** Le Top Slot vu depuis des multiplicateurs imposés (tests, démonstration) : une ligne par type de case. */
export const topSlotDesBoostsBW = (b: BoostBW[]): TirageTopSlotBW[] => {
  const vus = new Map<CaseBW, number>();
  for (const x of b) if (!vus.has(ROUE_BW[x.i])) vus.set(ROUE_BW[x.i], x.x);
  return [...vus].map(([c, x]) => ({ c, x }));
};
/** Les multiplicateurs d'une manche, tirés au Top Slot. */
export const tirerMultiplicateursBW = (h: Hasard, pointe = false): BoostBW[] => boostsDuTopSlotBW(tirerTopSlotBW(h, pointe));

// -------------------------------------------------------------------------------------------------------------
// Les événements de la gare (heure de Paris)

/** L'heure de pointe : chaque soir de 19 h à 20 h, le Top Slot donne toujours au moins ×3. */
export const HEURE_DE_POINTE_BW = { debut: 19, fin: 20 };
/** La table du Top Slot à l'heure de pointe : jamais moins de ×3, moins de très gros (×4,2 en moyenne, comme d'habitude). */
export const MULTIPLICATEURS_POINTE_BW: [number, number][] = [
  [3, 102],
  [5, 11],
  [10, 4.5],
  [20, 1.6],
  [50, 0.6],
  [100, 0.2],
  [200, 0.08],
];
/** Le Grand Départ : le samedi et le dimanche de 18 h à 22 h, l'XP compte double sur la roue. */
export const GRAND_DEPART_BW = { jours: [6, 0], debut: 18, fin: 22 };
export type EvenementBW = 'pointe' | 'depart';
export interface EvenementEnCoursBW {
  type: EvenementBW;
  /** Millisecondes avant la fin. */
  reste: number;
}

const formatParisBW = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const JOURS_BW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** Le jour de la semaine (0 : dimanche) et l'heure à Paris. */
function heureParisBW(t: number): { jour: number; heure: number; minute: number; seconde: number } {
  const p = Object.fromEntries(formatParisBW.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { jour: JOURS_BW[p.weekday] ?? 0, heure: +p.hour, minute: +p.minute, seconde: +p.second };
}
/** Millisecondes jusqu'à l'heure pile `h` du même jour (depuis l'instant t, à Paris). */
const jusquaBW = (p: { heure: number; minute: number; seconde: number }, h: number) => ((h - p.heure) * 3600 - p.minute * 60 - p.seconde) * 1000;

/** Les événements en cours à l'instant t. */
export function evenementsBW(t: number): EvenementEnCoursBW[] {
  const p = heureParisBW(t);
  const e: EvenementEnCoursBW[] = [];
  if (p.heure >= HEURE_DE_POINTE_BW.debut && p.heure < HEURE_DE_POINTE_BW.fin) e.push({ type: 'pointe', reste: jusquaBW(p, HEURE_DE_POINTE_BW.fin) });
  if (GRAND_DEPART_BW.jours.includes(p.jour) && p.heure >= GRAND_DEPART_BW.debut && p.heure < GRAND_DEPART_BW.fin) e.push({ type: 'depart', reste: jusquaBW(p, GRAND_DEPART_BW.fin) });
  return e;
}
/** Le prochain événement s'il commence dans l'heure (pour l'annoncer). */
export function prochainEvenementBW(t: number): { type: EvenementBW; dans: number } | null {
  const p = heureParisBW(t);
  if (GRAND_DEPART_BW.jours.includes(p.jour) && p.heure === GRAND_DEPART_BW.debut - 1) return { type: 'depart', dans: jusquaBW(p, GRAND_DEPART_BW.debut) };
  if (p.heure === HEURE_DE_POINTE_BW.debut - 1) return { type: 'pointe', dans: jusquaBW(p, HEURE_DE_POINTE_BW.debut) };
  return null;
}
/** Le multiplicateur d'une case de la roue (1 si elle n'en a pas). */
export const multiplicateurDe = (boosts: BoostBW[] | null | undefined, i: number | null) => (i === null ? 1 : (boosts?.find((b) => b.i === i)?.x ?? 1));

/**
 * L'EXPRESS DU BARON (la case unique de la roue) : le Baron braque le train de nuit Paris–Istanbul. Chaque joueur
 * choisit l'un des 5 wagons. « Il n'en restera qu'un » :
 * - Paris : chaque wagon charge son butin de départ (×10 à ×100).
 * - Tunnel du Simplon : la police à cheval décroche 2 wagons (ils gardent leur butin).
 * - Les Alpes (le train file sans s'arrêter), puis Venise : chaque wagon restant ouvre un coffre (×10 à ×1 000).
 * - Tunnel des Balkans : la police décroche 2 des 3 wagons restants.
 * - Istanbul : le dernier wagon arrive et ouvre le Coffre du Baron (×50 à ×10 000).
 * Aucun petit multiplicateur : tout ce qui s'ouvre vaut ×10 au moins (le plus souvent ×10, les gros coffres sont rares).
 * Le multiplicateur de la roue multiplie tout (le Top Slot n'y tombe presque jamais).
 */
export const NB_WAGONS = 5;
/** Combien de wagons la police décroche dans chaque tunnel (5 → 3 → 1). */
export const DECROCHES_PAR_TUNNEL = [2, 2];
export const BUTIN_PARIS: TableBW<number> = [
  [10, 97],
  [25, 2.4],
  [50, 0.5],
  [100, 0.1],
];
export const COFFRES_VENISE: TableBW<number> = [
  [10, 96],
  [25, 3],
  [50, 0.7],
  [100, 0.2],
  [250, 0.07],
  [500, 0.02],
  [1000, 0.01],
];
/** (Le Coffre du Baron est plus généreux que les autres cases : le Rapide de Minuit rend environ 106 %.) */
export const COFFRE_DU_BARON: TableBW<number> = [
  [50, 90],
  [100, 6],
  [250, 2.5],
  [500, 1],
  [1000, 0.35],
  [2500, 0.12],
  [5000, 0.025],
  [10000, 0.005],
];

// ---------------------------------------------------------------------------------------------------------------
// Les tirages des bonus (tout est caché dans le tirage dès que le bonus commence)

export type TirageBonusBW =
  /** tournee : ses arrêts (ouvertures et feintes) ; l'ordre d'ouverture fait les gains. jackpot : celui du trésor. */
  | { type: 'controleur'; tournee: PassageCT[]; jackpot: JackpotBW }
  /** cotes : celle de chaque draisine ; deraille : celle qui sort de la voie (jamais la gagnante) ; graine : le scénario. */
  | { type: 'course'; cotes: number[]; gagnant: number; deraille: number | null; graine: number }
  | TirageChaudiereBW
  /** plats : sous chaque cloche ; double : la cloche dorée par le Baron (ou null) ; ordre : l'ordre où le chef les soulève. */
  | { type: 'restaurant'; plats: PlatBW[]; double: number | null; ordre: number[] }
  /** decroche[k] : le tunnel (0 ou 1) où le wagon k est décroché, null pour celui qui arrive à Istanbul. */
  | { type: 'express'; paris: number[]; venise: number[]; decroche: (number | null)[]; coffre: number };

function melanger<T>(t: T[], h: Hasard): T[] {
  const r = [...t];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(h() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function tirerBonusBW(type: BonusBW, h: Hasard): TirageBonusBW {
  switch (type) {
    case 'controleur': {
      const ordre = melanger(
        Array.from({ length: NB_COMPARTIMENTS }, (_, k) => k),
        h,
      );
      // Deux ou trois feintes, devant des portes encore fermées (jamais celle qu'il va ouvrir juste après), tant qu'il en
      // reste au moins trois : elles ne disent rien de ce qu'il y a derrière.
      const nFeintes = 2 + (h() < 0.5 ? 1 : 0);
      const avant = new Set<number>();
      while (avant.size < nFeintes) avant.add(Math.floor(h() * (NB_COMPARTIMENTS - 2)));
      const tournee: PassageCT[] = [];
      const poses: FeinteCT[] = ['ecoute', 'frappe', 'poignee'];
      ordre.forEach((porte, i) => {
        if (avant.has(i)) {
          const fermees = ordre.slice(i + 1);
          tournee.push({ porte: fermees[Math.floor(h() * fermees.length)], feinte: poses[Math.floor(h() * poses.length)] });
        }
        tournee.push({ porte, feinte: null });
      });
      return { type, tournee, jackpot: tirerTable(JACKPOTS_BARON, h) };
    }
    case 'course': {
      const cotes = melanger(tirerTable(GRILLES_COURSE_BW, h), h);
      // La gagnante : chacune avec sa chance (elles font 1 à elles quatre).
      let u = h();
      let gagnant = cotes.length - 1;
      for (let k = 0; k < cotes.length; k++) {
        u -= chanceCourseBW(cotes[k]);
        if (u < 0) {
          gagnant = k;
          break;
        }
      }
      const autres = cotes.map((_, k) => k).filter((k) => k !== gagnant);
      const deraille = h() < DERAILLEMENT_BW ? autres[Math.floor(h() * autres.length)] : null;
      return { type, cotes, gagnant, deraille, graine: Math.floor(h() * 2 ** 31) };
    }
    case 'chaudiere':
      // P(explosion > m) = plancher / m : u uniforme dans ]0, 1].
      return { type, explosion: CHAUDIERE_BW.plancher / (1 - h()) };
    case 'restaurant': {
      const plats = Array.from({ length: NB_CLOCHES }, () => tirerTable(TABLE_RESTAURANT, h));
      const double = h() < DOUBLE_RESTAURANT ? Math.floor(h() * NB_CLOCHES) : null;
      const valeur = (k: number) => MENU_RESTAURANT[plats[k]] * (k === double ? 2 : 1);
      // Le chef garde le meilleur pour la fin : de la cloche la moins chère à la plus chère (égalités au hasard).
      const ordre = melanger(
        Array.from({ length: NB_CLOCHES }, (_, k) => k),
        h,
      ).sort((a, b) => valeur(a) - valeur(b));
      return { type, plats, double, ordre };
    }
    case 'express': {
      // L'ordre dans lequel la police décroche les wagons : 2 au premier tunnel, 2 au second, le dernier arrive.
      const ordre = melanger(
        Array.from({ length: NB_WAGONS }, (_, k) => k),
        h,
      );
      const decroche: (number | null)[] = Array(NB_WAGONS).fill(null);
      let r = 0;
      DECROCHES_PAR_TUNNEL.forEach((n, t) => {
        for (let j = 0; j < n; j++) decroche[ordre[r++]] = t;
      });
      return {
        type,
        paris: Array.from({ length: NB_WAGONS }, () => tirerTable(BUTIN_PARIS, h)),
        venise: Array.from({ length: NB_WAGONS }, () => tirerTable(COFFRES_VENISE, h)),
        decroche,
        coffre: tirerTable(COFFRE_DU_BARON, h),
      };
    }
  }
}
/** Le butin d'un wagon de l'Express à la fin du voyage. */
export function butinWagon(t: Extract<TirageBonusBW, { type: 'express' }>, k: number): number {
  const d = t.decroche[k];
  return t.paris[k] + (d !== 0 ? t.venise[k] : 0) + (d === null ? t.coffre : 0);
}

// ---------------------------------------------------------------------------------------------------------------
// Les étapes d'un bonus

export type EtapeBW =
  | 'chargement'
  | 'intro'
  | 'donne'
  | 'cartes'
  | 'vol'
  | 'mallettes'
  | 'grille'
  | 'sprint'
  | 'cloches'
  | 'service'
  | 'compartiments'
  | 'tournee'
  | 'route'
  | 'poursuite'
  | 'aiguille'
  | 'trajet'
  | 'terminus'
  | 'pression'
  | 'explosion'
  | 'descente'
  | 'wagons'
  | 'paris'
  | 'tunnel1'
  | 'alpes'
  | 'venise'
  | 'tunnel2'
  | 'istanbul'
  | 'revele';
export interface EtapeBonusBW {
  nom: EtapeBW;
  /** Nombre d'options à choisir (0 : on regarde). */
  choix: number;
  duree: number;
}

export interface DureesBW {
  mises: number;
  /** Les multiplicateurs se posent sur la roue, avant qu'elle tourne. */
  multiplicateurs: number;
  tour: number;
  resultat: number;
  /** L'écran de chargement avant chaque mini-jeu : le temps que chaque joueur ait toutes ses images. */
  chargement: number;
  intro: number;
  /** Temps pour choisir (cartes, mallettes, itinéraire). */
  choix: number;
  /** Le Braquage : la descente de la perceuse jusqu'au Coffre du Siècle (plus courte si l'alarme sonne avant). */
  descente: number;
  vol: number;
  poursuite: number;
  revele: number;
  /** L'Express : présentation, une gare (arrêt, coffres, départ), une embuscade (Alpes, Balkans), l'arrivée (traversee : inutilisé). */
  introExpress: number;
  /** L'intro du Braquage : l'affiche et l'échelle des butins, le temps de les lire. */
  introBraquage: number;
  /** L'intro de l'Évasion : l'affiche et les trois voitures. */
  introEvasion: number;
  /** L'Aiguillage : l'affiche et la carte, chaque aiguillage (le choix), chaque trajet jusqu'à la gare, l'arrivée. */
  introAiguillage: number;
  /** La Chaudière : l'intro, puis l'explosion (ou la pleine pression) ; la montée en pression dure ce que dit le tirage. */
  introChaudiere: number;
  explosion: number;
  aiguille: number;
  trajet: number;
  terminus: number;
  /** Le Choix du Baron : l'affiche, le mélange et la donne des neuf cartes, puis leur retournement (voir DONNE_BW). */
  introDonne: number;
  donne: number;
  reveleDonne: number;
  /** Le Pickpocket (le Bal du Grand Hôtel) : l'affiche, puis le retournement des chapeaux (le vol et le bonneteau : vol). */
  introPick: number;
  revelePick: number;
  /** La Course des draisines : la présentation des quatre équipages, puis la course (feux, coup de pistolet, sprint). */
  introCourse: number;
  sprint: number;
  /** Le Wagon-Restaurant : le chef présente le menu, puis le service (le Baron, les cloches soulevées une à une). */
  introRestaurant: number;
  service: number;
  /** Le Contrôleur : la voiture-lits, puis la tournée (les portes ouvertes une à une, les feintes). */
  introControleur: number;
  tournee: number;
  /** La Fontaine de champagne : le bar et le sabrage, puis le versement (la cascade de coupe en coupe), par versement :
   * l'étape dure versement × le nombre de versements. */
  introFontaine: number;
  /** Les Chaises musicales : l'orchestre et les invités, puis la musique (trois arrêts de 6 s). */
  introChaises: number;
  /** La Roue de Minuit : la montée au penthouse, puis un tour de roue (l'étape des tours dure tourMinuit × tours). */
  introMinuit: number;
  tourMinuit: number;
  musique: number;
  versement: number;
  gare: number;
  tunnel: number;
  traversee: number;
  arrivee: number;
}
/** La durée de la phase des multiplicateurs (le même pour tous les tirages du Top Slot). */
export const dureeMultiplicateursBW = (base: number, _t: TirageTopSlotBW[] | null) => base;
export const DUREES_BW: DureesBW = {
  mises: 10_000,
  multiplicateurs: 4_000,
  tour: 8_000,
  resultat: 6_000,
  chargement: 3_000,
  intro: 4_500,
  choix: 10_000,
  descente: descenteCasseBW(5),
  // Le Bal : le vol du collier au milieu des danseurs, l'inspecteur, puis le bonneteau des trois chapeaux.
  vol: 11_000,
  // La course à trois : le départ ensemble, la séparation, ma voiture jusqu'au barrage ou au saut (voir COURSE_BW).
  poursuite: 24_000,
  revele: 4_500,
  introExpress: 12_000,
  introBraquage: 2_500,
  introEvasion: 6_000,
  introAiguillage: 7_000,
  introChaudiere: 7_500,
  explosion: 3_000,
  aiguille: 6_000,
  trajet: 5_000,
  terminus: 7_000,
  introDonne: 2_500,
  donne: 6_000,
  reveleDonne: 7_500,
  introPick: 2_500,
  revelePick: 7_000,
  introCourse: 8_500,
  sprint: 15_000,
  introRestaurant: 9_000,
  service: 11_000,
  introControleur: 7_300,
  tournee: 17_000,
  introFontaine: 9_000,
  introChaises: 9_000,
  introMinuit: 10_000,
  tourMinuit: 7_000,
  musique: 18_000,
  versement: 9_500,
  gare: 11_000,
  // L'embuscade (Alpes, puis Balkans) : le paysage, la police à cheval, deux wagons déviés l'un après l'autre.
  tunnel: 12_000,
  traversee: 3_500,
  arrivee: 13_000,
};

/** Les étapes d'un bonus. Celles du Braquage dépendent du tirage : la descente s'arrête plus tôt si l'alarme sonne. */
export function etapesBonusBW(type: BonusBW, d: DureesBW = DUREES_BW, t?: TirageBonusBW): EtapeBonusBW[] {
  // Chaque mini-jeu commence par son écran de chargement.
  return [{ nom: 'chargement', choix: 0, duree: d.chargement }, ...etapesDuJeuBW(type, d, t)];
}
function etapesDuJeuBW(type: BonusBW, d: DureesBW, t?: TirageBonusBW): EtapeBonusBW[] {
  const e = (nom: EtapeBW, duree: number, choix = 0): EtapeBonusBW => ({ nom, choix, duree });
  switch (type) {
    case 'controleur': {
      // La tournée dure ce que dure son calendrier (au rythme des durées : plus courte dans les tests).
      const tournee = t?.type === 'controleur' ? Math.round(((calendrierControleur(t.tournee).fin + FIN_TOURNEE_CT) * d.tournee) / DUREES_TOURNEE_REF) : d.tournee;
      return [e('intro', d.introControleur), e('compartiments', d.choix, NB_COMPARTIMENTS), e('tournee', tournee), e('revele', d.revele)];
    }
    case 'course':
      return [e('intro', d.introCourse), e('grille', d.choix, NB_DRAISINES), e('sprint', d.sprint), e('revele', d.revele)];
    case 'chaudiere': {
      // La montée en pression dure jusqu'à l'explosion (au plus jusqu'à la pleine pression), au rythme de la chaudière
      // (raccourci si les durées sont raccourcies, comme dans les tests).
      const m = t?.type === 'chaudiere' ? t.explosion : CHAUDIERE_BW.max;
      const pression = Math.round((tempsChaudiere(m) * d.explosion) / DUREES_EXPLOSION_REF);
      return [e('intro', d.introChaudiere), e('pression', pression), e('explosion', d.explosion), e('revele', d.revele)];
    }
    case 'restaurant':
      return [e('intro', d.introRestaurant), e('cloches', d.choix, NB_CLOCHES), e('service', d.service), e('revele', d.revele)];
    case 'express':
      return [
        e('intro', d.introExpress),
        e('wagons', d.choix, NB_WAGONS),
        e('paris', d.gare),
        e('tunnel1', d.tunnel),
        e('venise', d.gare),
        e('tunnel2', d.tunnel),
        e('istanbul', d.arrivee),
        e('revele', d.revele),
      ];
  }
}
/** La durée de référence de l'explosion (la montée en pression suit le même rythme que les durées). */
const DUREES_EXPLOSION_REF = 3_000;
/** La durée de référence de la tournée du Contrôleur (à cette valeur, la tournée suit son calendrier à la lettre). */
const DUREES_TOURNEE_REF = 17_000;
/** Le nombre d'options de chaque étape de choix, dans l'ordre (un choix par étape). */
export const choixDuBonusBW = (type: BonusBW) => etapesBonusBW(type).filter((e) => e.choix > 0).map((e) => e.choix);

/**
 * Ce que rapporte la mise d'un bonus, d'après les choix du joueur (un indice par étape de choix). `fixe` : une part
 * fixe (un jackpot gagné en plus du multiple), que le multiplicateur de la roue ne multiplie pas.
 */
export function recompenseBonusBW(t: TirageBonusBW, choix: number[]): { x: number; jackpot?: JackpotBW; evade?: boolean; fixe?: number } {
  switch (t.type) {
    case 'controleur': {
      // Le palier atteint quand il ouvre ma porte ; la dernière, le trésor, avec son jackpot.
      const i = ordreControleur(t.tournee).indexOf(choix[0]);
      const x = PALIERS_CONTROLEUR[i];
      return i === NB_COMPARTIMENTS - 1 ? { x, jackpot: t.jackpot, fixe: VALEUR_JACKPOT_BW[t.jackpot], evade: true } : { x, evade: false };
    }
    case 'course':
      return choix[0] === t.gagnant ? { x: t.cotes[choix[0]], evade: true } : { x: PRIME_COURSE_BW, evade: false };
    case 'chaudiere': {
      // choix[0] : le sifflet, en centièmes de multiplicateur (0 : pas de sifflet, le sifflet automatique).
      const x = gainChaudiere(t, choix[0] ? choix[0] / 100 : null);
      return { x, evade: x > 0 };
    }
    case 'restaurant':
      return { x: MENU_RESTAURANT[t.plats[choix[0]]] * (choix[0] === t.double ? 2 : 1) };
    case 'express':
      return { x: butinWagon(t, choix[0]), evade: t.decroche[choix[0]] === null };
  }
}

/**
 * Le multiple final d'une récompense de bonus, multiplicateur de la roue `m` compris : un jackpot seul garde sa valeur
 * fixe ; un multiple est multiplié, et un jackpot gagné en plus (la part fixe) s'y ajoute.
 */
export const valeurRecompenseBW = (r: { x: number; jackpot?: JackpotBW; fixe?: number }, m: number) => (r.fixe !== undefined ? r.x * m + r.fixe : r.jackpot ? r.x : r.x * m);

/** Gain (mise comprise) d'une mise de `mise` qui touche un multiplicateur `x`. */
export const gainBW = (mise: number, x: number) => Math.floor((mise * Math.round(x * 100)) / 100);

// ---------------------------------------------------------------------------------------------------------------
// Ce que rend chaque mise (calcul exact) et la simulation de 100 000 manches

/**
 * Espérance (mise comprise) de ce que rapporte un bonus, quels que soient les choix : la part que les multiplicateurs
 * de la roue multiplient, et celle des jackpots (fixes).
 */
export function esperanceBonusBW(type: BonusBW): { multipliable: number; jackpots: number } {
  const separer = (t: TableBW<RecompenseBW>, facteur = 1) => {
    const total = t.reduce((s, [, p]) => s + p, 0);
    return {
      multipliable: t.reduce((s, [r, p]) => s + (r.jackpot ? 0 : (p / total) * r.x * facteur), 0),
      jackpots: t.reduce((s, [r, p]) => s + (r.jackpot ? (p / total) * r.x : 0), 0),
    };
  };
  switch (type) {
    case 'controleur': {
      // Chaque place dans l'ordre d'ouverture a la même chance ; le jackpot du trésor, une fois sur huit.
      const totalJ = JACKPOTS_BARON.reduce((s, [, p]) => s + p, 0);
      return {
        multipliable: PALIERS_CONTROLEUR.reduce((s, x) => s + x, 0) / NB_COMPARTIMENTS,
        jackpots: JACKPOTS_BARON.reduce((s, [j, p]) => s + (p / totalJ) * VALEUR_JACKPOT_BW[j], 0) / NB_COMPARTIMENTS,
      };
    }
    case 'course':
      // Le même quelle que soit la draisine choisie (les cotes sont justes).
      return { multipliable: ESPERANCE_COURSE_BW, jackpots: 0 };
    case 'chaudiere':
      // Le même quel que soit le moment du sifflet (dès ×11), sifflet automatique compris.
      return { multipliable: CHAUDIERE_BW.plancher, jackpots: 0 };
    case 'restaurant': {
      // Le plat moyen, et une chance sur six que ma cloche soit celle que le Baron dore (quand il passe).
      const total = TABLE_RESTAURANT.reduce((s, [, p]) => s + p, 0);
      const plat = TABLE_RESTAURANT.reduce((s, [p, w]) => s + (w / total) * MENU_RESTAURANT[p], 0);
      return { multipliable: plat * (1 + DOUBLE_RESTAURANT / NB_CLOCHES), jackpots: 0 };
    }
    case 'express': {
      // Le butin de Paris pour tous ; Venise pour les 3 wagons sur 5 qui passent le premier tunnel ; le Coffre du Baron
      // pour le dernier (1 sur 5).
      const restants = NB_WAGONS - DECROCHES_PAR_TUNNEL[0];
      return { multipliable: esperanceTable(BUTIN_PARIS) + (restants / NB_WAGONS) * esperanceTable(COFFRES_VENISE) + (1 / NB_WAGONS) * esperanceTable(COFFRE_DU_BARON), jackpots: 0 };
    }
  }
}
/**
 * Ce que les multiplicateurs ajoutent en moyenne à une case : le Top Slot tombe sur elle avec sa chance (sur 1 000), à
 * ×4,2 en moyenne (à l'heure de pointe, au moins ×3 : autant en moyenne).
 */
export function facteurMultiplicateursBW(c: CaseBW, pointe = false): number {
  const table = pointe ? MULTIPLICATEURS_POINTE_BW : MULTIPLICATEURS_BW;
  const e = esperanceTable(table);
  const total = CASES_TOP_SLOT_BW.reduce((s, [, p]) => s + p, 0);
  const q = (CASES_TOP_SLOT_BW.find(([x]) => x === c)?.[1] ?? 0) / total;
  return 1 + q * (e - 1);
}
/** Ce que rend chaque mise en moyenne (multiplicateurs compris). */
export function rtpBW(pointe = false): Record<CaseBW, number> {
  const F = (c: CaseBW) => facteurMultiplicateursBW(c, pointe);
  const p = (c: CaseBW) => COMPOSITION_BW[c] / NB_CASES_BW;
  const bonus = (c: BonusBW) => {
    const e = esperanceBonusBW(c);
    return p(c) * (e.multipliable * F(c) + e.jackpots);
  };
  return {
    x1: p('x1') * GAINS_CHIFFRES_BW.x1 * F('x1'),
    x2: p('x2') * GAINS_CHIFFRES_BW.x2 * F('x2'),
    x5: p('x5') * GAINS_CHIFFRES_BW.x5 * F('x5'),
    x10: p('x10') * GAINS_CHIFFRES_BW.x10 * F('x10'),
    controleur: bonus('controleur'),
    course: bonus('course'),
    chaudiere: bonus('chaudiere'),
    restaurant: bonus('restaurant'),
    express: bonus('express'),
  };
}

export interface SimulationBW {
  manches: number;
  frequences: Record<CaseBW, number>;
  /** Pour une mise de 1 sur chaque case à chaque manche : ce que chaque case a rendu, et en tout. */
  retour: Record<CaseBW, number>;
  retourTotal: number;
  /** Écart type du résultat d'une manche (mise de 1 sur chaque case). */
  volatilite: number;
  /** Répartition des multiplicateurs gagnés aux bonus. */
  multiplicateurs: Record<string, number>;
  jackpots: Record<JackpotBW, number>;
  gainMoyen: number;
}
/** Simule `n` manches avec des choix au hasard (le joueur choisit au hasard : ça ne change pas l'espérance). */
export function simulerBW(n: number, h: Hasard): SimulationBW {
  const frequences = Object.fromEntries(CASES_BW.map((c) => [c, 0])) as Record<CaseBW, number>;
  const retour = Object.fromEntries(CASES_BW.map((c) => [c, 0])) as Record<CaseBW, number>;
  const multiplicateurs: Record<string, number> = {};
  const jackpots = { mini: 0, minor: 0, major: 0, grand: 0 };
  let somme = 0;
  let somme2 = 0;
  for (let k = 0; k < n; k++) {
    const boosts = tirerMultiplicateursBW(h);
    const i = Math.floor(h() * NB_CASES_BW);
    const c = ROUE_BW[i];
    const m = multiplicateurDe(boosts, i);
    frequences[c]++;
    let x: number;
    if (!estBonusBW(c)) x = GAINS_CHIFFRES_BW[c] * m;
    else {
      const t = tirerBonusBW(c, h);
      // Au hasard (ça ne change rien en moyenne) ; à la Chaudière, un sifflet entre ×10 et ×200.
      const choix = t.type === 'chaudiere' ? [Math.round(arrondiChaudiere(10 * 20 ** h()) * 100)] : choixDuBonusBW(c).map((q) => Math.floor(h() * q));
      const r = recompenseBonusBW(t, choix);
      x = valeurRecompenseBW(r, m);
      if (r.jackpot) jackpots[r.jackpot]++;
      const cle = `${c} ×${x}`;
      multiplicateurs[cle] = (multiplicateurs[cle] ?? 0) + 1;
    }
    retour[c] += x;
    const net = x - CASES_BW.length;
    somme += net;
    somme2 += net * net;
  }
  for (const c of CASES_BW) retour[c] /= n;
  const moyenne = somme / n;
  return {
    manches: n,
    frequences,
    retour,
    retourTotal: CASES_BW.reduce((s, c) => s + retour[c], 0) / CASES_BW.length,
    volatilite: Math.sqrt(somme2 / n - moyenne * moyenne),
    multiplicateurs,
    jackpots,
    gainMoyen: moyenne,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// La grande ouverture

/** Le cadeau d'ouverture (le salon l'ouvre à la mise en ligne) ; l'événement dure aussi longtemps que lui. */
export const CADEAU_OUVERTURE_BW = 'cadeau-ouverture-baron-wheel';
export const DUREE_OUVERTURE_BW = 7 * 86_400_000;
export const MONTANT_OUVERTURE_BW = 20_000_000;

// ---------------------------------------------------------------------------------------------------------------
// La vue d'un téléphone

export type PhaseBW = 'mises' | 'multiplicateurs' | 'tour' | 'bonus' | 'resultat';

export interface JoueurBW {
  nom: string;
  avatar: number;
  mise: number;
  /** Gain de la manche (mise comprise), une fois la manche jugée. */
  gain: number | null;
  jackpot?: JackpotBW;
  moi?: true;
}

export interface VueBonusBW {
  type: BonusBW;
  etapes: EtapeBonusBW[];
  etape: number;
  /** Ce qui est déjà révélé (null : encore caché). */
  cartes?: (RecompenseBW | null)[];
  butin?: number | null;
  mallettes?: (number | null)[];
  routes?: (IssueRouteBW | null)[];
  /**
   * L'Aiguillage : le multiplicateur des terminus et les gares éclairées (dès le départ), et la prime de chaque gare
   * (null tant qu'une gare sous bâche n'est pas révélée, au passage du train à son niveau).
   */
  aiguillage?: { terminus: number[]; eclairees: boolean[][]; gares: (number | null)[][] };
  /**
   * La Chaudière : depuis combien de temps la pression monte (ms, pendant la montée), le point d'explosion (une fois
   * atteint ; au-delà de la pleine pression : elle n'a pas explosé), mon sifflet et ceux du salon (dans l'ordre).
   */
  chaudiere?: { ecoule: number | null; explosion: number | null; monSifflet: number | null; siffles: { nom: string; avatar: number; x: number; moi?: true }[] };
  /**
   * La Course des draisines : la cote de chaque draisine (dès le début), et une fois le départ donné la gagnante, celle
   * qui déraille et la graine du scénario (tout le monde voit la même course).
   */
  course?: { cotes: number[]; gagnant: number | null; deraille: number | null; graine: number | null };
  /**
   * Le Wagon-Restaurant : rien avant le service (les cloches restent fermées pendant le choix) ; au service, le plat de
   * chaque cloche, celle que le Baron dore et l'ordre où le chef les soulève.
   */
  restaurant?: { plats: PlatBW[] | null; double: number | null; ordre: number[] | null; vedette: PlatBW | null };
  /** Le Contrôleur : sa tournée et le jackpot du trésor, une fois la tournée commencée (les choix sont faits). */
  controleur?: { tournee: PassageCT[] | null; jackpot: JackpotBW | null };
  /** La Fontaine de champagne : le chemin de chaque versement (on reverse après une coupe Double), une fois le
   * versement commencé. */
  fontaine?: { versements: number[][] | null };
  /** Les Chaises musicales : l'ordre de sortie des invités, une fois la musique lancée (les paris sont faits). */
  chaises?: { ordre: number[] | null };
  /** La Roue de Minuit : les arrêts de la roue (la case sous le masque du milieu), une fois les masques choisis. */
  minuit?: { tours: number[] | null };
  /** Le Braquage : le sous-sol où s'arrête la perceuse et le jackpot du Coffre du Siècle, révélés quand elle part. */
  casse?: { etage: number; jackpot: JackpotBW | null } | null;
  /**
   * L'Express : le butin de chaque wagon à Paris et à Venise, le tunnel où il est décroché, et le Coffre du Baron (avec
   * le wagon qui l'ouvre), chacun révélé quand le train y arrive.
   */
  express?: { paris: (number | null)[]; venise: (number | null)[]; decroches: (number | null)[]; coffre: number | null; gagnant: number | null };
  /** Le multiplicateur de la roue posé sur ce bonus (1 si aucun) : il multiplie toutes ses récompenses, sauf les jackpots. */
  multiplicateur: number;
  /** Ma mise sur ce bonus, mes choix (un par étape de choix) et ma récompense une fois révélée (multiplicateur compris). */
  mise: number;
  mesChoix: (number | null)[];
  /** Combien de joueurs ont choisi chaque option, par étape de choix. */
  choixSalon: number[][];
  resultat: { x: number; jackpot?: JackpotBW; evade?: boolean; gain: number } | null;
}

export interface VueBW {
  numero: number;
  phase: PhaseBW;
  /** Millisecondes avant la fin de la phase (ou de l'étape du bonus) et sa durée. */
  reste: number | null;
  duree: number | null;
  /** L'angle de la roue au repos (degrés, sens des aiguilles d'une montre). */
  angle: number;
  /** Pendant qu'elle tourne : de quel angle à quel angle, depuis combien de temps, en combien de temps. */
  tour: { depart: number; arrivee: number; ecoule: number; duree: number } | null;
  /** La case d'arrêt (une fois la roue partie). */
  arret: number | null;
  /** Les multiplicateurs de la manche (une fois les mises fermées ; null avant), et le Top Slot qui les a tirés. */
  multiplicateurs: BoostBW[] | null;
  topSlot: TirageTopSlotBW[] | null;
  bonus: VueBonusBW | null;
  mesMises: Partial<Record<CaseBW, number>>;
  peutRefaire: boolean;
  /** Après la manche : ce que j'avais misé et ce que j'ai reçu (mise comprise). */
  bilan: { mise: number; gain: number } | null;
  joueurs: JoueurBW[];
  /** Les derniers résultats : la case, et son multiplicateur s'il en avait un. */
  historique: { c: CaseBW; x?: number }[];
  /** Combien de manches depuis la dernière sortie de chaque bonus (null : pas encore sorti depuis le démarrage). */
  depuis: Record<BonusBW, number | null>;
  /** Le plus gros gain du jour sur la roue (heure de Paris). */
  record: { nom: string; avatar: number; gain: number; c: CaseBW } | null;
  spectateurs: number;
  solde: number;
  /** Grande ouverture en cours : millisecondes avant la fin. */
  ouverture: number | null;
  /** Les événements de la gare en cours (heure de pointe, Grand Départ), et le prochain s'il commence dans l'heure. */
  evenements: EvenementEnCoursBW[];
  prochain: { type: EvenementBW; dans: number } | null;
}

/** Une ligne du journal d'un joueur (ses 20 dernières manches). */
export interface ManchesJournalBW {
  numero: number;
  c: CaseBW;
  mise: number;
  gain: number;
  solde: number;
  jackpot?: JackpotBW;
  t: number;
}
export interface JournalBW {
  manches: ManchesJournalBW[];
  /** Depuis le démarrage du serveur : manches jouées, cases sorties, jackpots. */
  salon: { manches: number; cases: Record<CaseBW, number>; jackpots: Record<JackpotBW, number> };
  /** Mes totaux (depuis le démarrage du serveur). */
  moi: { manches: number; mise: number; gain: number; bonus: Record<BonusBW, number> };
}
