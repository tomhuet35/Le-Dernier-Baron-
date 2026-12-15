/**
 * Le mode « Baron Soirée » (parties privées, 18 ans et plus) : la partie se joue normalement ; à la fin de chaque nuit,
 * les annonces se paient en gorgées. Rien d'autre ne fait boire pendant la nuit (ni le Chat noir, ni les autres cartes,
 * ni les événements).
 *
 * - Annonce réussie : on gagne le droit de distribuer autant de gorgées que de plis annoncés (une ou plusieurs au
 *   même joueur). L'annonce zéro réussie fait distribuer autant de gorgées que le numéro de la nuit.
 * - Annonce ratée : on ne distribue rien, et on boit une gorgée par pli d'écart (l'annonce zéro ratée : le numéro de
 *   la nuit).
 * - Le compteur « à boire » est celui de la nuit : on boit ses gorgées à la fin de la nuit, pendant une courte pause
 *   (le temps de boire), puis il repart de zéro pour la nuit suivante. Les gorgées pas distribuées à temps le sont au
 *   hasard.
 * - Le gage de la nuit : pour le plus gros écart d'annonce de la nuit, tiré dans les thèmes choisis par l'hôte
 *   (classiques, vie de la coloc, autour des gorgées, complices). On peut le refuser : 2 gorgées à la place.
 * - Fin de partie : le dernier boit 3 gorgées (le « cul sec du Baron » en Nuit du Baron) et reçoit le gage du Baron.
 *
 * L'intensité (Apéro, Soirée, Nuit du Baron) règle les doses. Au-delà du plafond de la partie, ou pour qui l'a choisi
 * (ou pour tous en « sans alcool »), chaque gorgée devient un gage.
 */
import type { EtatPartie } from './types';

export type NiveauSoiree = 'apero' | 'soiree' | 'nuit';
export const NIVEAUX_SOIREE: NiveauSoiree[] = ['apero', 'soiree', 'nuit'];
export const NOMS_NIVEAUX_SOIREE: Record<NiveauSoiree, [string, string]> = {
  apero: ['Apéro', 'Aperitif'],
  soiree: ['Soirée', 'Party'],
  nuit: ['Nuit du Baron', 'Baron’s Night'],
};
export const TEXTES_NIVEAUX_SOIREE: Record<NiveauSoiree, [string, string]> = {
  apero: ['Doses divisées par deux, 10 gorgées au plus', 'Half doses, 10 sips at most'],
  soiree: ['Les doses normales, 20 gorgées au plus', 'Normal doses, 20 sips at most'],
  nuit: ['Doses × 1,5, 30 gorgées au plus, cul sec du Baron', 'Doses × 1.5, 30 sips at most, the Baron’s bottoms-up'],
};
/** Le plafond de gorgées par joueur et par partie : au-delà, ce sont des gages. */
export const PLAFOND_SOIREE: Record<NiveauSoiree, number> = { apero: 10, soiree: 20, nuit: 30 };
/** La pause pour boire, au début de chaque nuit (la partie attend). */
export const DUREE_BOIRE_MS = 12_000;
export const niveauSoireeValide = (x: unknown): x is NiveauSoiree => typeof x === 'string' && (NIVEAUX_SOIREE as string[]).includes(x);

/** La dose selon l'intensité (au moins 1 dès qu'il y a quelque chose à boire). */
export function dose(niveau: NiveauSoiree, n: number): number {
  if (n <= 0) return 0;
  return niveau === 'apero' ? Math.ceil(n / 2) : niveau === 'nuit' ? Math.ceil(n * 1.5) : n;
}

/**
 * Les gages, par thème (l'hôte choisit les thèmes de la partie). {autre} : un autre joueur, tiré au hasard.
 * On peut toujours refuser un gage : 2 gorgées à la place.
 */
