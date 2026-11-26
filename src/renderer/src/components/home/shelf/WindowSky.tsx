import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { moonLitPath, moonPhase, mulberry32 } from '../../../../../shared/domain/home/sky';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import type { CityPick } from './City';
import { readCityModel } from './cityModelStore';
import SkyLife from './SkyLife';

// EL CIELO DE LA VENTANA (ShelfWindow): la luna en la fase de esta noche,
// estrellas fijas (las mismas todas las noches), el camino de la luna en el
// agua, lo que pasa de vez en cuando (SkyLife: una estrella fugaz, un avión,
// una barca o una nube, nunca dos a la vez) y el cristal. Llega en cuanto Home
// se pinta. La ciudad (City), a la vez si hay una guardada (sale de ella y
// pide la de verdad cuando el renderer está ocioso); si no, cuando el renderer
// está ocioso: mientras, cielo, luna y agua.

const City = lazy(() => import('./City'));

// Encendida una vez, la ciudad no vuelve a esperar al volver a Home.
let warmed = false;

const useIdle = (): boolean => {
  const [on, setOn] = useState(warmed);
  useEffect(() => {
    if (on) return;
    let idle = 0;
    const timer = setTimeout(() => {
      const go = (): void => {
        warmed = true;
        setOn(true);
      };
      if (typeof window.requestIdleCallback === 'function') {
        idle = window.requestIdleCallback(go, { timeout: 1_000 });
      } else {
        go();
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [on]);
  return on;
};

/**
 * Las estrellas: las mismas todas las noches (semilla fija) y en un campo de
 * tamaño fijo, que la ventana solo recorta: al cambiar de tamaño la app, ni se
 * mueven ni se vuelven a sortear. La densidad es la de siempre (una cada
 * 8 px de ancho en los 134 px de cielo de la ventana de diseño).
 */
const STAR_FIELD = { width: 2600, height: 560 } as const;
const STARS = Math.round((STAR_FIELD.width * STAR_FIELD.height) / (8 * 134));
const starsOf = (): string => {
  const random = mulberry32(4242);
  const stars: string[] = [];
  for (let index = 0; index < STARS; index++) {
    const x = Math.round(random() * STAR_FIELD.width);
    const y = Math.round(random() * STAR_FIELD.height);
    const spread = random() < 0.14 ? 0.5 : 0;
    stars.push(
      `${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.2 + random() * 0.65).toFixed(2)})`,
    );
  }
  return stars.join(',');
};
let starField: string | null = null;

const WindowSky = ({
  shelf,
  leadId,
  width,
  sky,
  start,
  edge,
  shift,
  resized,
  roof,
  onPick,
}: {
  shelf: Shelf;
  leadId: string | null;
  width: number;
  sky: number;
  start: number;
  edge: number | null;
  /** Lo que se corría la ciudad retenida antes de colocarla para esta medida (px). */
  shift: number;
  /** Cuántas veces se ha vuelto a colocar la ventana tras cambiar de tamaño. */
  resized: number;
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
}): React.JSX.Element => {
  const on = useIdle();
  const [saved] = useState(() => readCityModel() !== null);
  const stars = (starField ??= starsOf());
  const moon = useMemo(() => moonPhase(shelf.now), [shelf.now]);
  // La luna, en lo alto del cielo que haya y algo más grande con mucho cielo.
  // Con la medida nueva tras cambiar de tamaño, se acomoda despacio.
  const moonSize = Math.round(30 * Math.min(1.45, Math.sqrt(Math.max(1, sky / 214))));
  const moonTop = Math.round(Math.max(20, sky * 0.09));
  return (
    <>
      {/* Las estrellas, recortadas al cielo y apagándose antes del horizonte. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) overflow-hidden [mask-image:linear-gradient(0deg,transparent_64px,#000_100px)]">
        <i
          data-stars
          className="absolute top-0 left-0 size-px rounded-full"
          style={{ boxShadow: stars }}
        />
      </span>
      <svg
        data-moon={moon.phase.toFixed(2)}
        viewBox="0 0 34 34"
        className="pointer-events-none absolute left-[23%] drop-shadow-[0_0_14px_rgb(214_226_255/0.6)] transition-[top,width,height] duration-500 ease-out motion-reduce:transition-none"
        style={{ top: moonTop, width: moonSize, height: moonSize }}
      >
        <circle cx="17" cy="17" r="14" fill="#1b2640" />
        <path d={moonLitPath(moon)} fill="#e8eeff" />
      </svg>
      <i className="pointer-events-none absolute bottom-0 left-[calc(23%-6px)] h-(--hz) w-[42px] bg-[linear-gradient(180deg,rgb(214_226_255/0.26),transparent_72%)] blur-[8px]" />
      {/* De uno en uno: una estrella fugaz, un avión, una barca o una nube. */}
      <SkyLife
        shelf={shelf}
        width={width}
        moon={{ left: width * 0.23, top: moonTop, size: moonSize }}
      />
      {/* El resplandor de la ciudad en el cielo, aunque aún no haya llegado. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) bg-[radial-gradient(46%_62%_at_70%_100%,rgb(255_170_110/0.2),transparent_70%),radial-gradient(34%_44%_at_40%_100%,rgb(150_140_220/0.12),transparent_70%)]" />
      {(on || saved) && (
        <Suspense fallback={null}>
          <City
            shelf={shelf}
            leadId={leadId}
            width={width}
            sky={sky}
            start={start}
            edge={edge}
            shift={shift}
            resized={resized}
            fetch={on}
            roof={roof}
            onPick={onPick}
          />
        </Suspense>
      )}
      {/* El cristal: sombra por dentro del marco y dos reflejos en diagonal. */}
      <span className="pointer-events-none absolute inset-0 z-[7000] bg-[linear-gradient(115deg,transparent_0_41%,rgb(190_215_255/0.035)_41%_46%,transparent_46%_48.5%,rgb(190_215_255/0.025)_48.5%_50%,transparent_50%)] shadow-[inset_0_16px_30px_rgb(0_0_0/0.75),inset_0_0_70px_rgb(0_0_0/0.4)]" />
    </>
  );
};

export default WindowSky;
