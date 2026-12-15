/**
 * Le Poker du Salon : Texas Hold'em sans limite, de 2 à 6 joueurs (vrais joueurs et bots).
 *
 * Chacun s'assoit avec une cave (de 40 à 100 grosses blindes, prise sur son solde) ; la petite et la grosse blinde
 * tournent avec le bouton. Une main : 2 cartes cachées, un tour d'enchères, le flop (3 cartes), un tour, le turn, un
 * tour, la river, un dernier tour, puis l'abattage. Les pots secondaires se forment quand un joueur fait tapis. Le casino
 * prend une commission de 3 % sur les pots qui ont vu le flop (plafonnée à 3 grosses blindes).
 *
 * Les cartes sont des nombres de 0 à 51, comme au blackjack : rang (c % 13) + 1 (1 = As), couleur ⌊c / 13⌋.
 */

export type CartePK = number;
export const PLACES_PK = 6;
export const CAVE_MIN_BB = 40;
export const CAVE_MAX_BB = 100;
export const COMMISSION_PK = 0.03;
export const COMMISSION_MAX_BB = 3;

/** Les tables, de la plus petite à la plus grande : petite blinde, grosse blinde. */
export const PALIERS_PK: { sb: number; bb: number }[] = [
  { sb: 10_000, bb: 20_000 },
  { sb: 100_000, bb: 200_000 },
  { sb: 1_000_000, bb: 2_000_000 },
  { sb: 10_000_000, bb: 20_000_000 },
  { sb: 100_000_000, bb: 200_000_000 },
  { sb: 1_000_000_000, bb: 2_000_000_000 },
];
/** Une table est ouverte à un joueur si sa mise maximale (son niveau) vaut au moins 10 grosses blindes. */
export const palierOuvert = (palier: number, miseMax: number) => !!PALIERS_PK[palier] && PALIERS_PK[palier].bb * 10 <= miseMax;

/** Le rang au poker : 2 à 14 (l'As vaut 14). */
export const rangPK = (c: CartePK) => ((c % 13) + 1 === 1 ? 14 : (c % 13) + 1);
export const couleurPK = (c: CartePK) => Math.floor(c / 13) % 4;

