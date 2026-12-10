/**
 * The Smuggler's Fortune : le moteur de la machine (5 rouleaux × 3 rangées, 20 lignes fixes), sans rien d'affichage.
 * Les valeurs (gains, poids, bonus, jackpots) sont dans contrebandeConfig.ts.
 *
 * - Les lignes paient de gauche à droite : au moins 3 symboles identiques qui se suivent depuis le rouleau de gauche.
 *   Le Médaillon du Baron (Wild) remplace tous les symboles classiques, ni le Manifeste ni les jetons de bonus ; il ne
 *   tombe que sur les rouleaux 2 à 5.
 * - Les Manifestes (scatters) paient n'importe où, à part des lignes ; 3, 4 ou 5 donnent 10, 12 ou 15 Free Spins.
 * - 3 jetons du même bonus ou plus, n'importe où : le Convoi clandestin, le Braquage du port ou la Descente de police.
 * - Le serveur tire le tour d'un coup (Free Spins, Convoi et Braquage compris) avec un hasard cryptographique ; le
 *   téléphone le rejoue sans rien y changer. La Descente de police se joue ensuite, décision après décision : chaque
 *   étape est tirée par le serveur au moment où le joueur décide de continuer.
 * - Le moteur est pur : le hasard `h` (un nombre de 0 à 1) lui est donné, ce qui le rend rejouable dans les tests.
 */
import {
  BRAQUAGE_SF,
  CHANCE_JETONS_SF,
  CHANCE_SCATTER_GRATUITS_SF,
  CHANCE_SCATTER_SF,
  CONVOI_SF,
  COULEURS_CONVOI_SF,
  DESCENTE_SF,
  GAINS_SF,
  GAIN_MAX_SF,
  JACKPOTS_SF,
  JETONS_SF,
  LIGNES_SF,
  LIVRAISON_SF,
  MULTIS_GRATUITS_SF,
  NB_LIGNES_SF,
  PAYANTS_SF,
  POIDS_BASE_SF,
  POIDS_GRATUITS_SF,
  RANGEES_SF,
  RELANCE_GRATUITS_SF,
  ROULEAUX_SF,
  SCATTER_SF,
  TOURS_GRATUITS_MAX_SF,
  type CouleurConvoiSF,
  type JackpotSF,
  type JetonSF,
  type PayantSF,
  type SymboleSF,
} from './contrebandeConfig';

export * from './contrebandeConfig';

/** Le hasard : un nombre de 0 (compris) à 1 (exclu). */
export type HasardSF = () => number;

export interface CaseSF {
  s: SymboleSF;
}
/** [rouleau][rangée], rangée 0 en haut. */
export type GrilleSF = CaseSF[][];
/** La clé d'une case : « rouleau-rangée ». */
export const cleSF = (r: number, l: number) => `${r}-${l}`;
export const estPayantSF = (s: SymboleSF): s is PayantSF => (PAYANTS_SF as readonly string[]).includes(s);
export const estJetonSF = (s: SymboleSF): s is JetonSF => (JETONS_SF as readonly string[]).includes(s);

const tirer = <T>(table: readonly (readonly [T, number])[], h: HasardSF): T => {
  const total = table.reduce((s, [, p]) => s + p, 0);
  let x = h() * total;
  for (const [v, p] of table) {
    if (x < p) return v;
    x -= p;
  }
  return table[table.length - 1][0];
};
const entier = (n: number, h: HasardSF) => Math.min(n - 1, Math.floor(h() * n));
function melanger<T>(t: T[], h: HasardSF): T[] {
  for (let i = t.length - 1; i > 0; i--) {
    const k = entier(i + 1, h);
    [t[i], t[k]] = [t[k], t[i]];
  }
  return t;
}

// ---------------------------------------------------------------------------------------------------------------
// Les rouleaux

/**
 * Une grille : chaque case reçoit un symbole classique (ou un Médaillon) selon les poids de son rouleau ; puis chaque
 * rouleau peut montrer un Manifeste (au plus un) et, au jeu de base, un jeton de bonus (au plus un, ailleurs que sur le
 * Manifeste).
 */
