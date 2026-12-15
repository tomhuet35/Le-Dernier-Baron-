/**
 * Tables de poker du Salon (shared/poker.ts) : 6 places, une main après l'autre.
 *
 * Une table publique se complète de joueurs du salon (des bots, que rien ne distingue des vrais joueurs à l'écran :
 * ils réfléchissent quelques secondes, s'en vont et arrivent entre deux mains). Une table privée ne reçoit que les
 * amis invités par son hôte, sans bot, et n'apparaît pas dans la liste des tables.
 *
 * On s'assoit avec une cave prise sur son solde (40 à 100 grosses blindes) ; ce qui reste devant soi revient au solde
 * en se levant. Chaque main : blindes, enchères (20 s pour parler ; passé ce délai, parole si possible, sinon on se
 * couche), abattage, pause, main suivante. Un joueur parti ou absent se couche tout seul. Les bots ont leur caractère
 * (prudent, agressif, bluffeur, calculateur) et se recavent quand ils sont à sec ; leur argent n'est jamais enregistré.
 *
 * L'argent : la cave sort du solde sans compter comme une mise ; à la fin de chaque main, ce que le joueur y a engagé
 * compte comme sa mise (XP, contrats, tournois), et ce qu'il a ramassé comme son gain.
 */
import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { filtrerMessage } from '../shared/moderation';
import {
  CAVE_MAX_BB,
  CAVE_MIN_BB,
  choixPK,
  commencerMainPK,
  coucherPK,
  deciderBotPK,
  forcePK,
  jouerPK,
  nouveauPaquet,
  PALIERS_PK,
  palierOuvert,
  PLACES_PK,
  potTotal,
  STYLES_PK,
  type ActionPK,
  type MainPK,
  type ResumeTablePK,
  type StyleBotPK,
  type VueTablePK,
} from '../shared/poker';
import { NIVEAUX_JEUX } from '../shared/hotel';
import type { Identite } from './comptes';
import { PROFILS_FICTIFS } from './fictifs';

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string };
type Rappel = (r: Reponse) => void;

/** Le porte-monnaie du salon, vu par les tables de poker. */
export interface BanquePoker {
  solde(uid: string): number;
  /** Le poker est-il ouvert à ce joueur (son niveau) ? */
  ouvert(uid: string): boolean;
  /** La mise maximale du joueur (son niveau) : elle ouvre les tables. */
  miseMax(uid: string): number;
  /** Sort la cave du solde (ce n'est pas une mise). */
  prendre(uid: string, montant: number): boolean;
  /** Rend ce qui reste devant le joueur à son solde. */
  rendre(uid: string, montant: number): void;
  /** Une main finie : ce que le joueur y a engagé (sa mise) et ce qu'il a ramassé (son gain). */
  noterMain(uid: string, mise: number, gain: number): void;
  joueur(uid: string): { nom: string; avatar: number } | null;
}

export interface DelaisPoker {
  decision: number;
  bot: number;
  pause: number;
  abattage: number;
  absence: number;
  /** Le temps de donner les cartes à l'écran avant la première parole. */
  donne: number;
}
const DELAIS: DelaisPoker = { decision: 20_000, bot: 2_400, pause: 3_000, abattage: 6_000, absence: 120_000, donne: 1_400 };

interface Siege {
  id: string;
  uid: string | null;
  nom: string;
  avatar: number;
  bot: boolean;
  style: StyleBotPK;
  sockets: Set<string>;
  tapis: number;
  parti: boolean;
  absentDepuis: number | null;
}
interface Table {
  code: string;
  palier: number;
  hote: string;
  sieges: Siege[];
  main: MainPK | null;
  /** Les places de la main en cours (dans l'ordre de MainPK.joueurs). */
  bouton: number;
  numero: number;
  minuterie: ReturnType<typeof setTimeout> | null;
  fin: number | null;
  duree: number | null;
  messages: { nom: string; texte: string }[];
  /** Les cartes sont en train d'être distribuées : personne ne parle encore. */
  distribue: boolean;
  commission: number;
  /** Table privée : sur invitation seulement, sans bot. */
  privee: boolean;
}

