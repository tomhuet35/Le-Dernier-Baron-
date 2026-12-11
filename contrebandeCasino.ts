/**
 * The Smuggler's Fortune (Salon privé, au Bar) : le serveur est seul maître du jeu et de l'argent.
 *
 * - Un tour : la mise est vérifiée et débitée, le serveur tire tout le tour (crypto.randomInt), Free Spins
 *   et Braquage du port compris, verse le gain et renvoie le tour (avec son identifiant unique) ; le
 *   téléphone le rejoue sans rien y changer.
 * - La Foreuse est tirée avec le tour (l'étage où elle s'arrête, le jackpot du Coffre final) : rien n'attend le joueur.
 * - Les 20 premiers tours de chaque joueur lui offrent les deux bonus (Braquage du port et Foreuse), à un tour tiré au
 *   hasard (option `debutant`, gardée par le salon).
 * - L'historique des derniers tours de chaque joueur (identifiant, heure, mise, gain, bonus) est gardé en mémoire.
 * - L'interface de test (résultats imposés, pour vérifier les animations et les bonus) n'est ouverte qu'avec le code
 *   secret réglé sur le serveur (variable CODE_TEST_CASINO, jamais dans le code). Un tour de test ne débite ni ne verse
 *   rien et ne compte nulle part.
 */
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Socket } from 'socket.io';
import { MULTIPLE_GROS_GAIN, type AnnonceCasino, type VueCasino } from '../shared/casino';
import { jouerSF, JACKPOTS_LISTE_SF, MISES_SF, type ForcerSF, type HistoriqueSF, type JackpotSF, type TourServeurSF, type TourSF } from '../shared/contrebande';
import { meilleurTirage } from '../shared/profilCasino';
import type { Identite } from './comptes';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string; casino?: VueCasino };
type Rappel = (r: Reponse) => void;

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
  /** Les premiers tours d'un joueur : le bonus offert à ce tour (`avant`), et ce que le tour a donné (`apres`). */
  debutant?: { avant: (uid: string) => ForcerSF; apres: (uid: string, r: TourSF) => void };
}

/** Délai minimal entre deux tours (les rouleaux tournent bien plus longtemps à l'écran). */
const ECART_TOURS_MS = 350;
const HISTORIQUE_MAX = 30;

export function creerContrebande(options: OptionsContrebande) {
  const { banque } = options;
  const hasard = options.hasard ?? (() => randomInt(1_000_000_000) / 1_000_000_000);
  const horloge = options.horloge ?? Date.now;
  const historiques = new Map<string, HistoriqueSF[]>();
  const occupes = new Set<string>();
  const derniers = new Map<string, number>();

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
    if (n(f.braquage)) out.braquage = n(f.braquage);
    if (n(f.foreuse)) out.foreuse = n(f.foreuse);
    if (typeof f.etage === 'number' && f.etage >= 1 && f.etage <= 5) out.etage = Math.floor(f.etage);
    if (typeof f.jackpot === 'string' && (JACKPOTS_LISTE_SF as readonly string[]).includes(f.jackpot)) out.jackpot = f.jackpot as JackpotSF;
    return out;
  }

  function noter(uid: string, h: HistoriqueSF) {
    historiques.set(uid, [h, ...(historiques.get(uid) ?? [])].slice(0, HISTORIQUE_MAX));
  }
  /** La durée de l'animation d'un tour chez le joueur (pour annoncer un gros gain sans le lui gâcher). */
  const dureeAnimation = (r: TourSF) =>
    6000 + (r.gratuits ? 9000 + r.gratuits.tours.length * 3200 : 0) + (r.braquage ? 18000 + r.braquage.ouvertes * 2500 : 0) + (r.foreuse ? 12000 + r.foreuse.etage * 5000 : 0);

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

    // L'historique des tours de ce joueur.
    socket.on('casino_contrebande_vue', async (_data: unknown, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      repondre(rappel, { ok: true, contrebande: { historique: historiques.get(id.uid) ?? [] } });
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
      const mise = Number(data?.mise);
      if (!MISES_SF.includes(mise)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      const test = data?.test !== undefined;
      if (test && !codeValide(data.test?.code)) return erreur(rappel, 'Mode test fermé.', 'Test mode is closed.');
      occupes.add(uid);
      derniers.set(uid, t);
      try {
        if (!test && !banque.debiter(uid, mise)) return erreur(rappel, 'Solde insuffisant, ou mise pas encore débloquée.', 'Not enough money, or bet not unlocked yet.', uid);
        // Les premiers tours : le bonus offert tombe à son tour (jamais en mode test).
        const forcer = test ? lireForcer(data.test?.forcer) : (options.debutant?.avant(uid) ?? {});
        // La chance des nouveaux joueurs : quelques tirages, le premier qui fait une combinaison ou un bonus est gardé.
        const essais = test ? 1 : Math.max(1, options.chance?.(uid) ?? 1);
        const r = meilleurTirage(
          essais,
          () => jouerSF(mise, hasard, forcer),
          (x) => x.gain > 0,
        );
        if (!test) options.debutant?.apres(uid, r);
        const tourId = randomUUID();
        if (!test) {
          if (r.gain > 0) banque.crediter(uid, r.gain);
          if (r.gratuits || r.braquage || r.foreuse) options.evenement?.(uid, 'bonusMachine');
          if ([r.braquage?.jackpot, r.foreuse?.jackpot].some((j) => j === 'major' || j === 'grand')) options.evenement?.(uid, 'jackpot');
          if (r.gain >= MULTIPLE_GROS_GAIN * mise) {
            const nom = banque.joueur(uid)?.nom ?? '';
            setTimeout(() => options.annoncer({ nom, jeu: 'contrebande', gain: r.gain }), dureeAnimation(r)).unref?.();
          }
        }
        noter(uid, {
          id: tourId,
          t,
          mise,
          gain: r.gain,
          bonus: [...(r.gratuits ? ['gratuits'] : []), ...(r.braquage ? ['braquage'] : []), ...(r.foreuse ? ['foreuse'] : []), ...(r.braquage?.jackpot ? [`jackpot-${r.braquage.jackpot}`] : []), ...(r.foreuse?.jackpot ? [`jackpot-${r.foreuse.jackpot}`] : [])],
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

  }

  /** Rien n'attend le joueur entre deux tours (la Foreuse est tirée avec son tour). */
  const rendreMisesEnCours = () => {};

  return { brancher, rendreMisesEnCours };
}
