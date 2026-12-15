/**
 * Le Sic Bo du Baron (shared/sicbo.ts), en direct dans le salon de Shanghai : Mei, la croupière, présente la manche ;
 * quand les jeux sont faits, la cloche de verre secoue les trois dés (en 3D), puis ils retombent et les cases gagnantes
 * de la table s'allument. Tout est décidé par le serveur (« casino_sb ») ; cet écran met en scène la vue reçue et
 * envoie les mises.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { miseMaxNiveau } from '../../shared/profilCasino';
import type { VueCasino } from '../../shared/casino';
import { JETONS_ROULETTE } from '../../shared/rouletteCasino';
import { estTriple, misesGagnantes, MISES_SICBO, PAIEMENT_DOMINO, PAIEMENT_DOUBLE, PAIEMENT_FACE, PAIEMENT_TOTAL, PAIEMENT_TRIPLE, PAIEMENT_TRIPLE_AU_CHOIX, totalDes, type VueSicBo } from '../../shared/sicbo';
import type { Appel } from './App';
import { annoncerGain, palierAnnonce } from './AnnonceGain';
import { dollars, LINGOTS_PALIER, misesVerrouillees, niveauJoueur, palierDe, PluieLingots, useSoldeAnime, useSoldeJeu, Verrou } from './casinoOutils';
import { court, imageJeton, useSens } from './CasinoRoulette';
import { socket } from './socket';
import { tr } from './traduction';
import { Fenetre, jouerEffet, mouvementReduit } from './ui';
import './blackjack.css';
import './sicbo.css';

const CLE_JETON = 'ldb-sb-jeton';
const NOM = 'Mei';
const pour = <T,>(liste: T[], graine: number) => liste[Math.abs(Math.imul(graine + 7, 2654435761)) % liste.length];

type Pose = 'accueil' | 'secoue' | 'joie';
const IMAGES_POSES: Record<Pose, string> = {
  accueil: '/cartes/sb-croupiere.webp',
  secoue: '/cartes/sb-croupiere-secoue.webp',
  joie: '/cartes/sb-croupiere-joie.webp',
};
const BIENVENUES: [string, string][] = [
  ['Faites vos jeux ! Petit, grand… ou un triple pour les audacieux.', 'Place your bets! Small, big… or a triple for the bold.'],
  ['Trois dés, mille possibilités. À vos jetons !', 'Three dice, a thousand chances. Chips down!'],
  ['Le Baron adore les doubles… et vous ?', 'The Baron loves doubles… do you?'],
  ['Bienvenue à Shanghai ! La cloche n’attend que vous.', 'Welcome to Shanghai! The dome is waiting for you.'],
  ['Un triple paie 200 fois la mise. Qui ose ?', 'A triple pays 200 to 1. Who dares?'],
];

// ---------------------------------------------------------------------------------------------------------------
// Les dés

/** Les points d'une face (sur une grille de 3 × 3). Le 1 et le 4 sont rouges, comme sur les dés de Chine. */
const POINTS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
};
const rouge = (f: number) => f === 1 || f === 4;

/** Une petite face de dé (pour la table et l'historique). */
export function Face({ f, className }: { f: number; className?: string }) {
  return (
    <svg className={`sb-face ${className ?? ''}`} viewBox="0 0 30 30" aria-label={String(f)} role="img">
      <rect x="1" y="1" width="28" height="28" rx="6.5" className="sb-face-fond" />
      {POINTS[f].map(([c, r], i) => (
        <circle key={i} cx={7.5 + c * 7.5} cy={7.5 + r * 7.5} r={f === 1 ? 4.6 : 2.9} fill={rouge(f) ? '#c4161c' : '#141014'} />
      ))}
    </svg>
  );
}

/** L'orientation du cube qui montre la face f devant. */
const ORIENTATION: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, -180] };

