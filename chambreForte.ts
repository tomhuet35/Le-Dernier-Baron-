/**
 * The Golden Heist, version « Chambre forte » : la machine vitrine du casino (5 rouleaux × 5 rangées, 3 125 voies).
 *
 * - Les symboles paient de gauche à droite sur 3, 4 ou 5 rouleaux qui se suivent (3 125 voies : une voie par
 *   combinaison de cases). Le Baron (joker) remplace tous les symboles sauf la pièce ; il ne tombe pas sur le premier
 *   rouleau.
 * - Les pièces portent une valeur (en multiples de la mise). Un Baron sur le dernier rouleau ramasse toutes les pièces
 *   visibles. 6 pièces ou plus ouvrent la Chambre forte.
 * - La Chambre forte : la même grille 5 × 5 et 3 relances ; les pièces tombées restent, et chaque nouvelle pièce remet les
 *   relances à 3. Pièces spéciales : émeraude (sa valeur va aussi dans le coffre du Baron), rubis (sa rangée devient
 *   une zone ×2), saphir (double toutes les pièces posées), or (un jackpot Mini, Minor, Major ou Maxi).
 *   Paliers : 8 pièces, les Complices (4 pièces d'un coup) ; 15 pièces, le Grand Casse (tout le butin ×2) ; 25 pièces,
 *   le jackpot GRAND.
 * - La jauge du coffre : chaque pièce la remplit d'un pas au hasard, vers un seuil secret tiré au hasard ; pleine, elle
 *   ouvre la Chambre forte (200 pièces en moyenne, de 50 à 350).
 * - Le serveur tire tout le tour, bonus compris ; le client le rejoue. Retour moyen ≈ 97 % (voir chambreForte.test.ts) :
 *   voies ≈ 37 %, ramassage ≈ 12 %, Chambre forte d'elle-même ≈ 17 % (1 tour sur 250), par la jauge ≈ 31 % (1 sur 129).
 *   Jamais de rubis à gagner : tout se paie en dollars.
 */

export const ROULEAUX_CF = 5;
export const RANGEES_CF = 5;
/** La grille du bonus : 5 × 5, comme la machine (les pièces restent à leur place). */
export const COTE_BONUS_CF = 5;
export const RELANCES_CF = 3;
export const PIECES_BONUS_CF = 6;
export const PALIER_COMPLICES = 8;
export const PALIER_GRAND_CASSE = 15;
export const PIECES_COMPLICES = 4;
export const MISES_CF = [1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000];
/** Plafond d'un tour, bonus compris (en multiples de la mise). */
export const GAIN_MAX_CF = 5_000;
/**
 * La chance du débutant (secrète : le joueur n'en est jamais averti) : pendant ses 20 premières minutes de jeu sur la
 * machine, il a 10 fois plus de chances d'ouvrir la Chambre forte. Le temps de jeu se compte de tour en tour (au plus 30 s entre deux tours).
 */
export const DUREE_DEBUTANT_CF = 20 * 60_000;
export const BOOST_DEBUTANT_CF = 10;
export const PAUSE_MAX_DEBUTANT_CF = 30_000;
/** La chance que la Chambre forte s'ouvre d'elle-même sur un tour (mesurée : environ 1 tour sur 250). */
export const CHANCE_BONUS_CF = 1 / 250;
/** Le temps de jeu compté pour un tour, selon l'écart avec le précédent. */
export const tempsDebutantCF = (ecart: number) => Math.max(0, Math.min(ecart, PAUSE_MAX_DEBUTANT_CF));
/**
 * La jauge du coffre : chaque pièce tombée sur la grille (hors Chambre forte) la remplit d'un pas tiré au hasard
 * (0,4 à 1,6, 1 en moyenne), vers un seuil secret tiré à chaque remplissage (50 à 350 pièces, 200 en moyenne) : elle
 * peut se remplir très vite comme très lentement, et le joueur ne sait jamais où il en est. Pleine, elle ouvre la
 * Chambre forte au tour même (le Baron complète à 6 pièces s'il en manque) et repart de zéro avec un nouveau seuil.
 * Gardée par joueur ; le téléphone ne reçoit que la part remplie (0 à 1), jamais le seuil.
 */