export function tirerGrilleSF(h: HasardSF, gratuit = false): GrilleSF {
  const poids = gratuit ? POIDS_GRATUITS_SF : POIDS_BASE_SF;
  const g: GrilleSF = poids.map((p) => {
    const table = Object.entries(p).filter(([, w]) => w > 0) as [SymboleSF, number][];
    return Array.from({ length: RANGEES_SF }, () => ({ s: tirer(table, h) }));
  });
  for (let r = 0; r < ROULEAUX_SF; r++) {
    const libres = Array.from({ length: RANGEES_SF }, (_, l) => l);
    if (h() < (gratuit ? CHANCE_SCATTER_GRATUITS_SF : CHANCE_SCATTER_SF)) g[r][libres.splice(entier(libres.length, h), 1)[0]] = { s: 'scatter' };
    if (gratuit) continue;
    const x = h();
    let cumul = 0;
    for (const j of JETONS_SF) {
      cumul += CHANCE_JETONS_SF[j];
      if (x < cumul) {
        g[r][libres.splice(entier(libres.length, h), 1)[0]] = { s: j };
        break;
      }
    }
  }
  return g;
}

export interface LigneSF {
  /** Le numéro de la ligne (1 à 20). */
  ligne: number;
  symbole: PayantSF;
  /** Combien de symboles alignés (3, 4 ou 5), Médaillons compris. */
  nombre: number;
  /** En dollars (avant le multiplicateur des Free Spins). */
  gain: number;
  /** Les cases gagnantes (« rouleau-rangée ») et celles tenues par un Médaillon. */
  cases: string[];
  wilds: string[];
}

/** Les gains des 20 lignes : le symbole du rouleau de gauche, puis ses pareils et les Médaillons qui suivent. */
export function lignesSF(g: GrilleSF, mise: number): LigneSF[] {
  const parLigne = mise / NB_LIGNES_SF;
  const out: LigneSF[] = [];
  LIGNES_SF.forEach((rangees, i) => {
    const s = g[0][rangees[0]].s;
    if (!estPayantSF(s)) return;
    let n = 1;
    const wilds: string[] = [];
    while (n < ROULEAUX_SF) {
      const t = g[n][rangees[n]].s;
      if (t === 'wild') wilds.push(cleSF(n, rangees[n]));
      else if (t !== s) break;
      n++;
    }
    if (n < 3) return;
    out.push({ ligne: i + 1, symbole: s, nombre: n, gain: Math.round(GAINS_SF[s][n - 3] * parLigne), cases: rangees.slice(0, n).map((l, r) => cleSF(r, l)), wilds });
  });
  return out;
}

const cases = (g: GrilleSF, f: (s: SymboleSF) => boolean) => g.flatMap((col, r) => col.flatMap((c, l) => (f(c.s) ? [cleSF(r, l)] : [])));
export const scattersSF = (g: GrilleSF) => cases(g, (s) => s === 'scatter');
export const wildsSF = (g: GrilleSF) => cases(g, (s) => s === 'wild');
export const jetonsSF = (g: GrilleSF): Record<JetonSF, string[]> => ({ convoi: cases(g, (s) => s === 'convoi'), braquage: cases(g, (s) => s === 'braquage'), descente: cases(g, (s) => s === 'descente') });
/** Le gain des Manifestes (3, 4 ou 5), en dollars. */
export const gainScatterSF = (n: number, mise: number) => (n >= 3 ? Math.round(SCATTER_SF.gains[Math.min(5, n) - 3] * mise) : 0);
export const toursScatterSF = (n: number) => (n >= 3 ? SCATTER_SF.tours[Math.min(5, n) - 3] : 0);

// ---------------------------------------------------------------------------------------------------------------
// Free Spins

