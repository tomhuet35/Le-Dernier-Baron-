/**
 * Le Carnet du Baron : le passe de saison du Salon privé.
 *
 * - Une saison de carnet dure un mois (du 1er à 0 h au 1er du mois suivant, heure de Paris). La première, « L'Hiver à
 *   Monte-Carlo », court du 16 décembre 2026 au 31 janvier 2027. Elle ne dépend pas des saisons du jeu (remises à zéro).
 * - 50 paliers de POINTS_PALIER points de prestige. Deux voies : la voie gratuite, pour tous, et la voie Prestige,
 *   achetée PRIX_PRESTIGE rubis pour la saison (elle rapporte tout de suite les paliers déjà franchis). Chaque palier
 *   franchi se réclame (un par un, ou tous d'un coup) ; on peut réclamer jusqu'à la fin de la saison.
 * - Les points : en jouant (chaque mise, selon sa taille par rapport à la mise maximale du niveau ; plafonné par jour,
 *   compté double au jeu à l'affiche), en remplissant les contrats (du jour, les trois, les gros coups de la semaine) et
 *   les 3 défis de la semaine du carnet.
 * - Après le palier 50 : un coffre bonus tous les POINTS_BONUS points.
 *
 * Ce fichier est pur : le serveur (server/salonCasino.ts) tient l'état, verse les rubis, les dollars, les morceaux
 * d'album, les boosts, le cadre et la tenue.
 */
import { avancerContrats, dollarsContrat, tirerContrats, type Contrat, type EvenementJeu, type JeuxOuverts } from './contrats';
export { CADRES_PASSE } from './marche';

export const PALIERS_PASSE = 50;
export const POINTS_PALIER = 1_500;
export const PRIX_PRESTIGE = 300;
/** Points gagnés en jouant : au plus ce nombre par jour (heure de Paris). */
export const PLAFOND_JEU_JOUR = 1_500;
export const POINTS_CONTRAT = 300;
export const POINTS_TOUS_CONTRATS = 500;
export const POINTS_GROS_COUP = 1_500;
export const POINTS_DEFI = 2_000;
export const DEFIS_SEMAINE = 3;
/** Après le dernier palier : un coffre bonus tous les… */
export const POINTS_BONUS = 2_000;
export const BONUS_MAX = 100;

// ---------------------------------------------------------------------------------------------------------------
// Les saisons du carnet

export interface SaisonPasse {
  id: string;
  /** Premier jour, et le jour qui suit le dernier (« 2026-12-16 », heure de Paris). */
  debut: string;
  fin: string;
  nom: [string, string];
  /** La tenue du palier 50 de la voie Prestige (Tailleur), ou null (des rubis à la place). */
  tenue: number | null;
  /** Le cadre d'avatar du palier 15 de la voie Prestige. */
  cadre: string;
  /** Les images : couverture, fond (paysage et portrait). */
  couverture: string;
}
export const SAISONS_PASSE: SaisonPasse[] = [
  { id: 'hiver-2027', debut: '2026-12-16', fin: '2027-02-01', nom: ['L’Hiver à Monte-Carlo', 'Winter in Monte-Carlo'], tenue: 24, cadre: 'hiver', couverture: 'passe-couverture' },
];
const MOIS: [string, string][] = [
  ['Janvier', 'January'], ['Février', 'February'], ['Mars', 'March'], ['Avril', 'April'], ['Mai', 'May'], ['Juin', 'June'],
  ['Juillet', 'July'], ['Août', 'August'], ['Septembre', 'September'], ['Octobre', 'October'], ['Novembre', 'November'], ['Décembre', 'December'],
];
/** La saison du carnet qui contient ce jour (une saison prévue, sinon la saison du mois). */
export function saisonPasse(jour: string): SaisonPasse {
  const s = SAISONS_PASSE.find((x) => x.debut <= jour && jour < x.fin);
  if (s) return s;
  const [an, mois] = jour.split('-').map(Number);
  const suivant = mois === 12 ? `${an + 1}-01-01` : `${an}-${String(mois + 1).padStart(2, '0')}-01`;
  const m = MOIS[mois - 1];
  return { id: `mois-${an}-${String(mois).padStart(2, '0')}`, debut: `${an}-${String(mois).padStart(2, '0')}-01`, fin: suivant, nom: [`La Saison du Baron, ${m[0].toLowerCase()} ${an}`, `The Baron’s Season, ${m[1]} ${an}`], tenue: null, cadre: 'saison', couverture: 'passe-couverture' };
}