export const JAUGE_SEUIL_MIN_CF = 50;
export const JAUGE_SEUIL_MAX_CF = 350;
export interface EtatJaugeCF {
  /** Ce qui est rempli (en pièces, avec les pas au hasard). */
  n: number;
  /** Le seuil secret (0 : à tirer au prochain tour). */
  seuil: number;
}
export const tirerSeuilJauge = (h: () => number) => Math.round(JAUGE_SEUIL_MIN_CF + h() * (JAUGE_SEUIL_MAX_CF - JAUGE_SEUIL_MIN_CF));
/** La part remplie, de 0 à 1 (ce que voit le joueur). */
export const partJauge = (j: EtatJaugeCF) => (j.seuil > 0 ? Math.max(0, Math.min(0.999, Math.floor((j.n / j.seuil) * 1000) / 1000)) : 0);

export type SymboleCF = 'baron' | 'lingots' | 'tiare' | 'montre' | 'champagne' | 'pique' | 'coeur' | 'carreau' | 'trefle' | 'piece';
export const PAYANTS_CF = ['lingots', 'tiare', 'montre', 'champagne', 'pique', 'coeur', 'carreau', 'trefle'] as const;
export type PayantCF = (typeof PAYANTS_CF)[number];
export type TypePiece = 'bordeaux' | 'emeraude' | 'rubis' | 'saphir' | 'or';
export type JackpotCF = 'mini' | 'mineur' | 'majeur' | 'maxi' | 'grand';
/** Les jackpots, en multiples de la mise. */
export const JACKPOTS_CF: Record<JackpotCF, number> = { mini: 10, mineur: 25, majeur: 100, maxi: 500, grand: 2_000 };
export const ORDRE_JACKPOTS: JackpotCF[] = ['mini', 'mineur', 'grand', 'majeur', 'maxi'];

export interface PieceCF {
  type: TypePiece;
  /** En multiples de la mise (le jackpot pour une pièce d'or). */
  valeur: number;
  jackpot?: JackpotCF;
}
export interface CaseCF {
  s: SymboleCF;
  piece?: PieceCF;
}
/** [rouleau][rangée], rangée 0 en haut. */
export type GrilleCF = CaseCF[][];

/** Gains d'une voie pour 3, 4 et 5 rouleaux, en multiples de la mise (multipliés par le nombre de voies). */
export const GAINS_CF: Record<PayantCF, [number, number, number]> = {
  lingots: [0.13, 0.32, 0.96],
  tiare: [0.098, 0.26, 0.64],
  montre: [0.064, 0.19, 0.48],
  champagne: [0.05, 0.13, 0.32],
  pique: [0.026, 0.064, 0.155],
  coeur: [0.026, 0.064, 0.155],
  carreau: [0.019, 0.05, 0.13],
  trefle: [0.019, 0.05, 0.13],
};

/** Poids de chaque symbole par rouleau (le Baron est absent du premier, plus rare sur le dernier où il ramasse). */
const BASE: Record<Exclude<SymboleCF, 'baron'>, number> = { lingots: 4, tiare: 5, montre: 6, champagne: 7, pique: 10, coeur: 10, carreau: 11, trefle: 11, piece: 4.4 };
export const POIDS_CF: Record<SymboleCF, number>[] = [0, 1.4, 1.4, 1.4, 0.65].map((baron) => ({ ...BASE, baron }));

/** Valeurs des pièces (en multiples de la mise) et leurs poids : dans le jeu normal, et dans la Chambre forte. */
export const VALEURS_PIECE: [number, number][] = [
  [0.5, 34],
  [1, 26],
  [1.5, 14],
  [2, 11],
  [3, 7],
  [5, 5],
  [10, 2.4],
  [25, 0.6],
];
/** Les pièces qui tombent pendant la Chambre forte. */
export const TYPES_BONUS: [TypePiece, number][] = [
  ['bordeaux', 72],
  ['emeraude', 12],
  ['rubis', 6],
  ['saphir', 4],
  ['or', 6],
];
export const JACKPOTS_PIECE: [Exclude<JackpotCF, 'grand'>, number][] = [
  ['mini', 70],
  ['mineur', 24],
  ['majeur', 5],
  ['maxi', 1],
];
/** La chance qu'une case vide reçoive une pièce à chaque relance. */
export const CHANCE_PIECE_CF = 0.03;