export type CategorieGage = 'classiques' | 'coloc' | 'gorgees' | 'complices';
export const CATEGORIES_GAGES: CategorieGage[] = ['classiques', 'coloc', 'gorgees', 'complices'];
export const NOMS_CATEGORIES_GAGES: Record<CategorieGage, [string, string]> = {
  classiques: ['Classiques', 'Classics'],
  coloc: ['Vie de la coloc', 'Flatshare life'],
  gorgees: ['Autour des gorgées', 'About sips'],
  complices: ['Complices', 'Close'],
};
export const TEXTES_CATEGORIES_GAGES: Record<CategorieGage, [string, string]> = {
  classiques: ['Imitations, anecdotes, chansons…', 'Impressions, stories, songs…'],
  coloc: ['Vaisselle, poubelles, courses, ménage…', 'Dishes, bins, shopping, cleaning…'],
  gorgees: ['Trinquer, boire de la main gauche, servir tout le monde…', 'Toasts, left-handed sips, pouring for everyone…'],
  complices: ['Bises, câlins, slow, massage des épaules… si tout le monde est d’accord', 'Cheek kisses, hugs, slow dance, shoulder rub… if everyone agrees'],
};
export const GAGES_PAR_CATEGORIE: Record<CategorieGage, [string, string][]> = {
  classiques: [
    ['Imite le Baron pendant tout le pli suivant.', 'Impersonate the Baron for the whole next trick.'],
    ['Annonce tes plis en chantant à la prochaine nuit.', 'Sing your bid at the next night.'],
    ['Fais un compliment sincère à chaque joueur.', 'Give every player a sincere compliment.'],
    ['Joue la prochaine nuit avec une main dans le dos.', 'Play the next night with one hand behind your back.'],
    ['Raconte ta pire anecdote de soirée.', 'Tell your worst party story.'],
    ['Parle avec un accent jusqu’à la fin de la nuit.', 'Speak with an accent until the end of the night.'],
    ['Les autres choisissent ton surnom pour la partie.', 'The others choose your nickname for the game.'],
    ['Fais 10 squats, tout de suite.', 'Do 10 squats, right now.'],
    ['Mime ta dernière carte jouée.', 'Mime the last card you played.'],
    ['{autre} te pose une question : réponds franchement.', '{autre} asks you a question: answer honestly.'],
  ],
  coloc: [
    ['Tu fais la vaisselle demain.', 'You do the dishes tomorrow.'],
    ['Tu sors les poubelles cette semaine.', 'You take the bins out this week.'],
    ['Tu prépares le petit-déjeuner de demain pour toute la coloc.', 'You make tomorrow’s breakfast for the whole flat.'],
    ['Tu passes l’aspirateur dans le salon demain.', 'You vacuum the living room tomorrow.'],
    ['Tu ranges le salon avant d’aller dormir.', 'You tidy the living room before bed.'],
    ['Tu fais les prochaines courses.', 'You do the next grocery run.'],
    ['Tu nettoies la salle de bain cette semaine.', 'You clean the bathroom this week.'],
    ['{autre} choisit le film de demain soir.', '{autre} picks tomorrow night’s film.'],
    ['Tu cuisines le prochain dîner de la coloc.', 'You cook the flat’s next dinner.'],
    ['Tu changes le rouleau de papier toilette la prochaine fois, sans râler.', 'You replace the toilet roll next time, without complaining.'],
  ],
  gorgees: [
    ['Tu bois tes prochaines gorgées de la main gauche.', 'You drink your next sips left-handed.'],
    ['Tu trinques avec {autre} et vous buvez une gorgée ensemble.', 'You toast with {autre} and you both drink a sip.'],
    ['Tu remplis le verre de tout le monde.', 'You top up everyone’s glass.'],
    ['Tu inventes un toast, et tout le monde trinque.', 'You make up a toast, and everyone clinks glasses.'],
    ['Interdit de dire « boire » jusqu’à la nuit suivante, sinon 1 gorgée.', 'Don’t say “drink” until the next night, or 1 sip.'],
    ['{autre} devient ton compagnon de verre : il boit quand tu bois, jusqu’à la nuit suivante.', '{autre} becomes your drinking buddy: they drink when you drink, until the next night.'],
    ['Tu bois ta prochaine gorgée bras dessus, bras dessous avec {autre}.', 'You drink your next sip arm in arm with {autre}.'],
    ['Tu prépares un verre d’eau pour chacun : on boit aussi de l’eau.', 'You pour everyone a glass of water: water counts too.'],
  ],
  complices: [
    ['Fais la bise à {autre}.', 'Give {autre} a kiss on the cheek.'],
    ['Fais un câlin de 10 secondes à {autre}.', 'Give {autre} a 10-second hug.'],
    ['Masse les épaules de {autre} pendant une minute.', 'Rub {autre}’s shoulders for one minute.'],
    ['Danse un slow de 30 secondes avec {autre}.', 'Slow dance with {autre} for 30 seconds.'],
    ['Tiens la main de {autre} pendant tout le prochain pli.', 'Hold {autre}’s hand for the whole next trick.'],
    ['Regarde {autre} dans les yeux 15 secondes sans rire.', 'Look {autre} in the eyes for 15 seconds without laughing.'],
    ['Fais ton plus beau compliment charmeur à {autre}.', 'Give {autre} your most charming compliment.'],
    ['Assieds-toi épaule contre épaule avec {autre} jusqu’à la nuit suivante.', 'Sit shoulder to shoulder with {autre} until the next night.'],
    ['Fais un baisemain à {autre}.', 'Kiss {autre}’s hand like a true Baron.'],
    ['Échange un accessoire avec {autre} jusqu’à la fin de la partie.', 'Swap an accessory with {autre} until the end of the game.'],
  ],
};
/** Rétrocompatibilité : les gages classiques. */
export const GAGES = GAGES_PAR_CATEGORIE.classiques;