export interface TourGratuitSF {
  grille: GrilleSF;
  /** Les cases où la Livraison du Baron a posé un Médaillon (null : pas de livraison à ce tour). */
  livraison: string[] | null;
  /** Les Médaillons visibles (livrés compris) : chacun fait monter le multiplicateur d'un cran. */
  wilds: string[];
  /** Le cran du multiplicateur (indice dans MULTIS_GRATUITS_SF) avant et après ce tour, et sa valeur pour ce tour. */
  cranAvant: number;
  cran: number;
  multi: number;
  lignes: LigneSF[];
  scatters: string[];
  gainScatter: number;
  /** Tours en plus gagnés à ce tour (3 Manifestes ou plus). */
  plus: number;
  /** Le nombre de tours en tout après ce tour. */
  total: number;
  /** Gain du tour : lignes × multiplicateur + Manifestes, en dollars. */
  gain: number;
}
export interface GratuitsSF {
  depart: number;
  tours: TourGratuitSF[];
  gain: number;
}

/** Les Free Spins, joués d'un bout à l'autre. `livraison` : une Livraison du Baron forcée au premier tour (tests). */
export function jouerGratuitsSF(nombre: number, mise: number, h: HasardSF, forcer: { livraison?: boolean } = {}): GratuitsSF {
  const tours: TourGratuitSF[] = [];
  let total = Math.min(TOURS_GRATUITS_MAX_SF, nombre);
  let cran = 0;
  for (let i = 0; i < total; i++) {
    const grille = tirerGrilleSF(h, true);
    let livraison: string[] | null = null;
    if ((i === 0 && (LIVRAISON_SF.ouverture || forcer.livraison)) || h() < LIVRAISON_SF.chance) {
      const n = tirer(LIVRAISON_SF.wilds, h);
      const libres: [number, number][] = [];
      for (let r = 1; r < ROULEAUX_SF; r++) for (let l = 0; l < RANGEES_SF; l++) if (grille[r][l].s !== 'wild' && grille[r][l].s !== 'scatter') libres.push([r, l]);
      melanger(libres, h);
      livraison = libres.slice(0, n).map(([r, l]) => {
        grille[r][l] = { s: 'wild' };
        return cleSF(r, l);
      });
    }
    const wilds = wildsSF(grille);
    const cranAvant = cran;
    cran = Math.min(MULTIS_GRATUITS_SF.length - 1, cran + wilds.length);
    const multi = MULTIS_GRATUITS_SF[cran];
    const lignes = lignesSF(grille, mise);
    const scatters = scattersSF(grille);
    const gainScatter = gainScatterSF(scatters.length, mise);
    const plus = scatters.length >= 3 ? Math.max(0, Math.min(RELANCE_GRATUITS_SF, TOURS_GRATUITS_MAX_SF - total)) : 0;
    total += plus;
    const gain = lignes.reduce((s, x) => s + x.gain, 0) * multi + gainScatter;
    tours.push({ grille, livraison, wilds, cranAvant, cran, multi, lignes, scatters, gainScatter, plus, total, gain });
  }
  return { depart: nombre, tours, gain: tours.reduce((s, t) => s + t.gain, 0) };
}

// ---------------------------------------------------------------------------------------------------------------
// Bonus 1 : le Convoi clandestin

export interface VoitureSF {
  couleur: CouleurConvoiSF;
  multi: number;
  /** Arrivée à l'entrepôt (sinon arrêtée en route par la police). */
  arrive: boolean;
}
export interface ConvoiSF {
  voitures: VoitureSF[];
  /** La somme des multiplicateurs des voitures arrivées. */
  somme: number;
  /** Toutes les voitures sont arrivées : le gain est doublé. */
  complet: boolean;
  /** Le multiplicateur final (somme, doublée si le convoi est complet), en multiples de la mise. */
  x: number;
  gain: number;
}

export function jouerConvoiSF(n: number, mise: number, h: HasardSF): ConvoiSF {
  const voitures = Array.from({ length: n }, (_, i): VoitureSF => ({ couleur: COULEURS_CONVOI_SF[i % COULEURS_CONVOI_SF.length], multi: tirer(CONVOI_SF.multis, h), arrive: h() < CONVOI_SF.arrivee }));
  const somme = voitures.reduce((s, v) => s + (v.arrive ? v.multi : 0), 0);
  const complet = voitures.every((v) => v.arrive);
  const x = somme * (complet ? CONVOI_SF.complet : 1);
  return { voitures, somme, complet, x, gain: Math.round(x * mise) };
}

