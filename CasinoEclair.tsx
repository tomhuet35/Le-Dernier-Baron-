/**
 * La Roulette Éclair du Baron (shared/eclair.ts), en direct : Lucien Volt, l'animateur, présente la manche ; quand
 * les mises sont closes, la foudre tombe sur 1 à 5 numéros du tapis (un éclair, un coup de tonnerre, la plaque du
 * multiplicateur), puis la bille tourne. Tout est décidé par le serveur (« casino_ec ») ; cet écran met en scène la
 * vue reçue et envoie les mises. Le tapis et le cylindre sont ceux de la roulette du salon (CasinoRoulette.tsx).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { miseMaxNiveau } from '../../shared/profilCasino';
import type { VueCasino } from '../../shared/casino';
import { DUREES_ECLAIR, FOUDRE_DU_BARON, MULTIPLICATEURS_ECLAIR, NOMBRE_ECLAIRS, type Eclair, type VueEclair } from '../../shared/eclair';
import { couleurNumero, JETONS_ROULETTE } from '../../shared/rouletteCasino';
import type { Appel } from './App';
import { annoncerGain, palierAnnonce } from './AnnonceGain';
import { dollars, LINGOTS_PALIER, misesVerrouillees, niveauJoueur, palierDe, PluieLingots, useSoldeAnime, useSoldeJeu, Verrou } from './casinoOutils';
import { court, Cylindre, descriptionMise, imageJeton, Tapis, useSens, type VueCylindre, type VueTapis } from './CasinoRoulette';
import { socket } from './socket';
import { EN, tr } from './traduction';
import { Fenetre, jouerEffet, mouvementReduit } from './ui';
import './roulette.css';
import './blackjack.css';
import './eclair.css';

const CLE_JETON = 'ldb-ec-jeton';
const NOM_ANIMATEUR = 'Lucien Volt';
const fx = (x: number) => `×${x.toLocaleString(EN ? 'en-US' : 'fr-FR')}`;
const nomCouleur = (n: number) => (n === 0 ? tr('zéro', 'zero') : couleurNumero(n) === 'rouge' ? tr('rouge', 'red') : tr('noir', 'black'));
/** Un choix fixe pour une manche (la même réplique sur tous les rendus). */
const pour = <T,>(liste: T[], graine: number) => liste[Math.abs(Math.imul(graine + 7, 2654435761)) % liste.length];

type Pose = 'accueil' | 'foudre' | 'joie';
const IMAGES_POSES: Record<Pose, string> = {
  accueil: '/cartes/rf-animateur.webp',
  foudre: '/cartes/rf-animateur-foudre.webp',
  joie: '/cartes/rf-animateur-joie.webp',
};

const BIENVENUES: [string, string][] = [
  ['Mesdames et messieurs, faites vos jeux ! La foudre gronde ce soir…', 'Ladies and gentlemen, place your bets! Thunder is rumbling tonight…'],
  ['Bienvenue au direct ! Les pleins attirent la foudre : jusqu’à ×1 000 !', 'Welcome to the show! Straight bets attract lightning: up to ×1,000!'],
  ['Faites vos jeux ! Qui le ciel va-t-il choisir cette fois ?', 'Place your bets! Who will the sky choose this time?'],
  ['Le ciel est chargé, mes amis… Posez vos jetons !', 'The sky is charged, my friends… Place your chips!'],
  ['Un numéro, une étincelle, une fortune. Faites vos jeux !', 'One number, one spark, one fortune. Place your bets!'],
];

/** L'heure du direct : un rendu par dixième de seconde, pour les comptes à rebours et la foudre. */
function useMaintenant(actif: boolean) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    if (!actif) return;
    const id = window.setInterval(() => setT(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [actif]);
  return t;
}

/** Les éclairs déjà tombés (pendant la foudre, l'un après l'autre ; tous ensuite). */
function eclairsVisibles(v: VueEclair, ecoule: number): Eclair[] {
  if (v.phase === 'mises') return [];
  if (v.phase !== 'foudre') return v.eclairs;
  const k = Math.floor((ecoule - DUREES_ECLAIR.foudreEntree) / DUREES_ECLAIR.parEclair) + 1;
  return v.eclairs.slice(0, Math.max(0, Math.min(v.eclairs.length, k)));
}

