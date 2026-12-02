import { describe, expect, it } from 'vitest';
import {
  JAUGE_SEUIL_MAX_CF,
  JAUGE_SEUIL_MIN_CF,
  partJauge,
  BOOST_DEBUTANT_CF,
  butinCF,
  tempsDebutantCF,
  COTE_BONUS_CF,
  GAINS_CF,
  JACKPOTS_CF,
  jouerCF,
  jouerChambreForte,
  PALIER_COMPLICES,
  PALIER_GRAND_CASSE,
  PIECES_BONUS_CF,
  POIDS_CF,
  RELANCES_CF,
  voiesCF,
  type CaseCF,
  type GrilleCF,
} from '../shared/chambreForte';

/** Un hasard reproductible (xorshift). */
const graine = (s: number) => () => {
  s ^= s << 13;
  s >>>= 0;
  s ^= s >>> 17;
  s ^= s << 5;
  s >>>= 0;
  return s / 4294967296;
};
const G = (lignes: string[][]): GrilleCF => [0, 1, 2, 3, 4].map((r) => lignes.map((l) => ({ s: l[r] }) as CaseCF));

describe('Chambre forte : le jeu normal', () => {
  it('le Baron ne tombe jamais sur le premier rouleau', () => {
    expect(POIDS_CF[0].baron).toBe(0);
    const h = graine(7);
    for (let i = 0; i < 2000; i++) expect(jouerCF(1000, h).grille[0].some((c) => c.s === 'baron')).toBe(false);
  });
  it('3 125 voies : les rouleaux qui se suivent depuis la gauche, le Baron remplace', () => {
    const g = G([
      ['lingots', 'baron', 'lingots', 'pique', 'coeur'],
      ['pique', 'lingots', 'coeur', 'lingots', 'coeur'],
      ['coeur', 'tiare', 'carreau', 'trefle', 'carreau'],
      ['carreau', 'montre', 'trefle', 'carreau', 'trefle'],
      ['trefle', 'champagne', 'montre', 'montre', 'champagne'],
    ]);
    const v = voiesCF(g, 1000);
    const l = v.find((x) => x.symbole === 'lingots')!;
    // Rouleau 1 : 1 lingot ; rouleau 2 : Baron + lingot = 2 ; rouleau 3 : 1 ; rouleau 4 : 1 ; rouleau 5 : aucun.
    expect(l).toMatchObject({ rouleaux: 4, voies: 2, gain: Math.round(GAINS_CF.lingots[1] * 2 * 1000) });
    // Le pique : rouleau 1, Baron au rouleau 2, rien au rouleau 3.
    expect(v.find((x) => x.symbole === 'pique')).toBeUndefined();
  });
  it('le Baron du dernier rouleau ramasse les pièces (sans bonus)', () => {
    const h = graine(11);
    let vus = 0;
    for (let i = 0; i < 20000 && vus < 20; i++) {
      const t = jouerCF(1000, h);
      if (!t.collecte) continue;
      vus++;
      expect(t.bonus).toBeNull();
      expect(t.grille[4].some((c) => c.s === 'baron')).toBe(true);
      const somme = t.collecte.cases.reduce((s, k) => {
        const [r, c] = k.split('-').map(Number);
        return s + t.grille[r][c].piece!.valeur;
      }, 0);
      expect(t.collecte.gain).toBe(Math.round(somme * 1000));
    }
    expect(vus).toBe(20);
  });
});

describe('Chambre forte : le bonus', () => {
  it('suit ses règles : relances, paliers, butin', () => {
    const h = graine(3);
    let vus = 0;
    for (let i = 0; i < 200000 && vus < 300; i++) {
      const t = jouerCF(1000, h);
      if (!t.bonus) continue;
      vus++;
      const b = t.bonus;
      expect(Object.keys(b.depart.pieces).length).toBeGreaterThanOrEqual(PIECES_BONUS_CF);
      let avant = Object.keys(b.depart.pieces).length;
      let relances = RELANCES_CF;
      for (const e of b.etapes) {
        const n = Object.keys(e.etat.pieces).length;
        expect(n).toBe(avant + e.nouvelles.length);
        expect(e.etat.relances).toBe(e.nouvelles.length ? RELANCES_CF : relances - 1);
        if (e.evenements.some((x) => x.type === 'complices')) expect(avant + e.nouvelles.length).toBeGreaterThanOrEqual(PALIER_COMPLICES);
        avant = n;
        relances = e.etat.relances;
      }
      const fin = b.etapes.length ? b.etapes[b.etapes.length - 1].etat : b.depart;
      const plein = Object.keys(fin.pieces).length === COTE_BONUS_CF * COTE_BONUS_CF;
      expect(fin.relances === 0 || plein).toBe(true);
      expect(b.grand).toBe(plein);
      expect(b.grandCasse).toBe(Object.keys(fin.pieces).length >= PALIER_GRAND_CASSE);
      const attendu = butinCF(fin) * (b.grandCasse ? 2 : 1) + (plein ? JACKPOTS_CF.grand : 0);
      expect(b.total).toBeCloseTo(Math.min(5000, attendu), 9);
      expect(t.gainBonus).toBe(Math.round(b.total * 1000));
    }
    expect(vus).toBe(300);
  });
  it('zone ×2, saphir, émeraude et jackpots se comptent comme annoncé', () => {
    const e = {
      pieces: { '0-0': { type: 'bordeaux' as const, valeur: 2 }, '1-0': { type: 'or' as const, valeur: 10, jackpot: 'mini' as const }, '2-1': { type: 'emeraude' as const, valeur: 3 } },
      zones: [0],
      coffre: 3,
      relances: 0,
      complices: false,
      grandCasse: false,
    };
    // 2 × 2 (zone) + 10 (jackpot, jamais doublé) + 3 (émeraude) + 3 (coffre).
    expect(butinCF(e)).toBe(20);
  });
  it('les pièces du tour restent à leur place dans la Chambre forte', () => {
    const g = G(Array.from({ length: 5 }, () => ['pique', 'coeur', 'trefle', 'carreau', 'pique']));
    for (let r = 0; r < 5; r++) g[r][1] = { s: 'piece', piece: { type: 'bordeaux', valeur: 1 } };
    g[0][4] = { s: 'piece', piece: { type: 'bordeaux', valeur: 1 } };
    const b = jouerChambreForte(g, graine(5));
    expect(Object.keys(b.depart.pieces).sort()).toEqual(['0-1', '0-4', '1-1', '2-1', '3-1', '4-1']);
  });
});

