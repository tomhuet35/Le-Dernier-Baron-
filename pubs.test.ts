import { describe, expect, it } from 'vitest';
import { compterPub, LIMITES_PUB, normaliserPubs, pubsRestantes, pubsVides } from '../shared/pubs';
import { CASES_LUXE, lotLuxe, POIDS_TOTAL_LUXE, PRIX_ROUE_LUXE, TENUE_REPLI_LUXE, TENUES_LUXE, tirerCaseLuxe } from '../shared/roueLuxe';

describe('vidéos récompensées', () => {
  it('compte par jour et par emplacement, et repart à zéro le lendemain', () => {
    let e = pubsVides();
    expect(pubsRestantes(e, '2026-11-30').dollars).toBe(LIMITES_PUB.dollars);
    e = compterPub(e, 'dollars', '2026-11-30');
    e = compterPub(e, 'dollars', '2026-11-30');
    expect(pubsRestantes(e, '2026-11-30').dollars).toBe(LIMITES_PUB.dollars - 2);
    expect(pubsRestantes(e, '2026-11-30').roue).toBe(1);
    expect(pubsRestantes(e, '2026-12-01').dollars).toBe(LIMITES_PUB.dollars);
    e = compterPub(e, 'roue', '2026-12-01');
    expect(e.vus).toEqual({ roue: 1 });
  });
  it('normalise un état abîmé sans dépasser les limites', () => {
    expect(normaliserPubs(null)).toEqual(pubsVides());
    expect(normaliserPubs({ jour: 'x', vus: { roue: 9, dollars: -2, inconnu: 3 } })).toEqual({ jour: 'x', vus: { roue: 1 } });
  });
});

describe('roue de luxe', () => {
  it('poids sur 1 000, chaque case vaut au moins le tour (30 rubis ≈ 525 M $)', () => {
    expect(POIDS_TOTAL_LUXE).toBe(1000);
    expect(CASES_LUXE.length).toBe(8);
    const valeurRubis = 350_000_000 / 20;
    for (const c of CASES_LUXE) if (c.type === 'dollars') expect(c.dollars).toBeGreaterThanOrEqual(PRIX_ROUE_LUXE * valeurRubis * 0.95);
  });
  it('tire chaque case selon son poids', () => {
    const vus = new Array(8).fill(0);
    for (let t = 0; t < POIDS_TOTAL_LUXE; t++) vus[tirerCaseLuxe(t)]++;
    expect(vus).toEqual(CASES_LUXE.map((c) => c.poids));
  });
  it('la case tenue offre une tenue de prestige pas encore portée, sinon des dollars', () => {
    const i = CASES_LUXE.findIndex((c) => c.type === 'tenue');
    expect(lotLuxe(i, [17, 18, 19], 5)).toEqual({ dollars: 0, tenue: 20 });
    expect(lotLuxe(i, TENUES_LUXE, 0)).toEqual({ dollars: TENUE_REPLI_LUXE, tenue: null });
    expect(lotLuxe(0, [], 0).tenue).toBe(null);
  });
});