const tirer = <T>(table: [T, number][], h: () => number): T => {
  const total = table.reduce((s, [, p]) => s + p, 0);
  let x = h() * total;
  for (const [v, p] of table) {
    if (x < p) return v;
    x -= p;
  }
  return table[table.length - 1][0];
};

export function tirerPiece(h: () => number, bonus: boolean): PieceCF {
  const type: TypePiece = bonus ? tirer(TYPES_BONUS, h) : 'bordeaux';
  if (type === 'or') {
    const jackpot = tirer(JACKPOTS_PIECE, h);
    return { type, valeur: JACKPOTS_CF[jackpot], jackpot };
  }
  return { type, valeur: tirer(VALEURS_PIECE, h) };
}

export function tirerGrilleCF(h: () => number): GrilleCF {
  return POIDS_CF.map((poids) =>
    Array.from({ length: RANGEES_CF }, () => {
      const s = tirer(Object.entries(poids) as [SymboleCF, number][], h);
      return s === 'piece' ? { s, piece: tirerPiece(h, false) } : { s };
    }),
  );
}

export interface VoieCF {
  symbole: PayantCF;
  rouleaux: number;
  voies: number;
  /** En dollars. */
  gain: number;
  /** Les cases gagnantes : « rouleau-rangée ». */
  cases: string[];
}