export interface JoueurSoiree {
  /** Cette nuit : gorgées à boire, gages, gorgées encore à distribuer. */
  aBoire: number;
  gagesNuit: number;
  aDistribuer: number;
  /** Toute la partie : gorgées bues, gages, gorgées distribuées. */
  bu: number;
  gages: number;
  donne: number;
  /** Ce joueur a choisi les gages plutôt que l'alcool. */
  sansAlcool: boolean;
  /** Le gage de la nuit (le plus gros écart d'annonce de la nuit, ou le dernier de la partie). */
  gageNuit: [string, string] | null;
}
export type TypeAnnonceSoiree = 'nuit' | 'distribue' | 'boit' | 'fin' | 'gage';
export interface AnnonceSoiree {
  n: number;
  type: TypeAnnonceSoiree;
  texte: [string, string];
  /** Annonce plein écran (gage de la nuit, fin de partie). */
  grande?: boolean;
  /** Les joueurs concernés (qui boivent ou distribuent). */
  joueurs?: string[];
  /** Le gage tiré, quand une gorgée devient un gage. */
  gage?: [string, string];
}
/** La pause pour boire : jusqu'à quand, la nuit qui vient de finir, ce que chacun boit. */
export interface PauseBoire {
  fin: number;
  nuit: number;
  liste: { id: string; gorgees: number; gages: number; gage?: [string, string] }[];
  /** La fin de la partie (pas de nuit suivante). */
  derniere?: boolean;
}
export interface EtatSoiree {
  niveau: NiveauSoiree;
  /** « Sans alcool » : tout le monde en gages. */
  sansAlcool: boolean;
  plafond: number;
  /** Les thèmes de gages de la partie. */
  categories: CategorieGage[];
  joueurs: Record<string, JoueurSoiree>;
  annonces: AnnonceSoiree[];
  compteur: number;
  boire: PauseBoire | null;
}
export interface VueSoiree {
  niveau: NiveauSoiree;
  sansAlcool: boolean;
  plafond: number;
  categories: CategorieGage[];
  joueurs: Record<string, JoueurSoiree>;
  annonces: AnnonceSoiree[];
  boire: (Omit<PauseBoire, 'fin'> & { finDans: number }) | null;
}

export function creerSoiree(niveau: NiveauSoiree, sansAlcool: boolean, categories: CategorieGage[] = ['classiques', 'coloc', 'gorgees']): EtatSoiree {
  const c = categories.filter((x) => CATEGORIES_GAGES.includes(x));
  return { niveau, sansAlcool, plafond: PLAFOND_SOIREE[niveau], categories: c.length ? c : ['classiques'], joueurs: {}, annonces: [], compteur: 0, boire: null };
}

