import { describe, expect, it } from 'vitest';
import { appliquerTigre, CONFIG_JC, jouerGratuitsJC, jouerJC, jouerTempleJC, tigreJC, voiesJC, type GrilleJC, type SymboleJC } from '../shared/jungle';

/** Un hasard reproductible (mulberry32). */
const graine = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Une grille de 5 rouleaux × 4 rangées remplie d'un symbole, avec des cases choisies. */
const grille = (fond: SymboleJC, cases: Record<string, SymboleJC> = {}): GrilleJC =>
  Array.from({ length: 5 }, (_, r) => Array.from({ length: 4 }, (_, k) => cases[`${r}-${k}`] ?? fond));

describe('Jungle Crown : les 1 024 voies', () => {
  it('3 rouleaux qui se suivent : voies = produit des cases, mise par voie = mise / 1 024', () => {
    // Rouleau 1 : 2 émeraudes ; rouleau 2 : 3 ; rouleau 3 : 1 → 6 voies de 3.
    const g = grille('compas', { '0-0': 'emeraude', '0-1': 'emeraude', '1-0': 'emeraude', '1-1': 'emeraude', '1-2': 'emeraude', '2-3': 'emeraude', '3-0': 'fleur', '3-1': 'fleur', '3-2': 'fleur', '3-3': 'fleur' });
    const v = voiesJC(g, 1024).find((x) => x.symbole === 'emeraude')!;
    expect(v.rouleaux).toBe(3);
    expect(v.voies).toBe(6);
    expect(v.gain).toBe(6 * CONFIG_JC.gains.emeraude[0]);
    expect(v.cases).toHaveLength(6);
  });
  it('rien sous 3 rouleaux, et un rouleau sans le symbole coupe la voie', () => {
    const g = grille('compas', { '0-0': 'emeraude', '1-0': 'emeraude', '2-0': 'fleur', '3-0': 'emeraude', '4-0': 'emeraude' });
    expect(voiesJC(g, 1024).some((x) => x.symbole === 'emeraude')).toBe(false);
  });
  it('le WILD remplace les symboles mais jamais la couronne ; les voies tout en WILD ne paient qu’une fois', () => {
    const g = grille('fleur', { '0-0': 'masque', '1-0': 'wild', '2-0': 'masque', '0-1': 'couronne', '1-1': 'wild', '2-1': 'couronne' });
    const v = voiesJC(g, 1024);
    expect(v.find((x) => x.symbole === 'masque')?.voies).toBe(2); // 1 masque × 2 WILD × 1 masque
    expect(v.some((x) => x.symbole === 'couronne')).toBe(false);
    // Une grille entière de WILD : seulement la table du WILD, 1 024 voies de 5.
    const w = voiesJC(grille('wild'), 1024);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ symbole: 'wild', rouleaux: 5, voies: 1024 });
    expect(w[0].gain).toBe(1024 * CONFIG_JC.gainsWild[2]);
  });
  it('le gain d’un symbole ne compte pas les voies faites seulement de WILD', () => {
    // 4 rouleaux : rouleau 1 une fleur + un WILD (tigre), rouleaux 2 à 4 : un WILD chacun.
    const g = grille('compas', { '0-0': 'fleur', '0-3': 'wild', '1-3': 'wild', '2-3': 'wild', '3-3': 'wild', '4-0': 'serpent', '4-1': 'serpent', '4-2': 'serpent', '4-3': 'serpent' });
    const v = voiesJC(g, 1024);
    expect(v.find((x) => x.symbole === 'fleur')).toMatchObject({ rouleaux: 4, voies: 1 });
    expect(v.find((x) => x.symbole === 'wild')).toMatchObject({ rouleaux: 4, voies: 1 });
  });
});

describe('Jungle Crown : le tigre', () => {
  it('pas de tigre, pas de passage ; bronze 1 rangée, argent 2, royal 4, et la grille paie après', () => {
    const h = graine(3);
    expect(tigreJC(grille('fleur'), h)).toBeNull();
    for (const [n, niv] of [[1, 'bronze'], [2, 'argent'], [4, 'royal']] as const) {
      const t = tigreJC(grille('fleur', { '2-1': 'tigre' }), h, niv)!;
      expect(t.rangees).toHaveLength(n);
      const f = appliquerTigre(grille('fleur', { '2-1': 'tigre' }), t);
      for (const col of f) t.rangees.forEach((k) => expect(col[k]).toBe('wild'));
    }
  });
  it('plus de tigres, plus fort : 3 tigres ne font jamais de bronze', () => {
    const h = graine(5);
    for (let i = 0; i < 500; i++) expect(tigreJC(grille('fleur', { '1-0': 'tigre', '2-0': 'tigre', '3-0': 'tigre' }), h)!.niveau).not.toBe('bronze');
  });
});