describe('Chambre forte : le retour', () => {
  it('rend environ 97 % (voies ≈ 37 %, ramassage ≈ 12 %, Chambre forte ≈ 48 % dont la jauge ≈ 31 %)', () => {
    const h = graine(2026);
    const N = 400_000;
    let voies = 0;
    let collecte = 0;
    let bonus = 0;
    let nb = 0;
    let jauge = { n: 0, seuil: 0 };
    for (let i = 0; i < N; i++) {
      const t = jouerCF(1000, h, 1, jauge);
      jauge = t.jauge.etat!;
      voies += t.voies.reduce((s, v) => s + v.gain, 0) / 1000;
      collecte += (t.collecte?.gain ?? 0) / 1000;
      if (t.bonus) {
        nb++;
        bonus += t.bonus.total;
      }
    }
    expect(voies / N).toBeGreaterThan(0.35);
    expect(voies / N).toBeLessThan(0.39);
    expect(collecte / N).toBeGreaterThan(0.10);
    expect(collecte / N).toBeLessThan(0.13);
    expect(N / nb).toBeGreaterThan(75);
    expect(N / nb).toBeLessThan(95);
    const total = (voies + collecte + bonus) / N;
    expect(total).toBeGreaterThan(0.93);
    expect(total).toBeLessThan(1.0);
  });
});

describe('Chambre forte : la chance du débutant', () => {
  it('ouvre la Chambre forte environ 10 fois plus souvent', () => {
    const N = 60_000;
    const compter = (boost: number) => {
      const h = graine(99);
      let n = 0;
      for (let i = 0; i < N; i++) if (jouerCF(1000, h, boost).bonus) n++;
      return n;
    };
    const normal = compter(1);
    const debutant = compter(BOOST_DEBUTANT_CF);
    expect(debutant / normal).toBeGreaterThan(8);
    expect(debutant / normal).toBeLessThan(12);
  });
  it('compte le temps de jeu de tour en tour, 30 s au plus entre deux tours', () => {
    expect(tempsDebutantCF(4_000)).toBe(4_000);
    expect(tempsDebutantCF(3_600_000)).toBe(30_000);
    expect(tempsDebutantCF(-5)).toBe(0);
  });
});

describe('Chambre forte : la jauge du coffre', () => {
  it('se remplit des pièces du tour vers un seuil secret, et pleine, ouvre la Chambre forte avec au moins 6 pièces', () => {
    const h = graine(31);
    let jauge = { n: 0, seuil: 0 };
    let pleines = 0;
    const seuils: number[] = [];
    let pieces = 0;
    for (let i = 0; i < 60000; i++) {
      const t = jouerCF(1000, h, 1, jauge);
      const n = t.grille.reduce((x, c) => x + c.filter((y) => y.piece).length, 0);
      const e = t.jauge.etat!;
      expect(e.seuil).toBeGreaterThanOrEqual(JAUGE_SEUIL_MIN_CF);
      expect(e.seuil).toBeLessThanOrEqual(JAUGE_SEUIL_MAX_CF);
      expect(t.jauge.avant).toBeGreaterThanOrEqual(0);
      expect(t.jauge.avant).toBeLessThan(1);
      if (n >= 6) expect(t.jauge.ajout).toBe(0);
      if (t.jauge.pleine) {
        pleines++;
        seuils.push(jauge.seuil || e.seuil);
        expect(t.bonus).not.toBeNull();
        expect(t.collecte).toBeNull();
        expect(Object.keys(t.bonus!.depart.pieces).length).toBeGreaterThanOrEqual(6);
        expect(e.n).toBe(0);
        expect(t.jauge.apres).toBe(1);
      } else {
        expect(t.jauge.apres).toBeLessThan(1);
        expect(e.n).toBeGreaterThanOrEqual(jauge.n);
        pieces += t.jauge.ajout;
      }
      jauge = e;
    }
    // ≈ 1,56 pièce par tour, un seuil de 200 en moyenne : une jauge pleine tous les ~130 tours, mais très irrégulière.
    expect(60000 / pleines).toBeGreaterThan(100);
    expect(60000 / pleines).toBeLessThan(165);
    expect(Math.min(...seuils)).toBeLessThan(110);
    expect(Math.max(...seuils)).toBeGreaterThan(290);
  });
  it('donne la part remplie, jamais le seuil', () => {
    expect(partJauge({ n: 50, seuil: 200 })).toBe(0.25);
    expect(partJauge({ n: 0, seuil: 0 })).toBe(0);
  });
});