export function nouveauPaquet(hasard: (n: number) => number): CartePK[] {
  const p = Array.from({ length: 52 }, (_, i) => i);
  for (let i = p.length - 1; i > 0; i--) {
    const k = hasard(i + 1);
    [p[i], p[k]] = [p[k], p[i]];
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// La force d'une main

export type CategoriePK = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** 0 hauteur, 1 paire, 2 deux paires, 3 brelan, 4 quinte, 5 couleur, 6 full, 7 carré, 8 quinte flush, 9 quinte flush royale. */
export const NOMS_MAINS_PK: Record<CategoriePK, [string, string]> = {
  0: ['Hauteur', 'High card'],
  1: ['Paire', 'Pair'],
  2: ['Deux paires', 'Two pair'],
  3: ['Brelan', 'Three of a kind'],
  4: ['Quinte', 'Straight'],
  5: ['Couleur', 'Flush'],
  6: ['Full', 'Full house'],
  7: ['Carré', 'Four of a kind'],
  8: ['Quinte flush', 'Straight flush'],
  9: ['Quinte flush royale', 'Royal flush'],
};

export interface ForcePK {
  categorie: CategoriePK;
  /** Un nombre qui classe toutes les mains (plus grand = meilleur). */
  valeur: number;
  /** Les 5 cartes de la main. */
  cartes: CartePK[];
}

/** La force de 5 cartes. */
function force5(c: CartePK[]): { categorie: CategoriePK; valeur: number } {
  const rangs = c.map(rangPK).sort((a, b) => b - a);
  const couleur = c.every((x) => couleurPK(x) === couleurPK(c[0]));
  const distincts = [...new Set(rangs)];
  let haut = 0;
  if (distincts.length === 5) {
    if (rangs[0] - rangs[4] === 4) haut = rangs[0];
    else if (rangs[0] === 14 && rangs[1] === 5) haut = 5; // la roue : A-2-3-4-5
  }
  const compte = new Map<number, number>();
  for (const r of rangs) compte.set(r, (compte.get(r) ?? 0) + 1);
  // Les rangs, rangés par nombre d'exemplaires puis par hauteur.
  const groupes = [...compte.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const formes = groupes.map((g) => g[1]);
  const ordre = groupes.map((g) => g[0]);
  let categorie: CategoriePK;
  let depart: number[];
  if (haut && couleur) {
    categorie = haut === 14 ? 9 : 8;
    depart = [haut];
  } else if (formes[0] === 4) {
    categorie = 7;
    depart = ordre;
  } else if (formes[0] === 3 && formes[1] === 2) {
    categorie = 6;
    depart = ordre;
  } else if (couleur) {
    categorie = 5;
    depart = rangs;
  } else if (haut) {
    categorie = 4;
    depart = [haut];
  } else if (formes[0] === 3) {
    categorie = 3;
    depart = ordre;
  } else if (formes[0] === 2 && formes[1] === 2) {
    categorie = 2;
    depart = ordre;
  } else if (formes[0] === 2) {
    categorie = 1;
    depart = ordre;
  } else {
    categorie = 0;
    depart = rangs;
  }
  // La quinte flush royale se classe comme une quinte flush à l'As (même valeur de départ : catégorie 8).
  let valeur = Math.min(categorie, 8);
  for (let i = 0; i < 5; i++) valeur = valeur * 15 + (depart[i] ?? 0);
  return { categorie, valeur };
}

/** La meilleure main de 5 cartes parmi 5 à 7 (on essaie chaque façon d'écarter les cartes en trop). */
export function forcePK(cartes: CartePK[]): ForcePK {
  const n = cartes.length;
  const essais: CartePK[][] = [];
  if (n <= 5) essais.push(cartes);
  else if (n === 6) for (let a = 0; a < 6; a++) essais.push(cartes.filter((_, i) => i !== a));
  else for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) essais.push(cartes.filter((_, i) => i !== a && i !== b));
  let meilleure: ForcePK | null = null;
  for (const g of essais) {
    const f = force5(g);
    if (!meilleure || f.valeur > meilleure.valeur) meilleure = { ...f, cartes: g };
  }
  return meilleure!;
}

// ---------------------------------------------------------------------------------------------------------------
// Une main

export type PhasePK = 'preflop' | 'flop' | 'turn' | 'river' | 'fin';

export interface JoueurPK {
  id: string;
  cartes: CartePK[];
  /** Ce qui reste devant lui. */
  tapis: number;
  /** Misé pendant ce tour d'enchères. */
  mise: number;
  /** Misé depuis le début de la main (pour les pots). */
  engage: number;
  couche: boolean;
  /** A parlé depuis la dernière relance. */
  aParle: boolean;
  /** Sa dernière action (affichée à la table). */
  action: ActionPK['type'] | 'blinde' | null;
}

export interface ResultatPK {
  /** Ce que chaque joueur reçoit des pots. */
  gains: Record<string, number>;
  /** Les mains montrées à l'abattage (absent si tout le monde s'est couché). */
  mains: Record<string, { categorie: CategoriePK; cartes: CartePK[] }>;
  /** Les pots, du principal aux secondaires : montant et gagnants. */
  pots: { montant: number; gagnants: string[] }[];
  commission: number;
  abattage: boolean;
}

export interface MainPK {
  joueurs: JoueurPK[];
  /** Le bouton, la petite et la grosse blinde (indices dans joueurs). */
  bouton: number;
  sb: number;
  bb: number;
  blindes: { sb: number; bb: number };
  paquet: CartePK[];
  board: CartePK[];
  phase: PhasePK;
  /** Le joueur qui doit parler (null : personne, la main avance toute seule). */
  tour: number | null;
  /** La plus haute mise du tour d'enchères, et la relance minimale (l'écart de la dernière relance). */
  miseMax: number;
  ecartMin: number;
  resultat: ResultatPK | null;
}

export type ActionPK = { type: 'coucher' } | { type: 'parole' } | { type: 'suivre' } | { type: 'relancer'; total: number } | { type: 'tapis' };

const actifs = (m: MainPK) => m.joueurs.filter((j) => !j.couche);
const peutJouer = (j: JoueurPK) => !j.couche && j.tapis > 0;
const suivant = (m: MainPK, i: number) => (i + 1) % m.joueurs.length;
export const potTotal = (m: MainPK) => m.joueurs.reduce((s, j) => s + j.engage, 0);

function miser(j: JoueurPK, montant: number) {
  const x = Math.max(0, Math.min(montant, j.tapis));
  j.tapis -= x;
  j.mise += x;
  j.engage += x;
  return x;
}

/** Une nouvelle main : bouton, blindes postées, deux cartes chacun ; le premier à parler. joueurs : dans l'ordre des places. */
export function commencerMainPK(joueurs: { id: string; tapis: number }[], bouton: number, blindes: { sb: number; bb: number }, paquet: CartePK[]): MainPK {
  const js: JoueurPK[] = joueurs.map((j) => ({ id: j.id, cartes: [], tapis: j.tapis, mise: 0, engage: 0, couche: false, aParle: false, action: null }));
  const n = js.length;
  const m: MainPK = { joueurs: js, bouton: bouton % n, sb: 0, bb: 0, blindes, paquet: [...paquet], board: [], phase: 'preflop', tour: null, miseMax: 0, ecartMin: blindes.bb, resultat: null };
  // À deux, le bouton est la petite blinde (et parle en premier avant le flop).
  m.sb = n === 2 ? m.bouton : suivant(m, m.bouton);
  m.bb = suivant(m, m.sb);
  miser(js[m.sb], blindes.sb);
  miser(js[m.bb], blindes.bb);
  js[m.sb].action = 'blinde';
  js[m.bb].action = 'blinde';
  m.miseMax = Math.max(js[m.sb].mise, js[m.bb].mise, blindes.bb);
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) js[(m.sb + i) % n].cartes.push(m.paquet.shift()!);
  m.tour = prochainAParler(m, m.bb);
  avancer(m);
  return m;
}

/** Le prochain joueur (après i) qui doit encore parler dans ce tour, ou null. */
function prochainAParler(m: MainPK, i: number): number | null {
  // Un seul joueur peut encore miser, et il a suivi : personne ne peut lui répondre, il n'a rien à décider.
  const libres = m.joueurs.filter(peutJouer);
  if (libres.length === 1 && libres[0].mise >= m.miseMax) return null;
  for (let k = 1; k <= m.joueurs.length; k++) {
    const x = (i + k) % m.joueurs.length;
    const j = m.joueurs[x];
    if (peutJouer(j) && (!j.aParle || j.mise < m.miseMax)) return x;
  }
  return null;
}

export interface ChoixPK {
  /** Parole possible (rien à suivre). */
  parole: boolean;
  /** Ce qu'il faut ajouter pour suivre (0 si parole). */
  suivre: number;
  /** Relance : la mise totale minimale et maximale du tour (max = tapis). null : relance impossible. */
  relance: { min: number; max: number } | null;
  tapis: number;
}

/** Ce que le joueur qui a la parole peut faire. */
export function choixPK(m: MainPK): ChoixPK | null {
  if (m.tour === null || m.phase === 'fin') return null;
  const j = m.joueurs[m.tour];
  const aSuivre = Math.min(j.tapis, m.miseMax - j.mise);
  const maxTotal = j.mise + j.tapis;
  const minTotal = m.miseMax + m.ecartMin;
  // Relancer est possible s'il reste quelqu'un d'autre pour suivre, et si on a plus que de quoi suivre.
  const autres = m.joueurs.some((x, i) => i !== m.tour && peutJouer(x));
  const relance = autres && maxTotal > m.miseMax ? { min: Math.min(minTotal, maxTotal), max: maxTotal } : null;
  return { parole: aSuivre === 0, suivre: aSuivre, relance, tapis: j.tapis };
}

/** Joue l'action du joueur qui a la parole ; rend faux si elle est impossible. */
export function jouerPK(m: MainPK, a: ActionPK): boolean {
  const c = choixPK(m);
  if (!c || m.tour === null) return false;
  const j = m.joueurs[m.tour];
  if (a.type === 'coucher') j.couche = true;
  else if (a.type === 'parole') {
    if (!c.parole) return false;
  } else if (a.type === 'suivre') {
    if (c.parole) return false;
    miser(j, c.suivre);
  } else {
    const total = a.type === 'tapis' ? c.tapis + j.mise : Math.floor(a.total);
    if (a.type === 'relancer' && (!c.relance || total < c.relance.min || total > c.relance.max)) return false;
    if (a.type === 'tapis' && total <= m.miseMax && c.suivre === 0 && c.tapis === 0) return false;
    miser(j, total - j.mise);
    if (j.mise > m.miseMax) {
      const ecart = j.mise - m.miseMax;
      // Un tapis plus court qu'une relance complète ne rouvre pas les enchères pour ceux qui ont déjà parlé.
      if (ecart >= m.ecartMin) {
        m.ecartMin = ecart;
        for (const x of m.joueurs) if (x !== j) x.aParle = false;
      }
      m.miseMax = j.mise;
    }
  }
  j.aParle = true;
  j.action = a.type;
  m.tour = prochainAParler(m, m.tour);
  avancer(m);
  return true;
}

/** Fait avancer la main tant que personne n'a à parler : tour suivant, cartes du board, abattage. */
function avancer(m: MainPK) {
  while (m.phase !== 'fin') {
    if (actifs(m).length === 1) return finir(m);
    if (m.tour !== null) return;
    // Le tour d'enchères est fini : on passe à la rue suivante.
    for (const j of m.joueurs) {
      j.mise = 0;
      j.aParle = false;
      if (!j.couche && j.action !== 'tapis' && j.tapis > 0) j.action = null;
    }
    m.miseMax = 0;
    m.ecartMin = m.blindes.bb;
    if (m.phase === 'river') return finir(m);
    if (m.phase === 'preflop') {
      m.paquet.shift();
      m.board.push(m.paquet.shift()!, m.paquet.shift()!, m.paquet.shift()!);
      m.phase = 'flop';
    } else {
      m.paquet.shift();
      m.board.push(m.paquet.shift()!);
      m.phase = m.phase === 'flop' ? 'turn' : 'river';
    }
    // Il faut au moins deux joueurs capables de miser pour un tour d'enchères ; sinon on déroule les cartes.
    m.tour = m.joueurs.filter(peutJouer).length >= 2 ? prochainAParler(m, m.bouton) : null;
  }
}

/** Les pots, du principal aux secondaires : chacun avec les joueurs (non couchés) qui peuvent le gagner. */
export function potsPK(m: MainPK): { montant: number; eligibles: string[] }[] {
  const niveaux = [...new Set(m.joueurs.filter((j) => !j.couche && j.engage > 0).map((j) => j.engage))].sort((a, b) => a - b);
  const pots: { montant: number; eligibles: string[] }[] = [];
  let avant = 0;
  for (const n of niveaux) {
    const montant = m.joueurs.reduce((s, j) => s + Math.max(0, Math.min(j.engage, n) - avant), 0);
    const eligibles = m.joueurs.filter((j) => !j.couche && j.engage >= n).map((j) => j.id);
    if (montant > 0) pots.push({ montant, eligibles });
    avant = n;
  }
  // Ce qui dépasse le plus gros engagement d'un joueur encore en lice (mises de joueurs couchés) va au dernier pot.
  const reste = potTotal(m) - pots.reduce((s, p) => s + p.montant, 0);
  if (reste > 0 && pots.length) pots[pots.length - 1].montant += reste;
  return pots;
}

/** La fin de la main : commission, puis chaque pot à la meilleure main (partagé en cas d'égalité). */
function finir(m: MainPK) {
  m.phase = 'fin';
  m.tour = null;
  const enLice = actifs(m);
  const abattage = enLice.length > 1;
  // Sans abattage, les cartes restantes ne sont pas montrées ; avec, on complète le board.
  if (abattage) while (m.board.length < 5) m.board.push(m.paquet.shift()!);
  const total = potTotal(m);
  const commission = m.board.length >= 3 ? Math.min(Math.floor(total * COMMISSION_PK), COMMISSION_MAX_BB * m.blindes.bb) : 0;
  const pots = potsPK(m);
  if (!pots.length) pots.push({ montant: total, eligibles: enLice.map((j) => j.id) });
  // La commission est prise sur le pot principal.
  pots[0].montant -= commission;
  const forces = new Map(enLice.map((j) => [j.id, abattage ? forcePK([...j.cartes, ...m.board]) : null]));
  const gains: Record<string, number> = {};
  const resultatPots: ResultatPK['pots'] = [];
  for (const p of pots) {
    const candidats = p.eligibles.length ? p.eligibles : enLice.map((j) => j.id);
    const meilleur = Math.max(...candidats.map((id) => forces.get(id)?.valeur ?? 0));
    const gagnants = abattage ? candidats.filter((id) => (forces.get(id)?.valeur ?? 0) === meilleur) : candidats;
    const part = Math.floor(p.montant / gagnants.length);
    let reste = p.montant - part * gagnants.length;
    // Le jeton qui ne se partage pas va au premier gagnant après le bouton.
    const ordre = [...gagnants].sort((a, b) => ((m.joueurs.findIndex((j) => j.id === a) - m.bouton + m.joueurs.length - 1) % m.joueurs.length) - ((m.joueurs.findIndex((j) => j.id === b) - m.bouton + m.joueurs.length - 1) % m.joueurs.length));
    for (const id of ordre) {
      gains[id] = (gains[id] ?? 0) + part + (reste > 0 ? 1 : 0);
      if (reste > 0) reste--;
    }
    resultatPots.push({ montant: p.montant, gagnants });
  }
  for (const j of m.joueurs) j.tapis += gains[j.id] ?? 0;
  const mains: ResultatPK['mains'] = {};
  if (abattage) for (const j of enLice) {
    const f = forces.get(j.id)!;
    mains[j.id] = { categorie: f.categorie, cartes: f.cartes };
  }
  m.resultat = { gains, mains, pots: resultatPots, commission, abattage };
}

/** Un joueur quitte la table (ou est absent) pendant la main : il se couche, et la main continue. */
export function coucherPK(m: MainPK, id: string) {
  const i = m.joueurs.findIndex((j) => j.id === id);
  if (i < 0 || m.phase === 'fin' || m.joueurs[i].couche) return;
  if (m.tour === i) return void jouerPK(m, { type: 'coucher' });
  m.joueurs[i].couche = true;
  m.joueurs[i].action = 'coucher';
  if (m.tour !== null && !prochainOk(m)) m.tour = prochainAParler(m, m.tour);
  avancer(m);
}
const prochainOk = (m: MainPK) => m.tour !== null && peutJouer(m.joueurs[m.tour]);

// ---------------------------------------------------------------------------------------------------------------
// Les bots

export type StyleBotPK = 'prudent' | 'agressif' | 'bluffeur' | 'calculateur';
export const STYLES_PK: StyleBotPK[] = ['prudent', 'agressif', 'bluffeur', 'calculateur'];
const PROFILS: Record<StyleBotPK, { jouer: number; relancer: number; bluff: number; taille: number }> = {
  prudent: { jouer: 0.08, relancer: 0.72, bluff: 0.03, taille: 0.6 },
  agressif: { jouer: -0.02, relancer: 0.58, bluff: 0.1, taille: 1 },
  bluffeur: { jouer: 0.01, relancer: 0.64, bluff: 0.22, taille: 0.85 },
  calculateur: { jouer: 0.03, relancer: 0.62, bluff: 0.06, taille: 0.75 },
};

/** Les chances de gagner d'une main (simulation de Monte-Carlo contre n adversaires aux cartes inconnues). */
export function equitePK(cartes: CartePK[], board: CartePK[], adversaires: number, hasard: () => number, essais = 220): number {
  const connues = new Set([...cartes, ...board]);
  const reste = Array.from({ length: 52 }, (_, i) => i).filter((c) => !connues.has(c));
  let score = 0;
  for (let e = 0; e < essais; e++) {
    const p = [...reste];
    const tirer = () => p.splice(Math.floor(hasard() * p.length), 1)[0];
    const b = [...board];
    const mains = Array.from({ length: adversaires }, () => [tirer(), tirer()]);
    while (b.length < 5) b.push(tirer());
    const moi = forcePK([...cartes, ...b]).valeur;
    let meilleur = true;
    let egal = 0;
    for (const m of mains) {
      const v = forcePK([...m, ...b]).valeur;
      if (v > moi) {
        meilleur = false;
        break;
      }
      if (v === moi) egal++;
    }
    if (meilleur) score += egal ? 1 / (egal + 1) : 1;
  }
  return score / essais;
}

/** La décision d'un bot : selon ses chances, la cote du pot et son caractère. */
export function deciderBotPK(m: MainPK, style: StyleBotPK, hasard: () => number): ActionPK {
  const c = choixPK(m)!;
  const j = m.joueurs[m.tour!];
  const p = PROFILS[style];
  const adversaires = Math.max(1, actifs(m).length - 1);
  const eq = equitePK(j.cartes, m.board, Math.min(adversaires, 4), hasard, m.phase === 'preflop' ? 160 : 220);
  // Contre plusieurs adversaires, une main moyenne vaut moins : la barre se compare à la part « juste » (1 / joueurs).
  const juste = 1 / (adversaires + 1);
  const pot = potTotal(m);
  const cote = c.suivre / Math.max(1, pot + c.suivre);
  const relancer = (fraction: number): ActionPK => {
    if (!c.relance) return c.parole ? { type: 'parole' } : { type: 'suivre' };
    const cible = m.miseMax + Math.max(m.ecartMin, Math.round((pot * fraction * (0.8 + hasard() * 0.5)) / m.blindes.bb) * m.blindes.bb);
    const total = Math.max(c.relance.min, Math.min(c.relance.max, cible));
    return total >= c.relance.max ? { type: 'tapis' } : { type: 'relancer', total };
  };
  const force = (eq - juste) / (1 - juste); // 0 : main « juste », 1 : imbattable
  if (force > p.relancer + 0.2 && hasard() < 0.5) return relancer(p.taille * 1.6);
  if (force > p.relancer) return relancer(p.taille);
  if (c.parole) return hasard() < p.bluff ? relancer(p.taille * 0.7) : { type: 'parole' };
  if (eq >= cote + p.jouer) return hasard() < p.bluff * 0.4 ? relancer(p.taille) : { type: 'suivre' };
  if (hasard() < p.bluff * 0.25 && m.phase !== 'river') return relancer(p.taille);
  return { type: 'coucher' };
}

// ---------------------------------------------------------------------------------------------------------------
// Ce que voit le téléphone

export interface PlaceVuePK {
  id: string;
  nom: string;
  avatar: number;
  bot: boolean;
  moi?: true;
  absent?: true;
  tapis: number;
  /** Misé dans ce tour d'enchères. */
  mise: number;
  /** Les cartes : les miennes, celles montrées à l'abattage, sinon des dos (null) ; [] hors de la main. */
  cartes: (CartePK | null)[];
  couche: boolean;
  action: JoueurPK['action'];
  /** Ce qu'il gagne à la fin de la main, et sa main à l'abattage. */
  gain: number | null;
  main: { categorie: CategoriePK; cartes: CartePK[] } | null;
  bouton: boolean;
  /** En attente de la prochaine main (arrivé en cours de main, ou sans assez de jetons). */
  attente: boolean;
}

export interface VueTablePK {
  code: string;
  palier: number;
  blindes: { sb: number; bb: number };
  numero: number;
  phase: PhasePK | 'attente';
  places: PlaceVuePK[];
  board: CartePK[];
  pot: number;
  /** La place qui a la parole, et le temps qui lui reste. */
  tour: string | null;
  reste: number | null;
  duree: number | null;
  /** Mes choix quand c'est à moi. */
  choix: ChoixPK | null;
  /** Ma meilleure main du moment (avec le board). */
  maForce: CategoriePK | null;
  hote: boolean;
  solde: number;
  messages: { nom: string; texte: string }[];
  /** Commission prise sur le dernier pot. */
  commission: number;
}

export interface ResumeTablePK {
  code: string;
  palier: number;
  joueurs: { nom: string; avatar: number; bot: boolean }[];
  max: number;
}
