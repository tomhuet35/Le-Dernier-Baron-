/**
 * Les tournois éclair (shared/tournoi.ts), côté téléphone : un onglet discret au bord droit de l'écran (le rang et le
 * temps restant), qui s'ouvre en tiroir sur le classement en direct. Le joueur peut faire glisser l'onglet le long du
 * bord, ou le replier en simple liseré. À la fin d'un tournoi, un podium s'affiche seulement si le joueur y monte.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { LigneTournoi, RegleTournoi, VueTournoi } from '../../shared/tournoi';
import { dollars } from './casinoOutils';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './tournoi.css';

const REGLES: Record<RegleTournoi, { nom: [string, string]; aide: [string, string] }> = {
  multi: { nom: ['Multiplicateur', 'Multiplier'], aide: ['Tes 5 meilleurs coups, en multiples de la mise (×500 au plus par coup).', 'Your 5 best hits, in multiples of the bet (×500 max per hit).'] },
  bonus: { nom: ['Chasseur de gros coups', 'Big Hit Hunter'], aide: ['Le plus de coups à ×20 la mise ou plus.', 'The most hits at ×20 the bet or more.'] },
  serie: { nom: ['La Série', 'The Streak'], aide: ['La plus longue série de coups gagnants d’affilée.', 'The longest streak of winning hits in a row.'] },
  unique: { nom: ['Coup unique', 'One Big Hit'], aide: ['Ton plus gros coup, en multiples de la mise (×1 000 au plus).', 'Your biggest hit, in multiples of the bet (×1,000 max).'] },
};

export function scoreTexte(regle: RegleTournoi, score: number): string {
  if (regle === 'bonus') return tr(`${score} gros coup${score > 1 ? 's' : ''}`, `${score} big hit${score > 1 ? 's' : ''}`);
  if (regle === 'serie') return tr(`${score} d’affilée`, `${score} in a row`);
  return `×${score.toLocaleString(undefined, { maximumFractionDigits: 1 })}`;
}

const rangTexte = (r: number) => tr(r === 1 ? '1er' : `${r}e`, r === 1 ? '1st' : r === 2 ? '2nd' : r === 3 ? '3rd' : `${r}th`);
const minutes = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const lire = (cle: string) => {
  try {
    return window.localStorage.getItem(cle);
  } catch {
    return null;
  }
};
const ecrire = (cle: string, valeur: string) => {
  try {
    window.localStorage.setItem(cle, valeur);
  } catch {
    /* stockage indisponible : réglage gardé le temps de la visite */
  }
};

/**
 * Le lien avec la barre des machines : sur ordinateur, son bouton rond « tournoi » (à la place de la pièce) ouvre le
 * tiroir et montre le rang ; tant qu'il est à l'écran, l'onglet du bord droit se retire.
 */
const lienBarre = { rang: null as number | null, ouvrir: null as (() => void) | null, boutons: 0, abonnes: new Set<() => void>() };
const prevenir = () => lienBarre.abonnes.forEach((f) => f());
const abonner = (f: () => void) => {
  lienBarre.abonnes.add(f);
  return () => void lienBarre.abonnes.delete(f);
};
/** Une valeur du lien, relue à chaque changement. */
function useLien<T>(lire: () => T): T {
  const [x, setX] = useState(lire);
  useEffect(() => abonner(() => setX(lire)), [lire]);
  return x;
}
const lireRang = () => lienBarre.rang;
const lireBoutons = () => lienBarre.boutons;

/** Le bouton rond du tournoi, pour la barre des machines (emblème + rang). */
export function BoutonTournoiBarre({ className }: { className: string }) {
  const rang = useLien(lireRang);
  useEffect(() => {
    lienBarre.boutons++;
    prevenir();
    return () => {
      lienBarre.boutons--;
      prevenir();
    };
  }, []);
  return (
    <button type="button" className={`${className} tn-barre-bouton`} onClick={() => lienBarre.ouvrir?.()} aria-label={tr('Tournoi éclair : classement', 'Flash tournament: leaderboard')}>
      <img src="/cartes/tn-embleme.webp" alt="" draggable={false} />
      {rang !== null && <b>{rangTexte(rang)}</b>}
    </button>
  );
}

