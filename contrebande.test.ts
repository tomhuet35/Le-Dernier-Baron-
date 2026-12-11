import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authentificationTest, creerServiceComptes, stockageMemoire } from '../server/comptes';
import { demarrerServeur } from '../server/serveur';

import {
  BRAQUAGE_SF,
  CHANCE_JETONS_SF,
  CHANCE_SCATTER_SF,
  FOREUSE_SF,
  JACKPOTS_SF,
  GAINS_SF,
  GAIN_MAX_SF,
  LIGNES_SF,
  LIVRAISON_SF,
  MULTIS_GRATUITS_SF,
  NB_LIGNES_SF,
  PAYANTS_SF,
  POIDS_BASE_SF,
  RANGEES_SF,
  RELANCE_GRATUITS_SF,
  SCATTER_SF,
  TOURS_GRATUITS_MAX_SF,
  jetonsSF,
  jouerBraquageSF,
  jouerForeuseSF,
  jouerGratuitsSF,
  jouerSF,
  lignesSF,
  scattersSF,
  tirerGrilleSF,
  type CaseSF,
  type GrilleSF,
  type HistoriqueSF,
  type JetonSF,
  type SymboleSF,
  type TourServeurSF,
} from '../shared/contrebande';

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
const G = (lignes: SymboleSF[][]): GrilleSF => [0, 1, 2, 3, 4].map((r) => lignes.map((l) => ({ s: l[r] }) as CaseSF));
const MISE = 1_000;
const parLigne = MISE / NB_LIGNES_SF;

describe('The Smuggler’s Fortune : les lignes', () => {
  it('20 lignes fixes, toutes différentes, une case par rouleau', () => {
    expect(LIGNES_SF).toHaveLength(20);
    expect(new Set(LIGNES_SF.map((l) => l.join(''))).size).toBe(20);
    for (const l of LIGNES_SF) expect(l.every((x) => x >= 0 && x < RANGEES_SF)).toBe(true);
  });

  it('paie de gauche à droite, 3 symboles au moins, le Médaillon remplace les symboles classiques', () => {
    const g = G([
      ['duchesse', 'caisse', 'montre', 'bijoux', 'bouteille'],
      ['baron', 'wild', 'baron', 'baron', 'docker'],
      ['caisse', 'montre', 'bijoux', 'wild', 'caisse'],
    ]);
    const l = lignesSF(g, MISE);
    // Ligne 1 (milieu) : Baron, Médaillon, Baron, Baron = 4 Barons.
    expect(l.find((x) => x.ligne === 1)).toMatchObject({ symbole: 'baron', nombre: 4, gain: GAINS_SF.baron[1] * parLigne, wilds: ['1-1'] });
    // Ligne 2 (haut) : Duchesse puis Caisse : rien.
    expect(l.find((x) => x.ligne === 2)).toBeUndefined();
    // Le total vaut la somme des lignes.
    expect(l.every((x) => x.gain === GAINS_SF[x.symbole][x.nombre - 3] * parLigne)).toBe(true);
  });

  it('ni le Manifeste ni les jetons ne paient sur les lignes, et ils coupent une ligne', () => {
    const g = G([
      ['scatter', 'baron', 'baron', 'baron', 'baron'],
      ['baron', 'baron', 'braquage', 'baron', 'baron'],
      ['inspecteur', 'inspecteur', 'inspecteur', 'scatter', 'inspecteur'],
    ]);
    const l = lignesSF(g, MISE);
    expect(l.find((x) => x.ligne === 2)).toBeUndefined(); // commence par un Manifeste
    expect(l.find((x) => x.ligne === 1)).toBeUndefined(); // coupée au 3e rouleau par un jeton
    expect(l.find((x) => x.ligne === 3)).toMatchObject({ symbole: 'inspecteur', nombre: 3 });
    expect(scattersSF(g)).toEqual(['0-0', '3-2']);
    expect(jetonsSF(g).braquage).toEqual(['2-1']);
  });

  it('le Médaillon ne tombe jamais sur le premier rouleau ; au plus un Manifeste et un jeton par rouleau', () => {
    const h = graine(5);
    for (let i = 0; i < 20_000; i++) {
      const g = tirerGrilleSF(h, i % 4 === 0);
      expect(g[0].some((c) => c.s === 'wild')).toBe(false);
      for (const col of g) {
        expect(col.filter((c) => c.s === 'scatter').length).toBeLessThanOrEqual(1);
        expect(col.filter((c) => c.s === 'braquage' || c.s === 'foreuse').length).toBeLessThanOrEqual(1);
      }
      // Pas de jeton pendant les Free Spins, et pas de bouteille.
      if (i % 4 === 0) expect(g.flat().some((c) => c.s === 'braquage' || c.s === 'foreuse' || c.s === 'bouteille')).toBe(false);
    }
  });
});

