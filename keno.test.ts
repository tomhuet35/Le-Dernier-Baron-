import { describe, expect, it } from 'vitest';
import { CHOIX_MAX_KENO, chanceBons, GAINS_KENO, gainKeno, grilleParfaite, grilleValide, partJackpotKeno, resultatKeno, rtpKeno, tirerKeno, TIRES_KENO } from '../shared/keno';
import { creerKeno } from '../server/kenoCasino';

/** Un hasard reproductible (pour les tirages en série). */
function graine(s: number) {
  let x = s >>> 0;
  return (n: number) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return Math.floor((x / 2 ** 32) * n);
  };
}

describe('Keno : les tables', () => {
  it('chaque grille, de 1 à 10 numéros, rend entre 94,5 % et 95,7 %', () => {
    for (let n = 1; n <= CHOIX_MAX_KENO; n++) {
      const r = rtpKeno(n);
      expect(r, `grille de ${n}`).toBeGreaterThan(0.945);
      expect(r, `grille de ${n}`).toBeLessThan(0.957);
    }
  });
  it('les chances de bons font 1 pour chaque grille', () => {
    for (let n = 1; n <= CHOIX_MAX_KENO; n++) {
      let s = 0;
      for (let k = 0; k <= n; k++) s += chanceBons(n, k);
      expect(s).toBeCloseTo(1, 9);
    }
  });
  it('les gains montent avec les bons', () => {
    for (let n = 1; n <= CHOIX_MAX_KENO; n++) {
      const t = Object.entries(GAINS_KENO[n]).filter(([k]) => k !== '0').sort((a, b) => Number(a[0]) - Number(b[0]));
      for (let i = 1; i < t.length; i++) expect(t[i][1]).toBeGreaterThan(t[i - 1][1]);
    }
  });
});

describe('Keno : le tirage', () => {
  it('tire 20 boules différentes de 1 à 80, avec 1 à 3 boules d’or parmi elles', () => {
    const h = graine(7);
    for (let i = 0; i < 2000; i++) {
      const t = tirerKeno(h);
      expect(t.boules).toHaveLength(TIRES_KENO);
      expect(new Set(t.boules).size).toBe(TIRES_KENO);
      expect(t.boules.every((b) => b >= 1 && b <= 80)).toBe(true);
      const or = Object.keys(t.or).map(Number);
      expect(or.length).toBeGreaterThanOrEqual(1);
      expect(or.length).toBeLessThanOrEqual(3);
      expect(or.every((b) => t.boules.includes(b))).toBe(true);
      expect(Object.values(t.or).every((m) => [2, 3, 5].includes(m))).toBe(true);
    }
  });
  it('compte les bons et applique le plus fort multiplicateur d’or', () => {
    const t = { boules: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], or: { 2: 3, 40: 5, 5: 2 } };
    const r = resultatKeno([2, 5, 60], t);
    expect(r.bons).toEqual([2, 5]);
    expect(r.base).toBe(GAINS_KENO[3][2]);
    expect(r.or).toBe(3);
    expect(r.x).toBeCloseTo(GAINS_KENO[3][2] * 3);
    // Pas de gain : pas d'or.
    expect(resultatKeno([60, 61, 62, 2], t).or).toBe(1);
  });
  it('une grille non valable est refusée', () => {
    expect(grilleValide([])).toBe(false);
    expect(grilleValide([1, 1])).toBe(false);
    expect(grilleValide([0])).toBe(false);
    expect(grilleValide([81])).toBe(false);
    expect(grilleValide(Array.from({ length: 11 }, (_, i) => i + 1))).toBe(false);
    expect(grilleValide([1.5])).toBe(false);
    expect(grilleValide([3, 80, 1])).toBe(true);
  });
  it('le jackpot : grille parfaite de 8 numéros ou plus, part plafonnée', () => {
    expect(grilleParfaite(8, 8)).toBe(true);
    expect(grilleParfaite(7, 7)).toBe(false);
    expect(grilleParfaite(10, 9)).toBe(false);
    expect(partJackpotKeno(1e12, 1000)).toBe(25_000_000);
    expect(partJackpotKeno(5e6, 1e9)).toBe(5e6);
    expect(gainKeno(1000, 3.05)).toBe(3050);
  });
});

describe('Keno : le serveur', () => {
  it('rend en moyenne ce que disent les tables (simulation), le jackpot reçoit 1 % des mises', () => {
    let pot = 1e9;
    const k = creerKeno({
      banque: { solde: () => 0, joueur: () => null, debiter: () => true, crediter: () => {}, rembourser: () => {} } as never,
      annoncer: () => {},
      hasard: graine(42),
      jackpot: { valeur: () => pot, ajouter: (m) => (pot += m), prendre: () => 0 },
    });
    const n = 200_000;
    let total = 0;
    let frenesies = 0;
    for (let i = 0; i < n; i++) {
      const r = k.jouer(1000, [1, 7, 13, 22, 38]);
      total += r.total;
      if (r.frenesie) {
        frenesies++;
        expect(r.coups).toHaveLength(6);
        expect(r.coups.map((c) => c.frenesie)).toEqual([1, 1, 2, 3, 4, 5]);
      }
    }
    expect(total / (n * 1000)).toBeGreaterThan(rtpKeno(5) - 0.04);
    expect(total / (n * 1000)).toBeLessThan(rtpKeno(5) + 0.04);
    expect(frenesies).toBeGreaterThan(n / 150 / 1.4);
    expect(frenesies).toBeLessThan((n / 150) * 1.4);
    expect(pot).toBeCloseTo(1e9 + n * 10, 0);
  });
});
