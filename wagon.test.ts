import { describe, expect, it } from 'vitest';
import {
  BILLETS_PAR_PALIER,
  COTE_BONUS_WG,
  GAINS_WG,
  JACKPOTS_WG,
  jouerBonusWG,
  jouerWG,
  POIDS_WG,
  TAILLES_WG,
  TOURS_BONUS_WG,
  tirerWagon,
  voiesWG,
  type CaseWG,
  type GrilleWG,
} from '../shared/wagon';

/** Un hasard reproductible (xorshift). */
const graine = (s: number) => () => {
  s ^= s << 13;
  s >>>= 0;
  s ^= s >>> 17;
  s ^= s << 5;
  s >>>= 0;
  return s / 4294967296;
};
/** Une grille écrite rangée par rangée (3 rangées de 5 symboles). */
const G = (lignes: string[][]): GrilleWG => [0, 1, 2, 3, 4].map((r) => lignes.map((l) => ({ s: l[r] }) as CaseWG));

describe('The Conductor’s Gold : le jeu de base', () => {
  it('le joker ne tombe que sur les rouleaux 2 à 4', () => {
    expect(POIDS_WG[0].joker).toBe(0);
    expect(POIDS_WG[4].joker).toBe(0);
    const h = graine(7);
    for (let i = 0; i < 3000; i++) {
      const g = jouerWG(1000, h).grille;
      expect(g[0].some((c) => c.s === 'joker') || g[4].some((c) => c.s === 'joker')).toBe(false);
    }
  });
  it('243 voies : les rouleaux qui se suivent depuis la gauche, le joker remplace', () => {
    const g = G([
      ['casquette', 'joker', 'casquette', 'a', 'k'],
      ['a', 'casquette', 'k', 'casquette', 'q'],
      ['k', 'montre', 'q', 'j', 'j'],
    ]);
    const v = voiesWG(g, 1000);
    // Rouleau 1 : 1 casquette ; rouleau 2 : joker + casquette = 2 ; rouleau 3 : 1 ; rouleau 4 : 1 ; rouleau 5 : aucune.
    expect(v.find((x) => x.symbole === 'casquette')).toMatchObject({ rouleaux: 4, voies: 2, gain: Math.round(GAINS_WG.casquette[1] * 2 * 1000) });
    // Le A : rouleau 1, joker au rouleau 2, rien au rouleau 3.
    expect(v.find((x) => x.symbole === 'a')).toBeUndefined();
  });
  it('sans pièce, aucun wagon ne s’ouvre ; un seul wagon à la fois', () => {
    const h = graine(3);
    for (let i = 0; i < 1000; i++) expect(tirerWagon(0, h)).toBeNull();
    for (let i = 0; i < 20000; i++) {
      const t = jouerWG(1000, h);
      if (!t.pieces.cles.length) expect(t.wagon).toBeNull();
      if (t.wagon?.type === 'or') expect(t.bonus).not.toBeNull();
      else expect(t.bonus).toBeNull();
    }
  });
  it('le wagon rubis ramasse les pièces, le wagon émeraude les multiplie (×2 à ×5)', () => {
    const h = graine(11);
    let rubis = 0;
    let emeraude = 0;
    for (let i = 0; i < 60000 && (rubis < 20 || emeraude < 10); i++) {
      const t = jouerWG(1000, h);
      if (t.wagon?.type === 'rubis') {
        rubis++;
        expect(t.wagon.gain).toBe(Math.round(t.pieces.valeur * 1000));
      }
      if (t.wagon?.type === 'emeraude') {
        emeraude++;
        expect(t.wagon.multi).toBeGreaterThanOrEqual(2);
        expect(t.wagon.multi).toBeLessThanOrEqual(5);
        expect(t.wagon.gain).toBe(Math.round(t.pieces.valeur * t.wagon.multi * 1000));
      }
    }
    expect(rubis).toBeGreaterThanOrEqual(20);
    expect(emeraude).toBeGreaterThanOrEqual(10);
  });
});

