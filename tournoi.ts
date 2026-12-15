/**
 * Les tournois éclair du casino : un tournoi de 15 minutes en continu, sur tous les jeux à la fois.
 *
 * Le score se compte en multiples de la mise (le gain d'un coup divisé par sa mise) : un joueur du niveau 5 peut battre
 * un niveau 300. La règle change à chaque tournoi (4 règles, en boucle) ; un tournoi sur 8 est un Grand Tournoi
 * (cagnotte doublée). La cagnotte : un fond de base plus 2 % de toutes les mises jouées pendant le tournoi ; le podium
 * se la partage (60 / 25 / 15 %) et reçoit des rubis. Quand il y a peu de monde, des joueurs de remplissage (bots)
 * complètent le classement : leurs scores sont tirés d'une graine (le numéro du tournoi), identiques après un
 * redémarrage, et ce qu'ils « gagnent » n'est versé à personne.
 *
 * Un coup : une mise et ce qu'elle rapporte (un bonus versé plus tard s'ajoute au même coup). Aux jeux où l'on pose
 * plusieurs mises pour un même tirage (tables, roues, Chute des Écus), les mises posées à la suite, avant le premier gain
 * et dans les 25 secondes, forment un seul coup.
 */
import type { JeuCasino } from './profilCasino';

export type RegleTournoi = 'multi' | 'bonus' | 'serie' | 'unique';
export const REGLES_TOURNOI: RegleTournoi[] = ['multi', 'bonus', 'serie', 'unique'];

export const TOURNOI = {
  duree: 15 * 60_000,
  /** Le premier tournoi (les suivants s'enchaînent toutes les 15 minutes). */
  origine: Date.parse('2026-12-14T00:00:00+01:00'),
  /** Un coup ne compte pas plus de ×500 (×1 000 pour la règle « coup unique »). */
  plafond: 500,
  plafondUnique: 1000,
  /** Règle « multi » : la somme des 5 meilleurs coups. */
  meilleurs: 5,
  /** Règle « bonus » : les coups à ×20 ou plus. */
  seuilBonus: 20,
  /** Cagnotte : fond de base plus cette part des mises du tournoi. */
  base: 50_000_000,
  part: 0.02,
  /** Un tournoi sur 8 est un Grand Tournoi : cagnotte doublée. */
  grandTous: 8,
  repartition: [0.6, 0.25, 0.15],
  rubisPodium: 10,
  /** Podiums payés par jour et par joueur. */
  payesJour: 5,
  /** Les joueurs (réels et bots) au classement : des bots complètent jusqu'à ce nombre. */
  remplissage: 8,
  /** Fenêtre d'un coup à plusieurs mises (tables, roues). */
  fenetreGroupe: 25_000,
} as const;

/** Les jeux où un même tirage peut recevoir plusieurs mises. */
const JEUX_GROUPES: ReadonlySet<JeuCasino> = new Set<JeuCasino>(['blackjack', 'roulette', 'folleNuit', 'coffres', 'couronne', 'chute', 'course', 'baronWheel']);

export interface CreneauTournoi {
  index: number;
  debut: number;
  fin: number;
  regle: RegleTournoi;
  grand: boolean;
}

/** Le tournoi en cours à l'instant t. */
export function tournoiA(t: number): CreneauTournoi {
  const index = Math.floor((t - TOURNOI.origine) / TOURNOI.duree);
  const debut = TOURNOI.origine + index * TOURNOI.duree;
  return { index, debut, fin: debut + TOURNOI.duree, regle: REGLES_TOURNOI[((index % 4) + 4) % 4], grand: ((index % TOURNOI.grandTous) + TOURNOI.grandTous) % TOURNOI.grandTous === TOURNOI.grandTous - 1 };
}

/** La cagnotte d'un tournoi, selon les mises jouées. */
export const cagnotteTournoi = (mises: number, grand: boolean) => Math.round((TOURNOI.base + mises * TOURNOI.part) * (grand ? 2 : 1));

// ---------------------------------------------------------------------------------------------------------------
// Le score d'un joueur

export interface EtatTournoi {
  /** Le multiple de chaque coup, dans l'ordre (le dernier peut encore monter). */
  coups: number[];
  serie: number;
  meilleureSerie: number;
  /** Le coup en cours : son jeu, sa mise, ce qu'il a rapporté, son début ; compte = mise suffisante. */
  courant: { jeu: JeuCasino; mise: number; gain: number; debut: number; compte: boolean; gagnant: boolean } | null;
  /** Le moment où le score a atteint sa valeur actuelle (départage). */
  atteint: number;
}

export const etatTournoiVide = (): EtatTournoi => ({ coups: [], serie: 0, meilleureSerie: 0, courant: null, atteint: 0 });

/** Une mise : un nouveau coup (ou la suite du coup en cours, aux tables). miseMin : en dessous, le coup ne compte pas. */
export function noterMiseTournoi(e: EtatTournoi, jeu: JeuCasino, mise: number, t: number, miseMin: number) {
  if (!(mise > 0)) return;
  const c = e.courant;
  if (c && c.jeu === jeu && c.gain === 0 && JEUX_GROUPES.has(jeu) && t - c.debut < TOURNOI.fenetreGroupe) {
    c.mise += mise;
    c.compte = c.mise >= miseMin;
    return;
  }
  // Le coup précédent se referme : perdu, il casse la série.
  if (c && !c.gagnant) e.serie = 0;
  e.courant = { jeu, mise, gain: 0, debut: t, compte: mise >= miseMin, gagnant: false };
  e.coups.push(0);
}

