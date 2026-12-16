import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authentificationTest, creerServiceComptes, stockageMemoire } from '../server/comptes';
import { demarrerServeur } from '../server/serveur';
import {
  CIRCUIT_GP,
  DRAPEAUX_GP,
  ECHELLE_GAINS_GP,
  FEUX_GP,
  GAIN_MAX_GP,
  GAINS_GP,
  JACKPOTS_GP,
  PODIUM_GP,
  STANDS_GP,
  TOURS_DEBUT_GP,
  TOURS_MAX_GP,
  debutVideGP,
  forcerDebutGP,
  noterDebutGP,
  gainsGP,
  jouerChuteGP,
  jouerCourseGP,
  jouerGP,
  nombreFaconsGP,
  tirerGrilleGP,
  tirerHauteursGP,
  type GrilleGP,
  type HistoriqueGP,
  type SymboleGP,
  type TourServeurGP,
} from '../shared/grandprix';

/** Un hasard reproductible (xorshift). */
const graine = (s: number) => () => {
  s ^= s << 13;
  s >>>= 0;
  s ^= s >>> 17;
  s ^= s << 5;
  s >>>= 0;
  return s / 4294967296;
};
const MISE = 1_000;
const g = (rouleaux: SymboleGP[][], tribune: SymboleGP[]): GrilleGP => ({ rouleaux, tribune });

describe('Le Grand Prix de Monaco 1929 : les façons de gagner', () => {
  it('6 rouleaux de 2 à 6 cases (5 sous la tribune) : 46 656 façons au plus', () => {
    const h = graine(5);
    for (let i = 0; i < 2000; i++) {
      const hs = tirerHauteursGP('base', h);
      expect(hs).toHaveLength(6);
      hs.forEach((n, r) => {
        expect(n).toBeGreaterThanOrEqual(2);
        expect(n).toBeLessThanOrEqual(r === 0 || r === 5 ? 6 : 5);
      });
      const grille = tirerGrilleGP(hs, 'base', h);
      expect(grille.tribune).toHaveLength(4);
      // Au plus un feu et une clé par rouleau ; jamais de Baron au volant sur les rouleaux, ni de feu ou de clé dans la tribune.
      for (const col of grille.rouleaux) {
        expect(col.filter((s) => s === 'feu').length).toBeLessThanOrEqual(1);
        expect(col.filter((s) => s === 'cle').length).toBeLessThanOrEqual(1);
        expect(col.includes('wild')).toBe(false);
      }
      expect(grille.tribune.some((s) => s === 'feu' || s === 'cle')).toBe(false);
    }
    expect(nombreFaconsGP(tirerGrilleGP(tirerHauteursGP('pole', h), 'pole', h))).toBe(46_656);
  });

  it('paie de gauche à droite, 3 rouleaux qui se suivent au moins, multiplié par le nombre de façons', () => {
    const grille = g(
      [
        ['pilote', 'pilote', 'a'],
        ['pilote', 'd'],
        ['v', 'pilote', 'pilote'],
        ['r', 'r'],
        ['pilote', 'dix'],
        ['pilote', 'v'],
      ],
      ['a', 'r', 'dix', 'v'],
    );
    const gains = gainsGP(grille, MISE);
    const p = gains.find((x) => x.symbole === 'pilote')!;
    // Pilote sur les rouleaux 1, 2 et 3 (le 4e n'en a pas) : 2 × 1 × 2 = 4 façons de 3.
    expect(p.longueur).toBe(3);
    expect(p.facons).toBe(4);
    expect(p.gain).toBe(Math.round(GAINS_GP.pilote[0] * ECHELLE_GAINS_GP * 4 * MISE));
    expect(p.cases.sort()).toEqual(['0-0', '0-1', '1-0', '2-1', '2-2']);
    // Un symbole absent du 1er rouleau ne paie jamais.
    expect(gains.some((x) => x.symbole === 'r')).toBe(false);
  });

  it('le Baron au volant (tribune) remplace les symboles qui paient, sur son rouleau', () => {
    const grille = g(
      [['bolide', 'a'], ['bolide', 'd'], ['v', 'dix'], ['bolide', 'r'], ['d', 'd'], ['a', 'v']],
      ['r', 'wild', 'v', 'dix'],
    );
    const b = gainsGP(grille, MISE).find((x) => x.symbole === 'bolide')!;
    expect(b.longueur).toBe(4);
    expect(b.cases).toContain('t-1');
    // Le Baron au volant compte pour tous les symboles : l'As aussi passe le rouleau 3.
    expect(gainsGP(grille, MISE).find((x) => x.symbole === 'a')).toBeUndefined();
  });

  it('les cascades : les gagnants disparaissent, la grille garde ses hauteurs, on recompte', () => {
    const h = graine(11);
    let vues = 0;
    for (let i = 0; i < 3000; i++) {
      const c = jouerChuteGP('base', MISE, h);
      let avant = c.turbo?.grille ?? c.depart;
      for (const e of c.etapes) {
        expect(e.gains.length).toBeGreaterThan(0);
        expect(e.gain).toBe(e.gains.reduce((s, x) => s + x.gain, 0) * e.multi);
        expect(e.apres.rouleaux.map((col) => col.length)).toEqual(avant.rouleaux.map((col) => col.length));
        // Autant de cases nouvelles que de cases gagnantes.
        expect(e.nouvelles.length).toBe(e.cases.length);
        avant = e.apres;
        vues++;
      }
      expect(gainsGP(c.fin, MISE)).toEqual([]);
      expect(c.gain).toBe(c.etapes.reduce((s, e) => s + e.gain, 0));
    }
    expect(vues).toBeGreaterThan(1000);
  });
});

