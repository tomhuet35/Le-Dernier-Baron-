/**
 * Le boost des machines (payé en rubis) dans la barre du bas : un bouton rond à côté de celui du tournoi, qui ouvre le
 * panneau du boost (BoostMachine, dans Casino.tsx) et montre le temps restant. Tant que ce bouton est à l'écran, le
 * bouton flottant du boost se retire.
 */
import { useEffect, useState } from 'react';
import { tr } from './traduction';

export const lienBoost = { fin: 0, ouvrir: null as (() => void) | null, boutons: 0, abonnes: new Set<() => void>() };
export const prevenirBoost = () => lienBoost.abonnes.forEach((f) => f());

/** Une valeur du lien, relue à chaque changement. */
export function useLienBoost<T>(lire: () => T): T {
  const [x, setX] = useState(lire);
  useEffect(() => {
    const f = () => setX(lire);
    lienBoost.abonnes.add(f);
    return () => void lienBoost.abonnes.delete(f);
  }, [lire]);
  return x;
}
const lireFin = () => lienBoost.fin;
/** Le boost existe sur cet écran (machines à sous seulement : BoostMachine est monté). */
export const lireBoutonsBoost = () => lienBoost.boutons;
export const lireBoostDispo = () => !!lienBoost.ouvrir;

export function BoutonBoostBarre({ className }: { className: string }) {
  const fin = useLienBoost(lireFin);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    lienBoost.boutons++;
    prevenirBoost();
    return () => {
      lienBoost.boutons--;
      prevenirBoost();
    };
  }, []);
  useEffect(() => {
    if (fin <= Date.now()) return;
    const m = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(m);
  }, [fin]);
  const reste = Math.max(0, fin - maintenant);
  const s = Math.ceil(reste / 1000);
  return (
    <button type="button" className={`${className} bb-bouton ${reste > 0 ? 'actif' : ''}`} onClick={() => lienBoost.ouvrir?.()} aria-label={tr('Boost des machines (rubis)', 'Machine boost (rubies)')}>
      <img src="/cartes/rubis-icone.webp" alt="" draggable={false} />
      <i aria-hidden="true">▲</i>
      {reste > 0 && <b>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</b>}
    </button>
  );
}
