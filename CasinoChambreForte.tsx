/**
 * The Golden Heist : la Chambre forte du Baron (shared/chambreForte.ts). Le serveur tire tout le tour, bonus compris ;
 * ici on le rejoue : les rouleaux (avec suspense quand le bonus approche), les pièces, le Baron qui les ramasse, la porte
 * du coffre qui se ferme puis s'ouvre sur la grille 5 × 5, relance par relance, et le grand encaissement.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  GAINS_CF,
  JACKPOTS_CF,
  MISES_CF,
  ORDRE_JACKPOTS,
  PALIER_COMPLICES,
  PALIER_GRAND_CASSE,
  PIECES_BONUS_CF,
  PIECES_COMPLICES,
  RELANCES_CF,
  ROULEAUX_CF,
  butinCF,
  type BonusCF,
  type CaseCF,
  type EtatBonusCF,
  type EvenementCF,
  type GrilleCF,
  type JackpotCF,
  type PayantCF,
  type PieceCF,
  type SymboleCF,
  type TourCF,
  type TypePiece,
} from '../../shared/chambreForte';
import type { VueCasino } from '../../shared/casino';
import type { Appel } from './App';
import { BarreMachine } from './BarreMachine';
import { dollars, dollarsCourt, GainDefilant, LINGOTS_PALIER, PluieLingots, SoldeJeu, useSoldeAnime, useToursAuto } from './casinoOutils';
import { EN, tr } from './traduction';
import { jouerEffet, mouvementReduit } from './ui';
import './chambreForte.css';

const CLE_MISE = 'baron-cf-mise';
const IMG = (n: string) => `/cartes/${n}.webp`;
const pause = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));

const SYMBOLES: Record<Exclude<SymboleCF, 'piece'>, string> = {
  baron: 'cf-baron',
  lingots: 'cf-lingots',
  tiare: 'cf-tiare',
  montre: 'cf-montre',
  champagne: 'cf-champagne',
  pique: 'cf-pique',
  coeur: 'cf-coeur',
  carreau: 'cf-carreau',
  trefle: 'cf-trefle',
};
const PIECES: Record<TypePiece, string> = { bordeaux: 'cf-piece', emeraude: 'cf-piece-emeraude', rubis: 'cf-piece-rubis', saphir: 'cf-piece-saphir', or: 'cf-piece-or' };
const NOMS_JACKPOT: Record<JackpotCF, [string, string]> = { mini: ['MINI', 'MINI'], mineur: ['MINEUR', 'MINOR'], majeur: ['MAJEUR', 'MAJOR'], maxi: ['MAXI', 'MAXI'], grand: ['GRAND', 'GRAND'] };
const NOMS_SYMBOLES: Record<PayantCF, [string, string]> = {
  lingots: ['Lingots', 'Gold bars'],
  tiare: ['Tiare', 'Tiara'],
  montre: ['Montre', 'Watch'],
  champagne: ['Champagne', 'Champagne'],
  pique: ['Pique', 'Spade'],
  coeur: ['Cœur', 'Heart'],
  carreau: ['Carreau', 'Diamond'],
  trefle: ['Trèfle', 'Club'],
};
/** Les plaques du bandeau des jackpots (cf-jackpots.webp), en % de l'image. */
const PLAQUES: Record<JackpotCF, [number, number, number, number]> = {
  mini: [5.3, 40, 13.2, 31],
  mineur: [21.9, 40, 12.3, 31],
  grand: [38.1, 36, 26.6, 37],
  majeur: [68.6, 40, 11.3, 31],
  maxi: [83.2, 40, 11.7, 31],
};
const TOUTES_IMAGES = [
  ...Object.values(SYMBOLES),
  ...Object.values(PIECES),
  'cf-coffre',
  'cf-coffre-ouvert',
  'cf-baron-collecte',
  'cf-baron-pose',
  'cf-complices',
  'cf-verrou',
  'cf-grand-casse',
  'cf-jackpots',
  'cf-gros-gain',
  'cf-bouton',
  'cf-logo',
  'cf-porte-g',
  'cf-porte-d',
  'cf-fond',
];

/** Un montant court sur une pièce : 500K, 1,5M, 2Md. */
function court(n: number): string {
  const f = (x: number, u: string) => `${x.toLocaleString(EN ? 'en-US' : 'fr-FR', { maximumFractionDigits: x < 10 ? 1 : 0 })}${u}`;
  if (n >= 1e12) return f(n / 1e12, EN ? 'T' : 'Bn');
  if (n >= 1e9) return f(n / 1e9, EN ? 'B' : 'Md');
  if (n >= 1e6) return f(n / 1e6, 'M');
  if (n >= 1e3) return f(n / 1e3, 'K');
  return String(n);
}

