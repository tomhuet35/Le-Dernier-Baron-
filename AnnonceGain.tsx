/**
 * Les annonces de gain, les mêmes dans tous les jeux : BIG WIN dès 10 fois la mise, SUPER WIN dès 25 fois, MASSIVE WIN
 * dès 50 fois, LEGENDARY WIN dès 100 fois.
 *
 * Un jeu appelle `annoncerGain(gain, mise)` quand il révèle son gain (et peut attendre la fin de l'annonce) ; l'hôte
 * (`AnnoncesGain`, posé une fois dans le casino) montre le logo du palier qui entre en tournant, ses rayons, une pluie
 * de pièces et le montant qui défile. Un toucher termine le décompte, un second ferme ; sinon l'annonce se ferme seule.
 * Sans célébrations (paramètres du salon), rien ne s'affiche.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { dollars, PluieLingots } from './casinoOutils';
import { lireReglages } from './reglages';
import { jouerEffet, mouvementReduit, useCompteur } from './ui';
import './annonceGain.css';

export type PalierAnnonce = 'big' | 'super' | 'massive' | 'legendary';
/** Les paliers, du plus haut au plus bas : le gain en multiples de la mise. */
export const SEUILS_ANNONCE: [PalierAnnonce, number][] = [
  ['legendary', 100],
  ['massive', 50],
  ['super', 25],
  ['big', 10],
];
export function palierAnnonce(gain: number, mise: number): PalierAnnonce | null {
  if (!(mise > 0) || !(gain > 0)) return null;
  return SEUILS_ANNONCE.find(([, x]) => gain >= x * mise)?.[0] ?? null;
}
const RANG: Record<PalierAnnonce, number> = { big: 0, super: 1, massive: 2, legendary: 3 };
const NOMS: Record<PalierAnnonce, string> = { big: 'Big win', super: 'Super win', massive: 'Massive win', legendary: 'Legendary win' };
/** Le décompte du montant, puis le temps de le regarder, selon le palier (ms). */
const DECOMPTE = [1500, 2100, 2700, 3400];
const TENUE = [1700, 1900, 2100, 2500];
const PIECES_PLUIE = [22, 32, 44, 64];
const SONS = ['bandit_gain', 'roulette_gros_lot', 'bandit_jackpot', 'bandit_jackpot'] as const;

interface Annonce {
  id: number;
  gain: number;
  palier: PalierAnnonce;
  fin: () => void;
}
let ecouteur: ((a: Annonce | null) => void) | null = null;
let courante: Annonce | null = null;
let suivante = 1;

/** Annonce un gain s'il atteint au moins 10 fois la mise ; la promesse se tient quand l'annonce se ferme. */
export function annoncerGain(gain: number, mise: number): Promise<void> {
  const palier = palierAnnonce(gain, mise);
  if (!palier || !ecouteur || !lireReglages().celebrations) return Promise.resolve();
  // Une annonce plus haute reste à l'écran ; sinon la nouvelle la remplace.
  if (courante && RANG[courante.palier] > RANG[palier]) return Promise.resolve();
  courante?.fin();
  return new Promise<void>((ok) => {
    const a: Annonce = {
      id: suivante++,
      gain,
      palier,
      fin: () => {
        if (courante === a) {
          courante = null;
          ecouteur?.(null);
        }
        ok();
      },
    };
    courante = a;
    ecouteur?.(a);
  });
}
/** Ferme l'annonce en cours (les tours automatiques, un jeu qu'on quitte). */
export function fermerAnnonceGain() {
  courante?.fin();
}

/** L'hôte des annonces : une fois, au-dessus de tous les jeux. */
export function AnnoncesGain() {
  const [a, setA] = useState<Annonce | null>(null);
  useEffect(() => {
    ecouteur = setA;
    // Les quatre logos se chargent en douce, peu après l'entrée dans le casino.
    const t = window.setTimeout(() => SEUILS_ANNONCE.forEach(([p]) => void (new Image().src = `/cartes/gain-${p}.webp`)), 4000);
    return () => {
      window.clearTimeout(t);
      if (ecouteur === setA) ecouteur = null;
      courante?.fin();
    };
  }, []);
  return a ? <AnnonceGain key={a.id} annonce={a} /> : null;
}

function AnnonceGain({ annonce }: { annonce: Annonce }) {
  const { gain, palier, fin } = annonce;
  const rang = RANG[palier];
  const reduit = mouvementReduit();
  const [complet, setComplet] = useState(false);
  const v = useCompteur(gain, 0, 450, DECOMPTE[rang], !complet);
  useEffect(() => {
    jouerEffet(SONS[rang]);
    const pluie = window.setTimeout(() => jouerEffet('lingots_pluie'), 350);
    const t = window.setTimeout(fin, 450 + DECOMPTE[rang] + TENUE[rang]);
    return () => {
      window.clearTimeout(pluie);
      window.clearTimeout(t);
    };
  }, [rang, fin]);
  const toucher = () => (complet || v >= gain ? fin() : setComplet(true));
  const logo = `/cartes/gain-${palier}.webp`;
  return (
    <div className={`ag ag-${palier} ${reduit ? 'reduit' : ''}`} onClick={toucher} role="status" aria-live="assertive" aria-label={`${NOMS[palier]} : ${dollars(gain)}`}>
      <div className="ag-rayons" aria-hidden="true" />
      <PluieLingots n={PIECES_PLUIE[rang]} objets={rang >= 2 ? ['ecu', 'lingot', 'ecu'] : ['ecu']} />
      <div className="ag-centre">
        <div className="ag-embleme" aria-hidden="true">
          <img src={logo} alt="" draggable={false} />
          <i className="ag-brillance" style={{ '--logo': `url(${logo})` } as CSSProperties} />
        </div>
        <strong className="ag-montant">+{dollars(v)}</strong>
      </div>
    </div>
  );
}
