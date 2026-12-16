import { describe, expect, it } from 'vitest';
import {
  aReclamer,
  bonusDisponibles,
  deballer,
  noterContratsPasse,
  noterDefisPasse,
  noterMisePasse,
  normaliserPasse,
  palierAtteint,
  PALIERS_PASSE,
  passeVide,
  PLAFOND_JEU_JOUR,
  POINTS_BONUS,
  POINTS_DEFI,
  POINTS_PALIER,
  PRIX_PRESTIGE,
  pointsMise,
  rafraichirPasse,
  recompensePalier,
  reclamer,
  reclamerTout,
  saisonPasse,
  tirerDefis,
} from '../shared/passe';
import { hasardGraine } from '../shared/contrats';

const s = saisonPasse('2026-12-20');

describe('Le Carnet du Baron : les saisons', () => {
  it('l’Hiver à Monte-Carlo du 16 décembre au 31 janvier, puis une saison par mois', () => {
    expect(saisonPasse('2026-12-16').id).toBe('hiver-2027');
    expect(saisonPasse('2027-01-31').id).toBe('hiver-2027');
    expect(saisonPasse('2027-02-01')).toMatchObject({ id: 'mois-2027-02', debut: '2027-02-01', fin: '2027-03-01', tenue: null });
    expect(saisonPasse('2027-12-05').fin).toBe('2028-01-01');
  });

  it('une nouvelle saison remet le carnet à zéro ; un nouveau jour, le plafond ; une nouvelle semaine, les défis', () => {
    const e = passeVide();
    const defis = () => tirerDefis(hasardGraine('x'), 20);
    expect(rafraichirPasse(e, '2026-12-20', '2026-S51', defis)).toBe(true);
    expect(e.saison).toBe('hiver-2027');
    expect(e.defis).toHaveLength(3);
    e.points = 9_000;
    e.jeuJour = 800;
    expect(rafraichirPasse(e, '2026-12-20', '2026-S51', defis)).toBe(false);
    rafraichirPasse(e, '2026-12-21', '2026-S52', defis);
    expect(e.jeuJour).toBe(0);
    expect(e.points).toBe(9_000);
    rafraichirPasse(e, '2027-02-01', '2027-S05', defis);
    expect(e.points).toBe(0);
  });
});

describe('Le Carnet du Baron : les points', () => {
  it('4 à 10 points par mise, plafonnés par jour, doublés au jeu à l’affiche', () => {
    expect(pointsMise(0, 1e6)).toBe(0);
    expect(pointsMise(1, 1e6)).toBe(4);
    expect(pointsMise(100_000, 1e6)).toBe(10);
    expect(pointsMise(1e9, 1e6)).toBe(10);
    const e = passeVide();
    expect(noterMisePasse(e, 1e6, 1e6, true)).toBe(20);
    let total = 20;
    for (let i = 0; i < 500; i++) total += noterMisePasse(e, 1e6, 1e6, false);
    expect(total).toBe(PLAFOND_JEU_JOUR);
    expect(e.points).toBe(PLAFOND_JEU_JOUR);
  });

  it('les contrats et les défis de la semaine', () => {
    const e = passeVide();
    expect(noterContratsPasse(e, { contrats: [{ semaine: false }, { semaine: true }], tous: true })).toBe(300 + 1_500 + 500);
    e.defis = [{ id: 'bandit-tours', cible: 2, progres: 0, fait: false }];
    expect(noterDefisPasse(e, { type: 'mise', jeu: 'machine', montant: 10 })).toHaveLength(0);
    expect(noterDefisPasse(e, { type: 'mise', jeu: 'machine', montant: 10 })).toHaveLength(1);
    expect(e.points).toBe(2_300 + POINTS_DEFI);
    expect(noterDefisPasse(e, { type: 'mise', jeu: 'machine', montant: 10 })).toHaveLength(0);
  });
});

