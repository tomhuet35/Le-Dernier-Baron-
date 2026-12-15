import { describe, expect, it } from 'vitest';
import { choixPK, commencerMainPK, coucherPK, deciderBotPK, equitePK, forcePK, jouerPK, nouveauPaquet, potsPK, STYLES_PK, type CartePK, type MainPK } from '../shared/poker';

/** Une carte : « As♠ » = rang 1 + couleur 0 ; c(rang, couleur), rang 1..13 (1 = As). */
const c = (rang: number, couleur = 0): CartePK => couleur * 13 + (rang - 1);
function graine(n: number) {
  let s = n;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}
/** Un paquet dont les premières cartes sont imposées (dans l'ordre de la donne), le reste dans l'ordre. */
function paquet(debut: CartePK[]): CartePK[] {
  return [...debut, ...Array.from({ length: 52 }, (_, i) => i).filter((x) => !debut.includes(x))];
}
const total = (m: MainPK) => m.joueurs.reduce((s, j) => s + j.tapis, 0) + (m.resultat?.commission ?? 0);

describe('Poker : la force des mains', () => {
  it('classe les mains dans le bon ordre', () => {
    const quinteFlushRoyale = forcePK([c(1), c(13), c(12), c(11), c(10), c(2, 1), c(3, 2)]);
    const quinteFlush = forcePK([c(9), c(13), c(12), c(11), c(10), c(2, 1), c(3, 2)]);
    const carre = forcePK([c(5), c(5, 1), c(5, 2), c(5, 3), c(9), c(2, 1), c(3, 2)]);
    const full = forcePK([c(5), c(5, 1), c(5, 2), c(9, 3), c(9), c(2, 1), c(3, 2)]);
    const couleur = forcePK([c(2), c(5), c(9), c(11), c(13), c(2, 1), c(3, 2)]);
    const quinte = forcePK([c(4), c(5, 1), c(6, 2), c(7, 3), c(8), c(2, 1), c(13, 2)]);
    const roue = forcePK([c(1), c(2, 1), c(3, 2), c(4, 3), c(5), c(9, 1), c(13, 2)]);
    const brelan = forcePK([c(7), c(7, 1), c(7, 2), c(2, 3), c(9), c(11, 1), c(13, 2)]);
    const deuxPaires = forcePK([c(7), c(7, 1), c(9, 2), c(9, 3), c(2), c(11, 1), c(13, 2)]);
    const paire = forcePK([c(7), c(7, 1), c(3, 2), c(9, 3), c(2), c(11, 1), c(13, 2)]);
    const hauteur = forcePK([c(7), c(4, 1), c(3, 2), c(9, 3), c(2), c(11, 1), c(13, 2)]);
    expect([quinteFlushRoyale, quinteFlush, carre, full, couleur, quinte, roue, brelan, deuxPaires, paire, hauteur].map((f) => f.categorie)).toEqual([9, 8, 7, 6, 5, 4, 4, 3, 2, 1, 0]);
    const v = [quinteFlushRoyale, quinteFlush, carre, full, couleur, quinte, roue, brelan, deuxPaires, paire, hauteur].map((f) => f.valeur);
    for (let i = 1; i < v.length; i++) expect(v[i - 1]).toBeGreaterThan(v[i]);
  });

  it('départage avec les cartes d’accompagnement, et voit les égalités', () => {
    const a = forcePK([c(13), c(13, 1), c(12), c(5), c(3, 1), c(2, 2), c(9, 3)]);
    const b = forcePK([c(13, 2), c(13, 3), c(11), c(5, 1), c(3, 2), c(2, 1), c(9, 2)]);
    expect(a.valeur).toBeGreaterThan(b.valeur);
    // Le board joue pour les deux : égalité.
    const board = [c(1), c(13, 1), c(12, 2), c(11, 3), c(10)];
    expect(forcePK([c(2, 1), c(3, 1), ...board]).valeur).toBe(forcePK([c(4, 2), c(5, 2), ...board]).valeur);
  });
});

