/**
 * The Smuggler's Fortune (shared/contrebande.ts) : le port de nuit en 1929, la machine du Baron (5 rouleaux × 3 rangées,
 * 20 lignes fixes), ses Free Spins (multiplicateur et Livraison du Baron) et ses trois bonus : le Convoi clandestin, le
 * Braquage du port et la Descente de police, avec quatre jackpots.
 *
 * Le serveur tire tout le tour (bonus compris) avant la moindre animation : l'écran le rejoue sans jamais rien y changer.
 * Seule la Descente de police se joue décision après décision (chaque étape est tirée par le serveur au moment où le
 * joueur choisit de continuer).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  BRAQUAGE_SF,
  cleSF,
  CONVOI_SF,
  DESCENTE_SF,
  estJetonSF,
  GAIN_MAX_SF,
  GAINS_SF,
  JACKPOTS_LISTE_SF,
  JACKPOTS_SF,
  JETONS_SF,
  LIGNES_SF,
  LIVRAISON_SF,
  MISES_SF,
  MULTIS_GRATUITS_SF,
  PAYANTS_SF,
  RANGEES_SF,
  RELANCE_GRATUITS_SF,
  risqueDescenteSF,
  ROULEAUX_SF,
  SCATTER_SF,
  sommetDescenteSF,
  TOURS_GRATUITS_MAX_SF,
  valeurDescenteSF,
  type BraquageSF,
  type ContenuCaisseSF,
  type ConvoiSF,
  type ForcerSF,
  type GratuitsSF,
  type GrilleSF,
  type HistoriqueSF,
  type IssueDescenteSF,
  type JackpotSF,
  type JetonSF,
  type LigneSF,
  type PayantSF,
  type SymboleSF,
  type TourServeurSF,
  type VoitureSF,
  type VueDescenteSF,
} from '../../shared/contrebande';
import type { VueCasino } from '../../shared/casino';
import type { Appel } from './App';
import { BarreMachine } from './BarreMachine';
import { annoncerGain, fermerAnnonceGain, palierAnnonce } from './AnnonceGain';
import { abonnerReglages, changerReglages, lireReglages } from './reglages';
import { dollars, dollarsCourt, misesDuJoueur, misesVerrouillees, PluieLingots, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
import { tr } from './traduction';
import { Fenetre, jouerEffet, mouvementReduit } from './ui';
import './contrebande.css';

const CLE_MISE = 'baron-sf-mise';
const CLE_TURBO = 'baron-sf-turbo';
const CLE_SON = 'baron-sf-son';
const CLE_CODE = 'baron-sf-code-test';
const pause = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));
const IMG = (n: string) => `/cartes/${n}.webp`;

/** Toutes les images du jeu (préchargées à l'arrivée). */
export const IMAGES_SF = [
  'sf-fond-paysage', 'sf-fond-portrait', 'sf-fond-free', 'sf-logo', 'sf-cadre', 'sf-fond-rouleaux', 'sf-bouton-spin', 'sf-plaque', 'sf-medaillon',
  'sf-sym-baron', 'sf-sym-duchesse', 'sf-sym-docker', 'sf-sym-inspecteur', 'sf-sym-caisse', 'sf-sym-montre', 'sf-sym-automobile', 'sf-sym-bouteille', 'sf-sym-bijoux', 'sf-sym-wild', 'sf-sym-scatter',
  'sf-entrepot', 'sf-voiture', 'sf-baron-pied', 'sf-grande-caisse', 'sf-grande-caisse-ouverte', 'sf-plaque-free-spins',
  'sf-convoi-fond', 'sf-convoi-fond-portrait', 'sf-voiture-noire', 'sf-voiture-bordeaux', 'sf-voiture-verte', 'sf-coffre-voiture', 'sf-plaque-convoi',
  'sf-braquage-fond', 'sf-braquage-fond-portrait', 'sf-caisse-fermee', 'sf-caisse-ouverte', 'sf-caisse-vide', 'sf-caisse-rare', 'sf-plaque-braquage',
  'sf-descente-fond', 'sf-descente-fond-portrait', 'sf-policiers', 'sf-baron-fuite', 'sf-sirene', 'sf-coffre-securise', 'sf-plaque-descente',
  'sf-jp-mini', 'sf-jp-minor', 'sf-jp-major', 'sf-jp-grand', 'sf-pieces', 'sf-jackpot-fond',
];

const IMAGE_SYMBOLE: Record<SymboleSF, string> = {
  baron: 'sf-sym-baron',
  duchesse: 'sf-sym-duchesse',
  docker: 'sf-sym-docker',
  inspecteur: 'sf-sym-inspecteur',
  bijoux: 'sf-sym-bijoux',
  automobile: 'sf-sym-automobile',
  montre: 'sf-sym-montre',
  caisse: 'sf-sym-caisse',
  bouteille: 'sf-sym-bouteille',
  wild: 'sf-sym-wild',
  scatter: 'sf-sym-scatter',
  convoi: 'sf-coffre-voiture',
  braquage: 'sf-caisse-rare',
  descente: 'sf-sirene',
};
const NOMS: Record<PayantSF, [string, string]> = {
  baron: ['Baron', 'Baron'],
  duchesse: ['Duchesse', 'Duchess'],
  docker: ['Docker', 'Docker'],
  inspecteur: ['Inspecteur', 'Inspector'],
  bijoux: ['Bijoux', 'Jewels'],
  automobile: ['Automobile', 'Motorcar'],
  montre: ['Montre', 'Pocket watch'],
  caisse: ['Caisse', 'Crate'],
  bouteille: ['Bouteille', 'Bottle'],
};
const NOMS_BONUS: Record<JetonSF, [string, string]> = { convoi: ['Convoi clandestin', 'Smugglers’ Convoy'], braquage: ['Braquage du port', 'Harbour Heist'], descente: ['Descente de police', 'Police Raid'] };
const COURTS_BONUS: Record<JetonSF | 'scatter', [string, string]> = { scatter: ['FREE SPINS', 'FREE SPINS'], convoi: ['CONVOI', 'CONVOY'], braquage: ['BRAQUAGE', 'HEIST'], descente: ['DESCENTE', 'RAID'] };
const NOMS_JP: Record<JackpotSF, string> = { mini: 'MINI', minor: 'MINOR', major: 'MAJOR', grand: 'GRAND' };
const LIEUX_DESCENTE: [string, string][] = [
  ['Le quai', 'The quay'],
  ['L’entrepôt', 'The warehouse'],
  ['Les toits', 'The rooftops'],
  ['La ruelle', 'The alley'],
  ['La voiture', 'The getaway car'],
];
/** Les couleurs des lignes gagnantes (or, rubis, ambre, émeraude…), une par ligne. */
const COULEURS_LIGNES = ['#ffd45e', '#ff5d6c', '#ffb347', '#6ee7a8', '#ffe9a8', '#ff8fa3', '#f6c453', '#9be7ff', '#ffa45e', '#d6a2ff', '#fff1b0', '#ff6f91', '#c9f27a', '#ffcf6b', '#7fd8ff', '#ff9b71', '#f2e394', '#e58cff', '#8df0c8', '#ffbd9b'];
const nomSymbole = (s: PayantSF) => tr(NOMS[s][0], NOMS[s][1]);
const court = (n: number) => dollarsCourt(n);

type Defile = { bandes: SymboleSF[][]; durees: number[]; cle: number };
type Pastilles = Record<JetonSF | 'scatter', number>;
const ZERO: Pastilles = { scatter: 0, convoi: 0, braquage: 0, descente: 0 };
/** Le symbole montré sur une case où la Livraison du Baron va poser un Médaillon. */
const SUBSTITUT: SymboleSF = 'caisse';

function grilleDepart(): GrilleSF {
  const s: SymboleSF[][] = [
    ['duchesse', 'baron', 'montre'],
    ['caisse', 'wild', 'bijoux'],
    ['inspecteur', 'baron', 'automobile'],
    ['bouteille', 'scatter', 'docker'],
    ['montre', 'baron', 'caisse'],
  ];
  return s.map((col) => col.map((x) => ({ s: x })));
}
// « ?test » lu dès le chargement du site (avant que l'appli ne réécrive l'adresse), et retenu pour la session.
const TEST_A_L_OUVERTURE = typeof location !== 'undefined' && /test/i.test(location.search + location.hash);
try {
  if (TEST_A_L_OUVERTURE) sessionStorage.setItem('sf-test-dispo', '1');
} catch {
  /* navigation privée : seulement tant que l'adresse garde « ?test » */
}

// Les symboles qui défilent : ceux du jeu de base, ou ceux des Free Spins (pas de jetons de bonus, pas de bouteille).
const ALEA: SymboleSF[] = [...PAYANTS_SF, ...PAYANTS_SF, 'wild', 'scatter', 'convoi', 'braquage', 'descente'];
const ALEA_GRATUITS: SymboleSF[] = [...PAYANTS_SF.filter((s) => s !== 'bouteille'), ...PAYANTS_SF.filter((s) => s !== 'bouteille'), 'wild', 'scatter'];
const auHasard = (gratuit = false) => {
  const l = gratuit ? ALEA_GRATUITS : ALEA;
  return l[Math.floor(Math.random() * l.length)];
};

// ---------------------------------------------------------------------------------------------------------------
// Mise en page

