/**
 * Le mode « Baron Soirée » (parties privées, 18 ans et plus) : la partie se joue normalement, et le jeu dit en plus
 * qui boit (des gorgées) et qui distribue. Tout est compté ici, sans toucher aux règles ni aux points de la partie.
 *
 * - Fin de nuit : une annonce réussie fait distribuer autant de gorgées que de plis annoncés ; ratée, on boit une
 *   gorgée par pli d'écart. L'annonce zéro vaut le numéro de la nuit : réussie, on distribue autant de gorgées que le
 *   numéro de la nuit ; ratée, on les boit.
 * - Le pli gagné avec le Baron fait distribuer 2 gorgées ; un Braquage fait boire 2 gorgées à celui qui a perdu son Baron.
 * - Le premier Chat noir de chaque nuit : tout le monde doit toucher le chat ; le dernier (ou ceux qui ne l'ont pas
 *   touché) boit.
 * - Les événements de la nuit : Descente de police (tout le monde boit), Couvre-feu (silence jusqu'au pli suivant),
 *   Alliance (les alliés boivent ensemble toute la nuit), Trahison (chacun distribue), Casse du siècle (le plus de
 *   plis distribue 3 gorgées en fin de nuit).
 * - Fin de partie : le dernier boit 3 gorgées (le « cul sec du Baron » en Nuit du Baron).
 *
 * L'intensité (Apéro, Soirée, Nuit du Baron) règle les doses. Au-delà du plafond, ou pour qui l'a choisi (ou pour tous
 * en « sans alcool »), chaque gorgée devient un gage.
 */
import { CARTE } from './cartes';
import type { EtatPartie, TypeEvenement } from './types';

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
/** La durée pour toucher le Chat noir. */
export const DUREE_CHAT_MS = 5000;
export const niveauSoireeValide = (x: unknown): x is NiveauSoiree => typeof x === 'string' && (NIVEAUX_SOIREE as string[]).includes(x);

/** La dose selon l'intensité (au moins 1 dès qu'il y a quelque chose à boire). */
export function dose(niveau: NiveauSoiree, n: number): number {
  if (n <= 0) return 0;
  return niveau === 'apero' ? Math.ceil(n / 2) : niveau === 'nuit' ? Math.ceil(n * 1.5) : n;
}

/** Les gages (pour qui ne boit pas, ou au-delà du plafond). */
export const GAGES: [string, string][] = [
  ['Imite le Baron pendant tout le pli suivant.', 'Impersonate the Baron for the whole next trick.'],
  ['Annonce tes plis en chantant à la prochaine nuit.', 'Sing your bid at the next night.'],
  ['Fais un compliment sincère à chaque joueur.', 'Give every player a sincere compliment.'],
  ['Joue la prochaine nuit avec une main dans le dos.', 'Play the next night with one hand behind your back.'],
  ['Raconte ta pire anecdote de soirée.', 'Tell your worst party story.'],
  ['Parle avec un accent jusqu’à la fin de la nuit.', 'Speak with an accent until the end of the night.'],
  ['Tes voisins choisissent ton surnom pour la partie.', 'Your neighbours choose your nickname for the game.'],
  ['Fais 10 squats, tout de suite.', 'Do 10 squats, right now.'],
  ['Mime ta dernière carte jouée.', 'Mime the last card you played.'],
  ['Le gagnant du prochain pli te pose une question : réponds franchement.', 'The winner of the next trick asks you a question: answer honestly.'],
];