/** Un éclair qui frappe une case du tapis : du haut de l'écran jusqu'au centre de la case. */
interface Frappe {
  id: number;
  x: number;
  y: number;
  variante: 1 | 2;
  grand: boolean;
}

export function JeuEclair({ vue, appel }: { vue: VueCasino; appel: Appel; onRetour: () => void }) {
  const sens = useSens();
  const [v, setV] = useState<VueEclair | null>(null);
  const [recu, setRecu] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [regles, setRegles] = useState(false);
  const [survol, setSurvol] = useState<string | null>(null);
  const tousJetons = JETONS_ROULETTE;
  const jetons = tousJetons.filter((j, k) => k === 0 || j <= miseMaxNiveau(niveauJoueur()));
  const jetonsVerrouilles = misesVerrouillees(tousJetons);
  const [jeton, setJeton] = useState<number>(() => {
    try {
      const x = Number(localStorage.getItem(CLE_JETON));
      return JETONS_ROULETTE.includes(x) ? x : JETONS_ROULETTE[1];
    } catch {
      return JETONS_ROULETTE[1];
    }
  });
  useEffect(() => {
    if (!jetons.includes(jeton)) setJeton(jetons[jetons.length - 1]);
    try {
      localStorage.setItem(CLE_JETON, String(jeton));
    } catch {
      /* préférence non gardée */
    }
  }, [jeton, jetons]);
  const minuteries = useRef<number[]>([]);
  const plusTard = (f: () => void, ms: number) => minuteries.current.push(window.setTimeout(f, ms));
  useEffect(() => () => minuteries.current.forEach((m) => window.clearTimeout(m)), []);
  useEffect(() => window.scrollTo(0, 0), []);

  // Le direct : on entre (en réessayant si le salon n'est pas encore prêt), puis on suit la vue.
  useEffect(() => {
    let vivant = true;
    const recevoir = (x: VueEclair) => {
      setV(x);
      setRecu(Date.now());
    };
    const entrer = async (essai = 0): Promise<void> => {
      const r = (await appel('casino_ec_entrer')) as { ok: boolean; erreur?: string; eclair?: VueEclair };
      if (!vivant) return;
      if (r.ok && r.eclair) {
        setErreur(null);
        return recevoir(r.eclair);
      }
      if (essai < 5) return void window.setTimeout(() => void entrer(essai + 1), 1200);
      setErreur(r.erreur ?? tr('Le direct est indisponible pour le moment.', 'The show is unavailable right now.'));
    };
    void entrer();
    const surConnexion = () => window.setTimeout(() => void entrer(), 2600);
    socket.on('casino_ec', recevoir);
    socket.on('connect', surConnexion);
    return () => {
      vivant = false;
      socket.off('casino_ec', recevoir);
      socket.off('connect', surConnexion);
      socket.emit('casino_ec_quitter');
    };
  }, [appel]);

  const maintenant = useMaintenant(!!v);
  // Le début de la phase en cours, d'après le temps restant reçu.
  const debut = v && v.reste !== null && v.duree !== null ? recu - (v.duree - v.reste) : recu;
  const ecoule = maintenant - debut;
  const reste = v && v.reste !== null ? Math.max(0, v.reste - (maintenant - recu)) : 0;
  const visibles = useMemo(() => (v ? eclairsVisibles(v, ecoule) : []), [v, ecoule]);
  const nbVisibles = visibles.length;
  const ouvertes = !!v && v.phase === 'mises' && reste > 300;
  const maMise = v ? v.mesJetons.reduce((s, j) => s + j.montant, 0) : 0;

  // Le solde : celui de la vue, montré dans la barre du haut.
  useSoldeJeu(v?.solde ?? vue.solde);
  const solde = useSoldeAnime(v?.solde ?? vue.solde);

  // ----- La mise en scène : l'animateur, les éclairs, les sons -----
  const [phrase, setPhrase] = useState<{ texte: [string, string]; id: number } | null>(null);
  const [pose, setPose] = useState<Pose>('accueil');
  const [frappes, setFrappes] = useState<Frappe[]>([]);
  const [flash, setFlash] = useState<{ id: number; grand: boolean } | null>(null);
  const [pluie, setPluie] = useState<{ n: number; id: number } | null>(null);
  const dire = (texte: [string, string]) => setPhrase({ texte, id: Date.now() + Math.random() });
  const vus = useRef<{ numero: number; phase: string; eclairs: number; dernieres: boolean }>({ numero: -1, phase: '', eclairs: 0, dernieres: false });

  /** Un éclair tombe sur la case du numéro (ou au centre, si le tapis n'est pas encore là). */
  const frapper = (n: number, grand: boolean, k: number) => {
    const cible = document.querySelector(`.ec-tapis-zone [data-n="${n}"]`);
    const r = cible?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
    const id = Date.now() + Math.random();
    setFrappes((l) => [...l.slice(-4), { id, x, y, variante: (k % 2 ? 2 : 1) as 1 | 2, grand }]);
    plusTard(() => setFrappes((l) => l.filter((f) => f.id !== id)), 1400);
    if (!mouvementReduit()) setFlash({ id, grand });
  };

  useEffect(() => {
    if (!v) return;
    const a = vus.current;
    const nouvellePhase = a.numero !== v.numero || a.phase !== v.phase;
    if (nouvellePhase) {
      a.numero = v.numero;
      a.phase = v.phase;
      a.eclairs = 0;
      a.dernieres = false;
      if (v.phase === 'mises') {
        setPose('accueil');
        setErreur(null);
        dire(pour(BIENVENUES, v.numero));
      } else if (v.phase === 'foudre') {
        setPose('foudre');
        dire(['Rien ne va plus ! Que la foudre tombe !', 'No more bets! Let the lightning strike!']);
        jouerEffet('ex_tonnerre');
      } else if (v.phase === 'tour') {
        setPose('accueil');
        a.eclairs = v.eclairs.length;
        jouerEffet('bille');
        const pleins = v.mesJetons.filter((j) => j.cle.startsWith('plein-')).map((j) => Number(j.cle.slice(6)));
        const touches = v.eclairs.filter((e) => pleins.includes(e.n));
        dire(
          touches.length
            ? [`La bille est lancée… Ton ${touches[0].n} est foudroyé, croise les doigts !`, `The ball is rolling… Your ${touches[0].n} is struck, fingers crossed!`]
            : ['La bille est lancée… Qui la foudre va-t-elle récompenser ?', 'The ball is rolling… Who will the lightning reward?'],
        );
      } else if (v.phase === 'resultat' && v.tirage !== null) {
        const n = v.tirage;
        const e = v.eclairs.find((x) => x.n === n);
        const grand = [...v.joueurs].filter((j) => !j.moi && (j.gain ?? 0) > j.mise).sort((x, y) => (y.gain ?? 0) - (x.gain ?? 0))[0];
        if (e) {
          setPose('joie');
          jouerEffet('fci_bravo');
          frapper(n, true, 0);
          dire(
            grand && grand.foudre
              ? [`Le ${n}, FOUDROYÉ ! Les pleins sont payés ${fx(e.x)} ! Bravo ${grand.nom} !`, `${n}, STRUCK! Straights pay ${fx(e.x)}! Well done ${grand.nom}!`]
              : [`Le ${n}, FOUDROYÉ ! Les pleins sont payés ${fx(e.x)} !`, `${n}, STRUCK! Straights pay ${fx(e.x)}!`],
          );
        } else {
          setPose(v.bilan && v.bilan.gain > v.bilan.mise ? 'joie' : 'accueil');
          dire(
            n === 0
              ? ['Zéro ! La banque sourit… La foudre reviendra.', 'Zero! The bank smiles… Lightning will be back.']
              : grand
                ? [`Le ${n}, ${nomCouleur(n)}. ${grand.nom} encaisse ${dollars(grand.gain ?? 0)} !`, `${n}, ${nomCouleur(n)}. ${grand.nom} collects ${dollars(grand.gain ?? 0)}!`]
                : [`Le ${n}, ${nomCouleur(n)} ! La foudre l’a manqué de peu…`, `${n}, ${nomCouleur(n)}! Lightning just missed it…`],
          );
        }
        // Mon résultat : les sons et la fête.
        if (v.bilan) {
          const { gain, mise } = v.bilan;
          if (palierAnnonce(gain, mise)) {
            void annoncerGain(gain, mise);
            jouerEffet(v.bilan.foudre ? 'fn_fanfare' : 'rl_gros');
            const n2 = LINGOTS_PALIER[palierDe(gain, mise)];
            if (n2) setPluie({ n: n2, id: Date.now() });
          } else if (gain > mise) jouerEffet('rl_gain');
          else jouerEffet('rl_perdu');
        }
      }
    }
    // Les dernières secondes des mises.
    if (v.phase === 'mises' && reste < 5000 && reste > 0 && !a.dernieres && !nouvellePhase) {
      a.dernieres = true;
      dire(['Dernières mises, mesdames et messieurs…', 'Last bets, ladies and gentlemen…']);
    }
    // La foudre : chaque nouvel éclair.
    if (v.phase === 'foudre' && nbVisibles > a.eclairs) {
      for (let k = a.eclairs; k < nbVisibles; k++) {
        const e = v.eclairs[k];
        const grand = e.x >= FOUDRE_DU_BARON;
        frapper(e.n, grand, k);
        jouerEffet(grand ? 'bw_multi' : 'dr_flash');
        if (k > 0) jouerEffet('ex_tonnerre');
        const mien = v.mesJetons.some((j) => j.cle === `plein-${e.n}`);
        dire(
          grand
            ? [`LA FOUDRE DU BARON ! Le ${e.n} à ×1 000 !`, `THE BARON’S LIGHTNING! ${e.n} at ×1,000!`]
            : mien
              ? [`Le ${e.n}, ${fx(e.x)}… et tu as misé dessus !`, `${e.n}, ${fx(e.x)}… and you bet on it!`]
              : pour<[string, string]>(
                  [
                    [`Le ${e.n} ! Foudroyé à ${fx(e.x)} !`, `${e.n}! Struck at ${fx(e.x)}!`],
                    [`La foudre frappe le ${e.n} : ${fx(e.x)} !`, `Lightning strikes ${e.n}: ${fx(e.x)}!`],
                    [`${fx(e.x)} sur le ${e.n} !`, `${fx(e.x)} on ${e.n}!`],
                  ],
                  v.numero * 7 + k,
                ),
        );
      }
      a.eclairs = nbVisibles;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, nbVisibles, reste < 5000]);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), flash.grand ? 900 : 520);
    return () => window.clearTimeout(t);
  }, [flash]);

  // ----- Les mises -----
  const envoyer = async (evt: string, data?: unknown) => {
    setErreur(null);
    const r = await appel(evt, data);
    if (!r.ok) setErreur(r.erreur ?? tr('Action impossible.', 'Action not allowed.'));
    return r.ok;
  };
  const miser = async (cle: string) => {
    if (!ouvertes || !v) return;
    if (jeton > v.solde) return setErreur(tr('Solde insuffisant pour ce jeton.', 'Not enough money for this chip.'));
    if (await envoyer('casino_ec_miser', { cle, montant: jeton })) jouerEffet('jeton');
  };

  // Le tapis et le cylindre ne se redessinent qu'aux changements du direct (pas à chaque dixième de seconde).
  const tapis = useMemo(() => {
    if (!v) return null;
    const vt: VueTapis = {
      phase: v.phase === 'mises' ? 'mises' : v.phase === 'resultat' ? 'resultat' : 'tirage',
      tirage: v.tirage,
      jetons: v.mesJetons.map((j) => ({ ...j, place: 'moi' })),
      places: [{ id: 'moi', nom: '', avatar: 1, bot: false, moi: true, mise: maMise, resultat: null }],
      closes: !ouvertes,
      numero: v.numero,
    };
    return <Tapis v={vt} sens={sens} onMiser={(c) => void miser(c)} survol={survol} onSurvol={setSurvol} eclairs={visibles} />;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, sens, survol, nbVisibles, ouvertes, jeton]);
  const cylindre = useMemo(() => {
    if (!v) return null;
    const vc: VueCylindre = { phase: v.phase === 'tour' ? 'tirage' : v.phase === 'resultat' ? 'resultat' : 'mises', tirage: v.tirage, numero: v.numero, reste: v.reste };
    return <Cylindre v={vc} eclairs={visibles} />;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, nbVisibles]);

  if (!v)
    return (
      <div className={`cas-ecran ec-ecran ec-${sens} ec-attente`}>
        <div className="ec-chargement">
          <img src="/cartes/lg-rf.webp" alt={tr('La Roulette Éclair', 'Lightning Roulette')} />
          <p>{erreur ?? tr('Connexion au direct…', 'Joining the live show…')}</p>
        </div>
      </div>
    );

  const frappe = v.phase === 'resultat' && v.tirage !== null ? v.eclairs.find((e) => e.n === v.tirage) : undefined;
  const secondes = Math.ceil(reste / 1000);
  const part = v.duree ? reste / v.duree : 0;

  let statut;
  if (v.phase === 'mises') statut = reste > 300 ? <strong>{tr('Faites vos jeux', 'Place your bets')}</strong> : <strong className="ferme">{tr('Rien ne va plus', 'No more bets')}</strong>;
  else if (v.phase === 'foudre') statut = <strong className="foudre">{tr('La foudre tombe…', 'Lightning strikes…')}</strong>;
  else if (v.phase === 'tour') statut = <strong>{tr('La bille tourne…', 'The ball is spinning…')}</strong>;
  else
    statut = (
      <span className="ec-sorti">
        <span className={`rl-numero ${couleurNumero(v.tirage ?? 0)}`}>{v.tirage}</span>
        {frappe ? <b className="ec-sorti-foudre">{tr(`Foudroyé ${fx(frappe.x)} !`, `Struck ${fx(frappe.x)}!`)}</b> : <b>{v.tirage === null ? '' : nomCouleur(v.tirage)}</b>}
      </span>
    );

  return (
    <div className={`cas-ecran ec-ecran ec-${sens} phase-${v.phase} ${frappe ? 'foudroye' : ''}`}>
      {/* Le retour au salon est dans la barre du haut : ici, le direct, le logo et le solde. */}
      <header className="ec-entete">
        <span className="ec-direct">
          <i aria-hidden="true" />
          <b>{tr('En direct', 'Live')}</b>
          <small>{tr(`${v.spectateurs} joueur${v.spectateurs > 1 ? 's' : ''}`, `${v.spectateurs} player${v.spectateurs > 1 ? 's' : ''}`)}</small>
        </span>
        <img className="ec-logo" src="/cartes/lg-rf.webp" alt={tr('La Roulette Éclair', 'Lightning Roulette')} draggable={false} />
        <span className="ec-solde">
          <small>{tr('Solde', 'Balance')}</small>
          <b>{dollars(solde)}</b>
        </span>
      </header>

      <section className="ec-scene" aria-label={tr('La scène', 'The stage')}>
        <div className="ec-roue-zone">
          <div className="ec-roue">
            <img className="ec-anneau" src="/cartes/rf-anneau.webp" alt="" draggable={false} />
            {cylindre}
          </div>
        </div>
        <div className={`ec-animateur pose-${pose}`}>
          <img key={pose} src={IMAGES_POSES[pose]} onError={(e) => ((e.currentTarget as HTMLImageElement).src = IMAGES_POSES.accueil)} alt={tr(`${NOM_ANIMATEUR}, l’animateur`, `${NOM_ANIMATEUR}, the host`)} draggable={false} />
        </div>
        <div className="ec-bulle-zone">
          {phrase && (
            <p key={phrase.id} className="ec-bulle" role="status">
              <small>{NOM_ANIMATEUR}</small>
              {tr(...phrase.texte)}
            </p>
          )}
        </div>
        <div className="ec-infos">
          <div className="ec-statut" role="status">
            {statut}
            {v.phase === 'mises' && reste > 0 && (
              <span className="ec-minuteur">
                <span className="ec-barre" aria-hidden="true">
                  <span style={{ transform: `scaleX(${part})` }} className={part < 0.25 ? 'presse' : ''} />
                </span>
                <em>{secondes} s</em>
              </span>
            )}
          </div>
          <ol className="ec-plaques" aria-label={tr('Les numéros foudroyés', 'Struck numbers')}>
            {visibles.map((e) => (
              <li key={`${v.numero}-${e.n}`} className={`${e.x >= FOUDRE_DU_BARON ? 'baron' : ''} ${frappe?.n === e.n ? 'touche' : ''} ${v.mesJetons.some((j) => j.cle === `plein-${e.n}`) ? 'mien' : ''}`}>
                <span className={`ec-plaque-num ${couleurNumero(e.n)}`}>{e.n}</span>
                <b>{fx(e.x)}</b>
              </li>
            ))}
            {v.phase === 'mises' && <li className="ec-plaque-vide">{tr('Plein 29:1 · la foudre jusqu’à ×1 000', 'Straight 29:1 · lightning up to ×1,000')}</li>}
          </ol>
          {v.bilan && (
            <p className={`ec-bilan ${v.bilan.gain > v.bilan.mise ? 'gagne' : 'perdu'}`}>
              {v.bilan.gain > 0
                ? tr(`Tu remportes ${dollars(v.bilan.gain)}${v.bilan.foudre ? ` grâce à la foudre ${fx(v.bilan.foudre)}` : ''} !`, `You collect ${dollars(v.bilan.gain)}${v.bilan.foudre ? ` thanks to the ${fx(v.bilan.foudre)} lightning` : ''}!`)
                : tr(`Pas cette fois : ${dollars(v.bilan.mise)} misés.`, `Not this time: ${dollars(v.bilan.mise)} bet.`)}
            </p>
          )}
        </div>
      </section>

      <section className="ec-tapis-zone">
        {tapis}
      </section>

      <section className="ec-commandes" role="group" aria-label={tr('Tes mises', 'Your bets')}>
        <div className="bj-jetons">
          {jetons.map((j) => (
            <button key={j} type="button" className={`bj-jeton ${j === jeton ? 'choisi' : ''}`} onClick={() => (setJeton(j), jouerEffet('jeton'))} disabled={j > v.solde && j !== jeton} aria-pressed={j === jeton} aria-label={dollars(j)}>
              <img src={`/cartes/jeton-${imageJeton(j)}.webp`} alt="" />
              <span>{court(j)}</span>
            </button>
          ))}
          {jetonsVerrouilles.map((j) => (
            <button key={j} type="button" className="bj-jeton verrouille" disabled aria-label={dollars(j)}>
              <img src={`/cartes/jeton-${imageJeton(j)}.webp`} alt="" />
              <span>{court(j)}</span>
              <Verrou mise={j} />
            </button>
          ))}
        </div>
        <p className="ec-mise">
          {tr('Ta mise', 'Your bet')} <strong>{dollars(maMise)}</strong>
          {survol && ouvertes && <small>{descriptionMise(survol)}</small>}
        </p>
        <div className="ec-boutons">
          <button type="button" onClick={() => void envoyer('casino_ec_annuler')} disabled={!ouvertes || !maMise}>
            {tr('Annuler', 'Undo')}
          </button>
          <button type="button" className="ec-effacer" onClick={() => void envoyer('casino_ec_annuler', { tout: true })} disabled={!ouvertes || !maMise}>
            {tr('Effacer', 'Clear')}
          </button>
          <button type="button" onClick={() => void envoyer('casino_ec_doubler').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !maMise}>
            {tr('Doubler', 'Double')}
          </button>
          <button type="button" className="ec-principal" onClick={() => void envoyer('casino_ec_refaire').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !!maMise || !v.peutRefaire}>
            {tr('Refaire', 'Rebet')}
          </button>
          <button type="button" className="ec-aide" onClick={() => setRegles(true)} aria-label={tr('Les règles', 'Rules')}>
            ?
          </button>
        </div>
        {erreur && <p className="cas-erreur">{erreur}</p>}
      </section>

      <aside className="ec-cote">
        {v.historique.length > 0 && <ol className="ec-historique" aria-label={tr('Derniers numéros', 'Last numbers')}>
          {v.historique.map((h, i) => (
            <li key={`${v.numero}-${i}`} className={`${couleurNumero(h.n)} ${h.x ? 'foudre' : ''}`} title={h.x ? fx(h.x) : undefined}>
              {h.n}
              {h.x && <small>{fx(h.x)}</small>}
            </li>
          ))}
        </ol>}
        <ul className="ec-joueurs" aria-label={tr('Les joueurs de la manche', 'Players this round')}>
          {v.joueurs.map((j, i) => (
            <li key={`${j.nom}-${i}`} className={`${j.moi ? 'moi' : ''} ${j.foudre ? 'foudre' : ''}`}>
              <img src={`/cartes/avatar-${j.avatar}.webp`} alt="" />
              <strong>{j.moi ? tr('Toi', 'You') : j.nom}</strong>
              {j.gain !== null ? <em className={j.gain > j.mise ? 'gagne' : ''}>{j.gain > 0 ? `+${dollars(j.gain)}` : '—'}</em> : <em>{dollars(j.mise)}</em>}
            </li>
          ))}
        </ul>
      </aside>

      {/* La foudre : les éclairs qui tombent sur le tapis, et l'éclat de lumière. */}
      <div className="ec-calque" aria-hidden="true">
        {frappes.map((f) => (
          <img key={f.id} className={`ec-frappe ${f.grand ? 'grand' : ''}`} src={`/cartes/rf-eclair-${f.variante}.webp`} alt="" style={{ left: f.x, height: f.y + 24 } as CSSProperties} />
        ))}
        {flash && <span key={flash.id} className={`ec-flash ${flash.grand ? 'grand' : ''}`} />}
      </div>
      {pluie && <PluieLingots key={pluie.id} n={pluie.n} />}

      {regles && (
        <Fenetre titre={tr('La Roulette Éclair', 'Lightning Roulette')} onFermer={() => setRegles(false)}>
          <div className="ec-regles">
            <p>{tr('Une roulette européenne en direct, avec un seul zéro. Toutes les mises de la roulette, payées comme d’habitude, sauf le plein : 29 contre 1.', 'A live European roulette with a single zero. Every roulette bet, paid as usual, except straight bets: 29 to 1.')}</p>
            <p>{tr(`Quand les mises sont closes, la foudre frappe ${NOMBRE_ECLAIRS[0].n} à ${NOMBRE_ECLAIRS[NOMBRE_ECLAIRS.length - 1].n} numéros, avec un multiplicateur de ${fx(MULTIPLICATEURS_ECLAIR[0].x)} à ${fx(FOUDRE_DU_BARON)}. Si la bille tombe sur un numéro foudroyé, ton plein est payé au multiplicateur.`, `When bets close, lightning strikes ${NOMBRE_ECLAIRS[0].n} to ${NOMBRE_ECLAIRS[NOMBRE_ECLAIRS.length - 1].n} numbers, each with a ${fx(MULTIPLICATEURS_ECLAIR[0].x)} to ${fx(FOUDRE_DU_BARON)} multiplier. If the ball lands on a struck number, your straight bet pays the multiplier.`)}</p>
            <p>{tr('Cheval 17 · Transversale 11 · Carré 8 · Sixain 5 · Douzaine et colonne 2 · Simples 1 (perdues sur le zéro). Retour au joueur : 97,3 %.', 'Split 17 · Street 11 · Corner 8 · Six line 5 · Dozen and column 2 · Even bets 1 (lost on zero). Return to player: 97.3%.')}</p>
          </div>
        </Fenetre>
      )}
    </div>
  );
}