// ---------------------------------------------------------------------------------------------------------------
// Bonus 2 : le Braquage du port

export type ContenuCaisseSF =
  | { type: 'gain'; x: number }
  | { type: 'multi'; x: number }
  | { type: 'choix' }
  | { type: 'vide' }
  /** La caisse rare : un jackpot (ou, jackpots désactivés, un butin rare de la même valeur), jamais multiplié. */
  | { type: 'rare'; jackpot: JackpotSF | null; x: number };

export interface BraquageSF {
  /** Les choix du départ (autant que de jetons). */
  choix: number;
  /**
   * Ce que cachent les 9 caisses, dans l'ordre où le joueur les ouvre (le jeu le montre là où il touche) ; celles qui
   * restent fermées se montrent à la fin, dans l'ordre restant.
   */
  ordre: ContenuCaisseSF[];
  /** Combien de caisses il ouvre en tout (les +1 CHOIX en donnent une de plus). */
  ouvertes: number;
  /** La somme des gains immédiats ouverts et le multiplicateur trouvé (somme des multiplicateurs, 1 sinon). */
  gains: number;
  multi: number;
  /** Le jackpot de la caisse rare ouverte (null : aucun), et sa valeur en multiples de la mise. */
  jackpot: JackpotSF | null;
  rare: number;
  /** Le total en multiples de la mise : gains × multiplicateur + caisse rare. */
  x: number;
  gain: number;
}

export function jouerBraquageSF(n: number, mise: number, h: HasardSF, forcer: { jackpot?: JackpotSF } = {}): BraquageSF {
  const rare = forcer.jackpot !== undefined || h() < BRAQUAGE_SF.rare;
  const jp: JackpotSF = forcer.jackpot ?? tirer(JACKPOTS_SF.poids, h);
  const ordre: ContenuCaisseSF[] = melanger(
    [
      ...Array.from({ length: 4 }, (): ContenuCaisseSF => ({ type: 'gain', x: tirer(BRAQUAGE_SF.gains, h) })),
      ...Array.from({ length: 2 }, (): ContenuCaisseSF => ({ type: 'multi', x: tirer(BRAQUAGE_SF.multis, h) })),
      { type: 'choix' },
      { type: 'vide' },
      rare ? { type: 'rare', jackpot: JACKPOTS_SF.actifs ? jp : null, x: JACKPOTS_SF.montants[jp] } : { type: 'vide' },
    ],
    h,
  );
  // Un jackpot forcé (essais) : sa caisse est parmi les premières ouvertes.
  if (forcer.jackpot !== undefined) {
    const i = ordre.findIndex((c) => c.type === 'rare');
    const k = entier(Math.min(n, ordre.length), h);
    [ordre[i], ordre[k]] = [ordre[k], ordre[i]];
  }
  let restants = n;
  let ouvertes = 0;
  while (restants > 0 && ouvertes < ordre.length) {
    const c = ordre[ouvertes++];
    restants--;
    if (c.type === 'choix') restants++;
  }
  const vues = ordre.slice(0, ouvertes);
  const gains = vues.reduce((s, c) => s + (c.type === 'gain' ? c.x : 0), 0);
  const multis = vues.filter((c): c is { type: 'multi'; x: number } => c.type === 'multi');
  const multi = multis.length ? multis.reduce((s, c) => s + c.x, 0) : 1;
  const r = vues.find((c): c is Extract<ContenuCaisseSF, { type: 'rare' }> => c.type === 'rare');
  const x = gains * multi + (r?.x ?? 0);
  return { choix: n, ordre, ouvertes, gains, multi, jackpot: r?.jackpot ?? null, rare: r?.x ?? 0, x, gain: Math.round(x * mise) };
}

// ---------------------------------------------------------------------------------------------------------------
// Bonus 3 : la Descente de police

export interface DescenteSF {
  /** Le nombre de sirènes qui l'ont lancée (3, 4 ou 5). */
  jetons: number;
  /** Le butin de la mallette (sécurisé), en multiples de la mise. */
  butin: number;
  /** Le cran atteint dans l'échelle (indice dans DESCENTE_SF.echelle). */
  cran: number;
}

