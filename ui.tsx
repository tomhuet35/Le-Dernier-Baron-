import { Children, Component, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BONUS_BARON_HOMME_DE_MAIN, BONUS_BRAQUAGE } from '../../shared/config';
import type { DuelPli } from '../../shared/regles';
import type { CartePosee, VueSalon } from '../../shared/types';
import type { Appel } from './App';
import { CARTE } from '../../shared/cartes';
import { COULEUR_FAMILLE, infoCarte, NOM_FAMILLE, nomCarte } from './textes';
import { abonnerReglages, lireReglages } from './reglages';
import { EN, pluriel, tr } from './traduction';
import { ActionsModeration, useMasques } from './Moderation';

/** Une carte : toucher pour sélectionner, appui long pour l'afficher en grand. */
export function CarteImg(props: {
  id: string;
  taille?: 'main' | 'pli' | 'mini';
  etat?: 'jouable' | 'grisee' | 'choisie' | 'gagnante';
  legende?: string;
  onToucher?: () => void;
  onZoom?: (id: string) => void;
}) {
  const info = infoCarte(props.id);
  const minuterie = useRef<number | null>(null);
  const long = useRef(false);
  const debut = () => {
    long.current = false;
    if (!props.onZoom) return;
    minuterie.current = window.setTimeout(() => {
      long.current = true;
      props.onZoom?.(props.id);
    }, 450);
  };
  const arreter = () => {
    if (minuterie.current) window.clearTimeout(minuterie.current);
    minuterie.current = null;
  };
  return (
    <figure className={`carte carte-${props.taille ?? 'main'} ${props.etat ?? ''}`}>
      <button
        type="button"
        className="carte-bouton"
        aria-label={info.nom}
        onPointerDown={debut}
        onPointerUp={arreter}
        onPointerLeave={arreter}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (long.current) return;
          if (props.onToucher) props.onToucher();
          else props.onZoom?.(props.id);
        }}
      >
        <img src={info.image} alt={info.nom} draggable={false} />
      </button>
      {props.legende && <figcaption>{props.legende}</figcaption>}
    </figure>
  );
}

export function Pastille({ id, onClick, choisie }: { id: string; onClick?: () => void; choisie?: boolean }) {
  const c = CARTE[id];
  const couleur = COULEUR_FAMILLE[c.famille ?? 'chat_noir'];
  const contenu = (
    <>
      <span className="pastille-valeur">{c.valeur}</span>
      <span className="pastille-nom">{c.famille === 'chat_noir' ? tr('Chat', 'Cat') : c.famille ? NOM_FAMILLE[c.famille] : nomCarte(id)}</span>
    </>
  );
  return onClick ? (
    <button type="button" className={`pastille ${choisie ? 'choisie' : ''}`} style={{ background: couleur }} onClick={onClick} aria-label={nomCarte(id)}>
      {contenu}
    </button>
  ) : (
    <span className="pastille" style={{ background: couleur }} title={nomCarte(id)}>
      {contenu}
    </span>
  );
}

