/**
 * La barre du bas des machines à sous (façon casinos en ligne) : table des gains, mise (− / + et la liste des mises),
 * gain du tour, mise max, et le gros bouton Tourner : un appui le lance, un appui long ouvre les tours automatiques ;
 * pendant les tours automatiques, il devient STOP et compte les tours restants.
 */
import { useEffect, useRef, useState } from 'react';
import { niveauPourMise } from '../../shared/profilCasino';
import { dollars, dollarsCourt, Verrou, type EtatAuto } from './casinoOutils';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './barreMachine.css';

const CHOIX_AUTO = [10, 25, 50, 100, Infinity];
const APPUI_LONG_MS = 550;

export function BarreMachine({
  mise,
  mises,
  verrouillees = [],
  setMise,
  solde,
  occupe,
  gain,
  auto,
  onAuto,
  onStop,
  onTourner,
  onGains,
  info,
  large = false,
  portrait = false,
  son = true,
  onSon,
  turbo = false,
  onTurbo,
  imageTourner = '/cartes/cf-bouton-tourner.webp',
}: {
  mise: number;
  mises: number[];
  /** Les mises encore verrouillées (montrées grisées, avec leur cadenas et leur niveau). */
  verrouillees?: number[];
  setMise: (m: number) => void;
  solde: number;
  occupe: boolean;
  /** Le gain du dernier tour (null : rien à montrer). */
  gain: number | null;
  auto: EtatAuto;
  onAuto: (n: number) => void;
  onStop: () => void;
  onTourner: () => void;
  onGains: () => void;
  /** Une plaque de plus (relances, tours gratuits…). */
  info?: { titre: string; valeur: string } | null;
  /** Ordinateur : la console d'un bord à l'autre de l'écran (règles, son, turbo, mise, MISE MAX, le gros bouton rond,
   * AUTO, gain, table des gains). */
  large?: boolean;
  /** La même console sur deux rangs, pour le téléphone en portrait. */
  portrait?: boolean;
  son?: boolean;
  onSon?: () => void;
  turbo?: boolean;
  onTurbo?: () => void;
  /** L'image du gros bouton Tourner de la console large (chaque machine peut avoir le sien). */
  imageTourner?: string;
}) {
  const [menu, setMenu] = useState<'auto' | 'mises' | null>(null);
  const appui = useRef<number | null>(null);
  const long = useRef(false);
  useEffect(() => () => void (appui.current && window.clearTimeout(appui.current)), []);
  const i = mises.indexOf(mise);
  const peutJouer = !occupe && mise <= solde;
  const changer = (m: number) => {
    jouerEffet('jeton');
    setMise(m);
  };
  const max = [...mises].reverse().find((m) => m <= solde) ?? mises[0];
  const restants = auto.restants === Infinity ? '∞' : String(Math.max(0, auto.restants));

  const debutAppui = () => {
    long.current = false;
    if (auto.actif) return;
    appui.current = window.setTimeout(() => {
      long.current = true;
      jouerEffet('clic');
      setMenu('auto');
    }, APPUI_LONG_MS);
  };
  const finAppui = () => {
    if (appui.current) window.clearTimeout(appui.current);
    appui.current = null;
  };
  const clic = () => {
    if (long.current) return void (long.current = false);
    if (auto.actif) return onStop();
    setMenu(null);
    if (peutJouer) onTourner();
  };

  const menuAuto = menu === 'auto' && (
    <div className="bm-menu bm-menu-auto" role="menu" aria-label={tr('Tours automatiques', 'Auto spins')}>
      <small>{tr('Tours automatiques', 'Auto spins')}</small>
      {CHOIX_AUTO.map((n) => (
        <button
          key={n}
          type="button"
          role="menuitem"
          disabled={mise > solde}
          onClick={() => {
            jouerEffet('jeton');
            setMenu(null);
            onAuto(n);
          }}
        >
          {n === Infinity ? '∞' : n}
        </button>
      ))}
    </div>
  );
  const menuMises = menu === 'mises' && (
    <div className="bm-menu bm-menu-mises" role="menu" aria-label={tr('Choisir la mise', 'Choose the bet')}>
      {mises.map((m) => (
        <button
          key={m}
          type="button"
          role="menuitem"
          className={m === mise ? 'choisie' : ''}
          disabled={m > solde}
          onClick={() => {
            changer(m);
            setMenu(null);
          }}
        >
          {dollarsCourt(m)}
        </button>
      ))}
      {verrouillees.map((m) => (
        <button key={m} type="button" role="menuitem" className="verrouille" disabled aria-label={tr(`${dollars(m)} : niveau ${niveauPourMise(m)}`, `${dollars(m)}: level ${niveauPourMise(m)}`)}>
          {dollarsCourt(m)}
          <Verrou mise={m} />
        </button>
      ))}
    </div>
  );
  const voile = menu && <div className="bm-voile" onClick={() => setMenu(null)} aria-hidden="true" />;
  const gainAffiche = info ? info.valeur : gain ? `+${dollarsCourt(gain)}` : '—';

  if (large)
    return (
      <div className={`bm-large ${portrait ? 'portrait' : ''}`} role="group" aria-label={tr('Commandes de la machine', 'Machine controls')}>
        <div className="bm-l-cote">
          <button type="button" className="bm-rond info" onClick={onGains} aria-label={tr('Règles et table des gains', 'Rules and pay table')}>
            <IconeRonde nom="info" />
          </button>
          <button type="button" className={`bm-rond son ${son ? '' : 'eteint'}`} onClick={onSon} aria-pressed={!son} aria-label={son ? tr('Couper le son', 'Mute') : tr('Remettre le son', 'Unmute')}>
            <IconeRonde nom={son ? 'son' : 'muet'} />
          </button>
          <button type="button" className={`bm-rond turbo ${turbo ? 'actif' : ''}`} onClick={onTurbo} aria-pressed={turbo} aria-label={tr('Turbo : rouleaux plus rapides', 'Turbo: faster reels')}>
            <IconeRonde nom="turbo" />
          </button>
        </div>
        <div className="bm-l-mise">
          <button type="button" className="bm-l-pas" onClick={() => changer(mises[Math.max(0, i - 1)])} disabled={occupe || auto.actif || i <= 0} aria-label={tr('Baisser la mise', 'Lower the bet')}>
            <img src="/cartes/bm-moins.webp" alt="" draggable={false} />
          </button>
          <button type="button" className="bm-l-plaque" onClick={() => setMenu((m) => (m === 'mises' ? null : 'mises'))} disabled={occupe || auto.actif} aria-label={tr(`Mise : ${dollars(mise)}. Choisir la mise`, `Bet: ${dollars(mise)}. Choose the bet`)}>
            <small>{tr('Mise', 'Bet')}</small>
            <b>{dollarsCourt(mise)}</b>
          </button>
          <button type="button" className="bm-l-pas" onClick={() => changer(mises[Math.min(mises.length - 1, i + 1)])} disabled={occupe || auto.actif || i >= mises.length - 1} aria-label={tr('Monter la mise', 'Raise the bet')}>
            <img src="/cartes/bm-plus.webp" alt="" draggable={false} />
          </button>
        </div>
        <div className="bm-l-centre">
          <button type="button" className="bm-l-pilule" onClick={() => changer(max)} disabled={occupe || auto.actif || mise === max}>
            {tr('Mise max', 'Max bet')}
          </button>
          <button
            type="button"
            className={`bm-l-tourner ${auto.actif ? 'stop' : ''} ${occupe && !auto.actif ? 'tourne' : ''}`}
            onPointerDown={debutAppui}
            onPointerUp={finAppui}
            onPointerLeave={finAppui}
            onContextMenu={(e) => e.preventDefault()}
            onClick={clic}
            disabled={!auto.actif && !peutJouer && !occupe}
            aria-label={auto.actif ? tr('Arrêter les tours automatiques', 'Stop auto spins') : tr('Tourner', 'Spin')}
          >
            <img src={auto.actif ? '/cartes/cf-bouton-stop.webp' : imageTourner} alt="" draggable={false} />
            {auto.actif && <small>{restants}</small>}
          </button>
          <button type="button" className={`bm-l-pilule ${auto.actif ? 'actif' : ''}`} onClick={() => (auto.actif ? onStop() : setMenu((m) => (m === 'auto' ? null : 'auto')))} disabled={!auto.actif && mise > solde}>
            {auto.actif ? tr('Stop', 'Stop') : tr('Auto', 'Auto')}
          </button>
          {menuAuto}
        </div>
        <div className="bm-l-plaque gain" aria-live="polite">
          <small>{info ? info.titre : tr('Gain', 'Win')}</small>
          <b key={gain ?? 0} className={gain ? 'gagne' : ''}>{gainAffiche}</b>
        </div>
        <div className="bm-l-cote droite">
          <button type="button" className="bm-rond pieces" onClick={onGains} aria-label={tr('Table des gains', 'Pay table')}>
            <IconeRonde nom="pieces" />
          </button>
        </div>
        {menuMises}
        {voile}
      </div>
    );

  return (
    <div className="bm-barre" role="group" aria-label={tr('Commandes de la machine', 'Machine controls')}>
      <div className="bm-mise">
        <button type="button" className="bm-pas moins" onClick={() => changer(mises[Math.max(0, i - 1)])} disabled={occupe || auto.actif || i <= 0} aria-label={tr('Baisser la mise', 'Lower the bet')}>
          <img src="/cartes/bm-moins.webp" alt="" draggable={false} />
        </button>
        <button type="button" className="bm-plaque bm-plaque-mise" onClick={() => setMenu((m) => (m === 'mises' ? null : 'mises'))} disabled={occupe || auto.actif} aria-label={tr(`Mise : ${dollars(mise)}. Choisir la mise`, `Bet: ${dollars(mise)}. Choose the bet`)}>
          <small>{tr('Mise', 'Bet')}</small>
          <b>{dollarsCourt(mise)}</b>
        </button>
        <button type="button" className="bm-pas plus" onClick={() => changer(mises[Math.min(mises.length - 1, i + 1)])} disabled={occupe || auto.actif || i >= mises.length - 1} aria-label={tr('Monter la mise', 'Raise the bet')}>
          <img src="/cartes/bm-plus.webp" alt="" draggable={false} />
        </button>
      </div>

      <div className="bm-plaque bm-plaque-gain" aria-live="polite">
        <small>{info ? info.titre : tr('Gain', 'Win')}</small>
        <b key={gain ?? 0} className={gain ? 'gagne' : ''}>{gainAffiche}</b>
      </div>

      {/* La console : la table des gains, la mise max, et le gros bouton Tourner. */}
      <div className="bm-console">
        <button type="button" className="bm-gains" onClick={onGains} aria-label={tr('Table des gains', 'Pay table')}>
          <img src="/cartes/bm-gains.webp" alt="" draggable={false} />
        </button>

        <button type="button" className="bm-max" onClick={() => changer(max)} disabled={occupe || auto.actif || mise === max} aria-label={tr('Mise maximale', 'Max bet')}>
          <span>{tr('Mise max', 'Max bet')}</span>
        </button>

        <div className="bm-tourner-zone">
          <button
            type="button"
            className={`bm-tourner ${auto.actif ? 'stop' : ''} ${occupe && !auto.actif ? 'tourne' : ''}`}
            onPointerDown={debutAppui}
            onPointerUp={finAppui}
            onPointerLeave={finAppui}
            onContextMenu={(e) => e.preventDefault()}
            onClick={clic}
            disabled={!auto.actif && !peutJouer && !occupe}
            aria-label={auto.actif ? tr('Arrêter les tours automatiques', 'Stop auto spins') : tr('Tourner (appui long : tours automatiques)', 'Spin (hold: auto spins)')}
          >
            {auto.actif ? (
              <>
                <b>STOP</b>
                <small>{tr(`Auto (${restants})`, `Auto (${restants})`)}</small>
              </>
            ) : (
              <>
                <b>{tr('Tourner', 'Spin')}</b>
                <small>{tr('appui long : auto', 'hold: auto')}</small>
              </>
            )}
          </button>
          {menuAuto}
        </div>
      </div>

      {menuMises}
      {voile}
    </div>
  );
}

