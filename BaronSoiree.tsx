/**
 * Le mode « Baron Soirée » à la table : qui boit, qui distribue, et la pause pour boire entre deux nuits. La partie
 * elle-même ne change pas : tout ceci se pose par-dessus.
 *
 * - En haut à gauche, le badge de la soirée (mes gorgées à boire cette nuit) ; un toucher ouvre le tableau de la table
 *   et le choix « je passe aux gages ».
 * - Quand j'ai des gorgées à distribuer (annonce réussie) : je touche les joueurs à faire boire, une gorgée par toucher.
 * - Au début de chaque nuit, la pause pour boire : ce que chacun boit, et une barre qui se remplit (la partie attend).
 * - Les annonces passent en petits bandeaux ; la fin de partie en plein écran.
 * - L'accord 18 ans et plus est demandé une fois par salon.
 */
import { useEffect, useRef, useState } from 'react';
import { NOMS_NIVEAUX_SOIREE, type AnnonceSoiree, type VueSoiree } from '../../shared/soiree';
import type { VueSalon } from '../../shared/types';
import type { Appel } from './App';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './baronSoiree.css';

const CLE_ACCORD = 'ldb-soiree-accord';

function lireAccord(code: string) {
  try {
    return localStorage.getItem(CLE_ACCORD) === code;
  } catch {
    return false;
  }
}

