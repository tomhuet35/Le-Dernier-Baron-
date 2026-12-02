/**
 * La barre du bas des machines à sous (façon casinos en ligne) : table des gains, mise (− / + et la liste des mises),
 * gain du tour, mise max, et le gros bouton Tourner : un appui le lance, un appui long ouvre les tours automatiques ;
 * pendant les tours automatiques, il devient STOP et compte les tours restants.
 */
import { useEffect, useRef, useState } from 'react';
import { dollars, dollarsCourt, type EtatAuto } from './casinoOutils';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './barreMachine.css';

const CHOIX_AUTO = [10, 25, 50, 100, Infinity];
const APPUI_LONG_MS = 550;

export function BarreMachine({
  mise,
  mises,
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
}: {
  mise: number;
  mises: number[];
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
        <b key={gain ?? 0} className={gain ? 'gagne' : ''}>{info ? info.valeur : gain ? `+${dollarsCourt(gain)}` : '—'}</b>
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
          {menu === 'auto' && (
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
          )}
        </div>
      </div>

      {menu === 'mises' && (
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
        </div>
      )}
      {menu && <div className="bm-voile" onClick={() => setMenu(null)} aria-hidden="true" />}
    </div>
  );
}