describe('Le Grand Prix de Monaco 1929 : les fonctions', () => {
  it('le Turbo change un rouleau entier (tribune comprise) en un symbole fort', () => {
    const c = jouerChuteGP('base', MISE, graine(2), { turbo: true });
    const t = c.turbo!;
    expect(['pilote', 'bolide', 'trophee', 'casque']).toContain(t.symbole);
    expect(t.grille.rouleaux[t.rouleau].every((s) => s === t.symbole)).toBe(true);
    expect(t.grille.tribune[t.rouleau - 1]).toBe(t.symbole);
  });

  it('les Stands : 3, 4 ou 5 clés, un pneu choisi parmi trois', () => {
    for (const n of [3, 4, 5] as const) {
      const t = jouerGP(MISE, 0, graine(n), { stands: n });
      expect(t.base.cles).toHaveLength(n);
      expect(t.stands!.cles).toBe(n);
      const permis = STANDS_GP[n].map(([x]) => x);
      expect(permis).toContain(t.stands!.x);
      t.stands!.autres.forEach((x) => expect(permis).toContain(x));
      expect(t.stands!.gain).toBe(t.stands!.x * MISE);
    }
  });

  it('les drapeaux à damier : un par cascade enchaînée (dès la 3e) ; à 30, la Pole Position et ses 46 656 façons', () => {
    const h = graine(21);
    let d = 0;
    let poles = 0;
    for (let i = 0; i < 20_000; i++) {
      const t = jouerGP(MISE, d, h);
      expect(t.drapeaux.avant).toBe(d);
      expect(t.drapeaux.gagnes).toBe(Math.max(0, t.base.etapes.length - 2));
      if (t.pole) {
        poles++;
        expect(d + t.drapeaux.gagnes).toBeGreaterThanOrEqual(DRAPEAUX_GP);
        expect(t.drapeaux.apres).toBe(0);
        expect(nombreFaconsGP(t.pole.depart)).toBe(46_656);
      } else expect(t.drapeaux.apres).toBe(d + t.drapeaux.gagnes);
      d = t.drapeaux.apres;
    }
    expect(poles).toBeGreaterThan(20);
    expect(jouerGP(MISE, 0, graine(4), { pole: true }).pole).toBeDefined();
  });

  it('le jackpot Grand Prix : la tribune remplie de 4 trophées', () => {
    const t = jouerGP(MISE, 0, graine(8), { jackpot: 'grandPrix' });
    expect(t.base.depart.tribune).toEqual(['trophee', 'trophee', 'trophee', 'trophee']);
    expect(t.base.grandPrix).toEqual({ etape: -1, gain: JACKPOTS_GP.grandPrix * MISE });
    expect(t.gain).toBeGreaterThanOrEqual(JACKPOTS_GP.grandPrix * MISE);
    for (const j of ['bronze', 'argent', 'or'] as const) expect(jouerGP(MISE, 0, graine(9), { jackpot: j }).podium).toEqual({ j, gain: JACKPOTS_GP[j] * MISE });
  });
});

