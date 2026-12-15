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

import { DUREES_ECLAIR, dureeFoudre, MULTIPLICATEURS_ECLAIR, retourEclair, rtpPleinEclair, tirerEclairs, type Eclair } from '../shared/eclair';
import { MISES_ROULETTE } from '../shared/rouletteCasino';
import { creerEclair } from '../server/eclairCasino';

/** Un hasard reproductible dans [0, 1). */
function graine(s: number) {
  let x = s >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

describe('Roulette Éclair : les règles', () => {
  it('le plein rend ≈ 97,3 %, comme toutes les autres mises', () => {
    expect(rtpPleinEclair()).toBeGreaterThan(0.968);
    expect(rtpPleinEclair()).toBeLessThan(0.976);
    for (const m of MISES_ROULETTE.values()) if (m.type !== 'plein') expect((m.numeros.length * (m.paiement + 1)) / 37).toBeCloseTo(36 / 37, 9);
  });
  it('la foudre : 1 à 5 numéros différents, des multiplicateurs de la table', () => {
    const h = graine(7);
    const compte = new Map<number, number>();
    for (let i = 0; i < 20_000; i++) {
      const e = tirerEclairs(h);
      expect(e.length).toBeGreaterThanOrEqual(1);
      expect(e.length).toBeLessThanOrEqual(5);
      expect(new Set(e.map((x) => x.n)).size).toBe(e.length);
      for (const x of e) {
        expect(x.n).toBeGreaterThanOrEqual(0);
        expect(x.n).toBeLessThanOrEqual(36);
        expect(MULTIPLICATEURS_ECLAIR.map((m) => m.x)).toContain(x.x);
        compte.set(x.n, (compte.get(x.n) ?? 0) + 1);
      }
    }
    // Tous les numéros sont foudroyés à peu près aussi souvent (≈ 1 270 fois chacun).
    expect(compte.size).toBe(37);
    for (const c of compte.values()) expect(Math.abs(c - (20_000 * 2.35) / 37)).toBeLessThan(200);
  });
  it('les paiements : plein à 29, foudroyé au multiplicateur, pas de partage sur le zéro', () => {
    const foudre: Eclair[] = [{ n: 17, x: 300 }];
    expect(retourEclair('plein-17', 1000, 17, foudre)).toBe(301_000);
    expect(retourEclair('plein-17', 1000, 17, [])).toBe(30_000);
    expect(retourEclair('plein-5', 1000, 17, foudre)).toBe(0);
    expect(retourEclair('cheval-17-20', 1000, 17, foudre)).toBe(18_000);
    expect(retourEclair('rouge', 1000, 17, foudre)).toBe(0);
    expect(retourEclair('noir', 1000, 17, foudre)).toBe(2000);
    expect(retourEclair('rouge', 1000, 0, foudre)).toBe(0);
    expect(retourEclair('plein-0', 1000, 0, [{ n: 0, x: 1000 }])).toBe(1_001_000);
  });
  it('un million de manches simulées : le plein rend entre 95 % et 99,5 %', () => {
    const h = graine(2026);
    let mise = 0;
    let retour = 0;
    for (let i = 0; i < 1_000_000; i++) {
      const e = tirerEclairs(h);
      const sorti = Math.floor(h() * 37);
      mise += 1;
      retour += retourEclair(`plein-${Math.floor(h() * 37)}`, 1, sorti, e);
    }
    expect(retour / mise).toBeGreaterThan(0.95);
    expect(retour / mise).toBeLessThan(0.995);
  });
});

function monde(impose: { eclairs: Eclair[]; numero: number }) {
  maintenant = 0;
  file = [];
  const vues: any[] = [];
  const annonces: any[] = [];
  const io = { to: () => ({ emit: (_e: string, v: any) => vues.push(v) }) } as any;
  const soldes = new Map<string, number>([['a', 10_000_000]]);
  const banque = {
    solde: (u: string) => soldes.get(u) ?? 0,
    debiter: (u: string, m: number) => ((soldes.get(u) ?? 0) >= m ? (soldes.set(u, (soldes.get(u) ?? 0) - m), true) : false),
    crediter: (u: string, m: number) => soldes.set(u, (soldes.get(u) ?? 0) + m),
    rembourser: (u: string, m: number) => soldes.set(u, (soldes.get(u) ?? 0) + m),
    joueur: () => ({ nom: 'Alice', avatar: 1 }),
  } as any;
  const ec = creerEclair({ io, banque, imposer: () => impose, horloge: () => maintenant, annoncer: (a) => annonces.push(a) });
  const h = new Map<string, Function>();
  const socket = { id: 's1', on: (e: string, f: Function) => h.set(e, f), join: () => undefined, leave: () => undefined } as any;
  ec.brancher(socket, { acces: async () => ({ uid: 'a', nom: 'Alice' }) as any, enSalon: () => true, L: (fr) => fr });
  const appel = (e: string, d?: unknown) => new Promise<any>((ok) => void h.get(e)!(d ?? {}, ok));
  return { ec, vues, soldes, annonces, appel, derniere: () => vues[vues.length - 1] };
}

describe('Roulette Éclair : le direct', () => {
  it('une manche entière : mises, foudre, bille, résultat payé une fois', async () => {
    const w = monde({ eclairs: [{ n: 17, x: 200 }, { n: 4, x: 50 }], numero: 17 });
    const r = await w.appel('casino_ec_entrer');
    expect(r.ok).toBe(true);
    expect(r.eclair.phase).toBe('mises');
    expect(r.eclair.eclairs).toEqual([]);
    expect((await w.appel('casino_ec_miser', { cle: 'plein-17', montant: 5_000 })).ok).toBe(true);
    expect((await w.appel('casino_ec_miser', { cle: 'noir', montant: 25_000 })).ok).toBe(true);
    expect((await w.appel('casino_ec_miser', { cle: 'pas-une-mise', montant: 5_000 })).ok).toBe(false);
    expect((await w.appel('casino_ec_miser', { cle: 'rouge', montant: 1234 })).ok).toBe(false);
    expect(w.soldes.get('a')).toBe(10_000_000 - 30_000);
    expect(w.derniere().mesJetons).toEqual([{ cle: 'plein-17', montant: 5_000 }, { cle: 'noir', montant: 25_000 }]);
    // La foudre : les éclairs partent, pas encore le numéro.
    await avancer(DUREES_ECLAIR.mises);
    expect(w.derniere().phase).toBe('foudre');
    expect(w.derniere().eclairs).toEqual([{ n: 17, x: 200 }, { n: 4, x: 50 }]);
    expect(w.derniere().tirage).toBeNull();
    expect((await w.appel('casino_ec_miser', { cle: 'plein-4', montant: 5_000 })).ok).toBe(false);
    await avancer(dureeFoudre(2));
    expect(w.derniere().phase).toBe('tour');
    expect(w.derniere().tirage).toBe(17);
    expect(w.soldes.get('a')).toBe(10_000_000 - 30_000);
    await avancer(DUREES_ECLAIR.tour);
    const v = w.derniere();
    expect(v.phase).toBe('resultat');
    // 5 000 × 201 + 25 000 × 2
    expect(v.bilan).toEqual({ mise: 30_000, gain: 1_055_000, foudre: 200 });
    expect(w.soldes.get('a')).toBe(10_000_000 - 30_000 + 1_055_000);
    expect(v.historique[0]).toEqual({ n: 17, x: 200 });
    expect(w.annonces).toHaveLength(1);
    // Le résultat dure plus longtemps quand la foudre a payé, puis une nouvelle manche s'ouvre.
    await avancer(DUREES_ECLAIR.resultatFoudre);
    expect(w.derniere().phase).toBe('mises');
    expect(w.derniere().numero).toBe(2);
    expect(w.soldes.get('a')).toBe(10_000_000 - 30_000 + 1_055_000);
    // Refaire : les mises de la manche précédente.
    expect((await w.appel('casino_ec_refaire')).ok).toBe(true);
    expect(w.derniere().mesJetons).toEqual([{ cle: 'plein-17', montant: 5_000 }, { cle: 'noir', montant: 25_000 }]);
    // Doubler, puis tout annuler : tout est rendu.
    expect((await w.appel('casino_ec_doubler')).ok).toBe(true);
    expect(w.derniere().mesJetons).toEqual([{ cle: 'plein-17', montant: 10_000 }, { cle: 'noir', montant: 50_000 }]);
    expect((await w.appel('casino_ec_annuler', { tout: true })).ok).toBe(true);
    expect(w.soldes.get('a')).toBe(10_000_000 - 30_000 + 1_055_000);
  });
  it('le serveur qui s’arrête en pleine manche rend les mises', async () => {
    const w = monde({ eclairs: [{ n: 3, x: 100 }], numero: 9 });
    await w.appel('casino_ec_entrer');
    await w.appel('casino_ec_miser', { cle: 'plein-3', montant: 1_000_000 });
    await avancer(DUREES_ECLAIR.mises + 500);
    w.ec.rendreMisesEnCours();
    expect(w.soldes.get('a')).toBe(10_000_000);
  });
  it('sans spectateur, le direct s’arrête', async () => {
    const w = monde({ eclairs: [{ n: 3, x: 100 }], numero: 9 });
    await w.appel('casino_ec_entrer');
    expect(w.ec.resume().enDirect).toBe(true);
    await w.appel('casino_ec_quitter');
    await avancer(DUREES_ECLAIR.mises + dureeFoudre(1) + DUREES_ECLAIR.tour + DUREES_ECLAIR.resultat + 10);
    expect(w.ec.resume().enDirect).toBe(false);
  });
});