/** L'accord demandé en entrant dans une partie Baron Soirée (18+, modération ; ou les gages). */
function Accord({ code, soiree, onAccord, onGages }: { code: string; soiree: VueSoiree; onAccord: () => void; onGages: () => void }) {
  const garder = () => {
    try {
      localStorage.setItem(CLE_ACCORD, code);
    } catch {
      /* pas gardé */
    }
  };
  return (
    <div className="bs-voile" role="dialog" aria-modal="true" aria-label="Baron Soirée">
      <div className="bs-accord">
        <span className="bs-accord-titre">Baron Soirée</span>
        <strong>{tr(...NOMS_NIVEAUX_SOIREE[soiree.niveau])}</strong>
        {soiree.sansAlcool ? (
          <p>{tr('Partie sans alcool : chaque gorgée devient un gage.', 'Alcohol-free game: every sip becomes a forfeit.')}</p>
        ) : (
          <p>
            {tr(
              'Cette partie fait boire des gorgées. Réservé aux 18 ans et plus. Bois avec modération, garde de l’eau à portée de main et ne prends jamais le volant après.',
              'This game makes players drink sips. For ages 18 and over only. Drink responsibly, keep water at hand and never drive afterwards.',
            )}
          </p>
        )}
        <div className="bs-accord-boutons">
          <button
            type="button"
            className="bs-bouton or"
            onClick={() => {
              garder();
              onAccord();
            }}
          >
            {soiree.sansAlcool ? tr('C’est parti', 'Let’s go') : tr('J’ai 18 ans ou plus', 'I’m 18 or older')}
          </button>
          {!soiree.sansAlcool && (
            <button
              type="button"
              className="bs-bouton"
              onClick={() => {
                garder();
                onGages();
              }}
            >
              {tr('Je joue sans alcool (gages)', 'I play alcohol-free (forfeits)')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function BaronSoiree({ salon, appel, spectateur }: { salon: VueSalon; appel: Appel; spectateur: boolean }) {
  const soiree = salon.soiree as VueSoiree;
  const moi = salon.moi;
  const nom = (id: string) => (id === moi && !spectateur ? tr('Toi', 'You') : (salon.joueurs.find((j) => j.id === id)?.nom ?? '?'));
  const avatar = (id: string) => salon.joueurs.find((j) => j.id === id)?.avatar ?? 1;
  const [accord, setAccord] = useState(() => spectateur || lireAccord(salon.code));
  const [ouvert, setOuvert] = useState(false);
  const [grande, setGrande] = useState<AnnonceSoiree | null>(null);
  const [bandeaux, setBandeaux] = useState<AnnonceSoiree[]>([]);
  const vu = useRef<number>(Math.max(0, ...soiree.annonces.map((a) => a.n)));
  const moiS = soiree.joueurs[moi];

  // Les nouvelles annonces : les grandes en plein écran, les autres en bandeaux (4 s).
  useEffect(() => {
    const nouvelles = soiree.annonces.filter((a) => a.n > vu.current);
    if (!nouvelles.length) return;
    vu.current = Math.max(...nouvelles.map((a) => a.n));
    const g = nouvelles.filter((a) => a.grande).at(-1);
    if (g) {
      setGrande(g);
      jouerEffet('evenement');
    }
    const petites = nouvelles.filter((a) => !a.grande && a.type !== 'nuit');
    if (petites.length) {
      setBandeaux((b) => [...b, ...petites].slice(-4));
      if (petites.some((a) => a.joueurs?.includes(moi) && a.type === 'boit')) jouerEffet('fc_trinque');
      for (const a of petites) window.setTimeout(() => setBandeaux((b) => b.filter((x) => x.n !== a.n)), a.gage && a.joueurs?.includes(moi) ? 9000 : 4500);
    }
  }, [soiree.annonces, moi]);
  useEffect(() => {
    if (!grande) return;
    const t = window.setTimeout(() => setGrande(null), 3800);
    return () => window.clearTimeout(t);
  }, [grande]);

  // La pause pour boire : la barre se remplit (rafraîchie ici chaque 200 ms).
  const [, setTic] = useState(0);
  const finBoire = useRef<number | null>(null);
  const [boireFerme, setBoireFerme] = useState<number | null>(null);
  useEffect(() => {
    finBoire.current = soiree.boire ? Date.now() + soiree.boire.finDans : null;
    if (!soiree.boire || soiree.boire.finDans <= 0) return;
    jouerEffet('fc_trinque');
    const t = window.setInterval(() => setTic((x) => x + 1), 200);
    return () => window.clearInterval(t);
  }, [soiree.boire?.nuit, soiree.boire?.derniere]);
  const resteBoire = finBoire.current ? Math.max(0, finBoire.current - Date.now()) : 0;
  const pauseVisible = !!soiree.boire && boireFerme !== soiree.boire.nuit + (soiree.boire.derniere ? 100 : 0) && (resteBoire > 0 || !!soiree.boire.derniere);

  const distribuer = async (cible: string) => {
    jouerEffet('jeton');
    await appel('soiree_distribuer', { cible });
  };
  const passerAuxGages = (actif: boolean) => void appel('soiree_sans_alcool', { actif });

  const gages = (n: number) => tr(`${n} gage${n > 1 ? 's' : ''}`, `${n} forfeit${n > 1 ? 's' : ''}`);
  const unite = (n: number) => (soiree.sansAlcool ? tr(`${n} gage${n > 1 ? 's' : ''}`, `${n} forfeit${n > 1 ? 's' : ''}`) : tr(`${n} gorgée${n > 1 ? 's' : ''}`, `${n} sip${n > 1 ? 's' : ''}`));
  const autres = salon.joueurs.filter((j) => j.id !== moi);
  const classement = [...salon.joueurs].sort((a, b) => (soiree.joueurs[b.id]?.bu ?? 0) + (soiree.joueurs[b.id]?.gages ?? 0) - ((soiree.joueurs[a.id]?.bu ?? 0) + (soiree.joueurs[a.id]?.gages ?? 0)));
  const finie = salon.partie?.phase === 'FIN_DE_PARTIE';
  const roi = [...salon.joueurs].sort((a, b) => (soiree.joueurs[b.id]?.donne ?? 0) - (soiree.joueurs[a.id]?.donne ?? 0))[0];

  if (!accord)
    return (
      <Accord
        code={salon.code}
        soiree={soiree}
        onAccord={() => setAccord(true)}
        onGages={() => {
          passerAuxGages(true);
          setAccord(true);
        }}
      />
    );

  return (
    <>
      {/* Le badge de la soirée. */}
      <button type="button" className={`bs-badge ${moiS?.aDistribuer ? 'a-distribuer' : ''}`} onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert}>
        <img src="/cartes/objet-champagne.webp" alt="" draggable={false} />
        <span>
          <small>Baron Soirée</small>
          {!spectateur && moiS ? (
            <b>
              {soiree.sansAlcool || moiS.sansAlcool ? tr(`Cette nuit : ${gages(moiS.gagesNuit)}`, `Tonight: ${gages(moiS.gagesNuit)}`) : tr(`Cette nuit : ${moiS.aBoire} 🥃${moiS.gagesNuit ? ` · ${gages(moiS.gagesNuit)}` : ''}`, `Tonight: ${moiS.aBoire} 🥃${moiS.gagesNuit ? ` · ${gages(moiS.gagesNuit)}` : ''}`)}
            </b>
          ) : (
            <b>{tr(...NOMS_NIVEAUX_SOIREE[soiree.niveau])}</b>
          )}
        </span>
      </button>

      {ouvert && (
        <div className="bs-tableau" role="dialog" aria-label={tr('La soirée de la table', 'The table’s party')}>
          <header>
            <strong>Baron Soirée · {tr(...NOMS_NIVEAUX_SOIREE[soiree.niveau])}</strong>
            <button type="button" className="bs-fermer" onClick={() => setOuvert(false)} aria-label={tr('Fermer', 'Close')}>
              ×
            </button>
          </header>
          <ol>
            {classement.map((j) => {
              const x = soiree.joueurs[j.id];
              return (
                <li key={j.id} className={j.id === moi ? 'moi' : ''}>
                  <img src={`/cartes/avatar-${j.avatar}.webp`} alt="" draggable={false} />
                  <span className="bs-nom">{nom(j.id)}</span>
                  <span className="bs-compte">
                    {!soiree.sansAlcool && <b>{tr(`${x?.aBoire ?? 0} 🥃 cette nuit`, `${x?.aBoire ?? 0} 🥃 tonight`)}</b>}
                    {(x?.gagesNuit ?? 0) > 0 && <em>{gages(x!.gagesNuit)}</em>}
                    <small>{tr(`partie : ${x?.bu ?? 0} bues · ${x?.donne ?? 0} données`, `game: ${x?.bu ?? 0} drunk · ${x?.donne ?? 0} given`)}</small>
                  </span>
                </li>
              );
            })}
          </ol>
          {!spectateur && !soiree.sansAlcool && moiS && (
            <label className="bs-gages">
              <input type="checkbox" checked={moiS.sansAlcool} onChange={(e) => passerAuxGages(e.target.checked)} />
              <span>{tr('Je passe aux gages (plus d’alcool pour moi)', 'Switch me to forfeits (no more alcohol for me)')}</span>
            </label>
          )}
          <p className="bs-regles">
            {tr(
              'Fin de nuit : annonce réussie, tu distribues autant de gorgées que de plis annoncés ; ratée, tu ne distribues rien et tu bois l’écart. Annonce zéro : le numéro de la nuit, à distribuer si réussie, à boire si ratée. Le plus gros écart de la nuit reçoit un gage (refusable : 2 gorgées). On boit au début de la nuit suivante, puis les compteurs repartent de zéro.',
              'End of night: bid made, you hand out as many sips as your bid; missed, you hand out nothing and drink the difference. Zero bid: the night’s number, handed out if made, drunk if missed. The biggest miss of the night gets a forfeit (refusable: 2 sips). Everyone drinks at the start of the next night, then the counters reset.',
            )}
          </p>
          <p className="bs-moderation">{tr(`18+ · Plafond ${soiree.plafond} gorgées, puis des gages · Bois avec modération`, `18+ · Cap ${soiree.plafond} sips, then forfeits · Drink responsibly`)}</p>
        </div>
      )}

      {/* Mes gorgées à distribuer. */}
      {!spectateur && moiS && moiS.aDistribuer > 0 && (
        <div className="bs-distribuer" role="group" aria-label={tr('Distribuer', 'Hand out')}>
          <strong>{tr(`Tu distribues ${unite(moiS.aDistribuer)}`, `You hand out ${unite(moiS.aDistribuer)}`)}</strong>
          <small>{tr('Touche un joueur : une gorgée par toucher', 'Tap a player: one sip per tap')}</small>
          <div className="bs-cibles">
            {autres.map((j) => (
              <button key={j.id} type="button" onClick={() => void distribuer(j.id)}>
                <img src={`/cartes/avatar-${avatar(j.id)}.webp`} alt="" draggable={false} />
                <span>{j.nom}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* La pause pour boire : ce que chacun boit, et la barre qui se remplit (la partie attend). */}
      {pauseVisible && soiree.boire && (
        <div className="bs-voile bs-boire" role="dialog" aria-label={tr('Le temps de boire', 'Drinking time')} onClick={() => soiree.boire?.derniere && setBoireFerme(soiree.boire.nuit + 100)}>
          <div className="bs-accord">
            <span className="bs-accord-titre">{soiree.boire.derniere ? tr('La dernière tournée', 'Last round') : tr('Santé !', 'Cheers!')}</span>
            <strong>{soiree.boire.derniere ? tr('Fin de la partie', 'End of the game') : tr(`On boit les gorgées de la nuit ${soiree.boire.nuit}`, `Drink the sips of night ${soiree.boire.nuit}`)}</strong>
            <ol className="bs-liste-boire">
              {[...soiree.boire.liste].sort((a, b) => b.gorgees + b.gages - (a.gorgees + a.gages)).map((x) => (
                <li key={x.id} className={x.id === moi ? 'moi' : ''}>
                  <img src={`/cartes/avatar-${avatar(x.id)}.webp`} alt="" draggable={false} />
                  <span>{nom(x.id)}</span>
                  <b>{x.gorgees || x.gages ? `${x.gorgees ? `${x.gorgees} 🥃` : ''}${x.gorgees && x.gages ? ' · ' : ''}${x.gages ? gages(x.gages) : ''}` : x.gage ? '' : tr('rien', 'nothing')}</b>
                  {x.gage && <em className="bs-liste-gage">🎭 {tr(...x.gage)}</em>}
                </li>
              ))}
            </ol>
            {soiree.boire.derniere ? (
              <small className="bs-moderation">{tr('Touche pour fermer · Bois avec modération', 'Tap to close · Drink responsibly')}</small>
            ) : (
              <>
                <span className="bs-chargement">
                  <i style={{ width: `${100 - (resteBoire / 12000) * 100}%` }} />
                </span>
                <small className="bs-moderation">{tr('La nuit suivante commence dans un instant…', 'The next night starts in a moment…')}</small>
              </>
            )}
          </div>
        </div>
      )}

      {/* Les bandeaux. */}
      <div className="bs-bandeaux" aria-live="polite">
        {bandeaux.map((a) => (
          <div key={a.n} className={`bs-bandeau ${a.type} ${a.joueurs?.includes(moi) ? 'moi' : ''}`}>
            <span>{tr(...a.texte)}</span>
            {a.gage && <em>{tr('Gage', 'Forfeit')} : {tr(...a.gage)}</em>}
          </div>
        ))}
      </div>

      {/* Les grandes annonces. */}
      {grande && (
        <div className={`bs-grande ${grande.type}`} role="status" onClick={() => setGrande(null)}>
          <span className="bs-grande-titre">Baron Soirée</span>
          <strong>{tr(...grande.texte)}</strong>
          {grande.gage && <em className="bs-grande-gage">{tr(...grande.gage)}</em>}
          {grande.type === 'gage' && <small>{tr('Refuser le gage : 2 gorgées à la place', 'Refuse the forfeit: 2 sips instead')}</small>}
        </div>
      )}

      {finie && roi && (soiree.joueurs[roi.id]?.donne ?? 0) > 0 && !ouvert && (
        <button type="button" className="bs-roi" onClick={() => setOuvert(true)}>
          👑 {tr(`Roi de la soirée : ${nom(roi.id)}`, `King of the party: ${nom(roi.id)}`)}
        </button>
      )}
    </>
  );
}