const MQ_GRAND = '(min-aspect-ratio: 5 / 4) and (min-width: 900px)';
function useGrandEcran() {
  const [grand, setGrand] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(MQ_GRAND).matches);
  useEffect(() => {
    const m = window.matchMedia?.(MQ_GRAND);
    if (!m) return;
    const f = () => setGrand(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return grand;
}

/**
 * La taille des cases (--ch, --cw), d'après la place de la scène ; et la boîte du décor (« cover ») pour poser ses
 * lueurs au bon endroit de l'image.
 */
function useMiseEnPage(ecran: RefObject<HTMLDivElement | null>, scene: RefObject<HTMLDivElement | null>, grand: boolean) {
  useEffect(() => {
    const placer = () => {
      const sc = scene.current;
      const ec = ecran.current;
      if (!sc || !ec) return;
      const W = sc.clientWidth;
      const H = sc.clientHeight;
      if (W > 0 && H > 0) {
        // Grand écran : le Baron, le cadre et les jackpots côte à côte (11,3 cases de large), la légende au-dessus du
        // cadre (5,35 cases de haut). Téléphone : jackpots, légende et cadre les uns sous les autres.
        const r = grand ? 1.12 : 0.95;
        const ch = Math.max(30, Math.floor(grand ? Math.min(H / 5.35, W / 11.3) : Math.min(H / 6.5, W / 6.2)));
        ec.style.setProperty('--ch', `${ch}px`);
        ec.style.setProperty('--cw', `${Math.floor(ch * r)}px`);
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const paysage = vw / vh >= 5 / 4;
      const a = paysage ? 16 / 9 : 2 / 3;
      const [w, h] = vw / vh > a ? [vw, vw / a] : [vh * a, vh];
      ec.style.setProperty('--dw', `${w}px`);
      ec.style.setProperty('--dh', `${h}px`);
    };
    placer();
    const ro = new ResizeObserver(placer);
    if (scene.current) ro.observe(scene.current);
    window.addEventListener('resize', placer);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', placer);
    };
  }, [ecran, scene, grand]);
}

// ---------------------------------------------------------------------------------------------------------------
// Petits morceaux

/** Un symbole : son image ; les jetons de bonus dans un médaillon doré, avec leur nom. */
function Symbole({ s }: { s: SymboleSF }) {
  if (estJetonSF(s))
    return (
      <span className={`sf-jeton ${s}`}>
        <img className="sf-jeton-fond" src={IMG('sf-medaillon')} alt="" draggable={false} />
        <img className="sf-jeton-icone" src={IMG(IMAGE_SYMBOLE[s])} alt="" draggable={false} />
        <b>{tr(COURTS_BONUS[s][0], COURTS_BONUS[s][1])}</b>
      </span>
    );
  return <img className="sf-symbole" src={IMG(IMAGE_SYMBOLE[s])} alt={s === 'wild' ? 'Wild' : s === 'scatter' ? tr('Jeton Free Games', 'Free Games chip') : nomSymbole(s)} draggable={false} />;
}

/** Un médaillon doré avec sa valeur (×5, ×10…). */
function Medaillon({ texte, className = '', style }: { texte: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={`sf-medaillon ${className}`} style={style}>
      <img src={IMG('sf-medaillon')} alt="" draggable={false} />
      <b>{texte}</b>
    </span>
  );
}

/** L'éclat doré (rayons Art déco qui tournent, lueur), derrière un gain ou une caisse. */
function Eclat({ className = '' }: { className?: string }) {
  return (
    <span className={`sf-eclat ${className}`} aria-hidden="true">
      <i />
      <img src={IMG('sf-eclat')} alt="" draggable={false} />
      <s />
    </span>
  );
}

/** Le décor : l'image, sa fumée, ses lampes qui vacillent, la poussière dans la lumière. */
function Decor({ gratuits }: { gratuits: boolean }) {
  const grains = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ x: (i * 37) % 100, y: 20 + ((i * 53) % 70), d: 9 + (i % 5) * 3, t: -((i * 1.7) % 12) })), []);
  return (
    <div className={`sf-decor ${gratuits ? 'gratuits' : ''}`} aria-hidden="true">
      <div className="sf-decor-boite">
        <span className="sf-lampe l1" />
        <span className="sf-lampe l2" />
        <span className="sf-lampe l3" />
        <span className="sf-lampe phare p1" />
        <span className="sf-lampe phare p2" />
      </div>
      <span className="sf-fumee f1" />
      <span className="sf-fumee f2" />
      <span className="sf-fumee f3" />
      {!mouvementReduit() &&
        grains.map((g, i) => <i key={i} className="sf-grain" style={{ left: `${g.x}%`, top: `${g.y}%`, animationDuration: `${g.d}s`, animationDelay: `${g.t}s` } as CSSProperties} />)}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Les scènes des bonus

interface VueConvoi {
  voitures: VoitureSF[];
  etats: ('attente' | 'route' | 'arrivee' | 'partie' | 'arretee')[];
  /** Les multiplicateurs déjà livrés (dans l'ordre). */
  livres: number[];
  fin: ConvoiSF | null;
  cle: number;
}
interface VueBraquage {
  b: BraquageSF;
  /** Ce que montre chaque caisse (null : fermée), l'ordre des caisses ouvertes, et celles montrées à la fin. */
  contenus: (ContenuCaisseSF | null)[];
  ouvertes: number[];
  revelees: number[];
  restants: number;
  gains: number;
  multis: number[];
  rare: Extract<ContenuCaisseSF, { type: 'rare' }> | null;
  attend: boolean;
  fin: boolean;
  dernier: number | null;
}
type PhaseDescente = 'intro' | 'choix' | 'attente' | 'reussi' | 'pris' | 'securise' | 'echappe';
interface VueDescente {
  mise: number;
  butin: number;
  cran: number;
  deja: number;
  test: boolean;
  phase: PhaseDescente;
  gain: number;
  erreur: string | null;
}

function SceneConvoi({ v, mise, onFin }: { v: VueConvoi; mise: number; onFin: () => void }) {
  const somme = v.livres.reduce((a, b) => a + b, 0);
  return (
    <div className="sf-scene-bonus sf-convoi" onClick={v.fin ? onFin : undefined}>
      <div className="sf-bonus-fond" />
      <img className="sf-bonus-plaque" src={IMG('sf-plaque-convoi')} alt={tr('Le Convoi clandestin', 'The Smugglers’ Convoy')} />
      <div className="sf-convoi-compte">
        <span>{tr('Cargaisons livrées', 'Cargo delivered')}</span>
        <div className="sf-convoi-livres">
          {v.livres.map((m, i) => (
            <Medaillon key={i} texte={`×${m}`} className="pop" />
          ))}
          {!v.livres.length && <em>—</em>}
        </div>
        <strong>
          {tr('Total', 'Total')} ×{somme} = {court(somme * mise)}
        </strong>
      </div>
      <div className="sf-route">
        <span className="sf-entrepot-porte" />
        {v.voitures.map((c, i) => (
          <div key={`${v.cle}-${i}`} className={`sf-voiture-convoi ${v.etats[i]}`} style={{ '--i': i } as CSSProperties}>
            <img className="sf-voiture-img" src={IMG(`sf-voiture-${c.couleur}`)} alt="" draggable={false} />
            <span className="sf-phares" />
            <span className="sf-echappement" />
            {v.etats[i] === 'arrivee' && (
              <span className="sf-cargaison">
                <img src={IMG('sf-coffre-voiture')} alt="" />
                <Medaillon texte={`×${c.multi}`} />
              </span>
            )}
            {v.etats[i] === 'arretee' && (
              <>
                <span className="sf-gyrophare" />
                <b className="sf-tampon">{tr('ARRÊTÉE !', 'STOPPED!')}</b>
              </>
            )}
          </div>
        ))}
      </div>
      {v.fin && (
        <div className="sf-bonus-fin">
          {v.fin.complet && <b className="sf-complet">{tr(`CONVOI COMPLET ! ×${CONVOI_SF.complet}`, `FULL CONVOY! ×${CONVOI_SF.complet}`)}</b>}
          <p className="sf-calcul">
            {v.fin.somme ? `(${v.voitures.filter((x) => x.arrive).map((x) => `×${x.multi}`).join(' + ')})${v.fin.complet ? ` × ${CONVOI_SF.complet}` : ''} × ${court(mise)}` : tr('Aucune cargaison livrée', 'No cargo delivered')}
          </p>
          <strong className="sf-bonus-gain">{dollars(v.fin.gain)}</strong>
          <button type="button" className="sf-bouton-or" onClick={onFin}>
            {tr('Continuer', 'Continue')}
          </button>
        </div>
      )}
    </div>
  );
}

function ContenuCaisse({ c, mise }: { c: ContenuCaisseSF; mise: number }) {
  if (c.type === 'gain') return <b className="sf-caisse-gain">{court(c.x * mise)}</b>;
  if (c.type === 'multi') return <Medaillon texte={`×${c.x}`} className="sf-caisse-multi" />;
  if (c.type === 'choix') return <b className="sf-caisse-choix">{tr('+1 CHOIX', '+1 PICK')}</b>;
  if (c.type === 'vide') return <b className="sf-caisse-videmot">{tr('VIDE', 'EMPTY')}</b>;
  return c.jackpot ? <img className="sf-caisse-jp" src={IMG(`sf-jp-${c.jackpot}`)} alt={`JACKPOT ${NOMS_JP[c.jackpot]}`} /> : <b className="sf-caisse-gain rare">{court(c.x * mise)}</b>;
}

function SceneBraquage({ v, mise, onCaisse, onFin }: { v: VueBraquage; mise: number; onCaisse: (i: number) => void; onFin: () => void }) {
  const multi = v.multis.length ? v.multis.reduce((a, b) => a + b, 0) : 1;
  const total = v.gains * multi + (v.rare?.x ?? 0);
  return (
    <div className="sf-scene-bonus sf-braquage">
      <div className="sf-bonus-fond" />
      <img className="sf-bonus-plaque" src={IMG('sf-plaque-braquage')} alt={tr('Le Braquage du port', 'The Harbour Heist')} />
      <div className="sf-braquage-compteurs">
        <span>
          <small>{tr('Choix', 'Picks')}</small>
          <b>{v.restants}</b>
        </span>
        <span>
          <small>{tr('Butin', 'Loot')}</small>
          <b>{court(v.gains * mise)}</b>
        </span>
        <Medaillon texte={`×${multi}`} className={v.multis.length ? 'actif' : ''} />
      </div>
      <div className="sf-caisses">
        {v.contenus.map((c, i) => {
          const ouverte = v.ouvertes.includes(i);
          const revelee = v.revelees.includes(i);
          const image = !c ? 'sf-caisse-fermee' : c.type === 'rare' ? 'sf-caisse-rare' : c.type === 'vide' ? 'sf-caisse-vide' : 'sf-caisse-ouverte';
          return (
            <button key={i} type="button" className={`sf-caisse ${c ? 'ouverte' : ''} ${revelee ? 'revelee' : ''} ${c?.type ?? ''} ${v.dernier === i ? 'derniere' : ''}`} disabled={!!c || !v.attend} onClick={() => onCaisse(i)} aria-label={tr(`Caisse ${i + 1}`, `Crate ${i + 1}`)}>
              {ouverte && c && c.type !== 'vide' && <Eclat className={c.type === 'rare' ? 'grand' : ''} />}
              <img src={IMG(image)} alt="" draggable={false} />
              {c && (
                <span className="sf-caisse-contenu">
                  <ContenuCaisse c={c} mise={mise} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="sf-braquage-aide">
        {v.fin ? '' : v.attend ? tr(`Choisis une caisse (encore ${v.restants})`, `Pick a crate (${v.restants} left)`) : '…'}
      </p>
      {v.fin && (
        <div className="sf-bonus-fin">
          <p className="sf-calcul">
            {court(v.gains * mise)} × {multi}
            {v.rare ? ` + ${v.rare.jackpot ? `JACKPOT ${NOMS_JP[v.rare.jackpot]}` : tr('caisse rare', 'rare crate')} ${court(v.rare.x * mise)}` : ''}
          </p>
          <strong className="sf-bonus-gain">{dollars(Math.round(total * mise))}</strong>
          <button type="button" className="sf-bouton-or" onClick={onFin}>
            {tr('Encaisser', 'Collect')}
          </button>
        </div>
      )}
    </div>
  );
}

function SceneDescente({ v, onChoix, onFin }: { v: VueDescente; onChoix: (c: 'securiser' | 'continuer') => void; onFin: () => void }) {
  const ech = DESCENTE_SF.echelle;
  const valeur = valeurDescenteSF(v) * v.mise;
  const suivant = sommetDescenteSF(v.cran) ? null : v.butin * ech[v.cran + 1] * v.mise;
  const risque = risqueDescenteSF(v.cran);
  const fini = v.phase === 'pris' || v.phase === 'securise' || v.phase === 'echappe';
  return (
    <div className={`sf-scene-bonus sf-descente phase-${v.phase}`}>
      <div className="sf-bonus-fond" />
      <img className="sf-sirene-coin gauche" src={IMG('sf-sirene')} alt="" />
      <img className="sf-sirene-coin droite" src={IMG('sf-sirene')} alt="" />
      <span className="sf-torche t1" />
      <span className="sf-torche t2" />
      <img className="sf-policiers-img" src={IMG('sf-policiers')} alt="" style={{ '--pres': v.phase === 'pris' ? 1.25 : 0.55 + v.cran * 0.12 } as CSSProperties} />
      <img className="sf-bonus-plaque" src={IMG('sf-plaque-descente')} alt={tr('La Descente de police', 'The Police Raid')} />
      <div className="sf-echelle">
        {ech.map((m, i) => (
          <div key={i} className={`sf-etape ${i < v.cran ? 'passee' : i === v.cran ? 'actuelle' : 'avenir'}`}>
            <Medaillon texte={`×${m}`} />
            <span>
              <small>{tr(LIEUX_DESCENTE[i][0], LIEUX_DESCENTE[i][1])}</small>
              <b>{court(v.butin * m * v.mise)}</b>
            </span>
            {i === v.cran && !fini && <img className="sf-baron-fuyant" src={IMG('sf-baron-fuite')} alt="" />}
          </div>
        ))}
      </div>
      <div className="sf-mallette">
        <img src={IMG('sf-coffre-securise')} alt="" />
        <span>
          <small>{tr('Butin sécurisé (mallette)', 'Secured loot (briefcase)')}</small>
          <b>{court(v.butin * v.mise)}</b>
        </span>
      </div>
      {v.phase === 'choix' && (
        <div className="sf-decision">
          <button type="button" className="sf-bouton-or" onClick={() => onChoix('securiser')}>
            {tr('SÉCURISER', 'SECURE')}
            <small>{dollars(valeur)}</small>
          </button>
          {suivant !== null && (
            <button type="button" className="sf-bouton-rouge" onClick={() => onChoix('continuer')}>
              {tr('CONTINUER', 'CONTINUE')}
              <small>
                {tr(`${dollars(suivant)} · risque ${risque} %`, `${dollars(suivant)} · ${risque}% risk`)}
              </small>
            </button>
          )}
          <p className="sf-decision-aide">{tr(`Pris par la police, tu ne gardes que la mallette (${dollars(v.butin * v.mise)}).`, `If caught, you only keep the briefcase (${dollars(v.butin * v.mise)}).`)}</p>
        </div>
      )}
      {v.phase === 'intro' && <p className="sf-descente-titre">{tr('La police découvre le réseau du Baron !', 'The police uncover the Baron’s network!')}</p>}
      {v.phase === 'attente' && <p className="sf-descente-titre suspense">{tr('Le Baron tente sa chance…', 'The Baron makes a run for it…')}</p>}
      {v.phase === 'reussi' && <p className="sf-descente-titre ok">{tr(`Échappé ! ×${ech[v.cran]}`, `Escaped! ×${ech[v.cran]}`)}</p>}
      {v.erreur && <p className="sf-descente-titre">{v.erreur}</p>}
      {fini && (
        <div className="sf-bonus-fin">
          <b className={`sf-complet ${v.phase === 'pris' ? 'rouge' : ''}`}>
            {v.phase === 'pris' ? tr('PRIS ! La police saisit le butin en jeu', 'CAUGHT! The police seize the loot at stake') : v.phase === 'echappe' ? tr('LE BARON S’ÉCHAPPE ! ×20', 'THE BARON GETS AWAY! ×20') : tr('BUTIN SÉCURISÉ', 'LOOT SECURED')}
          </b>
          <strong className="sf-bonus-gain">{dollars(v.gain)}</strong>
          {v.test && <small>{tr('Mode test : rien n’est versé', 'Test mode: nothing is paid')}</small>}
          <button type="button" className="sf-bouton-or" onClick={onFin}>
            {tr('Continuer', 'Continue')}
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Les fenêtres : règles et gains, réglages, historique, test

function Regles({ mise, onFermer }: { mise: number; onFermer: () => void }) {
  const pl = mise / LIGNES_SF.length;
  return (
    <Fenetre titre={tr('Règles et gains', 'Rules and payouts')} onFermer={onFermer} large>
      <div className="sf-regles">
        <p>
          {tr(
            `5 rouleaux, 3 rangées, ${LIGNES_SF.length} lignes fixes. Une ligne paie dès 3 symboles identiques qui se suivent depuis le rouleau de gauche. Gains pour ta mise de ${dollars(mise)} (seul le plus gros gain de chaque ligne compte).`,
            `5 reels, 3 rows, ${LIGNES_SF.length} fixed lines. A line pays from 3 identical symbols in a row from the leftmost reel. Payouts for your ${dollars(mise)} bet (only the highest win per line counts).`,
          )}
        </p>
        <div className="sf-table-gains">
          {PAYANTS_SF.map((s) => (
            <div key={s} className="sf-gain-ligne">
              <img src={IMG(IMAGE_SYMBOLE[s])} alt="" />
              <b>{nomSymbole(s)}</b>
              {[5, 4, 3].map((n) => (
                <span key={n}>
                  {n}× <em>{court(GAINS_SF[s][n - 3] * pl)}</em>
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="sf-regle">
          <img src={IMG('sf-sym-wild')} alt="" />
          <p>{tr('WILD, le Médaillon du Baron : remplace tous les symboles classiques (pas le jeton Free Games ni les jetons de bonus). Il ne tombe que sur les rouleaux 2 à 5.', 'WILD, the Baron’s Medallion: replaces every regular symbol (not the Free Games chip nor the bonus tokens). It only lands on reels 2 to 5.')}</p>
        </div>
        <div className="sf-regle">
          <img src={IMG('sf-sym-scatter')} alt="" />
          <p>
            {tr(
              `JETON FREE GAMES (scatter) : 3, 4 ou 5 n'importe où paient ${SCATTER_SF.gains.join(', ')} fois la mise et donnent ${SCATTER_SF.tours.join(', ')} FREE SPINS. Pendant les Free Spins, chaque Médaillon fait monter le multiplicateur (×${MULTIS_GRATUITS_SF.slice(1).join(', ×')}) qui multiplie les gains des lignes et ne redescend pas. La Livraison du Baron ouvre les Free Spins${LIVRAISON_SF.chance ? ' et peut revenir à chaque tour' : ''} : sa voiture dépose des Médaillons. 3 jetons Free Games de plus : +${RELANCE_GRATUITS_SF} tours (${TOURS_GRATUITS_MAX_SF} au plus).`,
              `FREE GAMES CHIP (scatter): 3, 4 or 5 anywhere pay ${SCATTER_SF.gains.join(', ')} times the bet and award ${SCATTER_SF.tours.join(', ')} FREE SPINS. During Free Spins, every Medallion raises the multiplier (×${MULTIS_GRATUITS_SF.slice(1).join(', ×')}), which multiplies line wins and never goes down. The Baron’s Delivery opens the Free Spins${LIVRAISON_SF.chance ? ' and may come back on any spin' : ''}: his car drops Medallions. 3 more Free Games chips: +${RELANCE_GRATUITS_SF} spins (${TOURS_GRATUITS_MAX_SF} at most).`,
            )}
          </p>
        </div>
        <div className="sf-regle">
          <Symbole s="convoi" />
          <p>
            {tr(
              `CONVOI CLANDESTIN : 3 jetons ou plus. Une voiture par jeton, chacune avec une cargaison ×2, ×3, ×5 ou ×10. Celles qui arrivent à l'entrepôt ajoutent leur multiplicateur : gain = mise × somme. Si toutes arrivent : ×${CONVOI_SF.complet}.`,
              `SMUGGLERS’ CONVOY: 3 tokens or more. One car per token, each carrying ×2, ×3, ×5 or ×10 cargo. Cars that reach the warehouse add their multiplier: win = bet × sum. If every car arrives: ×${CONVOI_SF.complet}.`,
            )}
          </p>
        </div>
        <div className="sf-regle">
          <Symbole s="braquage" />
          <p>
            {tr(
              `BRAQUAGE DU PORT : 3 jetons ou plus. 9 caisses : ouvre-en autant que de jetons. Elles cachent des gains, des multiplicateurs (additionnés, ils multiplient les gains à la fin), +1 CHOIX, du vide, et parfois une caisse rare : un jackpot.`,
              `HARBOUR HEIST: 3 tokens or more. 9 crates: open as many as tokens. They hide wins, multipliers (added together, they multiply the wins at the end), +1 PICK, empty crates, and sometimes a rare crate: a jackpot.`,
            )}
          </p>
        </div>
        <div className="sf-regle">
          <Symbole s="descente" />
          <p>
            {tr(
              `DESCENTE DE POLICE : 3 sirènes ou plus. Le Baron fuit avec un butin, gardé dans sa mallette. À chaque étape (×${DESCENTE_SF.echelle.join(', ×')}) : SÉCURISER encaisse le butin × l'étape ; CONTINUER tente l'étape suivante (le risque est affiché). Pris : tu gardes la mallette. 4 sirènes : départ à ×3 ; 5 : à ×5.`,
              `POLICE RAID: 3 sirens or more. The Baron flees with loot, kept in his briefcase. At each step (×${DESCENTE_SF.echelle.join(', ×')}): SECURE collects loot × step; CONTINUE tries the next step (risk shown). Caught: you keep the briefcase. 4 sirens: start at ×3; 5: at ×5.`,
            )}
          </p>
        </div>
        {JACKPOTS_SF.actifs && (
          <div className="sf-jackpots-regle">
            {JACKPOTS_LISTE_SF.map((j) => (
              <span key={j}>
                <img src={IMG(`sf-jp-${j}`)} alt="" />
                <b>{NOMS_JP[j]}</b> {court(JACKPOTS_SF.montants[j] * mise)}
              </span>
            ))}
          </div>
        )}
        <h3>{tr('Les 20 lignes', 'The 20 lines')}</h3>
        <div className="sf-lignes-mini">
          {LIGNES_SF.map((l, i) => (
            <svg key={i} viewBox="0 0 5 3" aria-label={tr(`Ligne ${i + 1}`, `Line ${i + 1}`)}>
              {Array.from({ length: 15 }, (_, k) => (
                <rect key={k} x={Math.floor(k / 3) + 0.08} y={(k % 3) + 0.08} width={0.84} height={0.84} rx={0.12} className={l[Math.floor(k / 3)] === k % 3 ? 'on' : ''} />
              ))}
              <text x={0.15} y={0.72}>
                {i + 1}
              </text>
            </svg>
          ))}
        </div>
        <p className="sf-petit">
          {tr(
            `Retour moyen au joueur : 96,2 % (calculé, et vérifié sur 12 millions de tours simulés). Gain plafonné à ${GAIN_MAX_SF.toLocaleString('fr-FR')} fois la mise par tour. Tous les résultats sont tirés par le serveur avant l'animation. Argent fictif : rien ne se gagne ni ne se perd pour de vrai.`,
            `Return to player: 96.2% (computed, and checked over 12 million simulated spins). Wins are capped at ${GAIN_MAX_SF.toLocaleString('en-US')} times the bet per spin. Every result is drawn by the server before the animation. Play money: nothing is won or lost for real.`,
          )}
        </p>
      </div>
    </Fenetre>
  );
}

function Historique({ liste, onFermer }: { liste: HistoriqueSF[]; onFermer: () => void }) {
  const noms: Record<string, [string, string]> = { gratuits: ['Free Spins', 'Free Spins'], convoi: ['Convoi', 'Convoy'], braquage: ['Braquage', 'Heist'], descente: ['Descente', 'Raid'] };
  return (
    <Fenetre titre={tr('Historique des tours', 'Spin history')} onFermer={onFermer}>
      {!liste.length && <p>{tr('Aucun tour pour le moment.', 'No spins yet.')}</p>}
      <ul className="sf-historique">
        {liste.map((h) => (
          <li key={h.id} className={h.gain > 0 ? 'gagne' : ''}>
            <span>
              <b>{new Date(h.t).toLocaleTimeString(tr('fr-FR', 'en-GB'), { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b>
              <small title={h.id}>#{h.id.slice(0, 8)}</small>
            </span>
            <span>
              {tr('Mise', 'Bet')} {court(h.mise)}
            </span>
            <span className="sf-histo-gain">{h.gain > 0 ? `+${court(h.gain)}` : '—'}</span>
            <span className="sf-histo-bonus">
              {h.bonus.map((b) => (
                <i key={b}>{b.startsWith('jackpot-') ? `JACKPOT ${b.slice(8).toUpperCase()}` : tr(noms[b]?.[0] ?? b, noms[b]?.[1] ?? b)}</i>
              ))}
              {h.test && <i className="test">TEST</i>}
            </span>
          </li>
        ))}
      </ul>
    </Fenetre>
  );
}

function PanneauTest({ code, setCode, appel, onLancer, onFermer }: { code: string; setCode: (c: string) => void; appel: Appel; onLancer: (f: ForcerSF) => void; onFermer: () => void }) {
  const [etat, setEtat] = useState<string | null>(null);
  const verifier = async () => {
    const r = await appel('casino_contrebande_test', { code });
    setEtat(r.ok ? tr('Code accepté.', 'Code accepted.') : (r.erreur ?? tr('Refusé.', 'Refused.')));
  };
  const B = ({ f, children }: { f: ForcerSF; children: ReactNode }) => (
    <button type="button" onClick={() => onLancer(f)} disabled={!code}>
      {children}
    </button>
  );
  return (
    <Fenetre titre={tr('Interface de test', 'Test panel')} onFermer={onFermer}>
      <p className="sf-petit">{tr('Réservée aux essais : le serveur exige son code secret. Un tour de test ne débite ni ne verse rien.', 'For testing only: the server requires its secret code. A test spin neither debits nor pays anything.')}</p>
      <div className="sf-test-code">
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder={tr('Code secret', 'Secret code')} autoComplete="off" />
        <button type="button" onClick={() => void verifier()} disabled={!code}>
          {tr('Vérifier', 'Check')}
        </button>
      </div>
      {etat && <p>{etat}</p>}
      <div className="sf-test-boutons">
        <B f={{ gros: true }}>{tr('Très gros gain', 'Huge win')}</B>
        {[3, 4, 5].map((n) => (
          <B key={`s${n}`} f={{ scatters: n }}>
            Free Spins ({n})
          </B>
        ))}
        <B f={{ scatters: 3, livraison: true }}>{tr('Free Spins + Livraison', 'Free Spins + Delivery')}</B>
        {[3, 4, 5].map((n) => (
          <B key={`c${n}`} f={{ convoi: n }}>
            {tr('Convoi', 'Convoy')} ({n})
          </B>
        ))}
        {[3, 4, 5].map((n) => (
          <B key={`b${n}`} f={{ braquage: n }}>
            {tr('Braquage', 'Heist')} ({n})
          </B>
        ))}
        {JACKPOTS_LISTE_SF.map((j) => (
          <B key={j} f={{ braquage: 3, jackpot: j }}>
            Jackpot {NOMS_JP[j]}
          </B>
        ))}
        {[3, 4, 5].map((n) => (
          <B key={`d${n}`} f={{ descente: n }}>
            {tr('Descente', 'Raid')} ({n})
          </B>
        ))}
        <B f={{ scatters: 3, convoi: 3, braquage: 3 }}>{tr('Tout à la fois', 'Everything at once')}</B>
      </div>
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Le jeu

export function JeuContrebande({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  void onRetour;
  const [mise, setMise] = useState(() => {
    const m = Number(localStorage.getItem(CLE_MISE));
    if (misesDuJoueur(MISES_SF).includes(m)) return m;
    const ok = misesDuJoueur(MISES_SF).filter((x) => x <= Math.max(MISES_SF[0], vue.solde / 50));
    return ok[ok.length - 1] ?? MISES_SF[0];
  });
  const [grille, setGrille] = useState<GrilleSF>(grilleDepart);
  const grilleAffichee = useRef<GrilleSF>(grille);
  grilleAffichee.current = grille;
  const [defile, setDefile] = useState<Defile | null>(null);
  const [roule, setRoule] = useState(false);
  const [arretes, setArretes] = useState(ROULEAUX_SF);
  const [attente, setAttente] = useState<number[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [gagnantes, setGagnantes] = useState<Set<string>>(new Set());
  const [lignes, setLignes] = useState<LigneSF[]>([]);
  const [ligneActive, setLigneActive] = useState<number | null>(null);
  const [resultat, setResultat] = useState<{ gain: number; texte: string } | null>(null);
  const [pastilles, setPastilles] = useState<Pastilles>(ZERO);
  const [fs, setFs] = useState<{ tour: number; total: number; multi: number; gain: number; monte: number; plus: number } | null>(null);
  const [cachees, setCachees] = useState<Set<string>>(new Set());
  const [livraison, setLivraison] = useState<{ cle: number; posees: Set<string> } | null>(null);
  const [intro, setIntro] = useState<{ n: number; cle: number; fin: boolean } | null>(null);
  const [finFs, setFinFs] = useState<{ gain: number; cle: number } | null>(null);
  const [convoi, setConvoi] = useState<VueConvoi | null>(null);
  const [braquage, setBraquage] = useState<VueBraquage | null>(null);
  const [descente, setDescente] = useState<VueDescente | null>(null);
  const [jackpot, setJackpot] = useState<{ j: JackpotSF | null; montant: number; cle: number } | null>(null);
  const [fete, setFete] = useState<{ cle: number; n: number } | null>(null);
  const [panneau, setPanneau] = useState<'regles' | 'reglages' | 'historique' | 'test' | null>(null);
  const [historique, setHistorique] = useState<HistoriqueSF[]>([]);
  const [modeTest, setModeTest] = useState(false);
  // Le bouton de test n'apparaît qu'en ouvrant le site avec « ?test » dans l'adresse (retenu pour la session, même
  // après avoir navigué dans le casino) ; le serveur exige de toute façon son code secret.
  const testDispo = useMemo(() => {
    try {
      return TEST_A_L_OUVERTURE || sessionStorage.getItem('sf-test-dispo') === '1';
    } catch {
      return TEST_A_L_OUVERTURE;
    }
  }, []);
  const [codeTest, setCodeTestBrut] = useState(() => {
    try {
      return sessionStorage.getItem(CLE_CODE) ?? '';
    } catch {
      return '';
    }
  });
  const setCodeTest = (c: string) => {
    setCodeTestBrut(c);
    try {
      sessionStorage.setItem(CLE_CODE, c);
    } catch {
      /* rien */
    }
  };
  const ecranRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const grand = useGrandEcran();
  useMiseEnPage(ecranRef, sceneRef, grand);
  const [turbo, setTurbo] = useState(() => localStorage.getItem(CLE_TURBO) === '1');
  const basculerTurbo = () =>
    setTurbo((t) => {
      try {
        localStorage.setItem(CLE_TURBO, t ? '0' : '1');
      } catch {
        /* rien */
      }
      return !t;
    });
  const [reglages, setReglages] = useState(lireReglages);
  useEffect(() => abonnerReglages(setReglages), []);
  const sonActif = reglages.effets > 0 || reglages.musique > 0;
  /** Coupe ou remet les effets, la musique, ou les deux (en gardant les volumes d'avant). */
  const basculer = (quoi: 'effets' | 'musique' | 'tout') => {
    const r = lireReglages();
    let avant = { effets: 100, musique: 100 };
    try {
      avant = { ...avant, ...JSON.parse(localStorage.getItem(CLE_SON) ?? '{}') };
    } catch {
      /* valeurs par défaut */
    }
    const garder = (v: { effets: number; musique: number }) => {
      try {
        localStorage.setItem(CLE_SON, JSON.stringify(v));
      } catch {
        /* rien */
      }
    };
    if (quoi === 'tout') {
      if (r.effets > 0 || r.musique > 0) {
        garder({ effets: r.effets || avant.effets, musique: r.musique || avant.musique });
        changerReglages({ effets: 0, musique: 0 });
      } else changerReglages({ effets: avant.effets || 100, musique: avant.musique || 100 });
      return;
    }
    if (r[quoi] > 0) {
      garder({ ...avant, [quoi]: r[quoi] });
      changerReglages({ [quoi]: 0 });
    } else changerReglages({ [quoi]: avant[quoi] || 100 });
  };
  const [pleinEcran, setPleinEcran] = useState(false);
  const docPE = typeof document !== 'undefined' ? (document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }) : null;
  const racinePE = typeof document !== 'undefined' ? (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }) : null;
  const peutPleinEcran = !!(racinePE?.requestFullscreen || racinePE?.webkitRequestFullscreen);
  useEffect(() => {
    const f = () => setPleinEcran(!!(document.fullscreenElement || docPE?.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', f);
    document.addEventListener('webkitfullscreenchange', f);
    return () => {
      document.removeEventListener('fullscreenchange', f);
      document.removeEventListener('webkitfullscreenchange', f);
    };
  }, [docPE]);
  const basculerPleinEcran = () => {
    try {
      if (pleinEcran) {
        if (document.exitFullscreen) void document.exitFullscreen();
        else docPE?.webkitExitFullscreen?.();
      } else if (racinePE?.requestFullscreen) void racinePE.requestFullscreen();
      else racinePE?.webkitRequestFullscreen?.();
    } catch {
      /* refusé par le navigateur */
    }
  };

  const vivant = useRef(true);
  const delaiAuto = useRef(400);
  const cle = useRef(1);
  const reveilCaisse = useRef<((i: number) => void) | null>(null);
  const reveilClic = useRef<(() => void) | null>(null);
  const reveilDecision = useRef<((c: 'securiser' | 'continuer') => void) | null>(null);
  useEffect(() => {
    vivant.current = true;
    for (const n of IMAGES_SF) new Image().src = IMG(n);
    return () => {
      vivant.current = false;
      reveilCaisse.current?.(0);
      reveilClic.current?.();
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_MISE, String(mise));
    } catch {
      /* rien */
    }
  }, [mise]);

  const reduit = mouvementReduit();
  const rapide = () => turbo || reduit;
  /** Une pause de l'animation (raccourcie en turbo). */
  const attendre = (ms: number) => pause(rapide() ? Math.round(ms * 0.45) : ms);
  /** Attendre un clic (ou le délai, s'il y en a un). */
  const attendreClic = (delai?: number) =>
    new Promise<void>((ok) => {
      let fait = false;
      const fin = () => {
        if (fait) return;
        fait = true;
        reveilClic.current = null;
        ok();
      };
      reveilClic.current = fin;
      if (delai) window.setTimeout(fin, delai);
    });
  const toucher = () => reveilClic.current?.();

  const solde = useSoldeAnime(Math.max(0, vue.solde - masque));

  // ----- Les rouleaux -----

  /** Fait tourner les rouleaux jusqu'à la grille donnée (les cases cachées montrent un symbole d'attente). */
  const tourner = async (finale: GrilleSF, opts: { gratuit?: boolean; cacher?: string[] } = {}) => {
    const cache = new Set(opts.cacher ?? []);
    const montree: GrilleSF = finale.map((col, r) => col.map((c, l) => (cache.has(cleSF(r, l)) ? { s: SUBSTITUT } : c)));
    setCachees(cache);
    setPastilles(ZERO);
    if (reduit) {
      setGrille(montree);
      setArretes(ROULEAUX_SF);
      const p = { ...ZERO };
      for (const col of montree) for (const c of col) if (c.s === 'scatter' || estJetonSF(c.s)) p[c.s as keyof Pastilles]++;
      setPastilles(p);
      jouerEffet('machine_arret');
      await pause(150);
      return;
    }
    // L'attente : quand 2 jetons Free Games (ou 2 jetons du même bonus) sont déjà là, les rouleaux suivants tournent plus longtemps.
    const durees: number[] = [];
    const chauds: number[] = [];
    let fin = turbo ? 420 : opts.gratuit ? 720 : 860;
    const compte = { ...ZERO };
    for (let r = 0; r < ROULEAUX_SF; r++) {
      if (r) fin += turbo ? 110 : opts.gratuit ? 200 : 240;
      const chaud = Object.values(compte).some((n) => n >= 2);
      if (chaud && !turbo) {
        fin += 950;
        chauds.push(r);
      }
      durees.push(fin);
      for (const c of montree[r]) if (c.s === 'scatter' || estJetonSF(c.s)) compte[c.s as keyof Pastilles]++;
    }
    // La bande descend : la grille d'arrivée en haut, la grille affichée en bas (le départ se fait sans saut).
    const depart = grilleAffichee.current;
    const bandes = montree.map((col, r) => {
      const n = 10 + r * 3 + (chauds.includes(r) ? 8 : 0);
      return [...col.map((c) => c.s), ...Array.from({ length: n }, () => auHasard(opts.gratuit)), ...(depart[r] ?? col).map((c) => c.s)];
    });
    setArretes(0);
    setAttente([]);
    setDefile({ bandes, durees, cle: cle.current++ });
    setRoule(false);
    await pause(40);
    setRoule(true);
    const t0 = performance.now();
    const p = { ...ZERO };
    for (let r = 0; r < ROULEAUX_SF; r++) {
      if (chauds[0] === r) {
        setAttente(chauds);
        jouerEffet('suspense');
      }
      await pause(Math.max(0, durees[r] - (performance.now() - t0)));
      if (!vivant.current) return;
      setArretes(r + 1);
      setGrille((g) => g.map((col, k) => (k === r ? montree[r] : col)));
      let special = false;
      for (const c of montree[r])
        if (c.s === 'scatter' || estJetonSF(c.s)) {
          p[c.s as keyof Pastilles]++;
          special = true;
        }
      setPastilles({ ...p });
      jouerEffet(montree[r].some((c) => c.s === 'scatter') ? 'fc_ting' : special ? 'bw_poincon' : 'machine_arret');
    }
    setAttente([]);
    setGrille(montree);
    setDefile(null);
    setRoule(false);
    await pause(120);
  };

  /** Montre les lignes gagnantes : toutes ensemble, puis une à une (pas en automatique ni en turbo). */
  const montrerLignes = async (ls: LigneSF[], multi = 1) => {
    if (!ls.length) return;
    setLignes(ls);
    setLigneActive(null);
    setGagnantes(new Set(ls.flatMap((l) => l.cases)));
    const total = ls.reduce((s, l) => s + l.gain, 0) * multi;
    setResultat({ gain: total, texte: '' });
    jouerEffet(total >= 5 * mise ? 'bandit_gain' : 'machine_pieces');
    if (total >= 5 * mise) setFete({ cle: cle.current++, n: total >= 20 * mise ? 26 : 10 });
    await attendre(ls.length === 1 ? 1300 : 1100);
    if (ls.length > 1 && !rapide() && !tours.auto.actif) {
      for (const l of ls.slice(0, 8)) {
        if (!vivant.current) return;
        setLigneActive(l.ligne);
        setGagnantes(new Set(l.cases));
        setResultat({ gain: total, texte: '' });
        await pause(900);
      }
      setLigneActive(null);
      setGagnantes(new Set(ls.flatMap((l) => l.cases)));
    }
  };
  const effacer = () => {
    setGagnantes(new Set());
    setLignes([]);
    setLigneActive(null);
  };

  /** Les gros gains : la fête commune du casino (BIG, SUPER, MASSIVE, LEGENDARY WIN). */
  const feter = async (gain: number) => {
    if (!palierAnnonce(gain, mise) || !vivant.current) return;
    await annoncerGain(gain, mise);
  };

  // ----- Free Spins -----

  const jouerGratuits = async (g: GratuitsSF, avant: number) => {
    effacer();
    setResultat({ gain: avant, texte: tr(`${g.depart} FREE SPINS !`, `${g.depart} FREE SPINS!`) });
    // L'arrivée : la voiture entre dans l'entrepôt, le Baron en descend, la grande caisse s'ouvre.
    jouerEffet('casino_annonce');
    setIntro({ n: g.depart, cle: cle.current++, fin: false });
    const sons: [number, Parameters<typeof jouerEffet>[0]][] = [
      [500, 'br_moteur'],
      [1700, 'ex_freins'],
      [2500, 'entree_portes'],
      [3500, 'coffre_ouvre'],
      [4300, 'bw_jackpot'],
    ];
    const minuteries = rapide() ? [] : sons.map(([t, s]) => window.setTimeout(() => vivant.current && jouerEffet(s), t));
    await attendreClic(rapide() ? 2600 : 6400);
    minuteries.forEach((m) => window.clearTimeout(m));
    if (!vivant.current) return 0;
    setIntro((x) => (x ? { ...x, fin: true } : x));
    await pause(450);
    setIntro(null);
    let total = 0;
    let affiche = g.depart;
    setFs({ tour: 0, total: affiche, multi: 1, gain: 0, monte: 0, plus: 0 });
    for (const [i, t] of g.tours.entries()) {
      if (!vivant.current) return total;
      effacer();
      setFs((x) => (x ? { ...x, tour: i + 1, plus: 0 } : x));
      setResultat({ gain: total, texte: '' });
      jouerEffet('machine_levier');
      await tourner(t.grille, { gratuit: true, cacher: t.livraison ?? [] });
      if (!vivant.current) return total;
      // La Livraison du Baron : la voiture traverse le cadre et pose ses Médaillons.
      if (t.livraison?.length) {
        const k = cle.current++;
        setLivraison({ cle: k, posees: new Set() });
        jouerEffet('br_moteur');
        const ordre = [...t.livraison].sort((a, b) => Number(a.split('-')[0]) - Number(b.split('-')[0]));
        const traversee = rapide() ? 900 : 1800;
        const t0 = performance.now();
        for (const c of ordre) {
          const x = (Number(c.split('-')[0]) + 0.5) / ROULEAUX_SF;
          await pause(Math.max(0, x * traversee - (performance.now() - t0)));
          setCachees((s) => new Set([...s].filter((y) => y !== c)));
          setGrille((gr) => gr.map((col, r) => col.map((cc, l) => (cleSF(r, l) === c ? { s: 'wild' } : cc))));
          setLivraison((v) => (v ? { ...v, posees: new Set([...v.posees, c]) } : v));
          jouerEffet('jeton');
        }
        await pause(Math.max(0, traversee - (performance.now() - t0)) + 300);
        setLivraison(null);
        setCachees(new Set());
      }
      // Chaque Médaillon fait monter le multiplicateur d'un cran.
      for (let c = t.cranAvant + 1; c <= t.cran; c++) {
        if (!vivant.current) return total;
        setFs((x) => (x ? { ...x, multi: MULTIS_GRATUITS_SF[c], monte: x.monte + 1 } : x));
        jouerEffet('bw_multi');
        await attendre(520);
      }
      if (t.lignes.length) await montrerLignes(t.lignes, t.multi);
      if (t.gainScatter) {
        setGagnantes(new Set(t.scatters));
        jouerEffet('fc_ting');
        await attendre(700);
      }
      total += t.gain;
      if (t.plus) {
        affiche = t.total;
        setFs((x) => (x ? { ...x, total: affiche, plus: t.plus } : x));
        setResultat({ gain: total, texte: tr(`+${t.plus} FREE SPINS !`, `+${t.plus} FREE SPINS!`) });
        jouerEffet('casino_annonce');
        await attendre(1300);
      }
      setFs((x) => (x ? { ...x, gain: total } : x));
      await attendre(t.gain > 0 ? 450 : 250);
    }
    if (!vivant.current) return total;
    effacer();
    setFinFs({ gain: total, cle: cle.current++ });
    jouerEffet(total >= 20 * mise ? 'bandit_jackpot' : 'bandit_gain');
    await attendreClic(rapide() ? 1800 : 4200);
    setFinFs(null);
    setFs(null);
    return total;
  };

  // ----- Le Convoi clandestin -----

  const jouerConvoi = async (c: ConvoiSF) => {
    effacer();
    const v: VueConvoi = { voitures: c.voitures, etats: c.voitures.map(() => 'attente'), livres: [], fin: null, cle: cle.current++ };
    setConvoi(v);
    jouerEffet('casino_annonce');
    await attendre(1500);
    const etat = (i: number, e: VueConvoi['etats'][number]) => setConvoi((x) => (x ? { ...x, etats: x.etats.map((y, k) => (k === i ? e : y)) } : x));
    for (const [i, voiture] of c.voitures.entries()) {
      if (!vivant.current) return;
      etat(i, 'route');
      jouerEffet('br_moteur');
      if (voiture.arrive) {
        await attendre(2300);
        etat(i, 'arrivee');
        jouerEffet('ex_freins');
        await attendre(450);
        jouerEffet('cf_ouvre');
        await attendre(600);
        setConvoi((x) => (x ? { ...x, livres: [...x.livres, voiture.multi] } : x));
        jouerEffet('bw_multi');
        await attendre(900);
        etat(i, 'partie');
        await attendre(500);
      } else {
        await attendre(1300);
        etat(i, 'arretee');
        jouerEffet('bw_sirene');
        await attendre(1700);
      }
    }
    if (!vivant.current) return;
    setConvoi((x) => (x ? { ...x, fin: c } : x));
    jouerEffet(c.complet ? 'bw_jackpot' : c.gain > 0 ? 'bandit_gain' : 'cf_perdu');
    await attendreClic(rapide() ? 2500 : 6000);
    setConvoi(null);
  };

  // ----- Le Braquage du port -----

  const attendreCaisse = () =>
    new Promise<number>((ok) => {
      reveilCaisse.current = (i) => {
        reveilCaisse.current = null;
        ok(i);
      };
    });
  const choisirCaisse = (i: number) => reveilCaisse.current?.(i);

  const jouerBraquage = async (b: BraquageSF) => {
    effacer();
    tours.arreter();
    setBraquage({ b, contenus: Array(BRAQUAGE_SF.caisses).fill(null), ouvertes: [], revelees: [], restants: b.choix, gains: 0, multis: [], rare: null, attend: false, fin: false, dernier: null });
    jouerEffet('casino_annonce');
    await attendre(1400);
    let restants = b.choix;
    for (let n = 0; n < b.ouvertes; n++) {
      if (!vivant.current) return;
      setBraquage((x) => (x ? { ...x, attend: true } : x));
      const i = await attendreCaisse();
      if (!vivant.current) return;
      const c = b.ordre[n];
      restants += c.type === 'choix' ? 0 : -1;
      jouerEffet('cf_ouvre');
      setBraquage((x) =>
        x
          ? {
              ...x,
              attend: false,
              dernier: i,
              contenus: x.contenus.map((y, k) => (k === i ? c : y)),
              ouvertes: [...x.ouvertes, i],
              restants,
              gains: x.gains + (c.type === 'gain' ? c.x : 0),
              multis: c.type === 'multi' ? [...x.multis, c.x] : x.multis,
              rare: c.type === 'rare' ? c : x.rare,
            }
          : x,
      );
      await pause(350);
      if (c.type === 'gain') jouerEffet('cf_butin');
      else if (c.type === 'multi') jouerEffet('bw_multi');
      else if (c.type === 'choix') jouerEffet('bw_cloche');
      else if (c.type === 'vide') jouerEffet('cf_perdu');
      else {
        await pause(400);
        await feterJackpot(c.jackpot, c.x * (miseTour.current ?? mise));
      }
      await attendre(500);
    }
    if (!vivant.current) return;
    // Les caisses restées fermées se montrent (ce qui restait dans l'entrepôt).
    await attendre(500);
    setBraquage((x) => {
      if (!x) return x;
      const fermees = x.contenus.map((y, k) => (y ? -1 : k)).filter((k) => k >= 0);
      const contenus = [...x.contenus];
      fermees.forEach((k, j) => (contenus[k] = b.ordre[b.ouvertes + j]));
      return { ...x, contenus, revelees: fermees, fin: true };
    });
    jouerEffet(b.gain > 0 ? 'bandit_gain' : 'cf_perdu');
    await attendreClic();
    setBraquage(null);
  };
  const miseTour = useRef<number | null>(null);

  const feterJackpot = async (j: JackpotSF | null, montant: number) => {
    setJackpot({ j, montant, cle: cle.current++ });
    jouerEffet('bw_jackpot');
    window.setTimeout(() => vivant.current && jouerEffet('bandit_jackpot'), 700);
    await attendreClic(rapide() ? 2500 : 5500);
    setJackpot(null);
  };

  // ----- La Descente de police -----

  const attendreDecision = () =>
    new Promise<'securiser' | 'continuer'>((ok) => {
      reveilDecision.current = (c) => {
        reveilDecision.current = null;
        ok(c);
      };
    });

  const jouerDescente = async (d: VueDescenteSF) => {
    tours.arreter();
    effacer();
    setDescente({ mise: d.mise, butin: d.butin, cran: d.cran, deja: d.deja, test: d.test, phase: 'intro', gain: 0, erreur: null });
    jouerEffet('bw_sirene');
    await attendre(2300);
    setDescente((x) => (x ? { ...x, phase: 'choix' } : x));
    for (;;) {
      if (!vivant.current) return;
      const choix = await attendreDecision();
      setDescente((x) => (x ? { ...x, phase: 'attente', erreur: null } : x));
      if (choix === 'continuer') jouerEffet('suspense');
      const [r] = await Promise.all([appel('casino_contrebande_descente', { choix }), pause(choix === 'continuer' && !rapide() ? 1500 : 200)]);
      if (!vivant.current) return;
      const rr = r as { ok: boolean; erreur?: string; descente?: IssueDescenteSF; casino?: VueCasino };
      if (!rr.ok || !rr.descente) {
        if (rr.casino) onVue(rr.casino);
        // Plus de Descente au serveur (finie ailleurs) : on s'arrête.
        if (/Aucune|No Police/.test(rr.erreur ?? '')) {
          setDescente(null);
          return;
        }
        setDescente((x) => (x ? { ...x, phase: 'choix', erreur: rr.erreur ?? tr('Réessaie.', 'Try again.') } : x));
        continue;
      }
      const issue = rr.descente;
      if (rr.casino) {
        if (!d.test) setMasque(issue.gain);
        onVue(rr.casino);
      }
      if (issue.etat === 'enCours') {
        setDescente((x) => (x ? { ...x, cran: issue.cran, phase: 'reussi' } : x));
        jouerEffet('bw_evade');
        await attendre(1400);
        setDescente((x) => (x ? { ...x, phase: 'choix' } : x));
        continue;
      }
      setDescente((x) => (x ? { ...x, cran: issue.cran, phase: issue.etat as PhaseDescente, gain: issue.gain } : x));
      jouerEffet(issue.etat === 'pris' ? 'bw_menottes' : issue.etat === 'echappe' ? 'bw_jackpot' : 'cf_encaisse');
      if (issue.etat !== 'pris') setFete({ cle: cle.current++, n: 26 });
      await attendreClic();
      setDescente(null);
      setMasque(0);
      setHistorique((h) => h.map((x) => (x.id === d.id ? { ...x, gain: x.gain + issue.gain } : x)));
      setResultat({ gain: issue.gain, texte: tr(`Descente : ${court(issue.gain)}`, `Raid: ${court(issue.gain)}`) });
      if (!d.test) await feter(d.deja + issue.gain);
      return;
    }
  };

  // ----- Un tour -----

  const lancer = async (forcer?: ForcerSF) => {
    if (occupe) return;
    if (!forcer && mise > vue.solde) {
      setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough balance for this bet.'));
      tours.arreter();
      return;
    }
    setOccupe(true);
    setErreur(null);
    effacer();
    setResultat(null);
    jouerEffet('machine_levier');
    const r = (await appel('casino_contrebande', forcer ? { mise, test: { code: codeTest, forcer } } : { mise })) as { ok: boolean; erreur?: string; contrebande?: TourServeurSF; casino?: VueCasino };
    if (!vivant.current) return;
    if (!r.ok || !r.contrebande) {
      if (r.casino) onVue(r.casino);
      setErreur(r.erreur ?? tr('La machine ne répond pas.', 'The machine is not responding.'));
      tours.arreter();
      setOccupe(false);
      if (/Descente|Raid/.test(r.erreur ?? '')) void reprendre();
      return;
    }
    const t = r.contrebande;
    setModeTest(t.test);
    miseTour.current = t.mise;
    if (!t.test) setMasque(t.gain);
    if (r.casino) onVue(r.casino);
    setHistorique((h) => [{ id: t.id, t: Date.now(), mise: t.mise, gain: t.gain, bonus: [...(t.gratuits ? ['gratuits'] : []), ...(t.convoi ? ['convoi'] : []), ...(t.braquage ? ['braquage'] : []), ...(t.descente ? ['descente'] : []), ...(t.braquage?.jackpot ? [`jackpot-${t.braquage.jackpot}`] : [])], ...(t.test ? { test: true } : {}) }, ...h].slice(0, 30));
    await tourner(t.grille);
    if (!vivant.current) return;
    let cumul = 0;
    if (t.lignes.length) {
      await montrerLignes(t.lignes);
      cumul += t.gainLignes;
    }
    if (t.scatters.length >= 3) {
      setGagnantes(new Set(t.scatters));
      setLignes([]);
      cumul += t.gainScatter;
      setResultat({ gain: cumul, texte: tr(`${t.scatters.length} jetons Free Games : +${court(t.gainScatter)}`, `${t.scatters.length} Free Games chips: +${court(t.gainScatter)}`) });
      jouerEffet('fc_ting');
      await attendre(1300);
    }
    // Les jetons qui lancent un bonus brillent un instant.
    const declencheurs = JETONS_SF.filter((j) => t.jetons[j].length >= 3);
    if (declencheurs.length) {
      setLignes([]);
      setGagnantes(new Set(declencheurs.flatMap((j) => t.jetons[j])));
      setResultat({ gain: cumul, texte: declencheurs.map((j) => tr(NOMS_BONUS[j][0], NOMS_BONUS[j][1])).join(' + ') + ' !' });
      jouerEffet('casino_annonce');
      await attendre(1400);
    }
    if (t.gratuits) cumul += await jouerGratuits(t.gratuits, cumul);
    if (!vivant.current) return;
    if (t.convoi) {
      await jouerConvoi(t.convoi);
      cumul += t.convoi.gain;
    }
    if (!vivant.current) return;
    if (t.braquage) {
      await jouerBraquage(t.braquage);
      cumul += t.braquage.gain;
    }
    if (!vivant.current) return;
    effacer();
    setMasque(0);
    setResultat(t.gain > 0 ? { gain: t.gain, texte: t.plafonne ? tr(`Gain plafonné à ${GAIN_MAX_SF} fois la mise`, `Win capped at ${GAIN_MAX_SF}× the bet`) : '' } : null);
    if (!t.test && !t.descente) await feter(t.gain);
    if (t.descente) await jouerDescente({ id: t.id, mise: t.mise, jetons: t.descente.jetons, butin: t.descente.butin, cran: t.descente.cran, deja: t.gain, test: t.test });
    if (!vivant.current) return;
    delaiAuto.current = turbo ? (t.gain > 0 ? 450 : 150) : t.gain > 0 ? 900 : 380;
    setOccupe(false);
  };

  /** Une Descente attend au serveur (le joueur était parti) : on la reprend ; et l'historique de ses tours. */
  const reprendre = async () => {
    const r = (await appel('casino_contrebande_vue')) as { ok: boolean; contrebande?: { descente: VueDescenteSF | null; historique: HistoriqueSF[] } };
    if (!vivant.current || !r.ok || !r.contrebande) return;
    setHistorique(r.contrebande.historique);
    if (r.contrebande.descente) {
      setOccupe(true);
      await jouerDescente(r.contrebande.descente);
      if (vivant.current) setOccupe(false);
    }
  };
  useEffect(() => {
    void reprendre();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enScene = !!(intro || convoi || braquage || descente || jackpot || finFs);
  const tours = useToursAuto({ pret: !occupe && !enScene, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: false, fermerFete: fermerAnnonceGain });

  // Espace ou Entrée : lancer (ordinateur), ou passer l'animation qui attend.
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      const cible = ev.target as HTMLElement | null;
      if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'BUTTON' || cible.isContentEditable)) return;
      if (panneau) return;
      ev.preventDefault();
      if (reveilClic.current) toucher();
      else if (!occupe && !enScene) void lancer();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  // ----- L'affichage -----

  const jackpots = (
    <div className="sf-jackpots" aria-label={tr('Les jackpots', 'The jackpots')}>
      {[...JACKPOTS_LISTE_SF].reverse().map((j) => (
        <span key={j} className={`sf-jackpot ${j}`}>
          <img src={IMG(`sf-jp-${j}`)} alt="" draggable={false} />
          <b>
            <small>{NOMS_JP[j]}</small>
            {court(JACKPOTS_SF.montants[j] * mise)}
          </b>
        </span>
      ))}
    </div>
  );

  const legende = fs ? (
    <div className="sf-hud-fs">
      <span className="sf-hud-tours">
        <small>FREE SPINS</small>
        <b>
          {fs.tour} / {fs.total}
        </b>
        {fs.plus > 0 && <em key={fs.total}>+{fs.plus}</em>}
      </span>
      <Medaillon key={fs.monte} texte={`×${fs.multi}`} className={`sf-hud-multi ${fs.monte ? 'monte' : ''}`} />
      <span className="sf-hud-tours">
        <small>{tr('Gain', 'Win')}</small>
        <b>{court(fs.gain)}</b>
      </span>
    </div>
  ) : (
    <div className="sf-legende" aria-label={tr('Comment lancer les bonus', 'How to trigger the bonuses')}>
      {JETONS_SF.map((k) => (
        <span key={k} className={`sf-puce ${k} ${pastilles[k] >= 2 ? 'chaude' : ''} ${pastilles[k] >= 3 ? 'pleine' : ''}`}>
          <span className="sf-puce-icone">
            <Symbole s={k} />
          </span>
          <span className="sf-puce-texte">
            <b>{tr(COURTS_BONUS[k][0], COURTS_BONUS[k][1])}</b>
            <i aria-label={`${pastilles[k]} / 3`}>
              {[0, 1, 2].map((n) => (
                <s key={n} className={pastilles[k] > n ? 'on' : ''} />
              ))}
            </i>
          </span>
        </span>
      ))}
    </div>
  );

  const fenetre = (
    <div className="sf-fenetre">
      {grille.map((col, r) => {
        const bande = defile?.bandes[r];
        const tourne = !!bande && arretes <= r;
        return (
          <div key={r} className={`sf-rouleau ${attente.includes(r) && arretes <= r ? 'attente' : ''} ${arretes === r + 1 && defile ? 'pose' : ''}`}>
            <div className={`sf-bande ${tourne ? 'cachee' : ''}`}>
              {col.map((c, l) => {
                const k = cleSF(r, l);
                const gagne = gagnantes.has(k);
                return (
                  <div key={l} className={`sf-case s-${c.s} ${gagne ? 'gagne' : gagnantes.size && !gagne ? 'eteinte' : ''} ${livraison?.posees.has(k) ? 'livree' : ''} ${cachees.has(k) ? 'a-livrer' : ''}`}>
                    <Symbole s={c.s} />
                  </div>
                );
              })}
            </div>
            {tourne && bande && (
              <div
                key={defile!.cle}
                className="sf-bande tourne"
                style={{ '--n': bande.length, transform: roule ? 'translateY(0)' : `translateY(-${((bande.length - RANGEES_SF) / bande.length) * 100}%)`, transitionDuration: `${defile!.durees[r]}ms` } as CSSProperties}
              >
                {bande.map((s, i) => (
                  <div key={i} className="sf-case">
                    <Symbole s={s} />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {lignes.length > 0 && (
        <svg className="sf-lignes" viewBox={`0 0 ${ROULEAUX_SF * 100} ${RANGEES_SF * 100}`} preserveAspectRatio="none" aria-hidden="true">
          {lignes.map((l) => {
            const pts = LIGNES_SF[l.ligne - 1].map((y, x) => `${x * 100 + 50},${y * 100 + 50}`).join(' ');
            const actif = ligneActive === null || ligneActive === l.ligne;
            return <polyline key={l.ligne} points={pts} className={actif ? 'on' : 'off'} style={{ stroke: COULEURS_LIGNES[(l.ligne - 1) % COULEURS_LIGNES.length] }} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>
      )}
      {livraison && (
        <div key={livraison.cle} className="sf-livraison" aria-hidden="true">
          <img src={IMG('sf-voiture')} alt="" />
        </div>
      )}
    </div>
  );

  return (
    <div ref={ecranRef} className={`cas-ecran sf-ecran ${grand ? 'grand' : ''} ${fs ? 'gratuits' : ''} ${turbo ? 'turbo' : ''}`}>
      <SoldeJeu solde={solde} />
      <Decor gratuits={!!fs} />
      {grand && <img className="sf-premier-plan" src={IMG('sf-premier-plan')} alt="" draggable={false} />}
      <header className="sf-haut">
        <img className="sf-logo" src={IMG('sf-logo')} alt="The Smuggler's Fortune" draggable={false} />
        <div className="sf-boutons-haut">
          {testDispo && (
            <button type="button" className="sf-rond test" onClick={() => setPanneau('test')} aria-label={tr('Interface de test', 'Test panel')}>
              T
            </button>
          )}
          <button type="button" className="sf-rond" onClick={() => setPanneau('regles')} aria-label={tr('Règles et gains', 'Rules and payouts')}>
            ?
          </button>
          <button type="button" className="sf-rond" onClick={() => setPanneau('reglages')} aria-label={tr('Paramètres', 'Settings')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.5 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1L11 21h4l.4-2.9a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5ZM13 15.5A3.5 3.5 0 1 1 13 8.5a3.5 3.5 0 0 1 0 7Z" />
            </svg>
          </button>
        </div>
      </header>

      <section className="sf-scene" ref={sceneRef}>
        <div className="sf-machine">
          {grand && (
            <div className="sf-baron-place" aria-hidden="true">
              <img className="sf-baron" src={IMG('sf-baron-pied')} alt="" draggable={false} />
            </div>
          )}
          {jackpots}
          <div className="sf-centre">
            {legende}
            <div className={`sf-cadre ${fs ? 'gratuits' : ''} ${gagnantes.size && resultat && resultat.gain >= 5 * mise ? 'brille' : ''}`}>
              {fenetre}
              {modeTest && <span className="sf-ruban-test">{tr('MODE TEST · ni mise ni gain', 'TEST MODE · no bet, no win')}</span>}
              {/* Le message d'un gain ou d'un bonus, à cheval sur le bas du cadre : pas de ligne réservée sous la grille. */}
              {resultat?.texte && (
                <div className="sf-resultat" key={resultat.texte} aria-live="polite">
                  <span>{resultat.texte}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <BarreMachine
        mise={mise}
        mises={misesDuJoueur(MISES_SF)}
        verrouillees={misesVerrouillees(MISES_SF)}
        setMise={setMise}
        solde={vue.solde}
        occupe={occupe || enScene}
        gain={resultat?.gain ?? null}
        auto={tours.auto}
        onAuto={tours.demarrer}
        onStop={tours.arreter}
        onTourner={() => void lancer()}
        onGains={() => setPanneau('regles')}
        info={fs ? { titre: 'Free Spins', valeur: `${fs.tour}/${fs.total}` } : null}
        large
        portrait={!grand}
        son={sonActif}
        onSon={() => basculer('tout')}
        turbo={turbo}
        onTurbo={basculerTurbo}
        imageTourner={IMG('sf-bouton-spin')}
      />
      {erreur && <p className="erreur sf-erreur">{erreur}</p>}
      {fete && <PluieLingots key={fete.cle} n={fete.n} objets={['lingot', 'billet']} />}

      {intro && (
        <div className={`sf-intro ${intro.fin ? 'fin' : ''} ${rapide() ? 'vite' : ''}`} key={intro.cle} onClick={toucher}>
          <div className="sf-intro-fond" />
          <img className="sf-intro-voiture" src={IMG('sf-voiture')} alt="" />
          <img className="sf-intro-baron" src={IMG('sf-baron-pied')} alt="" />
          <div className="sf-intro-caisse">
            <Eclat className="grand" />
            <img className="fermee" src={IMG('sf-grande-caisse')} alt="" />
            <img className="ouverte" src={IMG('sf-grande-caisse-ouverte')} alt="" />
          </div>
          <div className="sf-intro-titre">
            <img src={IMG('sf-plaque-free-spins')} alt="FREE SPINS" />
            <b>{tr(`${intro.n} TOURS GRATUITS`, `${intro.n} FREE SPINS`)}</b>
          </div>
        </div>
      )}
      {finFs && (
        <div className="sf-fin-fs" key={finFs.cle} onClick={toucher}>
          <Eclat className="grand" />
          <img src={IMG('sf-plaque-free-spins')} alt="FREE SPINS" />
          <small>{tr('Gain total des Free Spins', 'Free Spins total win')}</small>
          <strong>{dollars(finFs.gain)}</strong>
        </div>
      )}
      {convoi && (
        <SceneConvoi
          v={convoi}
          mise={miseTour.current ?? mise}
          onFin={() => {
            toucher();
          }}
        />
      )}
      {braquage && <SceneBraquage v={braquage} mise={miseTour.current ?? mise} onCaisse={choisirCaisse} onFin={toucher} />}
      {descente && <SceneDescente v={descente} onChoix={(c) => reveilDecision.current?.(c)} onFin={toucher} />}
      {jackpot && (
        <div className={`sf-jackpot-fete ${jackpot.j ?? 'rare'}`} key={jackpot.cle} onClick={(e) => (e.stopPropagation(), toucher())}>
          <div className="sf-jackpot-fete-fond" />
          <Eclat className="grand" />
          {jackpot.j ? <img src={IMG(`sf-jp-${jackpot.j}`)} alt="" /> : <img src={IMG('sf-caisse-rare')} alt="" />}
          <b>{jackpot.j ? `JACKPOT ${NOMS_JP[jackpot.j]}` : tr('CAISSE RARE !', 'RARE CRATE!')}</b>
          <strong>{dollars(jackpot.montant)}</strong>
          <PluieLingots n={jackpot.j === 'grand' || jackpot.j === 'major' ? 64 : 30} objets={['lingot', 'billet', 'rubis']} />
        </div>
      )}

      {panneau === 'regles' && <Regles mise={mise} onFermer={() => setPanneau(null)} />}
      {panneau === 'historique' && <Historique liste={historique} onFermer={() => setPanneau(null)} />}
      {panneau === 'test' && (
        <PanneauTest
          code={codeTest}
          setCode={setCodeTest}
          appel={appel}
          onFermer={() => setPanneau(null)}
          onLancer={(f) => {
            setPanneau(null);
            if (!occupe && !enScene) void lancer(f);
          }}
        />
      )}
      {panneau === 'reglages' && (
        <Fenetre titre={tr('Paramètres', 'Settings')} onFermer={() => setPanneau(null)}>
          <div className="sf-reglages">
            <label>
              <input type="checkbox" checked={reglages.effets > 0} onChange={() => basculer('effets')} /> {tr('Effets sonores', 'Sound effects')}
            </label>
            <label>
              <input type="checkbox" checked={reglages.musique > 0} onChange={() => basculer('musique')} /> {tr('Musique', 'Music')}
            </label>
            <label>
              <input type="checkbox" checked={turbo} onChange={basculerTurbo} /> {tr('Tours rapides (turbo)', 'Quick spins (turbo)')}
            </label>
            {peutPleinEcran && (
              <label>
                <input type="checkbox" checked={pleinEcran} onChange={basculerPleinEcran} /> {tr('Plein écran', 'Full screen')}
              </label>
            )}
            <button type="button" onClick={() => setPanneau('historique')}>
              {tr('Historique des tours', 'Spin history')}
            </button>
            <button type="button" onClick={() => setPanneau('regles')}>
              {tr('Règles et gains', 'Rules and payouts')}
            </button>
          </div>
        </Fenetre>
      )}
    </div>
  );
}