/** Un gain : il s'ajoute au coup en cours de ce jeu. Rend vrai si le score a pu changer. */
export function noterGainTournoi(e: EtatTournoi, jeu: JeuCasino, gain: number): boolean {
  const c = e.courant;
  if (!c || c.jeu !== jeu || !(gain > 0)) return false;
  c.gain += gain;
  if (!c.compte) return false;
  e.coups[e.coups.length - 1] = c.gain / c.mise;
  if (!c.gagnant && c.gain > c.mise) {
    c.gagnant = true;
    e.serie++;
    e.meilleureSerie = Math.max(e.meilleureSerie, e.serie);
  }
  return true;
}

const arrondi = (x: number) => Math.round(x * 10) / 10;

/** Le score selon la règle. */
export function scoreTournoi(regle: RegleTournoi, coups: number[], meilleureSerie: number): number {
  if (regle === 'serie') return meilleureSerie;
  if (regle === 'bonus') return coups.filter((m) => m >= TOURNOI.seuilBonus).length;
  if (regle === 'unique') return arrondi(Math.min(TOURNOI.plafondUnique, Math.max(0, ...coups)));
  const tries = coups.map((m) => Math.min(TOURNOI.plafond, m)).sort((a, b) => b - a);
  return arrondi(tries.slice(0, TOURNOI.meilleurs).reduce((s, m) => s + m, 0));
}

// ---------------------------------------------------------------------------------------------------------------
// Les bots

/** Un hasard reproductible tiré d'un texte. */
export function aleaTournoi(texte: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Le multiple d'un coup de machine typique (beaucoup de coups perdus, quelques bonus, de rares très gros coups). */
export function coupTypique(h: () => number): number {
  const r = h();
  if (r < 0.66) return 0;
  if (r < 0.9) return 0.2 + h() * 1.1;
  if (r < 0.987) return 1.5 + h() ** 2 * 7;
  if (r < 0.9985) return 10 + h() ** 2 * 40;
  return 50 + h() * 200;
}

export interface BotTournoi {
  /** Rang du bot dans l'ordre de remplissage du tournoi (0 : le premier appelé). */
  ordre: number;
  /** Coups par minute, et la minute où il arrive (il joue ensuite jusqu'à la fin). */
  rythme: number;
  arrivee: number;
}

/** Les bots d'un tournoi : leur ordre d'appel et leur rythme (les deux premiers sont des habitués acharnés). */
export function botsTournoi(index: number, profils: number): BotTournoi[] {
  const h = aleaTournoi(`tournoi|${index}|bots`);
  const ordre = Array.from({ length: profils }, (_, i) => ({ i, cle: h() })).sort((a, b) => a.cle - b.cle);
  return ordre.map((o, k) => ({ ordre: o.i, rythme: k < 2 ? 13 + h() * 5 : 5 + h() * 6, arrivee: k < 2 ? h() * 1.5 : h() * 7 }));
}

/** Le score d'un bot à l'instant t du tournoi (ms depuis son début), rejoué depuis la graine. */
export function scoreBot(index: number, regle: RegleTournoi, bot: BotTournoi, ecoule: number): { score: number; atteint: number } {
  const h = aleaTournoi(`tournoi|${index}|${bot.ordre}`);
  const pas = 60_000 / bot.rythme;
  const coups: number[] = [];
  let serie = 0;
  let meilleure = 0;
  let score = 0;
  let atteint = 0;
  for (let t = bot.arrivee * 60_000 + h() * pas; t <= Math.min(ecoule, TOURNOI.duree); t += pas * (0.6 + h() * 0.8)) {
    const m = coupTypique(h);
    coups.push(m);
    serie = m > 1 ? serie + 1 : 0;
    meilleure = Math.max(meilleure, serie);
    const s = scoreTournoi(regle, coups, meilleure);
    if (s !== score) {
      score = s;
      atteint = t;
    }
  }
  return { score, atteint };
}

// ---------------------------------------------------------------------------------------------------------------
// Ce que voit le téléphone

export interface LigneTournoi {
  rang: number;
  nom: string;
  avatar: number;
  score: number;
  moi?: boolean;
}

export interface VueTournoi {
  index: number;
  debut: number;
  fin: number;
  regle: RegleTournoi;
  grand: boolean;
  cagnotte: number;
  /** Les 10 premiers. */
  top: LigneTournoi[];
  /** Ma ligne (même hors du top 10), null si je n'ai pas encore joué. */
  moi: LigneTournoi | null;
  participants: number;
  /** Le tournoi suivant (sa règle, Grand Tournoi ou non). */
  suivant: { regle: RegleTournoi; grand: boolean };
  /** Le dernier tournoi fini : son podium, et ce que j'y ai gagné. */
  dernier: { index: number; regle: RegleTournoi; podium: LigneTournoi[]; gain: number; rubis: number; rang: number | null } | null;
}

/** Le score affiché selon la règle (×, nombre de gros coups, série). */
export function texteScore(regle: RegleTournoi, score: number): string {
  if (regle === 'bonus') return `${score}`;
  if (regle === 'serie') return `${score}`;
  return `×${score.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`;
}
