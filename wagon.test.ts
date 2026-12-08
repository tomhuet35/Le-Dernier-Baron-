import { describe, expect, it } from 'vitest';
import {
  BILLETS_PAR_PALIER,
  COTE_BONUS_WG,
  GAINS_WG,
  GAINS_GRATUITS_WG,
  JACKPOTS_WG,
  jouerBonusWG,
  jouerChoixWG,
  jouerWG,
  MULTI_GRATUITS_WG,
  POIDS_WG,
  SACOCHES_CHOIX,
  TAILLES_WG,
  TOURS_BONUS_WG,
  TOURS_GRATUITS_WG,
  TOURS_MAX_BONUS_WG,
  tirerGrilleWG,
  voiesWG,
  WAGONS_WG,
  type CaseWG,
  type GrilleWG,
  type JaugesWG,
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
  it('les pierres remplissent leur wagon d’un tour à l’autre ; plein (ou par surprise), il explose et repart de zéro', () => {
    const h = graine(3);
    let j: JaugesWG = [0, 0, 0];
    const vus = { rubis: 0, or: 0, emeraude: 0 };
    let surprises = 0;
    for (let i = 0; i < 30000; i++) {
      const t = jouerWG(1000, h, j);
      expect(t.jauges.avant).toEqual(j);
      WAGONS_WG.forEach((w, k) => {
        const n = t.pierres.filter((p) => p.wagon === w).length;
        if (!n) expect(t.jauges.pleins[k]).toBe(t.jauges.avant[k]);
        else expect(t.jauges.pleins[k]).toBeGreaterThan(t.jauges.avant[k]);
        const plein = t.jauges.pleins[k] >= 1;
        const surprise = t.surprises.includes(w);
        // Une surprise : un wagon pas plein, rempli au moins au quart.
        if (surprise) {
          expect(plein).toBe(false);
          expect(t.jauges.pleins[k]).toBeGreaterThanOrEqual(0.25);
          surprises++;
        }
        expect(t.explosent.includes(w)).toBe(plein || surprise);
        expect(t.jauges.apres[k]).toBe(plein || surprise ? 0 : t.jauges.pleins[k]);
        if (plein || surprise) vus[w]++;
      });
      expect(!!t.gratuits).toBe(t.explosent.includes('rubis'));
      expect(!!t.bonus).toBe(t.explosent.includes('or'));
      expect(!!t.choix).toBe(t.explosent.includes('emeraude'));
      j = t.jauges.apres;
    }
    expect(vus.rubis).toBeGreaterThan(100); // 1 tour sur 204 environ
    // Environ la moitié des explosions sont des surprises.
    expect(surprises).toBeGreaterThan(0.3 * (vus.rubis + vus.or + vus.emeraude));
    expect(surprises).toBeLessThan(0.7 * (vus.rubis + vus.or + vus.emeraude));
    expect(vus.or).toBeGreaterThan(50);
    expect(vus.emeraude).toBeGreaterThan(40);
  });
  it('les free games : 10 tours, gains doublés, ni pièce ni pierre', () => {
    const h = graine(11);
    let j: JaugesWG = [0.99, 0, 0];
    let vus = 0;
    for (let i = 0; i < 20000 && vus < 20; i++) {
      const t = jouerWG(1000, h, j);
      j = [0.99, 0, 0];
      if (!t.gratuits) continue;
      vus++;
      expect(t.gratuits.tours).toHaveLength(TOURS_GRATUITS_WG);
      for (const g of t.gratuits.tours) {
        expect(g.gain).toBe(g.voies.reduce((s, v) => s + v.gain, 0) * MULTI_GRATUITS_WG);
        expect(g.grille.flat().some((c) => c.s === 'piece' || c.s === 'rubis' || c.s === 'pepite' || c.s === 'emeraude')).toBe(false);
      }
    }
    expect(vus).toBe(20);
  });
  it('les free games : un tour sur 8 environ fait un gros gain (10 fois la mise ou plus), 5 fois plus qu’au jeu d’avant', () => {
    const h = graine(23);
    const N = 100_000;
    let gros = 0;
    for (let i = 0; i < N; i++) {
      const g = tirerGrilleWG(h, true);
      if (voiesWG(g, 1, GAINS_GRATUITS_WG).reduce((s, v) => s + v.gain, 0) * MULTI_GRATUITS_WG >= 10) gros++;
    }
    // Avec les poids d'avant (4 jokers, mêmes symboles qu'au jeu de base) : 2,5 %.
    expect(gros / N).toBeGreaterThan(0.11);
    expect(gros / N).toBeLessThan(0.14);
  });
  it('le choix des jackpots : 12 sacoches, le premier jackpot trouvé 3 fois est gagné', () => {
    const h = graine(17);
    for (let i = 0; i < 3000; i++) {
      const c = jouerChoixWG(h);
      expect(c.ordre).toHaveLength(SACOCHES_CHOIX);
      expect(c.ordre.filter((x) => x === c.jackpot)).toHaveLength(3);
      const vus = c.ordre.slice(0, c.ouvertes);
      expect(vus[vus.length - 1]).toBe(c.jackpot);
      expect(vus.filter((x) => x === c.jackpot)).toHaveLength(3);
      for (const x of new Set(vus)) if (x !== c.jackpot) expect(vus.filter((y) => y === x).length).toBeLessThan(3);
    }
  });
});

