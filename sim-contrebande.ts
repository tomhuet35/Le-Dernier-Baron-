/**
 * Simulation de The Smuggler's Fortune : des millions de tours, le retour moyen et sa répartition, la fréquence des
 * gains et des bonus, la volatilité, le plafond. Lancer : npx tsx sim-contrebande.ts [tours] [graine]
 */
import {
  DESCENTE_SF,
  GAIN_MAX_SF,
  etapeDescenteSF,
  jouerSF,
  sommetDescenteSF,
  valeurDescenteSF,
  type DescenteSF,
} from './shared/contrebande';

const N = Number(process.argv[2] ?? 2_000_000);
let s = Number(process.argv[3] ?? 12345) >>> 0 || 1;
const h = () => {
  s ^= s << 13;
  s >>>= 0;
  s ^= s >>> 17;
  s ^= s << 5;
  s >>>= 0;
  return s / 4294967296;
};
const entierH = (n: number) => Math.min(n - 1, Math.floor(h() * n));

const mise = 1000;
const t = { lignes: 0, scatter: 0, gratuits: 0, convoi: 0, braquage: 0, descente: 0, jackpots: 0 };
const nb = { gagnants: 0, gratuits: 0, convoi: 0, braquage: 0, descente: 0, plafond: 0, jackpot: { mini: 0, minor: 0, major: 0, grand: 0 } as Record<string, number>, livraisons: 0, toursGratuits: 0, relances: 0 };
let somme = 0;
let somme2 = 0;
let max = 0;
const seuils = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
const auDessus = seuils.map(() => 0);
const gainsBonus = { convoi: [] as number[], braquage: [] as number[], descente: [] as number[], gratuits: [] as number[] };
// Descente : la valeur attendue (équilibrée) et trois façons de jouer, pour vérifier qu'elles rapportent pareil.
const strat = { toujoursSecuriser: 0, toujoursContinuer: 0, auHasard: 0, attendue: 0 };
const jouerDescente = (d0: DescenteSF, choisir: (d: DescenteSF) => boolean) => {
  let d = d0;
  for (;;) {
    if (sommetDescenteSF(d.cran) || !choisir(d)) return valeurDescenteSF(d);
    const e = etapeDescenteSF(d, entierH);
    if (!e.reussi) return d.butin;
    d = e.descente;
  }
};

for (let i = 0; i < N; i++) {
  const r = jouerSF(mise, h);
  let g = r.gain;
  t.lignes += r.gainLignes;
  t.scatter += r.gainScatter;
  if (r.gain > 0) nb.gagnants++;
  if (r.plafonne) nb.plafond++;
  if (r.gratuits) {
    nb.gratuits++;
    t.gratuits += r.gratuits.gain;
    gainsBonus.gratuits.push(r.gratuits.gain / mise);
    nb.toursGratuits += r.gratuits.tours.length;
    nb.livraisons += r.gratuits.tours.filter((x) => x.livraison).length;
    nb.relances += r.gratuits.tours.filter((x) => x.plus > 0).length;
  }
  if (r.convoi) {
    nb.convoi++;
    t.convoi += r.convoi.gain;
    gainsBonus.convoi.push(r.convoi.x);
  }
  if (r.braquage) {
    nb.braquage++;
    t.braquage += r.braquage.gain;
    gainsBonus.braquage.push(r.braquage.x);
    if (r.braquage.jackpot) {
      nb.jackpot[r.braquage.jackpot]++;
      t.jackpots += r.braquage.rare * mise;
    }
  }
  if (r.descente) {
    nb.descente++;
    const attendue = r.descente.butin * DESCENTE_SF.echelle[r.descente.cran];
    strat.attendue += attendue;
    strat.toujoursSecuriser += jouerDescente(r.descente, () => false);
    strat.toujoursContinuer += jouerDescente(r.descente, () => true);
    const auHasard = jouerDescente(r.descente, () => h() < 0.5);
    strat.auHasard += auHasard;
    const gd = Math.min(Math.round(attendue * mise), Math.max(0, GAIN_MAX_SF * mise - g));
    t.descente += gd;
    g += gd;
    gainsBonus.descente.push(attendue);
  }
  somme += g;
  somme2 += (g / mise) ** 2;
  if (g > max) max = g;
  seuils.forEach((x, k) => {
    if (g >= x * mise) auDessus[k]++;
  });
}

const mises = N * mise;
const pc = (x: number) => `${((x / mises) * 100).toFixed(3)} %`;
const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const un = (n: number) => (n ? `1 sur ${Math.round(N / n).toLocaleString('fr-FR')}` : 'jamais');
const rtp = somme / mises;
const ecart = Math.sqrt(somme2 / N - rtp * rtp);
console.log(`Tours simulés : ${N.toLocaleString('fr-FR')}`);
console.log(`RETOUR MOYEN : ${(rtp * 100).toFixed(3)} %  (± ${((1.96 * ecart) / Math.sqrt(N) * 100).toFixed(3)} % à 95 %)`);
console.log(`  lignes ${pc(t.lignes)} | manifestes ${pc(t.scatter)} | free spins ${pc(t.gratuits)} | convoi ${pc(t.convoi)} | braquage ${pc(t.braquage)} (dont jackpots ${pc(t.jackpots)}) | descente ${pc(t.descente)}`);
console.log(`Tours gagnants : ${((nb.gagnants / N) * 100).toFixed(2)} %   écart type par tour : ${ecart.toFixed(2)} × la mise`);
console.log(`Free Spins : ${un(nb.gratuits)} (gain moyen ${moy(gainsBonus.gratuits).toFixed(1)} ×, ${(nb.toursGratuits / Math.max(1, nb.gratuits)).toFixed(1)} tours, livraisons ${((nb.livraisons / Math.max(1, nb.toursGratuits)) * 100).toFixed(1)} % des tours, relances ${nb.relances})`);
console.log(`Convoi : ${un(nb.convoi)} (moyenne ${moy(gainsBonus.convoi).toFixed(1)} ×) | Braquage : ${un(nb.braquage)} (moyenne ${moy(gainsBonus.braquage).toFixed(1)} ×) | Descente : ${un(nb.descente)} (moyenne ${moy(gainsBonus.descente).toFixed(1)} ×)`);
console.log(`Jackpots : MINI ${un(nb.jackpot.mini)}, MINOR ${un(nb.jackpot.minor)}, MAJOR ${un(nb.jackpot.major)}, GRAND ${un(nb.jackpot.grand)}`);
console.log(`Descente, 3 façons de jouer (moyenne par descente) : attendue ${(strat.attendue / Math.max(1, nb.descente)).toFixed(2)} | toujours sécuriser ${(strat.toujoursSecuriser / Math.max(1, nb.descente)).toFixed(2)} | toujours continuer ${(strat.toujoursContinuer / Math.max(1, nb.descente)).toFixed(2)} | au hasard ${(strat.auHasard / Math.max(1, nb.descente)).toFixed(2)}`);
console.log(`Plus gros gain : ${(max / mise).toFixed(0)} × la mise ; plafond atteint ${nb.plafond} fois`);
console.log(`Gains d'au moins : ${seuils.map((x, k) => `${x}× ${un(auDessus[k])}`).join(' | ')}`);