export interface JoueurSoiree {
  /** Gorgées bues, gages reçus, gorgées encore à distribuer, gorgées distribuées. */
  bu: number;
  gages: number;
  aDistribuer: number;
  donne: number;
  /** Ce joueur a choisi les gages plutôt que l'alcool. */
  sansAlcool: boolean;
}
export type TypeAnnonceSoiree = 'evenement' | 'nuit' | 'baron' | 'chat' | 'distribue' | 'boit' | 'fin';
export interface AnnonceSoiree {
  n: number;
  type: TypeAnnonceSoiree;
  texte: [string, string];
  /** Annonce plein écran (événement, Chat noir, fin de partie). */
  grande?: boolean;
  /** Les joueurs concernés (qui boivent ou distribuent). */
  joueurs?: string[];
  /** Le gage tiré, quand une gorgée devient un gage. */
  gage?: [string, string];
}
export interface EtatSoiree {
  niveau: NiveauSoiree;
  /** « Sans alcool » : tout le monde en gages. */
  sansAlcool: boolean;
  plafond: number;
  joueurs: Record<string, JoueurSoiree>;
  annonces: AnnonceSoiree[];
  compteur: number;
  /** Le Chat noir à toucher : fin de la fenêtre, qui l'a touché (dans l'ordre), la nuit. */
  chat: { fin: number; touches: string[]; nuit: number } | null;
  /** Les nuits où le Chat noir a déjà fait toucher. */
  nuitsChat: number[];
}
export interface VueSoiree {
  niveau: NiveauSoiree;
  sansAlcool: boolean;
  plafond: number;
  joueurs: Record<string, JoueurSoiree>;
  annonces: AnnonceSoiree[];
  chat: { finDans: number; touche: boolean } | null;
}

export function creerSoiree(niveau: NiveauSoiree, sansAlcool: boolean): EtatSoiree {
  return { niveau, sansAlcool, plafond: PLAFOND_SOIREE[niveau], joueurs: {}, annonces: [], compteur: 0, chat: null, nuitsChat: [] };
}
/** Une nouvelle partie (ou une revanche) : les compteurs repartent de zéro, les choix « sans alcool » restent. */
export function remettreSoiree(s: EtatSoiree) {
  for (const j of Object.values(s.joueurs)) Object.assign(j, { bu: 0, gages: 0, aDistribuer: 0, donne: 0 });
  s.annonces = [];
  s.chat = null;
  s.nuitsChat = [];
}
export function joueurSoiree(s: EtatSoiree, id: string): JoueurSoiree {
  return (s.joueurs[id] ??= { bu: 0, gages: 0, aDistribuer: 0, donne: 0, sansAlcool: false });
}

function annoncer(s: EtatSoiree, a: Omit<AnnonceSoiree, 'n'>) {
  s.compteur += 1;
  s.annonces.push({ n: s.compteur, ...a });
  if (s.annonces.length > 30) s.annonces.splice(0, s.annonces.length - 30);
}
const pluriel = (n: number, fr: string, en: string): [string, string] => [`${n} ${fr}${n > 1 ? 's' : ''}`, `${n} ${en}${n > 1 ? 's' : ''}`];

export type Hasard = (n: number) => number;
const hasardParDefaut: Hasard = (n) => Math.floor(Math.random() * n);

/**
 * Un joueur boit n gorgées (déjà dosées) ; au-delà du plafond, ou s'il est sans alcool, ce sont des gages.
 * Son allié de la nuit (Alliance) boit avec lui.
 */
export function boire(s: EtatSoiree, partie: EtatPartie | null, id: string, n: number, raison: [string, string], nom: (id: string) => string, hasard: Hasard = hasardParDefaut, sansAllie = false) {
  if (n <= 0) return;
  const j = joueurSoiree(s, id);
  let gorgees = 0;
  let gages = 0;
  for (let k = 0; k < n; k++) {
    if (s.sansAlcool || j.sansAlcool || j.bu + gorgees >= s.plafond) gages++;
    else gorgees++;
  }
  j.bu += gorgees;
  j.gages += gages;
  const [gf, ge] = pluriel(gorgees, 'gorgée', 'sip');
  const [af, ae] = pluriel(gages, 'gage', 'forfeit');
  const quoi: [string, string] = gorgees && gages ? [`${gf} et ${af}`, `${ge} and ${ae}`] : gorgees ? [gf, ge] : [af, ae];
  annoncer(s, {
    type: 'boit',
    joueurs: [id],
    texte: [`${nom(id)} ${gorgees ? 'boit' : 'prend'} ${quoi[0]} (${raison[0]})`, `${nom(id)} ${gorgees ? 'drinks' : 'takes'} ${quoi[1]} (${raison[1]})`],
    ...(gages ? { gage: GAGES[hasard(GAGES.length)] } : {}),
  });
  if (sansAllie || !partie) return;
  for (const [a, b] of partie.alliances ?? []) {
    const allie = a === id ? b : b === id ? a : null;
    if (allie) boire(s, partie, allie, n, ['allié de la nuit', 'ally of the night'], nom, hasard, true);
  }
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
  boire(s, partie, vers, 1, [`de la part de ${nom(de)}`, `from ${nom(de)}`], nom, hasard);
  return null;
}

