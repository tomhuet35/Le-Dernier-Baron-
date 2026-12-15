import { describe, expect, it } from 'vitest';

// Une horloge factice : setTimeout et l'heure sont pilotés par le test.
let maintenant = 0;
let file: { t: number; f: () => void; id: number }[] = [];
let k = 0;
(globalThis as any).setTimeout = (f: () => void, ms: number) => {
  const t = { t: maintenant + ms, f, id: ++k, unref: () => undefined };
  file.push(t);
  return t;
};
(globalThis as any).clearTimeout = (x: any) => (file = file.filter((t) => t !== x));
async function avancer(ms: number) {
  const fin = maintenant + ms;
  for (;;) {
    await Promise.resolve();
    file.sort((a, b) => a.t - b.t);
    const t = file[0];
    if (!t || t.t > fin) break;
    file.shift();
    maintenant = t.t;
    t.f();
  }
  maintenant = fin;
}

import { CLES_DUEL, DUREES_DUEL, issueDuel, misesGagnantesDuel, nouveauSabot, retourDuel, rtpDuel } from '../shared/duel';
import { creerDuel } from '../server/duelCasino';

/** Une carte : rang (1 = As … 13 = Roi), couleur (0 ♠, 1 ♥, 2 ♦, 3 ♣). */
const C = (rang: number, couleur = 0) => couleur * 13 + rang - 1;

describe('Duel du Baron : les règles', () => {
  it('la plus haute carte gagne, l’As est la plus petite', () => {
    expect(issueDuel({ dragon: C(13), tigre: C(12) })).toBe('dragon');
    expect(issueDuel({ dragon: C(1), tigre: C(2) })).toBe('tigre');
    expect(issueDuel({ dragon: C(7, 0), tigre: C(7, 2) })).toBe('egalite');
  });
  it('les paiements', () => {
    expect(retourDuel('dragon', 1000, { dragon: C(10), tigre: C(4) })).toBe(2000);
    expect(retourDuel('tigre', 1000, { dragon: C(10), tigre: C(4) })).toBe(0);
    // Égalité : la moitié du Dragon et du Tigre est rendue, l'égalité paie 11:1, l'assortie 50:1.
    expect(retourDuel('dragon', 1000, { dragon: C(9, 1), tigre: C(9, 2) })).toBe(500);
    expect(retourDuel('egalite', 1000, { dragon: C(9, 1), tigre: C(9, 2) })).toBe(12_000);
    expect(retourDuel('assortie', 1000, { dragon: C(9, 1), tigre: C(9, 2) })).toBe(0);
    expect(retourDuel('assortie', 1000, { dragon: C(9, 1), tigre: C(9, 1) })).toBe(51_000);
    // Grand (8 à Roi) et Petit (As à 6) : le 7 fait perdre les deux.
    expect(retourDuel('dragon-grand', 1000, { dragon: C(8), tigre: C(2) })).toBe(2000);
    expect(retourDuel('dragon-petit', 1000, { dragon: C(7), tigre: C(2) })).toBe(0);
    expect(retourDuel('dragon-grand', 1000, { dragon: C(7), tigre: C(2) })).toBe(0);
    expect(retourDuel('tigre-petit', 1000, { dragon: C(8), tigre: C(1) })).toBe(2000);
    expect(misesGagnantesDuel({ dragon: C(12), tigre: C(3) })).toEqual(['dragon', 'dragon-grand', 'tigre-petit']);
  });
  it('chaque mise rend entre 85 % et 97 %', () => {
    for (const cle of CLES_DUEL) {
      const r = rtpDuel(cle);
      expect(r, cle).toBeGreaterThan(0.85);
      expect(r, cle).toBeLessThan(0.97);
    }
    expect(rtpDuel('dragon')).toBeCloseTo(rtpDuel('tigre'), 9);
  });
  it('le sabot : 8 jeux complets, bien mélangés', () => {
    let x = 7;
    const h = (n: number) => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), Math.floor((x / 2 ** 32) * n));
    const s = nouveauSabot(h);
    expect(s).toHaveLength(416);
    const compte = new Array(52).fill(0);
    for (const c of s) compte[c] += 1;
    expect(compte.every((n) => n === 8)).toBe(true);
    expect(s.slice(0, 20).join()).not.toBe(Array.from({ length: 20 }, (_, i) => i).join());
  });
});