describe('The Smuggler’s Fortune : Manifestes et Free Spins', () => {
  it('3, 4 ou 5 Manifestes : 10, 12 ou 15 Free Spins, et leur gain', () => {
    for (const n of [3, 4, 5]) {
      const t = jouerSF(MISE, graine(n), { scatters: n });
      expect(t.scatters).toHaveLength(n);
      expect(t.gainScatter).toBe(SCATTER_SF.gains[n - 3] * MISE);
      expect(t.gratuits?.depart).toBe(SCATTER_SF.tours[n - 3]);
      expect(t.gratuits!.tours.length).toBeGreaterThanOrEqual(SCATTER_SF.tours[n - 3]);
    }
  });

  it('le multiplicateur monte d’un cran par Médaillon, ne redescend jamais, et multiplie les lignes', () => {
    const h = graine(17);
    for (let k = 0; k < 400; k++) {
      const g = jouerGratuitsSF(10, MISE, h);
      let cran = 0;
      let total = 10;
      g.tours.forEach((t, i) => {
        expect(t.cranAvant).toBe(cran);
        expect(t.cran).toBe(Math.min(MULTIS_GRATUITS_SF.length - 1, cran + t.wilds.length));
        expect(t.multi).toBe(MULTIS_GRATUITS_SF[t.cran]);
        expect(t.gain).toBe(t.lignes.reduce((s, x) => s + x.gain, 0) * t.multi + t.gainScatter);
        // La Livraison d'ouverture : toujours au premier tour.
        if (i === 0 && LIVRAISON_SF.ouverture) expect(t.livraison?.length).toBeGreaterThan(0);
        for (const c of t.livraison ?? []) expect(Number(c.split('-')[0])).toBeGreaterThan(0);
        if (t.scatters.length >= 3) expect(t.plus).toBe(Math.min(RELANCE_GRATUITS_SF, TOURS_GRATUITS_MAX_SF - total));
        total += t.plus;
        expect(t.total).toBe(total);
        cran = t.cran;
      });
      expect(g.tours).toHaveLength(total);
      expect(g.gain).toBe(g.tours.reduce((s, t) => s + t.gain, 0));
    }
  });
});