const TEXTES_EVENEMENTS: Record<TypeEvenement, (d: number) => [string, string]> = {
  descente_police: (d) => [`Descente de police ! Tout le monde boit ${pluriel(d, 'gorgée', 'sip')[0]}.`, `Police raid! Everyone drinks ${pluriel(d, 'gorgée', 'sip')[1]}.`],
  couvre_feu: () => ['Couvre-feu ! Silence jusqu’au prochain pli : celui qui parle boit.', 'Curfew! Silence until the next trick: whoever talks drinks.'],
  alliance: () => ['Alliance : cette nuit, les alliés boivent ensemble.', 'Alliance: tonight, allies drink together.'],
  trahison: (d) => [`Trahison ! Chacun distribue ${pluriel(d, 'gorgée', 'sip')[0]}.`, `Betrayal! Everyone hands out ${pluriel(d, 'gorgée', 'sip')[1]}.`],
  casse_du_siecle: (d) => [`Casse du siècle : le plus de plis cette nuit distribue ${pluriel(d, 'gorgée', 'sip')[0]}.`, `Heist of the century: the most tricks tonight hands out ${pluriel(d, 'gorgée', 'sip')[1]}.`],
};

const speciale = (carteId: string) => CARTE[carteId]?.speciale;
const estChatNoir = (carteId: string) => CARTE[carteId]?.type === 'atout';

/**
 * La partie vient de changer (avant : l'état d'avant, null au lancement) : les gorgées et les annonces qui en
 * découlent. Rend true si le Chat noir vient d'ouvrir sa fenêtre (le serveur la referme au bout de DUREE_CHAT_MS).
 */
