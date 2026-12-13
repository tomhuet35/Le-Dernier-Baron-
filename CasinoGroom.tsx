/**
 * Le Groom du Baron's Fortune : le petit boulot des joueurs à sec (voir shared/groom.ts).
 *
 * Plein écran : le grand hall, les invités du balcon qui jettent des pourboires. Le joueur glisse le groom (doigt, souris
 * ou flèches) pour rattraper pièces, billets et jetons sur son plateau, et esquive les coupes de champagne (3 brisées :
 * fin). La pluie vient du serveur ; à la fin, il compte lui-même ce qui a été rattrapé et verse le pourboire.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { VueCasino } from '../../shared/casino';
import { gainGroom, POINTS_GROOM, type ChuteGroom, type ObjetGroom } from '../../shared/groom';
import type { Appel } from './App';
import { dollars } from './casinoOutils';
import { tr } from './traduction';
import { jouerEffet } from './ui';
import './groom.css';

interface Partie {
  chutes: ChuteGroom[];
  duree: number;
  vies: number;
  gainMax: number;
  possibles: number;
}

const IMAGES: Record<ObjetGroom, string> = {
  piece: '/cartes/cf-piece-or.webp',
  billet: '/cartes/butin-billet.webp',
  jeton: '/cartes/jeton-rouge.webp',
  diamant: '/cartes/jeton-diamant.webp',
  coupe: '/cartes/bw-fc-coupe-pleine.webp',
};
/** Largeur de chaque objet, en part de la largeur du groom. */
const TAILLES: Record<ObjetGroom, number> = { piece: 0.27, billet: 0.4, jeton: 0.27, diamant: 0.31, coupe: 0.26 };
/** Le plateau dans l'image du groom (315 × 640) : centre, demi-largeur (en part de la largeur), hauteur du dessus (en part de la hauteur). */
const PLATEAU = { centre: 0.49, demi: 0.35, haut: 0.04 };
const RATIO_GROOM = 315 / 640;