// ---------------------------------------------------------------------------------------------------------------
// Les récompenses

export type ObjetPasse =
  | { type: 'dollars'; n: number }
  | { type: 'rubis'; n: number }
  | { type: 'morceau'; n: number }
  | { type: 'boost'; minutes: number }
  | { type: 'cadre'; id: string }
  | { type: 'tenue'; n: number }
  | { type: 'coffre'; sorte: 'bronze' | 'or' | 'bonus' };
export type Voie = 'libre' | 'prestige';

/** Ce que contient un coffre (dollars selon le niveau du joueur). */
export function contenuCoffre(sorte: 'bronze' | 'or' | 'bonus', niveau: number): ObjetPasse[] {
  const d = dollarsContrat(niveau);
  if (sorte === 'or') return [{ type: 'dollars', n: 10 * d }, { type: 'rubis', n: 10 }, { type: 'morceau', n: 3 }];
  if (sorte === 'bonus') return [{ type: 'dollars', n: 3 * d }, { type: 'rubis', n: 2 }, { type: 'morceau', n: 1 }];
  return [{ type: 'dollars', n: 5 * d }, { type: 'rubis', n: 3 }, { type: 'morceau', n: 2 }];
}

/**
 * La récompense d'un palier (1 à 50) sur une voie. La voie Prestige rend ses 300 rubis avant le palier 30 (10 rubis par
 * palier jusque-là), puis donne des boosts, des dollars, son cadre (palier 15) et sa tenue (palier 50).
 */
export function recompensePalier(k: number, voie: Voie, s: SaisonPasse, niveau: number): ObjetPasse[] {
  const d = dollarsContrat(niveau);
  if (voie === 'libre') {
    if (k === PALIERS_PASSE) return [{ type: 'coffre', sorte: 'bronze' }, { type: 'rubis', n: 20 }];
    if (k % 10 === 0) return [{ type: 'coffre', sorte: 'bronze' }];
    if (k % 5 === 0) return [{ type: 'rubis', n: 5 }];
    if (k % 3 === 0) return [{ type: 'morceau', n: 1 }];
    return [{ type: 'dollars', n: d * (1 + Math.floor(k / 10)) }];
  }
  if (k === PALIERS_PASSE) return s.tenue ? [{ type: 'tenue', n: s.tenue }, { type: 'rubis', n: 30 }] : [{ type: 'rubis', n: 100 }, { type: 'coffre', sorte: 'or' }];
  const extra: ObjetPasse[] = k % 10 === 0 ? [{ type: 'coffre', sorte: 'or' }] : [];
  if (k === 15) return [{ type: 'cadre', id: s.cadre }, { type: 'rubis', n: 10 }];
  if (k <= 30) return [{ type: 'rubis', n: 10 }, ...extra];
  if (k % 2 === 1) return [{ type: 'boost', minutes: 30 }, ...extra];
  return [{ type: 'dollars', n: 3 * d * (1 + Math.floor(k / 10)) }, ...extra];
}

// ---------------------------------------------------------------------------------------------------------------
// L'état d'un joueur

export interface EtatPasse {
  /** La saison du carnet (vide : jamais ouvert). */
  saison: string;
  points: number;
  prestige: boolean;
  /** Les paliers réclamés, sur chaque voie (bit k−1 du palier k). */
  libre: number[];
  prestigeReclames: number[];
  /** Les coffres bonus (après le palier 50) déjà réclamés. */
  bonus: number;
  /** Les points gagnés en jouant ce jour-là (plafond). */
  jour: string;
  jeuJour: number;
  /** Les défis de la semaine du carnet. */
  semaine: string;
  defis: Contrat[];
}
export const passeVide = (): EtatPasse => ({ saison: '', points: 0, prestige: false, libre: [], prestigeReclames: [], bonus: 0, jour: '', jeuJour: 0, semaine: '', defis: [] });