export function suivreSoiree(s: EtatSoiree, avant: EtatPartie | null, apres: EtatPartie, nom: (id: string) => string, maintenant: number, hasard: Hasard = hasardParDefaut): boolean {
  for (const j of apres.joueurs) joueurSoiree(s, j.id);
  const ids = apres.joueurs.map((j) => j.id);
  let chatOuvert = false;

  // Une nouvelle nuit : son événement.
  if (!avant || avant.nuit !== apres.nuit) {
    const ev = apres.evenement;
    annoncer(s, { type: 'nuit', texte: [`Nuit ${apres.nuit}`, `Night ${apres.nuit}`] });
    if (ev) {
      const d = dose(s.niveau, ev === 'casse_du_siecle' ? 3 : 1);
      annoncer(s, { type: 'evenement', grande: true, texte: TEXTES_EVENEMENTS[ev](d) });
      if (ev === 'descente_police') for (const id of ids) boire(s, apres, id, d, ['Descente de police', 'Police raid'], nom, hasard, true);
      if (ev === 'trahison') for (const id of ids) faireDistribuer(s, id, d, ['Trahison', 'Betrayal'], nom);
    }
  }

  // Un pli vient de se terminer.
  const pli = apres.dernierPli;
  if (pli && JSON.stringify(pli) !== JSON.stringify(avant?.dernierPli ?? null)) {
    const baron = pli.cartes.find((c) => speciale(c.carteId) === 'baron');
    if (baron && pli.braquage) {
      annoncer(s, { type: 'baron', texte: [`Braquage ! ${nom(pli.gagnantId)} vole le Baron de ${nom(baron.joueurId)}.`, `Heist! ${nom(pli.gagnantId)} steals ${nom(baron.joueurId)}’s Baron.`] });
      boire(s, apres, baron.joueurId, dose(s.niveau, 2), ['Baron braqué', 'Baron stolen'], nom, hasard);
    } else if (baron && baron.joueurId === pli.gagnantId) {
      faireDistribuer(s, pli.gagnantId, dose(s.niveau, 2), ['pli gagné avec le Baron', 'trick won with the Baron'], nom);
    }
    // Le premier Chat noir de la nuit : tout le monde touche le chat.
    if (pli.cartes.some((c) => estChatNoir(c.carteId)) && !s.nuitsChat.includes(apres.nuit) && apres.phase !== 'FIN_DE_PARTIE') {
      s.nuitsChat.push(apres.nuit);
      s.chat = { fin: maintenant + DUREE_CHAT_MS, touches: [], nuit: apres.nuit };
      annoncer(s, { type: 'chat', grande: true, texte: ['Le Chat noir ! Touchez le chat : le dernier boit !', 'The Black Cat! Tap the cat: the last one drinks!'] });
      chatOuvert = true;
    }
  }

  // La nuit est finie : les annonces de chacun.
  if (avant && avant.phase !== 'FIN_DE_NUIT' && (apres.phase === 'FIN_DE_NUIT' || (apres.phase === 'FIN_DE_PARTIE' && avant.phase !== 'FIN_DE_PARTIE'))) {
    const bilan = apres.bilans[apres.bilans.length - 1];
    if (bilan && !s.annonces.some((a) => a.type === 'fin' && a.texte[1] === `End of night ${bilan.nuit}`)) {
      annoncer(s, { type: 'fin', texte: [`Fin de la nuit ${bilan.nuit}`, `End of night ${bilan.nuit}`] });
      for (const sc of bilan.scores) {
        if (sc.annonce === 0) {
          const d = dose(s.niveau, bilan.nuit);
          if (sc.plis === 0) faireDistribuer(s, sc.joueurId, d, [`annonce zéro réussie, nuit ${bilan.nuit}`, `zero bid made, night ${bilan.nuit}`], nom);
          else boire(s, apres, sc.joueurId, d, [`annonce zéro ratée, nuit ${bilan.nuit}`, `zero bid missed, night ${bilan.nuit}`], nom, hasard);
        } else if (sc.plis === sc.annonce) {
          faireDistribuer(s, sc.joueurId, dose(s.niveau, sc.annonce), [`annonce de ${sc.annonce} réussie`, `bid of ${sc.annonce} made`], nom);
        } else {
          boire(s, apres, sc.joueurId, dose(s.niveau, Math.abs(sc.plis - sc.annonce)), [`${Math.abs(sc.plis - sc.annonce)} d’écart`, `off by ${Math.abs(sc.plis - sc.annonce)}`], nom, hasard);
        }
      }
      if (bilan.evenement === 'casse_du_siecle') {
        const max = Math.max(...bilan.scores.map((x) => x.plis));
        if (max > 0) for (const sc of bilan.scores) if (sc.plis === max) faireDistribuer(s, sc.joueurId, dose(s.niveau, 3), ['Casse du siècle', 'Heist of the century'], nom);
      }
    }
  }

  // Fin de partie : le dernier boit.
  if (apres.phase === 'FIN_DE_PARTIE' && avant?.phase !== 'FIN_DE_PARTIE') {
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
    for (const id of derniers) boire(s, apres, id, culSec ? 5 : dose(s.niveau, 3), culSec ? ['cul sec du Baron', 'the Baron’s bottoms-up'] : ['dernier de la partie', 'last of the game'], nom, hasard, true);
  }
  return chatOuvert;
}

/** Un joueur touche le Chat noir (une fois). */
export function toucherChat(s: EtatSoiree, id: string, maintenant: number): boolean {
  if (!s.chat || maintenant > s.chat.fin || s.chat.touches.includes(id)) return false;
  s.chat.touches.push(id);
  return true;
}
/** Fin de la fenêtre du Chat noir : ceux qui ne l'ont pas touché boivent ; sinon, le dernier à l'avoir touché. */
export function fermerChat(s: EtatSoiree, partie: EtatPartie | null, nom: (id: string) => string, hasard: Hasard = hasardParDefaut) {
  const c = s.chat;
  if (!c || !partie) return;
  s.chat = null;
  const ids = partie.joueurs.map((j) => j.id);
  const absents = ids.filter((id) => !c.touches.includes(id));
  const perdants = absents.length ? absents : c.touches.slice(-1);
  for (const id of perdants) boire(s, partie, id, dose(s.niveau, 1), ['Chat noir', 'Black Cat'], nom, hasard);
}

/** Ce que voit un joueur. */
export function vueSoiree(s: EtatSoiree, moi: string, maintenant: number): VueSoiree {
  return {
    niveau: s.niveau,
    sansAlcool: s.sansAlcool,
    plafond: s.plafond,
    joueurs: s.joueurs,
    annonces: s.annonces.slice(-12),
    chat: s.chat ? { finDans: Math.max(0, s.chat.fin - maintenant), touche: s.chat.touches.includes(moi) } : null,
  };
}