/** Des cases au hasard pour les bandes qui défilent (le vrai tirage vient du serveur). */
const DEFILE: SymboleCF[] = ['lingots', 'tiare', 'montre', 'champagne', 'pique', 'coeur', 'carreau', 'trefle', 'pique', 'coeur', 'carreau', 'trefle', 'piece', 'piece', 'baron'];
const VALEURS_DEFILE = [0.5, 1, 1, 1.5, 2, 3, 5, 10];
function caseAuHasard(r: number): CaseCF {
  let s = DEFILE[Math.floor(Math.random() * DEFILE.length)];
  if (s === 'baron' && r === 0) s = 'lingots';
  return s === 'piece' ? { s, piece: { type: 'bordeaux', valeur: VALEURS_DEFILE[Math.floor(Math.random() * VALEURS_DEFILE.length)] } } : { s };
}
const grilleDepart = (): GrilleCF =>
  [
    ['lingots', 'pique', 'coeur', 'montre', 'trefle'],
    ['tiare', 'baron', 'carreau', 'piece', 'coeur'],
    ['montre', 'piece', 'trefle', 'lingots', 'pique'],
    ['champagne', 'coeur', 'pique', 'tiare', 'carreau'],
    ['carreau', 'lingots', 'tiare', 'champagne', 'baron'],
  ].map((col) => col.map((s) => (s === 'piece' ? { s: 'piece' as const, piece: { type: 'bordeaux' as const, valeur: 2 } } : { s: s as SymboleCF })));

/** Le vol d'une traînée de lumière, d'une pièce à la jauge (ms). */
const DUREE_TRAINEE = 620 + 7 * 24;

/** Le Baron qui ramasse (cf-baron-collecte) : où est sa mallette, en fractions de la machine (il occupe sa droite). */
const MALLETTE = { x: 0.87, y: 0.25 };

function Case({ c, mise, className = '', style }: { c: CaseCF | null; mise: number; className?: string; style?: CSSProperties }) {
  if (!c) return <div className={`cf-case vide ${className}`} style={style} />;
  if (c.piece) return <Piece p={c.piece} mise={mise} className={className} style={style} />;
  return (
    <div className={`cf-case ${c.s} ${className}`} style={style}>
      <img src={IMG(SYMBOLES[c.s as Exclude<SymboleCF, 'piece'>])} alt="" draggable={false} />
    </div>
  );
}
function Piece({ p, mise, className = '', style }: { p: PieceCF; mise: number; className?: string; style?: CSSProperties }) {
  return (
    <div className={`cf-case piece ${p.type} ${className}`} style={style}>
      <img src={IMG(PIECES[p.type])} alt="" draggable={false} />
      <b className={p.jackpot ? 'jackpot' : ''}>{p.jackpot ? tr(...NOMS_JACKPOT[p.jackpot]) : court(Math.round(p.valeur * mise))}</b>
    </div>
  );
}

interface Defile {
  bandes: CaseCF[][];
  durees: number[];
  suspense: boolean[];
  cle: number;
}
interface VueBonus {
  etat: EtatBonusCF;
  nouvelles: string[];
  roule: boolean;
  eclair: boolean;
  coffreBat: number;
  annonce: { texte: string; cle: number; classe?: string } | null;
  fin: BonusCF | null;
}
type Fete = { gain: number; x: number; titre: string; niveau: 1 | 2 | 3; id: number };