describe('Poker : une main', () => {
  const blindes = { sb: 10, bb: 20 };

  it('poste les blindes, et fait parler le premier joueur après la grosse blinde', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }, { id: 'c', tapis: 1000 }, { id: 'd', tapis: 1000 }], 0, blindes, paquet([]));
    expect(m.joueurs.map((j) => j.mise)).toEqual([0, 10, 20, 0]);
    expect(m.tour).toBe(3);
    expect(m.joueurs.every((j) => j.cartes.length === 2)).toBe(true);
    expect(choixPK(m)).toMatchObject({ parole: false, suivre: 20, relance: { min: 40, max: 1000 } });
  });

  it('à deux, le bouton est petite blinde et parle en premier avant le flop, en second après', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }], 1, blindes, paquet([]));
    expect(m.sb).toBe(1);
    expect(m.tour).toBe(1);
    jouerPK(m, { type: 'suivre' });
    expect(m.tour).toBe(0); // la grosse blinde peut encore relancer
    jouerPK(m, { type: 'parole' });
    expect(m.phase).toBe('flop');
    expect(m.board.length).toBe(3);
    expect(m.tour).toBe(0);
  });

  it('donne le pot à celui qui reste quand les autres se couchent (sans commission avant le flop)', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }, { id: 'c', tapis: 1000 }], 0, blindes, paquet([]));
    jouerPK(m, { type: 'relancer', total: 60 });
    jouerPK(m, { type: 'coucher' });
    jouerPK(m, { type: 'coucher' });
    expect(m.phase).toBe('fin');
    expect(m.resultat!.abattage).toBe(false);
    expect(m.resultat!.gains).toEqual({ a: 90 });
    expect(m.resultat!.commission).toBe(0);
    expect(m.joueurs.map((j) => j.tapis)).toEqual([1030, 990, 980]);
  });

  it('va à l’abattage : la meilleure main gagne, la commission est prise, rien ne se perd', () => {
    // Donne : a, b (1re carte), a, b (2e carte) ; puis brûlée + flop, brûlée + turn, brûlée + river.
    const p = paquet([c(1), c(13), c(1, 1), c(13, 1), c(2, 2), c(1, 2), c(7, 3), c(9, 2), c(3, 3), c(4, 1), c(5, 3), c(11, 2)]);
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }], 1, blindes, p);
    // b est bouton/petite blinde ; a est grosse blinde.
    while (m.phase !== 'fin') {
      const ch = choixPK(m)!;
      jouerPK(m, ch.parole ? { type: 'parole' } : { type: 'suivre' });
    }
    expect(m.resultat!.abattage).toBe(true);
    expect(m.board.length).toBe(5);
    expect(total(m)).toBe(2000);
    const gagnant = Object.keys(m.resultat!.gains);
    expect(gagnant.length).toBe(1);
    expect(m.resultat!.commission).toBe(Math.min(Math.floor(40 * 0.03), 60));
  });

  it('forme les pots secondaires quand un joueur court fait tapis', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 100 }, { id: 'b', tapis: 500 }, { id: 'c', tapis: 500 }], 0, blindes, paquet([]));
    // a (bouton) fait tapis à 100, b relance à 300, c suit, puis b et c checkent jusqu'au bout.
    jouerPK(m, { type: 'tapis' });
    jouerPK(m, { type: 'relancer', total: 300 });
    jouerPK(m, { type: 'suivre' });
    expect(m.phase).toBe('flop');
    const pots = potsPK(m);
    expect(pots.map((p) => p.montant)).toEqual([300, 400]);
    expect(pots[0].eligibles.sort()).toEqual(['a', 'b', 'c']);
    expect(pots[1].eligibles.sort()).toEqual(['b', 'c']);
    while (m.phase !== 'fin') jouerPK(m, { type: 'parole' });
    expect(total(m)).toBe(1100);
  });

  it('déroule les cartes jusqu’à la river quand tout le monde est à tapis', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 300 }, { id: 'b', tapis: 300 }], 0, blindes, paquet([]));
    jouerPK(m, { type: 'tapis' });
    jouerPK(m, { type: 'suivre' });
    expect(m.phase).toBe('fin');
    expect(m.board.length).toBe(5);
    expect(total(m)).toBe(600);
  });

  it('couche un joueur qui s’en va, même quand ce n’est pas son tour', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }, { id: 'c', tapis: 1000 }], 0, blindes, paquet([]));
    coucherPK(m, 'b');
    expect(m.joueurs[1].couche).toBe(true);
    jouerPK(m, { type: 'coucher' }); // a se couche : c gagne
    expect(m.phase).toBe('fin');
    expect(m.resultat!.gains.c).toBe(30);
  });

  it('refuse les actions impossibles', () => {
    const m = commencerMainPK([{ id: 'a', tapis: 1000 }, { id: 'b', tapis: 1000 }, { id: 'c', tapis: 1000 }], 0, blindes, paquet([]));
    expect(jouerPK(m, { type: 'parole' })).toBe(false);
    expect(jouerPK(m, { type: 'relancer', total: 30 })).toBe(false);
    expect(jouerPK(m, { type: 'relancer', total: 5000 })).toBe(false);
    expect(jouerPK(m, { type: 'relancer', total: 40 })).toBe(true);
  });
});

describe('Poker : les bots', () => {
  it('estime les chances : une paire d’As domine une main faible', () => {
    const h = graine(5);
    expect(equitePK([c(1), c(1, 1)], [], 1, h, 400)).toBeGreaterThan(0.75);
    expect(equitePK([c(2), c(7, 1)], [], 1, h, 400)).toBeLessThan(0.45);
  });

  it('jouent des mains entières sans blocage ni argent perdu', () => {
    const h = graine(11);
    for (let n = 0; n < 60; n++) {
      const nb = 2 + (n % 5);
      const joueurs = Array.from({ length: nb }, (_, i) => ({ id: `j${i}`, tapis: 200 + Math.floor(h() * 2000) }));
      const avant = joueurs.reduce((s, j) => s + j.tapis, 0);
      const m = commencerMainPK(joueurs, n % nb, { sb: 10, bb: 20 }, nouveauPaquet((k) => Math.floor(h() * k)));
      let coups = 0;
      while (m.phase !== 'fin' && coups++ < 200) {
        const style = STYLES_PK[(m.tour ?? 0) % 4];
        expect(jouerPK(m, deciderBotPK(m, style, h))).toBe(true);
      }
      expect(m.phase).toBe('fin');
      expect(total(m)).toBe(avant);
      expect(m.joueurs.every((j) => j.tapis >= 0)).toBe(true);
    }
  });
});
