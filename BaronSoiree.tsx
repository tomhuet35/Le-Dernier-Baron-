/**
 * Le mode « Baron Soirée » à la table : qui boit, qui distribue, le Chat noir à toucher, et les grandes annonces
 * (événements de la nuit, fin de partie). La partie elle-même ne change pas : tout ceci se pose par-dessus.
 *
 * - En haut à gauche, le badge de la soirée (mes gorgées, mes gages) ; un toucher ouvre le tableau de la table et le
 *   choix « je passe aux gages ».
 * - Quand j'ai des gorgées à distribuer : je touche les joueurs à faire boire, une gorgée par toucher.
 * - Les annonces passent en petits bandeaux ; les grandes (événement, Chat noir, fin) en plein écran.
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
      jouerEffet(g.type === 'chat' ? 'chat' : 'evenement');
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
    const t = window.setTimeout(() => setGrande(null), grande.type === 'chat' ? 5000 : 3800);
    return () => window.clearTimeout(t);
  }, [grande]);

  // Le Chat noir : le compte à rebours (rafraîchi par les vues du serveur, et ici chaque 200 ms).
  const [, setTic] = useState(0);
  const finChat = useRef<number | null>(null);
  useEffect(() => {
    finChat.current = soiree.chat ? Date.now() + soiree.chat.finDans : null;
    if (!soiree.chat) return;
    const t = window.setInterval(() => setTic((x) => x + 1), 200);
    return () => window.clearInterval(t);
  }, [soiree.chat]);
  const resteChat = finChat.current ? Math.max(0, finChat.current - Date.now()) : 0;

  const distribuer = async (cible: string) => {
    jouerEffet('jeton');
    await appel('soiree_distribuer', { cible });
  };
  const toucher = async () => {
    jouerEffet('chat');
    await appel('soiree_chat');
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
              {soiree.sansAlcool || moiS.sansAlcool ? gages(moiS.gages) : `${moiS.bu} 🥃${moiS.gages ? ` · ${moiS.gages} ${tr('gage', 'forfeit')}${moiS.gages > 1 ? 's' : ''}` : ''}`}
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
                    {!soiree.sansAlcool && <b>{x?.bu ?? 0} 🥃</b>}
                    {(x?.gages ?? 0) > 0 && <em>{gages(x!.gages)}</em>}
                    {(x?.donne ?? 0) > 0 && <small>{tr(`a fait boire ${x!.donne}`, `made others drink ${x!.donne}`)}</small>}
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
              'Annonce réussie : tu distribues tes plis annoncés. Ratée : tu bois l’écart. Annonce zéro : le numéro de la nuit, à distribuer ou à boire. Pli gagné avec le Baron : 2 à distribuer. Chat noir : le dernier à le toucher boit.',
              'Bid made: hand out your bid. Missed: drink the difference. Zero bid: the night’s number, to hand out or to drink. Trick won with the Baron: hand out 2. Black Cat: the last to tap it drinks.',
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

      {/* Le Chat noir. */}
      {soiree.chat && !spectateur && (
        <button type="button" className={`bs-chat ${soiree.chat.touche ? 'touche' : ''}`} onClick={() => void toucher()} disabled={soiree.chat.touche}>
          <img src="/cartes/chat_noir_01.webp" alt="" draggable={false} />
          <strong>{soiree.chat.touche ? tr('Touché !', 'Tapped!') : tr('Touche le chat !', 'Tap the cat!')}</strong>
          <i style={{ width: `${(resteChat / 5000) * 100}%` }} />
        </button>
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
