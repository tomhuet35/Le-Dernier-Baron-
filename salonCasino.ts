/**
 * Salon privé du Baron (casino des comptes Créateur) : solde, roulette du salon, machines à sous, tables, le show
 * La Folle Nuit, les Coffres du Baron, le Vol de la Couronne, la Chute des Écus, la Course des Écuries, le gros lot
 * progressif, et le jeu à l'affiche (toutes les 3 heures, un jeu compte double pour l'XP et donne 10 % de bonus sur
 * ses gains).
 *
 * - Chaque événement casino_* vérifie que le compte connecté a le badge Créateur ; sinon « Introuvable. », sans dire
 *   que le casino existe.
 * - Le serveur est seul maître de l'argent : le téléphone envoie une mise, le serveur la vérifie, la débite, tire le
 *   résultat (crypto.randomInt) et crédite le gain. Le solde ne passe jamais sous zéro.
 * - Le solde de chaque créateur est tenu en mémoire pendant qu'il joue ; les mouvements sont écrits dans Firestore par
 *   transaction, regroupés (au plus une écriture toutes les 5 s, et à la sortie du salon ou à la déconnexion).
 * - Gros lot et « plus riches du salon » : document « casino » de la collection « parametres ».
 * - Profil du casino (à part du jeu de cartes) : chaque mise et chaque gain de chaque jeu passe par « suivre » (XP,
 *   niveaux et leurs bonus, statistiques par jeu, scores des défis). Amis du casino, envois d'argent entre amis, et
 *   défis 1 contre 1 (defisCasino.ts, gardés avec les réglages du serveur).
 */
import { collectionBaseFigurant, estFigurant, FIGURANTS, FIGURANTS_ACTIFS, figurantEnLigne, fusionnerCollections, niveauFigurant, plafondFigurant, profilFigurant, soldeFigurant } from './figurants';
import { avancerMissions, avatarGagne, type MancheMission } from '../shared/missions';
import { estMisePlinko, lacherBille, MULTI_MAX_PLINKO } from '../shared/plinko';
import { compterPub, DOLLARS_PUB, DUREE_PUB_MS, estTypePub, pubsRestantes, RUBIS_PUB, type TypePub } from '../shared/pubs';
import { lotLuxe, POIDS_TOTAL_LUXE, PRIX_ROUE_LUXE, tirerCaseLuxe } from '../shared/roueLuxe';
import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  BOOSTS_MACHINE,
  cadeauDisponible,
  CADEAUX_SALON,
  formatDollars,
  CASES_ROUE_SALON,
  GROS_GAIN_ROUE,
  GROS_LOT_DEPART,
  MULTIPLE_GROS_GAIN,
  PART_GROS_LOT,
  SOLDE_MAX,
  partGrosLot,
  type AnnonceCasino,
  type CadeauSalon,
  type RicheSalon,
  type VueBonusMachine,
  type VueCasino,
} from '../shared/casino';
import { JAUGES_VIDES, jouerWG, MISES_WG, type TourWG, type WagonWG } from '../shared/wagon';
import { DUREE_DEBUTANT_CF, jouerCF, MISES_CF, partJauge, tempsDebutantCF, type TourCF } from '../shared/chambreForte';
import { gainCasse, MISES_MACHINE, nouveauCasse, ouvrirCasse, ROUE_BARON, TOURS_GRATUITS_MAX, tirerMachine, type EtatCasse } from '../shared/machineASous';
import { jourParis, lendemainParis } from '../shared/roulette';
import {
  changerContrat,
  collerMorceau,
  dollarsDepannage,
  hasardGraine,
  montantPile,
  pilesPretes,
  prochainePile,
  ramasserPieces,
  normaliserEtatSalon,
  noterEvenement,
  PRIX_CHANGER_CONTRAT,
  PRIX_DEPANNAGE,
  rafraichirContrats,
  RUBIS_MAX,
  SEUIL_DEPANNAGE,
  type AnnonceContrats,
  type EtatSalonJoueur,
  type EvenementJeu,
  type RecompensesContrats,
  type VueContrats,
} from '../shared/contrats';
import { minuitParis, semaineDe } from './classement';
import { creerVentes } from './ventesCasino';
import { creerCercles, type ResultatCercle } from './cerclesCasino';
import { creerBourse } from './bourseCasino';
import { avatarCasino, tenue as tenueDe } from '../shared/tailleur';
import { etal, PRIX_RELANCE, rafraichirMarche, RELANCES_MAX, valeurObjetMarche, type VueMarche } from '../shared/marche';
import { ACTIONS_MAX, acheter, devisAchat, estAction, MONTANTS_ACHAT, produitVente, vendre, type VueBourse } from '../shared/bourse';
import { CADEAU_COMPTE, CADEAU_PREMIERS_PAS, NIVEAU_MAX_PREMIERS_PAS, cadeauSemaine, carteMembre, champagnePenthouse, etageOuvert, happyHour, jeuOuvert, jourSemaineParis, ristourne, type AnnonceHotel, type JeuNiveau, type VueHotel } from '../shared/hotel';
import {
  ajouterObjet,
  cadreSpecial,
  objetsDifferents,
  normaliserCollection,
  valeurCollection,
  type AnnonceVente,
  type Collection,
  type CollectionneurSalon,
  type Lot,
  type Monnaie,
  type VueBureau,
} from '../shared/ventes';
import type { ExtraCasino, Identite, ServiceComptes, StatsCompte } from './comptes';
import {
  bonusNiveauCasino,
  ENVOI_MAX_JOUR,
  chanceNiveau,
  estJeuCasino,
  meilleurTirage,
  miseMaxNiveau,
  texteMiseRefusee,
  JOURNAL_MAX,
  MONTANTS_ENVOI,
  niveauCasino,
  progressionCasino,
  xpDeMises,
  type BilanDefis,
  type EntreeJournalCasino,
  type JeuCasino,
  type JoueurCasino,
  type PositionCasino,
  type ProfilCasino,
  type StatsJeuCasino,
  type VueAmisCasino,
} from '../shared/profilCasino';
import { creerDefis } from './defisCasino';
import { creerTablesBlackjack, type BanqueCasino, type DelaisTables } from './tablesCasino';
import { creerTablesPoker, type DelaisPoker } from './tablesPoker';
import { creerTablesRoulette, type DelaisRoulette } from './tablesRoulette';
import { dureeAnimationNuits, etatNuitsVide, jouerNuits, meilleurJackpot, type EtatNuits, type ForcerNuits } from '../shared/machineNuits';
import type { CarteBJ } from '../shared/blackjack';
import type { DureesFN } from '../shared/folleNuit';
import { creerShowFolleNuit, type TirageImpose } from './showFolleNuit';
import { creerCoffres } from './festinCasino';
import { creerVolCouronne } from './couronneCasino';
import { creerChute } from './chuteCasino';
import { creerTickets } from './ticketsCasino';
import { creerToits } from './toitsCasino';
import { creerKeno } from './kenoCasino';
import { JACKPOT_KENO_DEPART, partJackpotKeno } from '../shared/keno';
import { NIVEAUX_JEUX } from '../shared/hotel';
const NIVEAUX_JEUX_KENO = NIVEAUX_JEUX.keno;
import { creerContrebande } from './contrebandeCasino';
import { creerGrandPrix } from './grandprixCasino';
import { forcerDebutGP, noterDebutGP } from '../shared/grandprix';
import { aReclamer, bonusDisponibles, deballer, noterContratsPasse, noterDefisPasse, noterMisePasse, palierAtteint, PALIERS_PASSE, PRIX_PRESTIGE, rafraichirPasse, recompensePalier, reclamer, reclamerTout, saisonPasse, tirerDefis, type ObjetPasse, type VuePasse, type Voie } from '../shared/passe';
import { creerCourse } from './courseCasino';
import { creerBaronWheel } from './baronWheelCasino';
import { creerBalWheel } from './balWheelCasino';
import { creerEclair } from './eclairCasino';
import { creerSicBo } from './sicboCasino';
import { creerDuel } from './duelCasino';
import { PROFILS_FICTIFS } from './fictifs';
import { botsTournoi as botsDuTournoi, cagnotteTournoi, etatTournoiVide, noterGainTournoi, noterMiseTournoi, scoreBot, scoreTournoi, tournoiA, TOURNOI, type CreneauTournoi, type EtatTournoi, type LigneTournoi, type VueTournoi } from '../shared/tournoi';
import { GROOM, compterGroom, gainGroom, pointsPossibles, tirerChutesGroom, type ChuteGroom } from '../shared/groom';
import { CADEAU_OUVERTURE_BW, DUREE_OUVERTURE_BW, evenementsBW, ROUE_BW, type BoostBW, type CaseBW, type DureesBW } from '../shared/baronWheel';
import type { DureesCourse } from '../shared/course';
import { afficheCasino, BONUS_AFFICHE, PLAFOND_BONUS_AFFICHE, XP_AFFICHE, type AfficheCasino } from '../shared/afficheCasino';
import type { DureesCouronne } from '../shared/couronne';

/** La part des gains qui compte pour l'XP (1 000 $ gagnés : 0,5 XP ; 1 000 $ misés : 1 XP). */
const XP_DES_GAINS = 0.5;
/** L'arrivée du jour (niveau 100 et plus) : la première machine à sous jouée a ×2 de chance pendant 10 minutes. */
const DUREE_ARRIVEE_MACHINE = 10 * 60_000;

/**
 * Le grand spectacle de la roue du Baron (heure de Paris) : dans ce créneau, les premières manches s'arrêtent, une par
 * une et dans l'ordre, sur les cases demandées (avec ×x posé dessus par le Top Slot si x est donné, sinon au hasard ; la
 * Chaudière peut aussi avoir son point d'explosion imposé).
 */
const SPECTACLE_BW: { debut: number; fin: number; manches: { c: CaseBW; x?: number; explosion?: number }[] } = {
  debut: Date.parse('2026-12-12T21:02:00+01:00'),
  fin: Date.parse('2026-12-12T22:00:00+01:00'),
  manches: [{ c: 'express' }],
};

/**
 * Les bonus offerts sur les machines à sous : pendant ce créneau, le prochain tour de chaque joueur sur The Golden
 * Heist ouvre la Chambre forte, et sur The Conductor's Gold lance le bonus du Contrôleur (une fois par jeu et par offre).
 */
const BONUS_OFFERTS: { id: string; fin: number; jeux: ('cf' | 'wg')[] }[] = [];
/** Le premier bonus offert encore à jouer pour ce jeu (sa marque, à garder une fois joué), ou null. */
const bonusOffertDispo = (deja: string[], jeu: 'cf' | 'wg', t: number) => {
  const o = BONUS_OFFERTS.find((x) => t < x.fin && x.jeux.includes(jeu) && !deja.includes(`${x.id}:${jeu}`));
  return o ? `${o.id}:${jeu}` : null;
};

type Reponse = { ok: true; [cle: string]: unknown } | { ok: false; erreur: string; casino?: VueCasino; passe?: VuePasse };
type Rappel = (r: Reponse) => void;

export interface OptionsCasino {
  io: Server;
  comptes: ServiceComptes;
  horloge?: () => number;
  /** Case de la roulette du salon (remplaçable pour les tests ; au hasard sinon). */
  tirageRoue?: () => number;
  /** Hasard de la machine à sous : entier de 0 à n − 1 (remplaçable pour les tests). */
  hasardMachine?: (n: number) => number;
  /** Case de la Roue du Baron (remplaçable pour les tests ; au hasard sinon). */
  tirageRoueBaron?: () => number;
  /** Mélange des coffres du casse (remplaçable pour les tests ; au hasard sinon). */
  hasardCasse?: (n: number) => number;
  /** Regroupement des écritures du solde, en millisecondes. */
  delaiEcriture?: number;
  /** Casino ouvert à tous (son propre site) : tout compte, invités compris, entre ; sinon badge Créateur seulement. */
  ouvert?: boolean;
  /** Tournois éclair : des joueurs de remplissage complètent le classement (JOUEURS_FICTIFS). */
  botsTournoi?: boolean;
  /** Les cadeaux du Baron (remplaçables pour les tests). */
  cadeaux?: CadeauSalon[];
  /** Blackjack : délais et sabot (remplaçables pour les tests). */
  delaisTables?: Partial<DelaisTables>;
  sabotBlackjack?: () => CarteBJ[];
  /** Roulette : délais et numéro tiré (remplaçables pour les tests). */
  delaisRoulette?: Partial<DelaisRoulette>;
  /** Poker : délais (remplaçables pour les tests). */
  delaisPoker?: Partial<DelaisPoker>;
  tirageRoulette?: () => number;
  /** Les Nuits du Baron : hasard des rouleaux, et tirage imposé (tests, démonstration). */
  hasardNuits?: (n: number) => number;
  forcerNuits?: () => ForcerNuits | undefined;
  /** La Folle Nuit : délais, hasard, et arrêt de la roue imposé (tests, démonstration). */
  delaisFolleNuit?: Partial<DureesFN>;
  hasardFolleNuit?: (n: number) => number;
  tirageFolleNuit?: () => TirageImpose;
  /** Les Coffres du Baron : hasard, et positions des badges de police imposées (tests, démonstration). */
  hasardCoffres?: (n: number) => number;
  placerBadgesCoffres?: (badges: number) => number[] | undefined;
  /**
   * The Smuggler's Fortune : le code secret de son interface de test (variable CODE_TEST_CASINO ; sans code, elle est
   * fermée), et son hasard (tests).
   */
  codeTestCasino?: string | null;
  hasardContrebande?: () => number;
  entierContrebande?: (n: number) => number;
  /** Le hasard du Grand Prix de Monaco 1929 (tests). */
  hasardGrandPrix?: () => number;
  /** Le hasard des sauts de « Sur les toits » (tests, démonstration) ; au hasard sinon. */
  hasardToits?: (n: number) => number;
  /** Le hasard des tirages du Keno (tests) ; au hasard sinon. */
  hasardKeno?: (n: number) => number;
  /** Les durées de la Roulette Éclair (raccourcies dans les tests). */
  delaisEclair?: Partial<typeof import('../shared/eclair').DUREES_ECLAIR>;
  /** Les durées du Sic Bo (raccourcies dans les tests). */
  delaisSicBo?: Partial<typeof import('../shared/sicbo').DUREES_SICBO>;
  /** Les durées du Duel (raccourcies dans les tests). */
  delaisDuel?: Partial<typeof import('../shared/duel').DUREES_DUEL>;
  /** Le Vol de la Couronne : délais, vitesse de montée et point de la pie imposé (tests, démonstration). */
  delaisCouronne?: Partial<DureesCouronne>;
  kCouronne?: number;
  tirageCouronne?: () => number | undefined;
  /** La Chute des Écus : rebonds et chemin imposés, délai de l'annonce (tests, démonstration). */
  hasardChute?: () => number;
  cheminChute?: (rangees: number) => number[] | undefined;
  delaiAnnonceChute?: number;
  /** Défis entre amis : durées accélérées (tests). */
  echelleDefis?: number;
  /** La Course des Écuries : délais, et ordre d'arrivée imposé (tests, démonstration). */
  delaisCourse?: Partial<DureesCourse>;
  arriveeCourse?: () => number[] | undefined;
  /** The Baron's Wheel : délais, case d'arrêt imposée, et fin de la grande ouverture (tests, démonstration). */
  delaisBaronWheel?: Partial<DureesBW>;
  arretBaronWheel?: () => number | undefined;
  multiplicateursBaronWheel?: () => BoostBW[] | undefined;
  ouvertureBaronWheel?: () => number | null;
  /** Le jeu à l'affiche à l'instant t (remplaçable pour les tests et la démonstration ; null : aucun). */
  jeuALaffiche?: (t: number) => AfficheCasino | null;
}

/** Porte-monnaie d'un créateur, tenu en mémoire pendant qu'il joue. */
interface Porte {
  /** La vidéo récompensée en cours (shared/pubs.ts) : son emplacement et son début. */
  pub?: { type: TypePub; debut: number };
  nom: string;
  avatar: number;
  /** Le personnage du compte (sans tenue du Tailleur). */
  avatarCompte: number;
  /** Solde à jour (ce qui est dans Firestore + ce qui attend d'y être écrit). */
  solde: number;
  enAttente: number;
  record: number;
  roue?: string;
  cadeaux: string[];
  toursGratuits: number;
  miseGratuite: number;
  /** Les Nuits du Baron : free games et rouleaux figés. */
  nuits: EtatNuits;
  /** Bonus de la machine à jouer, dans l'ordre (casse puis roue si les deux tombent ensemble). */
  bonus: BonusMachine[];
  minuterie: ReturnType<typeof setTimeout> | null;
  ecriture: Promise<void>;
  /** Un tour à la fois : un double appui ne débite jamais deux fois. */
  occupe: boolean;
  dernierTour: number;
  /** Profil du casino : premier passage, totaux misé et gagné (l'XP en découle), par jeu, plus gros gain écrit. */
  depuis: number;
  mise: number;
  /** Mises comptées en plus pour l'XP (jeu à l'affiche). */
  bonusXp: number;
  /** Bonus de gains déjà touché pendant le créneau du jeu à l'affiche (début du créneau). */
  affiche: { debut: number; bonus: number };
  gagne: number;
  jeux: Partial<Record<JeuCasino, StatsJeuCasino>>;
  plusGrosGain: number;
  niveauPaye: number;
  amis: string[];
  recues: string[];
  envoyees: string[];
  envois: { jour: string; total: number };
  journal: EntreeJournalCasino[];
  defisBilan: BilanDefis;
  /** Ce qui attend d'être écrit, en plus du solde. */
  activite: NonNullable<ExtraCasino['activite']> | null;
  journalAjouts: EntreeJournalCasino[];
  defisAjouts: BilanDefis | null;
  niveauAEcrire: boolean;
  envoisAEcrire: boolean;
  /** Grand Hôtel : rubis, contrats, album (à écrire s'il a changé), et la dernière mise à chaque jeu (en mémoire). */
  salonJ: EtatSalonJoueur;
  salonAEcrire: boolean;
  dernieresMises: Partial<Record<JeuCasino, number>>;
  /** Écritures lancées (compteur) et en cours : pas de recalage sur un compte lu pendant une écriture. */
  ecrituresLancees: number;
  ecrituresEnVol: number;
}

type BonusMachine = { type: 'casse'; mise: number; etat: EtatCasse } | { type: 'roue'; mise: number };

const SALLE = 'casino';
const INTROUVABLE: Reponse = { ok: false, erreur: 'Introuvable.' };
/** Délai minimal entre deux tours de machine (les rouleaux tournent bien plus longtemps à l'écran). */
/** The Smuggler's Fortune : les premiers tours de chaque joueur, pendant lesquels ses deux bonus lui sont offerts. */
const TOURS_DEBUT_SF = 20;
/**
 * L'événement de la Contrebandière : pendant cette fenêtre, chaque joueur décroche le Braquage du port (2e tour joué
 * dans la fenêtre) puis la Foreuse (5e tour), une fois chacun, s'ils ne sont pas tombés d'eux-mêmes avant.
 */
const EVENEMENT_SF = {
  debut: Date.parse('2026-12-13T14:45:00+01:00'),
  fin: Date.parse('2026-12-13T15:05:00+01:00'),
  braquage: 2,
  foreuse: 5,
};
/** Les bonus de chaque autre machine offerts pendant ses 20 premiers tours. */
const BONUS_DEBUT: Record<'cf' | 'wg', string[]> = { cf: ['chambre'], wg: ['rubis', 'or', 'emeraude'] };
const ECART_TOURS_MS = 350;
const ETAGE_FERME: [string, string] = ['Ce jeu n’est pas encore ouvert pour toi : monte de niveau !', 'This game isn’t open to you yet: level up!'];