describe('The Conductor’s Gold : le bonus du Contrôleur', () => {
  it('commence avec 5 tours, au moins 3 pièces, et le Contrôleur en 2 × 2 dans la grille', () => {
    const h = graine(5);
    for (let i = 0; i < 300; i++) {
      const b = jouerBonusWG(1, h);
      expect(Object.keys(b.depart).length).toBeGreaterThanOrEqual(3);
      expect(b.etapes[0].taille).toBe(2);
      expect(b.etapes.length).toBeGreaterThanOrEqual(TOURS_BONUS_WG);
      for (const e of b.etapes) {
        expect(e.colonne + e.taille).toBeLessThanOrEqual(COTE_BONUS_WG);
        expect(e.rangee + e.taille).toBeLessThanOrEqual(COTE_BONUS_WG);
      }
      expect(b.etapes.length).toBe(b.etapes[b.etapes.length - 1].tours);
    }
  });
  it('grandit tous les 3 billets : 3 × 3 (+3 tours), 4 × 4 (+2), 5 × 5 (+1, il couvre tout)', () => {
    const h = graine(9);
    let vu5 = 0;
    for (let i = 0; i < 4000; i++) {
      const b = jouerBonusWG(3, h);
      let attendus = TOURS_BONUS_WG;
      for (const e of b.etapes) {
        const palier = TAILLES_WG.indexOf(e.tailleApres);
        expect(e.billets).toBeGreaterThanOrEqual(BILLETS_PAR_PALIER * palier);
        attendus = TOURS_BONUS_WG + [0, 3, 5, 6][palier];
        expect(e.tours).toBe(attendus);
        if (e.taille === 5) {
          vu5++;
          // À 5 × 5, il encaisse toutes les pièces de la grille.
          expect(e.colonne).toBe(0);
          expect(e.rangee).toBe(0);
        }
      }
      expect(b.etapes.length).toBe(attendus);
    }
    expect(vu5).toBeGreaterThan(100);
  });
  it('encaisse les pièces sous lui (elles restent) et les sacoches (une fois)', () => {
    const h = graine(21);
    for (let i = 0; i < 2000; i++) {
      const b = jouerBonusWG(4, h);
      const cases: Record<string, { type: string; valeur?: number; jackpot?: string }> = { ...b.depart };
      let cumul = 0;
      for (const e of b.etapes) {
        for (const n of e.nouvelles) if (n.objet.type !== 'billet') cases[n.cle] = n.objet;
        let pieces = 0;
        const jackpots: string[] = [];
        for (let r = e.rangee; r < e.rangee + e.taille; r++)
          for (let c = e.colonne; c < e.colonne + e.taille; c++) {
            const o = cases[`${c}-${r}`];
            if (o?.type === 'piece') pieces += o.valeur!;
            if (o?.type === 'sacoche') {
              jackpots.push(o.jackpot!);
              delete cases[`${c}-${r}`];
            }
          }
        expect(e.encaisse.pieces).toBeCloseTo(pieces, 5);
        expect(e.encaisse.jackpots).toEqual(jackpots);
        cumul += pieces + jackpots.reduce((s, j) => s + JACKPOTS_WG[j as keyof typeof JACKPOTS_WG], 0);
        expect(e.cumul).toBeCloseTo(cumul, 1);
      }
      expect(b.total).toBeCloseTo(Math.min(5000, cumul), 1);
    }
  });
});

describe('The Conductor’s Gold : le retour', () => {
  it('rend environ 96 % (voies ≈ 36 %, rubis ≈ 15 %, émeraude ≈ 6 %, bonus ≈ 39 %, 1 tour sur 160)', () => {
    const h = graine(2026);
    const N = 400_000;
    let voies = 0;
    let wagons = 0;
    let bonus = 0;
    let nb = 0;
    for (let i = 0; i < N; i++) {
      const t = jouerWG(1000, h);
      voies += t.voies.reduce((s, v) => s + v.gain, 0) / 1000;
      wagons += (t.wagon?.gain ?? 0) / 1000;
      if (t.bonus) {
        nb++;
        bonus += t.bonus.total;
      }
    }
    expect(voies / N).toBeGreaterThan(0.33);
    expect(voies / N).toBeLessThan(0.38);
    expect(wagons / N).toBeGreaterThan(0.18);
    expect(wagons / N).toBeLessThan(0.24);
    expect(N / nb).toBeGreaterThan(140);
    expect(N / nb).toBeLessThan(185);
    const total = (voies + wagons + bonus) / N;
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThan(1.02);
  });
});
