import { describe, expect, it } from 'vitest';
import { lacherBille, moyenneParRubis, MULTIPLICATEURS_PLINKO } from '../shared/plinko';

describe('Plinko du Baron', () => {
  it('la case est le nombre de rebonds à droite, et le gain suit la mise', () => {
    const r = lacherBille(15, () => 0.9);
    expect(r.caseFinale).toBe(12);
    expect(r.gain).toBe(15 * 2_700_000 * 1000);
    expect(lacherBille(5, () => 0.1).caseFinale).toBe(0);
  });
  it('13 cases symétriques, moins de 17,5 M$ par rubis en moyenne (la valeur d’un rubis en boutique)', () => {
    expect(MULTIPLICATEURS_PLINKO.length).toBe(13);
    expect([...MULTIPLICATEURS_PLINKO].reverse()).toEqual(MULTIPLICATEURS_PLINKO);
    for (const mise of [5, 15, 50] as const) {
      const m = moyenneParRubis(mise);
      expect(m > 9e6 && m < 17.5e6).toBe(true);
    }
    expect(moyenneParRubis(50) > moyenneParRubis(5)).toBe(true);
  });
});
