import { describe, expect, it } from 'vitest';
import { appliquerAction, attenteDe, creerPartie } from '../shared/moteur';
import { actionRobot } from '../shared/robot';
import { boire, creerSoiree, distribuer, dose, resteBoire, suivreSoiree, DUREE_BOIRE_MS } from '../shared/soiree';
import { vuePourJoueur } from '../shared/vue';
import type { EtatPartie } from '../shared/types';

const nom = (id: string) => id.toUpperCase();
const partie = (): EtatPartie => creerPartie([{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }, { id: 'c', nom: 'C' }], 42);
const score = (joueurId: string, annonce: number, plis: number) => ({ joueurId, annonce, plis, reussie: annonce === plis, pointsAnnonce: 0, pointsButin: 0, bonus: 0, total: 0 });

describe('Baron Soirée', () => {
  it('les doses suivent l’intensité', () => {
    expect(dose('apero', 3)).toBe(2);
    expect(dose('soiree', 3)).toBe(3);
    expect(dose('nuit', 3)).toBe(5);
    expect(dose('nuit', 0)).toBe(0);
  });
  it('fin de nuit : réussie = distribuer, ratée = rien à distribuer et boire l’écart, zéro = le numéro de la nuit', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    const apres: EtatPartie = { ...p, nuit: 4, phase: 'FIN_DE_NUIT', bilans: [{ nuit: 4, evenement: null, scores: [score('a', 2, 2), score('b', 3, 1), score('c', 0, 1)] }] };
    suivreSoiree(s, { ...p, nuit: 4, phase: 'PLI' }, apres, nom, 0, () => 0);
    expect(s.joueurs.a.aDistribuer).toBe(2);
    expect(s.joueurs.b.aDistribuer).toBe(0);
    expect(s.joueurs.b.aBoire).toBe(2);
    expect(s.joueurs.c.aBoire).toBe(4);
    // Le même état une seconde fois : rien n'est compté deux fois.
    suivreSoiree(s, apres, apres, nom, 0, () => 0);
    expect(s.joueurs.c.aBoire).toBe(4);
  });
  it('annonce zéro réussie : distribue le numéro de la nuit', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    suivreSoiree(s, { ...p, nuit: 6, phase: 'PLI' }, { ...p, nuit: 6, phase: 'FIN_DE_NUIT', bilans: [{ nuit: 6, evenement: null, scores: [score('a', 0, 0)] }] }, nom, 0);
    expect(s.joueurs.a.aDistribuer).toBe(6);
  });
  it('rien ne fait boire pendant la nuit (Chat noir, Baron, événements)', () => {
    const s = creerSoiree('nuit', false);
    let e = partie();
    suivreSoiree(s, null, e, nom, 0);
    let pas = 0;
    while (e.phase !== 'FIN_DE_NUIT' && pas++ < 500) {
      const r = e.phase === 'FIN_DE_PLI' ? appliquerAction(e, { type: 'SUITE' }) : appliquerAction(e, actionRobot(vuePourJoueur(e, attenteDe(e)[0]))!);
      if (!r.ok) throw new Error(r.erreur);
      if (r.etat.phase !== 'FIN_DE_NUIT') {
        suivreSoiree(s, e, r.etat, nom, 0);
        expect(Object.values(s.joueurs).every((j) => j.aBoire === 0 && j.aDistribuer === 0)).toBe(true);
      }
      e = r.etat;
    }
  });
  it('nouvelle nuit : pause pour boire, la liste de la nuit, les compteurs remis à zéro, le reste distribué au hasard', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    s.joueurs.a = { aBoire: 3, gagesNuit: 0, aDistribuer: 2, bu: 3, gages: 0, donne: 0, sansAlcool: false, gageNuit: null };
    const pause = suivreSoiree(s, { ...p, nuit: 2, phase: 'FIN_DE_NUIT' }, { ...p, nuit: 3, phase: 'ANNONCES' }, nom, 1000, () => 0);
    expect(pause).toBe(true);
    expect(s.boire?.nuit).toBe(2);
    expect(s.boire?.liste.find((x) => x.id === 'a')?.gorgees).toBe(3);
    expect(s.boire?.liste.find((x) => x.id === 'b')?.gorgees).toBe(2); // les 2 gorgées pas distribuées
    expect(s.joueurs.a.aBoire).toBe(0);
    expect(s.joueurs.a.aDistribuer).toBe(0);
    expect(s.joueurs.b.aBoire).toBe(0);
    expect(resteBoire(s, 1000)).toBe(DUREE_BOIRE_MS);
    expect(resteBoire(s, 1000 + DUREE_BOIRE_MS)).toBe(0);
  });
  it('plafond et sans alcool : des gages', () => {
    const s = creerSoiree('apero', false);
    boire(s, 'a', 12, ['test', 'test'], nom, () => 0);
    expect(s.joueurs.a.bu).toBe(10);
    expect(s.joueurs.a.gages).toBe(2);
    const t = creerSoiree('soiree', true);
    boire(t, 'b', 3, ['test', 'test'], nom, () => 0);
    expect(t.joueurs.b.aBoire).toBe(0);
    expect(t.joueurs.b.gagesNuit).toBe(3);
    expect(t.annonces.at(-1)?.gage).toBeTruthy();
  });
  it('le gage de la nuit va au plus gros écart, dans les thèmes choisis, avec le nom d’un autre joueur', () => {
    const s = creerSoiree('soiree', false, ['complices']);
    const p = partie();
    suivreSoiree(s, { ...p, nuit: 5, phase: 'PLI' }, { ...p, nuit: 5, phase: 'FIN_DE_NUIT', bilans: [{ nuit: 5, evenement: null, scores: [score('a', 2, 2), score('b', 3, 1), score('c', 1, 0)] }] }, nom, 0, () => 0);
    const g = s.joueurs.b.gageNuit;
    expect(g).toBeTruthy();
    expect(g![0]).not.toContain('{autre}');
    expect(g![0]).toMatch(/A|C/);
    expect(s.joueurs.a.gageNuit).toBeNull();
    expect(s.annonces.some((a) => a.type === 'gage' && a.grande)).toBe(true);
    // La nuit suivante : le gage est montré pendant la pause, puis remis à zéro.
    suivreSoiree(s, { ...p, nuit: 5, phase: 'FIN_DE_NUIT' }, { ...p, nuit: 6, phase: 'ANNONCES' }, nom, 0, () => 0);
    expect(s.boire?.liste.find((x) => x.id === 'b')?.gage).toEqual(g);
    expect(s.joueurs.b.gageNuit).toBeNull();
  });
  it('distribuer une ou plusieurs gorgées', () => {
    const s = creerSoiree('soiree', false);
    const p = partie();
    s.joueurs.a = { aBoire: 0, gagesNuit: 0, aDistribuer: 2, bu: 0, gages: 0, donne: 0, sansAlcool: false, gageNuit: null };
    expect(distribuer(s, p, 'a', 'a', nom)).toBeTruthy();
    expect(distribuer(s, p, 'a', 'b', nom)).toBeNull();
    expect(distribuer(s, p, 'a', 'b', nom)).toBeNull();
    expect(s.joueurs.b.aBoire).toBe(2);
    expect(distribuer(s, p, 'a', 'b', nom)).toBeTruthy();
  });
  it('une partie entière entre ordinateurs va au bout, avec une pause par nouvelle nuit', () => {
    let e = partie();
    const s = creerSoiree('nuit', false);
    suivreSoiree(s, null, e, nom, 0);
    let pas = 0;
    let pauses = 0;
    while (e.phase !== 'FIN_DE_PARTIE' && pas++ < 4000) {
      const r = e.phase === 'FIN_DE_PLI' ? appliquerAction(e, { type: 'SUITE' }) : appliquerAction(e, actionRobot(vuePourJoueur(e, attenteDe(e)[0]))!);
      if (!r.ok) throw new Error(r.erreur);
      if (suivreSoiree(s, e, r.etat, nom, 0)) pauses++;
      e = r.etat;
    }
    expect(e.phase).toBe('FIN_DE_PARTIE');
    expect(pauses).toBe(7);
    expect(s.boire?.derniere).toBe(true);
    expect(s.annonces.some((a) => a.type === 'fin' && a.grande)).toBe(true);
  });
});
