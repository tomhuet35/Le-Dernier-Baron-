/**
 * Le Keno du Baron (au Bar) : on choisit de 1 à 10 numéros sur la grille de 80, on mise, et la sphère du club tire ses
 * 20 boules. Le serveur joue la grille d'un bloc (tirage, boules d'or, Frénésie, jackpot) ; le téléphone dévoile ensuite
 * les boules une à une, puis le gain.
 *
 * L'écran : la sphère à gauche (en haut sur téléphone) avec la boule qui sort et la rampe des boules tirées, le plateau
 * des 80 numéros au centre, la table des gains de la grille à droite (sous le plateau sur téléphone), la barre en bas.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { VueCasino } from '../../shared/casino';
import { CHOIX_JACKPOT_KENO, CHOIX_MAX_KENO, GAINS_KENO, MISES_KENO, NUMEROS_KENO, TIRES_KENO, type CoupKeno, type ResultatKeno } from '../../shared/keno';
import type { Appel } from './App';
import { dollars, dollarsCourt, Jeton, LINGOTS_PALIER, miseCourante, misesDuJoueur, miseVoisine, PluieLingots, ProchaineMise, useSoldeAnime, useSoldeJeu } from './casinoOutils';
import { annoncerGain, palierAnnonce } from './AnnonceGain';
import { tr } from './traduction';
import { jouerEffet, mouvementReduit } from './ui';
import './keno.css';

const CLE_REGLAGES = 'ldb-keno';
const NUMEROS = Array.from({ length: NUMEROS_KENO }, (_, i) => i + 1);
const AUTOS = [0, 5, 10, 20];
const fx = (x: number) => `×${x.toLocaleString(tr('fr-FR', 'en-US'), { maximumFractionDigits: 2 })}`;

/** Toutes les images du jeu (préchargées). */
export const IMAGES_KENO = ['kn-titre', 'kn-salle-paysage', 'kn-salle-portrait', 'kn-sphere2', 'kn-boule', 'kn-boule-or', 'kn-jeton', 'kn-plateau2', 'kn-case', 'kn-case-rouge', 'kn-plaque-jackpot', 'kn-plaque-solde', 'kn-panneau', 'kn-barre', 'kn-bouton'];

interface Reglages {
  mise: number;
  grille: number[];
  turbo: boolean;
}
function lireReglages(): Reglages {
  const base: Reglages = { mise: 10_000, grille: [7, 13, 22, 38, 51, 69], turbo: false };
  try {
    const x = JSON.parse(localStorage.getItem(CLE_REGLAGES) ?? 'null') as Partial<Reglages> | null;
    if (!x) return base;
    const grille = Array.isArray(x.grille) ? [...new Set(x.grille.filter((n) => Number.isInteger(n) && n >= 1 && n <= NUMEROS_KENO))].slice(0, CHOIX_MAX_KENO) : base.grille;
    return { mise: MISES_KENO.includes(Number(x.mise)) ? Number(x.mise) : base.mise, grille, turbo: !!x.turbo };
  } catch {
    return base;
  }
}

