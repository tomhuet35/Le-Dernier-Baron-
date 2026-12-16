/**
 * Le Grand Prix de Monaco 1929 (Salon privé) : une machine à rouleaux variables.
 *
 * - 6 rouleaux de 2 à 6 cases (2 à 5 sous la tribune), et la tribune (4 cases) au-dessus des rouleaux 2 à 5 : jusqu'à
 *   46 656 façons de gagner.
 *   Un symbole paie s'il est sur 3 rouleaux qui se suivent ou plus, depuis la gauche (n'importe où sur chaque rouleau).
 *   Le Baron au volant (tribune seulement) remplace tous les symboles qui paient.
 * - Les cascades : les symboles gagnants disparaissent, ceux du dessus tombent, de nouveaux arrivent ; on recompte.
 * - Le Turbo (un bolide change un rouleau en symbole fort), les Stands (3 clés : le mini-jeu des pneus), le drapeau à
 *   damier (un par cascade enchaînée ; à 40, un tour Pole Position, tous les rouleaux au plus haut).
 * - La course (4 feux de départ) : des tours gratuits avec un multiplicateur qui monte à chaque cascade gagnante et
 *   ne redescend jamais, et le bolide qui avance sur le circuit (Sainte-Dévote, le Casino, le Tunnel, la Chicane, le
 *   Port, l'Arrivée et sa Coupe du Prince), puis le podium.
 * - Les jackpots : Bronze, Argent et Or au hasard ; Grand Prix quand la tribune se remplit de 4 trophées.
 *
 * Le serveur tire tout le tour (bonus compris) avant la moindre animation : l'écran le rejoue sans rien y changer.
 */
import {
  CHANCES_PODIUM_GP,
  CIRCUIT_GP,
  COUPE_GP,
  DEPASSEMENT_GP,
  DRAPEAUX_GP,
  ECHELLE_GAINS_GP,
  FEUX_GP,
  GAIN_MAX_GP,
  GAINS_GP,
  HAUTEURS_BORDS_COURSE_GP,
  HAUTEURS_BORDS_GP,
  HAUTEURS_MILIEU_COURSE_GP,
  HAUTEURS_MILIEU_GP,
  JACKPOTS_GP,
  MULTI_POLE_GP,
  PAYANTS_GP,
  PODIUM_GP,
  POIDS_BASE_GP,
  POIDS_COURSE_GP,
  POIDS_TRIBUNE_COURSE_GP,
  POIDS_TRIBUNE_GP,
  RELANCE_GP,
  ROULEAUX_GP,
  STANDS_GP,
  TOURS_MAX_GP,
  TRIBUNE_GP,
  TURBO_GP,
  type JackpotGP,
  type PayantGP,
  type RepereGP,
  type SymboleGP,
} from './grandprixConfig';

export * from './grandprixConfig';

/** Un nombre au hasard dans [0, 1). */
export type HasardGP = () => number;

/** La grille : les rouleaux (case 0 en haut) et la tribune (case i au-dessus du rouleau i + 1). */
export interface GrilleGP {
  rouleaux: SymboleGP[][];
  tribune: SymboleGP[];
}
/** La clé d'une case : « r-l » sur les rouleaux, « t-i » dans la tribune. */
export const cleGP = (r: number, l: number) => `${r}-${l}`;
export const cleTribuneGP = (i: number) => `t-${i}`;
export const estPayantGP = (s: SymboleGP): s is PayantGP => (PAYANTS_GP as readonly string[]).includes(s);

function piocher<T>(liste: readonly [T, number][], h: HasardGP): T {
  let total = 0;
  for (const [, p] of liste) total += p;
  let x = h() * total;
  for (const [v, p] of liste) {
    x -= p;
    if (x < 0) return v;
  }
  return liste[liste.length - 1][0];
}
const enListe = <K extends string>(o: Record<K, number>) => (Object.entries(o) as [K, number][]).filter(([, p]) => p > 0);
const LISTES = {
  base: enListe(POIDS_BASE_GP),
  course: enListe(POIDS_COURSE_GP),
  tribune: enListe(POIDS_TRIBUNE_GP),
  tribuneCourse: enListe(POIDS_TRIBUNE_COURSE_GP),
};

