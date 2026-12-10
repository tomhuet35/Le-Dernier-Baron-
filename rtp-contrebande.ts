/**
 * Le retour moyen exact (ou presque) de The Smuggler's Fortune, poste par poste :
 * - lignes et Manifestes : calcul exact (les cases de rouleaux différents sont indépendantes) ;
 * - Convoi et Descente : calcul exact ;
 * - Free Spins et Braquage : moyenne de millions de parties simulées, multipliée par la chance exacte de les lancer.
 * Lancer : npx tsx rtp-contrebande.ts [parties]
 */
import {
  BRAQUAGE_SF,
  CHANCE_JETONS_SF,
  CHANCE_SCATTER_SF,
  CONVOI_SF,
  DESCENTE_SF,
  GAINS_SF,
  JACKPOTS_SF,
  LIGNES_SF,
  NB_LIGNES_SF,
  PAYANTS_SF,
  POIDS_BASE_SF,
  RANGEES_SF,
  SCATTER_SF,
  jouerBraquageSF,
  jouerGratuitsSF,
  type JetonSF,
} from './shared/contrebande';

const N = Number(process.argv[2] ?? 1_000_000);
let s = 2024 >>> 0;
const h = () => {
  s ^= s << 13;
  s >>>= 0;
  s ^= s >>> 17;
  s ^= s << 5;
  s >>>= 0;
  return s / 4294967296;
};
const C = (n: number, k: number) => {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
};
const binom = (n: number, p: number, k: number) => C(n, k) * p ** k * (1 - p) ** (n - k);

// Les lignes : P(case = symbole) sur chaque rouleau, hors Manifestes et jetons (au plus un de chaque par rouleau).
const T = Object.values(CHANCE_JETONS_SF).reduce((a, b) => a + b, 0);
const special = CHANCE_SCATTER_SF / RANGEES_SF + T / RANGEES_SF;
const p = (r: number, sym: string) => {
  const w = POIDS_BASE_SF[r] as Record<string, number>;
  const tot = Object.values(w).reduce((a, b) => a + b, 0);
  return ((w[sym] ?? 0) / tot) * (1 - special);
};
let lignes = 0;
for (const sym of PAYANTS_SF) {
  const premier = p(0, sym);
  const q = [1, 2, 3, 4].map((r) => p(r, sym) + p(r, 'wild'));
  const auMoins = [1, q[0], q[0] * q[1], q[0] * q[1] * q[2], q[0] * q[1] * q[2] * q[3]];
  for (const n of [3, 4, 5]) lignes += premier * (auMoins[n - 1] - (n < 5 ? auMoins[n] : 0)) * GAINS_SF[sym][n - 3];
}
lignes = (lignes * LIGNES_SF.length) / NB_LIGNES_SF; // en multiples de la mise totale

// Les Manifestes : 3, 4 ou 5 rouleaux sur 5.
const pScat = [3, 4, 5].map((k) => binom(5, CHANCE_SCATTER_SF, k));
const manifestes = pScat.reduce((a, x, i) => a + x * SCATTER_SF.gains[i], 0);

// Les Free Spins (10, 12, 15 tours) : simulés.
const fs = [0, 0, 0];
for (const [i, n] of SCATTER_SF.tours.entries()) {
  const k = i === 0 ? N : Math.round(N / 4);
  let tot = 0;
  for (let j = 0; j < k; j++) tot += jouerGratuitsSF(n, 1000, h).gain / 1000;
  fs[i] = tot / k;
}
const gratuits = pScat.reduce((a, x, i) => a + x * fs[i], 0);

// Le Convoi : exact. Chaque voiture : multiplicateur moyen m, arrivée a ; complet (toutes arrivées) : ×2.
const totM = CONVOI_SF.multis.reduce((a, [, w]) => a + w, 0);
const m = CONVOI_SF.multis.reduce((a, [x, w]) => a + (x * w) / totM, 0);
const a = CONVOI_SF.arrivee;
const convoiDe = (n: number) => n * a * m + (CONVOI_SF.complet - 1) * a ** n * n * m;
const pJ = (j: JetonSF, k: number) => binom(5, CHANCE_JETONS_SF[j], k);
const convoi = [3, 4, 5].reduce((s2, k) => s2 + pJ('convoi', k) * convoiDe(k), 0);

// Le Braquage : simulé (jackpots compris).
const bq = [0, 0, 0];
let jp = 0;
for (const [i, n] of [3, 4, 5].entries()) {
  const k = i === 0 ? N : Math.round(N / 4);
  let tot = 0;
  let totJ = 0;
  for (let j = 0; j < k; j++) {
    const b = jouerBraquageSF(n, 1, h);
    tot += b.x;
    totJ += b.rare;
  }
  bq[i] = tot / k;
  if (i === 0) jp = totJ / k;
}
const braquage = [3, 4, 5].reduce((s2, k, i) => s2 + pJ('braquage', k) * bq[i], 0);

// La Descente : exact (équilibrée : elle vaut le butin × le multiplicateur de départ, quelle que soit la façon de jouer).
const totB = DESCENTE_SF.butins.reduce((x, [, w]) => x + w, 0);
const butin = DESCENTE_SF.butins.reduce((x, [b, w]) => x + (b * w) / totB, 0);
const descente = [3, 4, 5].reduce((s2, k, i) => s2 + pJ('descente', k) * butin * DESCENTE_SF.echelle[DESCENTE_SF.depart[i]], 0);

const total = lignes + manifestes + gratuits + convoi + braquage + descente;
const f = (x: number) => `${(x * 100).toFixed(3)} %`;
const un = (x: number) => `1 sur ${Math.round(1 / x)}`;
console.log(`RETOUR MOYEN : ${f(total)}`);
console.log(`  lignes ${f(lignes)} | manifestes ${f(manifestes)} | free spins ${f(gratuits)} | convoi ${f(convoi)} | braquage ${f(braquage)} | descente ${f(descente)}`);
console.log(`  Free Spins ${un(pScat.reduce((x, y) => x + y))} : 10 tours ${fs[0].toFixed(2)} ×, 12 tours ${fs[1].toFixed(2)} ×, 15 tours ${fs[2].toFixed(2)} ×`);
const pc = (j: JetonSF) => [3, 4, 5].reduce((x, k) => x + pJ(j, k), 0);
console.log(`  Convoi ${un(pc('convoi'))} (${convoiDe(3).toFixed(2)} × à 3 voitures) | Braquage ${un(pc('braquage'))} (${bq.map((x) => x.toFixed(2)).join(' / ')} ×, dont jackpots ${jp.toFixed(2)} ×) | Descente ${un(pc('descente'))} (butin moyen ${butin.toFixed(2)} ×)`);
console.log(`  Jackpots ${JACKPOTS_SF.actifs ? 'actifs' : 'désactivés'} : caisse rare ${BRAQUAGE_SF.rare * 100} % des braquages`);