/** Un gage tiré dans les thèmes de la partie ({autre} : un autre joueur, au hasard). */
export function tirerGage(s: EtatSoiree, id: string, nom: (id: string) => string, hasard: Hasard = hasardParDefaut): [string, string] {
  const tous = s.categories.flatMap((c) => GAGES_PAR_CATEGORIE[c]);
  const [fr, en] = tous[hasard(tous.length)];
  const autres = Object.keys(s.joueurs).filter((x) => x !== id);
  const autre = autres.length ? nom(autres[hasard(autres.length)]) : '?';
  return [fr.replaceAll('{autre}', autre), en.replaceAll('{autre}', autre)];
}
/** Une nouvelle partie (ou une revanche) : les compteurs repartent de zéro, les choix « sans alcool » restent. */
export function remettreSoiree(s: EtatSoiree) {
  for (const j of Object.values(s.joueurs)) Object.assign(j, { aBoire: 0, gagesNuit: 0, aDistribuer: 0, bu: 0, gages: 0, donne: 0, gageNuit: null });
  s.annonces = [];
  s.boire = null;
}
export function joueurSoiree(s: EtatSoiree, id: string): JoueurSoiree {
  return (s.joueurs[id] ??= { aBoire: 0, gagesNuit: 0, aDistribuer: 0, bu: 0, gages: 0, donne: 0, sansAlcool: false, gageNuit: null });
}

function annoncer(s: EtatSoiree, a: Omit<AnnonceSoiree, 'n'>) {
  s.compteur += 1;
  s.annonces.push({ n: s.compteur, ...a });
  if (s.annonces.length > 30) s.annonces.splice(0, s.annonces.length - 30);
}
const pluriel = (n: number, fr: string, en: string): [string, string] => [`${n} ${fr}${n > 1 ? 's' : ''}`, `${n} ${en}${n > 1 ? 's' : ''}`];

export type Hasard = (n: number) => number;
const hasardParDefaut: Hasard = (n) => Math.floor(Math.random() * n);

/** Un joueur doit boire n gorgées (déjà dosées) cette nuit ; au-delà du plafond, ou s'il est sans alcool, ce sont des gages. */
export function boire(s: EtatSoiree, id: string, n: number, raison: [string, string], nom: (id: string) => string, hasard: Hasard = hasardParDefaut) {
  if (n <= 0) return;
  const j = joueurSoiree(s, id);
  let gorgees = 0;
  let gages = 0;
  for (let k = 0; k < n; k++) {
    if (s.sansAlcool || j.sansAlcool || j.bu + gorgees >= s.plafond) gages++;
    else gorgees++;
  }
  j.aBoire += gorgees;
  j.bu += gorgees;
  j.gagesNuit += gages;
  j.gages += gages;
  const [gf, ge] = pluriel(gorgees, 'gorgée', 'sip');
  const [af, ae] = pluriel(gages, 'gage', 'forfeit');
  const quoi: [string, string] = gorgees && gages ? [`${gf} et ${af}`, `${ge} and ${ae}`] : gorgees ? [gf, ge] : [af, ae];
  annoncer(s, {
    type: 'boit',
    joueurs: [id],
    texte: [`${nom(id)} : ${quoi[0]} à boire (${raison[0]})`, `${nom(id)}: ${quoi[1]} to drink (${raison[1]})`],
    ...(gages ? { gage: tirerGage(s, id, nom, hasard) } : {}),
  });
}

function faireDistribuer(s: EtatSoiree, id: string, n: number, raison: [string, string], nom: (id: string) => string) {
  if (n <= 0) return;
  joueurSoiree(s, id).aDistribuer += n;
  const [f, e] = pluriel(n, 'gorgée', 'sip');
  annoncer(s, { type: 'distribue', joueurs: [id], texte: [`${nom(id)} distribue ${f} (${raison[0]})`, `${nom(id)} hands out ${e} (${raison[1]})`] });
}

