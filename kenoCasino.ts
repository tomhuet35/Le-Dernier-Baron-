/**
 * Le Keno du Baron (serveur) : chaque grille se joue d'un bloc. La mise est débitée, la sphère tire ses 20 boules
 * (crypto.randomInt), le gain est crédité tout de suite (Frénésie et jackpot compris), puis le téléphone anime le tirage.
 *
 * Le jackpot « Grille parfaite » est commun à tous les joueurs : le salon le garde avec ses réglages (pot, ajouter,
 * prendre) et le diffuse à tous.
 */
import { randomInt } from 'node:crypto';
import type { Socket } from 'socket.io';
import { MULTIPLE_GROS_GAIN, type AnnonceCasino } from '../shared/casino';
import { CHANCE_FRENESIE, FRENESIE_KENO, gainKeno, grilleParfaite, grilleValide, MISES_KENO, PART_JACKPOT_KENO, partJackpotKeno, resultatKeno, tirerKeno, type CoupKeno, type Hasard, type ResultatKeno } from '../shared/keno';
import type { Identite } from './comptes';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string };
type Rappel = (r: Reponse) => void;

/** Le temps minimal entre deux grilles d'un joueur. */
const ECART_KENO_MS = 700;

export interface JackpotKeno {
  valeur: () => number;
  ajouter: (montant: number) => void;
  /** Prend la part de cette mise (le pot repart à son montant de départ au moins) ; rend ce qui est payé. */
  prendre: (mise: number) => number;
}

export interface OptionsKeno {
  banque: BanqueCasino;
  jackpot: JackpotKeno;
  annoncer: (a: AnnonceCasino) => void;
  /** Le Keno est-il ouvert à ce joueur (son niveau) ? Ouvert à tous sinon. */
  ouvert?: (uid: string) => boolean;
  /** Le niveau qui l'ouvre (pour le message). */
  niveau?: number;
  /** Le hasard des tirages (tests) ; crypto.randomInt sinon. */
  hasard?: Hasard;
  horloge?: () => number;
}

export function creerKeno(options: OptionsKeno) {
  const { banque, jackpot } = options;
  const hasard = options.hasard ?? ((n: number) => randomInt(n));
  const horloge = options.horloge ?? Date.now;
  const derniers = new Map<string, number>();
  const occupes = new Set<string>();

  /** Joue une grille (la mise déjà débitée) : le tirage, la Frénésie peut-être, le jackpot peut-être. */
  function jouer(mise: number, grille: number[]): ResultatKeno {
    jackpot.ajouter(mise * PART_JACKPOT_KENO);
    const coups: CoupKeno[] = [];
    let gagne = 0;
    const tirage = (frenesie: number) => {
      const t = tirerKeno(hasard);
      const r = resultatKeno(grille, t, frenesie);
      const gain = gainKeno(mise, r.x);
      coups.push({ boules: t.boules, or: t.or, bons: r.bons, base: r.base, multOr: r.or, frenesie, gain });
      if (grilleParfaite(grille.length, r.bons.length) && !gagne) gagne = jackpot.prendre(mise);
    };
    tirage(1);
    const frenesie = hasard(CHANCE_FRENESIE) === 0;
    if (frenesie) for (const x of FRENESIE_KENO) tirage(x);
    const total = coups.reduce((s, c) => s + c.gain, 0) + gagne;
    return { mise, grille, coups, jackpot: gagne, total, frenesie };
  }

  function brancher(socket: Socket, ctx: { acces: (rappel: unknown) => Promise<Identite | null>; enSalon: (uid: string) => boolean; L: (fr: string, en: string) => string }) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    const erreur = (rappel: unknown, fr: string, en: string) => repondre(rappel, { ok: false, erreur: L(fr, en) });

    socket.on('casino_keno', async (data: { mise?: unknown; grille?: unknown } = {}, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      const uid = id.uid;
      if (!ctx.enSalon(uid)) return erreur(rappel, 'Entre d’abord dans le salon.', 'Enter the lounge first.');
      const t = horloge();
      if (occupes.has(uid) || t - (derniers.get(uid) ?? 0) < ECART_KENO_MS) return erreur(rappel, 'Patiente une seconde.', 'Wait a second.');
      const mise = Number(data?.mise);
      if (options.ouvert && !options.ouvert(uid)) return erreur(rappel, `Le Keno du Baron s’ouvre au niveau ${options.niveau ?? 15}.`, `The Baron’s Keno opens at level ${options.niveau ?? 15}.`);
      if (!MISES_KENO.includes(mise)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      if (!grilleValide(data?.grille)) return erreur(rappel, 'Choisis de 1 à 10 numéros.', 'Pick 1 to 10 numbers.');
      occupes.add(uid);
      derniers.set(uid, t);
      try {
        if (!banque.debiter(uid, mise)) return erreur(rappel, 'Solde insuffisant, ou mise pas encore débloquée.', 'Not enough money, or bet not unlocked yet.');
        const r = jouer(mise, [...data.grille].sort((a, b) => a - b));
        if (r.total > 0) banque.crediter(uid, r.total);
        const nom = banque.joueur(uid)?.nom ?? '';
        if (r.jackpot > 0) options.annoncer({ nom, jeu: 'keno', gain: r.total, grosLot: true });
        else if (r.total >= MULTIPLE_GROS_GAIN * mise) options.annoncer({ nom, jeu: 'keno', gain: r.total });
        repondre(rappel, { ok: true, keno: r, solde: banque.solde(uid), jackpotKeno: jackpot.valeur() });
      } finally {
        occupes.delete(uid);
      }
    });
  }

  return { brancher, jouer };
}