export type ModeGP = 'base' | 'course' | 'pole';
const symboleRouleau = (mode: ModeGP, h: HasardGP): SymboleGP => piocher(mode === 'course' ? LISTES.course : LISTES.base, h);
const symboleTribune = (mode: ModeGP, h: HasardGP): SymboleGP => piocher(mode === 'course' ? LISTES.tribuneCourse : LISTES.tribune, h);

/** Les hauteurs des 6 rouleaux pour un tour (7 partout en Pole Position). */
export function tirerHauteursGP(mode: ModeGP, h: HasardGP): number[] {
  if (mode === 'pole') return [6, 5, 5, 5, 5, 6];
  const bords = mode === 'course' ? HAUTEURS_BORDS_COURSE_GP : HAUTEURS_BORDS_GP;
  const milieu = mode === 'course' ? HAUTEURS_MILIEU_COURSE_GP : HAUTEURS_MILIEU_GP;
  return Array.from({ length: ROULEAUX_GP }, (_, r) => piocher(r === 0 || r === ROULEAUX_GP - 1 ? bords : milieu, h));
}

/** Une grille tirée au hasard (au plus un feu et une clé par rouleau : on retire sinon). */
export function tirerGrilleGP(hauteurs: number[], mode: ModeGP, h: HasardGP): GrilleGP {
  const rouleaux = hauteurs.map((n) => {
    const col: SymboleGP[] = [];
    for (let l = 0; l < n; l++) {
      let s = symboleRouleau(mode, h);
      for (let essai = 0; (s === 'feu' || s === 'cle') && col.includes(s) && essai < 8; essai++) s = symboleRouleau(mode, h);
      if ((s === 'feu' || s === 'cle') && col.includes(s)) s = 'dix';
      col.push(s);
    }
    return col;
  });
  const tribune = Array.from({ length: TRIBUNE_GP }, () => symboleTribune(mode, h));
  return { rouleaux, tribune };
}

export const copieGrilleGP = (g: GrilleGP): GrilleGP => ({ rouleaux: g.rouleaux.map((c) => [...c]), tribune: [...g.tribune] });
export const nombreFaconsGP = (g: GrilleGP) => g.rouleaux.reduce((p, col, r) => p * (col.length + (r >= 1 && r <= TRIBUNE_GP ? 1 : 0)), 1);

/** Les cases d'un rouleau (tribune comprise) qui portent ce symbole ou le Baron au volant. */
function casesDe(g: GrilleGP, r: number, s: PayantGP): string[] {
  const out: string[] = [];
  g.rouleaux[r].forEach((x, l) => {
    if (x === s) out.push(cleGP(r, l));
  });
  if (r >= 1 && r <= TRIBUNE_GP) {
    const t = g.tribune[r - 1];
    if (t === s || t === 'wild') out.push(cleTribuneGP(r - 1));
  }
  return out;
}

export interface GainGP {
  symbole: PayantGP;
  /** Le nombre de rouleaux (3 à 6). */
  longueur: number;
  facons: number;
  /** Le gain de la combinaison (avant le multiplicateur de la course). */
  gain: number;
  cases: string[];
}

/** Les combinaisons gagnantes de la grille, pour cette mise. */
export function gainsGP(g: GrilleGP, mise: number): GainGP[] {
  const out: GainGP[] = [];
  for (const s of PAYANTS_GP) {
    let facons = 1;
    const cases: string[] = [];
    let n = 0;
    for (let r = 0; r < ROULEAUX_GP; r++) {
      const c = casesDe(g, r, s);
      if (!c.length) break;
      facons *= c.length;
      cases.push(...c);
      n++;
    }
    if (n >= 3) out.push({ symbole: s, longueur: n, facons, gain: Math.round(GAINS_GP[s][n - 3] * ECHELLE_GAINS_GP * facons * mise), cases });
  }
  return out;
}

/** Les cases d'un symbole spécial sur la grille. */
export const casesSpecialesGP = (g: GrilleGP, s: 'feu' | 'cle') => g.rouleaux.flatMap((col, r) => col.flatMap((x, l) => (x === s ? [cleGP(r, l)] : [])));
const tribuneTrophees = (g: GrilleGP) => g.tribune.every((x) => x === 'trophee');