export const palierAtteint = (points: number) => Math.min(PALIERS_PASSE, Math.floor(Math.max(0, points) / POINTS_PALIER));
export const bonusDisponibles = (points: number) => Math.min(BONUS_MAX, Math.max(0, Math.floor((points - PALIERS_PASSE * POINTS_PALIER) / POINTS_BONUS)));
const liste = (e: EtatPasse, voie: Voie) => (voie === 'libre' ? e.libre : e.prestigeReclames);
export const estReclame = (e: EtatPasse, voie: Voie, k: number) => liste(e, voie).includes(k);
/** Ce qu'on peut réclamer tout de suite (nombre de récompenses). */
export function aReclamer(e: EtatPasse): number {
  const n = palierAtteint(e.points);
  let r = 0;
  for (let k = 1; k <= n; k++) {
    if (!e.libre.includes(k)) r++;
    if (e.prestige && !e.prestigeReclames.includes(k)) r++;
  }
  return r + Math.max(0, bonusDisponibles(e.points) - e.bonus);
}

/** Les défis de la semaine : 3 contrats du jour, objectifs ×4 (un seul pour les victoires et les gros gains : ×3). */
export function tirerDefis(hasard: (n: number) => number, niveau: number, ouvert?: JeuxOuverts): Contrat[] {
  return tirerContrats(hasard, DEFIS_SEMAINE, niveau, ['trois-jeux'], ouvert).map((c) => ({ ...c, cible: c.cible * (c.cible === 1 ? 3 : 4) }));
}

/** Nouvelle saison, nouveau jour, nouvelle semaine : remet ce qu'il faut à zéro. Rend true si l'état a changé. */
export function rafraichirPasse(e: EtatPasse, jour: string, semaine: string, defis: () => Contrat[]): boolean {
  let change = false;
  const s = saisonPasse(jour);
  if (e.saison !== s.id) {
    Object.assign(e, passeVide(), { saison: s.id });
    change = true;
  }
  if (e.jour !== jour) {
    e.jour = jour;
    e.jeuJour = 0;
    change = true;
  }
  if (e.semaine !== semaine) {
    e.semaine = semaine;
    e.defis = defis();
    change = true;
  }
  return change;
}

/** Points d'une mise : 4 à 10, selon sa taille (10 dès 10 % de la mise maximale du niveau). */
export function pointsMise(mise: number, miseMax: number): number {
  if (!(mise > 0)) return 0;
  return Math.round(4 + 6 * Math.min(1, mise / Math.max(1, miseMax * 0.1)));
}
/** Ajoute les points d'une mise (plafond du jour ; ×2 au jeu à l'affiche). Rend les points ajoutés. */
export function noterMisePasse(e: EtatPasse, mise: number, miseMax: number, affiche: boolean): number {
  const p = Math.min(PLAFOND_JEU_JOUR - e.jeuJour, pointsMise(mise, miseMax) * (affiche ? 2 : 1));
  if (p <= 0) return 0;
  e.jeuJour += p;
  e.points += p;
  return p;
}
/** Les contrats remplis (du jour, les trois, gros coups) : leurs points. Rend les points ajoutés. */
export function noterContratsPasse(e: EtatPasse, r: { contrats: { semaine: boolean }[]; tous: boolean }): number {
  const p = r.contrats.reduce((s, c) => s + (c.semaine ? POINTS_GROS_COUP : POINTS_CONTRAT), 0) + (r.tous ? POINTS_TOUS_CONTRATS : 0);
  e.points += p;
  return p;
}
/** Un événement des jeux fait avancer les défis de la semaine du carnet. Rend les défis remplis. */
export function noterDefisPasse(e: EtatPasse, ev: EvenementJeu): Contrat[] {
  e.defis = e.defis.map((x) => ({ ...x }));
  const finis = avancerContrats(e.defis, ev, false);
  e.points += finis.length * POINTS_DEFI;
  return finis;
}

