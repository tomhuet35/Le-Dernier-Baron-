/**
 * Le casino se joue en paysage sur téléphone.
 *
 * Sur téléphone, la page ne montre qu'un cadre : l'appli tourne dedans, sur un écran en paysage de 600 px de haut
 * (1298 × 600 pour un téléphone de 844 × 390), réduit pour remplir le téléphone. Elle y retrouve donc sa mise en page
 * d'ordinateur (barres, salon, machines), en plus petit. Téléphone tenu droit (ou rotation automatique bloquée), le
 * cadre est couché d'un quart de tour : le joueur n'a qu'à pivoter son téléphone vers la gauche. Téléphone couché, le
 * cadre se redresse, sans recharger l'appli. Les touchers suivent la rotation et la réduction.
 *
 * La tablette et l'ordinateur ne sont pas concernés.
 */
import { useLayoutEffect, useRef, useState } from 'react';

/** Un téléphone : écran tactile, et son petit côté sous 600 px. */
export function estTelephone(): boolean {
  if (typeof window === 'undefined') return false;
  const tactile = !!window.matchMedia?.('(pointer: coarse)').matches;
  return tactile && Math.min(window.screen.width, window.screen.height) < 600;
}

/** La hauteur de l'écran (en px de l'appli) dont le cadre fait croire qu'elle tourne dessus. */
export const HAUTEUR_VIRTUELLE = 600;

/** L'appli tourne dans le cadre (et ne doit pas en ouvrir un autre). */
export const DANS_CADRE = typeof window !== 'undefined' && window.top !== window.self;

export function CadrePaysage() {
  const boite = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ l: 0, h: 0 });
  // L'adresse de l'appli, une fois pour toutes : le cadre ne doit jamais se recharger.
  const [adresse] = useState(() => window.location.href);
  useLayoutEffect(() => {
    document.documentElement.classList.add('coquille-paysage');
    const el = boite.current;
    if (!el) return;
    const mesurer = () => {
      const r = el.getBoundingClientRect();
      setTaille((t) => (t.l === Math.round(r.width) && t.h === Math.round(r.height) ? t : { l: Math.round(r.width), h: Math.round(r.height) }));
    };
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    window.addEventListener('orientationchange', mesurer);
    window.visualViewport?.addEventListener('resize', mesurer);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', mesurer);
      window.visualViewport?.removeEventListener('resize', mesurer);
    };
  }, []);
  // Tenu droit : l'appli couchée, son haut contre le bord droit de l'écran (le téléphone pivote vers la gauche, comme
  // pour la plupart des jeux).
  const couche = taille.h > taille.l;
  // L'écran virtuel : 600 px de haut, la largeur au même rapport que l'écran du téléphone couché.
  const long = Math.max(taille.l, taille.h);
  const court = Math.min(taille.l, taille.h);
  const k = Math.min(1, court / HAUTEUR_VIRTUELLE);
  const virtuel = { width: Math.round(long / k), height: Math.round(court / k) };
  const transformation = `${couche ? 'rotate(90deg) ' : ''}scale(${k}) ${couche ? 'translateY(-100%)' : ''}`.trim();
  return (
    <div ref={boite} className="cadre-paysage">
      {taille.l > 0 && (
        <iframe
          src={adresse}
          title="Baron's Fortune"
          allow="autoplay; fullscreen; clipboard-write; web-share"
          style={{ ...virtuel, transform: transformation }}
        />
      )}
    </div>
  );
}