export function JeuChambreForte({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  const [mise, setMise] = useState(() => {
    const m = Number(localStorage.getItem(CLE_MISE));
    if (MISES_CF.includes(m)) return m;
    const ok = MISES_CF.filter((x) => x <= Math.max(MISES_CF[0], vue.solde / 50));
    return ok[ok.length - 1] ?? MISES_CF[0];
  });
  const [grille, setGrille] = useState<GrilleCF>(grilleDepart);
  const [defile, setDefile] = useState<Defile | null>(null);
  const [roule, setRoule] = useState(false);
  const [arretes, setArretes] = useState(5);
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [gagnantes, setGagnantes] = useState<Set<string>>(new Set());
  const [declencheurs, setDeclencheurs] = useState<Set<string>>(new Set());
  const [collecte, setCollecte] = useState<number | null>(null);
  /** Les pièces que le Baron vient de ramasser : elles restent éteintes jusqu'au tour suivant. */
  const [ramassees, setRamassees] = useState(false);
  /**
   * La jauge du coffre affichée (la part remplie, 0 à 1 : elle suit la vue quand rien ne tourne), les traînées de
   * lumière des pièces qui la remplissent, son éclat quand elles arrivent, et le moment où elle est pleine.
   */
  const [jauge, setJauge] = useState(vue.contrats?.jaugeCF ?? 0);
  const [trainees, setTrainees] = useState<{ id: number; x: number; y: number; dx: number; dy: number; d: number }[]>([]);
  const [eclat, setEclat] = useState(0);
  const [jaugePleine, setJaugePleine] = useState(false);
  const refFenetre = useRef<HTMLDivElement>(null);
  const refTube = useRef<HTMLDivElement>(null);
  const [resultat, setResultat] = useState<{ gain: number; texte: string } | null>(null);
  const [bonus, setBonus] = useState<VueBonus | null>(null);
  const [porte, setPorte] = useState<'cachee' | 'ouverte' | 'fermee'>('cachee');
  const [logoPorte, setLogoPorte] = useState(false);
  const [fete, setFete] = useState<Fete | null>(null);
  const [pluie, setPluie] = useState<{ n: number; id: number } | null>(null);
  const [jackpotVu, setJackpotVu] = useState<JackpotCF | null>(null);
  const [table, setTable] = useState(false);
  const vivant = useRef(true);
  const finFete = useRef<(() => void) | null>(null);
  const delaiAuto = useRef(400);
  const cle = useRef(1);
  useEffect(() => {
    vivant.current = true;
    for (const n of TOUTES_IMAGES) new Image().src = IMG(n);
    return () => void (vivant.current = false);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_MISE, String(mise));
    } catch {
      /* rien */
    }
  }, [mise]);

  const solde = vue.solde - masque;
  const jaugeVue = vue.contrats?.jaugeCF ?? 0;
  useEffect(() => {
    if (!occupe) setJauge(jaugeVue);
  }, [jaugeVue, occupe]);
  const soldeAffiche = useSoldeAnime(solde);
  const reduit = mouvementReduit();

  /** La fête des gros gains : on attend qu'elle se ferme (toucher, ou quelques secondes). */
  const feter = (gain: number) =>
    new Promise<void>((ok) => {
      const x = gain / mise;
      if (x < 10 || !vivant.current) return ok();
      const niveau: 1 | 2 | 3 = x >= 50 ? 3 : x >= 25 ? 2 : 1;
      const titre = niveau === 3 ? tr('Gain légendaire', 'Legendary win') : niveau === 2 ? tr('Énorme gain', 'Huge win') : tr('Gros gain', 'Big win');
      setFete({ gain, x: Math.round(x * 10) / 10, titre, niveau, id: cle.current++ });
      setPluie({ n: niveau === 3 ? LINGOTS_PALIER.colossal : niveau === 2 ? LINGOTS_PALIER.enorme : LINGOTS_PALIER.gros, id: cle.current++ });
      jouerEffet(niveau >= 2 ? 'bandit_jackpot' : 'bandit_gain');
      window.setTimeout(() => jouerEffet('lingots_pluie'), 300);
      let fait = false;
      const fermer = () => {
        if (fait) return;
        fait = true;
        finFete.current = null;
        if (vivant.current) {
          setFete(null);
          setPluie(null);
        }
        ok();
      };
      finFete.current = fermer;
      window.setTimeout(fermer, 3600 + niveau * 900);
    });

  /** La porte du coffre se ferme, montre le logo, et s'ouvre sur ce que `pendant` a mis en place. */
  const passerLaPorte = async (pendant: () => void, logo: boolean) => {
    if (reduit) return pendant();
    setPorte('ouverte');
    await pause(40);
    setPorte('fermee');
    jouerEffet('entree_portes');
    await pause(720);
    jouerEffet('wri_clang');
    if (logo) {
      setLogoPorte(true);
      jouerEffet('casino_annonce');
      await pause(1700);
      setLogoPorte(false);
    } else await pause(350);
    pendant();
    await pause(120);
    setPorte('ouverte');
    jouerEffet('coffre_ouvre');
    await pause(780);
    setPorte('cachee');
  };

  const annoncer = (texte: string, classe?: string) => setBonus((b) => b && { ...b, annonce: { texte, cle: cle.current++, classe } });

  /** Un événement de la Chambre forte, montré à l'écran. */
  const montrer = async (ev: EvenementCF, nouvelles: { cle: string; piece: PieceCF }[]) => {
    if (ev.type === 'emeraude') {
      jouerEffet('cf_butin');
      annoncer(tr(`Émeraude : +${dollarsCourt(Math.round(ev.valeur * mise))} au coffre`, `Emerald: +${dollarsCourt(Math.round(ev.valeur * mise))} to the safe`), 'emeraude');
      setBonus((b) => b && { ...b, coffreBat: cle.current++, etat: { ...b.etat, coffre: b.etat.coffre + ev.valeur } });
      await pause(1000);
    } else if (ev.type === 'rubis') {
      jouerEffet('bw_multi');
      annoncer(tr('Rubis : la rangée passe ×2 !', 'Ruby: the row turns ×2!'), 'rubis');
      setBonus((b) => b && { ...b, etat: { ...b.etat, zones: b.etat.zones.includes(ev.rangee) ? b.etat.zones : [...b.etat.zones, ev.rangee] } });
      await pause(1000);
    } else if (ev.type === 'saphir') {
      jouerEffet('bw_multi');
      annoncer(tr('Saphir : toutes les pièces ×2 !', 'Sapphire: every coin ×2!'), 'saphir');
      setBonus((b) => b && { ...b, eclair: true, etat: { ...b.etat, pieces: Object.fromEntries(Object.entries(b.etat.pieces).map(([k, p]) => [k, p.type === 'or' ? p : { ...p, valeur: p.valeur * 2 }])) } });
      await pause(1100);
      setBonus((b) => b && { ...b, eclair: false });
    } else if (ev.type === 'jackpot' || ev.type === 'grand') {
      const j: JackpotCF = ev.type === 'grand' ? 'grand' : ev.jackpot;
      jouerEffet('bw_jackpot');
      setJackpotVu(j);
      annoncer(tr(`Jackpot ${NOMS_JACKPOT[j][0]} !`, `${NOMS_JACKPOT[j][1]} jackpot!`), `jackpot ${j}`);
      await pause(j === 'grand' ? 2200 : 1300);
      setJackpotVu(null);
    } else if (ev.type === 'complices') {
      jouerEffet('bw_coffre');
      annoncer(tr(`Les Complices ! +${ev.cles.length} pièces`, `The Accomplices! +${ev.cles.length} coins`), 'complices');
      setBonus((b) => b && { ...b, etat: { ...b.etat, complices: true } });
      await pause(800);
      const ajout = nouvelles.filter((n) => ev.cles.includes(n.cle));
      jouerEffet('cf_butin');
      setBonus((b) => b && { ...b, nouvelles: ajout.map((n) => n.cle), etat: { ...b.etat, relances: RELANCES_CF, pieces: { ...b.etat.pieces, ...Object.fromEntries(ajout.map((n) => [n.cle, n.piece])) } } });
      await pause(1000);
    } else if (ev.type === 'grandCasse') {
      jouerEffet('bandit_jackpot');
      annoncer(tr('Le Grand Casse ! Tout le butin ×2', 'The Big Heist! All loot ×2'), 'grand-casse');
      setBonus((b) => b && { ...b, etat: { ...b.etat, grandCasse: true } });
      await pause(1500);
    }
  };

  /** La Chambre forte, relance par relance. */
  const jouerBonus = async (b: BonusCF) => {
    await passerLaPorte(() => {
      setGagnantes(new Set());
      setDeclencheurs(new Set());
      setBonus({ etat: b.depart, nouvelles: Object.keys(b.depart.pieces), roule: false, eclair: false, coffreBat: 0, annonce: null, fin: null });
    }, true);
    await pause(900);
    annoncer(tr('3 relances : chaque pièce les remet à 3 !', '3 respins: every coin resets them!'));
    await pause(1300);
    for (const e of b.etapes) {
      if (!vivant.current) return;
      setBonus((x) => x && { ...x, roule: true, nouvelles: [], annonce: null });
      jouerEffet('roulette_tic');
      await pause(reduit ? 100 : 620);
      const comp = e.evenements.find((v): v is Extract<EvenementCF, { type: 'complices' }> => v.type === 'complices');
      const nv = e.nouvelles.filter((n) => !comp?.cles.includes(n.cle));
      setBonus((x) => x && { ...x, roule: false, nouvelles: nv.map((n) => n.cle), etat: { ...x.etat, relances: nv.length ? RELANCES_CF : x.etat.relances - 1, pieces: { ...x.etat.pieces, ...Object.fromEntries(nv.map((n) => [n.cle, { ...n.piece }])) } } });
      jouerEffet(nv.length ? 'cf_butin' : 'machine_arret');
      await pause(nv.length ? 750 : 450);
      for (const ev of e.evenements) {
        if (!vivant.current) return;
        await montrer(ev, e.nouvelles);
      }
      setBonus((x) => x && { ...x, eclair: false, etat: e.etat });
      await pause(200);
    }
    if (!vivant.current) return;
    // L'encaissement : le Baron ramasse tout, le coffre s'ouvre.
    await pause(500);
    jouerEffet('cf_encaisse');
    setBonus((x) => x && { ...x, annonce: null, fin: b });
    await pause(reduit ? 400 : 3200);
  };

  /** Les traînées de lumière, des pièces de la grille vers la jauge ; rend le moment où la dernière arrive (ms). */
  const envoyerTrainees = (part: number): number => {
    const tube = refTube.current?.getBoundingClientRect();
    const cases = refFenetre.current ? [...refFenetre.current.querySelectorAll('.cf-bande.fixe .cf-case.piece')] : [];
    if (!tube || !cases.length) return 0;
    const x1 = tube.left + Math.max(0.04, Math.min(1, part)) * tube.width;
    const y1 = tube.top + tube.height / 2;
    const nouvelles = cases.slice(0, 12).map((c, i) => {
      const r = c.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return { id: cle.current++, x, y, dx: x1 - x, dy: y1 - y, d: i * 70 };
    });
    setTrainees(nouvelles);
    const fin = DUREE_TRAINEE + (nouvelles.length - 1) * 70;
    window.setTimeout(() => vivant.current && setTrainees((tr0) => tr0.filter((x) => !nouvelles.includes(x))), fin + 400);
    return fin;
  };

  const lancer = async () => {
    if (occupe) return;
    if (mise > vue.solde) return setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough money for this bet.'));
    setOccupe(true);
    setErreur(null);
    setResultat(null);
    setGagnantes(new Set());
    setDeclencheurs(new Set());
    setCollecte(null);
    setRamassees(false);
    jouerEffet('machine_levier');
    const r = (await appel('casino_cf', { mise })) as { ok: boolean; erreur?: string; cf?: TourCF & { mise: number }; casino?: VueCasino };
    if (!vivant.current) return;
    if (!r.ok || !r.cf) {
      setOccupe(false);
      tours.arreter();
      if (r.casino) onVue(r.casino);
      return setErreur(r.erreur ?? tr('Pas de réponse de la machine : vérifie ta connexion et réessaie.', 'No answer from the machine: check your connection and try again.'));
    }
    const t = r.cf;
    setMasque(t.gain);
    if (r.casino) onVue(r.casino);

    // Les rouleaux : chacun s'arrête un peu après le précédent ; quand le bonus approche, les suivants font durer.
    if (!reduit) {
      const durees: number[] = [];
      const suspense: boolean[] = [];
      let fin = 820;
      let pieces = 0;
      for (let k = 0; k < 5; k++) {
        // Suspense : il ne manque pas plus d'une pièce par rouleau restant pour ouvrir la Chambre forte.
        const sus = k >= 2 && pieces < PIECES_BONUS_CF && pieces >= PIECES_BONUS_CF - (5 - k);
        if (k) fin += sus ? 1350 : 240;
        durees.push(fin);
        suspense.push(sus);
        pieces += t.grille[k].filter((c) => c.piece).length;
      }
      const bandes = t.grille.map((finale, k) => {
        const n = Math.min(40, Math.round(durees[k] / 60));
        return [...grille[k], ...Array.from({ length: n }, () => caseAuHasard(k)), ...finale];
      });
      setDefile({ bandes, durees, suspense, cle: cle.current++ });
      setGrille(t.grille);
      setArretes(0);
      setRoule(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setRoule(true)));
      durees.forEach((d, k) =>
        window.setTimeout(() => {
          if (!vivant.current) return;
          setArretes(k + 1);
          jouerEffet(t.grille[k].some((c) => c.piece) ? 'jeton' : 'machine_arret');
          if (suspense[k + 1]) jouerEffet(k >= 3 ? 'suspense_fort' : 'suspense');
        }, d),
      );
      await pause(durees[4] + 160);
      if (!vivant.current) return;
    }
    setDefile(null);
    setGrille(t.grille);
    setArretes(5);

    // La jauge du coffre : chaque pièce part en traînée de lumière jusqu'au bout de l'or de la jauge, qui monte à leur
    // arrivée (sans retenir le tour, sauf quand elle est pleine).
    if (t.jauge.ajout > 0) {
      const part = t.jauge.apres;
      const arrivee = reduit ? 0 : envoyerTrainees(part);
      window.setTimeout(() => {
        if (!vivant.current) return;
        setJauge(part);
        setEclat((x) => x + 1);
        jouerEffet('jeton');
      }, arrivee);
      if (t.jauge.pleine) await pause(arrivee + 150);
    }

    // Les gains des voies.
    const gainVoies = t.voies.reduce((s, v) => s + v.gain, 0);
    if (gainVoies > 0) {
      setGagnantes(new Set(t.voies.flatMap((v) => v.cases)));
      const meilleure = [...t.voies].sort((a, b) => b.gain - a.gain)[0];
      setResultat({ gain: gainVoies, texte: t.voies.length > 1 ? tr(`${t.voies.length} symboles gagnants`, `${t.voies.length} winning symbols`) : tr(`${NOMS_SYMBOLES[meilleure.symbole][0]} sur ${meilleure.rouleaux} rouleaux · ${meilleure.voies} voie${meilleure.voies > 1 ? 's' : ''}`, `${NOMS_SYMBOLES[meilleure.symbole][1]} on ${meilleure.rouleaux} reels · ${meilleure.voies} way${meilleure.voies > 1 ? 's' : ''}`) });
      jouerEffet(gainVoies >= 5 * t.mise ? 'bandit_gain' : 'machine_pieces');
      await pause(t.collecte || t.bonus ? 1300 : 300);
    }
    // Le Baron du dernier rouleau ramasse les pièces.
    if (t.collecte && vivant.current) {
      setGagnantes(new Set(t.collecte.cases));
      setResultat({ gain: gainVoies, texte: tr('Le Baron ramasse les pièces !', 'The Baron grabs the coins!') });
      setCollecte(cle.current++);
      jouerEffet('cf_encaisse');
      window.setTimeout(() => vivant.current && jouerEffet('machine_pieces'), 1300);
      await pause(reduit ? 200 : 2300);
      setRamassees(true);
      setGagnantes(new Set());
      setResultat({ gain: gainVoies + t.collecte.gain, texte: tr(`Le Baron ramasse ${t.collecte.cases.length} pièce${t.collecte.cases.length > 1 ? 's' : ''} : +${dollarsCourt(t.collecte.gain)}`, `The Baron grabs ${t.collecte.cases.length} coin${t.collecte.cases.length > 1 ? 's' : ''}: +${dollarsCourt(t.collecte.gain)}`) });
      setCollecte(null);
    }
    // 6 pièces : la Chambre forte.
    if (t.bonus && vivant.current) {
      const cles: string[] = [];
      t.grille.forEach((col, k) => col.forEach((c, l) => c.piece && cles.push(`${k}-${l}`)));
      setDeclencheurs(new Set(cles));
      if (t.jauge.pleine) {
        setJaugePleine(true);
        setResultat({ gain: gainVoies, texte: tr('La jauge est pleine : la Chambre forte s’ouvre !', 'The gauge is full: the Vault opens!') });
        jouerEffet('bandit_jackpot');
        await pause(reduit ? 300 : 2200);
      } else {
        setResultat({ gain: gainVoies, texte: tr(`${cles.length} pièces : la Chambre forte s'ouvre !`, `${cles.length} coins: the Vault opens!`) });
        jouerEffet('casino_annonce');
        await pause(reduit ? 200 : 1500);
      }
      await jouerBonus(t.bonus);
      if (!vivant.current) return;
      setResultat({ gain: t.gain, texte: tr(`Chambre forte : +${dollarsCourt(t.gainBonus)}`, `Vault: +${dollarsCourt(t.gainBonus)}`) });
    }
    if (!vivant.current) return;
    setMasque(0);
    if (t.gain > 0) setResultat((x) => x ?? { gain: t.gain, texte: '' });
    await feter(t.gain);
    if (t.bonus && vivant.current)
      await passerLaPorte(() => {
        setBonus(null);
        setJaugePleine(false);
        setJauge(0);
      }, false);
    if (!vivant.current) return;
    delaiAuto.current = t.gain > 0 ? 900 : 350;
    setOccupe(false);
  };

  const tours = useToursAuto({ pret: !occupe, gratuits: 0, lancer: () => void lancer(), delai: () => delaiAuto.current, fete: !!fete, fermerFete: () => finFete.current?.() });

  const enBonus = !!bonus;
  /** La ligne du Baron sur le dernier rouleau (là où les pièces volent sur téléphone). */
  const ligneBaron = Math.max(0, grille[ROULEAUX_CF - 1].findIndex((c) => c?.s === 'baron'));
  const nbPieces = bonus ? Object.keys(bonus.etat.pieces).length : 0;
  const butin = bonus ? Math.round(butinCF(bonus.etat) * mise) : 0;
  const enSuspense = defile && arretes < 5 && defile.suspense[arretes];

  // Les cases de la grille 5 × 5.
  const grilleBonus = bonus && (
    <div className={`cf-grille-bonus ${bonus.roule ? 'roule' : ''} ${bonus.eclair ? 'eclair' : ''} ${bonus.fin ? 'fin' : ''}`}>
      {Array.from({ length: 25 }, (_, n) => {
        const c = n % 5;
        const r = Math.floor(n / 5);
        const k = `${c}-${r}`;
        const p = bonus.etat.pieces[k];
        const classes = `${bonus.etat.zones.includes(r) ? 'zone' : ''} ${bonus.nouvelles.includes(k) ? 'nouvelle' : ''} ${bonus.fin ? 'ramassee' : ''}`;
        const style = { '--c': c, '--r': r } as CSSProperties;
        return p ? <Piece key={k} p={p} mise={mise} className={classes} style={style} /> : <div key={k} className={`cf-case vide ${classes}`} style={style} />;
      })}
      {bonus.annonce && (
        <div key={bonus.annonce.cle} className={`cf-annonce ${bonus.annonce.classe ?? ''}`} aria-live="assertive">
          <span>{bonus.annonce.texte}</span>
        </div>
      )}
      {bonus.fin && (
        <div className="cf-encaisse" aria-live="assertive">
          <img className="cf-encaisse-baron" src={IMG('cf-baron-collecte')} alt="" draggable={false} />
          <div className="cf-encaisse-total">
            <small>{tr('Le Baron encaisse', 'The Baron cashes in')}</small>
            <GainDefilant gain={Math.round(bonus.fin.total * mise)} duree={1800} />
            <ul>
              <li>
                {tr('Pièces', 'Coins')} <b>{dollarsCourt(Math.round(bonus.fin.pieces * mise))}</b>
              </li>
              {bonus.fin.coffre > 0 && (
                <li>
                  {tr('Coffre du Baron', 'Baron’s safe')} <b>{dollarsCourt(Math.round(bonus.fin.coffre * mise))}</b>
                </li>
              )}
              {bonus.fin.grandCasse && <li className="or">{tr('Grand Casse : ×2', 'Big Heist: ×2')}</li>}
              {bonus.fin.grand && <li className="or">{tr(`Jackpot GRAND : ${dollarsCourt(JACKPOTS_CF.grand * mise)}`, `GRAND jackpot: ${dollarsCourt(JACKPOTS_CF.grand * mise)}`)}</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={`cas-ecran cf-ecran ${enBonus ? 'en-bonus' : ''}`}>
      <SoldeJeu solde={solde} />

      <div className="cf-jackpots" aria-label={tr('Les jackpots', 'The jackpots')}>
        <img src={IMG('cf-jackpots')} alt="" draggable={false} />
        {ORDRE_JACKPOTS.map((j) => {
          const [x, y, w, h] = PLAQUES[j];
          return (
            <span key={j} className={`cf-plaque ${j} ${jackpotVu === j ? 'vu' : ''}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}>
              <small>{tr(...NOMS_JACKPOT[j])}</small>
              <b>{court(JACKPOTS_CF[j] * mise)}</b>
            </span>
          );
        })}
      </div>

      {!enBonus && (
        <div className={`cf-jauge ${jaugePleine ? 'pleine' : ''}`} aria-label={tr('La jauge du coffre : pleine, elle ouvre la Chambre forte', 'The vault gauge: when full, it opens the Vault')}>
          <img className="cf-jauge-piece" src={IMG('cf-piece')} alt="" draggable={false} />
          <div className="cf-jauge-tube" ref={refTube}>
            <i style={{ width: `${Math.min(1, Math.max(0, jauge)) * 100}%` }}>{eclat > 0 && <em key={eclat} className="cf-jauge-eclat" />}</i>
            {jaugePleine && <span>{tr('Pleine !', 'Full!')}</span>}
          </div>
          <img className="cf-jauge-coffre" src={IMG(jaugePleine ? 'cf-coffre-ouvert' : 'cf-coffre')} alt="" draggable={false} />
        </div>
      )}

      <section className="cf-scene">
        <div className="cf-cote gauche" aria-hidden="true">
          <img className="cf-baron-pose" src={IMG('cf-baron-pose')} alt="" draggable={false} />
        </div>
        <div className="cf-centre">
          <div className={`cf-machine ${enBonus ? 'bonus' : ''} ${enSuspense ? 'suspense' : ''}`}>
            {enBonus ? (
              grilleBonus
            ) : (
              <div className="cf-fenetre" ref={refFenetre}>
                {grille.map((colonne, k) => {
                  const bande = defile?.bandes[k];
                  const n = bande?.length ?? 5;
                  const arrete = !defile || k < arretes;
                  return (
                    <div key={k} className={`cf-rouleau ${defile && k >= arretes && defile.suspense[k] && k === arretes ? 'attente' : ''}`}>
                      {/* Les 5 cases du résultat : toujours là (leurs images se chargent pendant que la bande tourne par-dessus). */}
                      <div className={`cf-bande fixe ${arrete ? '' : 'cachee'}`}>
                        {colonne.map((c, l) => {
                          const cleCase = `${k}-${l}`;
                          const classes = defile ? '' : ramassees && c.piece ? 'ramassee' : `${gagnantes.size ? (gagnantes.has(cleCase) ? 'gagne' : 'eteinte') : ''} ${declencheurs.has(cleCase) ? 'declenche' : ''} ${collecte && c.piece ? 'vole' : ''}`;
                          // Une pièce ramassée vole jusqu'à la mallette du Baron (sur grand écran) ou jusqu'au symbole Baron du
                          // dernier rouleau (sur téléphone), en cases depuis la sienne.
                          const vers = { '--dx': `${(MALLETTE.x * 5 - (k + 0.5)) * 100}%`, '--dy': `${(MALLETTE.y * 5 - (l + 0.5)) * 100}%`, '--dxb': `${(ROULEAUX_CF - 1 - k) * 100}%`, '--dyb': `${(ligneBaron - l) * 100}%`, '--ordre': k * 5 + l } as CSSProperties;
                          const ramasseur = !defile && collecte !== null && k === ROULEAUX_CF - 1 && l === ligneBaron;
                          return <Case key={l} c={c} mise={mise} className={ramasseur ? 'ramasseur' : classes} style={vers} />;
                        })}
                      </div>
                      {bande && !arrete && (
                        <div
                          key={defile.cle}
                          className="cf-bande tourne"
                          style={{ '--n': n, transitionDuration: `${defile.durees[k]}ms`, transform: roule ? `translateY(${(-(n - 5) / n) * 100}%)` : 'none' } as CSSProperties}
                        >
                          {bande.map((c, l) => (
                            <Case key={l} c={c} mise={mise} />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {collecte !== null && <img key={collecte} className="cf-collecteur" src={IMG('cf-baron-collecte')} alt="" draggable={false} />}
          </div>
        </div>
        <aside className="cf-cote droite">
          {enBonus && bonus ? (
            <div className="cf-panneau">
              <div className="cf-relances" aria-label={tr(`${bonus.etat.relances} relances`, `${bonus.etat.relances} respins`)}>
                <small>{tr('Relances', 'Respins')}</small>
                <span>
                  {Array.from({ length: RELANCES_CF }, (_, n) => (
                    <i key={n} className={n < bonus.etat.relances ? 'allume' : ''} />
                  ))}
                </span>
              </div>
              <div key={bonus.coffreBat} className={`cf-coffre ${bonus.coffreBat ? 'bat' : ''}`}>
                <img src={IMG(bonus.fin ? 'cf-coffre-ouvert' : 'cf-coffre')} alt="" draggable={false} />
                <small>{tr('Coffre du Baron', 'Baron’s safe')}</small>
                <b>{dollarsCourt(Math.round(bonus.etat.coffre * mise))}</b>
              </div>
              <div className={`cf-palier ${bonus.etat.complices ? 'ouvert' : ''}`}>
                <img src={IMG(bonus.etat.complices ? 'cf-complices' : 'cf-verrou')} alt="" draggable={false} />
                <small>{tr('Les Complices', 'Accomplices')}</small>
                <b>{bonus.etat.complices ? `+${PIECES_COMPLICES}` : `${Math.min(nbPieces, PALIER_COMPLICES)}/${PALIER_COMPLICES}`}</b>
              </div>
              <div className={`cf-palier ${bonus.etat.grandCasse ? 'ouvert' : ''}`}>
                <img src={IMG(bonus.etat.grandCasse ? 'cf-grand-casse' : 'cf-verrou')} alt="" draggable={false} />
                <small>{tr('Le Grand Casse', 'The Big Heist')}</small>
                <b>{bonus.etat.grandCasse ? '×2' : `${Math.min(nbPieces, PALIER_GRAND_CASSE)}/${PALIER_GRAND_CASSE}`}</b>
              </div>
              <div className="cf-butin">
                <small>{tr('Butin', 'Loot')}</small>
                <b>{dollarsCourt(bonus.etat.grandCasse ? butin * 2 : butin)}</b>
              </div>
            </div>
          ) : (
            <div className="cf-info">
              <img src={IMG('cf-logo')} alt={tr('La Chambre forte', 'The Vault')} draggable={false} />
              <p>
                <img src={IMG('cf-piece')} alt="" /> {tr(`${PIECES_BONUS_CF} pièces ouvrent la Chambre forte`, `${PIECES_BONUS_CF} coins open the Vault`)}
              </p>
              <p>
                <img src={IMG('cf-baron')} alt="" /> {tr('sur le dernier rouleau, le Baron ramasse les pièces', 'on the last reel, the Baron grabs the coins')}
              </p>
            </div>
          )}
        </aside>
      </section>

      {!enBonus && (
        <>
          <div className="cf-resultat" aria-live="polite">
            {resultat?.texte ? (
              <span>{resultat.texte}</span>
            ) : occupe ? (
              <span>{enSuspense ? tr('Encore une pièce…', 'One more coin…') : tours.auto.actif ? tr('Tours automatiques…', 'Auto spins…') : tr('Les rouleaux tournent…', 'Reels spinning…')}</span>
            ) : (
              <span>{tr('3 125 voies · 6 pièces ouvrent la Chambre forte', '3,125 ways · 6 coins open the Vault')}</span>
            )}
          </div>
          <BarreMachine
            mise={mise}
            mises={MISES_CF}
            setMise={setMise}
            solde={vue.solde}
            occupe={occupe}
            gain={resultat?.gain ?? null}
            auto={tours.auto}
            onAuto={tours.demarrer}
            onStop={tours.arreter}
            onTourner={() => void lancer()}
            onGains={() => setTable(true)}
          />
        </>
      )}
      {erreur && <p className="erreur">{erreur}</p>}

      {trainees.map((t) => (
        <span key={t.id} className="cf-trainee" style={{ left: t.x, top: t.y, '--dx': `${t.dx}px`, '--dy': `${t.dy}px`, '--d': `${t.d}ms` } as CSSProperties} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <i key={k} style={{ '--k': k } as CSSProperties}>
              <b />
            </i>
          ))}
        </span>
      ))}

      {porte !== 'cachee' && (
        <div className={`cf-porte ${porte}`} aria-hidden="true">
          <i className="g" />
          <i className="d" />
          {logoPorte && <img className="cf-porte-logo" src={IMG('cf-logo')} alt="" />}
        </div>
      )}

      {fete && (
        <div key={fete.id} className={`cf-fete n${fete.niveau}`} onClick={() => finFete.current?.()} aria-live="assertive">
          <div className="cf-fete-embleme">
            <img src={IMG('cf-gros-gain')} alt="" draggable={false} />
            <strong>{fete.titre}</strong>
          </div>
          <GainDefilant gain={fete.gain} duree={2200} />
          <small>{tr(`×${fete.x} la mise · touche pour continuer`, `×${fete.x} your bet · tap to continue`)}</small>
        </div>
      )}
      {pluie && <PluieLingots key={pluie.id} n={pluie.n} />}

      {table && (
        <div className="voile" onClick={() => setTable(false)}>
          <div className="fenetre cf-table" onClick={(e) => e.stopPropagation()}>
            <h2>{tr('Table des gains', 'Pay table')}</h2>
            <p>{tr(`3 125 voies : 3, 4 ou 5 rouleaux qui se suivent depuis la gauche, à ta mise de ${dollarsCourt(mise)} (par voie) :`, `3,125 ways: 3, 4 or 5 adjacent reels from the left, at your ${dollarsCourt(mise)} bet (per way):`)}</p>
            <ul>
              {(Object.keys(GAINS_CF) as PayantCF[]).map((s) => (
                <li key={s}>
                  <img src={IMG(SYMBOLES[s])} alt={tr(...NOMS_SYMBOLES[s])} />
                  {GAINS_CF[s].map((g, k) => (
                    <span key={k}>
                      <small>{k + 3}×</small> {dollarsCourt(Math.round(g * mise))}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p>
              <img className="cf-mini" src={IMG('cf-baron')} alt="" /> {tr('Le Baron remplace tous les symboles (sauf la pièce). Sur le dernier rouleau, il ramasse toutes les pièces visibles.', 'The Baron replaces every symbol (except coins). On the last reel, he grabs every visible coin.')}
            </p>
            <p>
              <img className="cf-mini" src={IMG('cf-piece')} alt="" /> {tr(`${PIECES_BONUS_CF} pièces ou plus ouvrent la Chambre forte : grille 5 × 5, 3 relances, chaque nouvelle pièce les remet à 3.`, `${PIECES_BONUS_CF}+ coins open the Vault: a 5 × 5 grid, 3 respins, every new coin resets them to 3.`)}
            </p>
            <p>{tr(`La jauge du coffre : les pièces qui tombent la remplissent. Quand elle est pleine, elle ouvre la Chambre forte (le Baron complète à ${PIECES_BONUS_CF} pièces).`, `The vault gauge: falling coins fill it. When it is full, it opens the Vault (the Baron tops up to ${PIECES_BONUS_CF} coins).`)}</p>
            <p>
              <img className="cf-mini" src={IMG('cf-piece-emeraude')} alt="" /> {tr('Émeraude : sa valeur va aussi dans le coffre du Baron.', 'Emerald: its value also goes into the Baron’s safe.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-rubis')} alt="" /> {tr('Rubis : sa rangée devient une zone ×2.', 'Ruby: its row becomes a ×2 zone.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-saphir')} alt="" /> {tr('Saphir : double toutes les pièces posées.', 'Sapphire: doubles every coin on the grid.')}
              <br />
              <img className="cf-mini" src={IMG('cf-piece-or')} alt="" /> {tr('Or : un jackpot Mini, Mineur, Majeur ou Maxi.', 'Gold: a Mini, Minor, Major or Maxi jackpot.')}
            </p>
            <p>
              {tr(
                `${PALIER_COMPLICES} pièces : les Complices apportent ${PIECES_COMPLICES} pièces. ${PALIER_GRAND_CASSE} pièces : le Grand Casse double tout le butin. Les 25 cases : jackpot GRAND (${dollarsCourt(JACKPOTS_CF.grand * mise)}).`,
                `${PALIER_COMPLICES} coins: the Accomplices bring ${PIECES_COMPLICES} coins. ${PALIER_GRAND_CASSE} coins: the Big Heist doubles all loot. All 25 cells: GRAND jackpot (${dollarsCourt(JACKPOTS_CF.grand * mise)}).`,
              )}
            </p>
            <p className="discret">{tr('Argent fictif, sans valeur réelle.', 'Play money, no real value.')}</p>
            <button type="button" className="principal" onClick={() => setTable(false)}>
              {tr('Fermer', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