export function tirerDescenteSF(n: number, h: HasardSF): DescenteSF {
  return { jetons: n, butin: tirer(DESCENTE_SF.butins, h), cran: DESCENTE_SF.depart[Math.max(0, Math.min(2, n - 3))] };
}
/** Le multiplicateur d'un cran, et la valeur de la Descente à ce cran (en multiples de la mise). */
export const multiDescenteSF = (cran: number) => DESCENTE_SF.echelle[Math.max(0, Math.min(DESCENTE_SF.echelle.length - 1, cran))];
export const valeurDescenteSF = (d: Pick<DescenteSF, 'butin' | 'cran'>) => d.butin * multiDescenteSF(d.cran);
/** La chance de réussir le passage au cran suivant ([numérateur, dénominateur]) ; null au sommet. */
export const reussiteDescenteSF = (cran: number): [number, number] | null => DESCENTE_SF.reussite[cran] ?? null;
/** Le risque de se faire prendre en continuant, en pour cent arrondis (null au sommet). */
export function risqueDescenteSF(cran: number): number | null {
  const r = reussiteDescenteSF(cran);
  return r ? Math.round((1 - r[0] / r[1]) * 100) : null;
}
export const sommetDescenteSF = (cran: number) => cran >= DESCENTE_SF.echelle.length - 1;
/** Une étape de la Descente : le passage au cran suivant réussit-il ? (`entierAuHasard(n)` : entier de 0 à n − 1) */
export function etapeDescenteSF(d: DescenteSF, entierAuHasard: (n: number) => number): { reussi: boolean; descente: DescenteSF } {
  const r = reussiteDescenteSF(d.cran);
  if (!r) return { reussi: true, descente: d };
  const reussi = entierAuHasard(r[1]) < r[0];
  return { reussi, descente: reussi ? { ...d, cran: d.cran + 1 } : d };
}

// ---------------------------------------------------------------------------------------------------------------
// Un tour

/** Les résultats imposés de l'interface de test (jamais accessibles aux joueurs). */
export interface ForcerSF {
  /** Un très gros gain de lignes (Barons et Médaillons sur les deux rangées du haut). */
  gros?: boolean;
  /** 3, 4 ou 5 Manifestes : les Free Spins. */
  scatters?: number;
  /** 3, 4 ou 5 jetons d'un bonus. */
  convoi?: number;
  braquage?: number;
  descente?: number;
  /** Le jackpot de la caisse rare (avec un Braquage forcé). */
  jackpot?: JackpotSF;
  /** Une Livraison du Baron au premier tour des Free Spins. */
  livraison?: boolean;
}

export interface TourSF {
  grille: GrilleSF;
  lignes: LigneSF[];
  gainLignes: number;
  scatters: string[];
  gainScatter: number;
  jetons: Record<JetonSF, string[]>;
  gratuits: GratuitsSF | null;
  convoi: ConvoiSF | null;
  braquage: BraquageSF | null;
  /** La Descente à jouer après le tour (null : pas de Descente). */
  descente: DescenteSF | null;
  /** Ce que le tour rapporte tout de suite (Descente à part), en dollars, plafonné. */
  gain: number;
  /** Le plafond (5 000 fois la mise) a coupé le gain. */
  plafonne: boolean;
}

const borne = (n: number | undefined) => (n === undefined ? 0 : Math.max(3, Math.min(5, Math.floor(n))));

/** Pose de force n symboles (un par rouleau, sur des rouleaux au hasard) et retire les autres du même genre. */
function poser(g: GrilleSF, s: SymboleSF, n: number, h: HasardSF) {
  if (!n) return;
  const rouleaux = melanger(Array.from({ length: ROULEAUX_SF }, (_, r) => r), h).slice(0, n);
  for (let r = 0; r < ROULEAUX_SF; r++) {
    const ici = g[r].map((c, l) => (c.s === s ? l : -1)).filter((l) => l >= 0);
    for (const l of ici) g[r][l] = { s: PAYANTS_SF[PAYANTS_SF.length - 1 - entier(4, h)] };
    if (!rouleaux.includes(r)) continue;
    // Une case qui ne porte ni Manifeste ni jeton.
    const libres = g[r].map((c, l) => (c.s === 'scatter' || estJetonSF(c.s) ? -1 : l)).filter((l) => l >= 0);
    const l = libres.length ? libres[entier(libres.length, h)] : entier(RANGEES_SF, h);
    g[r][l] = { s };
  }
}