describe('Le Grand Prix de Monaco 1929 : les 50 premiers tours', () => {
  it('chaque bonus (Turbo, Stands, course, Pole Position) tombe au moins une fois, chacun à son tour', () => {
    for (let k = 0; k < 300; k++) {
      const h = graine(500 + k);
      const entier = (n: number) => Math.floor(h() * n);
      const d = debutVideGP();
      // Un joueur qui a déjà joué quelques tours avant (0 à 30) les garde aussi jusqu'au 50e.
      const depart = k % 31;
      const vus = new Set<string>();
      let drapeaux = 0;
      for (let tours = depart; tours < TOURS_DEBUT_GP; tours++) {
        const f = forcerDebutGP(tours, d, entier);
        const t = jouerGP(MISE, drapeaux, h, f);
        drapeaux = t.drapeaux.apres;
        noterDebutGP(d, t);
        if (t.base.turbo) vus.add('turbo');
        if (t.stands) vus.add('stands');
        if (t.course) vus.add('course');
        if (t.pole) vus.add('pole');
      }
      expect([...vus].sort()).toEqual(['course', 'pole', 'stands', 'turbo']);
      expect(Object.values(d).every((x) => x === -1)).toBe(true);
      // Après le 50e tour, plus rien n'est offert.
      expect(forcerDebutGP(TOURS_DEBUT_GP, d, entier)).toEqual({});
    }
    expect(forcerDebutGP(60, debutVideGP(), () => 0)).toEqual({});
  });
});

describe('Le Grand Prix de Monaco 1929 : la course', () => {
  it('4, 5, 6 feux : 10, 12, 15 tours ; le multiplicateur monte à chaque cascade et ne redescend jamais', () => {
    for (const n of [4, 5, 6] as const) {
      const t = jouerGP(MISE, 0, graine(30 + n), { course: n });
      expect(t.base.feux).toHaveLength(n);
      expect(t.course!.depart).toBe(FEUX_GP[n]);
    }
    const h = graine(77);
    for (let k = 0; k < 300; k++) {
      const c = jouerCourseGP(10, MISE, h);
      let multi = 1;
      let position = 0;
      let boucles = 0;
      let tours = 10;
      c.tours.forEach((t, i) => {
        expect(t.multiAvant).toBe(multi);
        expect(t.pas).toHaveLength(t.chute.etapes.length);
        t.chute.etapes.forEach((e, j) => {
          // Le multiplicateur de chaque cascade : celui d'avant, ou celui du pas précédent.
          expect(e.multi).toBe(j === 0 ? multi : t.pas[j - 1].multi);
          const p = t.pas[j];
          position = (position + 1) % CIRCUIT_GP.length;
          expect(p.case).toBe(position);
          expect(p.repere).toBe(CIRCUIT_GP[position]);
          const base = e.multi + 1;
          if (p.repere === 'sainteDevote') expect(p.multi).toBe(base + 1);
          else if (p.repere === 'casino') expect(p.multi).toBe(base * 2);
          else if (p.repere === 'chicane') expect(p.multi).toBe(base + p.depassement!);
          else expect(p.multi).toBe(base);
          if (p.repere === 'arrivee') boucles++;
          expect(p.multi).toBeGreaterThan(e.multi);
        });
        multi = t.multiApres;
        expect(multi).toBeGreaterThanOrEqual(t.multiAvant);
        tours += t.plus;
        expect(t.total).toBe(tours);
        expect(i).toBeLessThan(TOURS_MAX_GP);
      });
      expect(c.tours.length).toBe(Math.min(tours, TOURS_MAX_GP));
      expect(c.boucles).toBe(boucles);
      const coupes = c.tours.reduce((s, t) => s + t.pas.reduce((x, p) => x + (p.coupe ?? 0) * MISE, 0), 0);
      const gp = c.tours.reduce((s, t) => s + (t.chute.grandPrix?.gain ?? 0), 0);
      expect(c.gain).toBe(c.tours.reduce((s, t) => s + t.chute.gain, 0) + coupes + gp + c.podium.gain);
      const place = c.boucles > 0 ? 1 : c.podium.place;
      expect(c.podium.place).toBe(place);
      expect(c.podium.gain).toBe((place === 1 ? PODIUM_GP.premier : place === 2 ? PODIUM_GP.deuxieme : PODIUM_GP.troisieme) * MISE);
    }
  });
});