/** Retire les cases gagnantes, fait tomber le reste et complète par le haut. Rend les clés des cases nouvelles. */
function cascader(g: GrilleGP, retirer: Set<string>, mode: ModeGP, h: HasardGP): { grille: GrilleGP; nouvelles: string[] } {
  const nouvelles: string[] = [];
  const rouleaux = g.rouleaux.map((col, r) => {
    const restent = col.filter((_, l) => !retirer.has(cleGP(r, l)));
    const manque = col.length - restent.length;
    const neufs: SymboleGP[] = [];
    for (let k = 0; k < manque; k++) {
      let s = symboleRouleau(mode, h);
      for (let essai = 0; (s === 'feu' || s === 'cle') && (restent.includes(s) || neufs.includes(s)) && essai < 8; essai++) s = symboleRouleau(mode, h);
      if ((s === 'feu' || s === 'cle') && (restent.includes(s) || neufs.includes(s))) s = 'dix';
      neufs.push(s);
      nouvelles.push(cleGP(r, k));
    }
    return [...neufs, ...restent];
  });
  const tribune = g.tribune.map((x, i) => {
    if (!retirer.has(cleTribuneGP(i))) return x;
    nouvelles.push(cleTribuneGP(i));
    return symboleTribune(mode, h);
  });
  return { grille: { rouleaux, tribune }, nouvelles };
}

/** Une étape de cascade : ce qui gagne, ce que ça rapporte (multiplicateur compris), et la grille d'après. */
export interface EtapeGP {
  gains: GainGP[];
  cases: string[];
  /** Le gain de l'étape, multiplicateur de la course compris. */
  gain: number;
  multi: number;
  /** La grille après la cascade, et les cases nouvelles (tombées du haut, ou remplacées dans la tribune). */
  apres: GrilleGP;
  nouvelles: string[];
}

/** Un tour de rouleaux (jeu de base, course ou Pole Position), avec toutes ses cascades. */
export interface ChuteGP {
  mode: ModeGP;
  hauteurs: number[];
  /** La grille quand les rouleaux s'arrêtent (avant le Turbo). */
  depart: GrilleGP;
  /** Le Turbo : le rouleau changé, son symbole, et la grille après. */
  turbo?: { rouleau: number; symbole: PayantGP; grille: GrilleGP };
  etapes: EtapeGP[];
  /** La grille finale (après la dernière cascade), où l'on compte les feux et les clés. */
  fin: GrilleGP;
  feux: string[];
  cles: string[];
  /** Le jackpot Grand Prix : à l'étape où la tribune s'est remplie de trophées (-1 : dès l'arrêt des rouleaux). */
  grandPrix?: { etape: number; gain: number };
  /** Les gains des combinaisons (multiplicateurs compris), sans les jackpots. */
  gain: number;
}

/**
 * Joue un tour de rouleaux. En course, `multi` est le multiplicateur de départ ; `apresCascade` est appelé après chaque
 * cascade gagnante (le bolide avance, les repères changent le multiplicateur) et rend le multiplicateur suivant.
 */
export function jouerChuteGP(mode: ModeGP, mise: number, h: HasardGP, opts: { multi?: number; apresCascade?: (multi: number) => number; turbo?: boolean; grandPrixDispo?: boolean; tribune?: SymboleGP[] } = {}): ChuteGP {
  const hauteurs = tirerHauteursGP(mode, h);
  const depart = tirerGrilleGP(hauteurs, mode, h);
  if (opts.tribune) depart.tribune = [...opts.tribune];
  let g = depart;
  let turbo: ChuteGP['turbo'];
  if (mode === 'base' && !opts.tribune && (opts.turbo || h() < TURBO_GP.chance)) {
    const rouleau = 1 + Math.floor(h() * TRIBUNE_GP);
    const symbole = piocher(TURBO_GP.poids, h);
    g = copieGrilleGP(g);
    g.rouleaux[rouleau] = g.rouleaux[rouleau].map(() => symbole);
    g.tribune[rouleau - 1] = symbole;
    turbo = { rouleau, symbole, grille: copieGrilleGP(g) };
  }
  const etapes: EtapeGP[] = [];
  let multi = opts.multi ?? 1;
  let total = 0;
  let grandPrix: ChuteGP['grandPrix'];
  const gpDispo = opts.grandPrixDispo !== false;
  if (gpDispo && tribuneTrophees(g)) grandPrix = { etape: -1, gain: JACKPOTS_GP.grandPrix * mise };
  for (let n = 0; n < 60; n++) {
    const gains = gainsGP(g, mise);
    if (!gains.length) break;
    const cases = [...new Set(gains.flatMap((x) => x.cases))];
    const brut = gains.reduce((s, x) => s + x.gain, 0);
    const gain = brut * multi;
    total += gain;
    const { grille, nouvelles } = cascader(g, new Set(cases), mode, h);
    etapes.push({ gains, cases, gain, multi, apres: grille, nouvelles });
    g = grille;
    if (gpDispo && !grandPrix && tribuneTrophees(g)) grandPrix = { etape: etapes.length - 1, gain: JACKPOTS_GP.grandPrix * mise };
    if (opts.apresCascade) multi = opts.apresCascade(multi);
  }
  return { mode, hauteurs, depart, ...(turbo ? { turbo } : {}), etapes, fin: g, feux: casesSpecialesGP(g, 'feu'), cles: casesSpecialesGP(g, 'cle'), ...(grandPrix ? { grandPrix } : {}), gain: total };
}

