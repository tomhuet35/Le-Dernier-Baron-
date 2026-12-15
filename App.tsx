import { CADEAU_COMPTE } from '../../shared/hotel';
import { CATEGORIES_GAGES, NIVEAUX_SOIREE, NOMS_CATEGORIES_GAGES, NOMS_NIVEAUX_SOIREE, TEXTES_CATEGORIES_GAGES, TEXTES_NIVEAUX_SOIREE, type CategorieGage, type NiveauSoiree } from '../../shared/soiree';
import './baronSoiree.css';
import { createPortal } from 'react-dom';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_JOUEURS, MIN_JOUEURS, NB_AVATARS } from '../../shared/config';
import { estWeekendXpDouble, tapisActif, TRANCHES, type IdTapis } from '../../shared/niveaux';
import { NOM_NIVEAU_BOT_EN, NOM_STYLE_BOT_EN, TRANCHES_EN } from '../../shared/langue';
import { EN, pluriel, tr } from './traduction';
import type { Invitation, ListeAmis, MeneurSemaine, ProfilCompte, ProfilPublic, RecompenseSemaine, VueClasse, VueClassement, VueSalon } from '../../shared/types';
import type { ConfigComptes, Utilisateur } from './connexion';
import { NIVEAUX_BOT, NOM_NIVEAU_BOT, NOM_STYLE_BOT, STYLES_BOT } from '../../shared/robot';
import {
  BadgeNiveau,
  CarteBadgeCreateur,
  CarteCompte,
  FenetreAmis,
  FenetreConnexion,
  FenetreProfil,
  FicheJoueur,
  SectionInviterAmis,
  type EtatCompte,
  type ModuleConnexion,
} from './Profil';
import { socket } from './socket';
import { Table } from './Table';
import { FenetreRegles } from './Regles';
import { FenetreReglages, useReglages } from './Reglages';
import { lireReglages } from './reglages';
import { ESPACE, configServeur, ecouterServiceWorker, rattacherNotifications, useInstallation } from './appli';
import { tutorielDejaVu } from './Tutoriel';
import { FenetreSignalementGlobale } from './Moderation';
import { AVATARS } from './textes';
import { BoutonMusique, Chat, Couronne, CouronneRang, Defilant, Fenetre, IconeImage, IconeMusique, jouerEffet, useMusique } from './ui';
import { BanniereBaron, CelebrationRecompense, FenetreClassement } from './Classement';
import { BoutonRoulette, FenetreRoulette } from './RouletteDuJour';
import type { GainRoulette } from '../../shared/roulette';
import { EntreeCasino } from './ChargementCasino';

/** Salon privé du casino (comptes Créateur) : chargé à part, seulement quand un créateur l'ouvre (derrière sa page de chargement). */
const chargerCasino = () => import('./Casino');
const Casino = lazy(chargerCasino);

/** Clé dorée du Salon privé (l'image icone-salon.webp la remplace dès qu'elle est en ligne). */
function IconeSalon() {
  const [echec, setEchec] = useState(false);
  if (!echec) return <img className="menu-icone menu-icone-salon" src="/cartes/icone-salon.webp" alt="" draggable={false} onError={() => setEchec(true)} />;
  return (
    <svg className="menu-icone menu-icone-salon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="cle-or" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2c6" />
          <stop offset="0.5" stopColor="#d2a85a" />
          <stop offset="1" stopColor="#8a6424" />
        </linearGradient>
      </defs>
      <g transform="rotate(-35 32 32)" fill="url(#cle-or)" stroke="#5a3d12" strokeWidth="1.2">
        <path d="M14 22 L18 14 L22 20 L26 12 L30 20 L34 14 L38 22 Z" />
        <circle cx="26" cy="31" r="9" />
        <rect x="24" y="38" width="4.5" height="20" rx="1.5" />
        <rect x="28" y="49" width="7" height="3.5" />
        <rect x="28" y="54" width="5" height="3.5" />
      </g>
      <circle cx="21.5" cy="34.5" r="3.6" fill="#1b120c" transform="rotate(-35 32 32)" />
    </svg>
  );
}

type Reponse = {
  ok: boolean;
  erreur?: string;
  message?: string;
  resultat?: string;
  code?: string;
  jeton?: string;
  joueurId?: string;
  profil?: ProfilCompte | ProfilPublic | null;
  liste?: ListeAmis | null;
  classement?: VueClassement;
  roulette?: { case: number; gain: GainRoulette; niveauAvant: number; niveau: number };
  recompense?: RecompenseSemaine;
  classe?: VueClasse;
  /** Casino : identité d'invité confirmée (et son identifiant). */
  invite?: boolean;
  uid?: string;
  /** Casino : passage de la progression d'invité sur le compte. */
  transfert?: 'fait' | 'deja' | 'vide';
};
export type Appel = (evenement: string, data?: unknown) => Promise<Reponse>;
export type EnLigne = { joueurs: number; enAttente: number; baron?: MeneurSemaine | null };

/** Ce dont les écrans ont besoin pour les amis. */
export interface EtatAmis {
  liste: ListeAmis | null;
  recharger: () => void;
  inviter: (code: string) => void;
  /** Regarder en direct la partie d'un ami (depuis l'accueil). */
  regarder?: (code: string) => Promise<boolean>;
}

/** Envoi au serveur sans message d'erreur à l'écran (pour les échanges automatiques du compte). */
function demander(evenement: string, data?: unknown): Promise<Reponse> {
  return new Promise((ok) => {
    if (!socket.connected) return ok({ ok: false });
    socket.timeout(8000).emit(evenement, data ?? {}, (err: unknown, r: Reponse) => ok(err ? { ok: false, erreur: tr('Le serveur ne répond pas.', 'The server is not responding.') } : r));
  });
}

const CLE_SESSION = 'ldb-session';
const CLE_NOM = 'ldb-nom';
/** Casino : la clé secrète de l'invité (sa progression, sans compte, est rattachée à cet appareil). */
const CLE_INVITE = 'bf-invite';
/**
 * Casino : l'invité de cet appareil est en veille (on s'est connecté à un compte ici). Il ne reprend plus tout seul,
 * même après une déconnexion : seul « Jouer sans compte » le réveille, avec sa progression.
 */
const CLE_INVITE_VEILLE = 'bf-invite-veille';
/** Casino : le joueur a déjà été prévenu que son compte gardait sa propre progression. */
const CLE_INVITE_PREVENU = 'bf-invite-prevenu';
function nouvelleCleInvite(): string {
  const octets = new Uint8Array(32);
  crypto.getRandomValues(octets);
  return btoa(String.fromCharCode(...octets)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function lire(cle: string): string | null {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
}
function ecrire(cle: string, valeur: string | null) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, valeur);
  } catch {
    /* stockage indisponible : la reconnexion automatique ne marchera simplement pas */
  }
}
const parametres = new URLSearchParams(location.search);
/** Code du salon présent dans l'adresse (lien d'invitation), relu à chaque fois : il disparaît quand on quitte une partie. */
const salonDansAdresse = () => new URLSearchParams(location.search).get('salon');