export function TiroirTournoi({ v }: { v: VueTournoi }) {
  const [ouvert, setOuvert] = useState(false);
  const boutonsBarre = useLien(lireBoutons);
  useEffect(() => {
    lienBarre.ouvrir = () => setOuvert(true);
    return () => {
      lienBarre.ouvrir = null;
    };
  }, []);
  useEffect(() => {
    lienBarre.rang = v.moi?.rang ?? null;
    prevenir();
  }, [v.moi?.rang]);
  const [replie, setReplie] = useState(() => lire('tournoi-replie') === '1');
  const [hauteur, setHauteur] = useState(() => Math.min(85, Math.max(15, Number(lire('tournoi-hauteur')) || 42)));
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [podium, setPodium] = useState<VueTournoi['dernier']>(null);
  const [eclat, setEclat] = useState(false);
  const vu = useRef<number | null>(null);
  const rangAvant = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Un tournoi fini où je monte sur le podium : l'écran du podium (une fois par tournoi).
  useEffect(() => {
    const d = v.dernier;
    if (!d) return;
    if (vu.current === null) {
      vu.current = d.index;
      return;
    }
    if (d.index === vu.current) return;
    vu.current = d.index;
    if (d.rang !== null && d.rang <= 3) {
      setPodium(d);
      jouerEffet(d.gain > 0 ? 'bw_jackpot' : 'casino_annonce');
    }
  }, [v.dernier]);

  // Je prends la tête : l'onglet brille un instant.
  useEffect(() => {
    const r = v.moi?.rang ?? null;
    if (r === 1 && rangAvant.current !== null && rangAvant.current !== 1) {
      setEclat(true);
      jouerEffet('casino_annonce');
      window.setTimeout(() => setEclat(false), 2400);
    }
    rangAvant.current = r;
  }, [v.moi?.rang, v.index]);

  const reste = v.fin - maintenant;
  const fin = reste < 60_000;
  const regle = REGLES[v.regle];

  // L'onglet : un toucher l'ouvre ; un glissé le déplace le long du bord.
  const glisse = useRef<{ y: number; h: number; bouge: boolean } | null>(null);
  const appui = (e: PointerEvent<HTMLButtonElement>) => {
    glisse.current = { y: e.clientY, h: hauteur, bouge: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const deplace = (e: PointerEvent<HTMLButtonElement>) => {
    const g = glisse.current;
    if (!g) return;
    const dy = e.clientY - g.y;
    if (Math.abs(dy) > 6) g.bouge = true;
    if (g.bouge) setHauteur(Math.min(85, Math.max(15, g.h + (dy / window.innerHeight) * 100)));
  };
  const relache = () => {
    const g = glisse.current;
    glisse.current = null;
    if (!g) return;
    if (g.bouge) ecrire('tournoi-hauteur', String(Math.round(hauteur)));
    else setOuvert(true);
  };
  const replier = (oui: boolean) => {
    setReplie(oui);
    ecrire('tournoi-replie', oui ? '1' : '0');
  };

  return (
    <>
      {boutonsBarre === 0 && <button
        type="button"
        className={`tn-onglet ${replie ? 'replie' : ''} ${fin ? 'fin' : ''} ${eclat ? 'eclat' : ''} ${v.grand ? 'grand' : ''}`}
        style={{ top: `${hauteur}%` }}
        onPointerDown={appui}
        onPointerMove={deplace}
        onPointerUp={relache}
        onPointerCancel={() => (glisse.current = null)}
        aria-label={tr('Tournoi éclair : ouvrir le classement', 'Flash tournament: open the leaderboard')}
      >
        <img src="/cartes/tn-embleme.webp" alt="" draggable={false} />
        {!replie && (
          <>
            <b>{v.moi ? rangTexte(v.moi.rang) : '—'}</b>
            <small>{minutes(reste)}</small>
          </>
        )}
      </button>}

      {ouvert && (
        <div className="tn-voile" onClick={() => setOuvert(false)}>
          <aside className={`tn-tiroir ${v.grand ? 'grand' : ''}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={tr('Tournoi éclair', 'Flash tournament')}>
            <header className="tn-tete">
              <img className="tn-tete-embleme" src="/cartes/tn-embleme.webp" alt="" />
              <div>
                <h2>{v.grand ? tr('Grand Tournoi', 'Grand Tournament') : tr('Tournoi éclair', 'Flash tournament')}</h2>
                <p className={`tn-chrono ${fin ? 'fin' : ''}`}>{tr(`Fin dans ${minutes(reste)}`, `Ends in ${minutes(reste)}`)}</p>
              </div>
              <button type="button" className="tn-fermer" onClick={() => setOuvert(false)} aria-label={tr('Fermer', 'Close')}>
                ✕
              </button>
            </header>

            <div className="tn-regle">
              <img src={`/cartes/tn-regle-${v.regle}.webp`} alt="" />
              <div>
                <strong>{tr(...regle.nom)}</strong>
                <small>{tr(...regle.aide)}</small>
              </div>
            </div>

            <div className="tn-cagnotte">
              <span>{tr('Cagnotte', 'Prize pool')}</span>
              <b>
                <img src="/cartes/butin-billet.webp" alt="" />
                {dollars(v.cagnotte)}
              </b>
              <small>{tr('60 % · 25 % · 15 % + 10 rubis au podium', '60% · 25% · 15% + 10 rubies for the podium')}</small>
            </div>

            <ol className="tn-liste">
              {v.top.map((l) => (
                <Ligne key={`${l.rang}-${l.nom}`} l={l} regle={v.regle} />
              ))}
              {v.moi && v.moi.rang > 10 && (
                <>
                  <li className="tn-ecart" aria-hidden="true">
                    ⋯
                  </li>
                  <Ligne l={v.moi} regle={v.regle} />
                </>
              )}
            </ol>
            {!v.moi && <p className="tn-vide">{tr('Joue à n’importe quel jeu pour entrer dans le classement.', 'Play any game to join the leaderboard.')}</p>}

            <footer className="tn-pied">
              <span>
                {tr('Ensuite', 'Next')} : <img src={`/cartes/tn-regle-${v.suivant.regle}.webp`} alt="" /> {tr(...REGLES[v.suivant.regle].nom)}
                {v.suivant.grand ? tr(' · Grand Tournoi', ' · Grand Tournament') : ''}
              </span>
              <label>
                <input type="checkbox" checked={replie} onChange={(e) => replier(e.target.checked)} /> {tr('Onglet discret', 'Minimal tab')}
              </label>
            </footer>
          </aside>
        </div>
      )}

      {podium && podium.rang !== null && (
        <div className="tn-podium-voile" onClick={() => setPodium(null)} role="dialog" aria-label={tr('Podium du tournoi', 'Tournament podium')}>
          <div className="tn-podium">
            <img className="tn-podium-medaille" src={`/cartes/tn-medaille-${podium.rang === 1 ? 'or' : podium.rang === 2 ? 'argent' : 'bronze'}.webp`} alt="" />
            <h2>{podium.rang === 1 ? tr('Victoire !', 'Victory!') : tr(`${rangTexte(podium.rang)} place !`, `${rangTexte(podium.rang)} place!`)}</h2>
            {podium.rang === 1 && <p className="tn-titre">{tr('Roi du quart d’heure', 'King of the quarter hour')}</p>}
            <div className="tn-podium-scene">
              <img src="/cartes/tn-podium.webp" alt="" />
              {podium.podium.map((l) => (
                <span key={l.rang} className={`tn-podium-place p${l.rang}`}>
                  <img src={`/cartes/avatar-${l.avatar}.webp`} alt="" />
                  <small>{l.nom}</small>
                </span>
              ))}
            </div>
            {podium.gain > 0 ? (
              <p className="tn-podium-gain">
                <span className="tn-gain-dollars">
                  <img src="/cartes/butin-billet.webp" alt="" />+{dollars(podium.gain)}
                </span>
                {podium.rubis > 0 && (
                  <span className="tn-gain-rubis">
                    <img src="/cartes/rubis-icone.webp" alt={tr('rubis', 'rubies')} />+{podium.rubis}
                  </span>
                )}
              </p>
            ) : (
              <p className="tn-podium-note">{tr('Limite de 5 podiums payés par jour atteinte.', 'Daily limit of 5 paid podiums reached.')}</p>
            )}
            <button type="button" className="principal" onClick={() => setPodium(null)}>
              {tr('Continuer', 'Continue')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Ligne({ l, regle }: { l: LigneTournoi; regle: RegleTournoi }) {
  return (
    <li className={`tn-ligne ${l.moi ? 'moi' : ''}`}>
      <span className="tn-rang">{l.rang <= 3 ? <img src={`/cartes/tn-medaille-${l.rang === 1 ? 'or' : l.rang === 2 ? 'argent' : 'bronze'}.webp`} alt={String(l.rang)} /> : l.rang}</span>
      <img className="tn-avatar" src={`/cartes/avatar-${l.avatar}.webp`} alt="" />
      <span className="tn-nom">
        {l.nom}
        {l.moi && <em> ({tr('toi', 'you')})</em>}
      </span>
      <b className="tn-score">{scoreTexte(regle, l.score)}</b>
    </li>
  );
}
