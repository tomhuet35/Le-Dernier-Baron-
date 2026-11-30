/**
 * Les vidéos récompensées (shared/pubs.ts) : le bouton « Regarder une vidéo » et le lecteur.
 * Aucune régie n'est encore branchée : le lecteur montre une fausse vidéo de DUREE_PUB_MS. Pour brancher une vraie
 * régie (Google H5 Games Ads, adBreak de type « reward »), il suffira de remplacer FausseVideo : le serveur, lui,
 * garde le même début / fin.
 */
import { useEffect, useRef, useState } from 'react';
import type { VueCasino } from '../../shared/casino';
import { DUREE_PUB_MS, type TypePub } from '../../shared/pubs';
import type { Appel } from './App';
import { tr } from './traduction';
import './pub.css';

export type ResultatPub = { ok: boolean; erreur?: string; type?: TypePub; dollars?: number; rubis?: number; roue?: { case: number; gain: number }; casino?: VueCasino };

/** La fausse vidéo : un compte à rebours, sans bouton pour fermer avant la fin. */
function FausseVideo({ onFin }: { onFin: () => void }) {
  const [reste, setReste] = useState(Math.ceil(DUREE_PUB_MS / 1000));
  const fin = useRef(onFin);
  fin.current = onFin;
  useEffect(() => {
    const debut = Date.now();
    const t = window.setInterval(() => {
      const r = Math.max(0, Math.ceil((DUREE_PUB_MS - (Date.now() - debut)) / 1000));
      setReste(r);
      if (r <= 0) {
        window.clearInterval(t);
        fin.current();
      }
    }, 250);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="pub-voile" role="dialog" aria-modal="true" aria-label={tr('Publicité', 'Advertisement')}>
      <div className="pub-ecran">
        <div className="pub-bandeau">
          <img src="/cartes/pub-banderole.webp" alt="" draggable={false} />
          <span className="pub-texte">
            <b>{tr('Vidéo récompensée', 'Rewarded video')}</b>
          </span>
        </div>
        <span className="pub-etiquette">{tr('Publicité', 'Advertisement')}</span>
        <div className="pub-film" aria-hidden="true">
          <span />
        </div>
        <p>{tr('Ta récompense arrive à la fin de la vidéo.', 'Your reward comes at the end of the video.')}</p>
        <b className="pub-compte">{reste > 0 ? tr(`${reste} s`, `${reste}s`) : tr('Terminé', 'Done')}</b>
      </div>
    </div>
  );
}

/**
 * Le bouton d'une vidéo récompensée. `restantes` : vidéos encore possibles aujourd'hui (rien n'est affiché à 0).
 * `onResultat` reçoit la réponse du serveur (récompense versée, nouvelle vue).
 */
export function BoutonPub({ type, appel, restantes, libelle, onResultat, onVue, className }: { type: TypePub; appel: Appel; restantes: number; libelle: string; onResultat?: (r: ResultatPub) => void; onVue: (v: VueCasino) => void; className?: string }) {
  const [video, setVideo] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (restantes <= 0) return null;
  const commencer = async () => {
    setErreur(null);
    setOccupe(true);
    const r = (await appel('casino_pub_debut', { type })) as ResultatPub;
    setOccupe(false);
    if (r.casino) onVue(r.casino);
    if (!r.ok) return setErreur(r.erreur ?? tr('Vidéo indisponible.', 'Video unavailable.'));
    setVideo(true);
  };
  const finir = async () => {
    const r = (await appel('casino_pub_fin')) as ResultatPub;
    setVideo(false);
    if (r.casino) onVue(r.casino);
    if (!r.ok) return setErreur(r.erreur ?? tr('Vidéo indisponible.', 'Video unavailable.'));
    onResultat?.(r);
  };
  return (
    <>
      <button type="button" className={`pub-bouton ${className ?? ''}`} disabled={occupe || video} onClick={() => void commencer()}>
        <img src="/cartes/pub-banderole.webp" alt="" draggable={false} />
        <span className="pub-texte">
          <b>{libelle}</b>
          {restantes > 1 && <small>{tr(`${restantes} aujourd’hui`, `${restantes} today`)}</small>}
        </span>
      </button>
      {erreur && <small className="cas-erreur">{erreur}</small>}
      {video && <FausseVideo onFin={() => void finir()} />}
    </>
  );
}