/** Le joueur a demandé moins d'animations (réglage du téléphone). */
export function mouvementReduit(): boolean {
  const choix = lireReglages().animations;
  if (choix !== 'auto') return choix === 'reduites';
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const IMAGE_COURONNE: Record<1 | 2 | 3, string> = { 1: '/cartes/couronne.webp', 2: '/cartes/couronne-argent.webp', 3: '/cartes/couronne-bronze.webp' };

/** Couronne d'or (carte gagnante du pli, podium), ou d'argent et de bronze (classement de la semaine). */
export function Couronne({ className, rang = 1 }: { className?: string; rang?: 1 | 2 | 3 }) {
  return <img className={className} src={IMAGE_COURONNE[rang]} alt="" width={360} height={257} draggable={false} aria-hidden="true" />;
}

const TITRE_COURONNE: Record<1 | 2 | 3, string> = {
  1: tr('1er du classement de la semaine', '1st in this week’s ranking'),
  2: tr('2e du classement de la semaine', '2nd in this week’s ranking'),
  3: tr('3e du classement de la semaine', '3rd in this week’s ranking'),
};

/** Petite couronne à côté du nom des 3 premiers du classement de la semaine (or, argent, bronze). */
export function CouronneRang({ rang, className }: { rang?: number | null; className?: string }) {
  if (rang !== 1 && rang !== 2 && rang !== 3) return null;
  return <img className={`couronne-rang rang-${rang} ${className ?? ''}`} src={IMAGE_COURONNE[rang]} alt={TITRE_COURONNE[rang]} title={TITRE_COURONNE[rang]} width={360} height={257} draggable={false} />;
}

/** Petite carte de butin : l'illustration et sa valeur bien lisible. */
export function MiniCarte({ id, onClick, style }: { id: string; onClick?: () => void; style?: CSSProperties }) {
  const c = CARTE[id];
  const info = infoCarte(id);
  const contenu = (
    <>
      <img src={info.image} alt="" draggable={false} />
      <span className="mini-carte-valeur" style={{ background: COULEUR_FAMILLE[c.famille ?? 'chat_noir'] }}>
        {c.valeur}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className="mini-carte" style={style} onClick={onClick} aria-label={nomCarte(id)}>
      {contenu}
    </button>
  ) : (
    <span className="mini-carte" style={style} role="img" aria-label={nomCarte(id)} title={nomCarte(id)}>
      {contenu}
    </span>
  );
}

/** Le butin d'un joueur : ses cartes en petit éventail. `compact` (tapis en grand) : de petites tuiles avec la valeur. */
export function Butin({ ids, compact }: { ids: string[]; compact?: boolean }) {
  if (!ids.length) return compact ? null : <span className="vide">{tr('Aucun butin', 'No loot')}</span>;
  if (compact) {
    const noms = ids.map((id) => nomCarte(id)).join(', ');
    return (
      <span className="butin-tuiles" role="img" aria-label={tr(`Butin : ${noms}`, `Loot: ${noms}`)} title={noms}>
        {ids.map((id) => {
          const c = CARTE[id];
          return (
            <span key={id} className="tuile" style={{ background: COULEUR_FAMILLE[c.famille ?? 'chat_noir'] }}>
              {c.valeur}
            </span>
          );
        })}
      </span>
    );
  }
  return (
    <span className="butin butin-cartes">
      {ids.map((id, i) => (
        <MiniCarte key={id} id={id} style={{ '--r': `${(i - (ids.length - 1) / 2) * 7}deg` } as CSSProperties} />
      ))}
    </span>
  );
}

/**
 * Plis gagnés / plis annoncés, par exemple « 1/2 ». En vert quand l'annonce est pile atteinte, en rouge quand il y a
 * des plis en trop. Le nombre grossit un instant quand un pli est gagné.
 */
export function Compte({ plis, annonce, className }: { plis: number; annonce: number | null; className?: string }) {
  const avant = useRef(plis);
  const [nouveau, setNouveau] = useState(false);
  useEffect(() => {
    const a = avant.current;
    avant.current = plis;
    if (plis <= a || mouvementReduit()) return;
    setNouveau(true);
    const t = window.setTimeout(() => setNouveau(false), 600);
    return () => window.clearTimeout(t);
  }, [plis]);
  if (annonce === null) return null;
  const etat = plis > annonce ? 'depasse' : plis === annonce ? 'juste' : '';
  const libelle = `${pluriel(plis, 'pli gagné', 'trick won', 'plis gagnés', 'tricks won')} ${tr(`sur ${annonce} annoncé${annonce > 1 ? 's' : ''}`, `of ${annonce} bid`)}`;
  return (
    <span className={`compte ${etat} ${nouveau ? 'nouveau' : ''} ${className ?? ''}`} aria-label={libelle} title={libelle}>
      {plis}/{annonce}
    </span>
  );
}

/** Nombre qui défile jusqu'à sa valeur (récap de nuit, podium). Sans animation si le joueur l'a demandé. */
export function useCompteur(fin: number, depart: number, delaiMs: number, dureeMs = 750, actif = true): number {
  const [valeur, setValeur] = useState(() => (actif && !mouvementReduit() ? depart : fin));
  useEffect(() => {
    if (!actif || mouvementReduit()) {
      setValeur(fin);
      return;
    }
    let image = 0;
    const t0 = performance.now() + delaiMs;
    const pas = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / dureeMs));
      setValeur(Math.round(depart + (fin - depart) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [fin, depart, delaiMs, dureeMs, actif]);
  return valeur;
}

/**
 * Liste qui ne montre qu'une rangée (3 éléments) pour garder de la place à l'écran :
 * la flèche fait défiler vers la suite, puis remonte au début. On peut aussi glisser du doigt.
 */
export function Defilant(props: { children: ReactNode; libelle: string; parRangee?: number; actif?: number; role?: string; className?: string }) {
  const { libelle, parRangee = 3, actif = -1, role = 'group', className = '' } = props;
  const elements = Children.toArray(props.children);
  const rangees: ReactNode[][] = [];
  for (let i = 0; i < elements.length; i += parRangee) rangees.push(elements.slice(i, i + parRangee));
  const zone = useRef<HTMLDivElement>(null);
  const [hauteur, setHauteur] = useState<number>();
  const [rangee, setRangee] = useState(0);
  const rangeeActuelle = useRef(0);
  rangeeActuelle.current = rangee;
  const place = useRef(false);

  // Hauteur de la plus haute rangée (un nom sur deux lignes, par exemple) : toutes les rangées prennent cette
  // hauteur et la zone n'en laisse voir qu'une.
  useLayoutEffect(() => {
    const grilles = Array.from(zone.current?.querySelectorAll<HTMLElement>('.defilant-grille') ?? []);
    if (!grilles.length) return;
    const mesurer = () => setHauteur(Math.max(...grilles.map((g) => g.offsetHeight)));
    mesurer();
    const obs = new ResizeObserver(mesurer);
    grilles.forEach((g) => obs.observe(g));
    return () => obs.disconnect();
  }, [rangees.length]);

  // Premier affichage : la rangée de l'élément choisi ; ensuite on reste sur la rangée en cours si la taille change.
  useLayoutEffect(() => {
    const z = zone.current;
    if (!z || !hauteur) return;
    let r = rangeeActuelle.current;
    if (!place.current) {
      place.current = true;
      r = actif >= 0 ? Math.min(Math.floor(actif / parRangee), rangees.length - 1) : 0;
      setRangee(r);
    }
    z.scrollTop = r * hauteur;
  }, [hauteur]); // eslint-disable-line react-hooks/exhaustive-deps

  const derniere = rangee >= rangees.length - 1;
  const aller = (r: number) => {
    setRangee(r);
    zone.current?.scrollTo({ top: r * (hauteur ?? 0), behavior: 'smooth' });
  };
  return (
    <div className={`defilant ${className}`}>
      <div
        ref={zone}
        className="defilant-zone"
        role={role}
        aria-label={libelle}
        style={hauteur ? { height: hauteur } : undefined}
        onScroll={(e) => {
          if (hauteur) setRangee(Math.min(rangees.length - 1, Math.round(e.currentTarget.scrollTop / hauteur)));
        }}
      >
        {rangees.map((r, i) => (
          <div key={i} className="defilant-rangee" style={hauteur ? { height: hauteur } : undefined}>
            <div className="defilant-grille" style={{ gridTemplateColumns: `repeat(${parRangee}, minmax(0, 1fr))` }}>
              {r}
            </div>
          </div>
        ))}
      </div>
      {rangees.length > 1 && (
        <button
          type="button"
          className={`defilant-fleche ${derniere ? 'retour' : ''}`}
          onClick={() => aller(derniere ? 0 : rangee + 1)}
          aria-label={derniere ? tr(`${libelle} : revenir au début`, `${libelle}: back to the start`) : tr(`${libelle} : voir la suite`, `${libelle}: show more`)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 9l7 7 7-7" />
          </svg>
        </button>
      )}
    </div>
  );
}

/**
 * Filet de sécurité de l'affichage : si un écran plante (donnée imprévue), on le remplace par un message avec « Retour »
 * et « Recharger », au lieu d'une page blanche.
 */
export class Garde extends Component<{ children: ReactNode; onRetour?: () => void; libelleRetour?: string }, { erreur: boolean }> {
  state = { erreur: false };
  static getDerivedStateFromError() {
    return { erreur: true };
  }
  componentDidCatch(e: unknown) {
    console.error('Écran en erreur :', e);
  }
  render() {
    if (!this.state.erreur) return this.props.children;
    const { onRetour, libelleRetour } = this.props;
    return (
      <div className="garde-erreur" role="alert">
        <p>{tr('Oups, cet écran a rencontré un problème.', 'Oops, this screen ran into a problem.')}</p>
        <div>
          {onRetour && (
            <button
              type="button"
              className="principal"
              onClick={() => {
                this.setState({ erreur: false });
                onRetour();
              }}
            >
              {libelleRetour ?? tr('Retour', 'Back')}
            </button>
          )}
          <button type="button" onClick={() => window.location.reload()}>
            {tr('Recharger', 'Reload')}
          </button>
        </div>
      </div>
    );
  }
}

export function Fenetre({ titre, onFermer, children, large, luxe }: { titre: string; onFermer?: () => void; children: ReactNode; large?: boolean; luxe?: boolean }) {
  return (
    <div className={`voile ${luxe ? 'voile-luxe' : ''}`} role="dialog" aria-modal="true" aria-label={titre} onClick={onFermer}>
      <div className={`fenetre ${large ? 'large' : ''} ${luxe ? 'fenetre-luxe' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="fenetre-tete">
          <h2>{titre}</h2>
          {onFermer && (
            <button type="button" className="fermer" onClick={onFermer} aria-label={tr('Fermer', 'Close')}>
              ×
            </button>
          )}
        </div>
        <div className="fenetre-corps">{children}</div>
      </div>
    </div>
  );
}

export function Zoom({ id, onFermer }: { id: string; onFermer: () => void }) {
  const info = infoCarte(id);
  return (
    <div className="voile" role="dialog" aria-modal="true" aria-label={info.nom} onClick={onFermer}>
      <div className="zoom">
        <img src={info.image} alt={info.nom} />
        <h2>{info.nom}</h2>
        <p>{info.effet}</p>
        <p className="discret">{tr('Touche pour fermer', 'Tap to close')}</p>
      </div>
    </div>
  );
}

/** Portrait rond d'un joueur ; l'anneau doré se vide avec le temps qui lui reste. */
export function Avatar({ n, fraction, grand }: { n: number; fraction?: number | null; grand?: boolean }) {
  const minute = fraction !== null && fraction !== undefined;
  const classe = `avatar ${grand ? 'grand' : ''} ${minute ? 'minute' : ''} ${minute && fraction < 0.25 ? 'urgent' : ''}`;
  return (
    <div className={classe} style={{ '--p': minute ? fraction : 0 } as CSSProperties}>
      <img src={`/cartes/avatar-${n}.webp`} alt="" />
    </div>
  );
}

/** Fraction du temps restant (1 → 0), recalée à chaque message du serveur. */
export function useMinuteur(restant: number | null, duree: number): number | null {
  const [fin, setFin] = useState<number | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    setFin(restant === null ? null : Date.now() + restant);
    setMaintenant(Date.now());
  }, [restant]);
  useEffect(() => {
    if (fin === null) return;
    const t = window.setInterval(() => setMaintenant(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [fin]);
  if (fin === null || duree <= 0) return null;
  return Math.max(0, Math.min(1, (fin - maintenant) / duree));
}

/** Discussion entre les joueurs : bouton avec le nombre de messages non lus. */
/**
 * Discussion de la table. `cache` : le bouton est rangé (tapis en grand) ; `ouvrir` : chaque nouvelle valeur ouvre la
 * discussion (depuis le menu ⋯) ; `onNonLus` : nombre de messages non lus, pour la pastille du menu.
 */
export function Chat({ salon, appel, enLigne, cache, ouvrir, onNonLus }: { salon: VueSalon; appel: Appel; enLigne?: boolean; cache?: boolean; ouvrir?: number; onNonLus?: (n: number) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState('');
  const [vu, setVu] = useState(0);
  const [actions, setActions] = useState<number | null>(null);
  const fin = useRef<HTMLDivElement | null>(null);
  // Les joueurs dont tu as coupé le chat n'apparaissent plus (ni leurs messages, ni la pastille de messages non lus).
  const coupes = useMasques(salon.code);
  const tous = salon.messages ?? [];
  const messages = tous.filter((m) => !coupes.has(m.auteurId));
  const caches = tous.length - messages.length;
  const humain = (id: string) => salon.joueurs.some((j) => j.id === id && !j.bot);
  const dernier = messages.length ? messages[messages.length - 1].n : 0;
  const nonLus = ouvert ? 0 : messages.filter((m) => m.n > vu && m.auteurId !== salon.moi).length;
  useEffect(() => {
    if (ouvrir) setOuvert(true);
  }, [ouvrir]);
  useEffect(() => {
    onNonLus?.(nonLus);
  }, [nonLus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Petite bulle sonore quand un autre joueur écrit (pas au chargement).
  const dernierEntendu = useRef<number | null>(null);
  useEffect(() => {
    const avant = dernierEntendu.current;
    dernierEntendu.current = dernier;
    const m = messages[messages.length - 1];
    if (avant !== null && dernier > avant && m && m.auteurId !== salon.moi) jouerEffet('message');
  }, [dernier]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (ouvert) {
      setVu(dernier);
      fin.current?.scrollIntoView({ block: 'end' });
    }
  }, [ouvert, dernier]);
  const envoyer = async () => {
    if (!texte.trim()) return;
    const r = await appel('chat', { texte });
    if (r.ok) setTexte('');
  };
  return (
    <>
      {!cache && (
        <button
          type="button"
          className={`chat-bouton ${enLigne ? 'en-ligne' : ''}`}
          onClick={() => setOuvert(!ouvert)}
          aria-label={ouvert ? tr('Fermer la discussion', 'Close chat') : tr('Ouvrir la discussion', 'Open chat')}
        >
          <img src="/cartes/icone-chat.webp" alt="" draggable={false} />
          {enLigne && <span className="libelle">{tr('Discussion', 'Chat')}</span>}
          {nonLus > 0 && <span className="chat-pastille">{nonLus}</span>}
        </button>
      )}
      {ouvert && (
        <div className={`chat-panneau ${enLigne ? 'haut' : ''}`} role="dialog" aria-label={tr('Discussion', 'Chat')}>
          <div className="chat-tete">
            <strong>{tr('Discussion', 'Chat')}</strong>
            <button type="button" className="fermer" onClick={() => setOuvert(false)} aria-label={tr('Fermer', 'Close')}>
              ×
            </button>
          </div>
          <div className="chat-messages">
            {tous.length === 0 && <p className="discret">{tr('Pas encore de message. Dis bonjour à la table !', 'No messages yet. Say hello to the table!')}</p>}
            {messages.map((m) => {
              // Spectateur : il ne fait pas partie de la table, aucun message n'est le sien.
              const moi = !salon.spectateur && m.auteurId === salon.moi;
              const peutAgir = !moi && !salon.spectateur && humain(m.auteurId);
              return (
                <div key={m.n} className={`chat-message ${moi ? 'moi' : ''}`}>
                  <p>
                    {peutAgir ? (
                      <button
                        type="button"
                        className="chat-auteur lien-auteur"
                        aria-expanded={actions === m.n}
                        title={tr('Couper son chat ou le signaler', 'Mute or report')}
                        onClick={() => setActions(actions === m.n ? null : m.n)}
                      >
                        {m.nom}
                      </button>
                    ) : (
                      <span className="chat-auteur">{moi ? tr('Toi', 'You') : m.nom}</span>
                    )}
                    {m.texte}
                  </p>
                  {actions === m.n && peutAgir && <ActionsModeration code={salon.code} joueurId={m.auteurId} nom={m.nom} appel={appel} compact />}
                </div>
              );
            })}
            {caches > 0 && <p className="discret chat-caches">{tr(`${caches} message${caches > 1 ? 's' : ''} masqué${caches > 1 ? 's' : ''} (chat coupé)`, `${caches} hidden message${caches > 1 ? 's' : ''} (muted)`)}</p>}
            <div ref={fin} />
          </div>
          {salon.spectateur ? (
            <p className="discret chat-lecture">{tr('Tu regardes la partie : tu peux lire la discussion, sans écrire.', 'You are watching: you can read the chat, but not write.')}</p>
          ) : (
            <form
              className="chat-saisie"
              onSubmit={(e) => {
                e.preventDefault();
                void envoyer();
              }}
            >
              <input id="chat-texte" value={texte} maxLength={200} placeholder={tr('Écris un message…', 'Write a message…')} autoComplete="off" onChange={(e) => setTexte(e.target.value)} />
              <button type="submit" className="principal" disabled={!texte.trim()}>
                {tr('Envoyer', 'Send')}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Mise en scène (2,4 s, pendant la pause de fin de pli) des deux grands moments du jeu :
 * le Baron écrase l'Homme de main, ou le Pickpocket dépouille le Baron (Braquage).
 * Le Baron est toujours à gauche. Rien ne bloque le jeu : l'écran reste utilisable dessous.
 */
export function Duel({ duel, nom }: { duel: DuelPli; nom: (id: string) => string }) {
  const image = (c: CartePosee) => `/${CARTE[c.carteId]?.image ?? ''}`;
  const baron = duel.type === 'baron';
  const gauche = baron ? duel.gagnante : duel.perdante;
  const droite = baron ? duel.perdante : duel.gagnante;
  // Le son part au moment du choc (Baron) ou quand le Pickpocket se faufile (Braquage).
  useEffect(() => {
    const t = window.setTimeout(() => jouerEffet(duel.type === 'baron' ? 'duel_baron' : 'braquage'), duel.type === 'baron' ? 720 : 600);
    return () => window.clearTimeout(t);
  }, [duel]);
  const titre = baron
    ? duel.nombre > 1
      ? tr(`Le Baron écrase ${duel.nombre} Hommes de main !`, `The Baron crushes ${duel.nombre} Henchmen!`)
      : tr('Le Baron écrase l’Homme de main !', 'The Baron crushes the Henchman!')
    : tr('Braquage ! Le Pickpocket dépouille le Baron', 'Stick-up! The Pickpocket robs the Baron');
  return (
    <div className={`duel duel-${duel.type}`} role="status" aria-live="polite">
      <div className="duel-scene" aria-hidden="true">
        <img className="duel-carte duel-gauche" src={image(gauche)} alt="" draggable={false} />
        <img className="duel-carte duel-droite" src={image(droite)} alt="" draggable={false} />
        <span className="duel-eclat" />
        {baron ? duel.nombre > 1 && <span className="duel-nombre">×{duel.nombre}</span> : <span className="duel-butin">♛</span>}
      </div>
      <p className="duel-titre">{titre}</p>
      <p className="duel-detail">
        {nom(duel.gagnante.joueurId)} · +{baron ? BONUS_BARON_HOMME_DE_MAIN : BONUS_BRAQUAGE} {tr('points', 'points')}
      </p>
    </div>
  );
}

/* ---------- Musique d'ambiance et effets sonores ---------- */
const CLE_MUSIQUE = 'ldb-musique';
const VOLUME_MUSIQUE = 0.3;
/** Pendant un effet important (lancement de partie), la musique baisse puis revient. */
const VOLUME_MUSIQUE_BAISSE = 0.08;

export type EffetSonore = 'jouer' | 'lancement' | 'carte' | 'fin_de_pli' | 'duel_baron' | 'braquage' | 'evenement' | 'baron' | 'pickpocket' | 'homme_de_main' | 'croupier' | 'juge'
  | 'machine_levier'
  | 'machine_arret'
  | 'machine_pieces'
  | 'jeton'
  | 'casino_entree'
  | 'casino_annonce'
  | 'melange'
  | 'clic'
  | 'selection'
  | 'ouvrir'
  | 'fermer'
  | 'erreur'
  | 'distribution'
  | 'tour'
  | 'tic'
  | 'annonce'
  | 'vol'
  | 'reussite'
  | 'echec'
  | 'podium'
  | 'roulement'
  | 'victoire'
  | 'revelation'
  | 'niveau'
  | 'deblocage'
  | 'police'
  | 'evt_trahison'
  | 'casse'
  | 'couvre_feu'
  | 'evt_alliance'
  | 'billets'
  | 'diamants'
  | 'lames'
  | 'lingots'
  | 'chat'
  | 'alibi'
  | 'invitation'
  | 'ami'
  | 'message'
  | 'arrivee'
  | 'roulette_depart'
  | 'roulette_tic'
  | 'roulette_gain'
  | 'roulette_gros_lot'
  | 'coffre_ouvre'
  | 'sirene'
  | 'suspense'
  | 'suspense_fort'
  | 'lingots_pluie'
  | 'bille'
  | 'bandit_gain'
  | 'bandit_jackpot'
  | 'nuits_lancer'
  | 'nuits_arret'
  | 'nuits_gain'
  | 'nuits_gros'
  | 'bj_carte'
  | 'bj_tour'
  | 'bj_gain'
  | 'bj_blackjack'
  | 'bj_perdu'
  | 'rl_gain'
  | 'rl_gros'
  | 'rl_perdu'
  | 'fn_intro'
  | 'fn_depart'
  | 'fn_tic'
  | 'fn_gain'
  | 'fn_fanfare'
  | 'fn_perdu'
  | 'cf_ouvre'
  | 'cf_butin'
  | 'cf_police'
  | 'cf_encaisse'
  | 'cf_gros'
  | 'cf_perdu'
  | 'tt_pas'
  | 'tt_saut'
  | 'tt_atterrit'
  | 'cv_tic'
  | 'cv_envol'
  | 'cv_pie'
  | 'cv_perdu'
  | 'cv_encaisse'
  | 'cv_gros'
  | 'chute_lacher'
  | 'chute_clou'
  | 'chute_case'
  | 'chute_case_bas'
  | 'chute_gros'
  | 'course_appel'
  | 'course_depart'
  | 'course_sabots'
  | 'course_foule'
  | 'course_gain'
  | 'course_gros'
  | 'course_perdu'
  | 'bw_tic'
  | 'bw_lancer'
  | 'bw_arret'
  | 'bw_gain'
  | 'bw_gros'
  | 'bw_perdu'
  | 'bw_baron'
  | 'bw_carte'
  | 'bw_vol'
  | 'bw_sirene'
  | 'bw_evade'
  | 'bw_menottes'
  | 'bw_coffre'
  | 'bw_cadran'
  | 'bw_jackpot'
  | 'bw_multi'
  | 'bw_vapeur'
  | 'bw_sifflet'
  | 'bw_palette'
  | 'bw_cloche'
  | 'bw_pression'
  | 'bw_poincon'
  | 'bw_train_passe'
  | 'dr_feu'
  | 'dr_pistolet'
  | 'dr_rail'
  | 'dr_flash'
  | 'wr_cloche'
  | 'ct_toc'
  | 'ct_porte'
  | 'exi_minuit'
  | 'wri_clang'
  | 'drj_flap'
  | 'cti_noir'
  | 'cti_grince'
  | 'fc_pop'
  | 'fc_verse'
  | 'fc_ting'
  | 'fc_trinque'
  | 'fci_toast'
  | 'fci_portes'
  | 'fci_bravo'
  | 'cm_musique'
  | 'cm_stop'
  | 'cm_ruee'
  | 'cm_ouf'
  | 'cm_roulement'
  | 'rm_roule'
  | 'entree_rideau'
  | 'entree_portes'
  | 'rm_double'
  | 'drj_presse'
  | 'wri_flambe'
  | 'exi_palettes'
  | 'ex_sifflet'
  | 'ex_tchou'
  | 'ex_freins'
  | 'ex_coffre'
  | 'ex_tunnel'
  | 'ex_police'
  | 'ex_decroche'
  | 'ex_arrivee'
  | 'ex_vapeur'
  | 'ex_vent'
  | 'ex_tonnerre'
  | 'ex_galop'
  | 'ex_foule'
  | 'ex_feux'
  | 'ex_cadran'
  | 'br_moteur'
  | 'br_meule'
  | 'br_meule_long'
  | 'br_percee'
  | 'br_alarme'
  | 'br_sifflet'
  | 'ev_moteur'
  | 'ev_passage'
  | 'ev_fracas'
  | 'ev_saut'
  | 'gd_battage'
  | 'gd_retourne'
  | 'gd_eclat'
  | 'pp_valse'
  | 'pp_glisse';
export interface OptionsEffet {
  /** Vitesse de lecture : plus aigu au-dessus de 1, plus grave en dessous. */
  vitesse?: number;
  /** Multiplie le volume prévu pour ce son. */
  volume?: number;
}
/** aLaDemande : sons du Salon privé, téléchargés seulement quand un créateur ouvre le casino. */
const EFFETS: Record<EffetSonore, { fichier: string; volume: number; baisserMusique: boolean; aLaDemande?: boolean }> = {
  jouer: { fichier: '/cartes/son-jouer.mp3', volume: 0.8, baisserMusique: false },
  lancement: { fichier: '/cartes/son-lancement.mp3', volume: 0.55, baisserMusique: true },
  carte: { fichier: '/cartes/son-carte.mp3', volume: 0.75, baisserMusique: false },
  fin_de_pli: { fichier: '/cartes/son-fin-de-pli.mp3', volume: 0.8, baisserMusique: false },
  // Grands moments d'un pli (animations) : calés sur le choc et sur le vol de la couronne.
  duel_baron: { fichier: '/cartes/son-duel-baron.mp3', volume: 0.85, baisserMusique: true },
  braquage: { fichier: '/cartes/son-braquage.mp3', volume: 0.85, baisserMusique: true },
  // Carte d'événement qui tourne au centre de l'écran au début de la nuit.
  evenement: { fichier: '/cartes/son-evenement.mp3', volume: 0.8, baisserMusique: true },
  // Cartes spéciales posées sur le tapis (en plus du bruit de la carte).
  baron: { fichier: '/cartes/son-baron.mp3', volume: 0.7, baisserMusique: true },
  pickpocket: { fichier: '/cartes/son-pickpocket.mp3', volume: 0.75, baisserMusique: false },
  homme_de_main: { fichier: '/cartes/son-homme-de-main.mp3', volume: 0.75, baisserMusique: false },
  croupier: { fichier: '/cartes/son-croupier.mp3', volume: 0.8, baisserMusique: false },
  juge: { fichier: '/cartes/son-juge.mp3', volume: 0.7, baisserMusique: false },
  // Interface (volume volontairement bas : sons discrets dans les menus)
  clic: { fichier: '/cartes/son-clic.mp3', volume: 0.06, baisserMusique: false },
  selection: { fichier: '/cartes/son-selection.mp3', volume: 0.07, baisserMusique: false },
  ouvrir: { fichier: '/cartes/son-ouvrir.mp3', volume: 0.05, baisserMusique: false },
  fermer: { fichier: '/cartes/son-fermer.mp3', volume: 0.04, baisserMusique: false },
  erreur: { fichier: '/cartes/son-erreur.mp3', volume: 0.08, baisserMusique: false },
  // Partie
  distribution: { fichier: '/cartes/son-distribution.mp3', volume: 0.52, baisserMusique: false },
  tour: { fichier: '/cartes/son-tour.mp3', volume: 0.36, baisserMusique: false },
  // Roulette du jour : l'élan, le clapet à chaque case, puis le gain (XP) ou le gros lot (personnage).
  roulette_depart: { fichier: '/cartes/son-roulette-depart.mp3', volume: 0.75, baisserMusique: true },
  roulette_tic: { fichier: '/cartes/son-roulette-tic.mp3', volume: 0.3, baisserMusique: false },
  roulette_gain: { fichier: '/cartes/son-roulette-gain.mp3', volume: 0.7, baisserMusique: true },
  roulette_gros_lot: { fichier: '/cartes/son-roulette-gros-lot.mp3', volume: 0.8, baisserMusique: true },
  // Machine à sous du Salon privé : le levier (et les rouleaux qui démarrent), puis chaque rouleau qui s'arrête.
  machine_levier: { fichier: '/cartes/son-machine-levier.mp3', volume: 0.7, baisserMusique: true, aLaDemande: true },
  machine_arret: { fichier: '/cartes/son-machine-arret.mp3', volume: 0.42, baisserMusique: false, aLaDemande: true },
  machine_pieces: { fichier: '/cartes/son-pieces.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  // Salon privé : la porte du coffre à l'entrée, un jeton posé (changement de mise), les annonces du salon.
  jeton: { fichier: '/cartes/son-jeton.mp3', volume: 0.45, baisserMusique: false, aLaDemande: true },
  casino_entree: { fichier: '/cartes/son-casino-entree.mp3', volume: 0.6, baisserMusique: true, aLaDemande: true },
  casino_annonce: { fichier: '/cartes/son-casino-annonce.mp3', volume: 0.5, baisserMusique: true, aLaDemande: true },
  // Blackjack : le sabot qu'on remélange.
  melange: { fichier: '/cartes/son-melange.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  // Casse du coffre : la porte du coffre-fort qui s'ouvre, et la sirène de police qui y met fin.
  coffre_ouvre: { fichier: '/cartes/son-coffre-ouvre.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  sirene: { fichier: '/cartes/son-sirene.mp3', volume: 0.5, baisserMusique: true, aLaDemande: true },
  // Machine : un rouleau qui ralentit pour le suspense (fort : la Roue du Baron, le gros lot), et la pluie de lingots.
  suspense: { fichier: '/cartes/son-suspense.mp3', volume: 0.42, baisserMusique: true, aLaDemande: true },
  suspense_fort: { fichier: '/cartes/son-suspense-fort.mp3', volume: 0.55, baisserMusique: true, aLaDemande: true },
  lingots_pluie: { fichier: '/cartes/son-lingots-pluie.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  // Roulette : la bille qui roule, rebondit sur les cases et se pose.
  bille: { fichier: '/cartes/son-bille.mp3', volume: 0.6, baisserMusique: true, aLaDemande: true },
  // Le Bandit du Baron : la sonnette des gains, et le gros lot (cloches, alarme de la machine, pluie de pièces).
  bandit_gain: { fichier: '/cartes/son-bandit-gain.mp3', volume: 0.84, baisserMusique: true, aLaDemande: true },
  bandit_jackpot: { fichier: '/cartes/son-bandit-jackpot.mp3', volume: 1.0, baisserMusique: true, aLaDemande: true },
  // Les Nuits du Baron : départ feutré, rouleau qui se pose, gains au vibraphone.
  nuits_lancer: { fichier: '/cartes/son-nuits-lancer.mp3', volume: 0.65, baisserMusique: false, aLaDemande: true },
  nuits_arret: { fichier: '/cartes/son-nuits-arret.mp3', volume: 0.52, baisserMusique: false, aLaDemande: true },
  nuits_gain: { fichier: '/cartes/son-nuits-gain.mp3', volume: 0.82, baisserMusique: true, aLaDemande: true },
  nuits_gros: { fichier: '/cartes/son-nuits-gros.mp3', volume: 0.65, baisserMusique: true, aLaDemande: true },
  // Blackjack : carte glissée sur le tapis, sonnette du tour, jetons gagnés, blackjack, mise ramassée.
  bj_carte: { fichier: '/cartes/son-bj-carte.mp3', volume: 0.56, baisserMusique: false, aLaDemande: true },
  bj_tour: { fichier: '/cartes/son-bj-tour.mp3', volume: 0.43, baisserMusique: false, aLaDemande: true },
  bj_gain: { fichier: '/cartes/son-bj-gain.mp3', volume: 1.0, baisserMusique: false, aLaDemande: true },
  bj_blackjack: { fichier: '/cartes/son-bj-blackjack.mp3', volume: 0.8, baisserMusique: true, aLaDemande: true },
  bj_perdu: { fichier: '/cartes/son-bj-perdu.mp3', volume: 0.54, baisserMusique: false, aLaDemande: true },
  // Roulette : jetons poussés vers le gagnant, gros coup, mise ratissée.
  rl_gain: { fichier: '/cartes/son-rl-gain.mp3', volume: 1.0, baisserMusique: true, aLaDemande: true },
  rl_gros: { fichier: '/cartes/son-rl-gros.mp3', volume: 0.71, baisserMusique: true, aLaDemande: true },
  rl_perdu: { fichier: '/cartes/son-rl-perdu.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  // La Folle Nuit : roulement de tambour, élan de la grande roue, son clapet de bois, cuivres du show.
  fn_intro: { fichier: '/cartes/son-fn-intro.mp3', volume: 0.78, baisserMusique: true, aLaDemande: true },
  fn_depart: { fichier: '/cartes/son-fn-depart.mp3', volume: 0.97, baisserMusique: true, aLaDemande: true },
  fn_tic: { fichier: '/cartes/son-fn-tic.mp3', volume: 0.33, baisserMusique: false, aLaDemande: true },
  fn_gain: { fichier: '/cartes/son-fn-gain.mp3', volume: 0.72, baisserMusique: true, aLaDemande: true },
  fn_fanfare: { fichier: '/cartes/son-fn-fanfare.mp3', volume: 0.98, baisserMusique: true, aLaDemande: true },
  fn_perdu: { fichier: '/cartes/son-fn-perdu.mp3', volume: 0.4, baisserMusique: false, aLaDemande: true },
  // Les Coffres du Baron : molette et porte du coffre, butin, police, menottes, encaissement.
  cf_ouvre: { fichier: '/cartes/son-cf-ouvre.mp3', volume: 0.83, baisserMusique: false, aLaDemande: true },
  cf_butin: { fichier: '/cartes/son-cf-butin.mp3', volume: 0.57, baisserMusique: false, aLaDemande: true },
  cf_police: { fichier: '/cartes/son-cf-police.mp3', volume: 0.63, baisserMusique: true, aLaDemande: true },
  cf_encaisse: { fichier: '/cartes/son-cf-encaisse.mp3', volume: 0.82, baisserMusique: true, aLaDemande: true },
  cf_gros: { fichier: '/cartes/son-cf-gros.mp3', volume: 1.0, baisserMusique: true, aLaDemande: true },
  cf_perdu: { fichier: '/cartes/son-cf-perdu.mp3', volume: 0.68, baisserMusique: false, aLaDemande: true },
  // Sur les toits : les pas sur la tôle, l'élan, l'atterrissage.
  tt_pas: { fichier: '/cartes/son-tt-pas.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  tt_saut: { fichier: '/cartes/son-tt-saut.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  tt_atterrit: { fichier: '/cartes/son-tt-atterrit.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  // Le Vol de la Couronne : tic du compte à rebours, envol, la pie voleuse, chute, couronne récupérée.
  cv_tic: { fichier: '/cartes/son-cv-tic.mp3', volume: 0.37, baisserMusique: false, aLaDemande: true },
  cv_envol: { fichier: '/cartes/son-cv-envol.mp3', volume: 0.78, baisserMusique: true, aLaDemande: true },
  cv_pie: { fichier: '/cartes/son-cv-pie.mp3', volume: 1.0, baisserMusique: false, aLaDemande: true },
  cv_perdu: { fichier: '/cartes/son-cv-perdu.mp3', volume: 0.51, baisserMusique: false, aLaDemande: true },
  cv_encaisse: { fichier: '/cartes/son-cv-encaisse.mp3', volume: 0.9, baisserMusique: true, aLaDemande: true },
  cv_gros: { fichier: '/cartes/son-cv-gros.mp3', volume: 1.0, baisserMusique: true, aLaDemande: true },
  // La Chute des Écus : l’écu lâché, chaque clou (joué plus ou moins aigu), la case, le gros gain.
  chute_lacher: { fichier: '/cartes/son-chute-lacher.mp3', volume: 0.46, baisserMusique: false, aLaDemande: true },
  chute_clou: { fichier: '/cartes/son-chute-clou.mp3', volume: 0.36, baisserMusique: false, aLaDemande: true },
  chute_case: { fichier: '/cartes/son-chute-case.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  chute_case_bas: { fichier: '/cartes/son-chute-case-bas.mp3', volume: 0.57, baisserMusique: false, aLaDemande: true },
  chute_gros: { fichier: '/cartes/son-chute-gros.mp3', volume: 0.69, baisserMusique: true, aLaDemande: true },
  // La Course des Écuries : l'appel du clairon, les stalles qui s'ouvrent, le galop, la foule à l'arrivée, les gains.
  course_appel: { fichier: '/cartes/son-course-appel.mp3', volume: 0.58, baisserMusique: true, aLaDemande: true },
  course_depart: { fichier: '/cartes/son-course-depart.mp3', volume: 0.71, baisserMusique: false, aLaDemande: true },
  course_sabots: { fichier: '/cartes/son-course-sabots.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  course_foule: { fichier: '/cartes/son-course-foule.mp3', volume: 0.84, baisserMusique: false, aLaDemande: true },
  course_gain: { fichier: '/cartes/son-course-gain.mp3', volume: 0.68, baisserMusique: true, aLaDemande: true },
  course_gros: { fichier: '/cartes/son-course-gros.mp3', volume: 0.99, baisserMusique: true, aLaDemande: true },
  // The Baron's Wheel : le cliquet de l'aiguille, la roue lancée, l'arrêt, les gains ; les bonus (le Baron, le vol, la
  // poursuite, les menottes, le coffre), le jackpot.
  bw_tic: { fichier: '/cartes/son-bw-tic.mp3', volume: 0.43, baisserMusique: false, aLaDemande: true },
  bw_lancer: { fichier: '/cartes/son-bw-lancer.mp3', volume: 1.0, baisserMusique: false, aLaDemande: true },
  // Le Baron Express : un souffle de vapeur par bouffée, le sifflet de la locomotive au lancer.
  bw_vapeur: { fichier: '/cartes/son-bw-vapeur.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  bw_sifflet: { fichier: '/cartes/son-bw-sifflet.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  bw_palette: { fichier: '/cartes/son-bw-palette.mp3', volume: 0.3, baisserMusique: false, aLaDemande: true },
  bw_cloche: { fichier: '/cartes/son-bw-cloche.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  bw_pression: { fichier: '/cartes/son-bw-pression.mp3', volume: 0.45, baisserMusique: false, aLaDemande: true },
  bw_poincon: { fichier: '/cartes/son-bw-poincon.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  bw_train_passe: { fichier: '/cartes/son-bw-train-passe.mp3', volume: 0.4, baisserMusique: false, aLaDemande: true },
  dr_feu: { fichier: '/cartes/son-dr-feu.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  dr_pistolet: { fichier: '/cartes/son-dr-pistolet.mp3', volume: 0.8, baisserMusique: false, aLaDemande: true },
  dr_rail: { fichier: '/cartes/son-dr-rail.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  dr_flash: { fichier: '/cartes/son-dr-flash.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  wr_cloche: { fichier: '/cartes/son-wr-cloche.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  ct_toc: { fichier: '/cartes/son-ct-toc.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  ct_porte: { fichier: '/cartes/son-ct-porte.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  cti_noir: { fichier: '/cartes/son-cti-noir.mp3', volume: 0.75, baisserMusique: true, aLaDemande: true },
  cti_grince: { fichier: '/cartes/son-cti-grince.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  fc_pop: { fichier: '/cartes/son-fc-pop.mp3', volume: 0.8, baisserMusique: false, aLaDemande: true },
  fc_verse: { fichier: '/cartes/son-fc-verse.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  fc_ting: { fichier: '/cartes/son-fc-ting.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  fci_toast: { fichier: '/cartes/son-fci-toast.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  fci_portes: { fichier: '/cartes/son-fci-portes.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  cm_musique: { fichier: '/cartes/son-cm-musique.mp3', volume: 0.6, baisserMusique: true, aLaDemande: true },
  cm_stop: { fichier: '/cartes/son-cm-stop.mp3', volume: 0.8, baisserMusique: false, aLaDemande: true },
  cm_ruee: { fichier: '/cartes/son-cm-ruee.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  cm_ouf: { fichier: '/cartes/son-cm-ouf.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  rm_roule: { fichier: '/cartes/son-rm-roule.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  entree_rideau: { fichier: '/cartes/son-entree-rideau.mp3', volume: 0.75, baisserMusique: false, aLaDemande: true },
  entree_portes: { fichier: '/cartes/son-entree-portes.mp3', volume: 0.75, baisserMusique: false, aLaDemande: true },
  rm_double: { fichier: '/cartes/son-rm-double.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  cm_roulement: { fichier: '/cartes/son-cm-roulement.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  fci_bravo: { fichier: '/cartes/son-fci-bravo.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  fc_trinque: { fichier: '/cartes/son-fc-trinque.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  drj_flap: { fichier: '/cartes/son-drj-flap.mp3', volume: 0.7, baisserMusique: false, aLaDemande: true },
  drj_presse: { fichier: '/cartes/son-drj-presse.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  wri_clang: { fichier: '/cartes/son-wri-clang.mp3', volume: 0.8, baisserMusique: true, aLaDemande: true },
  wri_flambe: { fichier: '/cartes/son-wri-flambe.mp3', volume: 0.75, baisserMusique: false, aLaDemande: true },
  exi_minuit: { fichier: '/cartes/son-exi-minuit.mp3', volume: 0.7, baisserMusique: true, aLaDemande: true },
  exi_palettes: { fichier: '/cartes/son-exi-palettes.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  bw_arret: { fichier: '/cartes/son-bw-arret.mp3', volume: 0.69, baisserMusique: false, aLaDemande: true },
  bw_gain: { fichier: '/cartes/son-bw-gain.mp3', volume: 0.82, baisserMusique: true, aLaDemande: true },
  bw_gros: { fichier: '/cartes/son-bw-gros.mp3', volume: 0.7, baisserMusique: true, aLaDemande: true },
  bw_perdu: { fichier: '/cartes/son-bw-perdu.mp3', volume: 0.34, baisserMusique: false, aLaDemande: true },
  bw_baron: { fichier: '/cartes/son-bw-baron.mp3', volume: 0.69, baisserMusique: true, aLaDemande: true },
  bw_carte: { fichier: '/cartes/son-bw-carte.mp3', volume: 0.77, baisserMusique: false, aLaDemande: true },
  bw_vol: { fichier: '/cartes/son-bw-vol.mp3', volume: 0.69, baisserMusique: false, aLaDemande: true },
  bw_sirene: { fichier: '/cartes/son-bw-sirene.mp3', volume: 0.53, baisserMusique: false, aLaDemande: true },
  bw_evade: { fichier: '/cartes/son-bw-evade.mp3', volume: 0.72, baisserMusique: true, aLaDemande: true },
  bw_menottes: { fichier: '/cartes/son-bw-menottes.mp3', volume: 0.87, baisserMusique: false, aLaDemande: true },
  bw_coffre: { fichier: '/cartes/son-bw-coffre.mp3', volume: 0.76, baisserMusique: false, aLaDemande: true },
  bw_cadran: { fichier: '/cartes/son-bw-cadran.mp3', volume: 0.71, baisserMusique: false, aLaDemande: true },
  bw_jackpot: { fichier: '/cartes/son-bw-jackpot.mp3', volume: 0.74, baisserMusique: true, aLaDemande: true },
  // L'Express du Baron : sifflet, tchou-tchou, freins, coffre, tunnel, police à cheval, wagon décroché, arrivée.
  ex_sifflet: { fichier: '/cartes/son-ex-sifflet.mp3', volume: 0.73, baisserMusique: true, aLaDemande: true },
  ex_tchou: { fichier: '/cartes/son-ex-tchou.mp3', volume: 0.73, baisserMusique: false, aLaDemande: true },
  ex_freins: { fichier: '/cartes/son-ex-freins.mp3', volume: 0.91, baisserMusique: false, aLaDemande: true },
  ex_coffre: { fichier: '/cartes/son-ex-coffre.mp3', volume: 0.83, baisserMusique: true, aLaDemande: true },
  ex_tunnel: { fichier: '/cartes/son-ex-tunnel.mp3', volume: 0.93, baisserMusique: false, aLaDemande: true },
  ex_police: { fichier: '/cartes/son-ex-police.mp3', volume: 0.85, baisserMusique: false, aLaDemande: true },
  ex_decroche: { fichier: '/cartes/son-ex-decroche.mp3', volume: 0.77, baisserMusique: false, aLaDemande: true },
  ex_arrivee: { fichier: '/cartes/son-ex-arrivee.mp3', volume: 0.77, baisserMusique: true, aLaDemande: true },
  // La nouvelle mise en scène : vapeur, vent des Alpes, tonnerre des Balkans, galop de la police, foule et feu d'artifice d'Istanbul.
  ex_vapeur: { fichier: '/cartes/son-ex-vapeur.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  ex_vent: { fichier: '/cartes/son-ex-vent.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  ex_tonnerre: { fichier: '/cartes/son-ex-tonnerre.mp3', volume: 0.85, baisserMusique: false, aLaDemande: true },
  ex_galop: { fichier: '/cartes/son-course-sabots.mp3', volume: 0.75, baisserMusique: false, aLaDemande: true },
  ex_foule: { fichier: '/cartes/son-course-foule.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  ex_feux: { fichier: '/cartes/son-ex-feux.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  ex_cadran: { fichier: '/cartes/son-bw-cadran.mp3', volume: 0.71, baisserMusique: false, aLaDemande: true },
  bw_multi: { fichier: '/cartes/son-bw-multi.mp3', volume: 0.79, baisserMusique: false, aLaDemande: true },
  // Le Braquage : le moteur de la perceuse, la mèche qui meule une dalle, la percée, l'alarme, les sifflets.
  br_moteur: { fichier: '/cartes/son-br-moteur.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  br_meule: { fichier: '/cartes/son-br-meule.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  br_meule_long: { fichier: '/cartes/son-br-meule-long.mp3', volume: 0.62, baisserMusique: false, aLaDemande: true },
  br_percee: { fichier: '/cartes/son-br-percee.mp3', volume: 0.85, baisserMusique: false, aLaDemande: true },
  br_alarme: { fichier: '/cartes/son-br-alarme.mp3', volume: 0.6, baisserMusique: true, aLaDemande: true },
  br_sifflet: { fichier: '/cartes/son-br-sifflet.mp3', volume: 0.42, baisserMusique: false, aLaDemande: true },
  // L'Évasion : les trois moteurs au départ, une voiture qui passe, le saut de la Seine (ev_fracas : inutilisé).
  ev_moteur: { fichier: '/cartes/son-ev-moteur.mp3', volume: 0.62, baisserMusique: false, aLaDemande: true },
  ev_passage: { fichier: '/cartes/son-ev-passage.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  ev_fracas: { fichier: '/cartes/son-ev-fracas.mp3', volume: 0.55, baisserMusique: false, aLaDemande: true },
  ev_saut: { fichier: '/cartes/son-ev-saut.mp3', volume: 0.62, baisserMusique: false, aLaDemande: true },
  // Le Choix du Baron (la Grande Donne) : le battage et la cascade, une carte retournée, l'éclat de la carte révélée.
  gd_battage: { fichier: '/cartes/son-gd-battage.mp3', volume: 0.6, baisserMusique: false, aLaDemande: true },
  gd_retourne: { fichier: '/cartes/son-gd-retourne.mp3', volume: 0.45, baisserMusique: false, aLaDemande: true },
  gd_eclat: { fichier: '/cartes/son-gd-eclat.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  // Le Pickpocket (le Bal du Grand Hôtel) : la valse du bal, un chapeau qui glisse sur le marbre.
  pp_valse: { fichier: '/cartes/son-pp-valse.mp3', volume: 0.45, baisserMusique: true, aLaDemande: true },
  pp_glisse: { fichier: '/cartes/son-pp-glisse.mp3', volume: 0.5, baisserMusique: false, aLaDemande: true },
  course_perdu: { fichier: '/cartes/son-course-perdu.mp3', volume: 0.52, baisserMusique: false, aLaDemande: true },
  tic: { fichier: '/cartes/son-tic.mp3', volume: 0.22, baisserMusique: false },
  annonce: { fichier: '/cartes/son-annonce.mp3', volume: 0.48, baisserMusique: false },
  vol: { fichier: '/cartes/son-vol.mp3', volume: 0.4, baisserMusique: false },
  reussite: { fichier: '/cartes/son-reussite.mp3', volume: 0.39, baisserMusique: false },
  echec: { fichier: '/cartes/son-echec.mp3', volume: 0.31, baisserMusique: false },
  // Fin de partie
  podium: { fichier: '/cartes/son-podium.mp3', volume: 0.54, baisserMusique: false },
  roulement: { fichier: '/cartes/son-roulement.mp3', volume: 1.0, baisserMusique: true },
  victoire: { fichier: '/cartes/son-victoire.mp3', volume: 0.98, baisserMusique: true },
  revelation: { fichier: '/cartes/son-revelation.mp3', volume: 0.73, baisserMusique: true },
  niveau: { fichier: '/cartes/son-niveau.mp3', volume: 0.49, baisserMusique: false },
  deblocage: { fichier: '/cartes/son-deblocage.mp3', volume: 0.47, baisserMusique: false },
  // Cartes d'événement (après la carte qui tourne)
  police: { fichier: '/cartes/son-police.mp3', volume: 0.45, baisserMusique: true },
  evt_trahison: { fichier: '/cartes/son-evt-trahison.mp3', volume: 0.5, baisserMusique: true },
  casse: { fichier: '/cartes/son-casse.mp3', volume: 0.68, baisserMusique: true },
  couvre_feu: { fichier: '/cartes/son-couvre-feu.mp3', volume: 0.4, baisserMusique: true },
  evt_alliance: { fichier: '/cartes/son-evt-alliance.mp3', volume: 0.63, baisserMusique: true },
  // Familles de cartes posées (en plus du bruit de la carte)
  billets: { fichier: '/cartes/son-billets.mp3', volume: 0.49, baisserMusique: false },
  diamants: { fichier: '/cartes/son-diamants.mp3', volume: 0.19, baisserMusique: false },
  lames: { fichier: '/cartes/son-lames.mp3', volume: 0.34, baisserMusique: false },
  lingots: { fichier: '/cartes/son-lingots.mp3', volume: 0.3, baisserMusique: false },
  chat: { fichier: '/cartes/son-chat.mp3', volume: 0.14, baisserMusique: false },
  alibi: { fichier: '/cartes/son-alibi.mp3', volume: 0.11, baisserMusique: false },
  // Amis et salon
  invitation: { fichier: '/cartes/son-invitation.mp3', volume: 0.41, baisserMusique: false },
  ami: { fichier: '/cartes/son-ami.mp3', volume: 0.24, baisserMusique: false },
  message: { fichier: '/cartes/son-message.mp3', volume: 0.16, baisserMusique: false },
  arrivee: { fichier: '/cartes/son-arrivee.mp3', volume: 0.5, baisserMusique: false },
};

/** Son propre à certaines cartes spéciales quand elles sont posées. */
export const SON_SPECIALE: Partial<Record<string, EffetSonore>> = {
  baron: 'baron',
  pickpocket: 'pickpocket',
  homme_de_main: 'homme_de_main',
  croupier: 'croupier',
  juge: 'juge',
};

/** Son d'une carte posée selon sa famille (Billets, Diamants, Lames, Lingots), le Chat noir ou une carte spéciale. */
export function sonDeCarte(carteId: string): EffetSonore | null {
  const c = CARTE[carteId];
  if (!c) return null;
  if (c.speciale) return SON_SPECIALE[c.speciale] ?? (c.speciale === 'alibi' ? 'alibi' : null);
  if (c.type === 'atout' || c.famille === 'chat_noir') return 'chat';
  return c.famille ?? null;
  return null;
}

/** Son propre à chaque carte d'événement, joué quand son nom apparaît. */
export const SON_EVENEMENT: Record<string, EffetSonore> = {
  descente_police: 'police',
  trahison: 'evt_trahison',
  casse_du_siecle: 'casse',
  couvre_feu: 'couvre_feu',
  alliance: 'evt_alliance',
};

/**
 * Musique jouée en boucle dans tout le jeu, et effets sonores. Les navigateurs (Safari surtout) interdisent le son
 * avant un premier geste : tout se débloque au premier toucher. Le bouton Son coupe la musique et les effets.
 */
const musique = (() => {
  let active = true;
  try {
    active = localStorage.getItem(CLE_MUSIQUE) !== 'off';
  } catch {
    /* préférence indisponible : son activé */
  }
  let audio: HTMLAudioElement | null = null;
  /** Morceau joué : la musique du jeu, ou celle du Salon privé. */
  let piste = '/cartes/musique.mp3';
  let changement = 0;
  let contexte: AudioContext | null = null;
  let gainMusique: GainNode | null = null;
  // Volumes choisis dans les Réglages (0 à 1).
  const volMusique = () => lireReglages().musique / 100;
  const volEffets = () => lireReglages().effets / 100;
  const abonnes = new Set<() => void>();
  const prevenir = () => abonnes.forEach((f) => f());

  // Les effets sont téléchargés tout de suite (quelques Ko) puis décodés quand le son est débloqué.
  const donnees = new Map<EffetSonore, Promise<ArrayBuffer | null>>();
  const tampons = new Map<EffetSonore, Promise<AudioBuffer | null>>();
  const telecharger = (nom: EffetSonore) => {
    if (!donnees.has(nom)) {
      donnees.set(
        nom,
        fetch(EFFETS[nom].fichier)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .catch(() => null),
      );
    }
    return donnees.get(nom)!;
  };
  const courants = (Object.keys(EFFETS) as EffetSonore[]).filter((n) => !EFFETS[n].aLaDemande);
  const prepares = new Set<EffetSonore>(courants);
  if (typeof window !== 'undefined') courants.forEach(telecharger);

  const ctx = (): AudioContext | null => {
    if (contexte) return contexte;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      contexte = AC ? new AC() : null;
    } catch {
      contexte = null;
    }
    return contexte;
  };
  const decoder = (nom: EffetSonore): Promise<AudioBuffer | null> => {
    const c = ctx();
    if (!c) return Promise.resolve(null);
    if (!tampons.has(nom)) {
      tampons.set(
        nom,
        telecharger(nom).then(
          (brut) =>
            brut
              ? new Promise<AudioBuffer | null>((ok) => {
                  // Forme « rappel » : la seule comprise par les anciennes versions de Safari. Les navigateurs récents
                  // renvoient aussi une promesse, qui échoue en plus du rappel : on la fait taire.
                  const p = c.decodeAudioData(brut.slice(0), ok, () => ok(null)) as Promise<AudioBuffer> | undefined;
                  p?.catch?.(() => ok(null));
                })
              : null,
        ),
      );
    }
    return tampons.get(nom)!;
  };

  const element = () => {
    if (!audio) {
      audio = new Audio(piste);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = VOLUME_MUSIQUE * volMusique();
    }
    return audio;
  };
  /** Sur iPhone et iPad, le volume d'un élément audio est imposé : on passe par Web Audio pour le baisser. */
  const brancherVolume = (a: HTMLAudioElement) => {
    if (gainMusique) return;
    const c = ctx();
    if (!c) return;
    try {
      gainMusique = c.createGain();
      gainMusique.gain.value = VOLUME_MUSIQUE * volMusique();
      c.createMediaElementSource(a).connect(gainMusique).connect(c.destination);
      a.volume = 1;
    } catch {
      gainMusique = null;
      a.volume = VOLUME_MUSIQUE * volMusique();
    }
  };
  /** Au moindre geste : débloque le son, prépare les effets et lance la musique si elle est activée. */
  const debloquer = () => {
    if (document.hidden) return;
    const c = ctx();
    if (c?.state === 'suspended') void c.resume().catch(() => undefined);
    prepares.forEach((n) => void decoder(n));
    if (!active) return;
    const a = element();
    if (!a.paused) return;
    brancherVolume(a);
    void a.play().catch(() => undefined);
  };
  if (typeof document !== 'undefined') {
    for (const evt of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(evt, debloquer, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) audio?.pause();
      else debloquer();
    });
  }

  const baisserMusique = (duree: number) => {
    const c = contexte;
    if (gainMusique && c) {
      const g = gainMusique.gain;
      const t = c.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(VOLUME_MUSIQUE_BAISSE * volMusique(), t, 0.08);
      g.setTargetAtTime(VOLUME_MUSIQUE * volMusique(), t + Math.max(0.3, duree - 0.4), 0.35);
    } else if (audio) {
      const a = audio;
      a.volume = VOLUME_MUSIQUE_BAISSE * volMusique();
      window.setTimeout(() => (a.volume = VOLUME_MUSIQUE * volMusique()), duree * 1000);
    }
  };
  // Réglage du volume de la musique : appliqué tout de suite, en douceur.
  abonnerReglages(() => {
    const v = VOLUME_MUSIQUE * volMusique();
    if (gainMusique && contexte) {
      gainMusique.gain.cancelScheduledValues(contexte.currentTime);
      gainMusique.gain.setTargetAtTime(v, contexte.currentTime, 0.05);
    } else if (audio) audio.volume = v;
  });

  /** vitesse : lecture plus aiguë (> 1) ou plus grave (< 1) ; volume : multiplie le volume prévu pour ce son. */
  const effet = async (nom: EffetSonore, opts: OptionsEffet = {}) => {
    if (!active || document.hidden || volEffets() === 0) return;
    const reglage = { ...EFFETS[nom], volume: EFFETS[nom].volume * volEffets() * (opts.volume ?? 1) };
    const c = ctx();
    if (c) {
      if (c.state === 'suspended') await c.resume().catch(() => undefined);
      const tampon = await decoder(nom);
      if (tampon && c.state === 'running') {
        const source = c.createBufferSource();
        const gain = c.createGain();
        gain.gain.value = reglage.volume;
        source.buffer = tampon;
        if (opts.vitesse) source.playbackRate.value = opts.vitesse;
        source.connect(gain).connect(c.destination);
        source.start();
        if (reglage.baisserMusique) baisserMusique(tampon.duration);
        return;
      }
    }
    // Navigateur sans Web Audio : simple lecture du fichier.
    const a = new Audio(reglage.fichier);
    a.volume = Math.min(1, reglage.volume);
    if (opts.vitesse) a.playbackRate = opts.vitesse;
    void a.play().catch(() => undefined);
  };

  /** Change de morceau en fondu (le salon du casino a sa propre musique). */
  const choisirPiste = (fichier: string) => {
    if (fichier === piste) return;
    piste = fichier;
    const a = audio;
    if (!a) return; // pas encore lancée : elle démarrera directement sur ce morceau
    const numero = ++changement;
    const jouait = !a.paused;
    const c = contexte;
    if (gainMusique && c) gainMusique.gain.setTargetAtTime(0, c.currentTime, 0.12);
    else a.volume = 0;
    window.setTimeout(() => {
      if (numero !== changement) return;
      a.src = piste;
      a.load();
      if (gainMusique && c) gainMusique.gain.setTargetAtTime(VOLUME_MUSIQUE * volMusique(), c.currentTime + 0.05, 0.4);
      else a.volume = VOLUME_MUSIQUE * volMusique();
      if (jouait && active && !document.hidden) void a.play().catch(() => undefined);
    }, 450);
  };

  /** Télécharge (et décode dès que le son est débloqué) des sons chargés à la demande. */
  const preparer = (noms: EffetSonore[]) => {
    noms.forEach((n) => {
      prepares.add(n);
      void telecharger(n);
      if (contexte) void decoder(n);
    });
  };

  return {
    active: () => active,
    choisirPiste,
    preparer,
    effet,
    basculer: () => {
      active = !active;
      try {
        localStorage.setItem(CLE_MUSIQUE, active ? 'on' : 'off');
      } catch {
        /* rien */
      }
      if (active) debloquer();
      else audio?.pause();
      prevenir();
    },
    abonner: (f: () => void) => {
      abonnes.add(f);
      return () => {
        abonnes.delete(f);
      };
    },
  };
})();

/** Joue un effet sonore (rien si le son est coupé). */
export function jouerEffet(nom: EffetSonore, opts?: OptionsEffet) {
  void musique.effet(nom, opts);
}

/** Musique du Salon privé (jazz de cabaret) pendant qu'on est au casino, puis retour à celle du jeu. */
export function musiqueDuSalon(actif: boolean) {
  if (actif) musique.preparer(['machine_levier', 'machine_arret', 'machine_pieces', 'jeton', 'casino_entree', 'casino_annonce', 'entree_rideau', 'melange', 'coffre_ouvre', 'sirene', 'suspense', 'suspense_fort', 'lingots_pluie', 'bille']);
  musique.choisirPiste(actif ? MUSIQUES_CASINO.salon : '/cartes/musique.mp3');
}

/** Où l'on est dans le Salon privé : le salon lui-même, ou l'un de ses jeux. */
export type LieuCasino = 'salon' | 'machine' | 'contrebande' | 'grandprix' | 'nuits' | 'blackjack' | 'poker' | 'roulette' | 'folleNuit' | 'coffres' | 'couronne' | 'chute' | 'course' | 'baronWheel' | 'tickets' | 'toits' | 'keno' | 'eclair' | 'sicbo' | 'duel' | 'express';

/** Chaque jeu du salon a sa musique (boucle d'environ une minute), le salon garde son jazz de cabaret. */
const MUSIQUES_CASINO: Record<LieuCasino, string> = {
  salon: '/cartes/musique-casino.mp3',
  machine: '/cartes/musique-bandit.mp3',
  // The Smuggler's Fortune : le jazz de nuit (celui des Nuits du Baron, machine retirée).
  contrebande: '/cartes/musique-nuits.mp3',
  // Le Grand Prix de Monaco : la musique de course, entraînante.
  grandprix: '/cartes/musique-course.mp3',
  nuits: '/cartes/musique-nuits.mp3',
  blackjack: '/cartes/musique-blackjack.mp3',
  // Le poker : le jazz feutré du blackjack, même étage.
  poker: '/cartes/musique-blackjack.mp3',
  roulette: '/cartes/musique-roulette.mp3',
  eclair: '/cartes/musique-roulette.mp3',
  sicbo: '/cartes/musique-casino.mp3',
  duel: '/cartes/musique-blackjack.mp3',
  folleNuit: '/cartes/musique-folle-nuit.mp3',
  coffres: '/cartes/musique-coffres.mp3',
  couronne: '/cartes/musique-couronne.mp3',
  chute: '/cartes/musique-chute.mp3',
  course: '/cartes/musique-course.mp3',
  baronWheel: '/cartes/musique-baron-wheel.mp3',
  // Les tickets se grattent au Bar : le jazz du salon.
  tickets: '/cartes/musique-casino.mp3',
  // Sur les toits : la musique du train de nuit.
  toits: '/cartes/musique-express.mp3',
  // Le Keno, au Bar : le jazz du salon.
  keno: '/cartes/musique-casino.mp3',
  express: '/cartes/musique-express.mp3',
};
/** Les sons propres à chaque jeu, préparés en entrant dans le jeu. */
const SONS_DES_JEUX: Record<LieuCasino, EffetSonore[]> = {
  salon: [],
  machine: ['bandit_gain', 'bandit_jackpot'],
  contrebande: ['machine_levier', 'machine_arret', 'machine_pieces', 'bandit_gain', 'bandit_jackpot', 'fc_ting', 'bw_poincon', 'suspense', 'casino_annonce', 'br_moteur', 'ex_freins', 'entree_portes', 'coffre_ouvre', 'bw_jackpot', 'jeton', 'bw_multi', 'cf_ouvre', 'cf_butin', 'bw_cloche', 'cf_perdu', 'bw_sirene', 'bw_evade', 'bw_menottes', 'cf_encaisse', 'lingots_pluie', 'tt_atterrit', 'ev_fracas', 'ev_moteur', 'ev_passage', 'bw_coffre', 'bw_cadran', 'br_meule', 'br_meule_long', 'br_percee', 'br_alarme', 'br_sifflet'],
  grandprix: ['machine_levier', 'machine_arret', 'machine_pieces', 'bandit_gain', 'bandit_jackpot', 'fc_ting', 'bw_poincon', 'suspense', 'casino_annonce', 'jeton', 'bw_multi', 'bw_jackpot', 'cf_ouvre', 'ex_freins', 'ex_tunnel', 'ev_moteur', 'ev_passage', 'course_depart', 'course_foule', 'fn_fanfare', 'fci_bravo', 'lingots_pluie'],
  nuits: ['nuits_lancer', 'nuits_arret', 'nuits_gain', 'nuits_gros'],
  blackjack: ['bj_carte', 'bj_tour', 'bj_gain', 'bj_blackjack', 'bj_perdu'],
  poker: ['bj_carte', 'bj_tour', 'bj_gain', 'jeton'],
  roulette: ['rl_gain', 'rl_gros', 'rl_perdu'],
  duel: ['jeton', 'bj_carte', 'bj_tour', 'rl_gain', 'rl_gros', 'rl_perdu', 'fci_bravo', 'fc_ting', 'gd_retourne', 'gd_eclat', 'lingots_pluie'],
  sicbo: ['jeton', 'bj_carte', 'cm_roulement', 'rl_gain', 'rl_gros', 'rl_perdu', 'fci_bravo', 'fc_ting', 'bw_multi', 'lingots_pluie'],
  eclair: ['jeton', 'bille', 'rl_gain', 'rl_gros', 'rl_perdu', 'ex_tonnerre', 'dr_flash', 'fn_fanfare', 'fci_bravo', 'course_foule', 'bw_multi', 'lingots_pluie'],
  folleNuit: ['fn_intro', 'fn_depart', 'fn_tic', 'fn_gain', 'fn_fanfare', 'fn_perdu'],
  coffres: ['cf_ouvre', 'cf_butin', 'cf_police', 'cf_encaisse', 'cf_gros', 'cf_perdu'],
  couronne: ['cv_tic', 'cv_envol', 'cv_pie', 'cv_perdu', 'cv_encaisse', 'cv_gros'],
  chute: ['chute_lacher', 'chute_clou', 'chute_case', 'chute_case_bas', 'chute_gros'],
  baronWheel: ['bw_tic', 'bw_lancer', 'bw_arret', 'bw_gain', 'bw_gros', 'bw_perdu', 'bw_baron', 'bw_carte', 'bw_vol', 'bw_sirene', 'bw_evade', 'bw_menottes', 'bw_coffre', 'bw_cadran', 'bw_jackpot', 'bw_multi', 'bw_vapeur', 'bw_sifflet', 'bw_palette', 'bw_cloche', 'bw_pression', 'bw_poincon', 'bw_train_passe', 'dr_feu', 'dr_pistolet', 'dr_rail', 'dr_flash', 'wr_cloche', 'ct_toc', 'ct_porte', 'exi_minuit', 'exi_palettes', 'wri_clang', 'wri_flambe', 'drj_flap', 'drj_presse', 'cti_noir', 'cti_grince', 'fc_pop', 'fc_verse', 'fc_ting', 'fc_trinque', 'fci_toast', 'fci_portes', 'fci_bravo', 'cm_musique', 'cm_stop', 'cm_ruee', 'cm_ouf', 'cm_roulement', 'rm_roule', 'rm_double', 'entree_rideau', 'entree_portes', 'course_depart', 'course_gain', 'course_appel', 'ex_sifflet', 'ex_tchou', 'ex_freins', 'ex_coffre', 'ex_tunnel', 'ex_police', 'ex_decroche', 'ex_arrivee', 'ex_vapeur', 'ex_vent', 'ex_tonnerre', 'ex_galop', 'ex_foule', 'ex_feux', 'ex_cadran', 'br_moteur', 'br_meule', 'br_meule_long', 'br_percee', 'br_alarme', 'br_sifflet', 'ev_moteur', 'ev_passage', 'ev_fracas', 'ev_saut', 'gd_battage', 'gd_retourne', 'gd_eclat', 'pp_valse', 'pp_glisse', 'bj_carte', 'course_foule', 'lingots_pluie'],
  tickets: ['jeton', 'machine_pieces', 'lingots_pluie'],
  keno: ['jeton', 'selection', 'fc_ting', 'bw_multi', 'chute_clou', 'bw_jackpot', 'cf_encaisse', 'cf_gros', 'cf_perdu', 'lingots_pluie'],
  toits: ['jeton', 'selection', 'tt_pas', 'tt_saut', 'tt_atterrit', 'ex_sifflet', 'ex_decroche', 'ex_tunnel', 'ex_tonnerre', 'cf_encaisse', 'cf_gros', 'cf_perdu', 'lingots_pluie'],
  express: ['ex_sifflet', 'ex_tchou', 'ex_freins', 'ex_coffre', 'ex_tunnel', 'ex_police', 'ex_decroche', 'ex_arrivee', 'ex_vapeur', 'ex_vent', 'ex_tonnerre', 'ex_galop', 'ex_foule', 'ex_feux', 'ex_cadran', 'bw_menottes', 'bw_coffre', 'bw_multi', 'lingots_pluie'],
  course: ['course_appel', 'course_depart', 'course_sabots', 'course_foule', 'course_gain', 'course_gros', 'course_perdu'],
};

/** En entrant dans un jeu du salon : sa musique (en fondu) et ses sons. */
export function musiqueDuCasino(lieu: LieuCasino) {
  musique.preparer(SONS_DES_JEUX[lieu]);
  musique.choisirPiste(MUSIQUES_CASINO[lieu]);
}

/** Son des boutons : un clic discret partout, et un son propre à certains boutons (cartes, annonces, fenêtres). */
function sonDuBouton(b: Element): EffetSonore | null {
  if (b.closest('[data-son="aucun"]') || b.matches('.bouton-jouer, .bouton-musique, .bouton-menu-musique')) return null;
  if (b.matches('.carte-bouton')) return 'selection';
  if (b.closest('.choix-annonce')) return 'annonce';
  if (b.matches('.fermer')) return 'fermer';
  if (b.matches('.bouton-menu, .menu-entree, .bouton-icone, .chat-bouton')) return 'ouvrir';
  return 'clic';
}
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (e) => {
      const cible = e.target instanceof Element ? e.target : null;
      const bouton = cible?.closest('button');
      if (bouton) {
        if (!bouton.disabled) {
          const son = sonDuBouton(bouton);
          if (son) jouerEffet(son);
        }
      } else if (cible?.classList.contains('voile')) jouerEffet('fermer');
    },
    true,
  );
}

export function useMusique(): [boolean, () => void] {
  const [active, setActive] = useState(musique.active());
  useEffect(() => musique.abonner(() => setActive(musique.active())), []);
  return [active, musique.basculer];
}

/** Bouton musique en bas de page (accueil et salon) : l'icône et l'état écrit à côté. */
export function BoutonMusique() {
  const [active, basculer] = useMusique();
  return (
    <button
      type="button"
      className="bouton-musique"
      onClick={basculer}
      aria-pressed={active}
      aria-label={active ? tr('Couper la musique', 'Mute music') : tr('Remettre la musique', 'Turn music on')}
    >
      <IconeMusique active={active} />
      <span>{active ? tr('Musique activée', 'Music on') : tr('Musique coupée', 'Music off')}</span>
    </button>
  );
}

/** Icône du son : le haut-parleur doré, barré d'une croix quand le son est coupé. */
export function IconeMusique({ active }: { active: boolean }) {
  return <img className="icone-musique" src={active ? '/cartes/son-actif.webp' : '/cartes/son-coupe.webp'} alt="" draggable={false} />;
}

/**
 * Icône dessinée (fichier /cartes/icone-<nom>.webp) ; tant que l'image n'existe pas, un symbole de remplacement s'affiche.
 * Il suffit donc d'ajouter l'image pour qu'elle apparaisse, sans toucher au code.
 */
export function IconeImage({ nom, repli, className }: { nom: string; repli: string; className?: string }) {
  const [echec, setEchec] = useState(false);
  if (echec) {
    return (
      <span className={`icone-repli ${className ?? ''}`} aria-hidden="true">
        {repli}
      </span>
    );
  }
  return <img className={className} src={`/cartes/icone-${nom}.webp`} alt="" draggable={false} onError={() => setEchec(true)} />;
}

/**
 * Grande célébration plein écran : l'écran s'assombrit, des rayons dorés tournent, le médaillon surgit dans un cercle
 * d'or et une pluie de pièces et de confettis tombe. Un toucher referme ; sinon elle se referme seule.
 */
export function Celebration({ titre, etiquette, medaillon, legende, onFermer }: { titre: string; etiquette: string; medaillon: ReactNode; legende: string; onFermer: () => void }) {
  // La fonction est gardée dans une ref : le minuteur ne repart pas à chaque rendu.
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const t = window.setTimeout(() => fermer.current(), 7000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="celebration" role="dialog" aria-label={etiquette} onClick={onFermer}>
      <div className="celebration-rayons" aria-hidden="true" />
      <div className="celebration-pluie" aria-hidden="true">
        {Array.from({ length: 46 }, (_, k) => (
          <i
            key={k}
            className={k % 3 === 0 ? 'piece' : `confetti c${k % 4}`}
            style={{ left: `${(k * 37) % 100}%`, animationDelay: `${((k * 71) % 1600) / 1000}s`, animationDuration: `${2.4 + ((k * 13) % 12) / 10}s`, '--r': `${(k * 53) % 360}deg` } as CSSProperties}
          />
        ))}
      </div>
      <p className="celebration-titre">{titre}</p>
      <div className="celebration-medaillon">
        <span className="celebration-eclats" aria-hidden="true">
          {Array.from({ length: 16 }, (_, k) => (
            <i key={k} style={{ '--a': `${k * 22.5}deg`, '--l': `${92 + (k % 3) * 18}px` } as CSSProperties} />
          ))}
        </span>
        {medaillon}
      </div>
      <p className="celebration-nom">{legende}</p>
      <span className="celebration-suite">{tr('Touche pour continuer', 'Tap to continue')}</span>
    </div>
  );
}