/** Un joueur fait boire un autre joueur (une gorgée prise sur celles qu'il a à distribuer). */
export function distribuer(s: EtatSoiree, partie: EtatPartie | null, de: string, vers: string, nom: (id: string) => string, hasard: Hasard = hasardParDefaut): string | null {
  const j = s.joueurs[de];
  if (!j || j.aDistribuer <= 0) return 'Tu n’as rien à distribuer.';
  if (de === vers || !partie?.joueurs.some((x) => x.id === vers)) return 'Choisis un autre joueur.';
  j.aDistribuer -= 1;
  j.donne += 1;
  boire(s, vers, 1, [`de la part de ${nom(de)}`, `from ${nom(de)}`], nom, hasard);
  return null;
}

/** Les gorgées pas distribuées à temps : au hasard, à un autre joueur. */
function distribuerLeReste(s: EtatSoiree, partie: EtatPartie, nom: (id: string) => string, hasard: Hasard) {
  const ids = partie.joueurs.map((j) => j.id);
  for (const id of ids) {
    const autres = ids.filter((x) => x !== id);
    while ((s.joueurs[id]?.aDistribuer ?? 0) > 0 && autres.length) distribuer(s, partie, id, autres[hasard(autres.length)], nom, hasard);
  }
}

/** Le gage de la nuit (ou de fin de partie) : annoncé en grand, et montré pendant la pause pour boire. */
function donnerGage(s: EtatSoiree, id: string, titre: [string, string], nom: (id: string) => string, hasard: Hasard) {
  const g = tirerGage(s, id, nom, hasard);
  joueurSoiree(s, id).gageNuit = g;
  annoncer(s, { type: 'gage', grande: true, joueurs: [id], gage: g, texte: [`${titre[0]} : ${nom(id)}`, `${titre[1]}: ${nom(id)}`] });
}

/** La pause pour boire : ce que chacun boit cette nuit, puis les compteurs de la nuit repartent de zéro. */
function pauseBoire(s: EtatSoiree, partie: EtatPartie, nuit: number, maintenant: number, derniere: boolean) {
  const liste = partie.joueurs.map((j) => {
    const x = s.joueurs[j.id];
    return { id: j.id, gorgees: x?.aBoire ?? 0, gages: x?.gagesNuit ?? 0, ...(x?.gageNuit ? { gage: x.gageNuit } : {}) };
  });
  s.boire = { fin: maintenant + DUREE_BOIRE_MS, nuit, liste, ...(derniere ? { derniere: true } : {}) };
  if (!derniere) for (const j of partie.joueurs) Object.assign(joueurSoiree(s, j.id), { aBoire: 0, gagesNuit: 0, aDistribuer: 0, gageNuit: null });
}

/**
 * La partie vient de changer (avant : l'état d'avant, null au lancement) : les gorgées et les annonces qui en
 * découlent. Rend true quand la pause pour boire commence (la partie doit attendre DUREE_BOIRE_MS).
 */
