import { describe, expect, it } from 'vitest';
import { appliquerAction, attenteDe, creerPartie } from '../shared/moteur';
import { actionRobot } from '../shared/robot';
import { vuePourJoueur } from '../shared/vue';
import { boire, creerSoiree, distribuer, dose, fermerChat, suivreSoiree, toucherChat } from '../shared/soiree';
import type { EtatPartie } from '../shared/types';

const nom = (id: string) => id.toUpperCase();
const partie = (): EtatPartie => creerPartie([{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }, { id: 'c', nom: 'C' }], 42);

describe('Baron Soirée', () => {
  it('les doses suivent l’intensité', () => {
    expect(dose('apero', 3)).toBe(2);
    expect(dose('soiree', 3)).toBe(3);
    expect(dose('nuit', 3)).toBe(5);
    expect(dose('nuit', 0)).toBe(0);
  });
  it('fin de nuit : annonce réussie = distribuer, ratée = boire l’écart, zéro = le numéro de la nuit', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    const avant = { ...p, phase: 'PLI' as const };
    const apres: EtatPartie = {
      ...p,
      nuit: 4,
      phase: 'FIN_DE_NUIT',
      bilans: [
        {
          nuit: 4,
          evenement: null,
          scores: [
            { joueurId: 'a', annonce: 2, plis: 2, reussie: true, pointsAnnonce: 0, pointsButin: 0, bonus: 0, total: 0 },
            { joueurId: 'b', annonce: 3, plis: 1, reussie: false, pointsAnnonce: 0, pointsButin: 0, bonus: 0, total: 0 },
            { joueurId: 'c', annonce: 0, plis: 1, reussie: false, pointsAnnonce: 0, pointsButin: 0, bonus: 0, total: 0 },
          ],
        },
      ],
    };
    suivreSoiree(s, { ...avant, nuit: 4 }, apres, nom, 0, () => 0);
    expect(s.joueurs.a.aDistribuer).toBe(2);
    expect(s.joueurs.b.bu).toBe(2);
    expect(s.joueurs.c.bu).toBe(4); // annonce zéro ratée à la nuit 4
    // Une seconde fois le même état : rien de compté deux fois.
    suivreSoiree(s, apres, apres, nom, 0, () => 0);
    expect(s.joueurs.c.bu).toBe(4);
  });
  it('annonce zéro réussie : distribue le numéro de la nuit', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    const apres: EtatPartie = { ...p, nuit: 6, phase: 'FIN_DE_NUIT', bilans: [{ nuit: 6, evenement: null, scores: [{ joueurId: 'a', annonce: 0, plis: 0, reussie: true, pointsAnnonce: 0, pointsButin: 0, bonus: 0, total: 0 }] }] };
    suivreSoiree(s, { ...p, nuit: 6, phase: 'PLI' }, apres, nom, 0);
    expect(s.joueurs.a.aDistribuer).toBe(6);
  });
  it('plafond et sans alcool : des gages', () => {
    const s = creerSoiree('apero', false);
    boire(s, null, 'a', 12, ['test', 'test'], nom, () => 0);
    expect(s.joueurs.a.bu).toBe(10);
    expect(s.joueurs.a.gages).toBe(2);
    const t = creerSoiree('soiree', true);
    boire(t, null, 'b', 3, ['test', 'test'], nom, () => 0);
    expect(t.joueurs.b.bu).toBe(0);
    expect(t.joueurs.b.gages).toBe(3);
    expect(t.annonces.at(-1)?.gage).toBeTruthy();
  });
  it('distribuer, et l’allié boit avec', () => {
    const s = creerSoiree('soiree', false);
    const p = { ...partie(), alliances: [['b', 'c']] as [string, string][] };
    s.joueurs.a = { bu: 0, gages: 0, aDistribuer: 1, donne: 0, sansAlcool: false };
    expect(distribuer(s, p, 'a', 'a', nom)).toBeTruthy();
    expect(distribuer(s, p, 'a', 'b', nom)).toBeNull();
    expect(s.joueurs.b.bu).toBe(1);
    expect(s.joueurs.c.bu).toBe(1);
    expect(distribuer(s, p, 'a', 'b', nom)).toBeTruthy();
  });
  it('le Chat noir : ceux qui ne l’ont pas touché boivent, sinon le dernier', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    s.chat = { fin: 1000, touches: [], nuit: 1 };
    expect(toucherChat(s, 'a', 10)).toBe(true);
    expect(toucherChat(s, 'a', 10)).toBe(false);
    fermerChat(s, p, nom);
    expect(s.joueurs.b.bu + s.joueurs.c.bu).toBe(2);
    s.chat = { fin: 1000, touches: [], nuit: 2 };
    for (const id of ['c', 'a', 'b']) toucherChat(s, id, 10);
    fermerChat(s, p, nom);
    expect(s.joueurs.b.bu).toBe(2);
    expect(s.chat).toBeNull();
  });
  it('une partie entière entre ordinateurs va au bout et compte des gorgées', () => {
    let e = partie();
    const s = creerSoiree('nuit', false);
    suivreSoiree(s, null, e, nom, 0);
    let pas = 0;
    while (e.phase !== 'FIN_DE_PARTIE' && pas++ < 4000) {
      const r = e.phase === 'FIN_DE_PLI' ? appliquerAction(e, { type: 'SUITE' }) : appliquerAction(e, actionRobot(vuePourJoueur(e, attenteDe(e)[0]))!);
      if (!r.ok) throw new Error(r.erreur);
      suivreSoiree(s, e, r.etat, nom, 0);
      e = r.etat;
    }
    expect(e.phase).toBe('FIN_DE_PARTIE');
    const total = Object.values(s.joueurs).reduce((x, j) => x + j.bu + j.gages + j.aDistribuer, 0);
    expect(total).toBeGreaterThan(0);
    expect(s.annonces.some((a) => a.type === 'fin' && a.grande)).toBe(true);
  });
});
