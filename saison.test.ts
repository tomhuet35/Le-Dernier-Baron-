import { describe, expect, it } from 'vitest';
import {
  authentificationTest,
  creerServiceComptes,
  nouvelleSaison,
  normaliserStats,
  SAISON,
  stockageMemoire,
  stockageSaison,
  type StatsCompte,
} from '../server/comptes';
import { SOLDE_DEPART } from '../shared/casino';

const config = { apiKey: 'cle', authDomain: 'test.firebaseapp.com', projectId: 'test' };

/** Un compte de la saison 1 : beaucoup joué, sans marque de saison (comme les documents d'avant). */
const ancien = (): StatsCompte =>
  normaliserStats({
    nom: 'Tom',
    parties: 42,
    victoires: 17,
    nuitsGagnees: 60,
    annoncesReussies: 80,
    meilleurScore: 312,
    xp: 98_000,
    historique: [{ date: 1, rang: 1, nbJoueurs: 4, score: 300, victoire: true, nuitsGagnees: 3, xp: 120, adversaires: ['a'] }],
    creeLe: 1000,
    majLe: 2000,
    codeAmi: 'ABC234',
    avatar: 5,
    tapis: 'velours',
    amis: ['ami1'],
    demandesRecues: ['ami2'],
    demandesEnvoyees: ['ami3'],
    push: [{ endpoint: 'https://push', p256dh: 'p', auth: 'a', depuis: 5 }],
    abandons: 2,
    langue: 'en',
    createur: true,
    personnages: [7, 8],
    roulette: '2026-12-01',
    recompenseSemaine: '2026-S48',
    casino: {
      solde: 306_600_000_000,
      depuis: 1500,
      plusGrosGain: 9_000_000_000,
      cadeaux: ['bienvenue'],
      mise: 5_000_000_000_000,
      gagne: 4_000_000_000_000,
      niveauPaye: 458,
      jeux: { roulette: { mises: 10, mise: 100, gain: 50, plusGrosGain: 50 } },
      amis: ['c1'],
      demandesRecues: ['c2'],
      salon: { rubis: 129 },
    },
  })!;

