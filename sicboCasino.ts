/**
 * Le Sic Bo du Baron, en direct (shared/sicbo.ts) : une seule manche à la fois pour tout le salon, qui tourne tant
 * qu'au moins un joueur la regarde.
 *
 * Mises (16 s) → la cloche secoue les dés → le résultat → nouvelle manche. Le serveur tire les trois dés
 * (crypto.randomInt) à la fin des mises ; ils ne partent vers les téléphones qu'au résultat. Chaque jeton est débité
 * tout de suite (rendu s'il est retiré avant la fin des mises, ou si le serveur s'arrête avant la fin de la manche) ;
 * les gains sont versés une seule fois, au résultat. Les habitués du salon (server/figurants.ts) misent comme les
 * autres, sans argent réel.
 */
import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { AnnonceCasino } from '../shared/casino';
import { JETONS_ROULETTE, MAX_CASE_ROULETTE, MAX_TOUR_ROULETTE } from '../shared/rouletteCasino';
import { DUREES_SICBO, lancerDes, MISES_HABITUES_SICBO, MISES_SICBO, retourSicBo, type Des, type HasardSicBo, type JoueurSicBo, type PhaseSicBo, type VueSicBo } from '../shared/sicbo';
import type { Identite } from './comptes';
import { estFigurant, figurantsManche, miseFigurant, spectateursAffiches } from './figurants';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string };
type Rappel = (r: Reponse) => void;

const SALLE_SICBO = 'casino-sicbo';
const GRILLE = 2 ** 48 - 1;
const hasardCrypto: HasardSicBo = () => randomInt(0, GRILLE) / GRILLE;
const milliers = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** Les jetons et plafonds : ceux de la roulette. */
export const JETONS_SICBO = JETONS_ROULETTE;

interface Joueur {
  uid: string;
  nom: string;
  avatar: number;
  poses: { cle: string; montant: number }[];
  gain: number | null;
}
const total = (poses: { montant: number }[]) => poses.reduce((s, p) => s + p.montant, 0);
function regrouper(poses: { cle: string; montant: number }[]) {
  const m = new Map<string, number>();
  for (const p of poses) m.set(p.cle, (m.get(p.cle) ?? 0) + p.montant);
  return [...m.entries()].map(([cle, montant]) => ({ cle, montant }));
}