describe('The Smuggler’s Fortune : les bonus', () => {
  it('le Braquage : 9 caisses, autant de choix que de jetons, +1 CHOIX en donne un de plus, multiplicateurs additionnés', () => {
    const h = graine(31);
    for (let k = 0; k < 3000; k++) {
      const n = 3 + (k % 3);
      const b = jouerBraquageSF(n, MISE, h);
      expect(b.ordre).toHaveLength(BRAQUAGE_SF.caisses);
      const compte = (t: string) => b.ordre.filter((c) => c.type === t).length;
      expect(compte('gain')).toBe(4);
      expect(compte('multi')).toBe(2);
      expect(compte('choix')).toBe(1);
      expect(compte('vide') + compte('rare')).toBe(2);
      const vues = b.ordre.slice(0, b.ouvertes);
      const choix = vues.filter((c) => c.type === 'choix').length;
      expect(b.ouvertes).toBe(Math.min(9, n + choix));
      const multis = vues.flatMap((c) => (c.type === 'multi' ? [c.x] : []));
      expect(b.multi).toBe(multis.length ? multis.reduce((s, x) => s + x, 0) : 1);
      const gains = vues.reduce((s, c) => s + (c.type === 'gain' ? c.x : 0), 0);
      const rare = vues.find((c) => c.type === 'rare');
      expect(b.x).toBe(gains * b.multi + (rare && rare.type === 'rare' ? rare.x : 0));
      expect(b.gain).toBe(Math.round(b.x * MISE));
    }
  });

  it('un jackpot imposé (essais) est dans une caisse ouverte', () => {
    for (const j of ['mini', 'minor', 'major', 'grand'] as const) {
      const t = jouerSF(MISE, graine(41), { jackpot: j });
      expect(t.braquage?.jackpot).toBe(j);
    }
  });

  it('la Foreuse : le palier de l’étage atteint, et au 5e le Coffre final avec son jackpot', () => {
    const h = graine(5);
    const vus = new Set<number>();
    for (let k = 0; k < 20_000; k++) {
      const n = 3 + (k % 3);
      const f = jouerForeuseSF(n, MISE, h);
      vus.add(f.etage);
      expect(f.etage).toBeGreaterThanOrEqual(1);
      expect(f.etage).toBeLessThanOrEqual(5);
      expect(f.palier).toBe(FOREUSE_SF.paliers[f.etage - 1]);
      expect(!!f.jackpot).toBe(f.etage === 5);
      expect(f.rare).toBe(f.jackpot ? JACKPOTS_SF.montants[f.jackpot] : 0);
      expect(f.gain).toBe(Math.round((f.palier + f.rare) * MISE));
    }
    expect(vus.size).toBe(5);
    // Plus de jetons, plus profond en moyenne.
    const moyenne = (n: number) => {
      let t = 0;
      for (let k = 0; k < 20_000; k++) t += jouerForeuseSF(n, 1, h).etage;
      return t / 20_000;
    };
    expect(moyenne(4)).toBeGreaterThan(moyenne(3));
    expect(moyenne(5)).toBeGreaterThan(moyenne(4));
    expect(jouerForeuseSF(3, MISE, h, { etage: 2 })).toMatchObject({ etage: 2, jackpot: null, gain: FOREUSE_SF.paliers[1] * MISE });
    expect(jouerForeuseSF(3, MISE, h, { jackpot: 'grand' })).toMatchObject({ etage: 5, jackpot: 'grand' });
  });
});