// ---------------------------------------------------------------------------------------------------------------
// Les Stands

export interface StandsGP {
  cles: number;
  /** Le gain du pneu choisi (multiple de la mise), et ce que cachaient les deux autres. */
  x: number;
  autres: [number, number];
  gain: number;
}
export function jouerStandsGP(cles: number, mise: number, h: HasardGP): StandsGP {
  const table = STANDS_GP[Math.min(5, cles) as 3 | 4 | 5];
  const x = piocher(table, h);
  const autres: [number, number] = [piocher(table, h), piocher(table, h)];
  return { cles, x, autres, gain: x * mise };
}

// ---------------------------------------------------------------------------------------------------------------
// La course

/** Un pas de le bolide sur le circuit (après une cascade gagnante). */
export interface PasGP {
  /** La case d'arrivée (0 à CIRCUIT_GP.length − 1), et le repère qu'elle porte. */
  case: number;
  repere: RepereGP | null;
  /** Le multiplicateur après le pas (repère compris). */
  multi: number;
  /** Ce que le repère a donné : tours en plus, dépassement (+n), Coupe (multiple de la mise). */
  tours?: number;
  depassement?: number;
  coupe?: number;
}
export interface TourCourseGP {
  chute: ChuteGP;
  multiAvant: number;
  multiApres: number;
  pas: PasGP[];
  /** Tours en plus (feux de relance et Tunnel), et le nombre total de tours après ce tour. */
  plus: number;
  total: number;
  /** Ce tour rapporte : les cascades, plus les Coupes. */
  gain: number;
}
export interface CourseGP {
  depart: number;
  tours: TourCourseGP[];
  /** Les tours de circuit bouclés (Coupes gagnées). */
  boucles: number;
  podium: { place: 1 | 2 | 3; gain: number };
  gain: number;
}

const CHICANE = CIRCUIT_GP.indexOf('chicane');
export function jouerCourseGP(depart: number, mise: number, h: HasardGP): CourseGP {
  let total = depart;
  let position = 0;
  let boucles = 0;
  let multi = 1;
  let gain = 0;
  let loin = 0;
  const tours: TourCourseGP[] = [];
  for (let i = 0; i < total && i < TOURS_MAX_GP; i++) {
    const multiAvant = multi;
    const pas: PasGP[] = [];
    let plus = 0;
    let coupes = 0;
    const chute = jouerChuteGP('course', mise, h, {
      multi,
      // Après chaque cascade gagnante : +1 au multiplicateur, le bolide avance d'une case, le repère agit.
      apresCascade: (m) => {
        let mm = m + 1;
        position = (position + 1) % CIRCUIT_GP.length;
        loin = Math.max(loin, boucles * CIRCUIT_GP.length + position);
        const repere = CIRCUIT_GP[position];
        const p: PasGP = { case: position, repere, multi: mm };
        if (repere === 'sainteDevote') mm += 1;
        else if (repere === 'casino') mm *= 2;
        else if (repere === 'tunnel') {
          const n = Math.min(3, TOURS_MAX_GP - total - plus);
          if (n > 0) {
            p.tours = n;
            plus += n;
          }
        } else if (repere === 'chicane') {
          p.depassement = piocher(DEPASSEMENT_GP, h);
          mm += p.depassement;
        } else if (repere === 'arrivee') {
          p.coupe = piocher(COUPE_GP, h);
          coupes += p.coupe * mise;
          boucles++;
        }
        p.multi = mm;
        pas.push(p);
        return mm;
      },
    });
    // Le multiplicateur de fin de tour : celui du dernier pas (les repères compris).
    if (pas.length) multi = pas[pas.length - 1].multi;
    const feux = chute.feux.length;
    if (feux >= 4) {
      const n = Math.min(RELANCE_GP, TOURS_MAX_GP - total - plus);
      if (n > 0) plus += n;
    }
    total += plus;
    const g = chute.gain + coupes + (chute.grandPrix?.gain ?? 0);
    gain += g;
    tours.push({ chute, multiAvant, multiApres: multi, pas, plus, total, gain: g });
  }
  const place: 1 | 2 | 3 = boucles > 0 ? 1 : loin >= CHICANE ? 2 : 3;
  const podiumGain = (place === 1 ? PODIUM_GP.premier : place === 2 ? PODIUM_GP.deuxieme : PODIUM_GP.troisieme) * mise;
  gain += podiumGain;
  return { depart, tours, boucles, podium: { place, gain: podiumGain }, gain };
}