function useOrientation(): 'paysage' | 'portrait' {
  const lire = (): 'paysage' | 'portrait' => (window.innerWidth >= window.innerHeight * 1.05 ? 'paysage' : 'portrait');
  const [o, setO] = useState(lire);
  useEffect(() => {
    const f = () => setO(lire());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return o;
}

/** Une boule (ivoire ou dorée), son numéro peint dessus. */
function Boule({ n, or, className }: { n: number; or?: number; className?: string }) {
  return (
    <span className={`kn-boule ${or ? 'or' : ''} ${className ?? ''}`}>
      <img src={or ? '/cartes/kn-boule-or.webp' : '/cartes/kn-boule.webp'} alt="" draggable={false} />
      <b>{n}</b>
      {!!or && <i>×{or}</i>}
    </span>
  );
}

/** Le tirage en cours d'affichage : quel coup (0 : le tirage payé, puis la Frénésie), combien de boules sorties. */
interface Affichage {
  res: ResultatKeno;
  coup: number;
  sorties: number;
  /** Le gain du coup est montré. */
  fini: boolean;
}

export function JeuKeno({ vue, appel, onVue, onRetour }: { vue: VueCasino; appel: Appel; onVue: (v: VueCasino) => void; onRetour: () => void }) {
  const orientation = useOrientation();
  const [reglages, setReglages] = useState(lireReglages);
  const [aff, setAff] = useState<Affichage | null>(null);
  const [enTirage, setEnTirage] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [auto, setAuto] = useState(0);
  const [autoChoisi, setAutoChoisi] = useState(0);
  const [frenesie, setFrenesie] = useState<number | null>(null);
  const [gain, setGain] = useState<{ montant: number; id: number; gros: boolean } | null>(null);
  const [pluie, setPluie] = useState<{ n: number; id: number } | null>(null);
  const [soldeTirage, setSoldeTirage] = useState<number | null>(null);
  const minuteries = useRef<number[]>([]);
  const vueRef = useRef(vue);
  vueRef.current = vue;
  const autoRef = useRef(0);
  autoRef.current = auto;
  // Le solde est montré dans la barre du haut : elle suit celui du tirage (la mise part tout de suite, le gain à la fin).
  useSoldeJeu(soldeTirage ?? vue.solde);
  const solde = useSoldeAnime(soldeTirage ?? vue.solde);
  const plusTard = (f: () => void, ms: number) => minuteries.current.push(window.setTimeout(f, ms));
  useEffect(() => () => minuteries.current.forEach((m) => window.clearTimeout(m)), []);
  useEffect(() => window.scrollTo(0, 0), []);
  useEffect(() => {
    try {
      localStorage.setItem(CLE_REGLAGES, JSON.stringify(reglages));
    } catch {
      /* préférence non gardée */
    }
  }, [reglages]);

  // Une mise enregistrée au-dessus des paliers du joueur redescend à la plus haute permise.
  const miseJouable = miseCourante(reglages.mise, MISES_KENO);
  useEffect(() => {
    if (miseJouable !== reglages.mise) setReglages((x) => ({ ...x, mise: miseJouable }));
  }, [miseJouable, reglages.mise]);

  const grille = reglages.grille;
  const choisis = useMemo(() => new Set(grille), [grille]);
  const coup: CoupKeno | null = aff ? aff.res.coups[aff.coup] : null;
  const sorties = useMemo(() => (coup && aff ? coup.boules.slice(0, aff.sorties) : []), [coup, aff]);
  const sortiesSet = useMemo(() => new Set(sorties), [sorties]);
  const derniere = sorties.length ? sorties[sorties.length - 1] : null;
  const bons = coup ? grille.filter((n) => sortiesSet.has(n)).length : 0;
  const n = grille.length;
  const table = useMemo(() => Object.entries(GAINS_KENO[n] ?? {}).map(([k, m]) => [Number(k), m] as [number, number]).sort((a, b) => b[0] - a[0]), [n]);
  const jackpot = vue.keno?.jackpot ?? 0;
  const vitesse = mouvementReduit() ? 70 : reglages.turbo ? 110 : 260;

  /** Joue le coup k du résultat : les boules une à une, puis son gain ; ensuite le coup suivant (Frénésie) ou la fin. */
  const jouerCoup = (res: ResultatKeno, k: number) => {
    const c = res.coups[k];
    setAff({ res, coup: k, sorties: 0, fini: false });
    for (let i = 1; i <= TIRES_KENO; i++)
      plusTard(() => {
        setAff((a) => (a ? { ...a, sorties: i } : a));
        const b = c.boules[i - 1];
        if (res.grille.includes(b)) jouerEffet(c.or[b] ? 'bw_multi' : 'fc_ting', { volume: 0.55 });
        else if (!reglages.turbo) jouerEffet('chute_clou', { volume: 0.25 });
      }, i * vitesse);
    const finCoup = (TIRES_KENO + 1) * vitesse + 250;
    plusTard(() => {
      setAff((a) => (a ? { ...a, fini: true } : a));
      if (c.gain > 0) jouerEffet(c.gain >= 10 * res.mise ? 'cf_gros' : 'cf_encaisse');
    }, finCoup);
    const suite = finCoup + (c.gain > 0 ? 1100 : 600);
    if (k === 0 && res.frenesie) {
      plusTard(() => {
        setFrenesie(1);
        jouerEffet('bw_jackpot');
      }, suite);
      plusTard(() => (setFrenesie(null), jouerCoup(res, 1)), suite + 2200);
    } else if (k + 1 < res.coups.length) {
      plusTard(() => jouerCoup(res, k + 1), suite);
    } else plusTard(() => terminer(res), suite - 300);
  };

  const terminer = (res: ResultatKeno) => {
    setSoldeTirage(null);
    setEnTirage(false);
    const total = res.total;
    if (total > 0) {
      const gros = palierAnnonce(total, res.mise) !== null;
      if (gros) void annoncerGain(total, res.mise);
      setGain({ montant: total, id: Date.now(), gros: total >= 50 * res.mise });
      plusTard(() => setGain(null), res.jackpot ? 5000 : 2600);
      if (!mouvementReduit() && total >= 5 * res.mise) {
        setPluie({ n: total >= 100 * res.mise ? LINGOTS_PALIER.enorme : total >= 20 * res.mise ? LINGOTS_PALIER.gros : 18, id: Date.now() });
        jouerEffet('lingots_pluie');
        plusTard(() => setPluie(null), 4400);
      }
    } else if (!res.coups[0].bons.length) jouerEffet('cf_perdu', { volume: 0.5 });
    // Le tirage automatique : le suivant, un peu après (s'arrête si le gain est gros ou le solde court).
    if (autoRef.current > 0) {
      const reste = autoRef.current - 1;
      setAuto(reste);
      if (reste > 0 && !res.jackpot && !res.frenesie) plusTard(() => void lancer(true), total > 0 ? 1500 : 900);
      else setAuto(0);
    }
  };

  const lancer = async (enAuto = false) => {
    if (envoi || (enTirage && !enAuto)) return;
    const r = reglagesRef.current;
    if (!r.grille.length) return setErreur(tr('Choisis au moins un numéro.', 'Pick at least one number.'));
    if (r.mise > vueRef.current.solde) {
      setAuto(0);
      return setErreur(tr('Solde insuffisant pour cette mise.', 'Not enough money for this bet.'));
    }
    setEnvoi(true);
    setErreur(null);
    setGain(null);
    const x = await appel('casino_keno', { mise: r.mise, grille: r.grille });
    setEnvoi(false);
    if (!x.ok) {
      setAuto(0);
      return setErreur(x.erreur ?? tr('Action impossible.', 'Action not allowed.'));
    }
    const { keno: res, solde: s, jackpotKeno } = x as unknown as { keno: ResultatKeno; solde: number; jackpotKeno: number };
    jouerEffet('jeton');
    setEnTirage(true);
    // Le solde montré : la mise part tout de suite, le gain arrive à la fin du tirage (rien n'est dévoilé avant).
    setSoldeTirage(vueRef.current.solde - r.mise);
    onVue({ ...vueRef.current, solde: s, keno: { jackpot: jackpotKeno } });
    jouerCoup(res, 0);
  };
  const reglagesRef = useRef(reglages);
  reglagesRef.current = reglages;

  const basculer = (k: number) => {
    if (enTirage) return;
    setErreur(null);
    if (choisis.has(k)) {
      jouerEffet('selection');
      return setReglages((x) => ({ ...x, grille: x.grille.filter((y) => y !== k) }));
    }
    if (grille.length >= CHOIX_MAX_KENO) return setErreur(tr('10 numéros au plus.', '10 numbers at most.'));
    jouerEffet('jeton', { volume: 0.6 });
    setAff(null);
    setReglages((x) => ({ ...x, grille: [...x.grille, k] }));
  };
  const auHasard = () => {
    if (enTirage) return;
    const combien = grille.length || 6;
    const urne = [...NUMEROS];
    for (let i = urne.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [urne[i], urne[j]] = [urne[j], urne[i]];
    }
    jouerEffet('selection');
    setAff(null);
    setErreur(null);
    setReglages((x) => ({ ...x, grille: urne.slice(0, combien).sort((a, b) => a - b) }));
  };
  const effacer = () => {
    if (enTirage) return;
    jouerEffet('selection');
    setAff(null);
    setReglages((x) => ({ ...x, grille: [] }));
  };
  const changerMise = (d: number) => {
    const m = miseVoisine(reglages.mise, MISES_KENO, d);
    if (m === null || enTirage) return;
    jouerEffet('jeton');
    setReglages((x) => ({ ...x, mise: m }));
  };
  const jouer = () => {
    if (auto > 0) return setAuto(0);
    if (autoChoisi > 0) setAuto(autoChoisi);
    void lancer();
  };

  const meilleur = table.length ? table[0][1] : 0;
  const message = enTirage
    ? coup && coup.frenesie > 1
      ? tr(`Frénésie : tirage ×${coup.frenesie} · ${bons} bon${bons > 1 ? 's' : ''}`, `Frenzy: draw ×${coup.frenesie} · ${bons} hit${bons > 1 ? 's' : ''}`)
      : tr(`Tirage… ${bons} bon${bons > 1 ? 's' : ''} sur ${n}`, `Drawing… ${bons}/${n} hit`)
    : aff
      ? aff.res.total > 0
        ? tr(`Gagné : ${dollars(aff.res.total)} !`, `You win ${dollars(aff.res.total)}!`)
        : tr(`${aff.res.coups[0].bons.length} bon${aff.res.coups[0].bons.length > 1 ? 's' : ''} sur ${aff.res.grille.length}. Retente ta chance !`, `${aff.res.coups[0].bons.length} of ${aff.res.grille.length} hit. Try again!`)
      : n
        ? tr(`${n} numéro${n > 1 ? 's' : ''} choisi${n > 1 ? 's' : ''} : jusqu’à ${fx(meilleur)} la mise`, `${n} number${n > 1 ? 's' : ''} picked: up to ${fx(meilleur)} your bet`)
        : tr('Choisis de 1 à 10 numéros sur la grille.', 'Pick 1 to 10 numbers on the board.');

  return (
    <div className={`cas-ecran kn-ecran ${orientation} ${enTirage ? 'en-tirage' : ''}`}>
      {/* Le retour au salon est dans la barre du haut : ici, le logo et le solde. */}
      <header className="kn-entete">
        <div className="kn-jackpot" title={tr('Tous tes numéros bons, sur une grille de 8 à 10 numéros', 'All your numbers hit, on an 8 to 10 number card')}>
          <small>{tr('Jackpot · Grille parfaite', 'Jackpot · Perfect card')}</small>
          <b>{dollars(jackpot)}</b>
        </div>
        <img className="kn-logo" src="/cartes/kn-titre.webp" alt={tr('Le Keno du Baron', 'The Baron’s Keno')} draggable={false} />
        <span className={`kn-solde ${gain ? 'credite' : ''}`}>
          <small>{tr('Solde', 'Balance')}</small>
          <b>{dollars(solde)}</b>
          {gain && (
            <em key={gain.id} className="kn-credit">
              +{dollars(gain.montant)}
            </em>
          )}
        </span>
      </header>

      <section className="kn-sphere-zone" aria-label={tr('Le tirage', 'The draw')}>
        <div className="kn-sphere">
          <img src="/cartes/kn-sphere2.webp" alt="" draggable={false} className={enTirage ? 'tourne' : ''} />
          {derniere !== null && coup && <Boule key={`${aff?.coup}-${sorties.length}`} n={derniere} or={coup.or[derniere]} className={`sortie ${choisis.has(derniere) ? 'bonne' : ''}`} />}
        </div>
        <div className="kn-compte">
          <span>
            <small>{tr('Bons', 'Hits')}</small>
            <b>
              {bons}/{n}
            </b>
          </span>
          <span>
            <small>{tr('Boules', 'Balls')}</small>
            <b>
              {sorties.length}/{TIRES_KENO}
            </b>
          </span>
          {coup && coup.frenesie > 1 && (
            <span className="kn-frenesie-puce">
              <small>{tr('Frénésie', 'Frenzy')}</small>
              <b>×{coup.frenesie}</b>
            </span>
          )}
        </div>
        <div className="kn-rampe" aria-label={tr('Boules tirées', 'Drawn balls')}>
          {Array.from({ length: TIRES_KENO }, (_, i) => {
            const b = sorties[i];
            return b === undefined ? <span key={i} className="kn-creux" /> : <Boule key={i} n={b} or={coup?.or[b]} className={choisis.has(b) ? 'bonne' : ''} />;
          })}
        </div>
      </section>

      <section className="kn-plateau" aria-label={tr('La grille', 'The board')}>
        <div className="kn-grille" role="group">
          {NUMEROS.map((k) => {
            const c = choisis.has(k);
            const s = sortiesSet.has(k);
            const or = s && coup?.or[k];
            return (
              <button
                key={k}
                type="button"
                className={`kn-case ${c ? 'choisie' : ''} ${s ? 'sortie' : ''} ${c && s ? 'bonne' : ''} ${or ? 'doree' : ''} ${k === derniere ? 'derniere' : ''}`}
                onClick={() => basculer(k)}
                aria-pressed={c}
                disabled={enTirage}
              >
                <span>{k}</span>
                {c && s && <img className="kn-marque" src="/cartes/kn-jeton.webp" alt="" draggable={false} />}
              </button>
            );
          })}
        </div>
      </section>

      <aside className="kn-gains" aria-label={tr('Table des gains', 'Paytable')}>
        <h2>{n ? tr(`Gains · ${n} numéro${n > 1 ? 's' : ''}`, `Pays · ${n} number${n > 1 ? 's' : ''}`) : tr('Gains', 'Pays')}</h2>
        {n ? (
          <ol>
            {table.map(([k, m]) => (
              <li key={k} className={`${coup && aff?.fini && k === bons ? 'atteint' : ''} ${coup && !aff?.fini && k === bons ? 'en-vue' : ''}`}>
                <span>
                  {k} {tr(k > 1 ? 'bons' : 'bon', k > 1 ? 'hits' : 'hit')}
                </span>
                <b>{fx(m)}</b>
              </li>
            ))}
            {n >= CHOIX_JACKPOT_KENO && (
              <li className="kn-ligne-jackpot">
                <span>{tr(`${n} bons`, `${n} hits`)}</span>
                <b>+ Jackpot</b>
              </li>
            )}
          </ol>
        ) : (
          <p>{tr('Choisis tes numéros.', 'Pick your numbers.')}</p>
        )}
        <p className="kn-astuce">{tr('Boule d’or sur un bon numéro : gain ×2, ×3 ou ×5.', 'Gold ball on a hit: win ×2, ×3 or ×5.')}</p>
      </aside>

      <footer className="kn-barre">
        <div className="kn-outils">
          <button type="button" className="kn-petit" onClick={auHasard} disabled={enTirage}>
            {tr('Au hasard', 'Quick pick')}
          </button>
          <button type="button" className="kn-petit" onClick={effacer} disabled={enTirage || !n}>
            {tr('Effacer', 'Clear')}
          </button>
          <button type="button" className={`kn-petit ${reglages.turbo ? 'actif' : ''}`} onClick={() => setReglages((x) => ({ ...x, turbo: !x.turbo }))} aria-pressed={reglages.turbo}>
            Turbo
          </button>
          <span className="kn-autos" role="radiogroup" aria-label={tr('Tirages automatiques', 'Auto draws')}>
            {AUTOS.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={autoChoisi === a} className={autoChoisi === a ? 'actif' : ''} onClick={() => setAutoChoisi(a)} disabled={auto > 0}>
                {a ? `×${a}` : '1'}
              </button>
            ))}
          </span>
        </div>
        <div className="cas-mise kn-mise" aria-label={tr('Mise', 'Bet')}>
          <button type="button" onClick={() => changerMise(-1)} disabled={enTirage || reglages.mise === MISES_KENO[0]} aria-label={tr('Baisser la mise', 'Lower the bet')}>
            −
          </button>
          <span className="cas-mise-valeur">
            <Jeton valeur={reglages.mise} />
            <span>
              <small>{tr('Mise', 'Bet')}</small>
              <strong>{dollarsCourt(reglages.mise)}</strong>
            </span>
          </span>
          <button type="button" onClick={() => changerMise(1)} disabled={enTirage || reglages.mise >= misesDuJoueur(MISES_KENO)[misesDuJoueur(MISES_KENO).length - 1]} aria-label={tr('Augmenter la mise', 'Raise the bet')}>
            +
          </button>
        </div>
        <p className={`kn-message ${aff && !enTirage && aff.res.total > 0 ? 'gagne' : ''}`} role="status">
          {message}
        </p>
        <button type="button" className={`kn-jouer ${auto > 0 ? 'stop' : ''}`} onClick={jouer} disabled={envoi || !n || (enTirage && auto === 0)}>
          <span>{auto > 0 ? tr(`Stop (${auto})`, `Stop (${auto})`) : tr('Tirer', 'Draw')}</span>
        </button>
        <ProchaineMise liste={MISES_KENO} />
      </footer>
      {erreur && <p className="cas-erreur kn-erreur">{erreur}</p>}

      {frenesie && (
        <div className="kn-annonce-frenesie" role="status">
          <b>{tr('FRÉNÉSIE !', 'FRENZY!')}</b>
          <span>{tr('5 tirages offerts, ×1 à ×5', '5 free draws, ×1 to ×5')}</span>
        </div>
      )}
      {aff?.fini && coup && coup.gain > 0 && !frenesie && (enTirage || gain) && (
        <div key={`g-${aff.coup}`} className="kn-gain-coup" role="status">
          <b>{dollars(coup.gain)}</b>
          <span>
            {fx(coup.base)}
            {coup.multOr > 1 ? ` · ${tr('or', 'gold')} ×${coup.multOr}` : ''}
            {coup.frenesie > 1 ? ` · ${tr('frénésie', 'frenzy')} ×${coup.frenesie}` : ''}
          </span>
        </div>
      )}
      {aff?.fini && !enTirage && !!gain && aff.res.jackpot > 0 && (
        <div className="kn-annonce-frenesie jackpot" role="status">
          <b>{tr('GRILLE PARFAITE !', 'PERFECT CARD!')}</b>
          <span>
            {tr('Jackpot', 'Jackpot')} : {dollars(aff.res.jackpot)}
          </span>
        </div>
      )}
      {pluie && <PluieLingots key={`pluie-${pluie.id}`} n={pluie.n} objets={['billet', 'lingot-butin', 'billet']} />}
    </div>
  );
}