/** Les pictogrammes des boutons ronds de la console (or sur bordeaux). */
function IconeRonde({ nom }: { nom: 'info' | 'son' | 'muet' | 'turbo' | 'pieces' }) {
  const traits = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {nom === 'info' && (
        <>
          <circle cx="16" cy="9" r="2.4" fill="currentColor" />
          <path d="M13 14h4v10M12.5 24h8" {...traits} strokeWidth={3} />
        </>
      )}
      {(nom === 'son' || nom === 'muet') && (
        <>
          <path d="M6 13h5l7-6v18l-7-6H6z" fill="currentColor" />
          {nom === 'son' ? <path d="M22 11.5a6 6 0 0 1 0 9M25 8a11 11 0 0 1 0 16" {...traits} /> : <path d="M22 12l7 8M29 12l-7 8" {...traits} />}
        </>
      )}
      {nom === 'turbo' && <path d="M18 3L7 18h8l-2 11 12-16h-8z" fill="currentColor" />}
      {nom === 'pieces' && (
        <>
          <ellipse cx="16" cy="9" rx="9" ry="3.4" fill="currentColor" />
          <path d="M7 9v4c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4V9M7 15v4c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4v-4M7 21v3.5c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4V21" {...traits} strokeWidth={2} />
        </>
      )}
    </svg>
  );
}