// ---------------------------------------------------------------------------------------------------------------
// Un tour complet

export interface ForcerGP {
  /** Imposer les déclencheurs (tests et démonstration). */
  course?: 4 | 5 | 6;
  stands?: 3 | 4 | 5;
  turbo?: boolean;
  pole?: boolean;
  jackpot?: JackpotGP;
}

export interface TourGP {
  base: ChuteGP;
  /** Les drapeaux à damier : avant le tour, gagnés, après (remis à zéro quand la Pole Position tombe). */
  drapeaux: { avant: number; gagnes: number; apres: number };
  stands?: StandsGP;
  course?: CourseGP;
  pole?: ChuteGP;
  /** Un jackpot du Podium (Bronze, Argent, Or), tombé au hasard. */
  podium?: { j: JackpotGP; gain: number };
  gain: number;
  plafonne: boolean;
}

/** Remplace des cases de la grille finale par des feux ou des clés (pour imposer un bonus), un par rouleau. */
function imposer(c: ChuteGP, s: 'feu' | 'cle', n: number, h: HasardGP) {
  const g = copieGrilleGP(c.fin);
  const deja = new Set(casesSpecialesGP(g, s).map((k) => Number(k.split('-')[0])));
  const libres = [0, 1, 2, 3, 4, 5].filter((r) => !deja.has(r));
  while (deja.size < n && libres.length) {
    const r = libres.splice(Math.floor(h() * libres.length), 1)[0];
    const cand = g.rouleaux[r].map((x, l) => (x === 'feu' || x === 'cle' ? -1 : l)).filter((l) => l >= 0);
    if (!cand.length) continue;
    g.rouleaux[r][cand[Math.floor(h() * cand.length)]] = s;
    deja.add(r);
  }
  c.fin = g;
  c.feux = casesSpecialesGP(g, 'feu');
  c.cles = casesSpecialesGP(g, 'cle');
  // La grille affichée à la fin : celle de la dernière cascade, ou du Turbo, ou de l'arrêt des rouleaux.
  if (c.etapes.length) c.etapes[c.etapes.length - 1].apres = copieGrilleGP(g);
  else if (c.turbo) c.turbo.grille = copieGrilleGP(g);
  else c.depart = copieGrilleGP(g);
}