describe('Jungle Crown : la roue, les tours gratuits et le temple', () => {
  it('3 scatters : la roue, puis 10 tours (+ ceux de la roue), le multiplicateur appliqué une seule fois', () => {
    const h = graine(7);
    let vus = 0;
    for (let i = 0; i < 300; i++) {
      const t = jouerJC(1000, h, { roue: true });
      expect(t.roue).not.toBeNull();
      const g = t.gratuits!;
      const s = t.roue!.secteur;
      const prevus = CONFIG_JC.toursGratuits + (s.type === 'tours' ? s.n : 0) + g.tours.reduce((x, y) => x + y.relance, 0);
      expect(g.tours).toHaveLength(Math.min(CONFIG_JC.toursMax, prevus));
      expect(g.multi).toBe(s.type === 'multi' ? s.x : 1);
      expect(g.brut).toBeCloseTo(g.tours.reduce((x, y) => x + y.gain, 0), 6);
      expect(g.gain).toBeCloseTo(g.brut * g.multi, 6);
      if (s.type === 'tigre') expect(g.tours[g.tigreRoyal].tigre?.niveau).toBe('royal');
      if (s.type === 'couronne') expect(t.temple?.source).toBe(t.base.couronnes.length >= 3 ? 'couronnes' : 'roue');
      expect(g.tours[g.tours.length - 1].restants).toBe(0);
      vus++;
    }
    expect(vus).toBe(300);
  });
  it('les 8 secteurs sortent tous, selon leurs poids', () => {
    const h = graine(9);
    const n = new Array(8).fill(0);
    for (let i = 0; i < 4000; i++) n[jouerJC(1000, h, { roue: true }).roue!.index]++;
    const total = CONFIG_JC.roue.reduce((s, [, p]) => s + p, 0);
    CONFIG_JC.roue.forEach(([, p], i) => expect(Math.abs(n[i] / 4000 - p / total)).toBeLessThan(0.03));
  });
  it('le temple : 3 choix entre 3 portes ; gains × multiplicateur (x10 au plus), jackpots fixes à part', () => {
    const h = graine(11);
    for (let i = 0; i < 2000; i++) {
      const t = jouerTempleJC(1000, h, 'couronnes');
      expect(t.choix).toHaveLength(CONFIG_JC.choixTemple);
      let brut = 0;
      let multi = 1;
      for (const c of t.choix) {
        expect(c.autres).toHaveLength(CONFIG_JC.portes - 1);
        if (c.recompense.type === 'gain') brut += c.recompense.x * 1000;
        if (c.recompense.type === 'multi') multi = Math.min(10, multi * c.recompense.x);
        if (c.recompense.type === 'tigre') brut += c.spin!.gain;
      }
      expect(t.brut).toBeCloseTo(brut, 6);
      expect(t.multi).toBe(multi);
      expect(t.gain).toBeCloseTo(brut * multi + t.jackpots.reduce((s, j) => s + CONFIG_JC.jackpots[j] * 1000, 0), 6);
    }
  });
  it('3 couronnes au jeu de base : le temple (un seul, même avec la couronne de la roue)', () => {
    const h = graine(13);
    for (let i = 0; i < 200; i++) {
      const t = jouerJC(1000, h, { temple: true });
      expect(t.base.couronnes.length).toBeGreaterThanOrEqual(3);
      expect(t.temple?.source).toBe('couronnes');
    }
  });
  it('les tours gratuits ne relancent jamais au-delà de 50 tours', () => {
    const h = graine(15);
    for (let i = 0; i < 300; i++) expect(jouerGratuitsJC(1000, h, { type: 'tours', n: 10 }).tours.length).toBeLessThanOrEqual(CONFIG_JC.toursMax);
  });
});

describe('Jungle Crown : le tour complet', () => {
  it('le gain du tour = base + tours gratuits + temple, arrondi au dollar et plafonné à 5 000 fois la mise', () => {
    const h = graine(17);
    for (let i = 0; i < 20000; i++) {
      const t = jouerJC(1000, h);
      const brut = t.base.gain + (t.gratuits?.gain ?? 0) + (t.temple?.gain ?? 0);
      expect(t.gain).toBe(Math.round(Math.min(brut, 5_000_000)));
      expect(Number.isInteger(t.gain)).toBe(true);
    }
  });
  it('le même hasard rejoue le même tour (reproductible)', () => {
    expect(JSON.stringify(jouerJC(5000, graine(99)))).toBe(JSON.stringify(jouerJC(5000, graine(99))));
  });
  it('retour moyen ≈ 96 %, roue ≈ 1 tour sur 160, temple ≈ 1 sur 190, tigre ≈ 1 sur 40', () => {
    // Mesuré sur 2 millions de tours (5 graines) : 96,0 % (95,2 à 96,6 %), base 55 % dont tigre 26 %, tours gratuits
    // 27 % (≈ 44 × la mise en moyenne), temple 13 % (≈ 25 × la mise) ; un tour sur 1,5 gagne quelque chose.
    const h = graine(2024);
    const N = 300_000;
    let gain = 0;
    let roue = 0;
    let temple = 0;
    let tigre = 0;
    let gagnants = 0;
    for (let i = 0; i < N; i++) {
      const t = jouerJC(1024, h);
      gain += t.gain;
      if (t.roue) roue++;
      if (t.temple) temple++;
      if (t.base.tigre) tigre++;
      if (t.gain > 0) gagnants++;
    }
    const rtp = gain / N / 1024;
    expect(rtp).toBeGreaterThan(0.93);
    expect(rtp).toBeLessThan(0.99);
    expect(N / roue).toBeGreaterThan(130);
    expect(N / roue).toBeLessThan(200);
    expect(N / temple).toBeGreaterThan(150);
    expect(N / temple).toBeLessThan(240);
    expect(N / tigre).toBeGreaterThan(30);
    expect(N / tigre).toBeLessThan(55);
    expect(gagnants / N).toBeGreaterThan(0.6);
  });
});