export function JeuGroom({ g, appel, onVue, onFermer }: { g: { restantes: number; prochaine: number; gainMax: number }; appel: Appel; onVue: (v: VueCasino) => void; onFermer: () => void }) {
  const [etape, setEtape] = useState<'intro' | 'jeu' | 'fin'>('intro');
  const [partie, setPartie] = useState<Partie | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [resultat, setResultat] = useState<{ gain: number } | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const attente = Math.max(0, g.prochaine - maintenant);

  const commencer = async () => {
    setOccupe(true);
    setErreur(null);
    const r = (await appel('casino_groom_debut')) as { ok: boolean; erreur?: string; casino?: VueCasino } & Partial<Partie>;
    setOccupe(false);
    if (r.casino) onVue(r.casino);
    if (!r.ok || !r.chutes) return setErreur(r.erreur ?? tr('Le groom n’est pas disponible.', 'The bellboy is not available.'));
    jouerEffet('casino_annonce');
    setPartie({ chutes: r.chutes, duree: r.duree ?? 40_000, vies: r.vies ?? 3, gainMax: r.gainMax ?? g.gainMax, possibles: r.possibles ?? 1 });
    setEtape('jeu');
  };

  const finir = async (attrapes: number[], brisees: number[]) => {
    setEtape('fin');
    const r = (await appel('casino_groom_fin', { attrapes, brisees })) as { ok: boolean; erreur?: string; gain?: number; casino?: VueCasino };
    if (r.casino) onVue(r.casino);
    if (!r.ok) {
      setErreur(r.erreur ?? tr('Le pourboire n’a pas pu être versé.', 'The tip could not be paid.'));
      setResultat({ gain: 0 });
      return;
    }
    setResultat({ gain: r.gain ?? 0 });
    if ((r.gain ?? 0) > 0) jouerEffet('machine_pieces');
  };

  return (
    <div className="gr" role="dialog" aria-label={tr('Le Groom du Baron’s Fortune', 'The Baron’s Fortune Bellboy')}>
      {etape === 'jeu' && partie ? (
        <Terrain partie={partie} onFin={(a, b) => void finir(a, b)} />
      ) : (
        <div className="gr-carte">
          <img className="gr-carte-groom" src={etape === 'fin' && resultat && resultat.gain > 0 ? '/cartes/groom-bravo.webp' : '/cartes/groom-explique.webp'} alt="" />
          {etape === 'intro' ? (
            <>
              <h2>{tr('Le Groom du Baron’s Fortune', 'The Baron’s Fortune Bellboy')}</h2>
              <p>{tr('Les invités du balcon jettent des pourboires : rattrape pièces, billets et jetons sur ton plateau. Attention aux coupes de champagne : 3 brisées et le service s’arrête !', 'Guests on the balcony toss tips: catch coins, bills and chips on your tray. Watch out for champagne coupes: break 3 and your shift is over!')}</p>
              <p className="gr-info">
                {tr(`Jusqu’à ${dollars(g.gainMax)} par service · ${g.restantes} service${g.restantes > 1 ? 's' : ''} restant${g.restantes > 1 ? 's' : ''} aujourd’hui`, `Up to ${dollars(g.gainMax)} per shift · ${g.restantes} shift${g.restantes > 1 ? 's' : ''} left today`)}
              </p>
              {erreur && <p className="cas-erreur">{erreur}</p>}
              <div className="gr-boutons">
                <button type="button" onClick={onFermer}>
                  {tr('Retour', 'Back')}
                </button>
                <button type="button" className="principal" disabled={occupe || g.restantes <= 0 || attente > 0} onClick={() => void commencer()}>
                  {g.restantes <= 0 ? tr('Revenez demain', 'Come back tomorrow') : attente > 0 ? tr(`Pause : ${Math.ceil(attente / 1000)} s`, `Break: ${Math.ceil(attente / 1000)} s`) : tr('Prendre le service', 'Start the shift')}
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>{resultat ? (resultat.gain > 0 ? tr('Beau service !', 'Great shift!') : tr('Pas de pourboire…', 'No tips…')) : tr('Le Baron compte les pourboires…', 'The Baron counts the tips…')}</h2>
              {resultat && <p className="gr-gain">+{dollars(resultat.gain)}</p>}
              {erreur && <p className="cas-erreur">{erreur}</p>}
              <div className="gr-boutons">
                <button type="button" className="principal" disabled={!resultat} onClick={onFermer}>
                  {tr('Retour au salon', 'Back to the lounge')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** La partie : la boucle d'animation pilote directement les éléments (pas de rendu React à chaque image). */
function Terrain({ partie, onFin }: { partie: Partie; onFin: (attrapes: number[], brisees: number[]) => void }) {
  const zone = useRef<HTMLDivElement>(null);
  const groom = useRef<HTMLDivElement>(null);
  const objets = useRef<(HTMLImageElement | null)[]>([]);
  const cible = useRef<number | null>(null);
  const [vies, setVies] = useState(partie.vies);
  const [points, setPoints] = useState(0);
  const [oups, setOups] = useState(false);
  const [restant, setRestant] = useState(partie.duree);
  const [eclats, setEclats] = useState<{ cle: number; x: number; y: number; texte: string; coupe: boolean }[]>([]);
  const [paysage] = useState(() => window.innerWidth > window.innerHeight);

  useEffect(() => {
    const z = zone.current;
    const gr = groom.current;
    if (!z || !gr) return;
    let W = z.clientWidth;
    let H = z.clientHeight;
    const mesurer = () => {
      W = z.clientWidth;
      H = z.clientHeight;
    };
    window.addEventListener('resize', mesurer);
    // La bande de jeu : pas plus large que 1,1 × la hauteur (sur un écran large, on ne court pas d'un bout à l'autre).
    const bande = () => {
      const l = Math.min(W, H * 1.1);
      return { g: (W - l) / 2, l };
    };
    const hauteurGroom = () => Math.min(H * 0.34, W * 0.62);
    let gx = W / 2;
    cible.current = gx;
    const debut = performance.now();
    let avant = debut;
    const faits = new Map<number, 'attrape' | 'brise' | 'rate'>();
    const attrapes: number[] = [];
    const brisees: number[] = [];
    let pts = 0;
    let coupes = 0;
    let cle = 0;
    let fini = false;
    let dernierRestant = -1;
    let minuterieOups = 0;
    const clavier = (e: KeyboardEvent) => {
      const pas = bande().l * 0.08;
      if (e.key === 'ArrowLeft') cible.current = (cible.current ?? gx) - pas;
      if (e.key === 'ArrowRight') cible.current = (cible.current ?? gx) + pas;
    };
    window.addEventListener('keydown', clavier);

    const eclat = (x: number, y: number, texte: string, coupe: boolean) => {
      const k = cle++;
      setEclats((l) => [...l.slice(-8), { cle: k, x, y, texte, coupe }]);
      window.setTimeout(() => setEclats((l) => l.filter((e) => e.cle !== k)), 900);
    };

    let raf = 0;
    const image = (now: number) => {
      const dt = Math.min(0.05, (now - avant) / 1000);
      avant = now;
      const t = now - debut;
      const { g, l } = bande();
      const hg = hauteurGroom();
      const lg = hg * RATIO_GROOM;
      // Le groom suit le doigt (avec un peu d'inertie), sans sortir de la bande.
      const min = g + lg * 0.3;
      const max = g + l - lg * 0.3;
      const c = Math.min(max, Math.max(min, cible.current ?? gx));
      cible.current = c;
      gx += (c - gx) * Math.min(1, dt * 16);
      const basGroom = H * 0.985;
      const yPlateau = basGroom - hg + hg * PLATEAU.haut;
      gr.style.height = `${hg}px`;
      gr.style.transform = `translate3d(${gx - lg * PLATEAU.centre}px, ${basGroom - hg}px, 0) rotate(${Math.max(-6, Math.min(6, (c - gx) / 18))}deg)`;
      const y0 = H * (paysage ? 0.27 : 0.2);
      partie.chutes.forEach((ch, i) => {
        const el = objets.current[i];
        if (!el) return;
        const u = (t - ch.t) / ch.d;
        const etat = faits.get(ch.id);
        if (u < 0 || etat === 'attrape' || etat === 'brise') {
          el.style.display = 'none';
          return;
        }
        const taille = lg * TAILLES[ch.objet];
        const x = g + ch.x * l;
        const y = y0 + (yPlateau - y0) * u;
        if (y > H + taille) {
          el.style.display = 'none';
          return;
        }
        // Le passage au niveau du plateau : rattrapé (ou brisé) s'il est au-dessus, raté sinon.
        if (u >= 1 && !etat) {
          const dessus = Math.abs(x - gx) < lg * PLATEAU.demi + taille * 0.35;
          if (!dessus) faits.set(ch.id, 'rate');
          else if (ch.objet === 'coupe') {
            faits.set(ch.id, 'brise');
            brisees.push(ch.id);
            coupes++;
            setVies(partie.vies - coupes);
            setOups(true);
            window.clearTimeout(minuterieOups);
            minuterieOups = window.setTimeout(() => setOups(false), 700);
            eclat(x, yPlateau, '', true);
            jouerEffet('ev_fracas', { volume: 0.6 });
            navigator.vibrate?.(80);
            el.style.display = 'none';
            if (coupes >= partie.vies) fini = true;
            return;
          } else {
            faits.set(ch.id, 'attrape');
            attrapes.push(ch.id);
            pts += POINTS_GROOM[ch.objet];
            setPoints(pts);
            eclat(x, yPlateau, `+${POINTS_GROOM[ch.objet]}`, false);
            jouerEffet(ch.objet === 'piece' || ch.objet === 'billet' ? 'fc_ting' : 'jeton', { volume: 0.55 });
            el.style.display = 'none';
            return;
          }
        }
        el.style.display = 'block';
        el.style.width = `${taille}px`;
        el.style.opacity = String(Math.min(1, u * 6));
        const tourne = ch.objet === 'billet' ? Math.sin(t / 180 + ch.id) * 25 : ch.objet === 'coupe' ? Math.sin(t / 260 + ch.id) * 12 : ((t / 6 + ch.id * 40) % 360) * (ch.id % 2 ? 1 : -1);
        el.style.transform = `translate3d(${x - taille / 2}px, ${y - taille / 2}px, 0) rotate(${tourne}deg)`;
      });
      const r = Math.max(0, Math.ceil((partie.duree - t) / 1000));
      if (r !== dernierRestant) {
        dernierRestant = r;
        setRestant(r * 1000);
      }
      if (t >= partie.duree) fini = true;
      if (fini) {
        window.setTimeout(() => onFin(attrapes, brisees), coupes >= partie.vies ? 700 : 200);
        return;
      }
      raf = requestAnimationFrame(image);
    };
    raf = requestAnimationFrame(image);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(minuterieOups);
      window.removeEventListener('resize', mesurer);
      window.removeEventListener('keydown', clavier);
    };
    // La partie ne se relance pas : une seule boucle, montée une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suivre = (e: PointerEvent) => {
    const z = zone.current;
    if (!z) return;
    cible.current = e.clientX - z.getBoundingClientRect().left;
  };

  const vivant = partie.vies - vies;
  return (
    <div ref={zone} className={`gr-zone ${paysage ? 'paysage' : 'portrait'}`} onPointerDown={suivre} onPointerMove={suivre}>
      <div className="gr-hud">
        <span className="gr-vies" aria-label={tr(`${vies} coupes avant la fin`, `${vies} coupes left`)}>
          {Array.from({ length: partie.vies }, (_, k) => (
            <img key={k} src="/cartes/bw-fc-coupe-pleine.webp" alt="" className={k < vivant ? 'brisee' : ''} />
          ))}
        </span>
        <span className="gr-temps">
          <i style={{ width: `${(100 * restant) / partie.duree}%` }} />
          <b>{Math.ceil(restant / 1000)} s</b>
        </span>
        <span className="gr-pourboire">{dollars(gainGroom(points, partie.possibles, partie.gainMax))}</span>
      </div>
      {partie.chutes.map((c, i) => (
        <img
          key={c.id}
          ref={(el) => {
            objets.current[i] = el;
          }}
          className={`gr-objet ${c.objet}`}
          src={IMAGES[c.objet]}
          alt=""
          draggable={false}
        />
      ))}
      <div ref={groom} className="gr-groom">
        <img src="/cartes/groom-perso.webp" alt="" draggable={false} style={{ opacity: oups ? 0 : 1 }} />
        <img src="/cartes/groom-oups.webp" alt="" draggable={false} style={{ opacity: oups ? 1 : 0 }} />
      </div>
      {eclats.map((e) => (
        <span key={e.cle} className={`gr-eclat ${e.coupe ? 'coupe' : ''}`} style={{ left: e.x, top: e.y } as CSSProperties}>
          {e.texte}
        </span>
      ))}
    </div>
  );
}
