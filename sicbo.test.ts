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

import { DUREES_SICBO, gainSicBo, lancerDes, MISES_SICBO, misesGagnantes, retourSicBo, rtpSicBo, type Des } from '../shared/sicbo';
import { creerSicBo } from '../server/sicboCasino';

describe('Sic Bo : les règles', () => {
  it('toutes les mises existent (4 simples, 14 totaux, 7 triples, 6 doubles, 15 dominos, 6 faces)', () => {
    expect(MISES_SICBO.size).toBe(4 + 14 + 7 + 6 + 15 + 6);
  });
  it('chaque mise rend entre 87 % et 97,5 % (la maison garde toujours un avantage)', () => {
    for (const cle of MISES_SICBO.keys()) {
      const r = rtpSicBo(cle);
      expect(r, cle).toBeGreaterThan(0.87);
      expect(r, cle).toBeLessThan(0.975);
    }
  });
  it('les paiements', () => {
    expect(gainSicBo('petit', [1, 2, 3])).toBe(1);
    expect(gainSicBo('petit', [2, 2, 2])).toBe(0); // un triple fait perdre Petit et Grand
    expect(gainSicBo('grand', [6, 5, 1])).toBe(1);
    expect(gainSicBo('pair', [6, 5, 1])).toBe(1);
    expect(gainSicBo('impair', [6, 6, 6])).toBe(0);
    expect(gainSicBo('total-4', [1, 1, 2])).toBe(66);
    expect(gainSicBo('total-10', [4, 3, 3])).toBe(6);
    expect(gainSicBo('triple', [4, 4, 4])).toBe(34);
    expect(gainSicBo('triple-4', [4, 4, 4])).toBe(200);
    expect(gainSicBo('triple-5', [4, 4, 4])).toBe(0);
    expect(gainSicBo('double-4', [4, 1, 4])).toBe(12);
    expect(gainSicBo('double-4', [4, 4, 4])).toBe(12);
    expect(gainSicBo('domino-1-4', [4, 1, 4])).toBe(6);
    expect(gainSicBo('domino-2-4', [4, 1, 4])).toBe(0);
    expect(gainSicBo('face-4', [4, 1, 2])).toBe(1);
    expect(gainSicBo('face-4', [4, 1, 4])).toBe(2);
    expect(gainSicBo('face-4', [4, 4, 4])).toBe(10);
    expect(retourSicBo('face-4', 1000, [4, 4, 1])).toBe(3000);
    const g = misesGagnantes([1, 2, 3]);
    for (const cle of ['petit', 'pair', 'total-6', 'domino-1-2', 'domino-1-3', 'domino-2-3', 'face-1', 'face-2', 'face-3']) expect(g).toContain(cle);
    expect(g).toHaveLength(9);
  });
  it('les dés sont équilibrés', () => {
    let x = 12345;
    const h = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), x / 2 ** 32);
    const n = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) for (const d of lancerDes(h)) n[d] += 1;
    for (let f = 1; f <= 6; f++) expect(Math.abs(n[f] - 30_000)).toBeLessThan(700);
  });
});

function monde(des: Des) {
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
  const sb = creerSicBo({ io, banque, imposer: () => des, horloge: () => maintenant });
  const h = new Map<string, Function>();
  const socket = { id: 's1', on: (e: string, f: Function) => h.set(e, f), join: () => undefined, leave: () => undefined } as any;
  sb.brancher(socket, { acces: async () => ({ uid: 'a', nom: 'Alice' }) as any, enSalon: () => true, L: (fr) => fr });
  const appel = (e: string, d?: unknown) => new Promise<any>((ok) => void h.get(e)!(d ?? {}, ok));
  return { sb, vues, soldes, appel, derniere: () => vues[vues.length - 1] };
}

describe('Sic Bo : le direct', () => {
  it('une manche entière : les dés restent cachés jusqu’au résultat, puis tout est payé une fois', async () => {
    const w = monde([3, 3, 5]);
    expect((await w.appel('casino_sb_entrer')).ok).toBe(true);
    expect((await w.appel('casino_sb_miser', { cle: 'total-11', montant: 5_000 })).ok).toBe(true);
    expect((await w.appel('casino_sb_miser', { cle: 'double-3', montant: 1_000 })).ok).toBe(true);
    expect((await w.appel('casino_sb_miser', { cle: 'petit', montant: 25_000 })).ok).toBe(true);
    expect((await w.appel('casino_sb_miser', { cle: 'total-3', montant: 1_000 })).ok).toBe(false);
    expect(w.soldes.get('a')).toBe(10_000_000 - 31_000);
    await avancer(DUREES_SICBO.mises);
    expect(w.derniere().phase).toBe('secousse');
    expect(w.derniere().des).toBeNull();
    expect((await w.appel('casino_sb_miser', { cle: 'grand', montant: 1_000 })).ok).toBe(false);
    await avancer(DUREES_SICBO.secousse);
    const v = w.derniere();
    expect(v.phase).toBe('resultat');
    expect(v.des).toEqual([3, 3, 5]);
    // total 11 : 5 000 × 7 ; double 3 : 1 000 × 13 ; petit perd (11 est grand)
    expect(v.bilan).toEqual({ mise: 31_000, gain: 48_000 });
    expect(w.soldes.get('a')).toBe(10_000_000 - 31_000 + 48_000);
    await avancer(DUREES_SICBO.resultat);
    expect(w.derniere().phase).toBe('mises');
    expect(w.derniere().historique[0]).toEqual([3, 3, 5]);
    expect((await w.appel('casino_sb_refaire')).ok).toBe(true);
    expect((await w.appel('casino_sb_annuler', { tout: true })).ok).toBe(true);
    expect(w.soldes.get('a')).toBe(10_000_000 - 31_000 + 48_000);
  });
  it('le serveur qui s’arrête en pleine manche rend les mises', async () => {
    const w = monde([1, 1, 1]);
    await w.appel('casino_sb_entrer');
    await w.appel('casino_sb_miser', { cle: 'triple-1', montant: 1_000_000 });
    await avancer(DUREES_SICBO.mises + 500);
    w.sb.rendreMisesEnCours();
    expect(w.soldes.get('a')).toBe(10_000_000);
  });
});
