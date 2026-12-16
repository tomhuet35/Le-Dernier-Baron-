/**
 * Le Grand Prix de Monaco 1929 (Salon privé, au Bar) : le serveur est seul maître du jeu et de l'argent.
 *
 * - Un tour : la mise est vérifiée et débitée, le serveur tire tout le tour (crypto.randomInt) — cascades, Turbo,
 *   Stands, course et ses repères, Pole Position, jackpots —, verse le gain et renvoie le tour (avec son identifiant
 *   unique) ; le téléphone le rejoue sans rien y changer. Le pneu des Stands est tiré avec le tour : le joueur choisit
 *   où le découvrir, pas ce qu'il contient.
 * - Les drapeaux à damier sont gardés pour chaque joueur (avec ses données du salon) : ils passent d'une visite à l'autre.
 * - Les 50 premiers tours de chaque joueur lui offrent tous les bonus (Turbo, Stands, course, Pole Position), chacun à
 *   un tour tiré au hasard (option `debutant`, gardée par le salon).
 * - L'historique des derniers tours de chaque joueur (identifiant, heure, mise, gain, bonus) est gardé en mémoire.
 * - L'interface de test (résultats imposés) n'est ouverte qu'avec le code secret réglé sur le serveur (variable
 *   CODE_TEST_CASINO, jamais dans le code). Un tour de test ne débite ni ne verse rien, ne compte nulle part et ne
 *   touche pas aux drapeaux.
 */
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Socket } from 'socket.io';
import { MULTIPLE_GROS_GAIN, type AnnonceCasino, type VueCasino } from '../shared/casino';
import { DRAPEAUX_GP, JACKPOTS_LISTE_GP, jouerGP, MISES_GP, type ForcerGP, type HistoriqueGP, type JackpotGP, type TourGP, type TourServeurGP } from '../shared/grandprix';
import { meilleurTirage } from '../shared/profilCasino';
import type { Identite } from './comptes';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string; casino?: VueCasino };
type Rappel = (r: Reponse) => void;

export interface OptionsGrandPrix {
  banque: BanqueCasino;
  annoncer: (a: AnnonceCasino) => void;
  vue: (uid: string) => VueCasino;
  /** Le nombre de tirages de la chance des nouveaux joueurs (1 : normal). */
  chance?: (uid: string) => number;
  evenement?: (uid: string, nom: 'bonusMachine' | 'jackpot') => void;
  /** Les drapeaux à damier du joueur (gardés avec ses données), et ce qu'un tour (pas de test) en a fait. */
  drapeaux: { lire: (uid: string) => number; ecrire: (uid: string, n: number) => void };
  /** Les premiers tours d'un joueur : les bonus offerts à ce tour (`avant`), et ce que le tour a donné (`apres`). */
  debutant?: { avant: (uid: string) => ForcerGP; apres: (uid: string, r: TourGP) => void };
  hasard?: () => number;
  codeTest?: string | null;
  horloge?: () => number;
}

const ECART_TOURS_MS = 350;
const HISTORIQUE_MAX = 30;

/** Les bonus d'un tour, pour l'historique. */
export const bonusDuTourGP = (r: TourGP): string[] => [
  ...(r.base.turbo ? ['turbo'] : []),
  ...(r.stands ? ['stands'] : []),
  ...(r.course ? ['course'] : []),
  ...(r.pole ? ['pole'] : []),
  ...(r.podium ? [`jackpot-${r.podium.j}`] : []),
  ...(r.base.grandPrix || r.pole?.grandPrix || r.course?.tours.some((t) => t.chute.grandPrix) ? ['jackpot-grandPrix'] : []),
];

/** La durée (à peu près) de l'animation d'un tour chez le joueur : on n'annonce pas un gros gain avant qu'il le voie. */
export const dureeAnimationGP = (r: TourGP) =>
  5000 +
  r.base.etapes.length * 1400 +
  (r.stands ? 10_000 : 0) +
  (r.course ? 12_000 + r.course.tours.reduce((s, t) => s + 2600 + t.chute.etapes.length * 1500, 0) : 0) +
  (r.pole ? 8000 + r.pole.etapes.length * 1400 : 0);

