import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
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
/** Dónde empieza la ciudad si no hay caja delante (fracción del ancho). */
const LOOSE_START = 0.02;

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
  const [box, setBox] = useState<{
    width: number;
    height: number;
    start: number;
    edge: number | null;
  }>({
    width: 0,
    height: 0,
    start: LOOSE_START,
    edge: null,
  });

  // El ancho y el cielo de la ventana, y dónde acaba la caja de delante (la
  // ciudad empieza a su derecha).
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = (): void => {
      const rect = element.getBoundingClientRect();
      const width = Math.round(rect.width);
      const hero = element.parentElement?.querySelector<HTMLElement>('[data-hero-case]');
      const right = hero ? hero.getBoundingClientRect().right - rect.left + 12 : 0;
      const start = width > 0 && right > 0 ? Math.min(0.6, right / width) : LOOSE_START;
      const next = {
        width,
        height: Math.round(rect.height),
        start: Math.round(start * 1000) / 1000,
        edge: right > 0 ? right : null,
      };
      setBox((previous) =>
        previous.width === next.width &&
        previous.height === next.height &&
        previous.start === next.start &&
        previous.edge === next.edge
          ? previous
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [leadId, shelf.hands.length]);

  const horizon = horizonOf(box.height);

  return (
    <div
      ref={root}
      aria-hidden
      data-zone="hands"
      data-window
      style={{ '--hz': `${horizon}px` } as React.CSSProperties}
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