describe('The Smuggler’s Fortune : un tour', () => {
  it('3 jetons du même bonus le lancent ; le gain du tour est la somme de tout, plafonnée', () => {
    const h = graine(43);
    for (let k = 0; k < 30_000; k++) {
      const t = jouerSF(MISE, h);
      const n = (j: JetonSF) => t.jetons[j].length;
      expect(!!t.braquage).toBe(n('braquage') >= 3);
      expect(!!t.foreuse).toBe(n('foreuse') >= 3);
      expect(!!t.gratuits).toBe(t.scatters.length >= 3);
      const brut = t.gainLignes + t.gainScatter + (t.gratuits?.gain ?? 0) + (t.braquage?.gain ?? 0) + (t.foreuse?.gain ?? 0);
      expect(t.gain).toBe(Math.min(brut, GAIN_MAX_SF * MISE));
      expect(t.plafonne).toBe(brut > GAIN_MAX_SF * MISE);
    }
  });

  it('les tours imposés de l’interface de test', () => {
    const g = jouerSF(MISE, graine(3), { gros: true });
    expect(g.lignes.filter((l) => l.symbole === 'baron' && l.nombre === 5).length).toBeGreaterThanOrEqual(5);
    for (const j of ['braquage', 'foreuse'] as const) for (const n of [3, 4, 5]) expect(jouerSF(MISE, graine(n), { [j]: n }).jetons[j]).toHaveLength(n);
    expect(jouerSF(MISE, graine(9), { scatters: 3, livraison: true }).gratuits?.tours[0].livraison?.length).toBeGreaterThan(0);
  });

  it('retour moyen entre 97,2 % et 98,3 % (calcul exact des lignes, des Manifestes et de la Foreuse ; Free Spins et Braquage simulés)', () => {
    const C = (n: number, k: number) => {
      let r = 1;
      for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
      return r;
    };
    const binom = (p: number, k: number) => C(5, k) * p ** k * (1 - p) ** (5 - k);
    const T = Object.values(CHANCE_JETONS_SF).reduce((a, b) => a + b, 0);
    const special = (CHANCE_SCATTER_SF + T) / RANGEES_SF;
    const p = (r: number, s: string) => {
      const w = POIDS_BASE_SF[r] as Record<string, number>;
      return ((w[s] ?? 0) / Object.values(w).reduce((a, b) => a + b, 0)) * (1 - special);
    };
    let lignes = 0;
    for (const s of PAYANTS_SF) {
      const q = [1, 2, 3, 4].map((r) => p(r, s) + p(r, 'wild'));
      const auMoins = [1, q[0], q[0] * q[1], q[0] * q[1] * q[2], q[0] * q[1] * q[2] * q[3]];
      for (const n of [3, 4, 5]) lignes += p(0, s) * (auMoins[n - 1] - (n < 5 ? auMoins[n] : 0)) * GAINS_SF[s][n - 3];
    }
    const pScat = [3, 4, 5].map((k) => binom(CHANCE_SCATTER_SF, k));
    const manifestes = pScat.reduce((a, x, i) => a + x * SCATTER_SF.gains[i], 0);
    const h = graine(2024);
    const fs = SCATTER_SF.tours.map((n, i) => {
      const k = i === 0 ? 120_000 : 30_000;
      let tot = 0;
      for (let j = 0; j < k; j++) tot += jouerGratuitsSF(n, MISE, h).gain / MISE;
      return tot / k;
    });
    const gratuits = pScat.reduce((a, x, i) => a + x * fs[i], 0);
    const pJ = (j: JetonSF, k: number) => binom(CHANCE_JETONS_SF[j], k);
    const braquage = [3, 4, 5].reduce((s, k) => {
      let tot = 0;
      for (let j = 0; j < 60_000; j++) tot += jouerBraquageSF(k, 1, h).x;
      return s + pJ('braquage', k) * (tot / 60_000);
    }, 0);
    const totJ = JACKPOTS_SF.poids.reduce((x, [, w]) => x + w, 0);
    const jp = JACKPOTS_SF.poids.reduce((x, [j, w]) => x + (JACKPOTS_SF.montants[j] * w) / totJ, 0);
    const foreuse = [3, 4, 5].reduce((s, k, i) => {
      const poids = FOREUSE_SF.arret[i];
      const t = poids.reduce((x, y) => x + y, 0);
      return s + pJ('foreuse', k) * poids.reduce((x, w, e) => x + (w / t) * (FOREUSE_SF.paliers[e] + (e === 4 ? jp : 0)), 0);
    }, 0);
    const rtp = lignes + manifestes + gratuits + braquage + foreuse;
    expect(rtp).toBeGreaterThan(0.972);
    expect(rtp).toBeLessThan(0.983);
    // Les lignes rapportent environ la moitié ; chaque bonus a sa part.
    expect(lignes).toBeGreaterThan(0.48);
    expect(lignes).toBeLessThan(0.53);
    for (const x of [gratuits, braquage, foreuse]) expect(x).toBeGreaterThan(0.1);
  }, 120_000);
});

// ---------- De bout en bout, avec le serveur ----------

const identites = { 'jeton-sf': { uid: 'uid-sf', nom: 'Lucas', email: 'sf@gmail.com' } };
const stockage = stockageMemoire();
const service = creerServiceComptes({ configWeb: { apiKey: 'cle', authDomain: 'test.firebaseapp.com', projectId: 'test' }, authentification: authentificationTest(identites), stockage });
let serveur: Awaited<ReturnType<typeof demarrerServeur>>;
const connecter = () => io(`http://localhost:${serveur.port}`, { transports: ['websocket'], forceNew: true });
function emettre(s: Socket, evt: string, data?: unknown): Promise<any> {
  return new Promise((ok) => s.emit(evt, data, ok));
}
const CODE = 'code-secret-de-test';

