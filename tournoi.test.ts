import { describe, expect, it } from 'vitest';
import { botsTournoi, cagnotteTournoi, etatTournoiVide, noterGainTournoi, noterMiseTournoi, scoreBot, scoreTournoi, tournoiA, TOURNOI } from '../shared/tournoi';

describe('Tournois éclair', () => {
  it('enchaîne des créneaux de 15 minutes, 4 règles en boucle, un Grand Tournoi sur 8', () => {
    const a = tournoiA(TOURNOI.origine + 1000);
    const b = tournoiA(a.fin);
    expect(b.debut).toBe(a.fin);
    expect(b.fin - b.debut).toBe(TOURNOI.duree);
    const regles = Array.from({ length: 8 }, (_, i) => tournoiA(TOURNOI.origine + i * TOURNOI.duree + 5));
    expect(new Set(regles.map((r) => r.regle)).size).toBe(4);
    expect(regles.filter((r) => r.grand).length).toBe(1);
    expect(tournoiA(TOURNOI.origine - 10).index).toBe(-1);
  });

  it('compte chaque coup en multiples de sa mise, bonus versé plus tard compris', () => {
    const e = etatTournoiVide();
    noterMiseTournoi(e, 'machine', 1000, 0, 10);
    noterGainTournoi(e, 'machine', 5000);
    noterGainTournoi(e, 'machine', 20_000);
    noterMiseTournoi(e, 'machine', 1_000_000, 10, 10);
    noterGainTournoi(e, 'machine', 3_000_000);
    expect(e.coups).toEqual([25, 3]);
    expect(e.meilleureSerie).toBe(2);
    expect(scoreTournoi('multi', e.coups, e.meilleureSerie)).toBe(28);
    expect(scoreTournoi('unique', e.coups, 0)).toBe(25);
    expect(scoreTournoi('bonus', e.coups, 0)).toBe(1);
  });

  it('regroupe les mises d’un même tirage aux tables, et casse la série sur un coup perdu', () => {
    const e = etatTournoiVide();
    noterMiseTournoi(e, 'roulette', 100, 0, 10);
    noterMiseTournoi(e, 'roulette', 900, 5000, 10);
    noterGainTournoi(e, 'roulette', 3600);
    expect(e.coups).toEqual([3.6]);
    noterMiseTournoi(e, 'roulette', 100, 40_000, 10);
    noterMiseTournoi(e, 'machine', 100, 41_000, 10);
    noterGainTournoi(e, 'machine', 300);
    expect(e.coups.length).toBe(3);
    expect(e.serie).toBe(1);
    expect(e.meilleureSerie).toBe(1);
  });

  it('ne compte pas un coup sous la mise minimale, et plafonne un coup à ×500', () => {
    const e = etatTournoiVide();
    noterMiseTournoi(e, 'machine', 5, 0, 10);
    noterGainTournoi(e, 'machine', 50_000);
    expect(e.coups).toEqual([0]);
    noterMiseTournoi(e, 'machine', 100, 1, 10);
    noterGainTournoi(e, 'machine', 100 * 2000);
    expect(scoreTournoi('multi', e.coups, 0)).toBe(500);
    expect(scoreTournoi('unique', e.coups, 0)).toBe(1000);
  });

  it('rejoue les bots à l’identique, avec un score qui ne fait que monter', () => {
    const bots = botsTournoi(42, 50);
    expect(new Set(bots.map((b) => b.ordre)).size).toBe(50);
    const b = bots[0];
    let avant = 0;
    for (let t = 0; t <= TOURNOI.duree; t += 60_000) {
      const s = scoreBot(42, 'multi', b, t).score;
      expect(s).toBeGreaterThanOrEqual(avant);
      avant = s;
    }
    expect(scoreBot(42, 'multi', b, TOURNOI.duree)).toEqual(scoreBot(42, 'multi', b, TOURNOI.duree));
  });

  it('grossit la cagnotte avec les mises, doublée au Grand Tournoi', () => {
    expect(cagnotteTournoi(0, false)).toBe(TOURNOI.base);
    expect(cagnotteTournoi(1_000_000_000, false)).toBe(TOURNOI.base + 20_000_000);
    expect(cagnotteTournoi(0, true)).toBe(2 * TOURNOI.base);
  });
});