describe('Nouvelle saison', () => {
  it('ne garde que l’identité : nom, code ami, amis, Créateur, langue et notifications', () => {
    const a = ancien();
    const n = nouvelleSaison(a, 9999);
    expect(n).toMatchObject({
      nom: 'Tom',
      codeAmi: 'ABC234',
      amis: ['ami1'],
      demandesRecues: ['ami2'],
      demandesEnvoyees: ['ami3'],
      push: a.push,
      langue: 'en',
      createur: true,
      creeLe: 1000,
      saison: SAISON,
    });
    expect([n.parties, n.victoires, n.nuitsGagnees, n.annoncesReussies, n.xp, n.abandons]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(n.meilleurScore).toBeNull();
    expect(n.historique).toEqual([]);
    expect(n.tapis).toBe(statsTapisParDefaut());
    expect(n.personnages).toBeUndefined();
    expect(n.roulette).toBeUndefined();
    expect(n.recompenseSemaine).toBeUndefined();
    // Le casino rouvre comme au premier passage, avec les amis du salon et rien d'autre.
    expect(n.casino).toEqual({ solde: SOLDE_DEPART, depuis: 9999, amis: ['c1'], demandesRecues: ['c2'] });
  });

  it('laisse sans casino un compte qui n’y était jamais entré', () => {
    const { casino: _c, ...sansCasino } = ancien();
    expect(nouvelleSaison(sansCasino, 1).casino).toBeUndefined();
  });
});

function statsTapisParDefaut() {
  return normaliserStats({})!.tapis;
}

describe('Stockage de la saison', () => {
  const preparer = () => {
    const brut = stockageMemoire();
    brut.donnees.set('tom', ancien());
    const service = creerServiceComptes({ configWeb: config, authentification: authentificationTest({}), stockage: brut, saison: { debut: 0 } });
    return { brut, service };
  };

  it('remet à zéro un compte d’avant dès sa lecture, et l’écrit à la première modification', async () => {
    const { brut, service } = preparer();
    const lu = await service.lire('tom');
    expect(lu?.xp).toBe(0);
    expect(lu?.casino?.solde).toBe(SOLDE_DEPART);
    expect(brut.donnees.get('tom')?.xp).toBe(98_000); // pas encore réécrit
    expect((await service.lirePlusieurs(['tom']))['tom']?.casino?.salon).toBeUndefined();
    await service.mouvementCasino('tom', 500);
    expect(brut.donnees.get('tom')?.saison).toBe(SAISON);
    expect(brut.donnees.get('tom')?.casino?.solde).toBe(SOLDE_DEPART + 500);
  });

  it('garde ensuite la progression de la nouvelle saison', async () => {
    const { service } = preparer();
    await service.mouvementCasino('tom', 500);
    await service.mouvementCasino('tom', 250);
    expect((await service.lire('tom'))?.casino?.solde).toBe(SOLDE_DEPART + 750);
    expect((await service.lire('tom'))?.createur).toBe(true);
  });

  it('remet à zéro un compte réécrit par un serveur d’avant (sans marque de saison)', async () => {
    const { brut, service } = preparer();
    await service.mouvementCasino('tom', 500);
    const { saison: _s, ...reecrit } = { ...brut.donnees.get('tom')!, xp: 777 };
    brut.donnees.set('tom', reecrit);
    expect((await service.lire('tom'))?.xp).toBe(0);
  });

  it('marque les nouveaux comptes, qui ne repartent pas de zéro', async () => {
    const brut = stockageMemoire();
    const service = creerServiceComptes({ configWeb: config, authentification: authentificationTest({}), stockage: brut, saison: { debut: 0 } });
    await service.preparer('lea', 'Léa');
    await service.entrerCasino('lea');
    await service.mouvementCasino('lea', 1000);
    expect(brut.donnees.get('lea')?.saison).toBe(SAISON);
    expect((await service.lire('lea'))?.casino?.solde).toBe(SOLDE_DEPART + 1000);
  });

  it('ignore les réglages de jeu d’avant, garde les clés des notifications', async () => {
    const parametres = new Map<string, unknown>([
      ['casino', { grosLot: 1_000_000_000 }],
      ['bourse', { cours: 3 }],
      ['vapid', { publique: 'p', privee: 'q' }],
    ]);
    const brut = {
      ...stockageMemoire(),
      lireParametre: async (cle: string) => parametres.get(cle) ?? null,
      ecrireParametre: async (cle: string, v: Record<string, unknown>) => void parametres.set(cle, v),
    };
    const st = stockageSaison(brut, 0);
    expect(await st.lireParametre!('casino')).toBeNull();
    expect(await st.lireParametre!('bourse')).toBeNull();
    expect(await st.lireParametre!('vapid')).toEqual({ publique: 'p', privee: 'q' });
    await st.ecrireParametre!('casino', { grosLot: 5 });
    expect(parametres.get('casino')).toEqual({ grosLot: 5, saison: SAISON });
    expect(await st.lireParametre!('casino')).toEqual({ grosLot: 5 });
    await st.ecrireParametre!('vapid', { publique: 'x' });
    expect(parametres.get('vapid')).toEqual({ publique: 'x' });
  });

  it('ne compte au classement de la semaine que les scores de la saison', async () => {
    const brut = stockageMemoire();
    const semaine = { cle: '2026-S50', debut: 0, fin: 10_000 };
    await brut.classements.noterClassement(semaine, 'a', { nom: 'A', avatar: 1, niveau: 3, score: 90, date: 100 });
    await brut.classements.noterClassement(semaine, 'b', { nom: 'B', avatar: 1, niveau: 3, score: 50, date: 600 });
    const st = stockageSaison(brut, 500);
    expect(Object.keys((await st.classements!.lireClassement('2026-S50')) ?? {})).toEqual(['b']);
  });
});