export function jouerGP(mise: number, drapeauxAvant: number, h: HasardGP, forcer: ForcerGP = {}): TourGP {
  const base = jouerChuteGP('base', mise, h, { turbo: forcer.turbo, ...(forcer.jackpot === 'grandPrix' ? { tribune: ['trophee', 'trophee', 'trophee', 'trophee'] as SymboleGP[] } : {}) });
  if (forcer.course) imposer(base, 'feu', forcer.course, h);
  if (forcer.stands) imposer(base, 'cle', forcer.stands, h);
  let gain = base.gain + (base.grandPrix?.gain ?? 0);
  // Le drapeau à damier : un par cascade enchaînée du jeu de base, à partir de la troisième cascade gagnante.
  const gagnes = Math.max(0, base.etapes.length - 2);
  let drapeaux = Math.max(0, Math.min(DRAPEAUX_GP - 1, Math.floor(drapeauxAvant))) + gagnes;
  const poleGagnee = forcer.pole || drapeaux >= DRAPEAUX_GP;
  let podium: TourGP['podium'];
  const forcePodium = forcer.jackpot && forcer.jackpot !== 'grandPrix' ? forcer.jackpot : undefined;
  if (forcePodium) podium = { j: forcePodium, gain: JACKPOTS_GP[forcePodium] * mise };
  else
    for (const [j, p] of CHANCES_PODIUM_GP)
      if (h() < p) {
        podium = { j, gain: JACKPOTS_GP[j] * mise };
        break;
      }
  if (podium) gain += podium.gain;
  let stands: StandsGP | undefined;
  if (base.cles.length >= 3) {
    stands = jouerStandsGP(base.cles.length, mise, h);
    gain += stands.gain;
  }
  let course: CourseGP | undefined;
  const feux = base.feux.length;
  if (feux >= 4) {
    course = jouerCourseGP(FEUX_GP[Math.min(6, feux) as 4 | 5 | 6], mise, h);
    gain += course.gain;
  }
  let pole: ChuteGP | undefined;
  if (poleGagnee) {
    pole = jouerChuteGP('pole', mise, h, { multi: MULTI_POLE_GP, apresCascade: (m) => m + 1 });
    gain += pole.gain + (pole.grandPrix?.gain ?? 0);
    drapeaux = 0;
  }
  const plafond = GAIN_MAX_GP * mise;
  const plafonne = gain > plafond;
  return { base, drapeaux: { avant: drapeauxAvant, gagnes, apres: drapeaux }, ...(stands ? { stands } : {}), ...(course ? { course } : {}), ...(pole ? { pole } : {}), ...(podium ? { podium } : {}), gain: Math.min(gain, plafond), plafonne };
}

// ---------------------------------------------------------------------------------------------------------------
// Les premiers tours d'un joueur : tous les bonus

/** Pendant ses 50 premiers tours au Grand Prix, un joueur voit chaque bonus au moins une fois. */
export const TOURS_DEBUT_GP = 50;
export const BONUS_DEBUT_GP = ['turbo', 'stands', 'course', 'pole'] as const;
export type BonusDebutGP = (typeof BONUS_DEBUT_GP)[number];
/** Pour chaque bonus : le tour où il est offert (0 : pas encore tiré ; -1 : déjà eu). */
export type DebutGP = Record<BonusDebutGP, number>;
export const debutVideGP = (): DebutGP => ({ turbo: 0, stands: 0, course: 0, pole: 0 });

/**
 * Le bonus offert au prochain tour d'un joueur qui a déjà joué `tours` tours. Au premier passage, chaque bonus reçoit
 * son tour, tiré au hasard parmi les tours qui restent jusqu'au 50e (différents tant que possible) ; le dernier tour
 * rattrape un bonus pas encore venu. `entier(n)` : un entier au hasard de 0 à n − 1. `d` est mis à jour.
 */
export function forcerDebutGP(tours: number, d: DebutGP, entier: (n: number) => number): ForcerGP {
  if (tours >= TOURS_DEBUT_GP) return {};
  if (BONUS_DEBUT_GP.every((b) => d[b] === 0)) {
    const libres = Array.from({ length: TOURS_DEBUT_GP - Math.max(2, tours + 1) + 1 }, (_, i) => Math.max(2, tours + 1) + i);
    for (const b of BONUS_DEBUT_GP) {
      const k = entier(libres.length);
      d[b] = libres[k];
      if (libres.length > 1) libres.splice(k, 1);
    }
  }
  const n = tours + 1;
  const du = (b: BonusDebutGP) => d[b] > 0 && (d[b] <= n || n >= TOURS_DEBUT_GP);
  return { ...(du('turbo') ? { turbo: true } : {}), ...(du('stands') ? { stands: 3 as const } : {}), ...(du('course') ? { course: 4 as const } : {}), ...(du('pole') ? { pole: true } : {}) };
}
/** Ce que le tour a donné (offert ou venu de lui-même) : ces bonus-là ne seront plus offerts. */
export function noterDebutGP(d: DebutGP, r: TourGP) {
  if (r.base.turbo) d.turbo = -1;
  if (r.stands) d.stands = -1;
  if (r.course) d.course = -1;
  if (r.pole) d.pole = -1;
}

export interface HistoriqueGP {
  id: string;
  t: number;
  mise: number;
  gain: number;
  bonus: string[];
  test?: true;
}
export type TourServeurGP = TourGP & { id: string; mise: number; test: boolean };
