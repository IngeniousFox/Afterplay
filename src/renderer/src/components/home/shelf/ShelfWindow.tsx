import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '@/lib/utils';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import {
  EMPTY_WINDOW_BOX,
  heldCityShift,
  settleDelay,
  windowBoxOf,
  type WindowBox,
} from '../../../../../shared/domain/home/windowResize';
import type { CityPick } from './City';

// LA VENTANA, de pared a pared y detrás de todo: el cielo de esta noche, el
// agua y, al otro lado, la ciudad de lo que has jugado. El horizonte está a
// 178 px del alféizar con la ventana a su alto de diseño, y con más alto, el
// agua crece en proporción (hasta 240). Es un sitio donde soltar: «en tus
// manos» es toda la ventana.
//
// Aquí solo el marco (el degradado del cielo y del agua, y lo que mide); lo de
// dentro llega aparte: el cielo (WindowSky) en cuanto Home se pinta, y la
// ciudad (City) cuando además el renderer está ocioso. Nada de eso cuenta en
// el arranque.
//
// Al cambiar de tamaño la app (windowResize.ts), lo que se dibuja con la
// medida (la ciudad y sus lienzos, la luna, el avión) se queda con la última
// medida buena mientras se arrastra el borde; el horizonte sigue al tamaño por
// CSS y la ciudad se corre lo justo para seguir a la caja de delante. Cuando
// el tamaño se queda quieto, se coloca una vez y la ciudad se desliza a su
// sitio (City.tsx).

const loadSky = (): Promise<typeof import('./WindowSky')> => import('./WindowSky');
const WindowSky = lazy(loadSky);

/**
 * Con una ciudad guardada (la clave es la de cityModelStore.ts), el cielo, la
 * ciudad, su modelo y lo guardado de sus carátulas se piden en cuanto carga
 * la app, a la vez, en vez de esperar a que Home se pinte. Los trozos siguen
 * siendo aparte: aquí solo está el aviso.
 */
const warmCity = (): void => {
  try {
    if (!localStorage.getItem('afterplay-city-model')) return;
  } catch {
    return;
  }
  void loadSky();
  void import('./City');
  void import('./cityModelStore').then((store) => store.readCityModel());
  void import('./cityCovers').then((covers) => covers.restoreCoverThumbs());
};
warmCity();

/** Del alféizar al horizonte (px), con la ventana a su alto de diseño (392). */
const HORIZON = 178;
const DESIGN_HEIGHT = 392;
/** Con mucho alto, el agua también crece, pero no más que esto. */
const HORIZON_MAX = 240;

/** El horizonte de una ventana de este alto: en proporción, entre 178 y 240. */
const horizonOf = (height: number): number =>
  Math.min(HORIZON_MAX, Math.max(HORIZON, Math.round((height * HORIZON) / DESIGN_HEIGHT)));

export const ShelfWindow = ({
  shelf,
  leadId,
  roof,
  onPick,
  className,
}: {
  shelf: Shelf;
  leadId: string | null;
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
  className?: string;
}): React.JSX.Element => {
  const root = useRef<HTMLDivElement>(null);
  // La caja con la que está colocada la ciudad. Mientras se arrastra el borde
  // de la app no cambia: solo el horizonte (`--hz`) y lo que se corre la
  // ciudad retenida (`--city-shift`), escritos directamente en el estilo, sin
  // pasar por React. Cuando el tamaño lleva un momento quieto, se coloca.
  const [box, setBox] = useState<WindowBox & { shift: number; resized: number }>({
    ...EMPTY_WINDOW_BOX,
    shift: 0,
    resized: 0,
  });
  const settled = useRef<WindowBox>(EMPTY_WINDOW_BOX);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let live: WindowBox = settled.current;
    const settle = (now: boolean): void => {
      timer = null;
      // Lo que se corría la ciudad retenida justo antes: los lienzos que aún
      // enseñan lo anterior se quedan ahí hasta que llega lo nuevo.
      const shift = heldCityShift(settled.current, live);
      settled.current = live;
      const update = (previous: typeof box): typeof box => ({
        ...live,
        shift,
        resized: previous.resized + 1,
      });
      // Desde el temporizador, la ciudad nueva y el fin del corrimiento van en
      // el mismo fotograma (si no, uno enseñaría lo viejo sin correr).
      if (now) setBox(update);
      else flushSync(() => setBox(update));
      element.style.setProperty('--city-shift', '0px');
    };
    const measure = (): void => {
      const rect = element.getBoundingClientRect();
      const hero = element.parentElement?.querySelector<HTMLElement>('[data-hero-case]');
      const right = hero ? hero.getBoundingClientRect().right - rect.left + 12 : 0;
      live = windowBoxOf(rect.width, rect.height, right);
      element.style.setProperty('--hz', `${horizonOf(live.height)}px`);
      element.style.setProperty('--city-shift', `${heldCityShift(settled.current, live)}px`);
      const wait = settleDelay(settled.current, live);
      if (timer) clearTimeout(timer);
      timer = null;
      if (wait === null) return;
      if (wait === 0) settle(true);
      else timer = setTimeout(() => settle(false), wait);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [leadId, shelf.hands.length]);

  const horizon = horizonOf(box.height);

  return (
    <div
      ref={root}
      aria-hidden
      data-zone="hands"
      data-window
      className={cn(
        'group/window relative z-1 overflow-hidden',
        'bg-[linear-gradient(180deg,#04070d_0,#0a1322_28%,#15213a_calc(100%-var(--hz)-96px),#2c2a49_calc(100%-var(--hz)-26px),#4a344b_calc(100%-var(--hz)),#0b1424_calc(100%-var(--hz)),#060a13_100%)]',
        className,
      )}
    >
      {box.width > 0 && (
        <Suspense fallback={null}>
          <WindowSky
            shelf={shelf}
            leadId={leadId}
            width={box.width}
            sky={Math.max(0, box.height - horizon)}
            start={box.start}
            edge={box.edge}
            shift={box.shift}
            resized={box.resized}
            roof={roof}
            onPick={onPick}
          />
        </Suspense>
      )}
      {/* Mientras se arrastra: el contorno de «se puede soltar aquí» y, encima,
          el de «soltarás aquí», por encima del cristal. */}
      <span
        className={cn(
          'pointer-events-none absolute inset-0 z-[7100]',
          'group-data-[can]/window:outline-1 group-data-[can]/window:outline-offset-[-7px] group-data-[can]/window:outline-phosphor/60 group-data-[can]/window:outline-dashed',
          'group-data-[over]/window:shadow-[inset_0_0_0_2px_rgb(255_179_71/0.85)]',
        )}
      />
    </div>
  );
};