describe('The Conductor’s Gold : le bonus du Contrôleur', () => {
  it('commence avec 5 tours, au moins 3 pièces, et le Contrôleur en 2 × 2 au milieu de la grille', () => {
    const h = graine(5);
    for (let i = 0; i < 300; i++) {
      const b = jouerBonusWG(1, h);
      expect(Object.keys(b.depart).length).toBeGreaterThanOrEqual(3);
      expect(b.debut).toEqual({ c: 1, r: 1 });
      expect(b.etapes[0].taille).toBe(2);
      expect(b.etapes.length).toBeGreaterThanOrEqual(TOURS_BONUS_WG);
      for (const e of b.etapes) {
        expect(e.colonne + e.taille).toBeLessThanOrEqual(COTE_BONUS_WG);
        expect(e.rangee + e.taille).toBeLessThanOrEqual(COTE_BONUS_WG);
      }
      expect(b.etapes.length).toBe(b.etapes[b.etapes.length - 1].tours);
    }
  });
  it('grandit tous les 3 billets : 3 × 3 (+3 tours), 4 × 4 (+2), 5 × 5 (+1, il couvre tout) ; +1 SPIN ajoute un tour', () => {
    const h = graine(9);
    let vu5 = 0;
    let plus = 0;
    for (let i = 0; i < 4000; i++) {
      const b = jouerBonusWG(3, h);
      let ramasses = 0;
      let attendus = TOURS_BONUS_WG;
      for (const e of b.etapes) {
        ramasses += e.arrets.reduce((s, a) => s + a.plus.length, 0);
        const palier = TAILLES_WG.indexOf(e.tailleApres);
        expect(e.billets).toBeGreaterThanOrEqual(BILLETS_PAR_PALIER * palier);
        attendus = Math.min(TOURS_MAX_BONUS_WG, TOURS_BONUS_WG + [0, 3, 5, 6][palier] + ramasses);
        expect(e.tours).toBe(attendus);
        if (e.taille === 5) {
          vu5++;
          // À 5 × 5, il couvre toute la grille.
          expect(e.colonne).toBe(0);
          expect(e.rangee).toBe(0);
        }
      }
      plus += ramasses;
      expect(b.etapes.length).toBe(attendus);
    }
    expect(vu5).toBeGreaterThan(100);
    expect(plus).toBeGreaterThan(400);
  });
  it('ne marche (case par case) que pour ramasser les billets et les +1 SPIN, et encaisse son cadre à chaque arrêt (ce qu’il encaisse quitte la grille)', () => {
    const h = graine(21);
    for (let i = 0; i < 2000; i++) {
      const b = jouerBonusWG(4, h);
      const cases: Record<string, { type: string; valeur?: number; jackpot?: string }> = { ...b.depart };
      let pos = { ...b.debut };
      let cumul = 0;
      for (const e of b.etapes) {
        const t = e.taille;
        pos = { c: Math.min(pos.c, COTE_BONUS_WG - t), r: Math.min(pos.r, COTE_BONUS_WG - t) };
        const aRamasser = new Set<string>();
        for (const n of e.nouvelles) {
          if (n.objet.type === 'billet' || n.objet.type === 'tour') aRamasser.add(n.cle);
          else cases[n.cle] = n.objet;
        }
        // Le chemin : un pas à la fois (en diagonale aussi).
        let prec = pos;
        for (const p of e.chemin) {
          expect(Math.max(Math.abs(p.c - prec.c), Math.abs(p.r - prec.r))).toBe(1);
          expect(p.c + t).toBeLessThanOrEqual(COTE_BONUS_WG);
          expect(p.r + t).toBeLessThanOrEqual(COTE_BONUS_WG);
          prec = p;
        }
        expect(e.arrets.length).toBeGreaterThanOrEqual(1);
        // Rien à ramasser : il ne bouge pas.
        if (!aRamasser.size) {
          expect(e.chemin).toEqual([]);
          expect(e.arrets.map((a) => a.pas)).toEqual([-1]);
        }
        let pieces = 0;
        const jackpots: string[] = [];
        for (const a of e.arrets) {
          const ici = a.pas >= 0 ? e.chemin[a.pas] : pos;
          const dans = (k: string) => {
            const [c, r] = k.split('-').map(Number);
            return c >= ici.c && c < ici.c + t && r >= ici.r && r < ici.r + t;
          };
          for (const k of [...a.billets, ...a.plus]) {
            expect(dans(k)).toBe(true);
            expect(aRamasser.delete(k)).toBe(true);
          }
          let p = 0;
          const j: string[] = [];
          const cles: string[] = [];
          for (const [k, o] of Object.entries(cases)) {
            if (!dans(k)) continue;
            cles.push(k);
            if (o.type === 'piece') p += o.valeur!;
            else j.push(o.jackpot!);
            delete cases[k];
          }
          expect(a.cles.sort()).toEqual(cles.sort());
          expect(a.pieces).toBeCloseTo(p, 5);
          expect(a.jackpots.sort()).toEqual(j.sort());
          pieces += p;
          jackpots.push(...j);
        }
        // Tout ce qui est à ramasser l'a été ; il finit au bout de son chemin.
        expect(aRamasser.size).toBe(0);
        pos = e.chemin.length ? e.chemin[e.chemin.length - 1] : pos;
        expect({ c: e.colonne, r: e.rangee }).toEqual(pos);
        expect(e.encaisse.pieces).toBeCloseTo(pieces, 5);
        cumul += pieces + jackpots.reduce((s, j) => s + JACKPOTS_WG[j as keyof typeof JACKPOTS_WG], 0);
        expect(e.cumul).toBeCloseTo(cumul, 1);
        expect(e.tours).toBeLessThanOrEqual(TOURS_MAX_BONUS_WG);
      }
      expect(b.total).toBeCloseTo(Math.min(5000, cumul), 1);
    }
  });
  it('le premier tour offert lance toujours le bonus du Contrôleur', () => {
    const h = graine(31);
    for (let i = 0; i < 200; i++) {
      const t = jouerWG(1000, h, [0, 0, 0], { bonus: true });
      expect(t.explosent).toContain('or');
      expect(t.bonus).not.toBeNull();
      expect(t.grille.flat().some((c) => c.s === 'pepite')).toBe(true);
    }
  });
});

