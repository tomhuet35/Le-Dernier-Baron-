/**
 * Le retour moyen de Le Grand Prix de Monaco 1929, poste par poste (jeu de base, jackpots, Stands, course, Pole Position),
 * sur des millions de tours simulés (les drapeaux à damier passent d'un tour à l'autre, comme chez un vrai joueur).
 * Lancer : npx tsx rtp-grandprix.ts [tours] [graine]
 */
import { jouerGP, nombreFaconsGP } from './shared/grandprix';
const N = Number(process.argv[2] ?? 200000);
let x = (Number(process.argv[3] ?? 12345) >>> 0) || 1;
const h = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
const mise = 1000;
let drap = 0, tot = 0, base = 0, gp = 0, pod = 0, st = 0, co = 0, po = 0, hits = 0, nCo = 0, nSt = 0, nPo = 0, nGp = 0, nPod = 0, max = 0, cap = 0, facons = 0, coupes = 0, boucles = 0, turbo = 0, cascades = 0;
const coDist: number[] = [];
for (let i = 0; i < N; i++) {
  const t = jouerGP(mise, drap, h);
  drap = t.drapeaux.apres;
  tot += t.gain;
  base += t.base.gain; if (t.base.gain > 0) hits++;
  facons += nombreFaconsGP(t.base.depart);
  cascades += t.base.etapes.length;
  if (t.base.turbo) turbo++;
  if (t.base.grandPrix) { gp += t.base.grandPrix.gain; nGp++; }
  if (t.podium) { pod += t.podium.gain; nPod++; }
  if (t.stands) { st += t.stands.gain; nSt++; }
  if (t.course) { co += t.course.gain; nCo++; coDist.push(t.course.gain / mise); boucles += t.course.boucles; }
  if (t.pole) { po += t.pole.gain + (t.pole.grandPrix?.gain ?? 0); nPo++; }
  if (t.plafonne) cap++;
  max = Math.max(max, t.gain / mise);
}
const m = N * mise;
const pc = (v: number) => (100 * v / m).toFixed(2) + ' %';
coDist.sort((a, b) => a - b);
console.log(`tours ${N}  RTP ${pc(tot)}  | base ${pc(base)}  GP ${pc(gp)} (${nGp})  podium ${pc(pod)} (${nPod})  stands ${pc(st)} (1/${(N / nSt).toFixed(0)})  course ${pc(co)} (1/${(N / nCo).toFixed(0)}, moy ${(co / nCo / mise).toFixed(1)}×, méd ${coDist[coDist.length >> 1]?.toFixed(1)}×, boucles/course ${(boucles / nCo).toFixed(2)})  pole ${pc(po)} (1/${(N / nPo).toFixed(0)}, moy ${(po / Math.max(1, nPo) / mise).toFixed(1)}×)`);
console.log(`gagnants ${(100 * hits / N).toFixed(1)} %  cascades/tour ${(cascades / N).toFixed(2)}  façons moy ${(facons / N).toFixed(0)}  turbo 1/${(N / turbo).toFixed(0)}  max ${max.toFixed(0)}×  plafonnés ${cap}`);