function De3D({ f, etat, k }: { f: number; etat: 'repos' | 'roule' | 'tombe'; k: number }) {
  const [ox, oy] = ORIENTATION[f] ?? [0, 0];
  const final = `rotateX(${-16 + k * 4}deg) rotateY(${14 - k * 9}deg) rotateZ(${(k - 1) * 11}deg) rotateX(${ox}deg) rotateY(${oy}deg)`;
  const style = { '--final': final, '--fx': `${ox + 540 + k * 180}deg`, '--fy': `${oy + 720 - k * 90}deg`, animationDelay: `${k * 90}ms` } as CSSProperties;
  return (
    <div className={`sb-de sb-de-${k} ${etat}`} style={style}>
      <div className="sb-cube" style={etat === 'repos' ? { transform: final } : undefined}>
        {[1, 6, 2, 5, 3, 4].map((x) => (
          <div key={x} className={`sb-cf c${x}`}>
            <Face f={x} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// La table

const N = (k: number) => `${k}:1`;
interface Case {
  cle: string;
  contenu: ReactNode;
  paie: string;
  className?: string;
}
function cases(): { haut: Case[]; totaux: Case[]; dominos: Case[]; faces: Case[] } {
  const haut: Case[] = [
    { cle: 'petit', contenu: <><b>{tr('PETIT', 'SMALL')}</b><small>4 – 10</small></>, paie: N(1), className: 'large petit' },
    { cle: 'pair', contenu: <b>{tr('PAIR', 'EVEN')}</b>, paie: N(1), className: 'large pair' },
    ...[1, 2, 3, 4, 5, 6].map((f) => ({ cle: `double-${f}`, contenu: <span className="sb-faces"><Face f={f} /><Face f={f} /></span>, paie: N(PAIEMENT_DOUBLE), className: 'double' })),
    { cle: 'triple', contenu: <><b>{tr('TRIPLE', 'ANY TRIPLE')}</b><small>{tr('au choix', '')}</small></>, paie: N(PAIEMENT_TRIPLE_AU_CHOIX), className: 'triple-choix' },
    ...[1, 2, 3, 4, 5, 6].map((f) => ({ cle: `triple-${f}`, contenu: <span className="sb-faces trois"><Face f={f} /><Face f={f} /><Face f={f} /></span>, paie: N(PAIEMENT_TRIPLE), className: 'triple' })),
    { cle: 'impair', contenu: <b>{tr('IMPAIR', 'ODD')}</b>, paie: N(1), className: 'large impair' },
    { cle: 'grand', contenu: <><b>{tr('GRAND', 'BIG')}</b><small>11 – 17</small></>, paie: N(1), className: 'large grand' },
  ];
  const totaux = Array.from({ length: 14 }, (_, i) => i + 4).map((t) => ({ cle: `total-${t}`, contenu: <b className="sb-total">{t}</b>, paie: N(PAIEMENT_TOTAL[t]), className: 'total' }));
  const dominos: Case[] = [];
  for (let a = 1; a <= 6; a++) for (let b = a + 1; b <= 6; b++) dominos.push({ cle: `domino-${a}-${b}`, contenu: <span className="sb-faces"><Face f={a} /><Face f={b} /></span>, paie: N(PAIEMENT_DOMINO), className: 'domino' });
  const faces = [1, 2, 3, 4, 5, 6].map((f) => ({ cle: `face-${f}`, contenu: <Face f={f} className="grande" />, paie: `${PAIEMENT_FACE[1]} · ${PAIEMENT_FACE[2]} · ${PAIEMENT_FACE[3]}`, className: 'face' }));
  return { haut, totaux, dominos, faces };
}

function Table({ v, ouvertes, onMiser }: { v: VueSicBo; ouvertes: boolean; onMiser: (cle: string) => void }) {
  const c = useMemo(cases, []);
  const mes = new Map(v.mesJetons.map((j) => [j.cle, j.montant]));
  const gagnantes = new Set(v.des ? misesGagnantes(v.des) : []);
  const resultat = v.phase === 'resultat' && !!v.des;
  const rendre = (x: Case) => {
    const m = mes.get(x.cle);
    const g = resultat && gagnantes.has(x.cle);
    return (
      <button key={x.cle} type="button" className={`sb-case ${x.className ?? ''} ${g ? 'gagne' : ''} ${resultat && !g ? 'eteinte' : ''} ${m ? 'misee' : ''}`} onClick={() => onMiser(x.cle)} disabled={!ouvertes} data-cle={x.cle} aria-label={`${x.cle} ${x.paie}`}>
        <span className="sb-case-contenu">{x.contenu}</span>
        <em className="sb-paie">{x.paie}</em>
        {m && (
          <span className={`sb-jeton ${resultat ? (g ? 'gagne' : 'perd') : ''}`}>
            <img src={`/cartes/jeton-${imageJeton(m)}.webp`} alt="" />
            <i>{court(m)}</i>
          </span>
        )}
      </button>
    );
  };
  return (
    <div className={`sb-table ${ouvertes ? '' : 'fermee'}`} role="group" aria-label={tr('La table du Sic Bo', 'The Sic Bo table')}>
      <div className="sb-rangee sb-haut">{c.haut.map(rendre)}</div>
      <div className="sb-rangee sb-totaux">{c.totaux.map(rendre)}</div>
      <div className="sb-rangee sb-dominos">{c.dominos.map(rendre)}</div>
      <div className="sb-rangee sb-faces-rangee">{c.faces.map(rendre)}</div>
    </div>
  );
}

/** Ce que couvre une mise, en clair. */
function nomMise(cle: string): string {
  const m = MISES_SICBO.get(cle);
  if (!m) return '';
  switch (m.type) {
    case 'petit':
      return tr('Petit (4 à 10, perd sur un triple) · 1:1', 'Small (4 to 10, loses on a triple) · 1:1');
    case 'grand':
      return tr('Grand (11 à 17, perd sur un triple) · 1:1', 'Big (11 to 17, loses on a triple) · 1:1');
    case 'pair':
      return tr('Total pair (perd sur un triple) · 1:1', 'Even total (loses on a triple) · 1:1');
    case 'impair':
      return tr('Total impair (perd sur un triple) · 1:1', 'Odd total (loses on a triple) · 1:1');
    case 'total':
      return tr(`Total ${m.valeurs[0]} · ${N(m.paiement)}`, `Total ${m.valeurs[0]} · ${N(m.paiement)}`);
    case 'tripleAuChoix':
      return tr(`N’importe quel triple · ${N(m.paiement)}`, `Any triple · ${N(m.paiement)}`);
    case 'triple':
      return tr(`Triple ${m.valeurs[0]} · ${N(m.paiement)}`, `Triple ${m.valeurs[0]} · ${N(m.paiement)}`);
    case 'double':
      return tr(`Au moins deux ${m.valeurs[0]} · ${N(m.paiement)}`, `At least two ${m.valeurs[0]}s · ${N(m.paiement)}`);
    case 'domino':
      return tr(`Un ${m.valeurs[0]} et un ${m.valeurs[1]} · ${N(m.paiement)}`, `A ${m.valeurs[0]} and a ${m.valeurs[1]} · ${N(m.paiement)}`);
    case 'face':
      return tr(`Le ${m.valeurs[0]} : 1:1 une fois, 2:1 deux fois, 10:1 trois fois`, `The ${m.valeurs[0]}: 1:1 once, 2:1 twice, 10:1 three times`);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// L'écran

function useMaintenant(actif: boolean) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    if (!actif) return;
    const id = window.setInterval(() => setT(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [actif]);
  return t;
}

export function JeuSicBo({ vue, appel }: { vue: VueCasino; appel: Appel; onRetour: () => void }) {
  const sens = useSens();
  const [v, setV] = useState<VueSicBo | null>(null);
  const [recu, setRecu] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [regles, setRegles] = useState(false);
  const jetons = JETONS_ROULETTE.filter((j, k) => k === 0 || j <= miseMaxNiveau(niveauJoueur()));
  const jetonsVerrouilles = misesVerrouillees(JETONS_ROULETTE);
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
  useEffect(() => window.scrollTo(0, 0), []);

  useEffect(() => {
    let vivant = true;
    const recevoir = (x: VueSicBo) => {
      setV(x);
      setRecu(Date.now());
    };
    const entrer = async (essai = 0): Promise<void> => {
      const r = (await appel('casino_sb_entrer')) as { ok: boolean; erreur?: string; sicbo?: VueSicBo };
      if (!vivant) return;
      if (r.ok && r.sicbo) {
        setErreur(null);
        return recevoir(r.sicbo);
      }
      if (essai < 5) return void window.setTimeout(() => void entrer(essai + 1), 1200);
      setErreur(r.erreur ?? tr('La table est indisponible pour le moment.', 'The table is unavailable right now.'));
    };
    void entrer();
    const surConnexion = () => window.setTimeout(() => void entrer(), 2600);
    socket.on('casino_sb', recevoir);
    socket.on('connect', surConnexion);
    return () => {
      vivant = false;
      socket.off('casino_sb', recevoir);
      socket.off('connect', surConnexion);
      socket.emit('casino_sb_quitter');
    };
  }, [appel]);

  const maintenant = useMaintenant(!!v);
  const reste = v && v.reste !== null ? Math.max(0, v.reste - (maintenant - recu)) : 0;
  const ouvertes = !!v && v.phase === 'mises' && reste > 300;
  const maMise = v ? v.mesJetons.reduce((s, j) => s + j.montant, 0) : 0;
  useSoldeJeu(v?.solde ?? vue.solde);
  const solde = useSoldeAnime(v?.solde ?? vue.solde);

  // ----- La mise en scène -----
  const [phrase, setPhrase] = useState<{ texte: [string, string]; id: number } | null>(null);
  const [pose, setPose] = useState<Pose>('accueil');
  const [pluie, setPluie] = useState<{ n: number; id: number } | null>(null);
  const dire = (texte: [string, string]) => setPhrase({ texte, id: Date.now() + Math.random() });
  const vus = useRef({ numero: -1, phase: '', dernieres: false });
  useEffect(() => {
    if (!v) return;
    const a = vus.current;
    const neuf = a.numero !== v.numero || a.phase !== v.phase;
    if (neuf) {
      a.numero = v.numero;
      a.phase = v.phase;
      a.dernieres = false;
      if (v.phase === 'mises') {
        setPose('accueil');
        setErreur(null);
        dire(pour(BIENVENUES, v.numero));
      } else if (v.phase === 'secousse') {
        setPose('secoue');
        jouerEffet('cm_roulement');
        dire(['Les jeux sont faits ! Je secoue…', 'Bets are closed! Shaking…']);
      } else if (v.phase === 'resultat' && v.des) {
        const d = v.des;
        const t = totalDes(d);
        jouerEffet('fc_ting');
        const grand = [...v.joueurs].filter((j) => !j.moi && (j.gain ?? 0) > j.mise * 5).sort((x, y) => (y.gain ?? 0) - (x.gain ?? 0))[0];
        if (estTriple(d)) {
          setPose('joie');
          jouerEffet('fci_bravo');
          dire([`TRIPLE ${d[0]} ! Quelle soirée !`, `TRIPLE ${d[0]}! What a night!`]);
        } else {
          const genre = t <= 10 ? tr('petit', 'small') : tr('grand', 'big');
          const parite = t % 2 ? tr('impair', 'odd') : tr('pair', 'even');
          setPose(v.bilan && v.bilan.gain > v.bilan.mise ? 'joie' : 'accueil');
          dire(grand ? [`${d.join(', ')} : ${t}, ${genre}, ${parite}. Bravo ${grand.nom} !`, `${d.join(', ')}: ${t}, ${genre}, ${parite}. Well done ${grand.nom}!`] : [`${d.join(', ')} : total ${t}, ${genre} et ${parite} !`, `${d.join(', ')}: total ${t}, ${genre} and ${parite}!`]);
        }
        if (v.bilan) {
          const { gain, mise } = v.bilan;
          if (palierAnnonce(gain, mise)) {
            void annoncerGain(gain, mise);
            jouerEffet('rl_gros');
            const n = LINGOTS_PALIER[palierDe(gain, mise)];
            if (n) setPluie({ n, id: Date.now() });
          } else if (gain > mise) jouerEffet('rl_gain');
          else jouerEffet('rl_perdu');
        }
      }
    }
    if (v.phase === 'mises' && reste < 5000 && reste > 0 && !a.dernieres && !neuf) {
      a.dernieres = true;
      dire(['Dernières mises…', 'Last bets…']);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, reste < 5000]);

  const envoyer = async (evt: string, data?: unknown) => {
    setErreur(null);
    const r = await appel(evt, data);
    if (!r.ok) setErreur(r.erreur ?? tr('Action impossible.', 'Action not allowed.'));
    return r.ok;
  };
  const miser = async (cle: string) => {
    if (!ouvertes || !v) return;
    if (jeton > v.solde) return setErreur(tr('Solde insuffisant pour ce jeton.', 'Not enough money for this chip.'));
    if (await envoyer('casino_sb_miser', { cle, montant: jeton })) jouerEffet('jeton');
  };
  // La table ne se redessine qu'aux changements du direct.
  const table = useMemo(() => (v ? <Table v={v} ouvertes={ouvertes} onMiser={(c) => void miser(c)} /> : null), [v, ouvertes, jeton]); // eslint-disable-line react-hooks/exhaustive-deps

  // Les dés : au repos sur la dernière manche, roulent pendant la secousse, retombent au résultat.
  const dernier = v?.des ?? v?.historique[0] ?? [3, 5, 6];
  const etatDes: 'repos' | 'roule' | 'tombe' = !v ? 'repos' : v.phase === 'secousse' ? 'roule' : v.phase === 'resultat' && !mouvementReduit() && (v.duree ?? 0) - reste < 1600 ? 'tombe' : 'repos';

  if (!v)
    return (
      <div className={`cas-ecran sb-ecran sb-${sens} sb-attente`}>
        <div className="sb-chargement">
          <img src="/cartes/lg-sb.webp" alt={tr('Le Sic Bo du Baron', 'The Baron’s Sic Bo')} />
          <p>{erreur ?? tr('Connexion à la table…', 'Joining the table…')}</p>
        </div>
      </div>
    );

  const part = v.duree ? reste / v.duree : 0;
  const t = v.des ? totalDes(v.des) : null;
  let statut;
  if (v.phase === 'mises') statut = reste > 300 ? <strong>{tr('Faites vos jeux', 'Place your bets')}</strong> : <strong className="ferme">{tr('Les jeux sont faits', 'No more bets')}</strong>;
  else if (v.phase === 'secousse') statut = <strong className="secoue">{tr('La cloche secoue les dés…', 'The dome shakes the dice…')}</strong>;
  else
    statut = (
      <span className="sb-sorti">
        <b className="sb-sorti-total">{t}</b>
        <span>
          {v.des && estTriple(v.des) ? <strong className="triple">{tr(`Triple ${v.des[0]} !`, `Triple ${v.des[0]}!`)}</strong> : <strong>{t! <= 10 ? tr('Petit', 'Small') : tr('Grand', 'Big')} · {t! % 2 ? tr('Impair', 'Odd') : tr('Pair', 'Even')}</strong>}
        </span>
      </span>
    );

  return (
    <div className={`cas-ecran sb-ecran sb-${sens} phase-${v.phase}`}>
      <header className="sb-entete">
        <span className="sb-direct">
          <i aria-hidden="true" />
          <b>{tr('En direct', 'Live')}</b>
          <small>{tr(`${v.spectateurs} joueur${v.spectateurs > 1 ? 's' : ''}`, `${v.spectateurs} player${v.spectateurs > 1 ? 's' : ''}`)}</small>
        </span>
        <img className="sb-logo" src="/cartes/lg-sb.webp" alt={tr('Le Sic Bo du Baron', 'The Baron’s Sic Bo')} draggable={false} />
        <span className="sb-solde">
          <small>{tr('Solde', 'Balance')}</small>
          <b>{dollars(solde)}</b>
        </span>
      </header>

      <section className="sb-scene" aria-label={tr('La scène', 'The stage')}>
        <div className="sb-cloche-zone">
          <div className={`sb-cloche ${etatDes}`}>
            <img className="sb-shaker" src="/cartes/sb-shaker.webp" alt="" draggable={false} />
            <div className="sb-des">
              {dernier.map((f, k) => (
                <De3D key={`${v.numero}-${etatDes === 'repos' ? 'r' : etatDes}-${k}`} f={f} etat={etatDes === 'roule' ? 'roule' : etatDes} k={k} />
              ))}
            </div>
          </div>
        </div>
        <div className={`sb-croupiere pose-${pose}`}>
          <img key={pose} src={IMAGES_POSES[pose]} onError={(e) => ((e.currentTarget as HTMLImageElement).src = IMAGES_POSES.accueil)} alt={tr(`${NOM}, la croupière`, `${NOM}, the croupier`)} draggable={false} />
        </div>
        <div className="sb-bulle-zone">
          {phrase && (
            <p key={phrase.id} className="sb-bulle" role="status">
              <small>{NOM}</small>
              {tr(...phrase.texte)}
            </p>
          )}
        </div>
        <div className="sb-infos">
          <div className="sb-statut" role="status">
            {statut}
            {v.phase === 'mises' && reste > 0 && (
              <span className="sb-minuteur">
                <span className="sb-barre" aria-hidden="true">
                  <span style={{ transform: `scaleX(${part})` }} className={part < 0.25 ? 'presse' : ''} />
                </span>
                <em>{Math.ceil(reste / 1000)} s</em>
              </span>
            )}
          </div>
          {v.bilan && (
            <p className={`sb-bilan ${v.bilan.gain > v.bilan.mise ? 'gagne' : 'perdu'}`}>
              {v.bilan.gain > 0 ? tr(`Tu remportes ${dollars(v.bilan.gain)} !`, `You collect ${dollars(v.bilan.gain)}!`) : tr(`Pas cette fois : ${dollars(v.bilan.mise)} misés.`, `Not this time: ${dollars(v.bilan.mise)} bet.`)}
            </p>
          )}
        </div>
      </section>

      <section className="sb-table-zone">{table}</section>

      <section className="sb-commandes" role="group" aria-label={tr('Tes mises', 'Your bets')}>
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
        <p className="sb-mise">
          {tr('Ta mise', 'Your bet')} <strong>{dollars(maMise)}</strong>
        </p>
        <div className="sb-boutons">
          <button type="button" onClick={() => void envoyer('casino_sb_annuler')} disabled={!ouvertes || !maMise}>
            {tr('Annuler', 'Undo')}
          </button>
          <button type="button" className="sb-effacer" onClick={() => void envoyer('casino_sb_annuler', { tout: true })} disabled={!ouvertes || !maMise}>
            {tr('Effacer', 'Clear')}
          </button>
          <button type="button" onClick={() => void envoyer('casino_sb_doubler').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !maMise}>
            {tr('Doubler', 'Double')}
          </button>
          <button type="button" className="sb-principal" onClick={() => void envoyer('casino_sb_refaire').then((ok) => ok && jouerEffet('jeton'))} disabled={!ouvertes || !!maMise || !v.peutRefaire}>
            {tr('Refaire', 'Rebet')}
          </button>
          <button type="button" className="sb-aide" onClick={() => setRegles(true)} aria-label={tr('Les règles', 'Rules')}>
            ?
          </button>
        </div>
        {erreur && <p className="cas-erreur">{erreur}</p>}
      </section>

      <aside className="sb-cote">
        {v.historique.length > 0 && (
          <ol className="sb-historique" aria-label={tr('Derniers tirages', 'Last rolls')}>
            {v.historique.slice(0, 8).map((d, i) => (
              <li key={`${v.numero}-${i}`} className={estTriple(d) ? 'triple' : ''}>
                {d.map((f, k) => (
                  <Face key={k} f={f} />
                ))}
                <b>{totalDes(d)}</b>
              </li>
            ))}
          </ol>
        )}
        <ul className="sb-joueurs" aria-label={tr('Les joueurs de la manche', 'Players this round')}>
          {v.joueurs.map((j, i) => (
            <li key={`${j.nom}-${i}`} className={j.moi ? 'moi' : ''}>
              <img src={`/cartes/avatar-${j.avatar}.webp`} alt="" />
              <strong>{j.moi ? tr('Toi', 'You') : j.nom}</strong>
              {j.gain !== null ? <em className={j.gain > j.mise ? 'gagne' : ''}>{j.gain > 0 ? `+${dollars(j.gain)}` : '—'}</em> : <em>{dollars(j.mise)}</em>}
            </li>
          ))}
        </ul>
      </aside>

      {pluie && <PluieLingots key={pluie.id} n={pluie.n} />}

      {regles && (
        <Fenetre titre={tr('Le Sic Bo du Baron', 'The Baron’s Sic Bo')} onFermer={() => setRegles(false)}>
          <div className="sb-regles">
            <p>{tr('Trois dés sont secoués sous la cloche. Mise sur ce qui va sortir :', 'Three dice are shaken under the dome. Bet on what comes out:')}</p>
            <ul>
              <li>{tr('Petit (4 à 10) ou Grand (11 à 17), Pair ou Impair : 1:1 (perdus sur un triple).', 'Small (4 to 10) or Big (11 to 17), Even or Odd: 1:1 (lost on a triple).')}</li>
              <li>{tr('Un total : de 6:1 (10 et 11) à 66:1 (4 et 17).', 'A total: from 6:1 (10 and 11) to 66:1 (4 and 17).')}</li>
              <li>{tr(`Un double : ${N(PAIEMENT_DOUBLE)} · Un triple précis : ${N(PAIEMENT_TRIPLE)} · N’importe quel triple : ${N(PAIEMENT_TRIPLE_AU_CHOIX)}.`, `A double: ${N(PAIEMENT_DOUBLE)} · A specific triple: ${N(PAIEMENT_TRIPLE)} · Any triple: ${N(PAIEMENT_TRIPLE_AU_CHOIX)}.`)}</li>
              <li>{tr(`Deux faces (domino) : ${N(PAIEMENT_DOMINO)} · Une face : 1:1, 2:1 si elle sort deux fois, 10:1 trois fois.`, `Two faces (domino): ${N(PAIEMENT_DOMINO)} · One face: 1:1, 2:1 if it shows twice, 10:1 three times.`)}</li>
            </ul>
            <p>{tr('Retour au joueur : de 87,5 % à 97,2 % selon la mise (le meilleur : Petit, Grand, Pair, Impair, les totaux 6 à 8 et 13 à 15, le triple au choix, les dominos).', 'Return to player: 87.5% to 97.2% depending on the bet (best: Small, Big, Even, Odd, totals 6–8 and 13–15, any triple, dominoes).')}</p>
          </div>
        </Fenetre>
      )}
      {/* L'aide d'une case : au survol, sur ordinateur. */}
      <AideSurvol />
    </div>
  );
}

/** Le nom d'une case au survol (ordinateur) : une bulle qui suit la case survolée. */
function AideSurvol() {
  const [aide, setAide] = useState<{ texte: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const sur = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const b = (e.target as Element | null)?.closest?.('.sb-case') as HTMLElement | null;
      if (!b) return setAide(null);
      const r = b.getBoundingClientRect();
      setAide({ texte: nomMise(b.dataset.cle ?? ''), x: r.left + r.width / 2, y: r.top });
    };
    document.addEventListener('pointerover', sur);
    return () => document.removeEventListener('pointerover', sur);
  }, []);
  if (!aide?.texte) return null;
  return (
    <span className="sb-aide-case" style={{ left: aide.x, top: aide.y }}>
      {aide.texte}
    </span>
  );
}

