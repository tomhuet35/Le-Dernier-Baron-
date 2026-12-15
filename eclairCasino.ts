/**
 * La Roulette Éclair du Baron, en direct (shared/eclair.ts) : une seule manche à la fois pour tout le salon, qui
 * tourne tant qu'au moins un joueur la regarde.
 *
 * Mises (18 s) → la foudre (1 à 5 numéros foudroyés, l'un après l'autre) → la bille → le résultat → nouvelle manche.
 * À la fin des mises, le serveur tire les éclairs et le numéro (crypto.randomInt) ; les éclairs partent vers les
 * téléphones au début de la foudre, le numéro au lancer de la bille. Chaque jeton est débité tout de suite (rendu s'il
 * est retiré avant la fin des mises, ou si le serveur s'arrête avant la fin de la manche) ; les gains sont versés une
 * seule fois, au résultat. Les habitués du salon (server/figurants.ts) misent comme les autres, sans argent réel.
 */
import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { AnnonceCasino } from '../shared/casino';
import { DUREES_ECLAIR, dureeFoudre, MISES_EXTERIEURES_ECLAIR, retourEclair, tirerEclairs, type Eclair, type HasardEclair, type JoueurEclair, type PhaseEclair, type VueEclair } from '../shared/eclair';
import { JETONS_ROULETTE, MAX_CASE_ROULETTE, MAX_TOUR_ROULETTE, MISES_ROULETTE } from '../shared/rouletteCasino';
import type { Identite } from './comptes';
import { estFigurant, figurantsManche, miseFigurant, spectateursAffiches } from './figurants';
import type { BanqueCasino } from './tablesCasino';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string };
type Rappel = (r: Reponse) => void;

const SALLE_ECLAIR = 'casino-eclair';
const GRILLE = 2 ** 48 - 1;
const hasardCrypto: HasardEclair = () => randomInt(0, GRILLE) / GRILLE;
const milliers = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

interface Joueur {
  uid: string;
  nom: string;
  avatar: number;
  poses: { cle: string; montant: number }[];
  gain: number | null;
  foudre?: number;
}
const total = (poses: { montant: number }[]) => poses.reduce((s, p) => s + p.montant, 0);
/** Les jetons regroupés par mise. */
function regrouper(poses: { cle: string; montant: number }[]) {
  const m = new Map<string, number>();
  for (const p of poses) m.set(p.cle, (m.get(p.cle) ?? 0) + p.montant);
  return [...m.entries()].map(([cle, montant]) => ({ cle, montant }));
}