describe('Le Carnet du Baron : les récompenses', () => {
  it('la voie Prestige rend ses 300 rubis avant le palier 30, son cadre au 15, sa tenue au 50', () => {
    const rubis = (k: number) => deballer(recompensePalier(k, 'prestige', s, 10), 10).rubis;
    let r = 0;
    for (let k = 1; k <= 30; k++) r += rubis(k);
    expect(r).toBeGreaterThanOrEqual(PRIX_PRESTIGE);
    let r20 = 0;
    for (let k = 1; k <= 20; k++) r20 += rubis(k);
    expect(r20).toBeLessThan(PRIX_PRESTIGE);
    expect(recompensePalier(15, 'prestige', s, 10)[0]).toEqual({ type: 'cadre', id: 'hiver' });
    expect(recompensePalier(50, 'prestige', s, 10)[0]).toEqual({ type: 'tenue', n: 24 });
    // Sans tenue prévue (saison du mois) : des rubis et un coffre d'or.
    expect(recompensePalier(50, 'prestige', saisonPasse('2027-03-03'), 10)).toEqual([{ type: 'rubis', n: 100 }, { type: 'coffre', sorte: 'or' }]);
  });

  it('réclamer : un palier atteint, une seule fois ; la voie Prestige seulement achetée ; tout d’un coup', () => {
    const e = passeVide();
    e.points = 3 * POINTS_PALIER + 10;
    expect(palierAtteint(e.points)).toBe(3);
    expect(aReclamer(e)).toBe(3);
    expect(reclamer(e, 'libre', 4, s, 10)).toEqual({ ok: false, raison: 'pas-atteint' });
    expect(reclamer(e, 'prestige', 1, s, 10)).toEqual({ ok: false, raison: 'prestige' });
    expect(reclamer(e, 'libre', 1, s, 10).ok).toBe(true);
    expect(reclamer(e, 'libre', 1, s, 10)).toEqual({ ok: false, raison: 'deja' });
    e.prestige = true;
    expect(aReclamer(e)).toBe(5);
    expect(reclamerTout(e, s, 10)).toHaveLength(5);
    expect(aReclamer(e)).toBe(0);
    expect(reclamerTout(e, s, 10)).toEqual([]);
  });

  it('après le palier 50 : un coffre bonus tous les 2 000 points', () => {
    const e = passeVide();
    e.points = PALIERS_PASSE * POINTS_PALIER + 2 * POINTS_BONUS + 5;
    expect(bonusDisponibles(e.points)).toBe(2);
    expect(aReclamer(e)).toBe(PALIERS_PASSE + 2);
    const tout = reclamerTout(e, s, 10);
    expect(tout.filter((o) => o.type === 'coffre' && o.sorte === 'bonus')).toHaveLength(2);
    expect(reclamer(e, 'libre', 0, s, 10)).toEqual({ ok: false, raison: 'pas-atteint' });
  });

  it('relire un état abîmé', () => {
    const e = normaliserPasse({ saison: 'hiver-2027', points: -5, prestige: 'oui', libre: [1, 1, 99, 'x', 3], prestigeReclames: [2], jeuJour: 1e9, defis: [{ id: 'bandit-tours', cible: 10, progres: 3 }, null] });
    expect(e).toMatchObject({ points: 0, prestige: false, libre: [1, 3], prestigeReclames: [2], jeuJour: PLAFOND_JEU_JOUR });
    expect(e.defis).toEqual([{ id: 'bandit-tours', cible: 10, progres: 3, fait: false }]);
    expect(normaliserPasse(null)).toEqual(passeVide());
  });
});

describe('Les pièces du Baron', () => {
  it('une pile par heure, 6 au plus, la première tout de suite ; le temps entamé est gardé', async () => {
    const { pilesPretes, prochainePile, ramasserPieces, HEURE_PILE, PILES_MAX } = await import('../shared/contrats');
    const t = 1_000_000_000_000;
    expect(pilesPretes(0, t)).toBe(1);
    expect(ramasserPieces(0, t)).toEqual({ piles: 1, depuis: t });
    expect(pilesPretes(t, t + HEURE_PILE - 1)).toBe(0);
    expect(prochainePile(t, t + 10)).toBe(t + HEURE_PILE);
    expect(pilesPretes(t, t + 2.5 * HEURE_PILE)).toBe(2);
    expect(ramasserPieces(t, t + 2.5 * HEURE_PILE)).toEqual({ piles: 2, depuis: t + 2 * HEURE_PILE });
    expect(pilesPretes(t, t + 40 * HEURE_PILE)).toBe(PILES_MAX);
    expect(ramasserPieces(t, t + 40 * HEURE_PILE)).toEqual({ piles: PILES_MAX, depuis: t + 40 * HEURE_PILE });
    expect(ramasserPieces(t, t + 5)).toEqual({ piles: 0, depuis: t });
  });
});