export function creerGrandPrix(options: OptionsGrandPrix) {
  const { banque } = options;
  const hasard = options.hasard ?? (() => randomInt(1_000_000_000) / 1_000_000_000);
  const horloge = options.horloge ?? Date.now;
  const historiques = new Map<string, HistoriqueGP[]>();
  const occupes = new Set<string>();
  const derniers = new Map<string, number>();

  function codeValide(code: unknown): boolean {
    const attendu = options.codeTest?.trim();
    if (!attendu || typeof code !== 'string') return false;
    const a = Buffer.from(code.trim());
    const b = Buffer.from(attendu);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Les résultats imposés, lus avec prudence (le téléphone peut envoyer n'importe quoi). */
  function lireForcer(x: unknown): ForcerGP {
    const f = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const out: ForcerGP = {};
    if (f.course === 4 || f.course === 5 || f.course === 6) out.course = f.course;
    if (f.stands === 3 || f.stands === 4 || f.stands === 5) out.stands = f.stands;
    if (f.turbo === true) out.turbo = true;
    if (f.pole === true) out.pole = true;
    if (typeof f.jackpot === 'string' && (JACKPOTS_LISTE_GP as readonly string[]).includes(f.jackpot)) out.jackpot = f.jackpot as JackpotGP;
    return out;
  }

  const noter = (uid: string, h: HistoriqueGP) => historiques.set(uid, [h, ...(historiques.get(uid) ?? [])].slice(0, HISTORIQUE_MAX));
  const drapeauxDe = (uid: string) => {
    const n = Number(options.drapeaux.lire(uid));
    return Number.isFinite(n) ? Math.max(0, Math.min(DRAPEAUX_GP - 1, Math.floor(n))) : 0;
  };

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

    // L'historique des tours et les drapeaux à damier de ce joueur.
    socket.on('casino_grandprix_vue', async (_data: unknown, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      repondre(rappel, { ok: true, grandprix: { historique: historiques.get(id.uid) ?? [], drapeaux: drapeauxDe(id.uid) } });
    });

    socket.on('casino_grandprix_test', async (data: { code?: unknown } = {}, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      if (!codeValide(data?.code)) return erreur(rappel, 'Code incorrect.', 'Wrong code.');
      repondre(rappel, { ok: true });
    });

    socket.on('casino_grandprix', async (data: { mise?: unknown; test?: { code?: unknown; forcer?: unknown } } = {}, rappel?: Rappel) => {
      const id = await joueur(rappel);
      if (!id) return;
      const uid = id.uid;
      const t = horloge();
      if (occupes.has(uid) || t - (derniers.get(uid) ?? 0) < ECART_TOURS_MS) return erreur(rappel, 'Patiente une seconde.', 'Wait a second.');
      const mise = Number(data?.mise);
      if (!MISES_GP.includes(mise)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      const test = data?.test !== undefined;
      if (test && !codeValide(data.test?.code)) return erreur(rappel, 'Mode test fermé.', 'Test mode is closed.');
      occupes.add(uid);
      derniers.set(uid, t);
      try {
        if (!test && !banque.debiter(uid, mise)) return erreur(rappel, 'Solde insuffisant, ou mise pas encore débloquée.', 'Not enough money, or bet not unlocked yet.', uid);
        // Les 50 premiers tours : chaque bonus tombe à son tour (jamais en mode test).
        const forcer = test ? lireForcer(data.test?.forcer) : (options.debutant?.avant(uid) ?? {});
        const avant = drapeauxDe(uid);
        // La chance des nouveaux joueurs : quelques tirages, le premier qui gagne quelque chose est gardé.
        const essais = test ? 1 : Math.max(1, options.chance?.(uid) ?? 1);
        const r = meilleurTirage(
          essais,
          () => jouerGP(mise, avant, hasard, forcer),
          (x) => x.gain > 0,
        );
        const tourId = randomUUID();
        if (!test) {
          options.debutant?.apres(uid, r);
          options.drapeaux.ecrire(uid, r.drapeaux.apres);
          if (r.gain > 0) banque.crediter(uid, r.gain);
          if (r.stands || r.course || r.pole) options.evenement?.(uid, 'bonusMachine');
          const bonus = bonusDuTourGP(r);
          if (bonus.includes('jackpot-or') || bonus.includes('jackpot-grandPrix')) options.evenement?.(uid, 'jackpot');
          if (r.gain >= MULTIPLE_GROS_GAIN * mise) {
            const nom = banque.joueur(uid)?.nom ?? '';
            setTimeout(() => options.annoncer({ nom, jeu: 'grandprix', gain: r.gain }), dureeAnimationGP(r)).unref?.();
          }
        }
        noter(uid, { id: tourId, t, mise, gain: r.gain, bonus: bonusDuTourGP(r), ...(test ? { test: true as const } : {}) });
        const tour: TourServeurGP = { ...r, id: tourId, mise, test };
        repondre(rappel, { ok: true, grandprix: tour, casino: options.vue(uid) });
      } catch (e) {
        console.error('casino_grandprix', e);
        repondre(rappel, { ok: false, erreur: L('La machine a eu un raté, réessaie.', 'The machine misfired, try again.'), casino: options.vue(uid) });
      } finally {
        occupes.delete(uid);
      }
    });
  }

  /** Rien n'attend le joueur entre deux tours (tout est tiré avec le tour). */
  const rendreMisesEnCours = () => {};

  return { brancher, rendreMisesEnCours };
}