describe('Le Grand Prix de Monaco 1929 : un tour', () => {
  it('le gain du tour est la somme de tout, plafonné à 10 000 fois la mise', () => {
    const h = graine(43);
    for (let k = 0; k < 20_000; k++) {
      const t = jouerGP(MISE, k % DRAPEAUX_GP, h);
      expect(!!t.course).toBe(t.base.feux.length >= 4);
      expect(!!t.stands).toBe(t.base.cles.length >= 3);
      const brut =
        t.base.gain + (t.base.grandPrix?.gain ?? 0) + (t.podium?.gain ?? 0) + (t.stands?.gain ?? 0) + (t.course?.gain ?? 0) + (t.pole ? t.pole.gain + (t.pole.grandPrix?.gain ?? 0) : 0);
      expect(t.gain).toBe(Math.min(brut, GAIN_MAX_GP * MISE));
      expect(t.plafonne).toBe(brut > GAIN_MAX_GP * MISE);
      expect(Number.isInteger(t.gain)).toBe(true);
    }
  });

  it('retour moyen entre 94 % et 98 % (2 millions de tours simulés)', () => {
    let mise = 0;
    let gain = 0;
    let d = 0;
    const h = graine(2026);
    for (let i = 0; i < 2_000_000; i++) {
      const t = jouerGP(MISE, d, h);
      d = t.drapeaux.apres;
      mise += MISE;
      gain += t.gain;
    }
    expect(gain / mise).toBeGreaterThan(0.94);
    expect(gain / mise).toBeLessThan(0.98);
  }, 300_000);
});

// ---------- De bout en bout, avec le serveur ----------

const identites = { 'jeton-debut': { uid: 'uid-debut', nom: 'Léa', email: 'lea@gmail.com' }, 'jeton-gp': { uid: 'uid-gp', nom: 'Lucas', email: 'gp@gmail.com' }, 'jeton-nouveau': { uid: 'uid-nouveau', nom: 'Jade', email: 'jade@gmail.com' } };
const stockage = stockageMemoire();
const service = creerServiceComptes({ configWeb: { apiKey: 'cle', authDomain: 'test.firebaseapp.com', projectId: 'test' }, authentification: authentificationTest(identites), stockage });
let serveur: Awaited<ReturnType<typeof demarrerServeur>>;
const connecter = () => io(`http://localhost:${serveur.port}`, { transports: ['websocket'], forceNew: true });
function emettre(s: Socket, evt: string, data?: unknown): Promise<any> {
  return new Promise((ok) => s.emit(evt, data, ok));
}
const CODE = 'code-secret-de-test';
const pause = (ms = 380) => new Promise((ok) => setTimeout(ok, ms));

