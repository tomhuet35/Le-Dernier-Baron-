import { describe, expect, it } from 'vitest';
import { compterGroom, gainGroom, GROOM, pointsPossibles, tirerChutesGroom } from '../shared/groom';

/** Un hasard reproductible. */
function graine(n: number) {
  let s = n;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

describe('Le Groom', () => {
  it('tire une pluie qui tombe en entier pendant la partie', () => {
    for (let i = 1; i < 50; i++) {
      const c = tirerChutesGroom(graine(i));
      expect(c.length).toBeGreaterThan(40);
      expect(c.every((x) => x.t + x.d <= GROOM.duree && x.x >= 0.08 && x.x <= 0.92)).toBe(true);
      expect(c.some((x) => x.objet === 'coupe')).toBe(true);
    }
  });

  it('ne compte que les pourboires réels, une fois, arrivés avant la fin', () => {
    const c = tirerChutesGroom(graine(7));
    const pourboires = c.filter((x) => x.objet !== 'coupe').map((x) => x.id);
    const coupes = c.filter((x) => x.objet === 'coupe').map((x) => x.id);
    expect(compterGroom(c, pourboires, [], GROOM.duree).points).toBe(pointsPossibles(c));
    expect(compterGroom(c, [...pourboires, ...pourboires, ...coupes, 9999, 'x'], [], GROOM.duree).points).toBe(pointsPossibles(c));
    // Fin annoncée trop tôt : seuls les objets déjà tombés comptent.
    expect(compterGroom(c, pourboires, [], 5000).points).toBeLessThan(pointsPossibles(c) / 4);
    // 3 coupes brisées : la partie s'arrête là.
    const r = compterGroom(c, pourboires, coupes, GROOM.duree);
    expect(r.coupes).toBe(GROOM.vies);
    expect(r.points).toBeLessThan(pointsPossibles(c));
  });

  it('paie au plus le plafond, arrondi au millier', () => {
    expect(gainGroom(1000, 100, 250_000)).toBe(250_000);
    expect(gainGroom(0, 100, 250_000)).toBe(0);
    expect(gainGroom(30, 100, 250_000)).toBe(125_000);
  });
});