const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const NIVEAU_POKER = NIVEAUX_JEUX.poker;

export function creerTablesPoker(options: { io: Server; banque: BanquePoker; horloge?: () => number; hasard?: (n: number) => number; delais?: Partial<DelaisPoker>; aleatoire?: () => number }) {
  const { io, banque } = options;
  const horloge = options.horloge ?? Date.now;
  const hasard = options.hasard ?? ((n: number) => randomInt(n));
  const aleatoire = options.aleatoire ?? (() => randomInt(1_000_000_000) / 1_000_000_000);
  const D = { ...DELAIS, ...(options.delais ? { donne: 0 } : {}), ...options.delais };
  const tables = new Map<string, Table>();
  const liens = new Map<string, { code: string; siege: string }>();
  let numeroBot = 0;

  const present = (s: Siege) => s.bot || (!s.parti && s.sockets.size > 0);
  const humains = (t: Table) => t.sieges.filter((s) => !s.bot && !s.parti);
  const blindes = (t: Table) => PALIERS_PK[t.palier];

  function vue(t: Table, siegeId: string | null): VueTablePK {
    const m = t.main;
    const r = m?.resultat ?? null;
    const moi = t.sieges.find((s) => s.id === siegeId);
    const jm = m?.joueurs.find((j) => j.id === siegeId);
    const tourId = m && m.tour !== null && !t.distribue ? m.joueurs[m.tour].id : null;
    return {
      code: t.code,
      palier: t.palier,
      blindes: blindes(t),
      numero: t.numero,
      phase: m ? m.phase : 'attente',
      places: t.sieges.map((s) => {
        const j = m?.joueurs.find((x) => x.id === s.id);
        const montre = !!(j && r && r.mains[s.id]);
        return {
          id: s.id,
          nom: s.nom,
          avatar: s.avatar,
          // Rien ne distingue un bot d'un joueur à l'écran.
          bot: false,
          ...(s.id === siegeId ? { moi: true as const } : {}),
          ...(!present(s) ? { absent: true as const } : {}),
          tapis: j ? j.tapis : s.tapis,
          mise: j?.mise ?? 0,
          cartes: j ? (s.id === siegeId || montre ? j.cartes : j.couche ? [] : [null, null]) : [],
          couche: !!j?.couche,
          action: j?.action ?? null,
          gain: r ? (r.gains[s.id] ?? 0) : null,
          main: r?.mains[s.id] ?? null,
          bouton: !!(m && m.joueurs[m.bouton]?.id === s.id),
          attente: !j,
        };
      }),
      board: m?.board ?? [],
      pot: m ? potTotal(m) : 0,
      tour: tourId,
      reste: t.fin === null ? null : Math.max(0, t.fin - horloge()),
      duree: t.duree,
      choix: tourId && tourId === siegeId && moi && !moi.bot ? choixPK(m!) : null,
      maForce: jm && !jm.couche && m && m.board.length >= 3 ? forcePK([...jm.cartes, ...m.board]).categorie : null,
      hote: t.hote === siegeId,
      solde: moi?.uid ? banque.solde(moi.uid) : 0,
      messages: t.messages.slice(-30),
      commission: t.commission,
    };
  }

  function diffuser(t: Table) {
    for (const s of t.sieges) for (const sid of s.sockets) io.to(sid).emit('casino_pk', vue(t, s.id));
  }

  function planifier(t: Table, ms: number, f: () => void, montrer = true) {
    if (t.minuterie) clearTimeout(t.minuterie);
    t.fin = montrer ? horloge() + ms : null;
    t.duree = montrer ? ms : null;
    t.minuterie = setTimeout(() => {
      t.minuterie = null;
      f();
    }, ms);
  }

  /** Un joueur se lève : ce qui reste devant lui revient à son solde. */
  function encaisser(s: Siege) {
    if (!s.bot && s.uid && s.tapis > 0) banque.rendre(s.uid, s.tapis);
    s.tapis = 0;
  }

  function supprimer(t: Table) {
    if (t.minuterie) clearTimeout(t.minuterie);
    for (const s of t.sieges) {
      encaisser(s);
      for (const sid of s.sockets) liens.delete(sid);
    }
    tables.delete(t.code);
  }

  /** Hors d'une main : retire les places parties ou absentes depuis trop longtemps (elles encaissent). */
  function nettoyer(t: Table): boolean {
    const maintenant = horloge();
    t.sieges = t.sieges.filter((s) => {
      const garde = s.bot || (!s.parti && (s.absentDepuis === null || maintenant - s.absentDepuis < D.absence));
      if (!garde) {
        encaisser(s);
        for (const sid of s.sockets) liens.delete(sid);
      }
      return garde;
    });
    if (!humains(t).length) return supprimer(t), false;
    if (!t.sieges.some((s) => s.id === t.hote)) t.hote = humains(t)[0].id;
    return true;
  }

  function nouveauBot(t: Table): Siege {
    numeroBot += 1;
    const pris = new Set(t.sieges.map((s) => s.nom));
    const libres = PROFILS_FICTIFS.filter((p) => !pris.has(p.nom));
    const p = libres.length ? libres[hasard(libres.length)] : PROFILS_FICTIFS[hasard(PROFILS_FICTIFS.length)];
    const bb = blindes(t).bb;
    return { id: `bot-${numeroBot}`, uid: null, nom: p.nom, avatar: p.avatar, bot: true, style: STYLES_PK[hasard(STYLES_PK.length)], sockets: new Set(), tapis: bb * (60 + hasard(90)), parti: false, absentDepuis: null };
  }

  /** La main suivante, s'il y a au moins deux joueurs avec des jetons, dont un vrai joueur présent. */
  function nouvelleMain(t: Table) {
    if (!tables.has(t.code) || !nettoyer(t)) return;
    t.main = null;
    t.distribue = false;
    const bb = blindes(t).bb;
    // Les bots à sec se recavent ; de temps en temps, l'un se lève et un autre s'assoit (comme au vrai salon).
    for (const s of t.sieges) if (s.bot && s.tapis < bb * 10) s.tapis = bb * (60 + hasard(90));
    if (!t.privee) {
      const bots = t.sieges.filter((s) => s.bot);
      if (bots.length > 2 && hasard(100) < 7) t.sieges = t.sieges.filter((s) => s !== bots[hasard(bots.length)]);
      if (t.sieges.length < PLACES_PK - 1 && hasard(100) < 12) t.sieges.push(nouveauBot(t));
      if (t.sieges.length < 3) t.sieges.push(nouveauBot(t));
    }
    const assis = t.sieges.filter((s) => s.tapis >= bb && present(s));
    if (assis.length < 2 || !assis.some((s) => !s.bot)) {
      planifier(t, D.pause, () => nouvelleMain(t), false);
      return diffuser(t);
    }
    t.numero += 1;
    // Le bouton avance d'une place (parmi ceux qui jouent cette main).
    t.bouton = (t.bouton + 1) % assis.length;
    t.main = commencerMainPK(
      assis.map((s) => ({ id: s.id, tapis: s.tapis })),
      t.bouton,
      blindes(t),
      nouveauPaquet(hasard),
    );
    // Ce qui est engagé dans la main n'est plus « devant » le joueur jusqu'à la fin.
    for (const j of t.main.joueurs) {
      const s = t.sieges.find((x) => x.id === j.id)!;
      s.tapis = j.tapis + j.engage;
    }
    if (D.donne > 0) {
      t.distribue = true;
      planifier(t, D.donne, () => {
        t.distribue = false;
        suite(t);
      }, false);
      return diffuser(t);
    }
    suite(t);
  }

  /** La main avance : le joueur qui a la parole (bot, absent, vrai joueur), ou la fin de la main. */
  function suite(t: Table) {
    const m = t.main;
    if (!m || !tables.has(t.code)) return;
    if (m.phase === 'fin') return finirMain(t);
    const j = m.joueurs[m.tour!];
    const s = t.sieges.find((x) => x.id === j.id);
    if (!s || s.parti || !present(s)) {
      planifier(t, 500, () => {
        coucherPK(m, j.id);
        suite(t);
      }, false);
    } else if (s.bot) {
      // Un bot réfléchit comme un joueur : parfois vite, parfois longtemps.
      planifier(t, D.bot * (0.45 + aleatoire() * aleatoire() * 1.6), () => {
        jouerPK(m, deciderBotPK(m, s.style, aleatoire)) || jouerPK(m, { type: 'coucher' });
        suite(t);
      }, false);
    } else {
      planifier(t, D.decision, () => {
        const c = choixPK(m);
        jouerPK(m, c?.parole ? { type: 'parole' } : { type: 'coucher' });
        suite(t);
      });
    }
    diffuser(t);
  }

  /** La main est finie : chacun retrouve ses jetons, les vrais joueurs voient leur mise et leur gain notés. */
  function finirMain(t: Table) {
    const m = t.main!;
    const r = m.resultat!;
    t.commission = r.commission;
    for (const j of m.joueurs) {
      const s = t.sieges.find((x) => x.id === j.id);
      if (!s) continue;
      s.tapis = j.tapis;
      if (!s.bot && s.uid) banque.noterMain(s.uid, j.engage, r.gains[j.id] ?? 0);
      // Parti pendant la main : il encaisse maintenant.
      if (s.parti) encaisser(s);
    }
    planifier(t, r.abattage ? D.abattage : D.pause, () => nouvelleMain(t), false);
    diffuser(t);
  }

  function asseoir(t: Table, socket: Socket, id: Identite, cave: number): Siege {
    let s = t.sieges.find((x) => x.uid === id.uid);
    const infos = banque.joueur(id.uid);
    if (!s) {
      s = { id: `j-${id.uid.slice(0, 8)}-${hasard(1e6)}`, uid: id.uid, nom: infos?.nom || id.nom || '', avatar: infos?.avatar ?? 1, bot: false, style: 'calculateur', sockets: new Set(), tapis: cave, parti: false, absentDepuis: null };
      t.sieges.push(s);
    }
    s.parti = false;
    s.absentDepuis = null;
    s.sockets.add(socket.id);
    liens.set(socket.id, { code: t.code, siege: s.id });
    return s;
  }

  /** Un joueur se lève : couché s'il est dans la main (il encaisse à la fin), sinon il encaisse tout de suite. */
  function quitter(socketId: string) {
    const lien = liens.get(socketId);
    liens.delete(socketId);
    const t = lien ? tables.get(lien.code) : undefined;
    const s = t?.sieges.find((x) => x.id === lien!.siege);
    if (!t || !s) return;
    s.sockets.delete(socketId);
    s.parti = true;
    const m = t.main;
    const dansLaMain = m && m.phase !== 'fin' && m.joueurs.some((j) => j.id === s.id && !j.couche);
    if (dansLaMain) {
      const avaitLaParole = m!.tour !== null && m!.joueurs[m!.tour].id === s.id;
      coucherPK(m!, s.id);
      if (avaitLaParole || m!.phase === 'fin') suite(t);
      else diffuser(t);
      return;
    }
    if (!m || m.phase === 'fin' || !m.joueurs.some((j) => j.id === s.id)) {
      encaisser(s);
      t.sieges = t.sieges.filter((x) => x !== s);
      if (!humains(t).length) return supprimer(t);
      if (t.hote === s.id) t.hote = humains(t)[0].id;
    }
    diffuser(t);
  }

  const menage = setInterval(() => {
    for (const t of [...tables.values()]) {
      if (t.main && t.main.phase !== 'fin') continue;
      const avant = t.sieges.length;
      if (nettoyer(t) && t.sieges.length !== avant) diffuser(t);
    }
  }, 15_000);
  menage.unref?.();

  function brancher(socket: Socket, ctx: { acces: (rappel: unknown) => Promise<Identite | null>; enSalon: (uid: string) => boolean; L: (fr: string, en: string) => string }) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    const erreur = (rappel: unknown, fr: string, en: string) => repondre(rappel, { ok: false, erreur: L(fr, en) });
    const maTable = () => {
      const lien = liens.get(socket.id);
      const t = lien ? tables.get(lien.code) : undefined;
      const s = t?.sieges.find((x) => x.id === lien!.siege);
      return t && s ? { t, s } : null;
    };
    /** La cave demandée, ramenée entre 40 et 100 grosses blindes ; null si le solde ne suffit pas. */
    const caveValide = (uid: string, palier: number, voulue: unknown): number | null => {
      const bb = PALIERS_PK[palier].bb;
      const v = Math.round(Number(voulue) || bb * CAVE_MAX_BB);
      // Ramenée à ce que le solde permet (une invitation s'assoit avec le plus possible, jusqu'à 100 grosses blindes).
      const possible = Math.floor(banque.solde(uid) / bb) * bb;
      const cave = Math.min(possible, Math.max(bb * CAVE_MIN_BB, Math.min(bb * CAVE_MAX_BB, Math.round(v / bb) * bb)));
      return cave >= bb * CAVE_MIN_BB ? cave : null;
    };
    let dernierMessage = 0;

    socket.on('casino_pk_creer', async (data: { palier?: unknown; cave?: unknown; privee?: unknown } = {}, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      if (!ctx.enSalon(id.uid)) return repondre(rappel, { ok: false, erreur: 'Introuvable.' });
      if (!banque.ouvert(id.uid)) return erreur(rappel, `Le poker s’ouvre au niveau ${NIVEAU_POKER}.`, `Poker opens at level ${NIVEAU_POKER}.`);
      const palier = Math.floor(Number(data?.palier) || 0);
      if (!PALIERS_PK[palier]) return erreur(rappel, 'Table inconnue.', 'Unknown table.');
      if (!palierOuvert(palier, banque.miseMax(id.uid))) return erreur(rappel, 'Cette table s’ouvre avec ton niveau : monte encore un peu !', 'This table opens with your level: keep climbing!');
      const cave = caveValide(id.uid, palier, data?.cave);
      if (cave === null) return erreur(rappel, `Il faut au moins ${CAVE_MIN_BB} grosses blindes pour s’asseoir.`, `You need at least ${CAVE_MIN_BB} big blinds to sit.`);
      if (liens.has(socket.id)) quitter(socket.id);
      if (!banque.prendre(id.uid, cave)) return erreur(rappel, 'Solde insuffisant.', 'Not enough money.');
      let code = '';
      do code = Array.from({ length: 4 }, () => LETTRES[hasard(LETTRES.length)]).join('');
      while (tables.has(code));
      const privee = data?.privee === true;
      const t: Table = { code, palier, hote: '', sieges: [], main: null, bouton: hasard(PLACES_PK), numero: 0, minuterie: null, fin: null, duree: null, messages: [], distribue: false, commission: 0, privee };
      tables.set(code, t);
      const s = asseoir(t, socket, id, cave);
      t.hote = s.id;
      // Table publique : le salon la remplit (3 à 5 joueurs).
      const nb = privee ? 0 : 3 + hasard(3);
      for (let i = 0; i < nb; i++) t.sieges.push(nouveauBot(t));
      nouvelleMain(t);
      repondre(rappel, { ok: true, table: vue(t, s.id) });
    });

    socket.on('casino_pk_rejoindre', async (data: { code?: unknown; cave?: unknown } = {}, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      if (!ctx.enSalon(id.uid)) return repondre(rappel, { ok: false, erreur: 'Introuvable.' });
      const t = tables.get(String(data?.code ?? '').toUpperCase());
      if (!t) return erreur(rappel, 'Cette table est fermée.', 'This table is closed.');
      const deja = t.sieges.find((s) => s.uid === id.uid);
      if (!deja) {
        if (!banque.ouvert(id.uid)) return erreur(rappel, `Le poker s’ouvre au niveau ${NIVEAU_POKER}.`, `Poker opens at level ${NIVEAU_POKER}.`);
        if (!palierOuvert(t.palier, banque.miseMax(id.uid))) return erreur(rappel, 'Cette table s’ouvre avec ton niveau : monte encore un peu !', 'This table opens with your level: keep climbing!');
        // Table pleine : un bot (pas dans la main en cours) cède sa place.
        if (t.sieges.length >= PLACES_PK) {
          const enJeu = new Set(t.main && t.main.phase !== 'fin' ? t.main.joueurs.map((j) => j.id) : []);
          const bot = [...t.sieges].reverse().find((s) => s.bot && !enJeu.has(s.id));
          if (!bot) return erreur(rappel, 'La table est complète.', 'The table is full.');
          t.sieges = t.sieges.filter((s) => s !== bot);
        }
        const cave = caveValide(id.uid, t.palier, data?.cave);
        if (cave === null) return erreur(rappel, `Il faut au moins ${CAVE_MIN_BB} grosses blindes pour s’asseoir.`, `You need at least ${CAVE_MIN_BB} big blinds to sit.`);
        if (!banque.prendre(id.uid, cave)) return erreur(rappel, 'Solde insuffisant.', 'Not enough money.');
        const lien = liens.get(socket.id);
        if (lien && lien.code !== t.code) quitter(socket.id);
        const s = asseoir(t, socket, id, cave);
        if (!t.main && !t.minuterie) nouvelleMain(t);
        diffuser(t);
        return repondre(rappel, { ok: true, table: vue(t, s.id) });
      }
      const lien = liens.get(socket.id);
      if (lien && lien.code !== t.code) quitter(socket.id);
      const s = asseoir(t, socket, id, deja.tapis);
      diffuser(t);
      repondre(rappel, { ok: true, table: vue(t, s.id) });
    });

    socket.on('casino_pk_quitter', (_data: unknown, rappel?: Rappel) => {
      quitter(socket.id);
      repondre(rappel, { ok: true });
    });

    socket.on('casino_pk_action', async (data: { type?: unknown; total?: unknown } = {}, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      const m = maTable();
      const main = m?.t.main;
      if (!m || !main || main.tour === null || main.joueurs[main.tour].id !== m.s.id || m.t.distribue) return erreur(rappel, 'Ce n’est pas ton tour.', 'It is not your turn.');
      const type = String(data?.type);
      const a: ActionPK | null = type === 'coucher' || type === 'parole' || type === 'suivre' || type === 'tapis' ? { type } : type === 'relancer' ? { type: 'relancer', total: Number(data?.total) } : null;
      if (!a || !jouerPK(main, a)) return erreur(rappel, 'Action impossible.', 'Action not allowed.');
      repondre(rappel, { ok: true });
      suite(m.t);
    });

    /** Se recaver (entre deux mains, ou couché) : remonter jusqu'à 100 grosses blindes au plus. */
    socket.on('casino_pk_recaver', async (data: { montant?: unknown } = {}, rappel?: Rappel) => {
      const id = await ctx.acces(rappel);
      if (!id) return;
      const m = maTable();
      if (!m) return erreur(rappel, 'Tu n’es à aucune table.', 'You are not at a table.');
      const dansLaMain = m.t.main && m.t.main.phase !== 'fin' && m.t.main.joueurs.some((j) => j.id === m.s.id);
      if (dansLaMain) return erreur(rappel, 'Attends la fin de la main.', 'Wait for the end of the hand.');
      const bb = blindes(m.t).bb;
      const max = bb * CAVE_MAX_BB - m.s.tapis;
      const montant = Math.min(max, Math.round((Number(data?.montant) || max) / bb) * bb);
      if (montant <= 0) return erreur(rappel, 'Ton tapis est déjà au maximum.', 'Your stack is already at the maximum.');
      if (!banque.prendre(id.uid, montant)) return erreur(rappel, 'Solde insuffisant.', 'Not enough money.');
      m.s.tapis += montant;
      repondre(rappel, { ok: true });
      if (!m.t.main && !m.t.minuterie) nouvelleMain(m.t);
      diffuser(m.t);
    });

    socket.on('casino_pk_chat', (data: { texte?: unknown } = {}, rappel?: Rappel) => {
      const m = maTable();
      if (!m) return erreur(rappel, 'Tu n’es à aucune table.', 'You are not at a table.');
      const t = horloge();
      if (t - dernierMessage < 800) return erreur(rappel, 'Patiente une seconde.', 'Wait a second.');
      dernierMessage = t;
      const texte = filtrerMessage(String(data?.texte ?? '').trim().slice(0, 120)).texte;
      if (!texte) return repondre(rappel, { ok: true });
      m.t.messages.push({ nom: m.s.nom, texte });
      m.t.messages = m.t.messages.slice(-30);
      diffuser(m.t);
      repondre(rappel, { ok: true });
    });

    socket.on('disconnect', () => {
      const m = maTable();
      if (!m) return;
      m.s.sockets.delete(socket.id);
      liens.delete(socket.id);
      if (!m.s.sockets.size) m.s.absentDepuis = horloge();
      // Absent pendant sa parole : il se couche (ou parle) sans attendre les 20 secondes.
      const main = m.t.main;
      if (main && main.tour !== null && main.joueurs[main.tour].id === m.s.id && !m.s.sockets.size) suite(m.t);
      else diffuser(m.t);
    });
  }

  /** Les tables publiques (les privées ne se rejoignent que sur invitation). */
  const resume = (): ResumeTablePK[] => [...tables.values()].filter((t) => !t.privee).map((t) => ({ code: t.code, palier: t.palier, joueurs: t.sieges.map((s) => ({ nom: s.nom, avatar: s.avatar, bot: false })), max: PLACES_PK }));
  /** Plus de place : six vrais joueurs (un bot cède toujours sa place). */
  const complete = (code: string) => (tables.get(code)?.sieges.filter((s) => !s.bot).length ?? PLACES_PK) >= PLACES_PK;
  const tableDe = (socketId: string) => liens.get(socketId)?.code ?? null;
  const sortir = (socketId: string) => quitter(socketId);
  const fermer = () => {
    clearInterval(menage);
    for (const t of tables.values()) if (t.minuterie) clearTimeout(t.minuterie);
  };
  /** Arrêt du serveur : chacun récupère ce qui est devant lui, plus ce qu'il a engagé dans la main pas finie. */
  const rendreMisesEnCours = () => {
    for (const t of tables.values()) {
      const m = t.main;
      for (const s of t.sieges) {
        if (s.bot || !s.uid) continue;
        const j = m && m.phase !== 'fin' ? m.joueurs.find((x) => x.id === s.id) : null;
        const montant = j ? j.tapis + j.engage : s.tapis;
        if (montant > 0) banque.rendre(s.uid, montant);
        s.tapis = 0;
        if (j) j.tapis = j.engage = 0;
      }
    }
  };
  return { brancher, resume, tableDe, complete, sortir, fermer, rendreMisesEnCours };
}