beforeAll(async () => {
  await service.preparer('uid-sf', 'Lucas');
  await service.donnerBadgeCreateur('uid-sf');
  serveur = await demarrerServeur({
    port: 0,
    servirClient: false,
    comptes: service,
    casino: { jeuALaffiche: () => null, delaiEcriture: 30, codeTestCasino: CODE, hasardContrebande: graine(77) },
  });
});
afterAll(async () => {
  await serveur.fermer();
});

describe('The Smuggler’s Fortune en direct', () => {
  it('un tour : la mise est débitée, le gain versé, le tour a un identifiant et entre dans l’historique', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-sf' });
    const e = await emettre(a, 'casino_entrer');
    const avant = e.casino.solde as number;
    expect((await emettre(a, 'casino_contrebande', { mise: 1234 })).erreur).toMatch(/Mise/);
    let solde = avant;
    const ids = new Set<string>();
    const bonus = new Set<string>();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 360));
      const r = await emettre(a, 'casino_contrebande', { mise: 10_000 });
      expect(r.ok).toBe(true);
      const t = r.contrebande as TourServeurSF;
      expect(t.test).toBe(false);
      expect(t.id).toMatch(/^[0-9a-f-]{36}$/);
      ids.add(t.id);
      // Le solde bouge de gain − mise (plus, parfois, un bonus de niveau ou de contrat versé en même temps).
      const ecart = r.casino.solde - solde - (t.gain - 10_000);
      expect(ecart).toBeGreaterThanOrEqual(0);
      expect(ecart).toBeLessThan(5_000_000);
      solde = r.casino.solde;
      bonus.add(t.braquage ? 'braquage' : '');
      bonus.add(t.foreuse ? 'foreuse' : '');
    }
    const v = await emettre(a, 'casino_contrebande_vue');
    const h = v.contrebande.historique as HistoriqueSF[];
    expect(h.length).toBeGreaterThan(10);
    expect(h.every((x) => ids.has(x.id))).toBe(true);
    // Les 20 premiers tours d'un joueur lui offrent les deux bonus.
    expect(bonus.has('braquage')).toBe(true);
    expect(bonus.has('foreuse')).toBe(true);
    a.close();
  });

  it('l’interface de test : fermée sans le bon code ; un tour de test ne débite ni ne verse rien', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-sf' });
    const e = await emettre(a, 'casino_entrer');
    const solde = e.casino.solde as number;
    await new Promise((ok) => setTimeout(ok, 400));
    expect((await emettre(a, 'casino_contrebande_test', { code: 'faux' })).ok).toBe(false);
    expect((await emettre(a, 'casino_contrebande_test', { code: CODE })).ok).toBe(true);
    expect((await emettre(a, 'casino_contrebande', { mise: 10_000, test: { code: 'faux', forcer: { gros: true } } })).erreur).toMatch(/test/);
    await new Promise((ok) => setTimeout(ok, 360));
    const r = await emettre(a, 'casino_contrebande', { mise: 10_000, test: { code: CODE, forcer: { gros: true } } });
    expect(r.ok).toBe(true);
    expect((r.contrebande as TourServeurSF).test).toBe(true);
    expect((r.contrebande as TourServeurSF).gain).toBeGreaterThan(100 * 10_000);
    expect(r.casino.solde).toBe(solde);
    a.close();
  });

  it('la Foreuse : tirée avec le tour, payée avec lui (rien n’attend le joueur)', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-sf' });
    await emettre(a, 'casino_entrer');
    await new Promise((ok) => setTimeout(ok, 360));
    const r = await emettre(a, 'casino_contrebande', { mise: 10_000, test: { code: CODE, forcer: { foreuse: 3, etage: 5, jackpot: 'major' } } });
    const t = r.contrebande as TourServeurSF;
    expect(t.foreuse).toMatchObject({ jetons: 3, etage: 5, jackpot: 'major' });
    expect(t.gain).toBeGreaterThanOrEqual(t.foreuse!.gain);
    await new Promise((ok) => setTimeout(ok, 360));
    expect((await emettre(a, 'casino_contrebande', { mise: 10_000 })).ok).toBe(true);
    a.close();
  });
});