beforeAll(async () => {
  await service.preparer('uid-gp', 'Lucas');
  await service.donnerBadgeCreateur('uid-gp');
  await service.preparer('uid-nouveau', 'Jade');
  await service.preparer('uid-debut', 'Léa');
  await service.donnerBadgeCreateur('uid-debut');
  serveur = await demarrerServeur({
    port: 0,
    servirClient: false,
    comptes: service,
    casino: { jeuALaffiche: () => null, delaiEcriture: 30, codeTestCasino: CODE, hasardGrandPrix: graine(91) },
  });
});
afterAll(async () => {
  await serveur.fermer();
});

describe('Le Grand Prix de Monaco 1929 en direct', () => {
  it('un tour : la mise est débitée, le gain versé, les drapeaux gardés, le tour entre dans l’historique', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-gp' });
    const e = await emettre(a, 'casino_entrer');
    let solde = e.casino.solde as number;
    expect((await emettre(a, 'casino_grandprix', { mise: 1234 })).erreur).toMatch(/Mise/);
    const ids = new Set<string>();
    let drapeaux = 0;
    for (let i = 0; i < 20; i++) {
      await pause();
      const r = await emettre(a, 'casino_grandprix', { mise: 10_000 });
      expect(r.ok).toBe(true);
      const t = r.grandprix as TourServeurGP;
      expect(t.test).toBe(false);
      expect(t.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(t.drapeaux.avant).toBe(drapeaux);
      drapeaux = t.drapeaux.apres;
      ids.add(t.id);
      const ecart = r.casino.solde - solde - (t.gain - 10_000);
      expect(ecart).toBeGreaterThanOrEqual(0);
      expect(ecart).toBeLessThan(5_000_000);
      solde = r.casino.solde;
    }
    const v = await emettre(a, 'casino_grandprix_vue');
    expect((v.grandprix.historique as HistoriqueGP[]).every((x) => ids.has(x.id))).toBe(true);
    expect(v.grandprix.drapeaux).toBe(drapeaux);
    a.close();
  });

  it('l’interface de test : fermée sans le bon code ; un tour de test ne débite ni ne verse rien', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-gp' });
    const e = await emettre(a, 'casino_entrer');
    const solde = e.casino.solde as number;
    await pause();
    expect((await emettre(a, 'casino_grandprix_test', { code: 'faux' })).ok).toBe(false);
    expect((await emettre(a, 'casino_grandprix_test', { code: CODE })).ok).toBe(true);
    expect((await emettre(a, 'casino_grandprix', { mise: 10_000, test: { code: 'faux', forcer: { course: 6 } } })).erreur).toMatch(/test/);
    await pause();
    const r = await emettre(a, 'casino_grandprix', { mise: 10_000, test: { code: CODE, forcer: { course: 6, stands: 5, jackpot: 'or' } } });
    expect(r.ok).toBe(true);
    const t = r.grandprix as TourServeurGP;
    expect(t.test).toBe(true);
    expect(t.course?.depart).toBe(15);
    expect(t.stands?.cles).toBe(5);
    expect(t.podium?.j).toBe('or');
    expect(r.casino.solde).toBe(solde);
    a.close();
  });

  it('les 50 premiers tours d’un joueur lui offrent tous les bonus', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-debut' });
    await emettre(a, 'casino_entrer');
    const vus = new Set<string>();
    for (let i = 0; i < 50; i++) {
      await pause();
      const r = await emettre(a, 'casino_grandprix', { mise: 1_000 });
      expect(r.ok).toBe(true);
      const t = r.grandprix as TourServeurGP;
      if (t.base.turbo) vus.add('turbo');
      if (t.stands) vus.add('stands');
      if (t.course) vus.add('course');
      if (t.pole) vus.add('pole');
    }
    expect([...vus].sort()).toEqual(['course', 'pole', 'stands', 'turbo']);
    a.close();
  }, 60_000);

  it('fermé sous le niveau 30', async () => {
    const a = connecter();
    await emettre(a, 'identifier', { jeton: 'jeton-nouveau' });
    const e = await emettre(a, 'casino_entrer');
    await pause();
    const r = await emettre(a, 'casino_grandprix', { mise: 1_000 });
    expect(r.ok).toBe(false);
    expect(r.casino.solde).toBe(e.casino.solde);
    a.close();
  });
});