/** Les gains des voies (3 125) : pour chaque symbole, les rouleaux qui se suivent depuis la gauche. */
export function voiesCF(g: GrilleCF, mise: number): VoieCF[] {
  const out: VoieCF[] = [];
  for (const s of PAYANTS_CF) {
    const cases: string[] = [];
    let voies = 1;
    let r = 0;
    for (; r < ROULEAUX_CF; r++) {
      const ici = g[r].map((c, k) => (c.s === s || c.s === 'baron' ? k : -1)).filter((k) => k >= 0);
      if (!ici.length) break;
      voies *= ici.length;
      for (const k of ici) cases.push(`${r}-${k}`);
    }
    if (r >= 3) out.push({ symbole: s, rouleaux: r, voies, gain: Math.round(GAINS_CF[s][r - 3] * voies * mise), cases });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// La Chambre forte

export type EvenementCF =
  | { type: 'emeraude'; cle: string; valeur: number }
  | { type: 'rubis'; cle: string; rangee: number }
  | { type: 'saphir'; cle: string }
  | { type: 'jackpot'; cle: string; jackpot: JackpotCF }
  | { type: 'complices'; cles: string[] }
  | { type: 'grandCasse' }
  | { type: 'grand' };

export interface EtatBonusCF {
  /** Les pièces posées, par case « colonne-rangée » de la grille 5 × 5. */
  pieces: Record<string, PieceCF>;
  /** Les rangées en zone ×2. */
  zones: number[];
  /** Le coffre du Baron (en multiples de la mise). */
  coffre: number;
  relances: number;
  complices: boolean;
  grandCasse: boolean;
}

export interface EtapeBonusCF {
  /** Les pièces tombées à cette relance (dans l'ordre), avant les effets. */
  nouvelles: { cle: string; piece: PieceCF }[];
  evenements: EvenementCF[];
  /** L'état après la relance. */
  etat: EtatBonusCF;
}

export interface BonusCF {
  depart: EtatBonusCF;
  etapes: EtapeBonusCF[];
  /** Le détail du butin, en multiples de la mise. */
  pieces: number;
  coffre: number;
  grandCasse: boolean;
  grand: boolean;
  /** Le total en multiples de la mise (plafonné). */
  total: number;
}

const cle = (c: number, r: number) => `${c}-${r}`;
const copie = (e: EtatBonusCF): EtatBonusCF => ({ ...e, pieces: Object.fromEntries(Object.entries(e.pieces).map(([k, p]) => [k, { ...p }])), zones: [...e.zones] });

/** Le butin en cours (sans le Grand Casse ni le GRAND), en multiples de la mise. */
export function butinCF(e: EtatBonusCF): number {
  let s = e.coffre;
  for (const [k, p] of Object.entries(e.pieces)) {
    const rangee = Number(k.split('-')[1]);
    s += p.type === 'or' ? p.valeur : p.valeur * (e.zones.includes(rangee) ? 2 : 1);
  }
  return s;
}

function poser(e: EtatBonusCF, k: string, p: PieceCF, evts: EvenementCF[]) {
  e.pieces[k] = p;
  const rangee = Number(k.split('-')[1]);
  if (p.type === 'emeraude') {
    e.coffre += p.valeur;
    evts.push({ type: 'emeraude', cle: k, valeur: p.valeur });
  } else if (p.type === 'rubis') {
    if (!e.zones.includes(rangee)) e.zones.push(rangee);
    evts.push({ type: 'rubis', cle: k, rangee });
  } else if (p.type === 'saphir') {
    for (const q of Object.values(e.pieces)) if (q.type !== 'or') q.valeur *= 2;
    evts.push({ type: 'saphir', cle: k });
  } else if (p.type === 'or' && p.jackpot) evts.push({ type: 'jackpot', cle: k, jackpot: p.jackpot });
}

/** La Chambre forte, jouée d'un bout à l'autre à partir des pièces du tour (elles restent à leur place). */
export function jouerChambreForte(g: GrilleCF, h: () => number): BonusCF {
  const e: EtatBonusCF = { pieces: {}, zones: [], coffre: 0, relances: RELANCES_CF, complices: false, grandCasse: false };
  g.forEach((col, c) => col.forEach((x, r) => x.piece && (e.pieces[cle(c, r)] = { ...x.piece })));
  const toutes = Array.from({ length: COTE_BONUS_CF * COTE_BONUS_CF }, (_, i) => cle(i % COTE_BONUS_CF, Math.floor(i / COTE_BONUS_CF)));
  // Ouverte par la jauge avec moins de 6 pièces : le Baron en ajoute (des pièces ordinaires) jusqu'à 6.
  const vides = toutes.filter((k) => !e.pieces[k]);
  while (Object.keys(e.pieces).length < PIECES_BONUS_CF && vides.length) {
    const k = vides.splice(Math.floor(h() * vides.length), 1)[0];
    e.pieces[k] = { type: 'bordeaux', valeur: tirer(VALEURS_PIECE, h) };
  }
  const depart = copie(e);
  const etapes: EtapeBonusCF[] = [];
  while (e.relances > 0 && Object.keys(e.pieces).length < toutes.length) {
    const evenements: EvenementCF[] = [];
    const nouvelles: { cle: string; piece: PieceCF }[] = [];
    // Rangée par rangée, de haut en bas : chaque case vide a sa chance.
    for (let r = 0; r < COTE_BONUS_CF; r++)
      for (let c = 0; c < COTE_BONUS_CF; c++) {
        const k = cle(c, r);
        if (e.pieces[k] || h() >= CHANCE_PIECE_CF) continue;
        const p = tirerPiece(h, true);
        nouvelles.push({ cle: k, piece: { ...p } });
        poser(e, k, p, evenements);
      }
    let n = Object.keys(e.pieces).length;
    if (!e.complices && n >= PALIER_COMPLICES && n < toutes.length) {
      e.complices = true;
      const vides = toutes.filter((k) => !e.pieces[k]);
      const cles: string[] = [];
      for (let i = 0; i < PIECES_COMPLICES && vides.length; i++) {
        const k = vides.splice(Math.floor(h() * vides.length), 1)[0];
        const p: PieceCF = { type: 'bordeaux', valeur: tirer(VALEURS_PIECE, h) };
        e.pieces[k] = p;
        cles.push(k);
        nouvelles.push({ cle: k, piece: { ...p } });
      }
      evenements.push({ type: 'complices', cles });
      n = Object.keys(e.pieces).length;
    }
    if (!e.grandCasse && n >= PALIER_GRAND_CASSE) {
      e.grandCasse = true;
      evenements.push({ type: 'grandCasse' });
    }
    e.relances = nouvelles.length ? RELANCES_CF : e.relances - 1;
    if (n >= toutes.length) evenements.push({ type: 'grand' });
    etapes.push({ nouvelles, evenements, etat: copie(e) });
  }
  const grand = Object.keys(e.pieces).length >= toutes.length;
  const pieces = butinCF(e) - e.coffre;
  const brut = (pieces + e.coffre) * (e.grandCasse ? 2 : 1) + (grand ? JACKPOTS_CF.grand : 0);
  return { depart, etapes, pieces, coffre: e.coffre, grandCasse: e.grandCasse, grand, total: Math.min(GAIN_MAX_CF, brut) };
}

// ---------------------------------------------------------------------------------------------------------------
// Un tour

export interface TourCF {
  grille: GrilleCF;
  voies: VoieCF[];
  /** Le Baron du dernier rouleau ramasse les pièces visibles (sans bonus). */
  collecte: { cases: string[]; gain: number } | null;
  bonus: BonusCF | null;
  /** Le gain du bonus en dollars. */
  gainBonus: number;
  /** Tout ce que le tour rapporte, en dollars. */
  gain: number;
  /**
   * La jauge du coffre, telle que le joueur la voit : la part remplie avant et après le tour (0 à 1), les pièces qui
   * l'ont remplie, et `pleine` : c'est elle qui ouvre la Chambre forte. `etat` : l'état secret à garder (le serveur
   * l'enlève avant d'envoyer le tour).
   */
  jauge: { avant: number; apres: number; ajout: number; pleine: boolean; etat?: EtatJaugeCF };
}

const nbPieces = (g: GrilleCF) => g.reduce((n, col) => n + col.filter((c) => c.piece).length, 0);

/**
 * Un tour. `boost` multiplie la chance d'ouvrir la Chambre forte (la chance du débutant) : si la grille tirée ne
 * l'ouvre pas, on la remplace, avec la bonne probabilité, par une grille tirée parmi celles qui l'ouvrent.
 */
export function jouerCF(mise: number, h: () => number, boost = 1, jauge: EtatJaugeCF = { n: 0, seuil: 0 }): TourCF {
  let grille = tirerGrilleCF(h);
  if (boost > 1 && nbPieces(grille) < PIECES_BONUS_CF && h() < ((boost - 1) * CHANCE_BONUS_CF) / (1 - CHANCE_BONUS_CF)) {
    for (let i = 0; i < 20_000; i++) {
      const g = tirerGrilleCF(h);
      if (nbPieces(g) >= PIECES_BONUS_CF) {
        grille = g;
        break;
      }
    }
  }
  const voies = voiesCF(grille, mise);
  const pieces: string[] = [];
  let valeur = 0;
  grille.forEach((col, r) => col.forEach((c, k) => c.piece && (pieces.push(`${r}-${k}`), (valeur += c.piece.valeur))));
  // La jauge : les pièces du tour la remplissent (sauf quand la Chambre forte s'ouvre d'elle-même).
  const naturel = pieces.length >= PIECES_BONUS_CF;
  const j0: EtatJaugeCF = { n: Math.max(0, jauge.n), seuil: jauge.seuil > 0 ? jauge.seuil : tirerSeuilJauge(h) };
  const ajout = naturel ? 0 : pieces.length;
  let n = j0.n;
  for (let i = 0; i < ajout; i++) n += 0.4 + h() * 1.2;
  n = Math.round(n * 100) / 100;
  const pleine = ajout > 0 && n >= j0.seuil;
  const j1: EtatJaugeCF = pleine ? { n: 0, seuil: tirerSeuilJauge(h) } : { n, seuil: j0.seuil };
  const bonus = naturel || pleine ? jouerChambreForte(grille, h) : null;
  const collecte = !bonus && pieces.length && grille[ROULEAUX_CF - 1].some((c) => c.s === 'baron') ? { cases: pieces, gain: Math.round(valeur * mise) } : null;
  const gainBonus = bonus ? Math.round(bonus.total * mise) : 0;
  const brut = voies.reduce((s, v) => s + v.gain, 0) + (collecte?.gain ?? 0) + gainBonus;
  return { grille, voies, collecte, bonus, gainBonus, gain: Math.min(brut, GAIN_MAX_CF * mise), jauge: { avant: partJauge(j0), apres: pleine ? 1 : partJauge(j1), ajout, pleine, etat: j1 } };
}