export function creerSicBo(options: {
  io: Server;
  banque: BanqueCasino;
  amis?: (moi: string, autre: string) => boolean;
  horloge?: () => number;
  delais?: Partial<typeof DUREES_SICBO>;
  hasard?: HasardSicBo;
  /** Dés imposés (tests, démonstration) ; au hasard sinon. */
  imposer?: () => Des | undefined;
  annoncer?: (a: AnnonceCasino) => void;
  /** Le Sic Bo est-il ouvert à ce joueur (son niveau) ? */
  ouvert?: (uid: string) => boolean;
  niveau?: number;
}) {
  const { io, banque } = options;
  const horloge = options.horloge ?? Date.now;
  const D = { ...DUREES_SICBO, ...options.delais };
  const hasard = options.hasard ?? hasardCrypto;

  const spectateurs = new Map<string, { uid: string }>();
  const joueurs = new Map<string, Joueur>();
  const precedentes = new Map<string, { cle: string; montant: number }[]>();

  let numero = 0;
  let phase: PhaseSicBo = 'mises';
  let fin: number | null = null;
  let duree: number | null = null;
  let des: Des | null = null;
  let paye = false;
  let enCours = false;
  let minuterie: ReturnType<typeof setTimeout> | null = null;
  let historique: Des[] = [];

  const uidsSpectateurs = () => new Set([...spectateurs.values()].map((s) => s.uid));

  let minuteriesFig: ReturnType<typeof setTimeout>[] = [];
  function arreterFigurants() {
    for (const m of minuteriesFig) clearTimeout(m);
    minuteriesFig = [];
  }
  function inviterFigurants() {
    arreterFigurants();
    for (const f of figurantsManche(hasard, uidsSpectateurs().size, horloge())) {
      const m = setTimeout(() => {
        if (phase !== 'mises') return;
        const poses: { cle: string; montant: number }[] = [];
        const nb = 1 + Math.floor(hasard() * 3);
        for (let k = 0; k < nb; k++) {
          const cle = MISES_HABITUES_SICBO[Math.floor(hasard() * MISES_HABITUES_SICBO.length)];
          const montant = miseFigurant(f, hasard);
          const gros = cle === 'petit' || cle === 'grand' || cle === 'pair' || cle === 'impair';
          poses.push({ cle, montant: gros ? montant : Math.max(1_000, Math.round(montant / 5 / 1000) * 1000) });
        }
        joueurs.set(f.uid, { uid: f.uid, nom: f.nom, avatar: f.avatar, poses, gain: null });
        diffuser();
      }, (0.06 + hasard() * 0.7) * D.mises);
      m.unref?.();
      minuteriesFig.push(m);
    }
  }

  function vue(uid: string | null): VueSicBo {
    const t = horloge();
    const j = uid ? joueurs.get(uid) : undefined;
    const resultat = phase === 'resultat';
    const liste: JoueurSicBo[] = [...joueurs.values()]
      .filter((x) => total(x.poses) > 0 && (x.uid === uid || estFigurant(x.uid) || (!!uid && !!options.amis?.(uid, x.uid))))
      .map((x) => ({ nom: x.nom, avatar: x.avatar, mise: total(x.poses), gain: resultat ? x.gain : null, ...(x.uid === uid ? { moi: true as const } : {}) }))
      .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0) || b.mise - a.mise);
    return {
      numero,
      phase,
      reste: fin === null ? null : Math.max(0, fin - t),
      duree,
      des: resultat ? des : null,
      mesJetons: j ? regrouper(j.poses) : [],
      peutRefaire: !!uid && !!precedentes.get(uid)?.length,
      bilan: resultat && j && j.gain !== null ? { mise: total(j.poses), gain: j.gain } : null,
      joueurs: liste.slice(0, 20),
      historique,
      spectateurs: enCours ? spectateursAffiches(uidsSpectateurs().size, t, 'sicbo') : uidsSpectateurs().size,
      solde: uid ? banque.solde(uid) : 0,
    };
  }

  function diffuser() {
    for (const [sid, s] of spectateurs) io.to(sid).emit('casino_sb', vue(s.uid));
  }
  function arreter() {
    if (minuterie) clearTimeout(minuterie);
    minuterie = null;
  }
  function etape(p: PhaseSicBo, ms: number, suite: () => void) {
    arreter();
    phase = p;
    fin = horloge() + ms;
    duree = ms;
    minuterie = setTimeout(suite, Math.max(0, ms));
    minuterie.unref?.();
    diffuser();
  }

  function ouvrirMises() {
    arreter();
    for (const j of joueurs.values()) if (!estFigurant(j.uid) && j.poses.length) precedentes.set(j.uid, regrouper(j.poses));
    joueurs.clear();
    arreterFigurants();
    des = null;
    paye = false;
    if (!spectateurs.size) {
      enCours = false;
      phase = 'mises';
      fin = null;
      duree = null;
      return;
    }
    enCours = true;
    numero += 1;
    inviterFigurants();
    etape('mises', D.mises, secouer);
  }

  /** Les jeux sont faits : le serveur tire les dés, la cloche les secoue. */
  function secouer() {
    arreterFigurants();
    const impose = options.imposer?.();
    des = impose && impose.length === 3 && impose.every((x) => Number.isInteger(x) && x >= 1 && x <= 6) ? ([...impose] as Des) : lancerDes(hasard);
    etape('secousse', D.secousse, payer);
  }

  function payer() {
    if (paye || !des) return;
    paye = true;
    const d = des;
    for (const j of joueurs.values()) {
      if (!j.poses.length) continue;
      const mise = total(j.poses);
      j.gain = j.poses.reduce((s, p) => s + retourSicBo(p.cle, p.montant, d), 0);
      if (estFigurant(j.uid)) continue;
      if (j.gain > 0) banque.crediter(j.uid, j.gain);
      const net = j.gain - mise;
      if ((net >= 1_000_000 && j.gain >= 20 * mise) || net >= 10_000_000) options.annoncer?.({ nom: j.nom, jeu: 'sicbo', gain: j.gain });
    }
    historique = [d, ...historique].slice(0, 16);
    etape('resultat', D.resultat, ouvrirMises);
  }

  function entrer(socket: Socket, uid: string) {
    spectateurs.set(socket.id, { uid });
    void socket.join(SALLE_SICBO);
    if (!enCours) ouvrirMises();
    else diffuser();
  }
  function sortir(socketId: string) {
    if (!spectateurs.delete(socketId)) return;
    diffuser();
  }

  function brancher(socket: Socket, ctx: { acces: (rappel: unknown) => Promise<Identite | null>; enSalon: (uid: string) => boolean; L: (fr: string, en: string) => string }) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    const erreur = (rappel: unknown, fr: string, en: string) => repondre(rappel, { ok: false, erreur: L(fr, en) });
    const pourMiser = async (rappel: unknown) => {
      const id = await ctx.acces(rappel);
      if (!id) return null;
      if (!ctx.enSalon(id.uid) || spectateurs.get(socket.id)?.uid !== id.uid) return erreur(rappel, 'Tu n’es pas à la table.', 'You are not at the table.'), null;
      if (phase !== 'mises' || fin === null || horloge() >= fin) return erreur(rappel, 'Les jeux sont faits : attends la prochaine manche.', 'Bets are closed: wait for the next round.'), null;
      let j = joueurs.get(id.uid);
      if (!j) {
        const infos = banque.joueur(id.uid);
        j = { uid: id.uid, nom: infos?.nom || id.nom || '', avatar: infos?.avatar ?? 1, poses: [], gain: null };
        joueurs.set(id.uid, j);
      }
      return { id, j };
    };
    const poser = (m: { id: Identite; j: Joueur }, ajout: { cle: string; montant: number }[], rappel: unknown) => {
      const parCle = new Map<string, number>();
      for (const p of [...m.j.poses, ...ajout]) parCle.set(p.cle, (parCle.get(p.cle) ?? 0) + p.montant);
      if ([...parCle.values()].some((v) => v > MAX_CASE_ROULETTE)) return erreur(rappel, `Pas plus de ${milliers(MAX_CASE_ROULETTE)} $ sur une même case.`, `No more than $${MAX_CASE_ROULETTE.toLocaleString('en-US')} on one spot.`);
      if (total(m.j.poses) + total(ajout) > MAX_TOUR_ROULETTE) return erreur(rappel, `Pas plus de ${milliers(MAX_TOUR_ROULETTE)} $ par manche.`, `No more than $${MAX_TOUR_ROULETTE.toLocaleString('en-US')} per round.`);
      if (!banque.debiter(m.id.uid, total(ajout))) return erreur(rappel, 'Solde insuffisant.', 'Not enough money.');
      m.j.poses.push(...ajout);
      diffuser();
      repondre(rappel, { ok: true });
    };

    socket.on('casino_sb_entrer', async (_data: unknown, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      if (!ctx.enSalon(id.uid)) return repondre(rappel, { ok: false, erreur: 'Introuvable.' });
      if (options.ouvert && !options.ouvert(id.uid)) return erreur(rappel, `Le Sic Bo du Baron s’ouvre au niveau ${options.niveau ?? 15}.`, `The Baron’s Sic Bo opens at level ${options.niveau ?? 15}.`);
      entrer(socket, id.uid);
      repondre(rappel, { ok: true, sicbo: vue(id.uid) });
    });
    socket.on('casino_sb_quitter', (_data: unknown, rappel?: Rappel) => {
      sortir(socket.id);
      void socket.leave(SALLE_SICBO);
      repondre(rappel, { ok: true });
    });
    socket.on('casino_sb_miser', async (data: { cle?: unknown; montant?: unknown } = {}, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      const cle = String(data?.cle ?? '');
      const montant = Number(data?.montant);
      if (!MISES_SICBO.has(cle) || !JETONS_SICBO.includes(montant)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      poser(m, [{ cle, montant }], rappel);
    });
    socket.on('casino_sb_annuler', async (data: { tout?: unknown } = {}, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      if (!m.j.poses.length) return repondre(rappel, { ok: true });
      const retires = data?.tout ? m.j.poses.splice(0) : m.j.poses.splice(-1);
      banque.rembourser(m.id.uid, total(retires));
      diffuser();
      repondre(rappel, { ok: true });
    });
    socket.on('casino_sb_doubler', async (_data: unknown, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      if (!m.j.poses.length) return erreur(rappel, 'Aucune mise à doubler.', 'No bet to double.');
      poser(m, regrouper(m.j.poses), rappel);
    });
    socket.on('casino_sb_refaire', async (_data: unknown, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      const avant = precedentes.get(m.id.uid);
      if (!avant?.length) return erreur(rappel, 'Aucune mise à refaire.', 'No bet to repeat.');
      if (m.j.poses.length) return erreur(rappel, 'Tu as déjà misé sur cette manche.', 'You have already bet on this round.');
      poser(m, avant, rappel);
    });
    socket.on('disconnect', () => sortir(socket.id));
  }

  const resume = () => ({ enDirect: enCours, spectateurs: enCours ? spectateursAffiches(uidsSpectateurs().size, horloge(), 'sicbo') : uidsSpectateurs().size });

  const rendreMisesEnCours = () => {
    arreter();
    arreterFigurants();
    if (paye) return;
    for (const j of joueurs.values()) {
      const m = total(j.poses);
      if (m > 0 && j.gain === null && !estFigurant(j.uid)) banque.rembourser(j.uid, m);
    }
    joueurs.clear();
  };
  const fermer = () => {
    arreter();
    arreterFigurants();
  };

  return { brancher, sortir, fermer, rendreMisesEnCours, resume };
}