function monde(cartes: { dragon: number; tigre: number }) {
  maintenant = 0;
  file = [];
  const vues: any[] = [];
  const io = { to: () => ({ emit: (_e: string, v: any) => vues.push(v) }) } as any;
  const soldes = new Map<string, number>([['a', 10_000_000]]);
  const banque = {
    solde: (u: string) => soldes.get(u) ?? 0,
    debiter: (u: string, m: number) => ((soldes.get(u) ?? 0) >= m ? (soldes.set(u, (soldes.get(u) ?? 0) - m), true) : false),
    crediter: (u: string, m: number) => soldes.set(u, (soldes.get(u) ?? 0) + m),
    rembourser: (u: string, m: number) => soldes.set(u, (soldes.get(u) ?? 0) + m),
    joueur: () => ({ nom: 'Alice', avatar: 1 }),
  } as any;
  const d = creerDuel({ io, banque, imposer: () => cartes, horloge: () => maintenant });
  const h = new Map<string, Function>();
  const socket = { id: 's1', on: (e: string, f: Function) => h.set(e, f), join: () => undefined, leave: () => undefined } as any;
  d.brancher(socket, { acces: async () => ({ uid: 'a', nom: 'Alice' }) as any, enSalon: () => true, L: (fr) => fr });
  const appel = (e: string, x?: unknown) => new Promise<any>((ok) => void h.get(e)!(x ?? {}, ok));
  return { d, vues, soldes, appel, derniere: () => vues[vues.length - 1] };
}

describe('Duel du Baron : le direct', () => {
  it('une manche entière : les cartes cachées pendant les mises, tout payé une fois', async () => {
    const w = monde({ dragon: C(5, 1), tigre: C(5, 1) });
    expect((await w.appel('casino_dt_entrer')).ok).toBe(true);
    expect(w.derniere().cartes).toBeNull();
    expect((await w.appel('casino_dt_miser', { cle: 'dragon', montant: 100_000 })).ok).toBe(true);
    expect((await w.appel('casino_dt_miser', { cle: 'assortie', montant: 5_000 })).ok).toBe(true);
    expect((await w.appel('casino_dt_miser', { cle: 'tigre-petit', montant: 25_000 })).ok).toBe(true);
    expect((await w.appel('casino_dt_miser', { cle: 'pas-une-mise', montant: 5_000 })).ok).toBe(false);
    expect(w.derniere().parts.dragon).toBe(100);
    await avancer(DUREES_DUEL.mises);
    expect(w.derniere().phase).toBe('tirage');
    expect(w.derniere().cartes).toEqual({ dragon: C(5, 1), tigre: C(5, 1) });
    expect((await w.appel('casino_dt_miser', { cle: 'tigre', montant: 1_000 })).ok).toBe(false);
    await avancer(DUREES_DUEL.tirage);
    const v = w.derniere();
    expect(v.phase).toBe('resultat');
    // Dragon : moitié rendue (50 000) ; assortie : 5 000 × 51 ; Tigre petit (un 5) : 25 000 × 2.
    expect(v.bilan).toEqual({ mise: 130_000, gain: 50_000 + 255_000 + 50_000 });
    expect(w.soldes.get('a')).toBe(10_000_000 - 130_000 + 355_000);
    expect(v.historique).toEqual(['egalite']);
    await avancer(DUREES_DUEL.resultat);
    expect(w.derniere().phase).toBe('mises');
    expect(w.derniere().restantes).toBe(416);
    expect((await w.appel('casino_dt_refaire')).ok).toBe(true);
    expect((await w.appel('casino_dt_annuler', { tout: true })).ok).toBe(true);
    expect(w.soldes.get('a')).toBe(10_000_000 - 130_000 + 355_000);
  });
  it('le serveur qui s’arrête en pleine manche rend les mises', async () => {
    const w = monde({ dragon: C(2), tigre: C(9) });
    await w.appel('casino_dt_entrer');
    await w.appel('casino_dt_miser', { cle: 'dragon', montant: 1_000_000 });
    await avancer(DUREES_DUEL.mises + 300);
    w.d.rendreMisesEnCours();
    expect(w.soldes.get('a')).toBe(10_000_000);
  });
});
