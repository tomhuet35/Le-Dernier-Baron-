import { describe, expect, it } from 'vitest';
import { creerTablesPoker, type BanquePoker } from '../server/tablesPoker';

/** Une table de poker complète, sans serveur : un faux io, une fausse banque, un faux téléphone. */
function monter(soldeDepart = 100_000_000) {
  const solde = new Map([['u1', soldeDepart]]);
  const notes: { mise: number; gain: number }[] = [];
  const banque: BanquePoker = {
    solde: (uid) => solde.get(uid) ?? 0,
    ouvert: () => true,
    miseMax: () => 1_000_000_000,
    prendre: (uid, m) => {
      if ((solde.get(uid) ?? 0) < m) return false;
      solde.set(uid, solde.get(uid)! - m);
      return true;
    },
    rendre: (uid, m) => void solde.set(uid, (solde.get(uid) ?? 0) + m),
    noterMain: (_uid, mise, gain) => void notes.push({ mise, gain }),
    joueur: () => ({ nom: 'Lucas', avatar: 1 }),
  };
  const vues: any[] = [];
  const io: any = { to: () => ({ emit: (ev: string, v: unknown) => ev === 'casino_pk' && vues.push(v) }) };
  let k = 0;
  const tables = creerTablesPoker({ io, banque, delais: { decision: 300, bot: 5, pause: 20, abattage: 20, donne: 0, absence: 60_000 }, hasard: (n) => (k = (k * 7 + 3) % 9973) % n, aleatoire: () => ((k = (k * 13 + 7) % 9973) / 9973) });
  const h: Record<string, (d: unknown, r?: (x: any) => void) => void> = {};
  const socket: any = { id: 's1', on: (e: string, f: any) => (h[e] = f) };
  tables.brancher(socket, { acces: async () => ({ uid: 'u1', nom: 'Lucas', email: '' }) as any, enSalon: () => true, L: (fr) => fr });
  const appel = (e: string, d?: unknown) => new Promise<any>((ok) => h[e](d, ok));
  return { tables, solde, notes, vues, appel };
}
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

describe('Tables de poker', () => {
  it('prend la cave, joue des mains contre les bots, rend le tapis en se levant : rien ne se perd', async () => {
    const { tables, solde, notes, vues, appel } = monter();
    const r = await appel('casino_pk_creer', { palier: 0, cave: 2_000_000 });
    expect(r.ok).toBe(true);
    // Le salon complète la table (3 à 5 joueurs), et rien ne les distingue d'un vrai joueur.
    expect(r.table.places.length).toBeGreaterThanOrEqual(4);
    expect(r.table.places.every((p: any) => p.bot === false)).toBe(true);
    expect(solde.get('u1')).toBe(98_000_000);
    const fin = Date.now() + 4000;
    while (Date.now() < fin && new Set(vues.map((v) => v.numero)).size < 6) {
      const v = vues.at(-1);
      if (v?.choix) await appel('casino_pk_action', { type: v.choix.parole ? 'parole' : 'suivre' });
      await pause(5);
    }
    expect(new Set(vues.map((v) => v.numero)).size).toBeGreaterThanOrEqual(3);
    // Attendre une fin de main pour se lever avec un tapis net.
    let v = vues.at(-1);
    const limite = Date.now() + 4000;
    while (Date.now() < limite && v.phase !== 'fin' && v.phase !== 'attente') {
      if (v.choix) await appel('casino_pk_action', { type: 'coucher' });
      await pause(5);
      v = vues.at(-1);
    }
    const tapis = v.places.find((p: any) => p.moi).tapis;
    await appel('casino_pk_quitter');
    expect(solde.get('u1')).toBe(98_000_000 + tapis);
    // Chaque main notée : ce qui a été engagé et ramassé explique l'écart (commission comprise, au plus).
    const net = notes.reduce((s, n) => s + n.gain - n.mise, 0);
    expect(tapis - 2_000_000).toBe(net);
    tables.fermer();
  });

  it('refuse une cave trop grosse pour le solde, une table fermée, une action hors de son tour', async () => {
    const { tables, appel } = monter(500_000);
    expect((await appel('casino_pk_creer', { palier: 0 })).erreur).toMatch(/grosses blindes/);
    expect((await appel('casino_pk_rejoindre', { code: 'ZZZZ' })).erreur).toMatch(/fermée/);
    expect((await appel('casino_pk_action', { type: 'parole' })).erreur).toMatch(/pas ton tour/);
    tables.fermer();
  });

  it('ouvre une table privée : seul, sans autre joueur, absente de la liste, et une cave ramenée au solde', async () => {
    const { tables, solde, vues, appel } = monter(3_000_000);
    const r = await appel('casino_pk_creer', { palier: 0, cave: 2_000_000, privee: true });
    expect(r.ok).toBe(true);
    expect(r.table.places.length).toBe(1);
    expect(tables.resume()).toEqual([]);
    await pause(50);
    expect(vues.at(-1).phase).toBe('attente');
    expect(solde.get('u1')).toBe(1_000_000);
    await appel('casino_pk_quitter');
    expect(solde.get('u1')).toBe(3_000_000);
    tables.fermer();
  });

  it('rend tout à l’arrêt du serveur (tapis et mises engagées)', async () => {
    const { tables, solde, appel } = monter();
    await appel('casino_pk_creer', { palier: 0, cave: 2_000_000 });
    tables.rendreMisesEnCours();
    expect(solde.get('u1')).toBe(100_000_000);
    tables.fermer();
  });
});