export function App() {
  const [salon, setSalon] = useState<VueSalon | null>(null);
  const salonRef = useRef<VueSalon | null>(null);
  salonRef.current = salon;
  const [connecte, setConnecte] = useState(socket.connected);
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [reprise, setReprise] = useState(!!lire(CLE_SESSION));
  const [enLigne, setEnLigne] = useState<EnLigne | null>(null);
  // Salon de la classe (Master IES) : ouvert depuis l'accueil, on y revient après la partie tirée au sort.
  const [classeOuverte, setClasseOuverte] = useState(false);
  const classeOuverteRef = useRef(false);
  classeOuverteRef.current = classeOuverte;
  const [classe, setClasse] = useState<VueClasse | null>(null);
  const classeRef = useRef<VueClasse | null>(null);
  classeRef.current = classe;

  const oublier = useCallback(() => {
    ecrire(CLE_SESSION, null);
    setSalon(null);
    history.replaceState(null, '', '/');
  }, []);

  useEffect(() => {
    const reprendre = () => {
      setConnecte(true);
      // Salon de la classe ouvert : on s'y réabonne (et on reprend sa place au tirage).
      if (classeOuverteRef.current) {
        const etaitMembre = classeRef.current?.moi;
        socket.emit(etaitMembre ? 'classe_entrer' : 'classe_ouvrir', etaitMembre ? { nom: lire(CLE_NOM) ?? '' } : {}, (r: Reponse) => {
          if (r.ok && r.classe) setClasse(r.classe);
        });
      }
      // Je regardais la partie d'un ami : la connexion a été coupée, on revient à l'accueil.
      const regarde = salonRef.current?.spectateur;
      if (regarde) {
        setSalon(null);
        setInfo(tr(`Connexion perdue : tu ne regardes plus la partie de ${regarde.ami}.`, `Connection lost: you are no longer watching ${regarde.ami}’s game.`));
      }
      const brut = lire(CLE_SESSION);
      if (!brut) return setReprise(false);
      try {
        socket.emit('reprendre', JSON.parse(brut), (r: Reponse) => {
          if (!r.ok) oublier();
          setReprise(false);
        });
      } catch {
        oublier();
        setReprise(false);
      }
    };
    const surSalon = (v: VueSalon) => setSalon(v);
    const surEnLigne = (e: EnLigne) => setEnLigne(e);
    const surDeconnexion = () => setConnecte(false);
    const surExclu = () => {
      oublier();
      setMessage(tr("L'hôte t'a retiré du salon.", 'The host removed you from the room.'));
    };
    // Revanche lancée sans moi (je ne l'avais pas acceptée), ou fin de la partie que je regardais : retour à l'accueil.
    const surSorti = (d?: { raison?: string }) => {
      oublier();
      setInfo(
        d?.raison === 'regarder_fin'
          ? tr('La partie que tu regardais est terminée.', 'The game you were watching has ended.')
          : tr('La revanche a commencé sans toi.', 'The rematch started without you.'),
      );
    };
    const surClasse = (v: VueClasse) => setClasse(v);
    // Tiré au sort dans le salon de la classe : la place est gardée pour la reconnexion automatique.
    const surTire = (d: { code: string; jeton: string }) => {
      ecrire(CLE_SESSION, JSON.stringify({ code: d.code, jeton: d.jeton }));
      history.replaceState(null, '', `/?salon=${d.code}`);
      jouerEffet('lancement');
      setInfo(tr('Tu as été tiré au sort : à toi de jouer !', 'You have been drawn: your turn to play!'));
    };
    socket.on('classe', surClasse);
    socket.on('classe_tire', surTire);
    socket.on('sorti', surSorti);
    socket.on('connect', reprendre);
    socket.on('disconnect', surDeconnexion);
    socket.on('salon', surSalon);
    socket.on('exclu', surExclu);
    socket.on('en_ligne', surEnLigne);
    if (socket.connected) reprendre();
    return () => {
      socket.off('connect', reprendre);
      socket.off('disconnect', surDeconnexion);
      socket.off('salon', surSalon);
      socket.off('exclu', surExclu);
      socket.off('sorti', surSorti);
      socket.off('en_ligne', surEnLigne);
      socket.off('classe', surClasse);
      socket.off('classe_tire', surTire);
    };
  }, [oublier]);

  useEffect(() => {
    if (!message) return;
    jouerEffet('erreur');
    const t = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(t);
  }, [message]);
  useEffect(() => {
    if (!info) return;
    const t = window.setTimeout(() => setInfo(null), 3000);
    return () => window.clearTimeout(t);
  }, [info]);

  const appel: Appel = useCallback(
    (evenement, data) =>
      new Promise((ok) => {
        if (!socket.connected) {
          setMessage(tr('Connexion perdue, nouvelle tentative…', 'Connection lost, retrying…'));
          return ok({ ok: false });
        }
        // Nouvelle partie privée ou tutoriel : la vitesse des ordinateurs choisie dans les Réglages.
        const envoi = evenement === 'creer' || evenement === 'tutoriel' ? { ...(data ?? {}), vitesse: lireReglages().vitesse } : (data ?? {});
        socket.timeout(8000).emit(evenement, envoi, (err: unknown, r: Reponse) => {
          if (err) {
            setMessage(tr('Le serveur ne répond pas.', 'The server is not responding.'));
            return ok({ ok: false });
          }
          if (!r.ok && r.erreur) setMessage(r.erreur);
          if (r.ok && r.message) setInfo(r.message);
          if (r.ok && r.code && r.jeton) {
            ecrire(CLE_SESSION, JSON.stringify({ code: r.code, jeton: r.jeton }));
            history.replaceState(null, '', `/?salon=${r.code}${parametres.has('test') ? '&test=1' : ''}`);
          }
          ok(r);
        });
      }),
    [],
  );

  // Vitesse des ordinateurs changée dans les Réglages : appliquée tout de suite à ma partie privée (si j'en suis l'hôte) ou au tutoriel.
  const vitesse = useReglages().vitesse;
  const premiereVitesse = useRef(true);
  useEffect(() => {
    if (premiereVitesse.current) {
      premiereVitesse.current = false;
      return;
    }
    const s = salonRef.current;
    if (s && !s.publique && !s.spectateur && (s.hoteId === s.moi || s.tutoriel)) socket.emit('vitesse', { vitesse });
  }, [vitesse]);

  const quitter = async () => {
    await appel('quitter');
    oublier();
  };

  // ----- Compte joueur (Firebase), seulement si le serveur l'a configuré -----
  const [module, setModule] = useState<ModuleConnexion | null>(null);
  const [pret, setPret] = useState(false);
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [profil, setProfil] = useState<ProfilCompte | null>(null);
  // XP du classement de la semaine dernière, reçue à la connexion : fêtée dès que le joueur est à l'accueil.
  const [recompense, setRecompense] = useState<RecompenseSemaine | null>(null);
  const [chargement, setChargement] = useState(false);
  const moduleRef = useRef<ModuleConnexion | null>(null);
  const utilisateurRef = useRef<Utilisateur | null>(null);
  // Casino : identité d'invité (sans compte) confirmée par le serveur.
  const [uidInvite, setUidInvite] = useState<string | null>(null);
  const uidInviteRef = useRef<string | null>(null);
  uidInviteRef.current = uidInvite;
  /** L'identité confirmée par le serveur (compte ou invité) : le casino se recharge quand elle change. */
  const [identite, setIdentite] = useState<string | null>(null);
  /** Le téléphone sait-il déjà s'il est connecté à un compte ? (Il le retrouve un instant après le chargement.) */
  const authConnueRef = useRef(false);

  /** Présente le compte connecté au serveur (à chaque connexion du téléphone ou changement de compte). */
  const identifier = useCallback(async () => {
    const m = moduleRef.current;
    // Tant que le compte de ce téléphone n'est pas retrouvé, on attend : sinon un compte connecté passerait pour un invité.
    if (!m || !socket.connected || !authConnueRef.current) return;
    const cleInvite = ESPACE === 'casino' ? lire(CLE_INVITE) : null;
    if (!utilisateurRef.current) {
      if (cleInvite && !lire(CLE_INVITE_VEILLE)) {
        // Casino sans compte : l'appareil se présente avec sa clé d'invité.
        setChargement(true);
        const r = await demander('identifier', { invite: cleInvite });
        setChargement(false);
        if (r.ok && r.invite) {
          setUidInvite(typeof r.uid === 'string' ? r.uid : null);
          setIdentite(typeof r.uid === 'string' ? r.uid : null);
          setProfil((r.profil as ProfilCompte | null | undefined) ?? null);
        } else if (!r.ok && r.erreur && r.erreur !== 'Patiente une seconde.' && r.erreur !== 'Wait a second.') setMessage(r.erreur);
        return;
      }
      setUidInvite(null);
      setIdentite(null);
      setProfil(null);
      await demander('identifier', { jeton: '' });
      return;
    }
    setChargement(true);
    const jeton = await m.jeton().catch(() => null);
    const r = jeton
      ? await demander('identifier', cleInvite ? { jeton, invite: cleInvite } : { jeton })
      : { ok: false, erreur: tr('Session expirée : reconnecte-toi à ton compte.', 'Session expired: please sign in again.') };
    setChargement(false);
    if (r.ok) {
      setUidInvite(null);
      setIdentite(utilisateurRef.current?.uid ?? null);
      // Un compte s'est connecté sur cet appareil : son invité ne reprendra plus tout seul.
      if (cleInvite) ecrire(CLE_INVITE_VEILLE, '1');
      setProfil((r.profil as ProfilCompte | null | undefined) ?? null);
      // Invité qui se connecte : sa progression au casino a suivi (ou son compte avait déjà la sienne).
      if (r.transfert === 'fait') {
        ecrire(CLE_INVITE, null);
        setInfo(tr('Ta progression d’invité a rejoint ton compte !', 'Your guest progress has moved to your account!'));
      } else if (r.transfert === 'vide') ecrire(CLE_INVITE, null);
      else if (r.transfert === 'deja' && !lire(CLE_INVITE_PREVENU)) {
        ecrire(CLE_INVITE_PREVENU, '1');
        setMessage(tr('Ton compte avait déjà sa progression au casino : il la garde. Celle d’invité reste sur cet appareil.', 'Your account already had casino progress: it keeps it. Your guest progress stays on this device.'));
      }
    }
    if (r.ok && r.recompense) setRecompense(r.recompense);
    else if (!r.ok && r.erreur && r.erreur !== 'Patiente une seconde.' && r.erreur !== 'Wait a second.') setMessage(r.erreur);
  }, []);

  const rafraichir = useCallback(async () => {
    if (!utilisateurRef.current && !uidInviteRef.current) return;
    const r = await demander('profil');
    if (r.ok && r.profil) setProfil(r.profil as ProfilCompte);
    if (r.ok && r.recompense) setRecompense(r.recompense);
    else if (!r.ok) void identifier();
  }, [identifier]);

  useEffect(() => {
    let arreter: (() => void) | null = null;
    let annule = false;
    configServeur()
      .then(async (config) => {
        if (!config?.firebase || annule) return;
        const m = await import('./connexion');
        if (annule) return;
        m.demarrer(config as ConfigComptes);
        moduleRef.current = m;
        setModule(m);
        arreter = m.suivre((u) => {
          authConnueRef.current = true;
          utilisateurRef.current = u;
          setUtilisateur(u);
          setPret(true);
          void identifier();
        });
      })
      .catch(() => undefined);
    socket.on('connect', identifier);
    return () => {
      annule = true;
      arreter?.();
      socket.off('connect', identifier);
    };
  }, [identifier]);

  // Retour à l'accueil ou victoires enregistrées : le profil est remis à jour.
  const etatEnregistrement = salon?.enregistrement?.etat;
  const dansUnSalon = !!salon;
  useEffect(() => {
    if (etatEnregistrement === 'fait' || !dansUnSalon) void rafraichir();
  }, [etatEnregistrement, dansUnSalon, rafraichir]);

  // ----- Amis et invitations -----
  const [listeAmis, setListeAmis] = useState<ListeAmis | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const connectePourAmis = !!profil;
  const chargerAmis = useCallback(async () => {
    if (!utilisateurRef.current) return setListeAmis(null);
    const r = await demander('amis');
    if (r.ok && r.liste) setListeAmis(r.liste);
  }, []);
  useEffect(() => {
    if (connectePourAmis) void chargerAmis();
    else setListeAmis(null);
  }, [connectePourAmis, chargerAmis]);
  useEffect(() => {
    const surMaj = () => void chargerAmis();
    const surInvitation = (inv: Invitation) => {
      jouerEffet('invitation');
      setInvitations((l) => [...l.filter((x) => x.code !== inv.code), inv]);
    };
    socket.on('amis_maj', surMaj);
    socket.on('invitation', surInvitation);
    // Notification d'invitation touchée alors que le jeu était déjà ouvert.
    const arreterSw = ecouterServiceWorker(surInvitation);
    return () => {
      socket.off('amis_maj', surMaj);
      socket.off('invitation', surInvitation);
      arreterSw();
    };
  }, [chargerAmis]);
  // Connexion au compte : les notifications déjà activées sur ce téléphone suivent le compte connecté.
  useEffect(() => {
    // Notifications d'invitation du Dernier Baron : jamais rattachées au site du casino (elles ouvriraient le casino).
    if (connectePourAmis && ESPACE === 'baron') void rattacherNotifications();
  }, [connectePourAmis]);
  // Nouvelle demande d'ami reçue : petite notification sonore.
  const demandesConnues = useRef<number | null>(null);
  const nbDemandes = listeAmis?.recues.length ?? null;
  useEffect(() => {
    const avant = demandesConnues.current;
    demandesConnues.current = nbDemandes;
    if (avant !== null && nbDemandes !== null && nbDemandes > avant) jouerEffet('ami');
  }, [nbDemandes]);
  // Une invitation expire au bout de 2 minutes.
  useEffect(() => {
    if (!invitations.length) return;
    const t = window.setInterval(() => setInvitations((l) => l.filter((x) => Date.now() - x.heure < 120_000)), 5000);
    return () => window.clearInterval(t);
  }, [invitations.length]);

  const pseudo = () => (lire(CLE_NOM) || profil?.nom || tr('Joueur', 'Player')).slice(0, 16);
  const inviter = useCallback(
    async (code: string) => {
      const s = salonRef.current;
      // Pas encore de partie privée : on en ouvre une, puis on invite.
      if (!s || s.publique || s.partie) {
        const r = await appel('creer', { nom: (lire(CLE_NOM) || profil?.nom || tr('Joueur', 'Player')).slice(0, 16) });
        if (!r.ok) return;
      }
      await appel('inviter', { code });
    },
    [appel, profil?.nom],
  );
  // Regarder un ami jouer : le salon d'attente éventuel est quitté, et rien n'est gardé pour la reconnexion automatique.
  const regarder = useCallback(
    async (code: string) => {
      const r = await appel('regarder', { code });
      if (r.ok) {
        ecrire(CLE_SESSION, null);
        history.replaceState(null, '', '/');
      }
      return r.ok;
    },
    [appel],
  );
  // Salon privé du casino : seulement pour les comptes Créateur, et jamais pendant une partie.
  // Sur le site du casino, le salon s'ouvre tout seul dès que le compte est reconnu.
  const [casinoOuvert, setCasinoOuvert] = useState(ESPACE === 'casino');
  // Invitation à une table du Salon privé : le casino s'ouvre et rejoint la table de l'ami.
  const [casinoInvitation, setCasinoInvitation] = useState<{ id: string; jeu: 'blackjack' | 'roulette' | 'poker'; code: string } | null>(null);
  const rejoindreInvitation = async (inv: Invitation) => {
    setInvitations((l) => l.filter((x) => x.id !== inv.id));
    if (inv.casino) {
      if (!profil?.createur) return;
      setCasinoInvitation({ id: inv.id, jeu: inv.casino, code: inv.code });
      setCasinoOuvert(true);
      return;
    }
    await appel('rejoindre', { code: inv.code, nom: pseudo() });
  };
  // Fonctions stables : sinon chaque nouvelle liste relancerait un chargement, sans fin.
  const rechargerAmis = useCallback(() => void chargerAmis(), [chargerAmis]);
  const inviterAmi = useCallback((c: string) => void inviter(c), [inviter]);
  const amis: EtatAmis = useMemo(() => ({ liste: listeAmis, recharger: rechargerAmis, inviter: inviterAmi, regarder }), [listeAmis, rechargerAmis, inviterAmi, regarder]);
  const enPartie = !!salon?.partie && salon.partie.phase !== 'FIN_DE_PARTIE';

  // Son de lancement : quand on passe du salon (ou d'une fin de partie) à une nouvelle partie,
  // jamais quand on revient dans une partie déjà en cours après avoir rechargé la page.
  const etatPrecedent = useRef<string>('aucun');
  const partie = salon?.partie ?? null;
  const etatActuel = !salon ? 'aucun' : !partie ? 'salon' : partie.phase;
  useEffect(() => {
    const avant = etatPrecedent.current;
    etatPrecedent.current = etatActuel;
    const nouvellePartie = (avant === 'salon' || avant === 'FIN_DE_PARTIE') && etatActuel !== 'salon' && etatActuel !== 'aucun' && etatActuel !== 'FIN_DE_PARTIE';
    if (nouvellePartie) jouerEffet('lancement');
  }, [etatActuel]);

  // Récompense de niveau : le joueur pose un tapis débloqué (le serveur vérifie le niveau).
  const poserTapis = useCallback(
    async (tapis: IdTapis) => {
      const r = await appel('tapis', { tapis });
      if (r.ok && r.profil) setProfil(r.profil as ProfilCompte);
      return r.ok;
    },
    [appel],
  );

  const compte: EtatCompte = useMemo(
    () => ({
      actif: !!module,
      pret,
      module,
      utilisateur,
      uid: utilisateur?.uid ?? uidInvite,
      invite: !utilisateur && !!uidInvite,
      jouerInvite: () => {
        ecrire(CLE_INVITE_VEILLE, null);
        if (!lire(CLE_INVITE)) ecrire(CLE_INVITE, nouvelleCleInvite());
        void identifier();
      },
      profil,
      chargement,
      rafraichir: () => void rafraichir(),
      apresInscription: () => window.setTimeout(() => void identifier(), 900),
      majProfil: setProfil,
    }),
    [module, pret, utilisateur, uidInvite, profil, chargement, rafraichir, identifier],
  );

  const finInvitationCasino = useCallback(() => setCasinoInvitation(null), []);
  const quitterCasino = useCallback((m?: string) => {
    setCasinoOuvert(false);
    if (m) setMessage(m);
  }, []);
  // Entrée du Salon privé depuis Le Dernier Baron (badge Créateur), tant que ce serveur fait aussi tourner le casino.
  const [casinoIci, setCasinoIci] = useState(false);
  useEffect(() => {
    if (ESPACE === 'baron') void configServeur().then((c) => setCasinoIci(c?.casino === true));
  }, []);
  const ouvrirCasino = ESPACE === 'baron' && casinoIci && profil?.createur ? () => setCasinoOuvert(true) : undefined;
  const ouvrirClasse = useCallback(async () => {
    setClasseOuverte(true);
    const r = await appel('classe_ouvrir');
    if (r.ok && r.classe) setClasse(r.classe);
  }, [appel]);
  const fermerClasse = useCallback(() => {
    setClasseOuverte(false);
    setClasse(null);
    void appel('classe_fermer');
  }, [appel]);

  let ecran;
  if (ESPACE === 'casino') {
    if (casinoOuvert && profil)
      ecran = (
        <EntreeCasino
          module={chargerCasino}
          enfants={(pret) => (
            <Suspense fallback={null}>
              <Casino key={identite ?? 'casino'} appel={appel} compte={compte} onQuitter={quitterCasino} invitation={casinoInvitation} onInvitation={finInvitationCasino} onPret={pret} />
            </Suspense>
          )}
        />
      );
    else ecran = <PorteCasino compte={compte} entrer={() => setCasinoOuvert(true)} />;
  } else if (salon?.partie) ecran = <Table salon={salon} appel={appel} quitter={quitter} tapis={tapisActif(profil?.tapis, profil?.xp ?? 0)} poserTapis={poserTapis} />;
  else if (salon?.spectateur) ecran = <div className="chargement">{tr('Connexion à la partie…', 'Connecting to the game…')}</div>;
  else if (salon) ecran = <Lobby salon={salon} appel={appel} quitter={quitter} compte={compte} amis={amis} />;
  else if (reprise) ecran = <div className="chargement">{tr('Connexion à la partie…', 'Connecting to the game…')}</div>;
  else if (classeOuverte) ecran = <SalonClasse vue={classe} appel={appel} compte={compte} majVue={setClasse} fermer={fermerClasse} />;
  else if (casinoOuvert && profil?.createur)
    ecran = (
      <EntreeCasino
        module={chargerCasino}
        enfants={(pret) => (
          <Suspense fallback={null}>
            <Casino key={identite ?? 'casino'} appel={appel} compte={compte} onQuitter={quitterCasino} invitation={casinoInvitation} onInvitation={finInvitationCasino} onPret={pret} />
          </Suspense>
        )}
      />
    );
  else ecran = <Accueil appel={appel} compte={compte} enLigne={enLigne} amis={amis} ouvrirCasino={ouvrirCasino} ouvrirClasse={() => void ouvrirClasse()} />;

  return (
    <>
      {ecran}
      {!salon && !reprise && <PopupInstallation />}
      {salon && !salon.partie && <Chat salon={salon} appel={appel} />}
      {recompense && !salon && !reprise && <CelebrationRecompense recompense={recompense} onFermer={() => setRecompense(null)} />}
      {!connecte && <div className="bandeau-reseau">{tr('Connexion perdue. Reconnexion en cours…', 'Connection lost. Reconnecting…')}</div>}
      {!enPartie && invitations.length > 0 && (
        <div className="invitations" role="status">
          {invitations.map((inv) => (
            <div key={inv.id} className="invitation">
              <IconeImage nom="invitation" repli="✉️" className="invitation-icone" />
              <p>
                <strong>{inv.de}</strong>{' '}
                {inv.casino === 'roulette'
                  ? tr('t’invite à sa table de roulette du Salon privé.', 'invites you to their roulette table in the private lounge.')
                  : inv.casino === 'poker'
                    ? tr('t’invite à sa table de poker du Salon privé.', 'invites you to their poker table in the private lounge.')
                    : inv.casino === 'blackjack'
                    ? tr('t’invite à sa table de blackjack du Salon privé.', 'invites you to their blackjack table in the private lounge.')
                    : tr('t’invite à sa partie privée.', 'invites you to their private game.')}
              </p>
              <div className="rangee">
                <button type="button" className="petit principal" onClick={() => void rejoindreInvitation(inv)}>
                  {tr('Rejoindre', 'Join')}
                </button>
                <button type="button" className="petit" onClick={() => setInvitations((l) => l.filter((x) => x.id !== inv.id))}>
                  {tr('Plus tard', 'Later')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <FenetreSignalementGlobale />
      {message && (
        <div className="toast" role="status" onClick={() => setMessage(null)}>
          {message}
        </div>
      )}
      {info && !message && (
        <div className="toast info" role="status" onClick={() => setInfo(null)}>
          {info}
        </div>
      )}
    </>
  );
}

/** Site du casino : la porte d'entrée (connexion), avant le salon. Réservé aux comptes membres du Salon privé. */
function PorteCasino({ compte, entrer }: { compte: EtatCompte; entrer: () => void }) {
  const [fenetre, setFenetre] = useState<'connexion' | 'inscription' | null>(null);
  const { profil } = compte;
  const liensCompte = (
    <div className="porte-liens">
      <button type="button" className="porte-lien" onClick={() => setFenetre('inscription')}>
        {tr('Créer un compte', 'Create an account')}
      </button>
      <span aria-hidden="true">·</span>
      <button type="button" className="porte-lien" onClick={() => setFenetre('connexion')}>
        {tr('Se connecter', 'Sign in')}
      </button>
    </div>
  );
  const cadeauCompte = (
    <p className="porte-cadeau">
      🎁 {tr(
        `Crée ton compte : ${CADEAU_COMPTE.dollars.toLocaleString('fr-FR')} $ et ${CADEAU_COMPTE.rubis} rubis offerts, et ta progression sur tous tes appareils.`,
        `Create your account: $${CADEAU_COMPTE.dollars.toLocaleString('en-US')} and ${CADEAU_COMPTE.rubis} rubies free, and your progress on all your devices.`,
      )}
    </p>
  );
  let contenu;
  if (!compte.pret || compte.chargement || (compte.utilisateur && !profil)) contenu = <p className="porte-info">{tr('Ouverture des portes…', 'Opening the doors…')}</p>;
  else if (!compte.actif) contenu = <p className="porte-info">{tr('Le casino est fermé pour le moment.', 'The casino is closed for now.')}</p>;
  else if (!profil)
    contenu = (
      <>
        <button type="button" className="porte-bouton" onClick={compte.jouerInvite}>
          {tr('Jouer sans compte', 'Play without an account')}
        </button>
        <p className="porte-note">{tr('Ta progression est gardée sur cet appareil.', 'Your progress is kept on this device.')}</p>
        {liensCompte}
        {cadeauCompte}
      </>
    );
  else
    contenu = (
      <>
        <button type="button" className="porte-bouton" onClick={entrer}>
          {tr('Entrer dans le salon', 'Enter the lounge')}
        </button>
        {compte.invite ? (
          <>
            <p className="porte-note">{tr('Tu joues en invité : ta progression est gardée sur cet appareil.', 'You are playing as a guest: your progress is kept on this device.')}</p>
            {liensCompte}
            {cadeauCompte}
          </>
        ) : (
          <button type="button" className="porte-lien" onClick={() => void compte.module?.deconnecter()}>
            {tr('Se déconnecter', 'Sign out')}
          </button>
        )}
      </>
    );
  return (
    <main className="porte-casino">
      <img className="porte-logo" src="/cartes/logo-appli-casino.webp" alt="Baron's Fortune" draggable={false} />
      <h1>Baron&rsquo;s Fortune</h1>
      <p className="porte-sous-titre">{tr('Le casino du Grand Hôtel du Baron', 'The Grand Hôtel du Baron casino')}</p>
      {contenu}
      <p className="porte-mention">{tr('Argent fictif, sans aucune valeur réelle.', 'Play money, with no real value.')}</p>
      {fenetre && compte.module && (
        <FenetreConnexion module={compte.module} modeInitial={fenetre} pseudoInitial={lire(CLE_NOM) ?? ''} onFermer={() => setFenetre(null)} onInscrit={compte.apresInscription} />
      )}
    </main>
  );
}

function Accueil({
  appel,
  compte,
  enLigne,
  amis,
  ouvrirCasino,
  ouvrirClasse,
}: {
  appel: Appel;
  compte: EtatCompte;
  enLigne: EnLigne | null;
  amis: EtatAmis;
  ouvrirCasino?: () => void;
  ouvrirClasse: () => void;
}) {
  const [vue, setVue] = useState<'menu' | 'jouer'>(salonDansAdresse() ? 'jouer' : 'menu');
  const [fenetre, setFenetre] = useState<'menu' | 'profil' | 'amis' | 'classement' | 'roulette' | 'regles' | 'reglages' | 'connexion' | 'inscription' | null>(null);
  const [intro, setIntro] = useState<string | undefined>(undefined);
  const [musiqueActive, basculerMusique] = useMusique();
  const demandes = amis.liste?.recues.length ?? 0;
  const fermer = () => {
    setFenetre(null);
    setIntro(undefined);
  };
  /** Profil et Amis demandent un compte : sinon on propose de se connecter. */
  const ouvrirAvecCompte = (cible: 'profil' | 'amis' | 'roulette', texte: string) => {
    if (compte.utilisateur && compte.profil) return setFenetre(cible);
    if (!compte.actif) return setFenetre(null);
    setIntro(texte);
    setFenetre('connexion');
  };
  const fenetres = (
    <>
      {fenetre === 'menu' && (
        <Fenetre titre="Menu" onFermer={fermer}>
          <div className="menu-liste">
            <button
              type="button"
              className="menu-entree"
              onClick={() => ouvrirAvecCompte('profil', tr('Connecte-toi pour voir ton profil, tes victoires et ton niveau.', 'Sign in to see your profile, wins and level.'))}
            >
              <IconeImage nom="profil" repli="👤" className="menu-icone" />
              <span>{tr('Profil', 'Profile')}</span>
            </button>
            <button
              type="button"
              className="menu-entree"
              onClick={() => ouvrirAvecCompte('amis', tr('Crée un compte (gratuit) pour ajouter tes amis et les inviter à jouer.', 'Create a free account to add friends and invite them to play.'))}
            >
              <IconeImage nom="amis" repli="👥" className="menu-icone" />
              <span>{tr('Amis', 'Friends')}</span>
              {demandes > 0 && <span className="pastille-nombre">{demandes}</span>}
            </button>
            <button type="button" className="menu-entree" onClick={() => setFenetre('regles')}>
              <IconeImage nom="regles-rond" repli="📜" className="menu-icone" />
              <span>{tr('Règles', 'Rules')}</span>
            </button>
            <button type="button" className="menu-entree" onClick={() => setFenetre('reglages')}>
              <IconeMusique active={musiqueActive} />
              <span>{tr('Réglages', 'Settings')}</span>
            </button>
            {compte.actif && (
              <button type="button" className="menu-entree menu-entree-large" onClick={() => setFenetre('classement')}>
                <Couronne className="menu-icone menu-icone-couronne" />
                <span>{tr('Classement de la semaine', 'Weekly ranking')}</span>
              </button>
            )}
            {ouvrirCasino && (
              <button
                type="button"
                className="menu-entree menu-entree-large menu-entree-salon"
                onClick={() => {
                  fermer();
                  ouvrirCasino();
                }}
              >
                <IconeSalon />
                <span>{tr('Salon privé', 'Private lounge')}</span>
              </button>
            )}
          </div>
          {!compte.actif && <p className="discret">{tr('Les comptes joueurs ne sont pas activés sur ce serveur.', 'Player accounts are not enabled on this server.')}</p>}
        </Fenetre>
      )}
      {fenetre === 'profil' && <FenetreProfil compte={compte} appel={appel} onFermer={fermer} />}
      {fenetre === 'amis' && <FenetreAmis liste={amis.liste} appel={appel} recharger={amis.recharger} inviter={amis.inviter} regarder={amis.regarder} onFermer={fermer} />}
      {fenetre === 'classement' && <FenetreClassement appel={appel} onFermer={fermer} connecte={!!compte.profil} />}
      {fenetre === 'roulette' && <FenetreRoulette compte={compte} appel={appel} onFermer={fermer} />}
      {fenetre === 'regles' && <FenetreRegles onFermer={fermer} />}
      {fenetre === 'reglages' && <FenetreReglages onFermer={fermer} avecCompte={!!compte.profil} />}
      {(fenetre === 'connexion' || fenetre === 'inscription') && compte.module && (
        <FenetreConnexion
          module={compte.module}
          modeInitial={intro ? 'inscription' : fenetre}
          pseudoInitial={lire(CLE_NOM) ?? ''}
          onFermer={fermer}
          onInscrit={compte.apresInscription}
          intro={intro}
        />
      )}
    </>
  );
  if (vue === 'jouer') return <PageJouer appel={appel} compte={compte} enLigne={enLigne} retour={() => setVue('menu')} />;
  return (
    <main className="accueil menu-principal">
      <div className="menu-haut">
        <p className="en-ligne-info">
          <span className="point en-ligne" aria-hidden="true" />
          {enLigne ? tr(`${enLigne.joueurs} en ligne`, `${enLigne.joueurs} online`) : '…'}
        </p>
        {compte.actif && enLigne && <BanniereBaron baron={enLigne.baron ?? null} onOuvrir={() => setFenetre('classement')} />}
        <button type="button" className="bouton-menu bouton-texte-menu" onClick={() => setFenetre('menu')} aria-label={tr('Menu : profil, amis, règles et réglages', 'Menu: profile, friends, rules and settings')}>
          <span className="texte-menu">Menu</span>
          {demandes > 0 && <span className="pastille-nombre">{demandes}</span>}
        </button>
      </div>
      <h1 className="accueil-logo">
        <img src="/cartes/logo.webp" alt="Le Dernier Baron" width={900} height={450} />
      </h1>
      <p className="accroche">{tr('Huit nuits. Une seule couronne. Jeu de plis pour 3 à 6 joueurs.', 'Eight nights. One crown. A trick-taking game for 3 to 6 players.')}</p>
      {estWeekendXpDouble() && (
        <div className="bandeau-xp" role="status">
          <span className="bandeau-xp-badge">XP ×2</span>
          <span>
            {EN ? (
              <>
                <strong>Double XP weekend!</strong> Every online game earns twice the experience, until Sunday midnight (Paris time).
              </>
            ) : (
              <>
                <strong>Week-end XP double !</strong> Chaque partie en ligne rapporte deux fois plus d’expérience, jusqu’à dimanche minuit.
              </>
            )}
          </span>
        </div>
      )}
      <button
        type="button"
        className="bouton-jouer"
        onClick={() => {
          jouerEffet('jouer');
          setVue('jouer');
        }}
      >
        {tr('Jouer', 'Play')}
      </button>
      <button type="button" className="bouton-classe" onClick={ouvrirClasse}>
        <span className="bouton-classe-icone" aria-hidden="true">
          🎓
        </span>
        <span className="bouton-classe-texte">
          <strong>{tr('Salon de la classe', 'Class room')}</strong>
          <small>{tr('Master IES · tirage au sort d’une partie, un paquet de bonbons à gagner', 'Master IES · a game drawn at random, a bag of sweets to win')}</small>
        </span>
        <span aria-hidden="true">→</span>
      </button>
      <BoutonRoulette
        compte={compte}
        onOuvrir={() =>
          ouvrirAvecCompte('roulette', tr('Crée un compte (gratuit) pour tourner la roulette chaque jour et gagner de nouveaux personnages.', 'Create a free account to spin the wheel every day and win new characters.'))
        }
      />
      {!tutorielDejaVu() && (
        <button type="button" className="lien-tutoriel" onClick={() => void appel('tutoriel', { nom: (lire(CLE_NOM) || compte.profil?.nom || tr('Joueur', 'Player')).slice(0, 16) })}>
          {tr('Nouveau ? ', 'New? ')}
          <strong>{tr('Apprends à jouer en 3 nuits', 'Learn to play in 3 nights')}</strong> →
        </button>
      )}
      <CarteBadgeCreateur
        compte={compte}
        appel={appel}
        seConnecter={() => setFenetre('connexion')}
      />
      <CarteCompte compte={compte} appel={appel} contexte="accueil" pseudo={lire(CLE_NOM) ?? ''} />
      <LienInstallation ouvrirReglages={() => setFenetre('reglages')} />
      <footer className="accueil-pied">
        <a href="/confidentialite" className="lien-confidentialite">
          {tr('Confidentialité et mentions légales', 'Privacy and legal notice')}
        </a>
      </footer>
      {fenetres}
    </main>
  );
}

/**
 * Le salon de la classe (Master IES) : chacun le rejoint avec son pseudo ; un créateur du jeu tire au sort 6 joueurs et
 * la partie se lance aussitôt sur leurs téléphones. Les créateurs la projettent en direct, sans les cartes en main.
 * Le Dernier Baron gagne un paquet de bonbons.
 */
function SalonClasse({ vue, appel, compte, majVue, fermer }: { vue: VueClasse | null; appel: Appel; compte: EtatCompte; majVue: (v: VueClasse) => void; fermer: () => void }) {
  const [nom, setNom] = useState(() => lire(CLE_NOM) || compte.profil?.nom?.slice(0, 16) || '');
  const [occupe, setOccupe] = useState(false);
  const action = async (evenement: string, data?: unknown) => {
    setOccupe(true);
    const r = await appel(evenement, data);
    setOccupe(false);
    if (r.ok && r.classe) majVue(r.classe);
    return r;
  };
  const rejoindre = async () => {
    ecrire(CLE_NOM, nom.trim());
    const r = await action('classe_entrer', { nom });
    if (r.ok) jouerEffet('jeton');
  };
  const membres = vue?.membres ?? [];
  const partie = vue?.partie ?? null;
  const enCours = !!partie && !partie.terminee;
  const nbTires = Math.min(6, membres.length);
  return (
    <main className="accueil salon-classe">
      <div className="menu-haut">
        <button type="button" className="bouton-retour" onClick={fermer}>
          ← Menu
        </button>
        <h1 className="titre-page">{tr('Salon de la classe', 'Class room')}</h1>
        <span className="menu-haut-vide" />
      </div>
      <p className="classe-sous-titre">{tr('Master IES · UCO Guingamp · partie test', 'Master IES · UCO Guingamp · test game')}</p>
      <div className="classe-lot">
        <span aria-hidden="true">🍬</span>
        <p>
          {EN ? (
            <>
              <strong>6 players drawn at random.</strong> The Last Baron of the game wins a bag of sweets!
            </>
          ) : (
            <>
              <strong>6 joueurs tirés au sort.</strong> Le Dernier Baron de la partie gagne un paquet de bonbons !
            </>
          )}
        </p>
      </div>

      {partie && (
        <section className={`classe-partie ${partie.terminee ? 'terminee' : ''}`} aria-live="polite">
          {partie.terminee ? (
            <>
              <h2>{tr('Partie terminée', 'Game over')}</h2>
              <p className="classe-gagnant">
                🍬 <strong>{partie.gagnants.join(tr(' et ', ' and '))}</strong> {partie.gagnants.length > 1 ? tr('deviennent le Dernier Baron et gagnent le paquet de bonbons !', 'become the Last Baron and win the bag of sweets!') : tr('devient le Dernier Baron et gagne le paquet de bonbons !', 'becomes the Last Baron and wins the bag of sweets!')}
              </p>
            </>
          ) : (
            <>
              <h2>{tr(`Partie en cours · nuit ${partie.nuit}/${partie.nbNuits}`, `Game in progress · night ${partie.nuit}/${partie.nbNuits}`)}</h2>
              <p className="discret">{tr('Les joueurs tirés au sort :', 'The players drawn:')}</p>
            </>
          )}
          <ul className="classe-tires">
            {partie.joueurs.map((n, i) => (
              <li key={`${n}-${i}`} className={partie.gagnants.includes(n) ? 'gagnant' : ''}>
                {n}
              </li>
            ))}
          </ul>
        </section>
      )}

      {vue?.animateur && (
        <section className="classe-animateur">
          <h2>{tr('Espace créateurs', 'Creators’ corner')}</h2>
          <button type="button" className="bouton-plaque" disabled={occupe || enCours || membres.length < MIN_JOUEURS} onClick={() => void action('classe_tirer')}>
            <span>{enCours ? tr('Partie en cours…', 'Game in progress…') : tr('Tirer au sort', 'Draw')}</span>
            <small>
              {enCours
                ? tr('Nouveau tirage à la fin de la partie', 'New draw when the game is over')
                : membres.length < MIN_JOUEURS
                  ? tr(`Il faut au moins ${MIN_JOUEURS} participants`, `At least ${MIN_JOUEURS} participants needed`)
                  : tr(`${nbTires} joueurs · la partie se lance aussitôt`, `${nbTires} players · the game starts right away`)}
            </small>
          </button>
          <button type="button" className="bouton-plaque sombre" disabled={occupe || !partie} onClick={() => void action('classe_regarder')}>
            <span>{tr('Projeter la partie', 'Project the game')}</span>
            <small>{tr('En direct, sans les cartes en main des joueurs', 'Live, without the players’ hands')}</small>
          </button>
        </section>
      )}

      {vue?.moi ? (
        <section className="classe-moi">
          <p>
            <span className="point en-ligne" aria-hidden="true" /> {tr('Tu participes au prochain tirage au sort. Garde cet écran ouvert : si tu es tiré, la partie s’ouvre toute seule.', 'You are in the next draw. Keep this screen open: if you are drawn, the game opens by itself.')}
          </p>
          <button type="button" className="petit" disabled={occupe} onClick={() => void action('classe_sortir')}>
            {tr('Ne plus participer', 'Leave the draw')}
          </button>
        </section>
      ) : (
        <form className="accueil-form classe-form" onSubmit={(e) => (e.preventDefault(), void rejoindre())}>
          <label htmlFor="pseudo-classe">{tr('Ton prénom ou pseudo', 'Your first name or nickname')}</label>
          <input id="pseudo-classe" value={nom} maxLength={16} autoComplete="nickname" placeholder={tr('Ex. Lucas', 'e.g. Alex')} onChange={(e) => setNom(e.target.value)} />
          <button type="submit" className="bouton-plaque" disabled={!nom.trim() || occupe}>
            <span>{tr('Participer', 'Take part')}</span>
          </button>
        </form>
      )}

      <section className="classe-membres">
        <h2>{membres.length ? tr(`${pluriel(membres.length, 'participant', 'participant')} en attente`, `${pluriel(membres.length, 'participant', 'participant')} waiting`) : tr('Personne pour l’instant', 'Nobody yet')}</h2>
        {membres.length > 0 && (
          <ul>
            {membres.map((n, i) => (
              <li key={`${n}-${i}`}>{n}</li>
            ))}
          </ul>
        )}
      </section>

    </main>
  );
}

/** Pop-up « Télécharge l'application » au lancement : jusqu'à l'installation, et au plus tous les 3 jours après « Plus tard ». */
const CLE_POPUP_INSTALLATION = 'popup-installation';
const DELAI_POPUP_INSTALLATION = 3 * 24 * 3600 * 1000;
function PopupInstallation() {
  const { etat, installer } = useInstallation();
  const [lance, setLance] = useState(false);
  const [ferme, setFerme] = useState(() => {
    const dernier = Number(lire(CLE_POPUP_INSTALLATION) ?? 0);
    return Date.now() - dernier < DELAI_POPUP_INSTALLATION;
  });
  // Laisse passer l'écran de chargement avant de se montrer.
  useEffect(() => {
    const t = window.setTimeout(() => setLance(true), 3500);
    return () => window.clearTimeout(t);
  }, []);
  if (!lance || ferme || (etat !== 'proposer' && etat !== 'ios')) return null;
  const plusTard = () => {
    ecrire(CLE_POPUP_INSTALLATION, String(Date.now()));
    setFerme(true);
  };
  const casino = ESPACE === 'casino';
  const nom = casino ? 'Baron’s Fortune' : 'Le Dernier Baron';
  return createPortal(
    <div className="voile popup-installation" role="dialog" aria-modal="true" aria-label={tr('Télécharger l’application', 'Download the app')} onClick={plusTard}>
      <div className={`popup-installation-fenetre ${casino ? 'casino' : ''}`} onClick={(e) => e.stopPropagation()}>
        <img className="popup-installation-icone" src={casino ? '/icone-casino-192.png' : '/icone-192.png'} alt="" width={96} height={96} />
        <h2>{tr('Télécharge l’application', 'Download the app')}</h2>
        <p>
          {tr(
            `Ajoute ${nom} sur ton écran d’accueil : plein écran, lancement en un geste, comme une vraie appli. C’est gratuit et ça ne prend aucune place.`,
            `Add ${nom} to your home screen: full screen, one-tap launch, just like a real app. It’s free and takes no space.`,
          )}
        </p>
        {etat === 'ios' ? (
          <ol className="popup-installation-etapes">
            <li>
              {tr('Appuie sur', 'Tap')} <b>{tr('Partager', 'Share')}</b> <span className="popup-installation-partage" aria-hidden="true">⬆︎</span> {tr('dans la barre du navigateur', 'in the browser bar')}
            </li>
            <li>
              {tr('Choisis', 'Choose')} <b>{tr('« Sur l’écran d’accueil »', '“Add to Home Screen”')}</b>
            </li>
            <li>
              {tr('Appuie sur', 'Tap')} <b>{tr('Ajouter', 'Add')}</b>
            </li>
          </ol>
        ) : (
          <button
            type="button"
            className="popup-installation-bouton"
            onClick={() => {
              void installer();
              plusTard();
            }}
          >
            {tr('Installer', 'Install')}
          </button>
        )}
        <button type="button" className="popup-installation-plus-tard" onClick={plusTard}>
          {etat === 'ios' ? tr('J’ai compris', 'Got it') : tr('Plus tard', 'Later')}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Accueil : proposer d'installer le jeu sur l'écran d'accueil (rien s'il l'est déjà ou si le navigateur ne sait pas faire). */
function LienInstallation({ ouvrirReglages }: { ouvrirReglages: () => void }) {
  const { etat, installer } = useInstallation();
  if (etat !== 'proposer' && etat !== 'ios') return null;
  return (
    <button type="button" className="lien-installer" onClick={() => (etat === 'proposer' ? void installer() : ouvrirReglages())}>
      <img src="/icone-192.png" alt="" width={28} height={28} />
      <span>
        {EN ? (
          <>
            <strong>Install the game</strong> on your home screen: full screen and fast launch
          </>
        ) : (
          <>
            <strong>Installe le jeu</strong> sur ton écran d’accueil : plein écran et lancement rapide
          </>
        )}
      </span>
    </button>
  );
}

/** Page « Jouer » : partie en ligne, partie privée ou code d'un salon. */
function PageJouer({ appel, compte, enLigne, retour }: { appel: Appel; compte: EtatCompte; enLigne: EnLigne | null; retour: () => void }) {
  const [nom, setNom] = useState(lire(CLE_NOM) ?? '');
  // Avec un compte, le pseudo est proposé automatiquement (sans écraser un pseudo tapé à la main).
  const nomCompte = compte.profil?.nom;
  const nomPropose = useRef<string | null>(null);
  useEffect(() => {
    if (!nomCompte) return;
    const propose = nomCompte.slice(0, 16);
    setNom((n) => (!n.trim() || n === nomPropose.current ? propose : n));
    nomPropose.current = propose;
  }, [nomCompte]);
  const [code, setCode] = useState((salonDansAdresse() ?? '').toUpperCase());
  const [occupe, setOccupe] = useState(false);
  const invite = !!salonDansAdresse();
  const valider = async (evenement: 'creer' | 'rejoindre' | 'jouer_public' | 'tutoriel', soiree?: { niveau: NiveauSoiree; sansAlcool: boolean; categories: CategorieGage[] }) => {
    ecrire(CLE_NOM, nom.trim());
    setOccupe(true);
    await appel(evenement, { nom, code, modeTest: parametres.has('test'), ...(soiree ? { soiree } : {}) });
    setOccupe(false);
  };
  // Baron Soirée : la fenêtre de création (intensité, sans alcool, accord 18+).
  const [soiree, setSoiree] = useState<{ niveau: NiveauSoiree; sansAlcool: boolean; majeur: boolean; categories: CategorieGage[] } | null>(null);
  return (
    <main className="accueil page-jouer">
      <div className="menu-haut">
        <button type="button" className="bouton-retour" onClick={retour}>
          ← Menu
        </button>
        <h1 className="titre-page">{tr('Jouer', 'Play')}</h1>
        <span className="menu-haut-vide" />
      </div>
      <form className="accueil-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="pseudo">{tr('Ton pseudo', 'Your nickname')}</label>
        <input id="pseudo" value={nom} maxLength={16} autoComplete="nickname" placeholder={tr('Ex. Lucas', 'e.g. Alex')} onChange={(e) => setNom(e.target.value)} />
        {!invite && (
          <>
            <button type="button" className="bouton-plaque" disabled={!nom.trim() || occupe} onClick={() => valider('jouer_public')}>
              <span>{tr('Jouer en ligne', 'Play online')}</span>
              <small>
                <span className="point en-ligne" aria-hidden="true" />
                {enLigne ? tr(`${pluriel(enLigne.joueurs, 'joueur', 'player')} en ligne`, `${pluriel(enLigne.joueurs, 'joueur', 'player')} online`) : tr('Connexion…', 'Connecting…')}
              </small>
            </button>
            <button type="button" className="bouton-plaque sombre" disabled={!nom.trim() || occupe} onClick={() => valider('creer')}>
              <span>{tr('Partie privée', 'Private game')}</span>
            </button>
            <button type="button" className="bouton-plaque petite sombre bouton-soiree" disabled={!nom.trim() || occupe} onClick={() => setSoiree({ niveau: 'soiree', sansAlcool: false, majeur: false, categories: ['classiques', 'coloc', 'gorgees'] })}>
              <span>🥂 Baron Soirée</span>
              <small>{tr('Partie privée entre amis · 18+', 'Private game with friends · 18+')}</small>
            </button>
            <button type="button" className="bouton-plaque petite sombre" disabled={occupe} onClick={() => valider('tutoriel')}>
              <span>{tr('Apprendre à jouer', 'Learn to play')}</span>
              <small>{tr('Tutoriel guidé · 3 nuits', 'Guided tutorial · 3 nights')}</small>
            </button>
          </>
        )}
        <div className="separateur">{invite ? tr('Tu es invité dans le salon', 'You are invited to the room') : tr('ou rejoindre une partie privée', 'or join a private game')}</div>
        <label htmlFor="code">{tr('Code du salon', 'Room code')}</label>
        <input
          id="code"
          value={code}
          maxLength={4}
          autoCapitalize="characters"
          placeholder="ABCD"
          className="code-saisie"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
        />
        <button type="button" className={`bouton-plaque petite ${invite ? '' : 'sombre'}`} disabled={!nom.trim() || code.length !== 4 || occupe} onClick={() => valider('rejoindre')}>
          <span>{tr('Rejoindre', 'Join')}</span>
        </button>
      </form>
      {soiree && (
        <div className="voile bs-voile" role="dialog" aria-modal="true" aria-label="Baron Soirée" onClick={() => setSoiree(null)}>
          <div className="bs-accord bs-creation" onClick={(e) => e.stopPropagation()}>
            <span className="bs-accord-titre">Baron Soirée</span>
            <p>
              {tr(
                'Une partie privée du Dernier Baron où les annonces se paient en gorgées. Invite tes amis avec le code du salon.',
                'A private game of Le Dernier Baron where bids are paid in sips. Invite your friends with the room code.',
              )}
            </p>
            <div className="bs-niveaux" role="radiogroup" aria-label={tr('Intensité', 'Intensity')}>
              {NIVEAUX_SOIREE.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={soiree.niveau === n} className={soiree.niveau === n ? 'choisi' : ''} onClick={() => setSoiree({ ...soiree, niveau: n })}>
                  <strong>{tr(...NOMS_NIVEAUX_SOIREE[n])}</strong>
                  <small>{tr(...TEXTES_NIVEAUX_SOIREE[n])}</small>
                </button>
              ))}
            </div>
            <fieldset className="bs-themes">
              <legend>{tr('Les gages de la partie', 'The game’s forfeits')}</legend>
              {CATEGORIES_GAGES.map((c) => (
                <label key={c} className="bs-case">
                  <input
                    type="checkbox"
                    checked={soiree.categories.includes(c)}
                    onChange={(e) => {
                      const categories = e.target.checked ? [...soiree.categories, c] : soiree.categories.filter((x) => x !== c);
                      if (categories.length) setSoiree({ ...soiree, categories });
                    }}
                  />
                  <span>
                    <strong>{tr(...NOMS_CATEGORIES_GAGES[c])}</strong>
                    <small>{tr(...TEXTES_CATEGORIES_GAGES[c])}</small>
                  </span>
                </label>
              ))}
              <small>{tr('Un gage chaque nuit pour le plus gros écart d’annonce, et le gage du Baron pour le dernier. On peut toujours refuser un gage : 2 gorgées à la place.', 'A forfeit each night for the biggest bid miss, and the Baron’s forfeit for the last player. A forfeit can always be refused: 2 sips instead.')}</small>
            </fieldset>
            <label className="bs-case">
              <input type="checkbox" checked={soiree.sansAlcool} onChange={(e) => setSoiree({ ...soiree, sansAlcool: e.target.checked })} />
              <span>{tr('Sans alcool : des gages à la place des gorgées', 'Alcohol-free: forfeits instead of sips')}</span>
            </label>
            {!soiree.sansAlcool && (
              <label className="bs-case">
                <input type="checkbox" checked={soiree.majeur} onChange={(e) => setSoiree({ ...soiree, majeur: e.target.checked })} />
                <span>{tr('J’ai 18 ans ou plus et je bois avec modération', 'I’m 18 or older and I drink responsibly')}</span>
              </label>
            )}
            <div className="bs-accord-boutons">
              <button type="button" className="bs-bouton or" disabled={occupe || (!soiree.sansAlcool && !soiree.majeur)} onClick={() => void valider('creer', { niveau: soiree.niveau, sansAlcool: soiree.sansAlcool, categories: soiree.categories })}>
                {tr('Créer la soirée', 'Create the party')}
              </button>
              <button type="button" className="bs-bouton" onClick={() => setSoiree(null)}>
                {tr('Annuler', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

/** Secondes restantes avant le lancement automatique d'une partie publique. */
function useSecondesAvant(ms: number | null): number | null {
  const [fin, setFin] = useState<number | null>(null);
  const [, setTic] = useState(0);
  useEffect(() => setFin(ms === null ? null : Date.now() + ms), [ms]);
  useEffect(() => {
    if (fin === null) return;
    const t = window.setInterval(() => setTic((x) => x + 1), 250);
    return () => window.clearInterval(t);
  }, [fin]);
  return fin === null ? null : Math.max(0, Math.ceil((fin - Date.now()) / 1000));
}

function Lobby({ salon, appel, quitter, compte, amis }: { salon: VueSalon; appel: Appel; quitter: () => void; compte: EtatCompte; amis: EtatAmis }) {
  const [fenetreAmis, setFenetreAmis] = useState(false);
  // Quand quelqu'un arrive ou part, la liste « Inviter des amis » se met à jour.
  const { recharger } = amis;
  const nbJoueurs = salon.joueurs.length;
  useEffect(() => {
    if (compte.profil) recharger();
  }, [nbJoueurs, recharger, compte.profil]);
  // Quelqu'un arrive à la table (joueur ou ordinateur) : on frappe à la porte.
  const nbAvant = useRef<number | null>(null);
  useEffect(() => {
    const avant = nbAvant.current;
    nbAvant.current = nbJoueurs;
    if (avant !== null && nbJoueurs > avant) jouerEffet('arrivee');
  }, [nbJoueurs]);
  const estHote = salon.hoteId === salon.moi && !salon.publique;
  const lien = `${location.origin}/?salon=${salon.code}`;
  const [copie, setCopie] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const [niveauBot, setNiveauBot] = useState('hasard');
  const [styleBot, setStyleBot] = useState('hasard');
  const secondes = useSecondesAvant(salon.departDans);
  const n = salon.joueurs.length;
  const partager = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Le Dernier Baron', text: tr(`Rejoins ma partie (code ${salon.code})`, `Join my game (code ${salon.code})`), url: lien });
      else {
        await navigator.clipboard.writeText(lien);
        setCopie(true);
      }
    } catch {
      (document.getElementById('lien') as HTMLInputElement | null)?.select();
    }
  };
  return (
    <main className="lobby">
      <h1>{salon.publique ? tr('Partie en ligne', 'Online game') : tr('Partie privée', 'Private game')}</h1>
      {salon.soiree && (
        <p className="bs-lobby">
          🥂 <strong>Baron Soirée</strong> · {tr(...NOMS_NIVEAUX_SOIREE[salon.soiree.niveau])}
          {salon.soiree.sansAlcool ? tr(' · sans alcool (gages)', ' · alcohol-free (forfeits)') : tr(' · 18+, avec modération', ' · 18+, drink responsibly')}
        </p>
      )}
      {salon.publique ? (
        <section className="lobby-depart" aria-live="polite">
          {salon.tranche !== undefined && salon.tranche !== null && TRANCHES[salon.tranche] && (
            <span className="lobby-tranche">
              {EN
                ? `${TRANCHES_EN[salon.tranche].nom} table · ${TRANCHES_EN[salon.tranche].detail}`
                : `Table ${TRANCHES[salon.tranche].nom} · ${TRANCHES[salon.tranche].detail}`}
            </span>
          )}
          <span className="etiquette">{tr('La partie commence dans', 'The game starts in')}</span>
          <strong>{secondes ?? '…'} s</strong>
          <p className="discret">
            {tr(
              `En attente de joueurs du monde entier (${salon.joueurs.length}/${MAX_JOUEURS}). Au lancement, les places libres sont prises par des joueurs ordinateur.`,
              `Waiting for players from around the world (${salon.joueurs.length}/${MAX_JOUEURS}). At the start, empty seats are filled by computer players.`,
            )}
          </p>
        </section>
      ) : (
        <section className="lobby-code">
          <span className="etiquette">{tr('Code du salon', 'Room code')}</span>
          <strong>{salon.code}</strong>
          <input id="lien" readOnly value={lien} onFocus={(e) => e.target.select()} aria-label={tr("Lien d'invitation", 'Invitation link')} />
          <button type="button" onClick={partager}>
            {copie ? tr('Lien copié', 'Link copied') : tr('Partager le lien', 'Share the link')}
          </button>
        </section>
      )}
      <section className="lobby-avatars">
        <h2>{tr('Ton personnage', 'Your character')}</h2>
        <Defilant className="avatars-defilant" libelle={tr('Personnages', 'Characters')} actif={(salon.joueurs.find((j) => j.id === salon.moi)?.avatar ?? 1) - 1}>
          {AVATARS.map((nomPerso, i) => {
            const n = i + 1;
            const pris = salon.joueurs.find((j) => j.avatar === n);
            const lemien = pris?.id === salon.moi;
            // Personnages de la roulette du jour : verrouillés tant qu'on ne les a pas gagnés.
            const verrouille = n > NB_AVATARS && !(compte.profil?.personnages ?? []).includes(n) && !lemien;
            return (
              <button
                key={n}
                type="button"
                className={`avatar-choix ${lemien ? 'choisi' : ''} ${verrouille ? 'verrouille' : ''}`}
                disabled={(!!pris && !lemien) || verrouille}
                aria-pressed={lemien}
                aria-label={verrouille ? tr(`${nomPerso} : à gagner à la roulette du jour`, `${nomPerso}: win it on the daily wheel`) : undefined}
                onClick={() => appel('avatar', { avatar: n })}
              >
                <img src={`/cartes/avatar-${n}.webp`} alt="" />
                <span>{nomPerso}</span>
                {verrouille ? <small className="avatar-verrou">{tr('🔒 Roulette du jour', '🔒 Daily wheel')}</small> : pris && !lemien && <small>{pris.nom}</small>}
              </button>
            );
          })}
        </Defilant>
      </section>
      <section className="lobby-joueurs">
        <h2>
          {tr('Joueurs', 'Players')} ({n}/{MAX_JOUEURS})
        </h2>
        <ol>
          {salon.joueurs.map((j) => (
            <li key={j.id}>
              <button type="button" className="lobby-nom" onClick={() => setFiche(j.id)} aria-label={tr(`Voir le profil de ${j.nom}`, `View ${j.nom}’s profile`)}>
                <img className="mini-avatar" src={`/cartes/avatar-${j.avatar}.webp`} alt="" />
                <span className="lobby-nom-texte">
                  {j.nom}
                  {j.id === salon.moi && tr(' (toi)', ' (you)')}
                </span>
                <CouronneRang rang={j.compte?.couronne} />
              </button>
              <span className="badges">
                {j.compte && <BadgeNiveau niveau={j.compte.niveau} titre={j.compte.titre} />}
                {j.id === salon.hoteId && !salon.publique && <span className="badge or">{tr('Hôte', 'Host')}</span>}
                {j.bot && <span className="badge">🤖 {EN ? NOM_NIVEAU_BOT_EN[j.bot.niveau] : NOM_NIVEAU_BOT[j.bot.niveau]}</span>}
                {!j.connecte && <span className="badge rouge">{tr('Hors ligne', 'Offline')}</span>}
                {estHote && j.id !== salon.moi && (
                  <button type="button" className="petit" onClick={() => appel('retirer', { joueurId: j.id })} aria-label={tr(`Retirer ${j.nom}`, `Remove ${j.nom}`)}>
                    {tr('Retirer', 'Remove')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ol>
        <p className="discret">{tr('Touche un joueur pour voir son profil. Les places sont jouées dans cet ordre.', 'Tap a player to see their profile. Seats play in this order.')}</p>
      </section>
      {!salon.publique && compte.profil && <SectionInviterAmis liste={amis.liste} inviter={amis.inviter} ouvrirAmis={() => setFenetreAmis(true)} />}
      <CarteCompte compte={compte} appel={appel} contexte="salon" pseudo={salon.joueurs.find((j) => j.id === salon.moi)?.nom ?? ''} />
      {estHote ? (
        <section className="lobby-actions">
          <button type="button" className="principal" disabled={n < MIN_JOUEURS || n > MAX_JOUEURS} onClick={() => appel('lancer')}>
            {n < MIN_JOUEURS
              ? tr(`Encore ${pluriel(MIN_JOUEURS - n, 'joueur', 'player')} pour lancer`, `${pluriel(MIN_JOUEURS - n, 'joueur', 'player')} more to start`)
              : tr('Lancer la partie', 'Start the game')}
          </button>
          <div className="ajout-bot">
            <span className="etiquette">{tr('Ajouter un joueur ordinateur', 'Add a computer player')}</span>
            <div className="ajout-bot-choix">
              <select value={niveauBot} onChange={(e) => setNiveauBot(e.target.value)} aria-label={tr('Niveau du joueur ordinateur', 'Computer player level')}>
                <option value="hasard">{tr('Niveau au hasard', 'Random level')}</option>
                {NIVEAUX_BOT.map((nv) => (
                  <option key={nv} value={nv}>
                    {EN ? NOM_NIVEAU_BOT_EN[nv] : NOM_NIVEAU_BOT[nv]}
                  </option>
                ))}
              </select>
              <select value={styleBot} onChange={(e) => setStyleBot(e.target.value)} aria-label={tr('Style du joueur ordinateur', 'Computer player style')}>
                <option value="hasard">{tr('Style au hasard', 'Random style')}</option>
                {STYLES_BOT.map((st) => (
                  <option key={st} value={st}>
                    {EN ? NOM_STYLE_BOT_EN[st] : NOM_STYLE_BOT[st]}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" onClick={() => appel('ajouter_bot', { niveau: niveauBot, style: styleBot })} disabled={n >= MAX_JOUEURS}>
              {tr('🤖 Ajouter un ordinateur', '🤖 Add a computer')}
            </button>
            <small className="discret">{tr('Une partie ne compte dans les victoires qu’avec au moins 2 joueurs humains.', 'A game only counts towards wins with at least 2 human players.')}</small>
          </div>
          <button type="button" onClick={() => appel('melanger')} disabled={n < 2}>
            {tr('Mélanger les places', 'Shuffle seats')}
          </button>
        </section>
      ) : (
        !salon.publique && <p className="attente">{tr("En attente du lancement par l'hôte…", 'Waiting for the host to start…')}</p>
      )}
      <BoutonRegles />
      <button type="button" className="lien-discret" onClick={quitter}>
        {salon.publique ? tr('Quitter la file d’attente', 'Leave the queue') : tr('Quitter le salon', 'Leave the room')}
      </button>
      <BoutonMusique />
      {fiche && <FicheJoueur joueurId={fiche} salonCode={salon.code} appel={appel} onFermer={() => setFiche(null)} />}
      {fenetreAmis && <FenetreAmis liste={amis.liste} appel={appel} recharger={amis.recharger} inviter={amis.inviter} onFermer={() => setFenetreAmis(false)} />}
    </main>
  );
}

/** Bouton « Règles du jeu » du salon. */
function BoutonRegles() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button type="button" className="bouton-regles" onClick={() => setOuvert(true)}>
        <img className="icone-bouton" src="/cartes/icone-regles.webp" alt="" draggable={false} />
        {tr('Règles du jeu', 'Game rules')}
      </button>
      {ouvert && <FenetreRegles onFermer={() => setOuvert(false)} />}
    </>
  );
}