describe('The Conductor’s Gold : le retour', () => {
  it('rend environ 97 % (voies ≈ 32 %, free games ≈ 21 %, bonus ≈ 28 %, jackpots ≈ 16 %) et un tour sur 2,2 gagne', () => {
    const h = graine(2026);
    const N = 400_000;
    let voies = 0;
    let gratuits = 0;
    let bonus = 0;
    let choix = 0;
    let nb = 0;
    let gagnants = 0;
    let j: JaugesWG = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const t = jouerWG(1000, h, j);
      j = t.jauges.apres;
      if (t.gain > 0) gagnants++;
      voies += t.voies.reduce((s, v) => s + v.gain, 0) / 1000;
      gratuits += (t.gratuits?.gain ?? 0) / 1000;
      choix += (t.choix?.gain ?? 0) / 1000;
      if (t.bonus) {
        nb++;
        bonus += t.bonus.total;
      }
    }
    expect(gagnants / N).toBeGreaterThan(0.44);
    expect(voies / N).toBeGreaterThan(0.3);
    expect(voies / N).toBeLessThan(0.34);
    expect(gratuits / N).toBeGreaterThan(0.18);
    expect(gratuits / N).toBeLessThan(0.25);
    expect(choix / N).toBeGreaterThan(0.11);
    expect(choix / N).toBeLessThan(0.21);
    expect(N / nb).toBeGreaterThan(190);
    expect(N / nb).toBeLessThan(270);
    const total = (voies + gratuits + bonus + choix) / N;
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThan(1.03);
  });
});