export function creerEclair(options: {
  io: Server;
  banque: BanqueCasino;
  /** Les amis du casino : eux (et soi) apparaissent dans la liste des joueurs de la manche, avec les habitués. */
  amis?: (moi: string, autre: string) => boolean;
  horloge?: () => number;
  delais?: Partial<typeof DUREES_ECLAIR>;
  hasard?: HasardEclair;
  /** Tirage imposé (tests, démonstration) ; au hasard sinon. */
  imposer?: () => { eclairs?: Eclair[]; numero?: number } | undefined;
  annoncer?: (a: AnnonceCasino) => void;
  /** La Roulette Éclair est-elle ouverte à ce joueur (son niveau) ? */
  ouvert?: (uid: string) => boolean;
  niveau?: number;
}) {
  const { io, banque } = options;
  const horloge = options.horloge ?? Date.now;
  const D = { ...DUREES_ECLAIR, ...options.delais };
  const hasard = options.hasard ?? hasardCrypto;

  const spectateurs = new Map<string, { uid: string }>();
  const joueurs = new Map<string, Joueur>();
  const precedentes = new Map<string, { cle: string; montant: number }[]>();

  let numero = 0;
  let phase: PhaseEclair = 'mises';
  let fin: number | null = null;
  let duree: number | null = null;
  let eclairs: Eclair[] = [];
  let tirage: number | null = null;
  let paye = false;
  let enCours = false;
  let minuterie: ReturnType<typeof setTimeout> | null = null;
  let historique: { n: number; x?: number }[] = [];

  const uidsSpectateurs = () => new Set([...spectateurs.values()].map((s) => s.uid));

  // Les habitués (figurants) arrivent pendant les mises et posent quelques jetons.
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
        const nb = 1 + Math.floor(hasard() * 4);
        for (let k = 0; k < nb; k++) {
          const cle = hasard() < 0.7 ? `plein-${Math.floor(hasard() * 37)}` : MISES_EXTERIEURES_ECLAIR[Math.floor(hasard() * MISES_EXTERIEURES_ECLAIR.length)];
          const montant = miseFigurant(f, hasard);
          // Les pleins d'un habitué sont plus petits (plusieurs numéros à la fois).
          poses.push({ cle, montant: cle.startsWith('plein') ? Math.max(1_000, Math.round(montant / 4 / 1000) * 1000) : montant });
        }
        joueurs.set(f.uid, { uid: f.uid, nom: f.nom, avatar: f.avatar, poses, gain: null });
        diffuser();
      }, (0.06 + hasard() * 0.7) * D.mises);
      m.unref?.();
      minuteriesFig.push(m);
    }
  }

  function vue(uid: string | null): VueEclair {
    const t = horloge();
    const j = uid ? joueurs.get(uid) : undefined;
    const liste: JoueurEclair[] = [...joueurs.values()]
      .filter((x) => total(x.poses) > 0 && (x.uid === uid || estFigurant(x.uid) || (!!uid && !!options.amis?.(uid, x.uid))))
      .map((x) => ({ nom: x.nom, avatar: x.avatar, mise: total(x.poses), gain: phase === 'resultat' ? x.gain : null, ...(phase === 'resultat' && x.foudre ? { foudre: x.foudre } : {}), ...(x.uid === uid ? { moi: true as const } : {}) }))
      .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0) || b.mise - a.mise);
    const avant = phase === 'mises';
    return {
      numero,
      phase,
      reste: fin === null ? null : Math.max(0, fin - t),
      duree,
      eclairs: avant ? [] : eclairs,
      tirage: phase === 'tour' || phase === 'resultat' ? tirage : null,
      mesJetons: j ? regrouper(j.poses) : [],
      peutRefaire: !!uid && !!precedentes.get(uid)?.length,
      bilan: phase === 'resultat' && j && j.gain !== null ? { mise: total(j.poses), gain: j.gain, ...(j.foudre ? { foudre: j.foudre } : {}) } : null,
      joueurs: liste.slice(0, 20),
      historique,
      spectateurs: enCours ? spectateursAffiches(uidsSpectateurs().size, t, 'eclair') : uidsSpectateurs().size,
      solde: uid ? banque.solde(uid) : 0,
    };
  }

  function diffuser() {
    for (const [sid, s] of spectateurs) io.to(sid).emit('casino_ec', vue(s.uid));
  }
  function arreter() {
    if (minuterie) clearTimeout(minuterie);
    minuterie = null;
  }
  function etape(p: PhaseEclair, ms: number, suite: () => void) {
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
    eclairs = [];
    tirage = null;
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
    etape('mises', D.mises, foudre);
  }

  /** Rien ne va plus : le serveur tire la foudre et le numéro, puis la foudre frappe. */
  function foudre() {
    arreterFigurants();
    const impose = options.imposer?.();
    eclairs = impose?.eclairs?.length ? impose.eclairs.slice(0, 5) : tirerEclairs(hasard);
    const n = impose?.numero;
    tirage = n !== undefined && Number.isInteger(n) && n >= 0 && n <= 36 ? n : Math.min(36, Math.floor(hasard() * 37));
    etape('foudre', dureeFoudre(eclairs.length, D), tour);
  }

  function tour() {
    etape('tour', D.tour, payer);
  }

  /** Verse les gains de la manche (une seule fois), puis montre les résultats. */
  function payer() {
    if (paye || tirage === null) return;
    paye = true;
    const n = tirage;
    const frappe = eclairs.find((e) => e.n === n);
    for (const j of joueurs.values()) {
      if (!j.poses.length) continue;
      const mise = total(j.poses);
      j.gain = j.poses.reduce((s, p) => s + retourEclair(p.cle, p.montant, n, eclairs), 0);
      if (frappe && j.poses.some((p) => p.cle === `plein-${n}`)) j.foudre = frappe.x;
      // Un habitué n'a pas de porte-monnaie : son gain se montre, sans rien verser ni écrire.
      if (estFigurant(j.uid)) continue;
      if (j.gain > 0) banque.crediter(j.uid, j.gain);
      const net = j.gain - mise;
      if ((j.foudre && net >= 1_000_000) || net >= 10_000_000) options.annoncer?.({ nom: j.nom, jeu: 'eclair', gain: j.gain });
    }
    historique = [{ n, ...(frappe ? { x: frappe.x } : {}) }, ...historique].slice(0, 16);
    etape('resultat', frappe ? D.resultatFoudre : D.resultat, ouvrirMises);
  }

  function entrer(socket: Socket, uid: string) {
    spectateurs.set(socket.id, { uid });
    void socket.join(SALLE_ECLAIR);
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
      if (!ctx.enSalon(id.uid) || spectateurs.get(socket.id)?.uid !== id.uid) return erreur(rappel, 'Tu n’es pas devant la roulette.', 'You are not at the wheel.'), null;
      if (phase !== 'mises' || fin === null || horloge() >= fin) return erreur(rappel, 'Rien ne va plus : attends la prochaine manche.', 'No more bets: wait for the next round.'), null;
      let j = joueurs.get(id.uid);
      if (!j) {
        const infos = banque.joueur(id.uid);
        j = { uid: id.uid, nom: infos?.nom || id.nom || '', avatar: infos?.avatar ?? 1, poses: [], gain: null };
        joueurs.set(id.uid, j);
      }
      return { id, j };
    };
    /** Pose d'un coup plusieurs jetons (un jeton, doubler, refaire), si les plafonds et le solde le permettent. */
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

    socket.on('casino_ec_entrer', async (_data: unknown, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      if (!ctx.enSalon(id.uid)) return repondre(rappel, { ok: false, erreur: 'Introuvable.' });
      if (options.ouvert && !options.ouvert(id.uid)) return erreur(rappel, `La Roulette Éclair s’ouvre au niveau ${options.niveau ?? 50}.`, `Lightning Roulette opens at level ${options.niveau ?? 50}.`);
      entrer(socket, id.uid);
      repondre(rappel, { ok: true, eclair: vue(id.uid) });
    });
    socket.on('casino_ec_quitter', (_data: unknown, rappel?: Rappel) => {
      sortir(socket.id);
      void socket.leave(SALLE_ECLAIR);
      repondre(rappel, { ok: true });
    });
    socket.on('casino_ec_miser', async (data: { cle?: unknown; montant?: unknown } = {}, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      const cle = String(data?.cle ?? '');
      const montant = Number(data?.montant);
      if (!MISES_ROULETTE.has(cle) || !JETONS_ROULETTE.includes(montant)) return erreur(rappel, 'Mise impossible.', 'Invalid bet.');
      poser(m, [{ cle, montant }], rappel);
    });
    socket.on('casino_ec_annuler', async (data: { tout?: unknown } = {}, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      if (!m.j.poses.length) return repondre(rappel, { ok: true });
      const retires = data?.tout ? m.j.poses.splice(0) : m.j.poses.splice(-1);
      banque.rembourser(m.id.uid, total(retires));
      diffuser();
      repondre(rappel, { ok: true });
    });
    socket.on('casino_ec_doubler', async (_data: unknown, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      if (!m.j.poses.length) return erreur(rappel, 'Aucune mise à doubler.', 'No bet to double.');
      poser(m, regrouper(m.j.poses), rappel);
    });
    socket.on('casino_ec_refaire', async (_data: unknown, rappel?: Rappel) => {
      const m = await pourMiser(rappel);
      if (!m) return;
      const avant = precedentes.get(m.id.uid);
      if (!avant?.length) return erreur(rappel, 'Aucune mise à refaire.', 'No bet to repeat.');
      if (m.j.poses.length) return erreur(rappel, 'Tu as déjà misé sur cette manche.', 'You have already bet on this round.');
      poser(m, avant, rappel);
    });
    socket.on('disconnect', () => sortir(socket.id));
  }

  /** Ce que l'accueil du salon montre : en direct ou non, combien regardent, les derniers numéros. */
  const resume = () => ({ enDirect: enCours, spectateurs: enCours ? spectateursAffiches(uidsSpectateurs().size, horloge(), 'eclair') : uidsSpectateurs().size, historique: historique.slice(0, 6).map((h) => h.n) });

  /** Arrêt du serveur : une manche pas encore payée est annulée, ses mises rendues. */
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
