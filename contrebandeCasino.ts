/**
 * The Smuggler's Fortune (Salon privé, au Bar) : le serveur est seul maître du jeu et de l'argent.
 *
 * - Un tour : la mise est vérifiée et débitée, le serveur tire tout le tour (crypto.randomInt), Free Spins, Convoi
 *   clandestin et Braquage du port compris, verse le gain et renvoie le tour (avec son identifiant unique) ; le
 *   téléphone le rejoue sans rien y changer.
 * - La Descente de police se joue ensuite, décision après décision : SÉCURISER verse le butin × le multiplicateur
 *   atteint ; CONTINUER fait tirer l'étape suivante par le serveur, au moment de la décision (jamais à l'avance : le
 *   téléphone ne peut pas savoir si la police l'attend). Une Descente en cours attend le joueur s'il quitte l'écran ;
 *   tant qu'elle n'est pas finie, la machine ne relance pas.
 * - L'historique des derniers tours de chaque joueur (identifiant, heure, mise, gain, bonus) est gardé en mémoire.
 * - L'interface de test (résultats imposés, pour vérifier les animations et les bonus) n'est ouverte qu'avec le code
 *   secret réglé sur le serveur (variable CODE_TEST_CASINO, jamais dans le code). Un tour de test ne débite ni ne verse
 *   rien et ne compte nulle part.
 * - Arrêt du serveur : une Descente pas finie est sécurisée au cran atteint (le joueur ne perd rien).
 */
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Socket } from 'socket.io';
import { MULTIPLE_GROS_GAIN, type AnnonceCasino, type VueCasino } from '../shared/casino';
import {
  etapeDescenteSF,
  gainDescenteSF,
  jouerSF,
  JACKPOTS_LISTE_SF,
  MISES_SF,
  sommetDescenteSF,
  valeurDescenteSF,
  type DescenteSF,
  type ForcerSF,
  type HistoriqueSF,
  type IssueDescenteSF,
  type JackpotSF,
  type TourServeurSF,
  type TourSF,
  type VueDescenteSF,
} from '../shared/contrebande';
import { meilleurTirage } from '../shared/profilCasino';
import type { Identite } from './comptes';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string; casino?: VueCasino };
type Rappel = (r: Reponse) => void;

/** Une Descente qui attend les décisions du joueur. */
interface DescenteEnCours {
  id: string;
  mise: number;
  descente: DescenteSF;
  /** Ce que le tour a déjà rapporté (pour le plafond de 5 000 fois la mise). */
  deja: number;
  test: boolean;
}
export interface OptionsContrebande {
  banque: BanqueCasino;
  annoncer: (a: AnnonceCasino) => void;
  /** La vue du salon envoyée avec chaque réponse (solde, niveau…). */
  vue: (uid: string) => VueCasino;
  /** Le nombre de tirages de la chance des nouveaux joueurs (1 : normal). */
  chance?: (uid: string) => number;
  /** Les contrats du salon : un bonus de la machine, un gros jackpot. */
  evenement?: (uid: string, nom: 'bonusMachine' | 'jackpot') => void;
  /** Le hasard (tests) : un nombre de 0 à 1, et un entier de 0 à n − 1 ; crypto.randomInt sinon. */
  hasard?: () => number;
  entier?: (n: number) => number;
  /** Le code secret de l'interface de test ; null ou vide : l'interface de test est fermée. */
  codeTest?: string | null;
  horloge?: () => number;
}

/** Délai minimal entre deux tours (les rouleaux tournent bien plus longtemps à l'écran). */
const ECART_TOURS_MS = 350;
const HISTORIQUE_MAX = 30;