export function creerCasino(options: OptionsCasino) {
  const { io, comptes } = options;
  const horloge = options.horloge ?? Date.now;
  const delaiEcriture = options.delaiEcriture ?? 5000;
  const hasardMachine = options.hasardMachine ?? ((n: number) => randomInt(n));
  const hasardNuits = options.hasardNuits ?? ((n: number) => randomInt(n));
  const tirageRoue = options.tirageRoue ?? (() => randomInt(CASES_ROUE_SALON.length));
  const tirageRoueBaron = options.tirageRoueBaron ?? (() => randomInt(ROUE_BARON.length));
  const hasardCasse = options.hasardCasse ?? ((n: number) => randomInt(n));
  const cadeaux = options.cadeaux ?? CADEAUX_SALON;
  const jeuALaffiche = options.jeuALaffiche ?? afficheCasino;
  /** Heure d'ouverture des cadeaux à durée (gardée avec les réglages du serveur). */
  const ouvertures: Record<string, number> = {};

  const portes = new Map<string, Porte>();
  /** Les parties du Groom en cours (une par joueur) : la pluie tirée et son début (ms). */
  const groomEnCours = new Map<string, { debut: number; chutes: ChuteGroom[]; gainMax: number }>();
  /** Téléphones au salon, par compte (en ligne), et où joue chacun (le téléphone qui l'a dit en dernier). */
  const presents = new Map<string, Set<string>>();
  const positions = new Map<string, { ecran: PositionCasino['ecran']; sid: string }>();
  const createurs = new Map<string, { ok: boolean; t: number }>();
  let grosLot = GROS_LOT_DEPART;
  /** Le jackpot « Grille parfaite » du Keno (commun à tous les joueurs). */
  let jackpotKeno = JACKPOT_KENO_DEPART;
  let dernierJackpotKenoDiffuse = 0;
  const riches = new Map<string, { nom: string; avatar: number; solde: number; niveau?: number }>();
  let minuterieSalon: ReturnType<typeof setTimeout> | null = null;
  let dernierGrosLotDiffuse = 0;
  /** Salle des ventes : les lots gardés (lus au démarrage), et la plus belle collection de chaque joueur. */
  let brutVentes: unknown = undefined;
  const collections = new Map<string, CollectionneurSalon>();

  /** Les objets gagnés aux enchères par les joueurs d'ambiance (gardés avec les réglages du serveur). */
  const gainsFigurants = new Map<string, Collection>();
  // Gros lot et plus riches, gardés avec les réglages du serveur.
  const chargement = comptes
    .lireParametre('casino')
    .then((brut) => {
      const d = (brut ?? {}) as { jackpotKeno?: unknown; grosLot?: unknown; riches?: unknown; ouvertures?: unknown; defis?: unknown; ventes?: unknown; collections?: unknown; figurants?: unknown };
      if (d.figurants && typeof d.figurants === 'object')
        for (const [uid, c] of Object.entries(d.figurants as Record<string, unknown>)) if (estFigurant(uid)) gainsFigurants.set(uid, normaliserCollection(c));
      brutVentes = d.ventes;
      if (d.collections && typeof d.collections === 'object') {
        for (const [uid, r] of Object.entries(d.collections as Record<string, unknown>)) {
          const x = r as { nom?: unknown; avatar?: unknown; valeur?: unknown; objets?: unknown; cadre?: unknown };
          if (typeof x?.valeur === 'number' && x.valeur > 0 && !collections.has(uid))
            collections.set(uid, {
              uid,
              nom: typeof x.nom === 'string' ? x.nom : '',
              avatar: typeof x.avatar === 'number' ? x.avatar : 1,
              valeur: x.valeur,
              objets: typeof x.objets === 'number' ? x.objets : 0,
              cadre: x.cadre === 'mecene' || x.cadre === 'collectionneur' ? x.cadre : null,
            });
        }
      }
      if (d.ouvertures && typeof d.ouvertures === 'object')
        for (const [k, v] of Object.entries(d.ouvertures as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) ouvertures[k] = v;
      if (typeof d.grosLot === 'number' && Number.isFinite(d.grosLot) && d.grosLot >= GROS_LOT_DEPART) grosLot = Math.floor(d.grosLot);
      if (typeof d.jackpotKeno === 'number' && Number.isFinite(d.jackpotKeno) && d.jackpotKeno >= JACKPOT_KENO_DEPART) jackpotKeno = Math.floor(d.jackpotKeno);
      if (d.riches && typeof d.riches === 'object') {
        for (const [uid, r] of Object.entries(d.riches as Record<string, unknown>)) {
          const x = r as { nom?: unknown; avatar?: unknown; solde?: unknown; niveau?: unknown };
          if (typeof x?.solde === 'number' && !riches.has(uid))
            riches.set(uid, { nom: typeof x.nom === 'string' ? x.nom : '', avatar: typeof x.avatar === 'number' ? x.avatar : 1, solde: x.solde, ...(typeof x.niveau === 'number' ? { niveau: x.niveau } : {}) });
        }
      }
      defis.importer(d.defis);
    })
    .catch((e) => console.error('Casino : lecture des réglages impossible :', e))
    .then(() => {
      ventes.importer(brutVentes);
      // Un cadeau à durée s'ouvre la première fois que le serveur le voit : son heure d'ouverture est gardée.
      const nouveaux = cadeaux.filter((c) => c.duree !== undefined && ouvertures[c.id] === undefined);
      for (const c of nouveaux) ouvertures[c.id] = horloge();
      if (nouveaux.length) sauverSalon();
    });

  const sauverSalon = () => {
    if (minuterieSalon) return;
    minuterieSalon = setTimeout(() => {
      minuterieSalon = null;
      void comptes.ecrireParametre('casino', reglagesSalon()).catch((e) => console.error('Casino : écriture impossible :', e));
    }, delaiEcriture);
  };
  const reglagesSalon = () => ({ grosLot, jackpotKeno, riches: Object.fromEntries(riches), ouvertures, defis: defis.exporter(), ventes: ventes.exporter(), collections: Object.fromEntries(collections), figurants: Object.fromEntries(gainsFigurants) });

  async function estCreateur(uid: string): Promise<boolean> {
    const c = createurs.get(uid);
    if (c && horloge() - c.t < 60_000) return c.ok;
    const stats = await comptes.lire(uid).catch(() => null);
    const ok = options.ouvert ? !!stats : stats?.createur === true;
    createurs.set(uid, { ok, t: horloge() });
    return ok;
  }

  /** Écrit dans Firestore ce qui attend (à la suite des écritures déjà lancées). */
  function ecrire(uid: string): Promise<void> {
    const p = portes.get(uid);
    if (!p) return Promise.resolve();
    if (p.minuterie) clearTimeout(p.minuterie);
    p.minuterie = null;
    const delta = p.enAttente;
    const record = p.record;
    const extra: ExtraCasino = {};
    if (p.activite) extra.activite = p.activite;
    if (p.niveauAEcrire) extra.niveauPaye = p.niveauPaye;
    if (p.envoisAEcrire) extra.envois = { ...p.envois };
    if (p.journalAjouts.length) extra.journal = p.journalAjouts;
    if (p.defisAjouts) extra.defis = p.defisAjouts;
    if (p.salonAEcrire) extra.salon = JSON.parse(JSON.stringify(p.salonJ)) as EtatSalonJoueur;
    if (!delta && !record && !Object.keys(extra).length) return p.ecriture;
    p.enAttente = 0;
    p.record = 0;
    p.plusGrosGain = Math.max(p.plusGrosGain, record);
    p.activite = null;
    p.niveauAEcrire = false;
    p.envoisAEcrire = false;
    p.journalAjouts = [];
    p.defisAjouts = null;
    p.salonAEcrire = false;
    p.ecrituresLancees += 1;
    p.ecrituresEnVol += 1;
    p.ecriture = p.ecriture
      .then(() => comptes.mouvementCasino(uid, delta, record || undefined, Object.keys(extra).length ? extra : undefined))
      .then(() => undefined)
      .catch((e) => {
        console.error('Casino : écriture du solde impossible :', e);
        // Réessayé à la prochaine écriture : tout ce qui n'est pas parti y retourne.
        p.enAttente += delta;
        p.record = Math.max(p.record, record);
        if (extra.activite) {
          const a = p.activite ?? (p.activite = { mise: {}, gain: {} });
          for (const [j, m] of Object.entries(extra.activite.mise) as [JeuCasino, number][]) a.mise[j] = (a.mise[j] ?? 0) + m;
          for (const [j, g] of Object.entries(extra.activite.gain) as [JeuCasino, number][]) a.gain[j] = (a.gain[j] ?? 0) + g;
          if (extra.activite.bonusXp) a.bonusXp = (a.bonusXp ?? 0) + extra.activite.bonusXp;
        }
        if (extra.niveauPaye !== undefined) p.niveauAEcrire = true;
        if (extra.envois) p.envoisAEcrire = true;
        if (extra.journal) p.journalAjouts = [...p.journalAjouts, ...extra.journal].slice(0, JOURNAL_MAX);
        if (extra.defis) p.defisAjouts = ajouterBilan(p.defisAjouts, extra.defis);
        if (extra.salon) p.salonAEcrire = true;
        planifier(uid, p);
      })
      .finally(() => {
        p.ecrituresEnVol -= 1;
      });
    return p.ecriture;
  }

  /** Une écriture dans quelques secondes (regroupée avec les suivantes). */
  function planifier(uid: string, p: Porte) {
    if (!p.minuterie) p.minuterie = setTimeout(() => void ecrire(uid), delaiEcriture);
  }
  const ajouterBilan = (a: BilanDefis | null, b: BilanDefis): BilanDefis => ({ gagnes: (a?.gagnes ?? 0) + b.gagnes, perdus: (a?.perdus ?? 0) + b.perdus, nuls: (a?.nuls ?? 0) + b.nuls });
  const niveauDe = (p: Porte) => niveauCasino(xpDeMises(p.mise + p.bonusXp));
  /**
   * La chance aux machines à sous : celle des nouveaux joueurs, et pour les joueurs du niveau 100 et plus, l'arrivée du
   * jour (×2 pendant 10 minutes sur la première machine jouée ce jour-là, à Paris).
   */
  /** Les premiers tours d'une machine : les bonus à offrir à ce tour (chacun à un tour tiré au hasard, rattrapé au 20e). */
  const debutAvant = (p: Porte, jeu: 'cf' | 'wg'): string[] => {
    const d = (p.salonJ.debutMachines[jeu] ??= { tours: 0, cibles: {} });
    if (d.tours >= TOURS_DEBUT_SF) return [];
    if (!Object.keys(d.cibles).length) {
      const libres = Array.from({ length: TOURS_DEBUT_SF - 1 }, (_, i) => i + 2);
      for (const b of BONUS_DEBUT[jeu]) d.cibles[b] = libres.splice(randomInt(libres.length), 1)[0];
      p.salonAEcrire = true;
    }
    const n = d.tours + 1;
    return BONUS_DEBUT[jeu].filter((b) => d.cibles[b] > 0 && (d.cibles[b] <= n || n >= TOURS_DEBUT_SF));
  };
  const debutApres = (p: Porte, jeu: 'cf' | 'wg', obtenus: string[]) => {
    const d = p.salonJ.debutMachines[jeu];
    if (!d || d.tours >= TOURS_DEBUT_SF) return;
    d.tours++;
    for (const b of obtenus) if (b in d.cibles) d.cibles[b] = -1;
    p.salonAEcrire = true;
  };
  const chanceMachine = (p: Porte, jeu: 'cf' | 'wg' | 'sf' | 'gp', t: number) => {
    // Le boost payé en rubis : un tirage de plus (plus de combinaisons et de bonus), en plus de tout le reste.
    const boost = p.salonJ.boostMachine > t ? 1 : 0;
    const k = chanceNiveau(niveauDe(p));
    if (k > 1) return k + boost;
    const jour = jourParis(t);
    if (p.salonJ.arriveeMachine?.jour !== jour) {
      p.salonJ.arriveeMachine = { jour, jeu, debut: t };
      p.salonAEcrire = true;
    }
    const a = p.salonJ.arriveeMachine;
    return (a.jeu === jeu && t - a.debut < DUREE_ARRIVEE_MACHINE ? 2 : 1) + boost;
  };
  const majRiche = (uid: string, p: Porte) => riches.set(uid, { nom: p.nom, avatar: p.avatar, solde: p.solde, niveau: niveauDe(p) });

  /** Envoie un événement aux téléphones d'un joueur qui sont au salon. */
  function notifier(uid: string, evenement: string, data: unknown) {
    for (const sid of presents.get(uid) ?? []) io.to(sid).emit(evenement, data);
  }

  /** Ajoute une ligne au journal d'un joueur (écrite avec son solde, ou tout de suite s'il n'est pas là). */
  function noterJournal(uid: string, e: EntreeJournalCasino, bilan?: BilanDefis) {
    const p = portes.get(uid);
    if (!p) return void comptes.mouvementCasino(uid, 0, undefined, { journal: [e], ...(bilan ? { defis: bilan } : {}) }).catch((x) => console.error('Casino : journal perdu :', x));
    p.journal = [e, ...p.journal].slice(0, JOURNAL_MAX);
    p.journalAjouts = [e, ...p.journalAjouts].slice(0, JOURNAL_MAX);
    if (bilan) {
      p.defisBilan = ajouterBilan(p.defisBilan, bilan);
      p.defisAjouts = ajouterBilan(p.defisAjouts, bilan);
    }
    planifier(uid, p);
  }

  /** Verse de l'argent hors jeu (envoi d'un ami, défi) : au porte-monnaie s'il est en mémoire, sinon dans Firestore. */
  function verserHorsJeu(uid: string, montant: number) {
    if (montant <= 0) return;
    const p = portes.get(uid);
    if (p) {
      mouvement(uid, p, montant);
      notifier(uid, 'casino_solde', p.solde);
    } else void comptes.mouvementCasino(uid, montant).catch((e) => console.error('Casino : versement perdu :', e));
  }

  /**
   * Chaque mise et chaque gain des jeux passe ici : totaux et statistiques par jeu (profil), XP et niveaux (avec leur
   * bonus), scores des défis. Une mise rendue (annulée avant d'être jouée) arrive en négatif.
   */
  function suivre(uid: string, jeu: JeuCasino, misee: number, gagnee: number) {
    const p = portes.get(uid);
    if (p) {
      // Grand Hôtel : les mises et gains de la semaine (Ristourne du lundi).
      rafraichirSalon(uid, p);
      p.salonJ.pertes = { ...p.salonJ.pertes, mise: Math.max(0, p.salonJ.pertes.mise + misee), gain: p.salonJ.pertes.gain + Math.max(0, gagnee) };
      p.salonAEcrire = true;
      const avant = niveauDe(p);
      p.mise = Math.max(0, p.mise + misee);
      p.gagne = Math.max(0, p.gagne + gagnee);
      const s = p.jeux[jeu] ?? { mise: 0, gain: 0 };
      p.jeux[jeu] = { mise: Math.max(0, s.mise + misee), gain: Math.max(0, s.gain + gagnee) };
      const a = p.activite ?? (p.activite = { mise: {}, gain: {} });
      if (misee) a.mise[jeu] = (a.mise[jeu] ?? 0) + misee;
      if (gagnee) a.gain[jeu] = (a.gain[jeu] ?? 0) + gagnee;
      // Le jeu à l'affiche : ses mises comptent double pour l'XP (une mise rendue est retirée aussi), et ses gains
      // reçoivent 10 % de bonus, jusqu'au plafond du créneau.
      const aff = jeuALaffiche(horloge());
      if (aff?.jeu === jeu) {
        if (misee) {
          const extra = misee > 0 ? misee * (XP_AFFICHE - 1) : Math.max(misee * (XP_AFFICHE - 1), -p.bonusXp);
          p.bonusXp += extra;
          a.bonusXp = (a.bonusXp ?? 0) + extra;
        }
        if (gagnee > 0) {
          if (p.affiche.debut !== aff.debut) p.affiche = { debut: aff.debut, bonus: 0 };
          const bonus = Math.min(PLAFOND_BONUS_AFFICHE - p.affiche.bonus, Math.floor(gagnee * BONUS_AFFICHE));
          if (bonus > 0) {
            p.affiche.bonus += bonus;
            mouvement(uid, p, bonus);
            notifier(uid, 'casino_affiche', { jeu, bonus, total: p.affiche.bonus, debut: aff.debut });
          }
        }
      }
      // Les gains comptent aussi pour l'XP (la moitié de ce qui est gagné, en plus des mises).
      if (gagnee > 0) {
        const extra = Math.floor(gagnee * XP_DES_GAINS);
        p.bonusXp += extra;
        a.bonusXp = (a.bonusXp ?? 0) + extra;
      }
      // Happy hour (11 h – 12 h et 21 h – 22 h à Paris) : les mises comptent double pour l'XP (une mise rendue est retirée aussi).
      if (misee && happyHour(horloge()).enCours) {
        const extra = misee > 0 ? misee : Math.max(misee, -p.bonusXp);
        p.bonusXp += extra;
        a.bonusXp = (a.bonusXp ?? 0) + extra;
      }
      // Grande ouverture de The Baron's Wheel, ou Grand Départ du week-end : ses mises comptent double pour l'XP (une seule fois si elle est aussi à l'affiche).
      if (jeu === 'baronWheel' && aff?.jeu !== jeu && misee) {
        const fo = finOuvertureBW();
        if ((fo !== null && fo > horloge()) || evenementsBW(horloge()).some((e) => e.type === 'depart')) {
          const extra = misee > 0 ? misee * (XP_AFFICHE - 1) : Math.max(misee * (XP_AFFICHE - 1), -p.bonusXp);
          p.bonusXp += extra;
          a.bonusXp = (a.bonusXp ?? 0) + extra;
        }
      }
      planifier(uid, p);
      const apres = niveauDe(p);
      if (apres > p.niveauPaye) monterNiveau(uid, p, apres);
      if (apres !== avant) majRiche(uid, p);
      // Contrats du salon et album : une mise placée, un gain versé (une mise rendue ne compte pas).
      if (misee > 0) {
        cercles.noterMise(uid, misee);
        p.dernieresMises[jeu] = misee;
        noterContrat(uid, p, { type: 'mise', jeu, montant: misee });
      }
      if (gagnee > 0) noterContrat(uid, p, { type: 'gain', jeu, montant: gagnee, derniereMise: p.dernieresMises[jeu] ?? 0 });
    }
    defis.noter(uid, jeu, gagnee - misee);
    if (p) noterTournoi(uid, p, jeu, misee, gagnee);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Tournois éclair (shared/tournoi.ts) : 15 minutes, tous les jeux, en multiples de la mise

  interface JoueurTournoi extends EtatTournoi {
    nom: string;
    avatar: number;
    score: number;
    /**
     * Le score montré au classement : il ne rattrape le vrai qu'à la mise suivante du joueur (son animation est finie)
     * ou après DELAI_SCORE_VISIBLE sans nouvelle mise. Sans ça, le classement annonçait un gros coup (ou un bonus)
     * pendant que les rouleaux tournaient encore.
     */
    visible: number;
    atteintVisible: number;
  }
  const DELAI_SCORE_VISIBLE = 75_000;
  const tournoi: { creneau: CreneauTournoi; joueurs: Map<string, JoueurTournoi>; mises: number } = { creneau: tournoiA(horloge()), joueurs: new Map(), mises: 0 };
  /** Le dernier tournoi fini : son podium, et ce que chacun y a gagné. */
  let tournoiFini: { index: number; regle: CreneauTournoi['regle']; podium: LigneTournoi[]; gains: Map<string, { gain: number; rubis: number; rang: number }> } | null = null;
  const BOT = 'bot:';

  /** Le tournoi a changé de créneau : on clôt l'ancien (podium payé), on ouvre le nouveau. */
  function tournoiCourant(t: number) {
    const c = tournoiA(t);
    if (c.index !== tournoi.creneau.index) {
      cloreTournoi();
      tournoi.creneau = c;
      tournoi.joueurs = new Map();
      tournoi.mises = 0;
    }
    return tournoi.creneau;
  }

  function noterTournoi(uid: string, p: Porte, jeu: JeuCasino, misee: number, gagnee: number) {
    const t = horloge();
    tournoiCourant(t);
    let e = tournoi.joueurs.get(uid);
    if (misee > 0) {
      if (!e) tournoi.joueurs.set(uid, (e = { ...etatTournoiVide(), nom: p.nom, avatar: p.avatar, score: 0, visible: 0, atteintVisible: 0 }));
      // Une nouvelle mise : le coup d'avant est fini d'afficher, son score peut paraître.
      e.visible = e.score;
      e.atteintVisible = e.atteint;
      tournoi.mises += misee;
      noterMiseTournoi(e, jeu, misee, t, miseMaxNiveau(niveauDe(p)) / 1000);
    }
    if (e && gagnee > 0 && noterGainTournoi(e, jeu, gagnee)) {
      const score = scoreTournoi(tournoi.creneau.regle, e.coups, e.meilleureSerie);
      if (score !== e.score) {
        e.score = score;
        e.atteint = t;
      }
    }
  }

  /** Le classement complet à l'instant t : joueurs et bots, du meilleur au moins bon (à égalité, le premier arrivé). */
  function classementTournoi(t: number, reel = false): { id: string; nom: string; avatar: number; score: number; atteint: number }[] {
    const c = tournoi.creneau;
    const l = [...tournoi.joueurs.entries()].map(([id, e]) => {
      const montre = reel || t - e.atteint > DELAI_SCORE_VISIBLE;
      return { id, nom: e.nom, avatar: e.avatar, score: montre ? e.score : e.visible, atteint: (montre ? e.atteint : e.atteintVisible) || t };
    });
    if (options.botsTournoi) {
      const ecoule = Math.min(TOURNOI.duree, t - c.debut);
      const n = Math.max(0, TOURNOI.remplissage - l.length);
      for (const b of botsDuTournoi(c.index, PROFILS_FICTIFS.length).slice(0, n)) {
        if (b.arrivee * 60_000 > ecoule) continue;
        const prof = PROFILS_FICTIFS[b.ordre];
        const s = scoreBot(c.index, c.regle, b, ecoule);
        l.push({ id: BOT + prof.id, nom: prof.nom, avatar: prof.avatar, score: s.score, atteint: c.debut + s.atteint });
      }
    }
    return l.sort((a, b) => b.score - a.score || a.atteint - b.atteint);
  }

  /** La fin d'un tournoi : le podium se partage la cagnotte (5 podiums payés par jour au plus) et des rubis. */
  function cloreTournoi() {
    const c = tournoi.creneau;
    const classement = classementTournoi(c.fin, true).filter((x) => x.score > 0);
    const cagnotte = cagnotteTournoi(tournoi.mises, c.grand);
    const gains = new Map<string, { gain: number; rubis: number; rang: number }>();
    const jour = jourParis(c.fin - 1);
    classement.slice(0, 3).forEach((x, rang) => {
      if (x.id.startsWith(BOT)) return;
      const p = portes.get(x.id);
      const payes = p?.salonJ.tournois?.jour === jour ? p.salonJ.tournois.payes : 0;
      if (p && payes >= TOURNOI.payesJour) return void gains.set(x.id, { gain: 0, rubis: 0, rang: rang + 1 });
      const gain = Math.round(cagnotte * TOURNOI.repartition[rang]);
      verserHorsJeu(x.id, gain);
      let rubis = 0;
      if (p) {
        p.salonJ.tournois = { jour, payes: payes + 1 };
        rubis = Math.min(TOURNOI.rubisPodium, RUBIS_MAX - p.salonJ.rubis);
        p.salonJ.rubis += Math.max(0, rubis);
        p.salonAEcrire = true;
        planifier(x.id, p);
      }
      gains.set(x.id, { gain, rubis: Math.max(0, rubis), rang: rang + 1 });
      if (rang === 0) annoncer({ nom: x.nom, jeu: 'tournoi', gain });
    });
    for (const [uid] of tournoi.joueurs) {
      if (gains.has(uid)) continue;
      const rang = classement.findIndex((x) => x.id === uid);
      if (rang >= 0) gains.set(uid, { gain: 0, rubis: 0, rang: rang + 1 });
    }
    tournoiFini = { index: c.index, regle: c.regle, podium: classement.slice(0, 3).map((x, i) => ({ rang: i + 1, nom: x.nom, avatar: x.avatar, score: x.score })), gains };
    // Ceux qui ont joué voient tout de suite le résultat.
    for (const uid of gains.keys()) for (const sid of presents.get(uid) ?? []) io.to(sid).emit('casino_tournoi', vueTournoi(uid, horloge(), true));
  }

  function vueTournoi(uid: string, t: number, sansClore = false, calcule?: ReturnType<typeof classementTournoi>): VueTournoi {
    const c = sansClore ? tournoiA(t) : tournoiCourant(t);
    const l = c.index === tournoi.creneau.index ? (calcule ?? classementTournoi(t)) : [];
    const ligne = (x: (typeof l)[number], i: number): LigneTournoi => ({ rang: i + 1, nom: x.nom, avatar: x.avatar, score: x.score, ...(x.id === uid ? { moi: true } : {}) });
    const i = l.findIndex((x) => x.id === uid);
    const s = tournoiA(c.fin);
    const g = tournoiFini?.gains.get(uid);
    return {
      index: c.index,
      debut: c.debut,
      fin: c.fin,
      regle: c.regle,
      grand: c.grand,
      cagnotte: cagnotteTournoi(c.index === tournoi.creneau.index ? tournoi.mises : 0, c.grand),
      top: l.slice(0, 10).map(ligne),
      moi: i >= 0 ? ligne(l[i], i) : null,
      participants: l.length,
      suivant: { regle: s.regle, grand: s.grand },
      dernier: tournoiFini ? { index: tournoiFini.index, regle: tournoiFini.regle, podium: tournoiFini.podium, gain: g?.gain ?? 0, rubis: g?.rubis ?? 0, rang: g?.rang ?? null } : null,
    };
  }

  // Toutes les 3 secondes, chaque joueur du salon reçoit le tournoi (son rang, le top 10) ; le changement de créneau
  // clôt le tournoi fini.
  const minuterieTournoi = setInterval(() => {
    const t = horloge();
    tournoiCourant(t);
    // Le classement est calculé une fois pour tout le salon (les bots sont rejoués depuis leur graine).
    let l: ReturnType<typeof classementTournoi> | undefined;
    for (const [uid, sids] of presents) {
      if (!sids.size || !portes.has(uid)) continue;
      const v = vueTournoi(uid, t, false, (l ??= classementTournoi(t)));
      for (const sid of sids) io.to(sid).emit('casino_tournoi', v);
    }
  }, 3000);

  // -------------------------------------------------------------------------------------------------------------
  // Grand Hôtel du Baron : contrats, album et rubis (shared/contrats.ts)

  /** Nouveau jour, nouvelle semaine : de nouveaux contrats. */
  function rafraichirSalon(uid: string, p: Porte) {
    const t = horloge();
    const semaine = semaineDe(t).cle;
    // Nouvelle semaine : la Ristourne du Baron (carte noire) rend une part des pertes de la semaine passée.
    if (p.salonJ.pertes.semaine !== semaine) {
      const { semaine: avant, mise, gain } = p.salonJ.pertes;
      p.salonJ.pertes = { semaine, mise: 0, gain: 0 };
      p.salonAEcrire = true;
      const montant = avant ? ristourne(niveauDe(p), mise, gain) : 0;
      if (montant > 0) {
        mouvement(uid, p, montant);
        const a: AnnonceHotel = { type: 'ristourne', montant };
        notifier(uid, 'casino_hotel', a);
      }
      planifier(uid, p);
    }
    // Le Carnet du Baron : nouvelle saison, nouveau jour (plafond des points de jeu), nouvelle semaine (défis).
    if (rafraichirPasse(p.salonJ.passe, jourParis(t), semaine, () => tirerDefis(hasardGraine(`passe|${uid}|${semaine}`), niveauDe(p), (j) => ouvertPour(p, j)))) p.salonAEcrire = true;
    if (rafraichirContrats(p.salonJ, uid, jourParis(t), semaine, niveauDe(p), (j) => ouvertPour(p, j))) {
      p.salonAEcrire = true;
      planifier(uid, p);
    }
  }

  /** Un événement des jeux : les contrats avancent, et ce qu'ils rapportent est versé. */
  function noterContrat(uid: string, p: Porte, ev: EvenementJeu) {
    rafraichirSalon(uid, p);
    const r = noterEvenement(p.salonJ, ev, niveauDe(p));
    verserContrats(uid, p, r);
    // Le Carnet du Baron : ses défis de la semaine avancent aussi.
    const avant = palierAtteint(p.salonJ.passe.points);
    const finis = noterDefisPasse(p.salonJ.passe, ev);
    if (finis.length) notifier(uid, 'casino_passe_points', { defis: finis.map((d) => ({ id: d.id, cible: d.cible })), palier: palierAtteint(p.salonJ.passe.points), avant });
    // La progression a pu bouger sans récompense : elle part avec la prochaine écriture (regroupée).
    p.salonAEcrire = true;
    planifier(uid, p);
  }

  /** Verse les rubis, les dollars et les morceaux d'album gagnés, et prévient le téléphone. */
  function verserContrats(uid: string, p: Porte, r: RecompensesContrats) {
    if (!r.contrats.length && !r.morceaux.length && !r.paliers.length && !r.rubis && !r.dollars) return;
    const e = p.salonJ;
    // Le Carnet du Baron : chaque contrat rempli (et les trois du jour) donne des points de prestige.
    noterContratsPasse(e.passe, r);
    const rubisAvant = e.rubis;
    const annonce: AnnonceContrats = { contrats: r.contrats, tous: r.tous, rubis: 0, dollars: r.dollars, morceaux: [], paliers: r.paliers };
    e.rubis = Math.min(RUBIS_MAX, e.rubis + r.rubis);
    for (const jeu of r.morceaux) {
      // Une page (ou l'album) complétée ajoute ses rubis ; l'album déjà complet donne un rubis à la place du morceau.
      const m = collerMorceau(e, jeu, (n) => randomInt(Math.max(1, n)));
      if (m) annonce.morceaux.push(m);
      else e.rubis = Math.min(RUBIS_MAX, e.rubis + 1);
    }
    annonce.rubis = e.rubis - rubisAvant;
    if (r.dollars > 0) mouvement(uid, p, r.dollars);
    p.salonAEcrire = true;
    planifier(uid, p);
    notifier(uid, 'casino_contrats', annonce);
  }

  /** Un événement nommé (bonus de la machine, jackpot, défi gagné) pour les contrats d'un joueur présent. */
  function evenementContrat(uid: string, nom: 'bonusMachine' | 'jackpot' | 'defiGagne') {
    const p = portes.get(uid);
    if (p) noterContrat(uid, p, { type: 'evenement', nom });
  }

  function vueContrats(uid: string, p: Porte): VueContrats {
    rafraichirSalon(uid, p);
    const t = horloge();
    const e = p.salonJ;
    return {
      rubis: e.rubis,
      jour: e.contrats.liste,
      tous: e.contrats.tous,
      changeDispo: !e.contrats.change && e.contrats.liste.some((c) => !c.fait),
      grosCoups: e.contrats.grosCoups,
      finJour: lendemainParis(t),
      finSemaine: semaineDe(t).fin,
      album: e.album,
      albumComplet: e.albumComplet,
      depannage: p.solde < SEUIL_DEPANNAGE && e.depannage !== jourParis(t),
      depannageRubis: e.rubis >= PRIX_DEPANNAGE,
      groom: p.solde < SEUIL_DEPANNAGE ? vueGroom(p, t) : null,
      pubs: pubsRestantes(e.pubs, jourParis(t)),
      jaugeCF: partJauge(e.jaugeCF),
      wagonsWG: e.wagonsWG,
      dollarsDepannage: dollarsDepannage(niveauDe(p)),
      objets: objetsDifferents(e.collection),
      cadres: e.cadres,
      cadreChoisi: e.cadreChoisi,
      tenues: e.tenues,
      tenue: e.tenue,
      missions: e.missions,
      trophees: e.trophees,
      gagnes: e.gagnes,
      passe: { palier: palierAtteint(e.passe.points), points: e.passe.points, aReclamer: aReclamer(e.passe), prestige: e.passe.prestige },
      pieces: { piles: pilesPretes(e.pieces, t), montant: pilesPretes(e.pieces, t) * montantPile(niveauDe(p)), prochaine: prochainePile(e.pieces, t) },
    };
  }

  // -------------------------------------------------------------------------------------------------------------
  // Le Carnet du Baron (shared/passe.ts)

  /** Une mise : ses points de prestige (plafond du jour, double au jeu à l'affiche). */
  function misePasse(uid: string, p: Porte, jeu: JeuCasino, montant: number) {
    const e = p.salonJ.passe;
    rafraichirSalon(uid, p);
    const avant = palierAtteint(e.points);
    if (!noterMisePasse(e, montant, miseMaxNiveau(niveauDe(p)), jeuALaffiche(horloge())?.jeu === jeu)) return;
    p.salonAEcrire = true;
    const apres = palierAtteint(e.points);
    if (apres > avant) notifier(uid, 'casino_passe_points', { defis: [], palier: apres, avant });
  }

  function vuePasse(uid: string, p: Porte): VuePasse {
    rafraichirSalon(uid, p);
    const t = horloge();
    const e = p.salonJ.passe;
    const s = saisonPasse(jourParis(t));
    const n = niveauDe(p);
    const [an, mois, jour] = s.fin.split('-').map(Number);
    return {
      saison: s,
      fin: minuitParis(an, mois, jour),
      points: e.points,
      palier: palierAtteint(e.points),
      prestige: e.prestige,
      libre: e.libre,
      prestigeReclames: e.prestigeReclames,
      bonus: e.bonus,
      bonusDisponibles: bonusDisponibles(e.points),
      jeuJour: e.jeuJour,
      defis: e.defis,
      aReclamer: aReclamer(e),
      piste: Array.from({ length: PALIERS_PASSE }, (_, i) => ({ libre: recompensePalier(i + 1, 'libre', s, n), prestige: recompensePalier(i + 1, 'prestige', s, n) })),
      rubis: p.salonJ.rubis,
    };
  }

  /** Verse ce que le carnet donne (les coffres sont ouverts ici). */
  function verserPasse(uid: string, p: Porte, objets: ObjetPasse[]) {
    const e = p.salonJ;
    const d = deballer(objets, niveauDe(p));
    e.rubis = Math.min(RUBIS_MAX, e.rubis + d.rubis);
    for (let i = 0; i < d.morceaux; i++) if (!collerMorceau(e, null, (n) => randomInt(Math.max(1, n)))) e.rubis = Math.min(RUBIS_MAX, e.rubis + 1);
    if (d.boosts) e.boostMachine = Math.max(horloge(), e.boostMachine) + d.boosts * 60_000;
    for (const c of d.cadres) if (!e.cadres.includes(c)) e.cadres = [...e.cadres, c];
    for (const n of d.tenues) if (!e.tenues.includes(n)) e.tenues = [...e.tenues, n];
    if (d.dollars > 0) mouvement(uid, p, d.dollars);
    p.salonAEcrire = true;
    planifier(uid, p);
    return d;
  }

  /** Le Groom : parties restantes aujourd'hui, heure de la prochaine, pourboire d'une partie parfaite. */
  function vueGroom(p: Porte, t: number) {
    const g = p.salonJ.groom;
    const jouees = g && g.jour === jourParis(t) ? g.parties : 0;
    return { restantes: Math.max(0, GROOM.partiesJour - jouees), prochaine: g ? g.dernier + GROOM.pause : 0, gainMax: Math.round(dollarsDepannage(niveauDe(p)) * GROOM.part) };
  }

  /** Nouvelle tenue portée : le personnage change partout au salon. */
  function changerAvatarSalon(uid: string, p: Porte) {
    p.avatar = avatarCasino(p.avatarCompte, p.salonJ);
    p.salonAEcrire = true;
    planifier(uid, p);
    majRiche(uid, p);
    cercles.majJoueur(uid, p.nom, p.avatar);
    if (valeurCollection(p.salonJ.collection) > 0) majCollection(uid, p.nom, p.avatar, p.salonJ);
  }

  /** Les étapes de la visite guidée : la roulette du salon (déjà tournée un jour), un tour de machine, une manche de l'Express. */
  const etapesPremiersPas = (p: Porte) => ({ roue: !!p.roue, machine: (p.jeux.machine?.mise ?? 0) > 0, express: (p.jeux.baronWheel?.mise ?? 0) > 0 });

  function vueHotel(uid: string, p: Porte): VueHotel {
    rafraichirSalon(uid, p);
    const t = horloge();
    const niveau = niveauDe(p);
    const jour = jourSemaineParis(t);
    const pris = p.salonJ.semaineBaron.pris;
    return {
      niveau,
      carte: carteMembre(niveau).id,
      semaine: { jour, pris, cadeau: pris.includes(jour) ? null : cadeauSemaine(jour, niveau, pris), coffreComplet: [0, 1, 2, 3, 4, 5].every((j) => pris.includes(j)) },
      happyHour: happyHour(t),
      champagne: etageOuvert(niveau, 'penthouse') && p.salonJ.champagne !== jourParis(t) ? champagnePenthouse(niveau) : null,
      joues: (Object.keys(p.jeux) as JeuCasino[]).filter((j) => (p.jeux[j]?.mise ?? 0) > 0),
      sfJoue: p.salonJ.debutSF.tours > 0,
      gpJoue: p.salonJ.grandPrix.tours > 0,
      ...(!p.salonJ.premiersPas && niveau < NIVEAU_MAX_PREMIERS_PAS ? { premiersPas: etapesPremiersPas(p) } : {}),
    };
  }

  /** Une manche jouée au Baron Express ou au Bal : les missions avancent ; la dernière donne le trophée du jeu. */
  function mission(uid: string, m: MancheMission) {
    const p = portes.get(uid);
    if (!p) return;
    const r = avancerMissions(p.salonJ, m);
    const avatar = avatarGagne(p.salonJ.tenues, m);
    if (avatar !== null) p.salonJ.tenues = [...p.salonJ.tenues, avatar];
    if (!r.finies.length && !r.trophee && avatar === null) return;
    p.salonAEcrire = true;
    planifier(uid, p);
    notifier(uid, 'casino_mission', { finies: r.finies.map((x) => x.id), trophee: r.trophee, avatar });
  }

  /** Nouveau niveau : les bonus des niveaux franchis (chacun versé une seule fois), et la fête sur le téléphone. */
  function monterNiveau(uid: string, p: Porte, niveau: number) {
    const avant = p.niveauPaye;
    let bonus = 0;
    for (let n = avant + 1; n <= niveau; n++) bonus += bonusNiveauCasino(n);
    p.niveauPaye = niveau;
    p.niveauAEcrire = true;
    if (bonus) mouvement(uid, p, bonus);
    noterJournal(uid, { t: horloge(), type: 'niveau', niveau, montant: bonus });
    notifier(uid, 'casino_niveau', { niveau, avant, bonus });
  }

  function mouvement(uid: string, p: Porte, delta: number) {
    p.solde = Math.min(SOLDE_MAX, Math.max(0, p.solde + delta));
    p.enAttente += delta;
    majRiche(uid, p);
    sauverSalon();
    planifier(uid, p);
  }

  // Le porte-monnaie, vu par les tables de blackjack.
  const banque: BanqueCasino = {
    solde: (uid) => portes.get(uid)?.solde ?? 0,
    debiter: (uid, montant) => {
      const p = portes.get(uid);
      if (!p || montant <= 0 || p.solde < montant) return false;
      mouvement(uid, p, -montant);
      return true;
    },
    crediter: (uid, montant) => {
      if (!(montant > 0)) return;
      const p = portes.get(uid);
      if (!p) return void comptes.mouvementCasino(uid, montant, montant).catch((e) => console.error('Casino : gain perdu :', e));
      mouvement(uid, p, montant);
      p.record = Math.max(p.record, montant);
    },
    rembourser: (uid, montant) => {
      if (!(montant > 0)) return;
      const p = portes.get(uid);
      if (!p) return void comptes.mouvementCasino(uid, montant).catch((e) => console.error('Casino : remboursement perdu :', e));
      mouvement(uid, p, montant);
    },
    joueur: (uid) => {
      const p = portes.get(uid);
      return p ? { nom: p.nom, avatar: p.avatar } : null;
    },
  };
  /** Le porte-monnaie vu par un jeu : chaque mise, gain et remboursement y est suivi (XP, statistiques, défis). */
  /** Le jeu est-il ouvert pour ce joueur (son niveau, ou un jeu auquel il a déjà misé) ? */
  const ouvertPour = (p: Porte, jeu: JeuNiveau) =>
    jeuOuvert(niveauDe(p), jeu, jeu === 'contrebande' ? p.salonJ.debutSF.tours > 0 : jeu === 'grandprix' ? p.salonJ.grandPrix.tours > 0 : jeu !== 'bal' && jeu !== 'eclair' && (p.jeux[jeu]?.mise ?? 0) > 0);
  const banqueDe = (jeu: JeuCasino, acces: JeuNiveau = jeu): BanqueCasino => ({
    solde: banque.solde,
    joueur: banque.joueur,
    debiter: (uid, montant) => {
      // Grand Hôtel : pas de mise dans un jeu dont l'étage n'est pas encore ouvert au joueur.
      const p = portes.get(uid);
      if (p && !ouvertPour(p, acces)) return false;
      // Les mises se débloquent avec le niveau (PALIERS_MISES) : une mise (un jeton) plus haute est refusée.
      if (p && montant > miseMaxNiveau(niveauDe(p))) {
        notifier(uid, 'casino_mise_niveau', { texte: texteMiseRefusee(montant) });
        return false;
      }
      if (!banque.debiter(uid, montant)) return false;
      suivre(uid, jeu, montant, 0);
      if (p) misePasse(uid, p, jeu, montant);
      return true;
    },
    crediter: (uid, montant) => {
      if (!(montant > 0)) return;
      if (!portes.has(uid)) {
        // Joueur parti (sans porte-monnaie en mémoire) : gain et statistiques écrits ensemble.
        void comptes.mouvementCasino(uid, montant, montant, { activite: { mise: {}, gain: { [jeu]: montant } } }).catch((e) => console.error('Casino : gain perdu :', e));
        return defis.noter(uid, jeu, montant);
      }
      banque.crediter(uid, montant);
      suivre(uid, jeu, 0, montant);
    },
    rembourser: (uid, montant) => {
      if (!(montant > 0)) return;
      banque.rembourser(uid, montant);
      suivre(uid, jeu, -montant, 0);
    },
  });
  const defis = creerDefis({
    horloge,
    prelever: (uid, montant) => {
      const p = portes.get(uid);
      if (!p || montant <= 0 || p.solde < montant) return false;
      mouvement(uid, p, -montant);
      return true;
    },
    verser: verserHorsJeu,
    resultat: (uid, adversaire, r, montant) => {
      noterJournal(uid, { t: horloge(), type: 'defi', nom: adversaire, resultat: r, montant }, { gagnes: r === 'gagne' ? 1 : 0, perdus: r === 'perdu' ? 1 : 0, nuls: r === 'nul' ? 1 : 0 });
      if (r === 'gagne') evenementContrat(uid, 'defiGagne');
    },
    sontAmis: (a, b) => !!portes.get(a)?.amis.includes(b),
    notifier: (uid, d) => notifier(uid, 'casino_defi', d),
    annoncer: (a) => annoncer(a),
    sauver: () => sauverSalon(),
    echelle: options.echelleDefis,
  });
  /** Les tables VIP : réservées aux membres du Penthouse. */
  const vipAutorise = (uid: string) => {
    const p = portes.get(uid);
    return !!p && etageOuvert(niveauDe(p), 'penthouse');
  };
  const tables = creerTablesBlackjack({ io, banque: banqueDe('blackjack'), horloge, delais: options.delaisTables, sabot: options.sabotBlackjack, vipAutorise });
  const roulettes = creerTablesRoulette({ io, banque: banqueDe('roulette'), horloge, delais: options.delaisRoulette, tirage: options.tirageRoulette, annoncer: (a) => annoncer(a), vipAutorise });
  // Le poker : la cave sort du solde sans être une mise ; chaque main finie compte sa mise et son gain (XP, tournois).
  const poker = creerTablesPoker({
    io,
    horloge,
    delais: options.delaisPoker,
    banque: {
      solde: banque.solde,
      joueur: banque.joueur,
      ouvert: (uid) => {
        const p = portes.get(uid);
        return !!p && ouvertPour(p, 'poker');
      },
      miseMax: (uid) => {
        const p = portes.get(uid);
        return p ? miseMaxNiveau(niveauDe(p)) : 0;
      },
      prendre: (uid, montant) => {
        const p = portes.get(uid);
        if (p && !ouvertPour(p, 'poker')) return false;
        return banque.debiter(uid, montant);
      },
      rendre: (uid, montant) => banque.rembourser(uid, montant),
      noterMain: (uid, mise, gain) => {
        if (mise > 0) suivre(uid, 'poker', mise, 0);
        if (gain > 0) {
          suivre(uid, 'poker', 0, gain);
          const p = portes.get(uid);
          if (p) p.record = Math.max(p.record, gain);
        }
      },
    },
  });
  const coffres = creerCoffres({ banque: banqueDe('coffres'), hasard: options.hasardCoffres, placer: options.placerBadgesCoffres, annoncer: (a) => annoncer(a) });
  /** Deux joueurs sont-ils amis du casino ? (les jeux en direct ne montrent que les mises des amis) */
  const amis = (moi: string, autre: string) => !!portes.get(moi)?.amis.includes(autre);
  const show = creerShowFolleNuit({ io, banque: banqueDe('folleNuit'), amis, horloge, hasard: options.hasardFolleNuit, delais: options.delaisFolleNuit, tirage: options.tirageFolleNuit, annoncer: (a) => annoncer(a) });
  const couronne = creerVolCouronne({ io, banque: banqueDe('couronne'), amis, horloge, delais: options.delaisCouronne, k: options.kCouronne, tirage: options.tirageCouronne, annoncer: (a) => annoncer(a) });
  const course = creerCourse({ io, banque: banqueDe('course'), amis, horloge, delais: options.delaisCourse, arrivee: options.arriveeCourse, annoncer: (a) => annoncer(a) });
  /** La grande ouverture de The Baron's Wheel : elle dure autant que son cadeau (ouvert à la mise en ligne). */
  const finOuvertureBW = (): number | null => {
    if (options.ouvertureBaronWheel) return options.ouvertureBaronWheel();
    if (!cadeaux.some((c) => c.id === CADEAU_OUVERTURE_BW)) return null;
    const debut = ouvertures[CADEAU_OUVERTURE_BW];
    return debut === undefined ? null : debut + DUREE_OUVERTURE_BW;
  };
  // Le grand spectacle : les premières manches dont les mises ferment entre SPECTACLE_BW.debut et .fin, une par une.
  const casesDe = (c: CaseBW) => ROUE_BW.flatMap((x, i) => (x === c ? [i] : []));
  const spectacle: { suivante: number; enCours: (typeof SPECTACLE_BW.manches)[number] | null; tirage: (typeof SPECTACLE_BW.manches)[number] | null } = { suivante: 0, enCours: null, tirage: null };
  const roueBW = creerBaronWheel({
    io,
    banque: banqueDe('baronWheel'),
    amis,
    mission: (uid, m) => mission(uid, { jeu: 'express', ...m }),
    horloge,
    delais: options.delaisBaronWheel,
    multiplicateurs: () => {
      const t = horloge();
      const m = SPECTACLE_BW.manches[spectacle.suivante];
      // (jamais dans les tests : ils règlent leurs délais)
      if (m && !options.delaisBaronWheel && !options.multiplicateursBaronWheel && t >= SPECTACLE_BW.debut && t < SPECTACLE_BW.fin) {
        spectacle.enCours = m;
        // (sans multiplicateur imposé, le Top Slot tire au hasard)
        if (m.x !== undefined) return casesDe(m.c).map((i) => ({ i, x: m.x as number }));
      }
      return options.multiplicateursBaronWheel?.();
    },
    arret: () => {
      const m = spectacle.enCours;
      if (m) {
        spectacle.enCours = null;
        spectacle.suivante++;
        spectacle.tirage = m;
        return casesDe(m.c)[0];
      }
      return options.arretBaronWheel?.();
    },
    tirage: (c) => {
      const m = spectacle.tirage;
      spectacle.tirage = null;
      if (!m || c !== m.c || c !== 'chaudiere' || m.explosion === undefined) return undefined;
      return { type: 'chaudiere', explosion: m.explosion };
    },
    ouverture: finOuvertureBW,
    annoncer: (a) => annoncer(a),
  });
  // Le Bal du Grand Hôtel : la roue du bal (même banque que le Baron Express, ses mises comptent pour la roue).
  const roueBal = creerBalWheel({
    io,
    banque: banqueDe('baronWheel', 'bal'),
    amis,
    mission: (uid, m) => mission(uid, { jeu: 'bal', ...m }),
    horloge,
    ...(options.delaisBaronWheel ? { delais: { mises: 2_000, tour: 1_000, resultat: 1_000 }, delaisBonus: options.delaisBaronWheel } : {}),
    annoncer: (a) => annoncer(a),
  });
  // La Roulette Éclair : en direct, la caisse et l'XP de la roulette, ouverte au niveau 50.
  const eclair = creerEclair({
    io,
    banque: banqueDe('roulette', 'eclair'),
    ouvert: (uid) => {
      const p = portes.get(uid);
      return !!p && ouvertPour(p, 'eclair');
    },
    niveau: NIVEAUX_JEUX.eclair,
    amis,
    horloge,
    ...(options.delaisEclair ? { delais: options.delaisEclair } : {}),
    annoncer: (a) => annoncer(a),
  });
  // Le Sic Bo du Baron : en direct, ouvert au niveau 15.
  const sicbo = creerSicBo({
    io,
    banque: banqueDe('sicbo'),
    ouvert: (uid) => {
      const p = portes.get(uid);
      return !!p && ouvertPour(p, 'sicbo');
    },
    niveau: NIVEAUX_JEUX.sicbo,
    amis,
    horloge,
    ...(options.delaisSicBo ? { delais: options.delaisSicBo } : {}),
    annoncer: (a) => annoncer(a),
  });
  // Le Duel du Baron : en direct, ouvert dès le départ.
  const duel = creerDuel({
    io,
    banque: banqueDe('duel'),
    ouvert: (uid) => {
      const p = portes.get(uid);
      return !!p && ouvertPour(p, 'duel');
    },
    niveau: NIVEAUX_JEUX.duel,
    amis,
    horloge,
    ...(options.delaisDuel ? { delais: options.delaisDuel } : {}),
    annoncer: (a) => annoncer(a),
  });
  // -------------------------------------------------------------------------------------------------------------
  // Salle des ventes et Bureau du Baron (shared/ventes.ts, server/ventesCasino.ts)

  /** La plus belle collection : la fiche d'un joueur (retirée s'il n'a plus rien). */
  function majCollection(uid: string, nom: string, avatar: number, e: { collection: Parameters<typeof valeurCollection>[0]; cadres: string[]; cadreChoisi?: string | null }) {
    const valeur = valeurCollection(e.collection);
    if (valeur <= 0) return void collections.delete(uid);
    collections.set(uid, { uid, nom, avatar, valeur, objets: objetsDifferents(e.collection), cadre: cadreSpecial(e.cadres, e.cadreChoisi) });
    sauverSalon();
  }
  /** Le Bureau d'un joueur d'ambiance : ses objets de départ, et ceux gagnés aux enchères. */
  const collectionFigurant = (uid: string) => {
    const f = FIGURANTS.find((x) => x.uid === uid);
    return f ? fusionnerCollections(collectionBaseFigurant(f), gainsFigurants.get(uid)) : {};
  };
  const classementCollections = () =>
    [
      ...collections.values(),
      ...(FIGURANTS_ACTIFS
        ? FIGURANTS.map((f) => {
            const c = collectionFigurant(f.uid);
            return { uid: f.uid, nom: f.nom, avatar: f.avatar, valeur: valeurCollection(c), objets: objetsDifferents(c), cadre: null };
          }).filter((x) => x.valeur > 0)
        : []),
    ]
      .sort((a, b) => b.valeur - a.valeur)
      .slice(0, 10);

  const ventes = creerVentes({
    horloge,
    jour: jourParis,
    fin: lendemainParis,
    debiter: (uid, monnaie, montant) => {
      // Un joueur d'ambiance paie de sa fortune fabriquée (rien à débiter).
      if (estFigurant(uid)) return monnaie === 'dollars';
      const p = portes.get(uid);
      if (!p || montant <= 0) return false;
      if (monnaie === 'dollars') {
        if (p.solde < montant) return false;
        mouvement(uid, p, -montant);
        return true;
      }
      if (p.salonJ.rubis < montant) return false;
      p.salonJ.rubis -= montant;
      p.salonAEcrire = true;
      planifier(uid, p);
      return true;
    },
    rendre: (uid, monnaie, montant, lot, par) => {
      if (estFigurant(uid)) return;
      if (monnaie === 'dollars') verserHorsJeu(uid, montant);
      else {
        const p = portes.get(uid);
        if (p) {
          p.salonJ.rubis = Math.min(RUBIS_MAX, p.salonJ.rubis + montant);
          p.salonAEcrire = true;
          planifier(uid, p);
        } else void comptes.mouvementCasino(uid, 0, undefined, { salonDelta: { rubis: montant } }).catch((e) => console.error('Salle des ventes : rubis non rendus :', e));
      }
      const a: AnnonceVente = { type: 'surenchere', objet: lot.objet, par, monnaie, rendu: montant };
      notifier(uid, 'casino_vente', a);
    },
    attribuer: (uid, lot: Lot, valeur) => {
      if (estFigurant(uid)) {
        gainsFigurants.set(uid, fusionnerCollections(gainsFigurants.get(uid) ?? {}, { [lot.objet]: { n: 1, valeur } }));
        sauverSalon();
        return;
      }
      const p = portes.get(uid);
      const montant = lot.meilleure?.montant ?? 0;
      if (p) {
        const { complete } = ajouterObjet(p.salonJ, lot.objet, valeur);
        p.salonAEcrire = true;
        planifier(uid, p);
        majCollection(uid, p.nom, p.avatar, p.salonJ);
        const a: AnnonceVente = { type: 'gagne', objet: lot.objet, montant, monnaie: lot.monnaie, complete };
        notifier(uid, 'casino_vente', a);
      } else
        void comptes
          .mouvementCasino(uid, 0, undefined, { salonDelta: { objets: [{ id: lot.objet, valeur }] } })
          .then((s) => s?.casino && majCollection(uid, s.nom, s.avatar, normaliserEtatSalon(s.casino.salon)))
          .catch((e) => console.error('Salle des ventes : objet non remis :', e));
    },
    diffuser: (v) => io.to(SALLE).emit('casino_ventes', v),
    sauver: () => sauverSalon(),
  });

  // Les joueurs d'ambiance enchérissent de temps en temps sur les lots en dollars (jamais sur le lot en rubis, et
  // jamais dans la dernière demi-heure), jusqu'au plafond qu'ils s'accordent.
  const minuterieEncheres = setInterval(() => {
    if (!FIGURANTS_ACTIFS) return;
    const t = horloge();
    if (lendemainParis(t) - t < 30 * 60_000) return;
    const v = ventes.vue();
    v.lots.forEach((lot, index) => {
      if (lot.monnaie !== 'dollars') return;
      const enTete = lot.meilleure?.uid;
      if (Math.random() > (enTete && estFigurant(enTete) ? 0.04 : 0.15)) return;
      const candidats = FIGURANTS.filter((f) => f.uid !== enTete).map((f) => ({ f, plafond: plafondFigurant(f, lot.prixDepart, jourParis(t), lot.objet, t) }));
      const ok = candidats.filter((c): c is { f: (typeof FIGURANTS)[number]; plafond: number } => c.plafond !== null && c.plafond >= lot.minimum);
      if (!ok.length) return;
      const { f } = ok[Math.floor(Math.random() * ok.length)];
      ventes.encherir({ uid: f.uid, nom: f.nom, avatar: f.avatar }, index, lot.minimum);
    });
  }, 150_000);
  minuterieEncheres.unref?.();

  // -------------------------------------------------------------------------------------------------------------
  // Les Cercles (shared/cercles.ts, server/cerclesCasino.ts) et la Bourse de 1929 (shared/bourse.ts, server/bourseCasino.ts)

  const cercles = creerCercles({
    horloge,
    semaine: (t) => semaineDe(t),
    lire: () => comptes.lireParametre('cercles').then((b) => (b as { liste?: unknown } | null)?.liste),
    ecrire: (liste) => comptes.ecrireParametre('cercles', { liste }),
    payerRubis: (uid, n) => {
      const p = portes.get(uid);
      if (!p || p.salonJ.rubis < n) return false;
      p.salonJ.rubis -= n;
      p.salonAEcrire = true;
      planifier(uid, p);
      return true;
    },
    verser: verserHorsJeu,
    notifier,
    delaiEcriture,
  });
  const bourse = creerBourse({
    horloge,
    jour: jourParis,
    lire: () => comptes.lireParametre('bourse'),
    ecrire: (e) => comptes.ecrireParametre('bourse', e as unknown as Record<string, unknown>),
    diffuser: (cours, nouvelle, prochaine) => io.to(SALLE).emit('casino_bourse_seance', { cours, nouvelle, prochaine }),
  });
  const vueBourse = (p: Porte): VueBourse => {
    const e = bourse.etat();
    return { cours: e.cours, ouverture: e.ouverture, historique: e.historique, nouvelles: e.nouvelles, prochaine: bourse.prochaine(), portefeuille: p.salonJ.portefeuille };
  };

  const tickets = creerTickets({ banque: banqueDe('tickets'), horloge, annoncer: (a) => annoncer(a) });
  const toits = creerToits({ banque: banqueDe('toits'), hasard: options.hasardToits, annoncer: (a) => annoncer(a) });
  const keno = creerKeno({
    banque: banqueDe('keno'),
    ouvert: (uid) => {
      const p = portes.get(uid);
      return !!p && ouvertPour(p, 'keno');
    },
    niveau: NIVEAUX_JEUX_KENO,
    annoncer: (a) => annoncer(a),
    hasard: options.hasardKeno,
    horloge,
    jackpot: {
      valeur: () => Math.floor(jackpotKeno),
      ajouter: (m) => {
        jackpotKeno += m;
        diffuserJackpotKeno();
        sauverSalon();
      },
      prendre: (mise) => {
        const part = partJackpotKeno(jackpotKeno, mise);
        jackpotKeno = Math.max(JACKPOT_KENO_DEPART, jackpotKeno - part);
        diffuserJackpotKeno(true);
        sauverSalon();
        return part;
      },
    },
  });
  function diffuserJackpotKeno(force = false) {
    const t = horloge();
    if (!force && t - dernierJackpotKenoDiffuse < 2000) return;
    dernierJackpotKenoDiffuse = t;
    io.to(SALLE).emit('casino_jackpot_keno', Math.floor(jackpotKeno));
  }
  // The Smuggler's Fortune : une machine à sous (elle compte comme les autres machines pour l'XP, les niveaux et les contrats).
  /** L'avancée de chaque joueur dans l'événement de la Contrebandière (en mémoire : il ne dure que 20 min). */
  const evenementJoueurs = new Map<string, { tours: number; braquage: boolean; foreuse: boolean }>();
  const contrebande = creerContrebande({
    // Elle s'ouvre au niveau 15 (ou pour qui y a déjà joué).
    banque: banqueDe('machine', 'contrebande'),
    annoncer: (a) => annoncer(a),
    vue: (uid) => vue(uid),
    chance: (uid) => {
      const p = portes.get(uid);
      return p ? chanceMachine(p, 'sf', horloge()) : 1;
    },
    evenement: (uid, nom) => evenementContrat(uid, nom),
    codeTest: options.codeTestCasino ?? null,
    // Les 20 premiers tours de chaque joueur : le Braquage du port et la Foreuse, chacun à un tour tiré au hasard
    // (s'il ne tombe pas de lui-même avant).
    debutant: {
      avant: (uid) => {
        const ev = evenementSF(uid);
        return { ...(ev?.braquage ? { braquage: 3 } : {}), ...(ev?.foreuse ? { foreuse: 3 } : {}), ...debutAvantSF(uid) };
      },
      apres: (uid, r) => {
        const e = evenementJoueurs.get(uid);
        if (e && dansEvenementSF()) {
          e.tours++;
          if (r.braquage) e.braquage = true;
          if (r.foreuse) e.foreuse = true;
        }
        debutApresSF(uid, r);
      },
    },
    hasard: options.hasardContrebande,
    entier: options.entierContrebande,
    horloge,
  });

  // Le Grand Prix de Monaco 1929 : une machine à sous du niveau 30 (elle compte comme les autres machines pour l'XP,
  // les niveaux et les contrats). Les drapeaux à damier de chaque joueur sont gardés avec ses données du salon.
  const grandPrix = creerGrandPrix({
    banque: banqueDe('machine', 'grandprix'),
    annoncer: (a) => annoncer(a),
    vue: (uid) => vue(uid),
    chance: (uid) => {
      const p = portes.get(uid);
      return p ? chanceMachine(p, 'gp', horloge()) : 1;
    },
    evenement: (uid, nom) => evenementContrat(uid, nom),
    codeTest: options.codeTestCasino ?? null,
    drapeaux: {
      lire: (uid) => portes.get(uid)?.salonJ.grandPrix.drapeaux ?? 0,
      ecrire: (uid, n) => {
        const p = portes.get(uid);
        if (!p) return;
        p.salonJ.grandPrix.tours++;
        p.salonJ.grandPrix.drapeaux = n;
        p.salonAEcrire = true;
      },
    },
    // Les 50 premiers tours de chaque joueur : tous les bonus, chacun à un tour tiré au hasard (s'il ne vient pas avant).
    debutant: {
      avant: (uid) => {
        const p = portes.get(uid);
        if (!p) return {};
        const g = p.salonJ.grandPrix;
        const f = forcerDebutGP(g.tours, g.debut, (n) => randomInt(n));
        p.salonAEcrire = true;
        return f;
      },
      apres: (uid, r) => {
        const p = portes.get(uid);
        if (p) noterDebutGP(p.salonJ.grandPrix.debut, r);
      },
    },
    hasard: options.hasardGrandPrix,
    horloge,
  });

  function dansEvenementSF(): boolean {
    const t = horloge();
    return t >= EVENEMENT_SF.debut && t < EVENEMENT_SF.fin;
  }
  /** Ce que l'événement offre au prochain tour du joueur (null : hors de la fenêtre). */
  function evenementSF(uid: string): { braquage: boolean; foreuse: boolean } | null {
    if (!dansEvenementSF()) return null;
    let e = evenementJoueurs.get(uid);
    if (!e) evenementJoueurs.set(uid, (e = { tours: 0, braquage: false, foreuse: false }));
    const n = e.tours + 1;
    return { braquage: !e.braquage && n >= EVENEMENT_SF.braquage, foreuse: !e.foreuse && n >= EVENEMENT_SF.foreuse };
  }

  function debutAvantSF(uid: string) {
    {
        const p = portes.get(uid);
        if (!p) return {};
        const d = p.salonJ.debutSF;
        if (d.tours >= TOURS_DEBUT_SF) return {};
        if (d.tours === 0 && d.braquage === 0 && d.foreuse === 0) {
          d.braquage = 2 + randomInt(TOURS_DEBUT_SF - 2);
          do d.foreuse = 2 + randomInt(TOURS_DEBUT_SF - 2);
          while (d.foreuse === d.braquage);
        }
        const n = d.tours + 1;
        // Le dernier tour offert rattrape un bonus pas encore venu.
        const du = (x: number) => x > 0 && (x <= n || n >= TOURS_DEBUT_SF);
        return { ...(du(d.braquage) ? { braquage: 3 } : {}), ...(du(d.foreuse) ? { foreuse: 3 } : {}) };
    }
  }
  function debutApresSF(uid: string, r: { braquage?: unknown; foreuse?: unknown }) {
    {
        const p = portes.get(uid);
        if (!p) return;
        const d = p.salonJ.debutSF;
        if (d.tours >= TOURS_DEBUT_SF) return;
        d.tours++;
        if (r.braquage) d.braquage = -1;
        if (r.foreuse) d.foreuse = -1;
        p.salonAEcrire = true;
    }
  }
  const chute = creerChute({ banque: banqueDe('chute'), horloge, hasard: options.hasardChute, chemin: options.cheminChute, delaiAnnonce: options.delaiAnnonceChute, annoncer: (a) => annoncer(a) });

  function vue(uid: string): VueCasino {
    const p = portes.get(uid);
    const t = horloge();
    // Les plus riches : les vrais joueurs, et les figurants du lancement (server/figurants.ts).
    const figurants: [string, { nom: string; avatar: number; solde: number; niveau?: number }][] = FIGURANTS_ACTIFS ? FIGURANTS.map((f) => [f.uid, { nom: f.nom, avatar: f.avatar, solde: soldeFigurant(f, t), niveau: niveauFigurant(f) }]) : [];
    const liste: RicheSalon[] = [...riches.entries(), ...figurants]
      .sort(([, a], [, b]) => b.solde - a.solde)
      .slice(0, 10)
      .map(([u, r]) => ({ uid: u, nom: r.nom, avatar: r.avatar, solde: r.solde, ...(r.niveau ? { niveau: r.niveau } : {}), ...(u === uid ? { moi: true as const } : {}) }));
    return {
      nom: p?.nom ?? '',
      avatar: p?.avatar ?? 1,
      avatarCompte: p?.avatarCompte ?? 1,
      solde: p?.solde ?? 0,
      boostMachine: p && p.salonJ.boostMachine > t ? p.salonJ.boostMachine : null,
      roueProchaine: p?.roue === jourParis(t) ? lendemainParis(t) : null,
      grosLot,
      toursGratuits: p?.toursGratuits ?? 0,
      miseGratuite: p?.miseGratuite ?? 0,
      bonus: p?.bonus[0] ? vueBonus(p.bonus[0]) : null,
      riches: liste,
      tables: tables.resume(),
      tablesRoulette: roulettes.resume(),
      tablesPoker: poker.resume(),
      folleNuit: show.resume(),
      coffres: { enCours: coffres.enCours(uid) },
      toits: { enCours: toits.enCours(uid) },
      keno: { jackpot: Math.floor(jackpotKeno) },
      couronne: couronne.resume(),
      course: course.resume(),
      baronWheel: roueBW.resume(),
      balWheel: roueBal.resume(),
      eclair: eclair.resume(),
      sicbo: sicbo.resume(),
      duel: duel.resume(),
      ...(p ? { profil: { ...progressionCasino(p.mise + p.bonusXp), demandes: p.recues.length, invitations: defis.invitations(uid), defi: defis.enCours(uid) } } : {}),
      ...(p ? { contrats: vueContrats(uid, p) } : {}),
      ventes: ventes.vue(),
      ...(p ? { hotel: vueHotel(uid, p) } : {}),
      ...(() => {
        const a = jeuALaffiche(t);
        return a ? { affiche: { ...a, bonus: p && p.affiche.debut === a.debut ? p.affiche.bonus : 0 } } : {};
      })(),
      nuits: p ? { gratuits: p.nuits.gratuits, miseGratuite: p.nuits.miseGratuite, collantes: p.nuits.collantes } : { gratuits: 0, miseGratuite: 0, collantes: null },
      cadeau: (() => {
        const c = p ? cadeauDisponible(cadeaux, ouvertures, p.cadeaux, t) : null;
        return c ? { montant: c.cadeau.montant, ...(c.cadeau.rubis ? { rubis: c.cadeau.rubis } : {}), fin: c.fin } : null;
      })(),
    };
  }

  /** Le bonus vu par le téléphone : seuls les coffres déjà ouverts montrent leur contenu. */
  function vueBonus(b: BonusMachine): VueBonusMachine {
    if (b.type === 'roue') return { type: 'roue', mise: b.mise };
    const e = b.etat;
    return { type: 'casse', mise: b.mise, ouverts: e.contenus.map((c, i) => (e.ouverts[i] ? c : null)), coups: e.coups, butin: e.butin, multiplicateur: e.multiplicateur };
  }

  /** Gros lot du salon : la part qui revient à cette mise, puis le pot repart (jamais sous son montant de départ). */
  function prendreGrosLot(mise: number): number {
    const part = partGrosLot(grosLot, mise);
    grosLot = Math.max(GROS_LOT_DEPART, grosLot - part);
    diffuserGrosLot(true);
    return part;
  }

  function annoncer(a: AnnonceCasino) {
    io.to(SALLE).emit('casino_annonce', a);
  }
  function diffuserGrosLot(force = false) {
    const t = horloge();
    if (!force && t - dernierGrosLotDiffuse < 2000) return;
    dernierGrosLotDiffuse = t;
    io.to(SALLE).emit('casino_gros_lot', grosLot);
  }

  /** Branche les événements du casino sur le téléphone d'un joueur. */
  function brancher(socket: Socket, ctx: { identite: () => Identite | null; L: (fr: string, en: string) => string }) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    /** Le compte connecté, s'il a le badge Créateur ; sinon la réponse « Introuvable. » est déjà envoyée. */
    const acces = async (rappel: unknown): Promise<Identite | null> => {
      const id = ctx.identite();
      if (!id || !(await estCreateur(id.uid))) {
        repondre(rappel, INTROUVABLE);
        return null;
      }
      return id;
    };
    /** lancees : le compteur d'écritures au moment où le compte a été relu (recalage seulement s'il n'a pas bougé). */
    const porteDe = (id: Identite, stats: StatsCompte, lancees?: number): Porte => {
      let p = portes.get(id.uid);
      if (!p) {
        const c = stats.casino;
        const mise = c?.mise ?? 0;
        p = {
          depuis: c?.depuis ?? horloge(),
          mise,
          bonusXp: c?.bonusXp ?? 0,
          affiche: { debut: 0, bonus: 0 },
          gagne: c?.gagne ?? 0,
          jeux: { ...(c?.jeux ?? {}) },
          plusGrosGain: c?.plusGrosGain ?? 0,
          niveauPaye: Math.max(c?.niveauPaye ?? 1, 1),
          amis: [...(c?.amis ?? [])],
          recues: [...(c?.demandesRecues ?? [])],
          envoyees: [...(c?.demandesEnvoyees ?? [])],
          envois: c?.envois ? { ...c.envois } : { jour: '', total: 0 },
          journal: [...(c?.journal ?? [])],
          defisBilan: c?.defis ? { ...c.defis } : { gagnes: 0, perdus: 0, nuls: 0 },
          activite: null,
          journalAjouts: [],
          defisAjouts: null,
          salonJ: normaliserEtatSalon(c?.salon),
          salonAEcrire: false,
          dernieresMises: {},
          niveauAEcrire: false,
          envoisAEcrire: false,
          ecrituresLancees: 0,
          ecrituresEnVol: 0,
          nom: stats.nom || id.nom || '',
          avatar: stats.avatar,
          avatarCompte: stats.avatar,
          solde: stats.casino?.solde ?? 0,
          enAttente: 0,
          record: 0,
          roue: stats.casino?.roue,
          cadeaux: stats.casino?.cadeaux ?? [],
          toursGratuits: 0,
          miseGratuite: 0,
          nuits: etatNuitsVide(),
          bonus: [],
          minuterie: null,
          ecriture: Promise.resolve(),
          occupe: false,
          dernierTour: 0,
        };
        portes.set(id.uid, p);
      }
      p.nom = stats.nom || p.nom;
      p.avatar = stats.avatar;
      // Rien n'attend d'être écrit : le porte-monnaie se recale sur le compte (au cas où un autre serveur, le temps
      // d'une mise à jour du site, ou un versement hors salon l'aurait changé).
      const c = stats.casino;
      const calme = lancees === p.ecrituresLancees && !p.ecrituresEnVol && !p.occupe;
      if (c && calme && !p.enAttente && !p.record && !p.activite && !p.journalAjouts.length && !p.defisAjouts && !p.niveauAEcrire && !p.envoisAEcrire && !p.salonAEcrire) {
        p.salonJ = normaliserEtatSalon(c.salon);
        p.solde = c.solde;
        p.mise = c.mise ?? 0;
        p.bonusXp = c.bonusXp ?? 0;
        p.gagne = c.gagne ?? 0;
        p.jeux = { ...(c.jeux ?? {}) };
        p.plusGrosGain = c.plusGrosGain ?? 0;
        p.niveauPaye = Math.max(c.niveauPaye ?? 1, 1);
        p.journal = [...(c.journal ?? [])];
        p.defisBilan = c.defis ? { ...c.defis } : { gagnes: 0, perdus: 0, nuls: 0 };
        p.envois = c.envois ? { ...c.envois } : { jour: '', total: 0 };
        p.roue = c.roue;
        p.cadeaux = c.cadeaux ?? [];
      }
      // Le Tailleur : au salon, on porte sa tenue (si on en a choisi une) à la place du personnage du compte.
      p.avatarCompte = stats.avatar;
      p.avatar = avatarCasino(stats.avatar, p.salonJ);
      if (valeurCollection(p.salonJ.collection) > 0) majCollection(id.uid, p.nom, p.avatar, p.salonJ);
      cercles.majJoueur(id.uid, p.nom, p.avatar);
      p.amis = [...(c?.amis ?? p.amis)];
      p.recues = [...(c?.demandesRecues ?? p.recues)];
      p.envoyees = [...(c?.demandesEnvoyees ?? p.envoyees)];
      majRiche(id.uid, p);
      return p;
    };
    /** Le compte de ce téléphone, une fois entré au salon (présence, notifications). */
    let monUid: string | null = null;
    const partir = () => {
      if (!monUid) return;
      const set = presents.get(monUid);
      set?.delete(socket.id);
      if (!set?.size) {
        presents.delete(monUid);
        positions.delete(monUid);
      } else if (positions.get(monUid)?.sid === socket.id) positions.set(monUid, { ecran: 'salon', sid: [...set][0] });
      monUid = null;
    };
    let dans = false;
    tables.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    roulettes.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    poker.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    show.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    coffres.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    couronne.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    chute.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    tickets.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    toits.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    keno.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    contrebande.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    grandPrix.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    course.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    roueBW.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    roueBal.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    eclair.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    sicbo.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });
    duel.brancher(socket, { acces, enSalon: (uid) => dans && portes.has(uid), L });

    socket.on('casino_entrer', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      try {
        await chargement;
        // Ce qui attend part d'abord : le compte relu juste après est à jour.
        if (portes.has(id.uid)) await ecrire(id.uid);
        const lancees = portes.get(id.uid)?.ecrituresLancees;
        const stats = await comptes.entrerCasino(id.uid);
        if (!stats) return repondre(rappel, INTROUVABLE);
        const p = porteDe(id, stats, lancees);
        // Cadeau de bienvenue : une fois par compte (un invité le recevra en créant le sien).
        let bienvenue = null;
        if (!id.uid.startsWith('invite-') && !p.salonJ.bienvenue) {
          p.salonJ.bienvenue = true;
          p.salonJ.rubis = Math.min(RUBIS_MAX, p.salonJ.rubis + CADEAU_COMPTE.rubis);
          mouvement(id.uid, p, CADEAU_COMPTE.dollars);
          p.salonAEcrire = true;
          planifier(id.uid, p);
          bienvenue = CADEAU_COMPTE;
        }
        sauverSalon();
        void socket.join(SALLE);
        dans = true;
        if (monUid && monUid !== id.uid) partir();
        monUid = id.uid;
        presents.set(id.uid, (presents.get(id.uid) ?? new Set()).add(socket.id));
        if (!positions.has(id.uid)) positions.set(id.uid, { ecran: 'salon', sid: socket.id });
        repondre(rappel, { ok: true, casino: vue(id.uid), ...(bienvenue ? { bienvenue } : {}) });
      } catch (e) {
        console.error('Casino : entrée impossible :', e);
        repondre(rappel, { ok: false, erreur: L('Le salon est indisponible pour le moment.', 'The lounge is unavailable right now.') });
      }
    });

    socket.on('casino_quitter', async (_data: unknown, rappel?: Rappel) => {
      const id = ctx.identite();
      tables.sortir(socket.id);
      roulettes.sortir(socket.id);
      poker.sortir(socket.id);
      show.sortir(socket.id);
      couronne.sortir(socket.id);
      course.sortir(socket.id);
      roueBW.sortir(socket.id);
      roueBal.sortir(socket.id);
      eclair.sortir(socket.id);
      sicbo.sortir(socket.id);
      duel.sortir(socket.id);
      void socket.leave(SALLE);
      dans = false;
      partir();
      if (id) await ecrire(id.uid);
      repondre(rappel, { ok: true });
    });

    socket.on('casino_vue', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      if (!portes.has(id.uid)) return repondre(rappel, INTROUVABLE);
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });

    // Cadeau du Baron : une somme à récupérer une seule fois, jusqu'à la date prévue.
    socket.on('casino_cadeau', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      // Le cadeau récupéré : celui que le salon montre (ouvert, pas encore pris, qui se termine le plus tôt).
      const dispo = cadeauDisponible(cadeaux, ouvertures, p.cadeaux, horloge());
      if (!dispo) return repondre(rappel, { ok: false, erreur: L('Le cadeau n’est plus disponible.', 'The gift is no longer available.'), casino: vue(id.uid) });
      const cadeau = dispo.cadeau;
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      p.occupe = true;
      try {
        await ecrire(id.uid);
        const r = await comptes.recupererCadeauCasino(id.uid, cadeau.id, cadeau.montant);
        if (r === null) return repondre(rappel, INTROUVABLE);
        if (r === 'deja') {
          if (!p.cadeaux.includes(cadeau.id)) p.cadeaux.push(cadeau.id);
          return repondre(rappel, { ok: false, erreur: L('Tu as déjà récupéré ce cadeau.', 'You have already claimed this gift.'), casino: vue(id.uid) });
        }
        p.solde = r.casino?.solde ?? p.solde + cadeau.montant;
        p.cadeaux = r.casino?.cadeaux ?? [...p.cadeaux, cadeau.id];
        // Les rubis du cadeau : dans le portefeuille du salon (gardé avec l'état du joueur).
        if (cadeau.rubis) {
          p.salonJ.rubis = Math.min(RUBIS_MAX, p.salonJ.rubis + cadeau.rubis);
          p.salonAEcrire = true;
          planifier(id.uid, p);
        }
        majRiche(id.uid, p);
        sauverSalon();
        repondre(rappel, { ok: true, cadeau: cadeau.montant, rubis: cadeau.rubis ?? 0, casino: vue(id.uid) });
      } catch (e) {
        console.error('Casino : cadeau impossible :', e);
        repondre(rappel, { ok: false, erreur: L('Le cadeau est indisponible pour le moment, réessaie plus tard.', 'The gift is unavailable right now, try again later.') });
      } finally {
        p.occupe = false;
      }
    });

    socket.on('casino_roue', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      p.occupe = true;
      try {
        await ecrire(id.uid); // le solde de Firestore est à jour avant la transaction de la roue
        const tirage = tirageRoue() % CASES_ROUE_SALON.length;
        const r = await comptes.tournerRoueSalon(id.uid, jourParis(horloge()), tirage, carteMembre(niveauDe(p)).roue);
        if (r === null) return repondre(rappel, INTROUVABLE);
        if (r === 'deja') return repondre(rappel, { ok: false, erreur: L('Tu as déjà tourné la roulette du salon aujourd’hui : reviens demain !', 'You have already spun the lounge wheel today: come back tomorrow!') });
        p.solde = r.stats.casino?.solde ?? p.solde + r.gain;
        p.roue = r.stats.casino?.roue;
        majRiche(id.uid, p);
        sauverSalon();
        if (r.gain >= GROS_GAIN_ROUE) annoncer({ nom: p.nom, jeu: 'roue', gain: r.gain });
        repondre(rappel, { ok: true, roue: { case: tirage, gain: r.gain }, casino: vue(id.uid) });
      } catch (e) {
        console.error('Casino : roulette du salon impossible :', e);
        repondre(rappel, { ok: false, erreur: L('La roulette est indisponible pour le moment, réessaie plus tard.', 'The wheel is unavailable right now, try again later.') });
      } finally {
        p.occupe = false;
      }
    });

    socket.on('casino_machine', async (data: { mise?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const t = horloge();
      if (p.occupe || t - p.dernierTour < ECART_TOURS_MS) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      // Bonus en attente : on renvoie l'état du salon, pour que le téléphone rouvre le bonus.
      if (p.bonus.length) return repondre(rappel, { ok: false, erreur: L('Termine d’abord ton bonus.', 'Finish your bonus first.'), casino: vue(id.uid) });
      const gratuit = p.toursGratuits > 0;
      const mise = gratuit ? p.miseGratuite : Number(data?.mise);
      if (!ouvertPour(p, 'machine')) return repondre(rappel, { ok: false, erreur: L(ETAGE_FERME[0], ETAGE_FERME[1]) });
      if (!gratuit && !MISES_MACHINE.includes(mise)) return repondre(rappel, { ok: false, erreur: L('Mise impossible.', 'Invalid bet.') });
      if (!gratuit && mise > miseMaxNiveau(niveauDe(p))) return repondre(rappel, { ok: false, erreur: L(...texteMiseRefusee(mise)) });
      if (!gratuit && p.solde < mise) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant pour cette mise.', 'Not enough money for this bet.') });
      p.occupe = true;
      p.dernierTour = t;
      try {
        if (!gratuit) {
          mouvement(id.uid, p, -mise);
          suivre(id.uid, 'machine', mise, 0);
          grosLot += Math.round(mise * PART_GROS_LOT);
        } else {
          p.toursGratuits -= 1;
        }
        const r = tirerMachine(hasardMachine, mise, gratuit);
        let gain = r.gain;
        let gainGrosLot = 0;
        if (r.grosLot) {
          gainGrosLot = prendreGrosLot(mise);
          gain += gainGrosLot;
        } else diffuserGrosLot();
        if (gain > 0) {
          mouvement(id.uid, p, gain);
          p.record = Math.max(p.record, gain);
          suivre(id.uid, 'machine', 0, gain);
        }
        // Bonus : le Casse du coffre (3 Coffres), puis la Roue du Baron (Couronne sur le premier et le dernier rouleau).
        if (r.casse) p.bonus.push({ type: 'casse', mise, etat: nouveauCasse(hasardCasse) });
        if (r.roue) p.bonus.push({ type: 'roue', mise });
        // Free games : 3 jetons ou plus, à la mise de ce tour (pendant des tours gratuits, ils s'ajoutent).
        if (r.freeGames) {
          p.toursGratuits = Math.min(TOURS_GRATUITS_MAX, p.toursGratuits + r.freeGames);
          p.miseGratuite = mise;
        }
        if (!p.toursGratuits && !p.bonus.length) p.miseGratuite = 0;
        if (gainGrosLot) annoncer({ nom: p.nom, jeu: 'machine', gain, grosLot: true });
        else if (gain >= MULTIPLE_GROS_GAIN * mise) annoncer({ nom: p.nom, jeu: 'machine', gain });
        if (r.casse || r.roue || r.freeGames) evenementContrat(id.uid, 'bonusMachine');
        if (gainGrosLot) evenementContrat(id.uid, 'jackpot');
        sauverSalon();
        repondre(rappel, { ok: true, machine: { ...r, gain, gainGrosLot, gratuit, mise }, casino: vue(id.uid) });
      } finally {
        p.occupe = false;
      }
    });

    // The Conductor's Gold : un tour, wagons et bonus du Contrôleur compris, tiré d'un coup ; le téléphone le rejoue.
    socket.on('casino_wagon', async (data: { mise?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const t = horloge();
      if (p.occupe || t - p.dernierTour < ECART_TOURS_MS) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const mise = Number(data?.mise);
      if (!ouvertPour(p, 'machine')) return repondre(rappel, { ok: false, erreur: L(ETAGE_FERME[0], ETAGE_FERME[1]) });
      if (!MISES_WG.includes(mise)) return repondre(rappel, { ok: false, erreur: L('Mise impossible.', 'Invalid bet.') });
      if (mise > miseMaxNiveau(niveauDe(p))) return repondre(rappel, { ok: false, erreur: L(...texteMiseRefusee(mise)) });
      if (p.solde < mise) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant pour cette mise.', 'Not enough money for this bet.') });
      p.occupe = true;
      p.dernierTour = t;
      try {
        mouvement(id.uid, p, -mise);
        suivre(id.uid, 'machine', mise, 0);
        // Les wagons de cette mise (gardés avec le salon du joueur) : les pierres du tour les remplissent.
        // Le premier tour d'un joueur sur la machine lui offre le bonus du Contrôleur (une seule fois).
        // (et les bonus offerts : BONUS_OFFERTS)
        const cadeauWG = bonusOffertDispo(p.salonJ.bonusOfferts, 'wg', t);
        const offert = !!cadeauWG;
        // La chance des nouveaux joueurs : jusqu'à 3 tirages (niveau < 15) ou 2 (niveau < 100) ; le premier qui fait une
        // combinaison ou un bonus est gardé (plus de combinaisons et de bonus, pas un gain assuré).
        // Les 20 premiers tours : les trois wagons (free games, Contrôleur, jackpots) tombent chacun à leur tour.
        const debutWG = debutAvant(p, 'wg') as WagonWG[];
        const r: TourWG = meilleurTirage(
          chanceMachine(p, 'wg', t),
          () => jouerWG(mise, () => randomInt(1_000_000_000) / 1_000_000_000, p.salonJ.wagonsWG[String(mise)] ?? JAUGES_VIDES, { bonus: offert, wagons: debutWG }),
          (x) => x.voies.length > 0 || !!x.bonus || !!x.gratuits || !!x.choix,
        );
        debutApres(p, 'wg', r.explosent);
        if (offert) {
          p.salonJ.bonusOffertWG = true;
          if (cadeauWG) p.salonJ.bonusOfferts.push(cadeauWG);
          p.salonAEcrire = true;
        }
        const apres = r.jauges.apres;
        if (apres.some((x) => x > 0)) p.salonJ.wagonsWG[String(mise)] = apres;
        else delete p.salonJ.wagonsWG[String(mise)];
        if (r.pierres.length) p.salonAEcrire = true;
        if (r.gain > 0) {
          mouvement(id.uid, p, r.gain);
          p.record = Math.max(p.record, r.gain);
          suivre(id.uid, 'machine', 0, r.gain);
        }
        if (r.bonus || r.gratuits || r.choix) evenementContrat(id.uid, 'bonusMachine');
        if (r.bonus?.etapes.some((e) => e.encaisse.jackpots.some((j) => j === 'major' || j === 'grand')) || (r.choix && r.choix.jackpot !== 'mini' && r.choix.jackpot !== 'minor')) evenementContrat(id.uid, 'jackpot');
        if (r.gain >= MULTIPLE_GROS_GAIN * mise) {
          const nom = p.nom;
          // Annoncé aux autres après l'animation (rouleaux, wagons, le bonus tour par tour, l'annonce du gain).
          setTimeout(() => annoncer({ nom, jeu: 'wagon', gain: r.gain }), 7000 + (r.bonus ? 12000 + r.bonus.etapes.length * 7000 : 0) + (r.gratuits ? 26000 : 0) + (r.choix ? 14000 : 0)).unref?.();
        }
        if (p.salonAEcrire) planifier(id.uid, p);
        sauverSalon();
        repondre(rappel, { ok: true, wagon: { ...r, mise }, casino: vue(id.uid) });
      } catch (e) {
        // Jamais de tour muet : on répond toujours (et la trace aide à corriger).
        console.error('casino_wagon', e);
        repondre(rappel, { ok: false, erreur: L('La machine a eu un hoquet, réessaie.', 'The machine hiccuped, try again.'), casino: vue(id.uid) });
      } finally {
        p.occupe = false;
      }
    });

    // The Golden Heist (la Chambre forte) : un tour, bonus compris, tiré d'un coup ; le téléphone le rejoue.
    socket.on('casino_cf', async (data: { mise?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const t = horloge();
      if (p.occupe || t - p.dernierTour < ECART_TOURS_MS) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const mise = Number(data?.mise);
      if (!ouvertPour(p, 'machine')) return repondre(rappel, { ok: false, erreur: L(ETAGE_FERME[0], ETAGE_FERME[1]) });
      if (!MISES_CF.includes(mise)) return repondre(rappel, { ok: false, erreur: L('Mise impossible.', 'Invalid bet.') });
      if (mise > miseMaxNiveau(niveauDe(p))) return repondre(rappel, { ok: false, erreur: L(...texteMiseRefusee(mise)) });
      if (p.solde < mise) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant pour cette mise.', 'Not enough money for this bet.') });
      p.occupe = true;
      p.dernierTour = t;
      try {
        mouvement(id.uid, p, -mise);
        suivre(id.uid, 'machine', mise, 0);
        // La chance du débutant (secrète : rien n'en est dit au joueur) : ses 20 premières minutes de jeu sur la machine.
        const d = p.salonJ.debutantCF;
        const debutant = d.joue < DUREE_DEBUTANT_CF;
        if (debutant) {
          d.joue = Math.min(DUREE_DEBUTANT_CF, d.joue + (d.dernier ? tempsDebutantCF(t - d.dernier) : 0));
          d.dernier = t;
          p.salonAEcrire = true;
        }
        // Un bonus offert (BONUS_OFFERTS) : la Chambre forte s'ouvre à ce tour (un boost immense : 6 pièces ou plus).
        const cadeauCF = bonusOffertDispo(p.salonJ.bonusOfferts, 'cf', t);
        if (cadeauCF) {
          p.salonJ.bonusOfferts.push(cadeauCF);
          p.salonAEcrire = true;
        }
        // (la chance du débutant d'avant est remplacée par la chance des nouveaux joueurs, selon le niveau)
        // Les 20 premiers tours : la Chambre forte s'ouvre à un tour tiré au hasard.
        const debutCF = debutAvant(p, 'cf').length > 0;
        const r: TourCF = meilleurTirage(
          chanceMachine(p, 'cf', t),
          () => jouerCF(mise, () => randomInt(1_000_000_000) / 1_000_000_000, cadeauCF || debutCF ? 1e9 : 1, p.salonJ.jaugeCF),
          (x) => x.voies.length > 0 || !!x.collecte || !!x.bonus || x.jauge.pleine,
        );
        debutApres(p, 'cf', r.bonus ? ['chambre'] : []);
        // La jauge du coffre (gardée avec le salon du joueur ; son seuil ne part jamais au téléphone).
        const etat = r.jauge.etat;
        delete r.jauge.etat;
        if (etat && (etat.n !== p.salonJ.jaugeCF.n || etat.seuil !== p.salonJ.jaugeCF.seuil)) {
          p.salonJ.jaugeCF = etat;
          p.salonAEcrire = true;
        }
        if (r.gain > 0) {
          mouvement(id.uid, p, r.gain);
          p.record = Math.max(p.record, r.gain);
          suivre(id.uid, 'machine', 0, r.gain);
        }
        if (r.bonus) {
          evenementContrat(id.uid, 'bonusMachine');
          if (r.bonus.grand || r.bonus.etapes.some((e) => e.evenements.some((x) => x.type === 'jackpot' && (x.jackpot === 'majeur' || x.jackpot === 'maxi')))) evenementContrat(id.uid, 'jackpot');
        }
        if (r.gain >= MULTIPLE_GROS_GAIN * mise) {
          const nom = p.nom;
          // Annoncé aux autres après l'animation (rouleaux, ouverture du coffre, la Chambre forte relance par relance, l'annonce
          // du gain). Le joueur lui-même ne reçoit pas sa propre annonce.
          setTimeout(() => annoncer({ nom, jeu: 'machine', gain: r.gain }), 9000 + (r.bonus ? 22000 + r.bonus.etapes.length * 2000 : 0)).unref?.();
        }
        if (p.salonAEcrire) planifier(id.uid, p);
        sauverSalon();
        repondre(rappel, { ok: true, cf: { ...r, mise }, casino: vue(id.uid) });
      } catch (e) {
        console.error('casino_cf', e);
        repondre(rappel, { ok: false, erreur: L('La machine a eu un hoquet, réessaie.', 'The machine hiccuped, try again.'), casino: vue(id.uid) });
      } finally {
        p.occupe = false;
      }
    });

    // Les Nuits du Baron : un tour (free games et rouleaux figés gardés par le serveur).
    socket.on('casino_nuits', async (data: { mise?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const t = horloge();
      if (p.occupe || t - p.dernierTour < ECART_TOURS_MS) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const e = p.nuits;
      const gratuit = e.gratuits > 0;
      // Pendant une descente de police, la mise reste celle du tour où elle a commencé.
      const mise = gratuit ? e.miseGratuite : (e.collantes?.mise ?? Number(data?.mise));
      if (!ouvertPour(p, 'nuits')) return repondre(rappel, { ok: false, erreur: L(ETAGE_FERME[0], ETAGE_FERME[1]) });
      if (!gratuit && !MISES_MACHINE.includes(mise)) return repondre(rappel, { ok: false, erreur: L('Mise impossible.', 'Invalid bet.') });
      if (!gratuit && mise > miseMaxNiveau(niveauDe(p))) return repondre(rappel, { ok: false, erreur: L(...texteMiseRefusee(mise)) });
      if (!gratuit && p.solde < mise) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant pour cette mise.', 'Not enough money for this bet.') });
      p.occupe = true;
      p.dernierTour = t;
      try {
        if (!gratuit) {
          mouvement(id.uid, p, -mise);
          suivre(id.uid, 'nuits', mise, 0);
        }
        const { resultat } = jouerNuits(hasardNuits, mise, e, options.forcerNuits?.());
        if (resultat.gain > 0) {
          mouvement(id.uid, p, resultat.gain);
          p.record = Math.max(p.record, resultat.gain);
          suivre(id.uid, 'nuits', 0, resultat.gain);
        }
        // Annonce au salon : gros gain, ou jackpot MAJOR / GRAND du bonus Jetons du Baron.
        const jackpot = resultat.bonusJetons ? meilleurJackpot(resultat.bonusJetons) : null;
        if (jackpot) evenementContrat(id.uid, 'jackpot');
        // L'annonce attend la fin de l'animation chez le joueur (rouleaux, événement, bonus), pour ne rien lui gâcher.
        if (resultat.gain >= MULTIPLE_GROS_GAIN * mise || jackpot === 'major' || jackpot === 'grand') {
          const annonce = { nom: p.nom, jeu: 'nuits' as const, gain: resultat.gain, ...(jackpot === 'major' || jackpot === 'grand' ? { jackpot } : {}) };
          setTimeout(() => annoncer(annonce), dureeAnimationNuits(resultat)).unref?.();
        }
        sauverSalon();
        repondre(rappel, { ok: true, nuits: { ...resultat, mise, gratuit }, casino: vue(id.uid) });
      } finally {
        p.occupe = false;
      }
    });

    // Le Casse du coffre : on ouvre un coffre à la fois ; à la fin, le butin (× multiplicateur × mise) est versé.
    socket.on('casino_casse', async (data: { index?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      const b = p?.bonus[0];
      if (!p || !dans || b?.type !== 'casse') return repondre(rappel, { ok: false, erreur: L('Aucun casse en cours.', 'No heist in progress.') });
      const contenu = ouvrirCasse(b.etat, Number(data?.index));
      if (!contenu) return repondre(rappel, { ok: false, erreur: L('Ce coffre est déjà ouvert.', 'This safe is already open.') });
      let gain = 0;
      if (b.etat.fini) {
        gain = gainCasse(b.etat) * b.mise;
        if (gain > 0) {
          mouvement(id.uid, p, gain);
          p.record = Math.max(p.record, gain);
          suivre(id.uid, 'machine', 0, gain);
        }
        p.bonus.shift();
        if (gain >= MULTIPLE_GROS_GAIN * b.mise) annoncer({ nom: p.nom, jeu: 'casse', gain });
        if (!p.toursGratuits && !p.bonus.length) p.miseGratuite = 0;
        sauverSalon();
      }
      repondre(rappel, {
        ok: true,
        contenu,
        casse: { ...vueBonus(b), fini: b.etat.fini, sirene: b.etat.sirene, gain, ...(b.etat.fini ? { tout: b.etat.contenus } : {}) },
        casino: vue(id.uid),
      });
    });

    // La Roue du Baron : ×10 à ×100 la mise, 10 tours gratuits, ou la case verte du gros lot.
    socket.on('casino_roue_baron', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      const b = p?.bonus[0];
      if (!p || !dans || b?.type !== 'roue') return repondre(rappel, { ok: false, erreur: L('Aucune roue à lancer.', 'No wheel to spin.') });
      const i = tirageRoueBaron() % ROUE_BARON.length;
      const c = ROUE_BARON[i];
      let gain = 0;
      let tours = 0;
      if (c.type === 'multiple') gain = c.x * b.mise;
      else if (c.type === 'grosLot') gain = prendreGrosLot(b.mise);
      else {
        tours = c.n;
        p.toursGratuits = Math.min(TOURS_GRATUITS_MAX, p.toursGratuits + tours);
        p.miseGratuite = b.mise;
      }
      p.bonus.shift();
      if (gain > 0) {
        mouvement(id.uid, p, gain);
        p.record = Math.max(p.record, gain);
        suivre(id.uid, 'machine', 0, gain);
      }
      if (c.type === 'grosLot') {
        annoncer({ nom: p.nom, jeu: 'roueBaron', gain, grosLot: true });
        evenementContrat(id.uid, 'jackpot');
      }
      else if (gain >= MULTIPLE_GROS_GAIN * b.mise) annoncer({ nom: p.nom, jeu: 'roueBaron', gain });
      if (!p.toursGratuits && !p.bonus.length) p.miseGratuite = 0;
      sauverSalon();
      repondre(rappel, { ok: true, roueBaron: { case: i, gain, tours, grosLot: c.type === 'grosLot' }, casino: vue(id.uid) });
    });

    // Changer un contrat du jour pas encore rempli : une fois par jour, contre des rubis.
    socket.on('casino_contrat_changer', async (data: { index?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      rafraichirSalon(id.uid, p);
      const r = changerContrat(p.salonJ, Number(data?.index), niveauDe(p), (n) => randomInt(Math.max(1, n)), (j) => ouvertPour(p, j));
      if (r !== 'ok') {
        const msg: Record<typeof r, [string, string]> = {
          deja: ['Tu as déjà changé un contrat aujourd’hui.', 'You have already swapped a contract today.'],
          fait: ['Ce contrat est déjà rempli.', 'This contract is already done.'],
          rubis: [`Il faut ${PRIX_CHANGER_CONTRAT} rubis pour changer un contrat.`, `You need ${PRIX_CHANGER_CONTRAT} rubies to swap a contract.`],
          introuvable: ['Contrat introuvable.', 'Contract not found.'],
        };
        return repondre(rappel, { ok: false, erreur: L(...msg[r]), casino: vue(id.uid) });
      }
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });

    // Les pièces du Baron : ramasser les piles prêtes.
    socket.on('casino_pieces', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const r = ramasserPieces(p.salonJ.pieces, horloge());
      if (!r.piles) return repondre(rappel, { ok: false, erreur: L('Pas encore de pièces : repasse dans un moment.', 'No coins yet: come back in a while.'), casino: vue(id.uid) });
      const montant = r.piles * montantPile(niveauDe(p));
      p.salonJ.pieces = r.depuis;
      mouvement(id.uid, p, montant);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, montant, piles: r.piles, casino: vue(id.uid) });
    });

    // Le Carnet du Baron : la vue, réclamer un palier (ou tout), acheter la voie Prestige.
    socket.on('casino_passe', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      repondre(rappel, { ok: true, passe: vuePasse(id.uid, p) });
    });
    socket.on('casino_passe_reclamer', async (data: { voie?: unknown; palier?: unknown; tout?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      rafraichirSalon(id.uid, p);
      const s = saisonPasse(jourParis(horloge()));
      let objets: ObjetPasse[];
      if (data?.tout === true) objets = reclamerTout(p.salonJ.passe, s, niveauDe(p));
      else {
        const voie: Voie = data?.voie === 'prestige' ? 'prestige' : 'libre';
        const r = reclamer(p.salonJ.passe, voie, Number(data?.palier), s, niveauDe(p));
        if (!r.ok) {
          const msg: Record<typeof r.raison, [string, string]> = { 'pas-atteint': ['Ce palier n’est pas encore atteint.', 'This tier is not reached yet.'], deja: ['Déjà réclamé.', 'Already claimed.'], prestige: ['Il faut la voie Prestige.', 'You need the Prestige track.'] };
          return repondre(rappel, { ok: false, erreur: L(...msg[r.raison]), passe: vuePasse(id.uid, p) });
        }
        objets = r.objets;
      }
      if (!objets.length) return repondre(rappel, { ok: false, erreur: L('Rien à réclamer pour le moment.', 'Nothing to claim yet.'), passe: vuePasse(id.uid, p) });
      const verse = verserPasse(id.uid, p, objets);
      repondre(rappel, { ok: true, objets, verse, passe: vuePasse(id.uid, p), casino: vue(id.uid) });
    });
    socket.on('casino_passe_prestige', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      rafraichirSalon(id.uid, p);
      const e = p.salonJ;
      if (e.passe.prestige) return repondre(rappel, { ok: false, erreur: L('Tu as déjà la voie Prestige.', 'You already have the Prestige track.'), passe: vuePasse(id.uid, p) });
      if (e.rubis < PRIX_PRESTIGE) return repondre(rappel, { ok: false, erreur: L(`Il faut ${PRIX_PRESTIGE} rubis.`, `You need ${PRIX_PRESTIGE} rubies.`), passe: vuePasse(id.uid, p) });
      e.rubis -= PRIX_PRESTIGE;
      e.passe.prestige = true;
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, passe: vuePasse(id.uid, p), casino: vue(id.uid) });
    });

    // Le boost des machines à sous : 10, 30 ou 60 minutes contre des rubis (prolonge un boost en cours).
    socket.on('casino_boost_machine', async (data: { minutes?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const offre = BOOSTS_MACHINE.find((b) => b.minutes === Number(data?.minutes));
      if (!offre) return repondre(rappel, { ok: false, erreur: L('Boost inconnu.', 'Unknown boost.') });
      if (p.salonJ.rubis < offre.rubis) return repondre(rappel, { ok: false, erreur: L(`Il faut ${offre.rubis} rubis pour ce boost.`, `You need ${offre.rubis} rubies for this boost.`), casino: vue(id.uid) });
      const t = horloge();
      p.salonJ.rubis -= offre.rubis;
      p.salonJ.boostMachine = Math.max(t, p.salonJ.boostMachine) + offre.minutes * 60_000;
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });

    // Salle des ventes : une enchère sur un des lots du jour (la somme est bloquée, et rendue si quelqu'un surenchérit).
    socket.on('casino_encherir', async (data: { index?: unknown; montant?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const r = ventes.encherir({ uid: id.uid, nom: p.nom, avatar: p.avatar }, Number(data?.index), Number(data?.montant));
      if (r !== 'ok') {
        const msg: Record<typeof r, [string, string]> = {
          introuvable: ['Ce lot n’est plus en vente.', 'This lot is no longer for sale.'],
          deja: ['Ton enchère est déjà la meilleure.', 'Your bid is already the highest.'],
          minimum: ['Quelqu’un a enchéri entre-temps : regarde le nouveau minimum.', 'Someone bid in the meantime: check the new minimum.'],
          trop: ['Cette enchère est bien trop haute.', 'That bid is far too high.'],
          solde: ['Tu n’as pas de quoi payer cette enchère.', 'You can’t afford this bid.'],
        };
        return repondre(rappel, { ok: false, erreur: L(...msg[r]), casino: vue(id.uid) });
      }
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });

    // Bureau du Baron : la collection d'un joueur (la mienne, ou celle d'un autre), et la plus belle du salon.
    socket.on('casino_bureau', async (data: { uid?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      if (!portes.has(id.uid) || !dans) return repondre(rappel, INTROUVABLE);
      const cible = typeof data?.uid === 'string' && data.uid ? data.uid : id.uid;
      const fig = estFigurant(cible) ? FIGURANTS.find((x) => x.uid === cible) : undefined;
      if (fig) {
        const pf = profilFigurant(fig, horloge());
        return repondre(rappel, { ok: true, bureau: { uid: cible, nom: fig.nom, avatar: fig.avatar, niveau: pf.niveau, collection: collectionFigurant(cible), valeur: valeurCollection(collectionFigurant(cible)), cadre: null, moi: false, trophees: [], classement: classementCollections() } satisfies VueBureau });
      }
      const q = portes.get(cible);
      let fiche: { nom: string; avatar: number; niveau: number; salon: EtatSalonJoueur } | null = null;
      if (q) fiche = { nom: q.nom, avatar: q.avatar, niveau: niveauDe(q), salon: q.salonJ };
      else {
        const s = await comptes.lire(cible).catch(() => null);
        if (s?.casino) fiche = { nom: s.nom, avatar: s.avatar, niveau: progressionCasino((s.casino.mise ?? 0) + (s.casino.bonusXp ?? 0)).niveau, salon: normaliserEtatSalon(s.casino.salon) };
      }
      if (!fiche) return repondre(rappel, { ok: false, erreur: L('Bureau introuvable.', 'Office not found.') });
      const bureau: VueBureau = {
        uid: cible,
        nom: fiche.nom,
        avatar: fiche.avatar,
        niveau: fiche.niveau,
        collection: normaliserCollection(fiche.salon.collection),
        valeur: valeurCollection(fiche.salon.collection),
        cadre: cadreSpecial(fiche.salon.cadres, fiche.salon.cadreChoisi),
        moi: cible === id.uid,
        trophees: fiche.salon.trophees ?? [],
        classement: classementCollections(),
      };
      repondre(rappel, { ok: true, bureau });
    });

    // Semaine du Baron : le télégramme du jour (du lundi au dimanche, heure de Paris), une fois par jour.
    // La visite guidée finie : sa récompense, une seule fois (les trois étapes vérifiées ici).
    socket.on('casino_premiers_pas', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.salonJ.premiersPas) return repondre(rappel, { ok: false, erreur: L('Récompense déjà reçue.', 'Reward already received.'), casino: vue(id.uid) });
      const e = etapesPremiersPas(p);
      if (!e.roue || !e.machine || !e.express) return repondre(rappel, { ok: false, erreur: L('La visite n’est pas finie.', 'The tour isn’t finished.'), casino: vue(id.uid) });
      p.salonJ.premiersPas = true;
      p.salonJ.rubis = Math.min(RUBIS_MAX, p.salonJ.rubis + CADEAU_PREMIERS_PAS.rubis);
      mouvement(id.uid, p, CADEAU_PREMIERS_PAS.dollars);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, cadeau: CADEAU_PREMIERS_PAS, casino: vue(id.uid) });
    });

    socket.on('casino_semaine', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      rafraichirSalon(id.uid, p);
      const jour = jourSemaineParis(horloge());
      const e = p.salonJ;
      if (e.semaineBaron.pris.includes(jour)) return repondre(rappel, { ok: false, erreur: L('Tu as déjà ouvert le télégramme du jour.', 'You already opened today’s telegram.'), casino: vue(id.uid) });
      const cadeau = cadeauSemaine(jour, niveauDe(p), e.semaineBaron.pris);
      e.semaineBaron = { ...e.semaineBaron, pris: [...e.semaineBaron.pris, jour] };
      e.rubis = Math.min(RUBIS_MAX, e.rubis + cadeau.rubis);
      mouvement(id.uid, p, cadeau.dollars);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, cadeau, jour, casino: vue(id.uid) });
    });

    // Penthouse : le champagne du jour (membres du Penthouse, une fois par jour).
    socket.on('casino_champagne', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const niveau = niveauDe(p);
      if (!etageOuvert(niveau, 'penthouse')) return repondre(rappel, { ok: false, erreur: L(ETAGE_FERME[0], ETAGE_FERME[1]) });
      const jour = jourParis(horloge());
      if (p.salonJ.champagne === jour) return repondre(rappel, { ok: false, erreur: L('Le champagne du jour est déjà servi : reviens demain.', 'Today’s champagne has been served: come back tomorrow.'), casino: vue(id.uid) });
      const cadeau = champagnePenthouse(niveau);
      p.salonJ.champagne = jour;
      p.salonJ.rubis = Math.min(RUBIS_MAX, p.salonJ.rubis + cadeau.rubis);
      mouvement(id.uid, p, cadeau.dollars);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, cadeau, casino: vue(id.uid) });
    });

    // ----- Les Cercles -----
    const texteCercle: Record<Exclude<ResultatCercle, 'ok'>, [string, string]> = {
      deja_membre: ['Tu fais déjà partie d’un cercle.', 'You are already in a circle.'],
      pas_membre: ['Tu ne fais partie d’aucun cercle.', 'You are not in a circle.'],
      introuvable: ['Introuvable.', 'Not found.'],
      nom: ['Choisis un nom de 3 à 24 caractères, sans symbole ni grossièreté, et un blason.', 'Pick a 3 to 24 character name, with no symbols or rude words, and a crest.'],
      nom_pris: ['Ce nom est déjà pris par un autre cercle.', 'Another circle already has this name.'],
      rubis: ['Il te manque des rubis.', 'You don’t have enough rubies.'],
      complet: ['Ce cercle est complet (20 membres).', 'This circle is full (20 members).'],
      droits: ['Seuls le président et le croupier en chef peuvent faire ça.', 'Only the president and the head croupier can do that.'],
      demande_envoyee: ['Demande envoyée : le président doit l’accepter.', 'Request sent: the president must accept it.'],
      trop_de_demandes: ['Ce cercle a trop de demandes en attente.', 'This circle has too many pending requests.'],
      vide: ['Message vide.', 'Empty message.'],
    };
    const actionCercle = async (rappel: unknown, f: (id: Identite, p: Porte) => ResultatCercle) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      await cercles.chargement;
      const r = f(id, p);
      // « Demande envoyée » n'est pas une erreur : la réponse est positive, avec son message.
      if (r === 'ok' || r === 'demande_envoyee') return repondre(rappel, { ok: true, ...(r === 'demande_envoyee' ? { info: L(...texteCercle[r]) } : {}), cercles: cercles.vue(id.uid), casino: vue(id.uid) });
      repondre(rappel, { ok: false, erreur: L(...texteCercle[r]) });
    };
    const qui = (id: Identite, p: Porte) => ({ uid: id.uid, nom: p.nom, avatar: p.avatar });
    socket.on('casino_cercles', (_d: unknown, rappel?: Rappel) => void actionCercle(rappel, () => 'ok'));
    socket.on('casino_cercle_fonder', (d: { nom?: unknown; blason?: unknown; ouvert?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id, p) => cercles.fonder(qui(id, p), d?.nom, d?.blason, d?.ouvert)));
    socket.on('casino_cercle_rejoindre', (d: { id?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id, p) => cercles.rejoindre(qui(id, p), d?.id)));
    socket.on('casino_cercle_annuler', (_d: unknown, rappel?: Rappel) => void actionCercle(rappel, (id) => (cercles.annulerDemande(id.uid), 'ok')));
    socket.on('casino_cercle_demande', (d: { uid?: unknown; accepter?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.repondreDemande(id.uid, d?.uid, d?.accepter === true)));
    socket.on('casino_cercle_quitter', (_d: unknown, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.quitter(id.uid)));
    socket.on('casino_cercle_exclure', (d: { uid?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.exclure(id.uid, d?.uid)));
    socket.on('casino_cercle_croupier', (d: { uid?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.nommerCroupier(id.uid, d?.uid)));
    socket.on('casino_cercle_blason', (d: { blason?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.changerBlason(id.uid, d?.blason)));
    socket.on('casino_cercle_ouvert', (d: { ouvert?: unknown } = {}, rappel?: Rappel) => void actionCercle(rappel, (id) => cercles.changerOuverture(id.uid, d?.ouvert === true)));
    let dernierMessage = 0;
    socket.on('casino_cercle_message', (d: { texte?: unknown } = {}, rappel?: Rappel) => {
      if (horloge() - dernierMessage < 800) return repondre(rappel, { ok: false, erreur: L('Doucement !', 'Slow down!') });
      dernierMessage = horloge();
      void actionCercle(rappel, (id, p) => cercles.message(qui(id, p), d?.texte));
    });

    // ----- Le Marché noir -----
    const vueMarche = (uid: string, p: Porte): VueMarche => {
      const e = p.salonJ;
      const t = horloge();
      if (rafraichirMarche(e, jourParis(t))) (p.salonAEcrire = true), planifier(uid, p);
      const articles = etal(uid, e.marche.jour, e.marche.relances, niveauDe(p)).map((a, i) => ({
        ...a,
        achete: e.marche.achats.includes(i),
        possede: a.type === 'cadre' ? e.cadres.includes(a.cadre) : false,
      }));
      return { articles, relances: RELANCES_MAX - e.marche.relances, fin: lendemainParis(t), cadres: e.cadres, cadreChoisi: e.cadreChoisi };
    };
    socket.on('casino_marche', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      repondre(rappel, { ok: true, marche: vueMarche(id.uid, p) });
    });
    socket.on('casino_marche_acheter', async (d: { index?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const v = vueMarche(id.uid, p);
      const i = Number(d?.index);
      const a = v.articles[i];
      const e = p.salonJ;
      if (!a) return repondre(rappel, { ok: false, erreur: L('Article introuvable.', 'Item not found.') });
      if (a.achete) return repondre(rappel, { ok: false, erreur: L('Tu as déjà acheté cet article aujourd’hui.', 'You already bought this item today.') });
      if (a.possede) return repondre(rappel, { ok: false, erreur: L('Tu as déjà ce cadre.', 'You already own this frame.') });
      if (e.rubis < a.prix) return repondre(rappel, { ok: false, erreur: L(`Il te faut ${a.prix} rubis.`, `You need ${a.prix} rubies.`) });
      e.rubis -= a.prix;
      e.marche = { ...e.marche, achats: [...e.marche.achats, i] };
      if (a.type === 'cadre') {
        e.cadres = [...e.cadres, a.cadre];
        e.cadreChoisi = a.cadre;
      } else if (a.type === 'objet') {
        ajouterObjet(e, a.objet, valeurObjetMarche(a.objet));
      } else mouvement(id.uid, p, a.dollars);
      if (a.type !== 'mallette') majCollection(id.uid, p.nom, p.avatar, e);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, marche: vueMarche(id.uid, p), casino: vue(id.uid) });
    });
    socket.on('casino_marche_relancer', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      vueMarche(id.uid, p);
      const e = p.salonJ;
      if (e.marche.relances >= RELANCES_MAX) return repondre(rappel, { ok: false, erreur: L('Le receleur n’a plus rien d’autre aujourd’hui.', 'The fence has nothing else today.') });
      if (e.rubis < PRIX_RELANCE) return repondre(rappel, { ok: false, erreur: L(`Il te faut ${PRIX_RELANCE} rubis.`, `You need ${PRIX_RELANCE} rubies.`) });
      e.rubis -= PRIX_RELANCE;
      e.marche = { ...e.marche, relances: e.marche.relances + 1, achats: [] };
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, marche: vueMarche(id.uid, p), casino: vue(id.uid) });
    });
    // ----- Le Tailleur -----
    // Le Plinko du Baron : des rubis contre une bille, qui tombe dans une case de dollars (jamais des rubis).
    socket.on('casino_plinko', async (d: { mise?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const mise = d?.mise;
      if (!estMisePlinko(mise)) return repondre(rappel, { ok: false, erreur: L('Mise inconnue.', 'Unknown bet.') });
      if (p.salonJ.rubis < mise) return repondre(rappel, { ok: false, erreur: L(`Il te faut ${mise} rubis.`, `You need ${mise} rubies.`) });
      p.salonJ.rubis -= mise;
      const r = lacherBille(mise, () => randomInt(2 ** 40) / 2 ** 40);
      mouvement(id.uid, p, r.gain);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      if (r.multi >= MULTI_MAX_PLINKO) setTimeout(() => annoncer({ nom: p.nom, jeu: 'plinko', gain: r.gain }), 3000);
      repondre(rappel, { ok: true, chemin: r.chemin, caseFinale: r.caseFinale, multi: r.multi, gain: r.gain, casino: vue(id.uid) });
    });
    // La Roue de luxe : un tour contre des rubis ; des dollars ou une tenue de prestige, jamais de rubis.
    socket.on('casino_roue_luxe', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const e = p.salonJ;
      if (e.rubis < PRIX_ROUE_LUXE) return repondre(rappel, { ok: false, erreur: L(`Il te faut ${PRIX_ROUE_LUXE} rubis.`, `You need ${PRIX_ROUE_LUXE} rubies.`), casino: vue(id.uid) });
      e.rubis -= PRIX_ROUE_LUXE;
      const i = tirerCaseLuxe(randomInt(POIDS_TOTAL_LUXE));
      const lot = lotLuxe(i, e.tenues, randomInt(1000));
      if (lot.tenue !== null) e.tenues = [...e.tenues, lot.tenue];
      if (lot.dollars > 0) mouvement(id.uid, p, lot.dollars);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      if (lot.dollars >= 5_000_000_000) setTimeout(() => annoncer({ nom: p.nom, jeu: 'roue', gain: lot.dollars }), 3000);
      repondre(rappel, { ok: true, case: i, dollars: lot.dollars, tenue: lot.tenue, casino: vue(id.uid) });
    });

    // Les vidéos récompensées : le début (l'emplacement est-il possible ?), puis la fin (la récompense).
    const pubPossible = (p: Porte, type: TypePub, t: number): string | null => {
      const e = p.salonJ;
      const jour = jourParis(t);
      if (pubsRestantes(e.pubs, jour)[type] <= 0) return L('Plus de vidéo ici aujourd’hui : reviens demain.', 'No more videos here today: come back tomorrow.');
      if (type === 'roue' && p.roue !== jour) return L('Tourne d’abord la roue du jour.', 'Spin the daily wheel first.');
      if (type === 'depannage' && (p.solde >= SEUIL_DEPANNAGE || e.depannage === jour)) return L('Le dépannage n’est pas possible maintenant.', 'No bailout right now.');
      if (type === 'semaine' && !e.semaineBaron.pris.includes(jourSemaineParis(t))) return L('Ouvre d’abord le télégramme du jour.', 'Open today’s telegram first.');
      return null;
    };
    socket.on('casino_pub_debut', async (d: { type?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const type = d?.type;
      if (!estTypePub(type)) return repondre(rappel, { ok: false, erreur: L('Vidéo inconnue.', 'Unknown video.') });
      rafraichirSalon(id.uid, p);
      const t = horloge();
      const non = pubPossible(p, type, t);
      if (non) return repondre(rappel, { ok: false, erreur: non, casino: vue(id.uid) });
      p.pub = { type, debut: t };
      repondre(rappel, { ok: true, duree: DUREE_PUB_MS });
    });
    socket.on('casino_pub_fin', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const t = horloge();
      const pub = p.pub;
      p.pub = undefined;
      if (!pub || t - pub.debut < DUREE_PUB_MS - 1000) return repondre(rappel, { ok: false, erreur: L('La vidéo n’est pas allée jusqu’au bout.', 'The video didn’t finish.'), casino: vue(id.uid) });
      const non = pubPossible(p, pub.type, t);
      if (non) return repondre(rappel, { ok: false, erreur: non, casino: vue(id.uid) });
      const e = p.salonJ;
      const jour = jourParis(t);
      e.pubs = compterPub(e.pubs, pub.type, jour);
      const res: { ok: true; [cle: string]: unknown } = { ok: true, type: pub.type };
      if (pub.type === 'roue') {
        const tirage = tirageRoue() % CASES_ROUE_SALON.length;
        const gain = Math.round(CASES_ROUE_SALON[tirage] * carteMembre(niveauDe(p)).roue);
        mouvement(id.uid, p, gain);
        if (gain >= GROS_GAIN_ROUE) annoncer({ nom: p.nom, jeu: 'roue', gain });
        res.roue = { case: tirage, gain };
      } else if (pub.type === 'dollars') {
        mouvement(id.uid, p, DOLLARS_PUB);
        res.dollars = DOLLARS_PUB;
      } else if (pub.type === 'depannage') {
        const montant = dollarsDepannage(niveauDe(p));
        e.depannage = jour;
        mouvement(id.uid, p, montant);
        res.dollars = montant;
      } else if (pub.type === 'semaine') {
        const cadeau = cadeauSemaine(jourSemaineParis(t), niveauDe(p), e.semaineBaron.pris);
        e.rubis = Math.min(RUBIS_MAX, e.rubis + cadeau.rubis);
        mouvement(id.uid, p, cadeau.dollars);
        res.dollars = cadeau.dollars;
        res.rubis = cadeau.rubis;
      } else {
        e.rubis = Math.min(RUBIS_MAX, e.rubis + RUBIS_PUB);
        res.rubis = RUBIS_PUB;
      }
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ...res, casino: vue(id.uid) });
    });
    socket.on('casino_tailleur_acheter', async (d: { n?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const t = tenueDe(Number(d?.n));
      const e = p.salonJ;
      if (!t) return repondre(rappel, { ok: false, erreur: L('Tenue introuvable.', 'Outfit not found.') });
      if (t.mission && !e.tenues.includes(t.n)) return repondre(rappel, { ok: false, erreur: L('Cette tenue ne s’achète pas : elle se gagne.', 'This outfit can’t be bought: it must be won.') });
      if (e.tenues.includes(t.n)) return repondre(rappel, { ok: false, erreur: L('Cette tenue est déjà à toi.', 'You already own this outfit.') });
      if (t.monnaie === 'rubis') {
        if (e.rubis < t.prix) return repondre(rappel, { ok: false, erreur: L(`Il te faut ${t.prix} rubis.`, `You need ${t.prix} rubies.`) });
        e.rubis -= t.prix;
      } else {
        if (p.solde < t.prix) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant.', 'Not enough money.') });
        mouvement(id.uid, p, -t.prix);
      }
      e.tenues = [...e.tenues, t.n];
      e.tenue = t.n;
      changerAvatarSalon(id.uid, p);
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });
    socket.on('casino_tailleur_porter', async (d: { n?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const n = d?.n === null ? null : Number(d?.n);
      if (n !== null && !p.salonJ.tenues.includes(n)) return repondre(rappel, { ok: false, erreur: L('Tenue introuvable.', 'Outfit not found.') });
      p.salonJ.tenue = n;
      changerAvatarSalon(id.uid, p);
      repondre(rappel, { ok: true, casino: vue(id.uid) });
    });

    socket.on('casino_cadre_choisir', async (d: { cadre?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const c = d?.cadre;
      if (c !== null && (typeof c !== 'string' || !p.salonJ.cadres.includes(c))) return repondre(rappel, { ok: false, erreur: L('Cadre introuvable.', 'Frame not found.') });
      p.salonJ.cadreChoisi = c;
      majCollection(id.uid, p.nom, p.avatar, p.salonJ);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, marche: vueMarche(id.uid, p), casino: vue(id.uid) });
    });

    // ----- La Bourse de 1929 -----
    socket.on('casino_bourse', async (_d: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      await bourse.chargement;
      repondre(rappel, { ok: true, bourse: vueBourse(p) });
    });
    // Acheter pour un montant proposé (1 M$ à 1 Md$), ou vendre une part de sa ligne (un quart, la moitié, tout).
    socket.on('casino_bourse_ordre', async (d: { action?: unknown; sens?: unknown; montant?: unknown; part?: unknown } = {}, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      await bourse.chargement;
      const a = d?.action;
      if (!estAction(a)) return repondre(rappel, { ok: false, erreur: L('Titre inconnu.', 'Unknown stock.') });
      const cours = bourse.etat().cours[a];
      const e = p.salonJ;
      if (d?.sens === 'achat') {
        const montant = Number(d?.montant);
        if (!MONTANTS_ACHAT.includes(montant)) return repondre(rappel, { ok: false, erreur: L('Montant impossible.', 'Invalid amount.') });
        const { n, total } = devisAchat(cours, Math.min(montant, p.solde));
        if (n <= 0) return repondre(rappel, { ok: false, erreur: L('Solde insuffisant pour une seule action.', 'Not enough money for a single share.') });
        if ((e.portefeuille[a]?.n ?? 0) + n > ACTIONS_MAX) return repondre(rappel, { ok: false, erreur: L('Tu as atteint le maximum d’actions de cette société.', 'You hold the maximum number of shares of this company.') });
        mouvement(id.uid, p, -total);
        e.portefeuille = acheter(e.portefeuille, a, n, total);
      } else if (d?.sens === 'vente') {
        const part = Number(d?.part);
        const ligne = e.portefeuille[a];
        if (!ligne || ![0.25, 0.5, 1].includes(part)) return repondre(rappel, { ok: false, erreur: L('Rien à vendre.', 'Nothing to sell.') });
        const n = part === 1 ? ligne.n : Math.max(1, Math.floor(ligne.n * part));
        mouvement(id.uid, p, produitVente(cours, n));
        e.portefeuille = vendre(e.portefeuille, a, n);
      } else return repondre(rappel, { ok: false, erreur: L('Ordre impossible.', 'Invalid order.') });
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, bourse: vueBourse(p), casino: vue(id.uid) });
    });

    // Dépannage : des rubis contre des dollars, quand on est ruiné (une fois par jour). Jamais l'inverse.
    socket.on('casino_depannage', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      if (p.occupe) return repondre(rappel, { ok: false, erreur: L('Patiente une seconde.', 'Wait a second.') });
      const jour = jourParis(horloge());
      const e = p.salonJ;
      if (p.solde >= SEUIL_DEPANNAGE) return repondre(rappel, { ok: false, erreur: L(`Le dépannage n’est possible que sous ${formatDollars(SEUIL_DEPANNAGE)}.`, `Bailouts are only possible under ${formatDollars(SEUIL_DEPANNAGE, true)}.`), casino: vue(id.uid) });
      if (e.depannage === jour) return repondre(rappel, { ok: false, erreur: L('Un seul dépannage par jour : reviens demain.', 'One bailout a day: come back tomorrow.'), casino: vue(id.uid) });
      if (e.rubis < PRIX_DEPANNAGE) return repondre(rappel, { ok: false, erreur: L(`Il faut ${PRIX_DEPANNAGE} rubis.`, `You need ${PRIX_DEPANNAGE} rubies.`), casino: vue(id.uid) });
      const montant = dollarsDepannage(niveauDe(p));
      e.rubis -= PRIX_DEPANNAGE;
      e.depannage = jour;
      mouvement(id.uid, p, montant);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, depannage: montant, casino: vue(id.uid) });
    });

    // Le Groom : le petit boulot des joueurs à sec. Le serveur tire la pluie, puis compte lui-même ce qui a été rattrapé.
    socket.on('casino_groom_debut', async (_data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const t = horloge();
      const jour = jourParis(t);
      if (p.solde >= SEUIL_DEPANNAGE) return repondre(rappel, { ok: false, erreur: L(`Le Groom n’embauche que sous ${formatDollars(SEUIL_DEPANNAGE)}.`, `The Bellboy job is only open under ${formatDollars(SEUIL_DEPANNAGE, true)}.`), casino: vue(id.uid) });
      const g = p.salonJ.groom && p.salonJ.groom.jour === jour ? p.salonJ.groom : { jour, parties: 0, dernier: p.salonJ.groom?.dernier ?? 0 };
      if (g.parties >= GROOM.partiesJour) return repondre(rappel, { ok: false, erreur: L('Le service est fini pour aujourd’hui : reviens demain.', 'Your shift is over for today: come back tomorrow.'), casino: vue(id.uid) });
      if (t < g.dernier + GROOM.pause) return repondre(rappel, { ok: false, erreur: L('Le groom souffle un peu : la prochaine partie arrive.', 'The bellboy is catching his breath: next round soon.'), casino: vue(id.uid) });
      const chutes = tirerChutesGroom(() => randomInt(1_000_000) / 1_000_000);
      p.salonJ.groom = { jour, parties: g.parties + 1, dernier: t };
      p.salonAEcrire = true;
      planifier(id.uid, p);
      groomEnCours.set(id.uid, { debut: t, chutes, gainMax: vueGroom(p, t).gainMax });
      repondre(rappel, { ok: true, chutes, duree: GROOM.duree, vies: GROOM.vies, gainMax: vueGroom(p, t).gainMax, possibles: pointsPossibles(chutes), cible: GROOM.cible });
    });
    socket.on('casino_groom_fin', async (data: unknown, rappel?: Rappel) => {
      const id = await acces(rappel);
      if (!id) return;
      const p = portes.get(id.uid);
      if (!p || !dans) return repondre(rappel, INTROUVABLE);
      const partie = groomEnCours.get(id.uid);
      groomEnCours.delete(id.uid);
      const ecoule = horloge() - (partie?.debut ?? 0);
      if (!partie || ecoule > GROOM.validite) return repondre(rappel, { ok: false, erreur: L('Cette partie a expiré.', 'This round has expired.'), casino: vue(id.uid) });
      const d = (data && typeof data === 'object' ? data : {}) as { attrapes?: unknown; brisees?: unknown };
      const { points, coupes } = compterGroom(partie.chutes, d.attrapes, d.brisees, ecoule);
      const gain = gainGroom(points, pointsPossibles(partie.chutes), partie.gainMax);
      if (gain > 0) mouvement(id.uid, p, gain);
      p.salonAEcrire = true;
      planifier(id.uid, p);
      repondre(rappel, { ok: true, gain, points, coupes, casino: vue(id.uid) });
    });

    socket.on('disconnect', () => {
      const id = ctx.identite();
      partir();
      if (id && portes.has(id.uid)) void ecrire(id.uid);
    });

    brancherSocial(socket, { acces, identite: ctx.identite, L, auSalon: (uid: string) => dans && portes.has(uid) && monUid === uid });
  }

  /**
   * Écrit tout ce qui attend (arrêt du serveur, tests). Render arrête le serveur à chaque mise à jour du site : les
   * mises encore en jeu (donne, tour, manche, envol, partie des Coffres) sont rendues avant, pour que personne ne perde
   * une mise dont le coup ne sera jamais joué.
   */
  async function vider() {
    for (const jeu of [tables, roulettes, poker, show, couronne, course, roueBW, roueBal, eclair, sicbo, duel, coffres, toits, contrebande, grandPrix]) {
      try {
        jeu.rendreMisesEnCours();
      } catch (e) {
        console.error('Casino : mises en cours non rendues :', e);
      }
    }
    tables.fermer();
    roulettes.fermer();
    poker.fermer();
    show.fermer();
    couronne.fermer();
    course.fermer();
    roueBW.fermer();
    roueBal.fermer();
    eclair.fermer();
    sicbo.fermer();
    duel.fermer();
    chute.fermer();
    tickets.fermer();
    defis.fermer();
    ventes.fermer();
    clearInterval(minuterieEncheres);
    clearInterval(minuterieTournoi);
    bourse.fermer();
    await cercles.fermer();
    await Promise.all([...portes.keys()].map((uid) => ecrire(uid)));
    if (minuterieSalon) {
      clearTimeout(minuterieSalon);
      minuterieSalon = null;
      await comptes.ecrireParametre('casino', reglagesSalon()).catch(() => undefined);
    }
  }

  /** La table du Salon privé où ce téléphone est assis (pour inviter des amis), ou null. */
  function tableDe(socketId: string): { jeu: 'blackjack' | 'roulette' | 'poker'; code: string } | null {
    const bj = tables.tableDe(socketId);
    if (bj) return { jeu: 'blackjack', code: bj };
    const pk = poker.tableDe(socketId);
    if (pk) return { jeu: 'poker', code: pk };
    const rl = roulettes.tableDe(socketId);
    return rl ? { jeu: 'roulette', code: rl } : null;
  }
  const tableComplete = (jeu: 'blackjack' | 'roulette' | 'poker', code: string) => (jeu === 'blackjack' ? tables.complete(code) : jeu === 'poker' ? poker.complete(code) : roulettes.complete(code));

  // -------------------------------------------------------------------------------------------------------------
  // Profil, amis, envois et défis du casino

  /** Où joue quelqu'un (s'il est au salon) ; à une table, avec son code pour le rejoindre. */
  function positionDe(uid: string): PositionCasino | null {
    if (!presents.has(uid)) return null;
    const pos = positions.get(uid);
    if (!pos) return { ecran: 'salon' };
    if (pos.ecran === 'blackjack' || pos.ecran === 'roulette') {
      const t = tableDe(pos.sid);
      return t && t.jeu === pos.ecran ? { ecran: pos.ecran, table: t.code } : { ecran: 'salon' };
    }
    return { ecran: pos.ecran };
  }

  /** Un joueur du salon, en bref : son porte-monnaie s'il est en mémoire, sinon la liste des riches (null si inconnu). */
  function joueurCasino(uid: string): JoueurCasino | null {
    const f = estFigurant(uid) ? FIGURANTS.find((x) => x.uid === uid) : undefined;
    if (f) return FIGURANTS_ACTIFS ? { uid, nom: f.nom, avatar: f.avatar, niveau: niveauFigurant(f), enLigne: figurantEnLigne(f, horloge()), ou: null } : null;
    const p = portes.get(uid);
    const r = riches.get(uid);
    if (!p && !r) return null;
    return { uid, nom: p?.nom ?? r?.nom ?? '', avatar: p?.avatar ?? r?.avatar ?? 1, niveau: p ? niveauDe(p) : (r?.niveau ?? 1), enLigne: presents.has(uid), ou: positionDe(uid) };
  }
  /** Les mêmes, en allant lire Firestore pour ceux que le salon ne connaît pas encore. */
  async function joueursCasino(uids: string[]): Promise<Record<string, JoueurCasino>> {
    const res: Record<string, JoueurCasino> = {};
    const manquants: string[] = [];
    for (const u of uids) {
      const j = joueurCasino(u);
      if (j) res[u] = j;
      else manquants.push(u);
    }
    if (manquants.length) {
      const lus = await comptes.lirePlusieurs(manquants).catch(() => ({}) as Record<string, StatsCompte | null>);
      for (const u of manquants) {
        const s = lus[u];
        if (s?.casino) res[u] = { uid: u, nom: s.nom, avatar: s.avatar, niveau: niveauCasino(xpDeMises((s.casino.mise ?? 0) + (s.casino.bonusXp ?? 0))), enLigne: false, ou: null };
      }
    }
    return res;
  }

  const envoisDuJour = (p: Porte) => (p.envois.jour === jourParis(horloge()) ? p.envois.total : 0);

  async function vueAmis(uid: string): Promise<VueAmisCasino> {
    const p = portes.get(uid)!;
    const connus = new Set([...p.amis, ...p.recues, ...p.envoyees]);
    const autres = [...riches.keys(), ...(FIGURANTS_ACTIFS ? FIGURANTS.map((f) => f.uid) : [])].filter((u) => u !== uid && !connus.has(u) && !(demandesFigurants.get(uid)?.has(u) ?? false));
    const fiches = await joueursCasino([...connus, ...autres]);
    const liste = (us: string[]) => us.map((u) => fiches[u]).filter((j): j is JoueurCasino => !!j);
    const parNiveau = (a: JoueurCasino, b: JoueurCasino) => Number(b.enLigne) - Number(a.enLigne) || b.niveau - a.niveau || a.nom.localeCompare(b.nom);
    return {
      amis: liste(p.amis).sort(parNiveau),
      recues: liste(p.recues),
      envoyees: liste([...p.envoyees, ...(demandesFigurants.get(uid) ?? [])]),
      autres: liste(autres).sort(parNiveau).slice(0, 40),
      envoisRestants: Math.max(0, ENVOI_MAX_JOUR - envoisDuJour(p)),
      monCode: (await comptes.lire(uid).catch(() => null))?.codeAmi ?? '',
    };
  }

  /** Les demandes d'ami envoyées aux joueurs d'ambiance (gardées en mémoire, jamais acceptées). */
  const demandesFigurants = new Map<string, Set<string>>();

  function brancherSocial(
    socket: Socket,
    ctx: { acces: (rappel: unknown) => Promise<Identite | null>; identite: () => Identite | null; L: (fr: string, en: string) => string; auSalon: (uid: string) => boolean },
  ) {
    const { L } = ctx;
    const repondre = (rappel: unknown, r: Reponse) => {
      if (typeof rappel === 'function') (rappel as Rappel)(r);
    };
    const erreur = (rappel: unknown, fr: string, en: string) => repondre(rappel, { ok: false, erreur: L(fr, en) });
    /** Le joueur et son porte-monnaie, s'il est bien entré au salon ; sinon « Introuvable. » est déjà envoyé. */
    const auSalon = async (rappel: unknown): Promise<{ id: Identite; p: Porte } | null> => {
      const id = await ctx.acces(rappel);
      if (!id) return null;
      const p = portes.get(id.uid);
      if (!p || !ctx.auSalon(id.uid)) return repondre(rappel, INTROUVABLE), null;
      return { id, p };
    };

    // Où je joue (pour que mes amis puissent me rejoindre).
    socket.on('casino_position', (data: { ecran?: unknown } = {}) => {
      const id = ctx.identite();
      const ecran = data?.ecran;
      if (!id || !ctx.auSalon(id.uid) || !(ecran === 'salon' || estJeuCasino(ecran))) return;
      positions.set(id.uid, { ecran, sid: socket.id });
    });

    socket.on('casino_profil', async (data: { uid?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const { id, p } = m;
      const cible = typeof data?.uid === 'string' && data.uid ? data.uid : id.uid;
      // Un joueur d'ambiance : son profil est fabriqué (server/figurants.ts) ; sa demande d'ami reste en attente.
      const fig = estFigurant(cible) ? FIGURANTS.find((x) => x.uid === cible) : undefined;
      if (fig) {
        if (!FIGURANTS_ACTIFS) return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
        const { niveau: _n, ...pf } = profilFigurant(fig, horloge());
        const profil: ProfilCasino = { uid: cible, ...pf, ...progressionCasino(pf.mise), enLigne: figurantEnLigne(fig, horloge()), ou: null, relation: demandesFigurants.get(id.uid)?.has(cible) ? 'demande_envoyee' : 'aucune' };
        return repondre(rappel, { ok: true, profil });
      }
      const q = portes.get(cible);
      let base: Omit<ProfilCasino, 'uid' | 'niveau' | 'xp' | 'xpNiveau' | 'xpSuivant' | 'bonusSuivant' | 'enLigne' | 'ou' | 'relation'> & { journal: EntreeJournalCasino[] };
      /** Mises comptées en plus pour l'XP (jeu à l'affiche). */
      let bonusXp = q?.bonusXp ?? 0;
      if (q) base = { nom: q.nom, avatar: q.avatar, solde: q.solde, mise: q.mise, gagne: q.gagne, plusGrosGain: Math.max(q.plusGrosGain, q.record), jeux: q.jeux, defis: q.defisBilan, depuis: q.depuis, journal: q.journal };
      else {
        const s = await comptes.lire(cible).catch(() => null);
        const c = s?.casino;
        if (!s || !c) return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
        bonusXp = c.bonusXp ?? 0;
        base = { nom: s.nom, avatar: s.avatar, solde: c.solde, mise: c.mise ?? 0, gagne: c.gagne ?? 0, plusGrosGain: c.plusGrosGain ?? 0, jeux: c.jeux ?? {}, defis: c.defis ?? { gagnes: 0, perdus: 0, nuls: 0 }, depuis: c.depuis, journal: c.journal ?? [] };
      }
      const relation: ProfilCasino['relation'] =
        cible === id.uid ? 'moi' : p.amis.includes(cible) ? 'ami' : p.envoyees.includes(cible) ? 'demande_envoyee' : p.recues.includes(cible) ? 'demande_recue' : 'aucune';
      const { journal, ...reste } = base;
      const profil: ProfilCasino = { uid: cible, ...reste, ...progressionCasino(base.mise + bonusXp), enLigne: presents.has(cible), ou: positionDe(cible), relation, ...(relation === 'moi' ? { journal } : {}) };
      repondre(rappel, { ok: true, profil });
    });

    socket.on('casino_mes_amis', async (_data: unknown, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      repondre(rappel, { ok: true, amis: await vueAmis(m.id.uid) });
    });

    socket.on('casino_ami', async (data: { uid?: unknown; action?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const autre = data?.uid;
      const action = data?.action;
      if (typeof autre !== 'string' || !autre || (action !== 'demander' && action !== 'accepter' && action !== 'refuser' && action !== 'retirer')) return erreur(rappel, 'Demande impossible.', 'Invalid request.');
      await lienAmi(m, autre, action, rappel);
    });

    // Ajouter un ami avec son code (le même code d'ami que dans le reste du jeu).
    socket.on('casino_ami_code', async (data: { code?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const code = typeof data?.code === 'string' ? data.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      if (code.length < 4 || code.length > 12) return erreur(rappel, 'Code invalide.', 'Invalid code.');
      const autre = await comptes.chercherCode(code).catch(() => null);
      if (!autre) return erreur(rappel, 'Aucun joueur avec ce code.', 'No player with this code.');
      if (autre === m.id.uid) return erreur(rappel, 'C’est ton propre code !', 'That’s your own code!');
      if (m.p.amis.includes(autre)) return erreur(rappel, 'Vous êtes déjà amis.', 'You are already friends.');
      // Si l'autre m'avait déjà demandé, son code vaut acceptation.
      await lienAmi(m, autre, m.p.recues.includes(autre) ? 'accepter' : 'demander', rappel);
    });

    async function lienAmi(m: { id: Identite; p: Porte }, autre: string, action: 'demander' | 'accepter' | 'refuser' | 'retirer', rappel?: Rappel) {
      const { id, p } = m;
      // Un joueur d'ambiance n'accepte jamais : la demande reste en attente (on peut l'annuler).
      if (estFigurant(autre)) {
        if (!FIGURANTS_ACTIFS || !FIGURANTS.some((f) => f.uid === autre)) return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
        const d = demandesFigurants.get(id.uid) ?? new Set<string>();
        if (action === 'demander') d.add(autre);
        else d.delete(autre);
        demandesFigurants.set(id.uid, d);
        return repondre(rappel, { ok: true, resultat: action === 'demander' ? 'envoyee' : 'retiree', amis: await vueAmis(id.uid), casino: vue(id.uid) });
      }
      try {
        const r = await comptes.lienCasino(id.uid, autre, action);
        for (const [u, c] of Object.entries(r.comptes)) {
          const q = portes.get(u);
          if (!q) continue;
          q.amis = [...(c.amis ?? [])];
          q.recues = [...(c.demandesRecues ?? [])];
          q.envoyees = [...(c.demandesEnvoyees ?? [])];
        }
        if (r.resultat === 'introuvable' || r.resultat === 'soi_meme') return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
        if (r.resultat === 'limite') return erreur(rappel, 'Liste d’amis pleine (50 au plus).', 'Friend list full (50 at most).');
        if (r.resultat === 'envoyee') notifier(autre, 'casino_social', { type: 'demande', nom: p.nom });
        if (r.resultat === 'amis') notifier(autre, 'casino_social', { type: 'ami', nom: p.nom });
        for (const u of [id.uid, autre]) notifier(u, 'casino_amis_maj', null);
        repondre(rappel, { ok: true, resultat: r.resultat, amis: await vueAmis(id.uid), casino: vue(id.uid) });
      } catch (e) {
        console.error('Casino : amis indisponibles :', e);
        erreur(rappel, 'Les amis sont indisponibles pour le moment, réessaie plus tard.', 'Friends are unavailable right now, try again later.');
      }
    }

    // Envoyer de l'argent à un ami du casino (sommes fixes, plafond par jour).
    socket.on('casino_envoyer', async (data: { uid?: unknown; montant?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const { id, p } = m;
      const dest = data?.uid;
      const montant = Number(data?.montant);
      if (typeof dest !== 'string' || !MONTANTS_ENVOI.includes(montant)) return erreur(rappel, 'Envoi impossible.', 'Invalid transfer.');
      if (!p.amis.includes(dest)) return erreur(rappel, 'Tu ne peux envoyer de l’argent qu’à tes amis du casino.', 'You can only send money to your casino friends.');
      const fiche = (await joueursCasino([dest]))[dest];
      if (!fiche) return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
      // Vérifié et débité d'un bloc (sans attente) : deux envois simultanés ne dépassent jamais le plafond.
      const jour = jourParis(horloge());
      const deja = envoisDuJour(p);
      if (deja + montant > ENVOI_MAX_JOUR) {
        const reste = Math.max(0, ENVOI_MAX_JOUR - deja);
        return erreur(rappel, `Plafond du jour : tu peux encore envoyer ${formatDollars(reste)}.`, `Daily limit: you can still send ${formatDollars(reste, true)}.`);
      }
      if (p.solde < montant) return erreur(rappel, 'Solde insuffisant.', 'Not enough money.');
      // Les dollars d'un dépannage ne partent pas chez un ami : après un dépannage, les envois reprennent demain.
      if (p.salonJ.depannage === jour) return erreur(rappel, 'Après un dépannage, les envois reprennent demain.', 'After a bailout, transfers resume tomorrow.');
      // Pareil pour les pourboires du Groom (sinon, des comptes à sec pourraient travailler pour un autre).
      if (p.salonJ.groom?.jour === jour && p.salonJ.groom.parties > 0) return erreur(rappel, 'Après un service de groom, les envois reprennent demain.', 'After a bellboy shift, transfers resume tomorrow.');
      mouvement(id.uid, p, -montant);
      p.envois = { jour, total: deja + montant };
      p.envoisAEcrire = true;
      const t = horloge();
      noterJournal(id.uid, { t, type: 'envoi', nom: fiche.nom, montant });
      verserHorsJeu(dest, montant);
      noterJournal(dest, { t, type: 'recu', nom: p.nom, montant });
      notifier(dest, 'casino_social', { type: 'recu', nom: p.nom, montant });
      repondre(rappel, { ok: true, envoisRestants: ENVOI_MAX_JOUR - deja - montant, casino: vue(id.uid) });
    });

    socket.on('casino_defis', async (_data: unknown, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      repondre(rappel, { ok: true, defis: defis.vuesDe(m.id.uid) });
    });

    socket.on('casino_defi_lancer', async (data: { uid?: unknown; jeu?: unknown; duree?: unknown; mise?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const { id, p } = m;
      const dest = data?.uid;
      if (typeof dest !== 'string') return erreur(rappel, 'Défi impossible.', 'Invalid challenge.');
      const fiche = (await joueursCasino([dest]))[dest];
      if (!fiche) return erreur(rappel, 'Joueur introuvable.', 'Player not found.');
      const r = defis.lancer({ uid: id.uid, nom: p.nom, avatar: p.avatar }, { uid: dest, nom: fiche.nom, avatar: fiche.avatar }, data?.jeu, data?.duree, data?.mise);
      if (!r.ok) return erreur(rappel, ...r.erreur);
      repondre(rappel, { ok: true, defi: r.defi, casino: vue(id.uid) });
    });

    socket.on('casino_defi_repondre', async (data: { id?: unknown; accepter?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const r = defis.repondre(m.id.uid, data?.id, data?.accepter === true);
      if (!r.ok) return erreur(rappel, ...r.erreur);
      repondre(rappel, { ok: true, defi: r.defi, casino: vue(m.id.uid) });
    });

    socket.on('casino_defi_annuler', async (data: { id?: unknown } = {}, rappel?: Rappel) => {
      const m = await auSalon(rappel);
      if (!m) return;
      const r = defis.annuler(m.id.uid, data?.id);
      if (!r.ok) return erreur(rappel, ...r.erreur);
      repondre(rappel, { ok: true, defi: r.defi, casino: vue(m.id.uid) });
    });
  }

  /**
   * Un invité passe sur son compte : ce qui attend est écrit, puis sa progression au casino est déplacée d'un bloc.
   * Les deux portes sont oubliées (relues au prochain passage).
   */
  async function transfererInvite(de: string, vers: string): Promise<'fait' | 'deja' | 'vide'> {
    if (portes.has(de)) await ecrire(de);
    const p = portes.get(de);
    if (p?.occupe || p?.ecrituresEnVol || p?.enAttente) return 'vide';
    const r = await comptes.transfererCasino(de, vers);
    if (r === 'fait') {
      for (const uid of [de, vers]) {
        const porte = portes.get(uid);
        if (porte?.minuterie) clearTimeout(porte.minuterie);
        portes.delete(uid);
        createurs.delete(uid);
      }
      riches.delete(de);
    }
    return r;
  }

  return { brancher, vider, estCreateur, tableDe, tableComplete, transfererInvite };
}