export type ResultatReclamer = { ok: true; objets: ObjetPasse[] } | { ok: false; raison: 'pas-atteint' | 'deja' | 'prestige' };
/** Réclamer la récompense d'un palier (k de 1 à 50), ou le prochain coffre bonus (k = 0). */
export function reclamer(e: EtatPasse, voie: Voie, k: number, s: SaisonPasse, niveau: number): ResultatReclamer {
  if (k === 0) {
    if (e.bonus >= bonusDisponibles(e.points)) return { ok: false, raison: 'pas-atteint' };
    e.bonus++;
    return { ok: true, objets: [{ type: 'coffre', sorte: 'bonus' }] };
  }
  if (!Number.isInteger(k) || k < 1 || k > PALIERS_PASSE || k > palierAtteint(e.points)) return { ok: false, raison: 'pas-atteint' };
  if (voie === 'prestige' && !e.prestige) return { ok: false, raison: 'prestige' };
  if (estReclame(e, voie, k)) return { ok: false, raison: 'deja' };
  if (voie === 'libre') e.libre = [...e.libre, k];
  else e.prestigeReclames = [...e.prestigeReclames, k];
  return { ok: true, objets: recompensePalier(k, voie, s, niveau) };
}
/** Tout ce qui attend d'être réclamé, d'un coup. */
export function reclamerTout(e: EtatPasse, s: SaisonPasse, niveau: number): ObjetPasse[] {
  const out: ObjetPasse[] = [];
  const n = palierAtteint(e.points);
  for (let k = 1; k <= n; k++) {
    for (const v of ['libre', 'prestige'] as const) {
      const r = reclamer(e, v, k, s, niveau);
      if (r.ok) out.push(...r.objets);
    }
  }
  for (let r = reclamer(e, 'libre', 0, s, niveau); r.ok; r = reclamer(e, 'libre', 0, s, niveau)) out.push(...r.objets);
  return out;
}

/** Ouvre les coffres : la liste finale de ce qui est versé (dollars et rubis additionnés, morceaux comptés). */
export function deballer(objets: ObjetPasse[], niveau: number): { dollars: number; rubis: number; morceaux: number; boosts: number; cadres: string[]; tenues: number[] } {
  const r = { dollars: 0, rubis: 0, morceaux: 0, boosts: 0, cadres: [] as string[], tenues: [] as number[] };
  const ajouter = (o: ObjetPasse) => {
    if (o.type === 'dollars') r.dollars += o.n;
    else if (o.type === 'rubis') r.rubis += o.n;
    else if (o.type === 'morceau') r.morceaux += o.n;
    else if (o.type === 'boost') r.boosts += o.minutes;
    else if (o.type === 'cadre') r.cadres.push(o.id);
    else if (o.type === 'tenue') r.tenues.push(o.n);
    else contenuCoffre(o.sorte, niveau).forEach(ajouter);
  };
  objets.forEach(ajouter);
  return r;
}

export function normaliserPasse(v: unknown): EtatPasse {
  const e = passeVide();
  if (!v || typeof v !== 'object') return e;
  const x = v as Record<string, unknown>;
  const n = (y: unknown, max: number) => (typeof y === 'number' && Number.isFinite(y) ? Math.max(0, Math.min(max, Math.floor(y))) : 0);
  const paliers = (y: unknown) => (Array.isArray(y) ? [...new Set(y.filter((k): k is number => Number.isInteger(k) && k >= 1 && k <= PALIERS_PASSE))] : []);
  e.saison = typeof x.saison === 'string' ? x.saison.slice(0, 40) : '';
  e.points = n(x.points, 1e9);
  e.prestige = x.prestige === true;
  e.libre = paliers(x.libre);
  e.prestigeReclames = paliers(x.prestigeReclames);
  e.bonus = n(x.bonus, BONUS_MAX);
  e.jour = typeof x.jour === 'string' ? x.jour.slice(0, 12) : '';
  e.jeuJour = n(x.jeuJour, PLAFOND_JEU_JOUR);
  e.semaine = typeof x.semaine === 'string' ? x.semaine.slice(0, 12) : '';
  e.defis = Array.isArray(x.defis)
    ? x.defis
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string')
        .slice(0, DEFIS_SEMAINE)
        .map((c) => ({ id: String(c.id), cible: Math.max(1, n(c.cible, 1e18)), progres: n(c.progres, 1e18), fait: c.fait === true }))
    : [];
  return e;
}

/** Ce que le téléphone reçoit. */
export interface VuePasse {
  saison: SaisonPasse;
  /** Fin de la saison (ms). */
  fin: number;
  points: number;
  palier: number;
  prestige: boolean;
  libre: number[];
  prestigeReclames: number[];
  bonus: number;
  bonusDisponibles: number;
  jeuJour: number;
  defis: Contrat[];
  aReclamer: number;
  /** Les récompenses des 50 paliers, sur chaque voie (pour ce niveau). */
  piste: { libre: ObjetPasse[]; prestige: ObjetPasse[] }[];
  rubis: number;
}