export function suivreSoiree(s: EtatSoiree, avant: EtatPartie | null, apres: EtatPartie, nom: (id: string) => string, maintenant: number, hasard: Hasard = hasardParDefaut): boolean {
  for (const j of apres.joueurs) joueurSoiree(s, j.id);
  const ids = apres.joueurs.map((j) => j.id);
  let pause = false;

  // La nuit est finie : les annonces de chacun.
  if (avant && avant.phase !== 'FIN_DE_NUIT' && (apres.phase === 'FIN_DE_NUIT' || (apres.phase === 'FIN_DE_PARTIE' && avant.phase !== 'FIN_DE_PARTIE'))) {
    const bilan = apres.bilans[apres.bilans.length - 1];
    if (bilan && !s.annonces.some((a) => a.type === 'fin' && a.texte[1] === `End of night ${bilan.nuit}`)) {
      annoncer(s, { type: 'fin', texte: [`Fin de la nuit ${bilan.nuit}`, `End of night ${bilan.nuit}`] });
      for (const sc of bilan.scores) {
        const reussie = sc.plis === sc.annonce;
        if (sc.annonce === 0) {
          const d = dose(s.niveau, bilan.nuit);
          if (reussie) faireDistribuer(s, sc.joueurId, d, [`annonce zéro réussie, nuit ${bilan.nuit}`, `zero bid made, night ${bilan.nuit}`], nom);
          else boire(s, sc.joueurId, d, [`annonce zéro ratée, nuit ${bilan.nuit}`, `zero bid missed, night ${bilan.nuit}`], nom, hasard);
        } else if (reussie) {
          faireDistribuer(s, sc.joueurId, dose(s.niveau, sc.annonce), [`annonce de ${sc.annonce} réussie`, `bid of ${sc.annonce} made`], nom);
        } else {
          const ecart = Math.abs(sc.plis - sc.annonce);
          boire(s, sc.joueurId, dose(s.niveau, ecart), [`annonce ratée de ${ecart}`, `bid missed by ${ecart}`], nom, hasard);
        }
      }
      // Le gage de la nuit : pour le plus gros écart d'annonce (au hasard entre les ex aequo).
      const ecarts = bilan.scores.map((sc) => ({ id: sc.joueurId, e: Math.abs(sc.plis - sc.annonce) }));
      const max = Math.max(0, ...ecarts.map((x) => x.e));
      if (max > 0) {
        const pires = ecarts.filter((x) => x.e === max);
        donnerGage(s, pires[hasard(pires.length)].id, [`Gage de la nuit ${bilan.nuit}`, `Forfeit of night ${bilan.nuit}`], nom, hasard);
      }
    }
  }

  // Fin de partie : le dernier boit, les gorgées pas distribuées partent au hasard, et la dernière tournée.
  if (apres.phase === 'FIN_DE_PARTIE' && avant && avant.phase !== 'FIN_DE_PARTIE') {
    const min = Math.min(...ids.map((id) => apres.scores[id] ?? 0));
    const derniers = ids.filter((id) => (apres.scores[id] ?? 0) === min);
    const culSec = s.niveau === 'nuit';
    annoncer(s, {
      type: 'fin',
      grande: true,
      joueurs: derniers,
      texte: culSec
        ? [`Le cul sec du Baron pour ${derniers.map(nom).join(' et ')} !`, `The Baron’s bottoms-up for ${derniers.map(nom).join(' and ')}!`]
        : [`Dernier de la partie : ${derniers.map(nom).join(' et ')} boit 3 gorgées !`, `Last of the game: ${derniers.map(nom).join(' and ')} drinks 3 sips!`],
    });
    for (const id of derniers) donnerGage(s, id, ['Gage du Baron, pour le dernier', 'The Baron’s forfeit, for the last'], nom, hasard);
    for (const id of derniers) boire(s, id, culSec ? 5 : dose(s.niveau, 3), culSec ? ['cul sec du Baron', 'the Baron’s bottoms-up'] : ['dernier de la partie', 'last of the game'], nom, hasard);
    distribuerLeReste(s, apres, nom, hasard);
    pauseBoire(s, apres, apres.bilans[apres.bilans.length - 1]?.nuit ?? avant.nuit, maintenant, true);
  }

  // Une nouvelle nuit commence : on boit les gorgées de la nuit passée (pause), puis les compteurs repartent de zéro.
  if (avant && avant.nuit !== apres.nuit && apres.phase !== 'FIN_DE_PARTIE') {
    distribuerLeReste(s, avant, nom, hasard);
    pauseBoire(s, apres, avant.nuit, maintenant, false);
    annoncer(s, { type: 'nuit', texte: [`Nuit ${apres.nuit}`, `Night ${apres.nuit}`] });
    pause = true;
  }
  if (!avant) annoncer(s, { type: 'nuit', texte: [`Nuit ${apres.nuit}`, `Night ${apres.nuit}`] });
  return pause;
}

/** La pause pour boire est-elle en cours ? (le serveur fait attendre la partie) */
export const resteBoire = (s: EtatSoiree | null, maintenant: number) => (s?.boire && !s.boire.derniere ? Math.max(0, s.boire.fin - maintenant) : 0);

/** Ce que voit un joueur. */
export function vueSoiree(s: EtatSoiree, maintenant: number): VueSoiree {
  const b = s.boire;
  return {
    niveau: s.niveau,
    sansAlcool: s.sansAlcool,
    plafond: s.plafond,
    categories: s.categories,
    joueurs: s.joueurs,
    annonces: s.annonces.slice(-12),
    boire: b ? { nuit: b.nuit, liste: b.liste, finDans: Math.max(0, b.fin - maintenant), ...(b.derniere ? { derniere: true } : {}) } : null,
  };
}