/** Un tour de la machine, tout compris (sauf les décisions de la Descente). */
export function jouerSF(mise: number, h: HasardSF, forcer: ForcerSF = {}): TourSF {
  const grille = tirerGrilleSF(h);
  if (forcer.gros) {
    for (let r = 0; r < ROULEAUX_SF; r++) for (const l of [0, 1]) grille[r][l] = { s: r === 0 ? 'baron' : 'wild' };
  }
  poser(grille, 'scatter', borne(forcer.scatters), h);
  for (const j of JETONS_SF) poser(grille, j, borne(forcer[j] ?? (j === 'braquage' && forcer.jackpot ? 3 : undefined)), h);
  const lignes = lignesSF(grille, mise);
  const gainLignes = lignes.reduce((s, x) => s + x.gain, 0);
  const scatters = scattersSF(grille);
  const gainScatter = gainScatterSF(scatters.length, mise);
  const jetons = jetonsSF(grille);
  const gratuits = scatters.length >= 3 ? jouerGratuitsSF(toursScatterSF(scatters.length), mise, h, { livraison: forcer.livraison }) : null;
  const convoi = jetons.convoi.length >= 3 ? jouerConvoiSF(Math.min(5, jetons.convoi.length), mise, h) : null;
  const braquage = jetons.braquage.length >= 3 ? jouerBraquageSF(Math.min(5, jetons.braquage.length), mise, h, { jackpot: forcer.jackpot }) : null;
  const descente = jetons.descente.length >= 3 ? tirerDescenteSF(Math.min(5, jetons.descente.length), h) : null;
  const brut = gainLignes + gainScatter + (gratuits?.gain ?? 0) + (convoi?.gain ?? 0) + (braquage?.gain ?? 0);
  const max = GAIN_MAX_SF * mise;
  return { grille, lignes, gainLignes, scatters, gainScatter, jetons, gratuits, convoi, braquage, descente, gain: Math.min(brut, max), plafonne: brut > max };
}

/** Ce que la Descente peut encore rapporter sans dépasser le plafond du tour (en dollars). */
export const plafondDescenteSF = (mise: number, dejaGagne: number) => Math.max(0, GAIN_MAX_SF * mise - dejaGagne);
/** Le gain de la Descente en dollars, plafonné. */
export const gainDescenteSF = (x: number, mise: number, dejaGagne: number) => Math.min(Math.round(x * mise), plafondDescenteSF(mise, dejaGagne));

// ---------------------------------------------------------------------------------------------------------------
// Ce que le serveur envoie au téléphone

/** Ce que le téléphone voit d'une Descente en cours. */
export interface VueDescenteSF {
  id: string;
  mise: number;
  jetons: number;
  butin: number;
  cran: number;
  deja: number;
  test: boolean;
}
/** Une ligne de l'historique des tours. */
export interface HistoriqueSF {
  id: string;
  t: number;
  mise: number;
  gain: number;
  /** Ce qui s'est passé : free spins, convoi, braquage, descente, jackpot. */
  bonus: string[];
  test?: boolean;
}
/** Le tour renvoyé au téléphone. */
export type TourServeurSF = TourSF & { id: string; mise: number; test: boolean };
/** L'issue d'une décision de la Descente. */
export interface IssueDescenteSF {
  /** enCours : il a réussi et peut encore choisir ; securise : il a encaissé ; echappe : il a atteint le sommet ;
   * pris : la police l'a arrêté (il garde le butin de la mallette). */
  etat: 'enCours' | 'securise' | 'echappe' | 'pris';
  /** Pour CONTINUER : l'étape a-t-elle réussi ? */
  reussi: boolean | null;
  cran: number;
  butin: number;
  gain: number;
}