export function creerContrebande(options: OptionsContrebande) {
  const { banque } = options;
  const entier = options.entier ?? ((n: number) => randomInt(n));
  const hasard = options.hasard ?? (() => randomInt(1_000_000_000) / 1_000_000_000);
  const horloge = options.horloge ?? Date.now;
  const descentes = new Map<string, DescenteEnCours>();
  const historiques = new Map<string, HistoriqueSF[]>();
  const occupes = new Set<string>();
  const derniers = new Map<string, number>();

  const vueDescente = (d: DescenteEnCours): VueDescenteSF => ({ id: d.id, mise: d.mise, jetons: d.descente.jetons, butin: d.descente.butin, cran: d.descente.cran, deja: d.deja, test: d.test });

  /** Le code de test est-il le bon ? (comparaison à temps constant) */
  function codeValide(code: unknown): boolean {
    const attendu = options.codeTest?.trim();
    if (!attendu || typeof code !== 'string') return false;
    const a = Buffer.from(code.trim());
    const b = Buffer.from(attendu);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Les résultats imposés, lus avec prudence (le téléphone peut envoyer n'importe quoi). */
  function lireForcer(x: unknown): ForcerSF {
    const f = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === 'number' && v >= 3 && v <= 5 ? Math.floor(v) : undefined);
    const out: ForcerSF = {};
    if (f.gros === true) out.gros = true;
    if (f.livraison === true) out.livraison = true;
    if (n(f.scatters)) out.scatters = n(f.scatters);
    if (n(f.convoi)) out.convoi = n(f.convoi);
    if (n(f.braquage)) out.braquage = n(f.braquage);
    if (n(f.descente)) out.descente = n(f.descente);
    if (typeof f.jackpot === 'string' && (JACKPOTS_LISTE_SF as readonly string[]).includes(f.jackpot)) out.jackpot = f.jackpot as JackpotSF;
    return out;
  }

  function noter(uid: string, h: HistoriqueSF) {
    historiques.set(uid, [h, ...(historiques.get(uid) ?? [])].slice(0, HISTORIQUE_MAX));
  }
  /** Ajoute le gain de la Descente à la ligne de son tour dans l'historique. */
  function noterDescente(uid: string, id: string, gain: number) {
    const l = historiques.get(uid);
    const h = l?.find((x) => x.id === id);
    if (h) h.gain += gain;
  }

  /** Le butin de la Descente versé (sécurisé, échappé ou pris) : elle est finie. */
  function finirDescente(uid: string, d: DescenteEnCours, x: number): number {
    descentes.delete(uid);
    const gain = gainDescenteSF(x, d.mise, d.deja);
    if (d.test) return gain;
    if (gain > 0) banque.crediter(uid, gain);
    noterDescente(uid, d.id, gain);
    const total = d.deja + gain;
    if (total >= MULTIPLE_GROS_GAIN * d.mise) {
      const nom = banque.joueur(uid)?.nom ?? '';
      // Annoncé aux autres un peu après : le temps que la fête se joue chez le joueur.
      setTimeout(() => options.annoncer({ nom, jeu: 'contrebande', gain: total }), 4000).unref?.();
    }
    return gain;
  }

  /** La durée de l'animation d'un tour chez le joueur (pour annoncer un gros gain sans le lui gâcher). */
  const dureeAnimation = (r: TourSF) =>
    6000 + (r.gratuits ? 9000 + r.gratuits.tours.length * 3200 : 0) + (r.convoi ? 14000 : 0) + (r.braquage ? 18000 + r.braquage.ouvertes * 2500 : 0);

  function brancher(socket: Socket, ctx: { acces: (rappel: unknown) => Promise<Identite | null>; enSalon: (uid: string) => boolean; L: (fr: string, en: string) => string }) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    const erreur = (rappel: unknown, fr: string, en: string, uid?: string) => repondre(rappel, { ok: false, erreur: L(fr, en), ...(uid ? { casino: options.vue(uid) } : {}) });
    const joueur = async (rappel: unknown) => {
      const id = await ctx.acces(rappel);
      if (!id) return null;
      if (!ctx.enSalon(id.uid)) return erreur(rappel, 'Entre d’abord dans le salon.', 'Enter the lounge first.'), null;
      return id;
    };

    // L'état de la machine pour ce joueur : une Descente à reprendre, l'historique de ses tours.
    socket.on('casino_contrebande_vue', async (_data: unknown, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      const d = descentes.get(id.uid);
      repondre(rappel, { ok: true, contrebande: { descente: d ? vueDescente(d) : null, historique: historiques.get(id.uid) ?? [] } });
    });

    // L'interface de test : seulement avec le code secret du serveur.
    socket.on('casino_contrebande_test', async (data: { code?: unknown } = {}, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      if (!codeValide(data?.code)) return erreur(rappel, 'Code incorrect.', 'Wrong code.');
      repondre(rappel, { ok: true });
    });

    socket.on('casino_contrebande', async (data: { mise?: unknown; test?: { code?: unknown; forcer?: unknown } } = {}, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      const uid = id.uid;
      const t = horloge();
      if (occupes.has(uid) || t - (derniers.get(uid) ?? 0) < ECART_TOURS_MS) return erreur(rappel, 'Patiente une seconde.', 'Wait a second.');
      if (descentes.has(uid)) return erreur(rappel, 'Termine d’abord la Descente de police.', 'Finish the Police Raid first.', uid);
      const mise = Number(data?.mise);
      if (!MISES_SF.includes(mise)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      const test = data?.test !== undefined;
      if (test && !codeValide(data.test?.code)) return erreur(rappel, 'Mode test fermé.', 'Test mode is closed.');
      occupes.add(uid);
      derniers.set(uid, t);
      try {
        if (!test && !banque.debiter(uid, mise)) return erreur(rappel, 'Solde insuffisant, ou mise pas encore débloquée.', 'Not enough money, or bet not unlocked yet.', uid);
        const forcer = test ? lireForcer(data.test?.forcer) : {};
        // La chance des nouveaux joueurs : quelques tirages, le premier qui fait une combinaison ou un bonus est gardé.
        const essais = test ? 1 : Math.max(1, options.chance?.(uid) ?? 1);
        const r = meilleurTirage(
          essais,
          () => jouerSF(mise, hasard, forcer),
          (x) => x.gain > 0 || !!x.descente,
        );
        const tourId = randomUUID();
        if (!test) {
          if (r.gain > 0) banque.crediter(uid, r.gain);
          if (r.gratuits || r.convoi || r.braquage || r.descente) options.evenement?.(uid, 'bonusMachine');
          if (r.braquage?.jackpot === 'major' || r.braquage?.jackpot === 'grand') options.evenement?.(uid, 'jackpot');
          if (r.gain >= MULTIPLE_GROS_GAIN * mise) {
            const nom = banque.joueur(uid)?.nom ?? '';
            setTimeout(() => options.annoncer({ nom, jeu: 'contrebande', gain: r.gain }), dureeAnimation(r)).unref?.();
          }
        }
        if (r.descente) descentes.set(uid, { id: tourId, mise, descente: r.descente, deja: r.gain, test });
        noter(uid, {
          id: tourId,
          t,
          mise,
          gain: r.gain,
          bonus: [...(r.gratuits ? ['gratuits'] : []), ...(r.convoi ? ['convoi'] : []), ...(r.braquage ? ['braquage'] : []), ...(r.descente ? ['descente'] : []), ...(r.braquage?.jackpot ? [`jackpot-${r.braquage.jackpot}`] : [])],
          ...(test ? { test: true } : {}),
        });
        const tour: TourServeurSF = { ...r, id: tourId, mise, test };
        repondre(rappel, { ok: true, contrebande: tour, casino: options.vue(uid) });
      } catch (e) {
        // Jamais de tour muet : on répond toujours (et la trace aide à corriger).
        console.error('casino_contrebande', e);
        repondre(rappel, { ok: false, erreur: L('La machine a eu un hoquet, réessaie.', 'The machine hiccuped, try again.'), casino: options.vue(uid) });
      } finally {
        occupes.delete(uid);
      }
    });

    // La Descente de police : SÉCURISER ou CONTINUER (l'étape est tirée maintenant, par le serveur).
    socket.on('casino_contrebande_descente', async (data: { choix?: unknown } = {}, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      const uid = id.uid;
      const d = descentes.get(uid);
      if (!d) return erreur(rappel, 'Aucune Descente en cours.', 'No Police Raid in progress.', uid);
      if (occupes.has(uid)) return erreur(rappel, 'Patiente une seconde.', 'Wait a second.');
      const choix = data?.choix;
      if (choix !== 'securiser' && choix !== 'continuer') return erreur(rappel, 'Choisis : sécuriser ou continuer.', 'Choose: secure or continue.');
      occupes.add(uid);
      try {
        let issue: IssueDescenteSF;
        if (choix === 'securiser' || sommetDescenteSF(d.descente.cran)) {
          const gain = finirDescente(uid, d, valeurDescenteSF(d.descente));
          issue = { etat: sommetDescenteSF(d.descente.cran) ? 'echappe' : 'securise', reussi: null, cran: d.descente.cran, butin: d.descente.butin, gain };
        } else {
          const e = etapeDescenteSF(d.descente, entier);
          if (!e.reussi) {
            // La police saisit ce qui n'est pas sécurisé : il garde le butin de la mallette.
            const gain = finirDescente(uid, d, d.descente.butin);
            issue = { etat: 'pris', reussi: false, cran: d.descente.cran, butin: d.descente.butin, gain };
          } else {
            d.descente = e.descente;
            if (sommetDescenteSF(d.descente.cran)) {
              const gain = finirDescente(uid, d, valeurDescenteSF(d.descente));
              issue = { etat: 'echappe', reussi: true, cran: d.descente.cran, butin: d.descente.butin, gain };
            } else issue = { etat: 'enCours', reussi: true, cran: d.descente.cran, butin: d.descente.butin, gain: 0 };
          }
        }
        repondre(rappel, { ok: true, descente: issue, test: d.test, casino: options.vue(uid) });
      } catch (e) {
        console.error('casino_contrebande_descente', e);
        repondre(rappel, { ok: false, erreur: L('La machine a eu un hoquet, réessaie.', 'The machine hiccuped, try again.'), casino: options.vue(uid) });
      } finally {
        occupes.delete(uid);
      }
    });
  }

  /** Une Descente attend-elle ce joueur ? */
  const enCours = (uid: string) => descentes.has(uid);

  /** Arrêt du serveur : chaque Descente pas finie est sécurisée au cran atteint (rien n'est perdu). */
  const rendreMisesEnCours = () => {
    for (const [uid, d] of [...descentes]) finirDescente(uid, d, valeurDescenteSF(d.descente));
  };

  return { brancher, enCours, rendreMisesEnCours };
}
