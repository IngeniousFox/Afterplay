import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  layoutCity,
  type CityBuilding,
  type CityLayout,
} from '../../../../../shared/domain/home/city';
import { formatHours } from '../../../../../shared/format';
import { drawCitySliced } from '../../home/shelf/cityCanvas';
import {
  coverThumb,
  coverThumbsRestored,
  loadCoverThumbs,
  restoreCoverThumbs,
} from '../../home/shelf/cityCovers';
import { readCityModel } from '../../home/shelf/cityModelStore';
import { useCity } from '../../home/shelf/useCity';
import { useShelf } from '../../home/shelf/useShelf';
import { useDayNow } from '../../../hooks/useDayNow';

// LA CIUDAD AL OTRO LADO DEL AGUA, VISTA DESDE LA ORILLA (Talk «la orilla»). La misma ciudad que Home: los mismos datos y el mismo modelo
// (`useShelf` + `useCity`, `buildCity`, `layoutCity`) y el mismo dibujo
// (`drawCitySliced` de cityCanvas.ts, con sus carátulas en miniatura), solo
// de lectura y más lejos: se coloca con la medida de Home (`CITY_DESIGN_SKY`)
// y se pinta a escala para el cielo, más bajo, del panorama. Un lienzo para la
// ciudad, su copia invertida en el agua y el resplandor de las ventanas.
//
// Se carga aparte y cuando el renderer está ocioso (Talk.tsx): el cielo, la
// luna y el agua salen antes. Si Home dejó una ciudad guardada, sale de ella
// en cuanto se monta y la consulta solo la confirma.
//
// Desde aquí se sabe dónde está el edificio de cada juego: para encender los
// que mira una respuesta (`seen`) y para atracar un farolillo debajo.

/** El cielo con el que Home coloca su ciudad (city.ts). */
const DESIGN_SKY = 214;

/** El sitio de un juego en la ciudad: su centro y su alto, en px del panorama. */
export type CityPlace = { x: number; width: number; height: number };

const clamp = (min: number, value: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Cuánto se encoge la ciudad de Home para caber en este cielo. */
const cityScale = (sky: number): number => clamp(0.45, sky / DESIGN_SKY, 1);

/** Los sitios de cada juego (su edificio más reciente o su obra), en px del panorama. */
const placesOf = (layout: CityLayout, k: number, room: number): Map<string, CityPlace> => {
  const places = new Map<string, CityPlace>();
  for (const placed of layout.buildings) {
    places.set(placed.building.gameId, {
      x: (placed.left + placed.width / 2) * k,
      width: placed.width * k,
      height: Math.min(placed.height, room) * k,
    });
  }
  for (const placed of layout.sites) {
    places.set(placed.site.id, {
      x: (placed.left + placed.width / 2) * k,
      width: placed.width * k,
      height: Math.min(placed.height, room) * k,
    });
  }
  return places;
};

/** Cuánto tarda en apagarse un edificio que miró (ms). */
const SEEN_MS = 2_600;
/** Entre una caja que entra a la luz y la siguiente (ms), como en el campamento. */
const SEEN_STEP_MS = 190;

const CityBand = ({
  width,
  sky,
  room,
  seen,
  onPlaces,
  labelled = false,
}: {
  /** El ancho del panorama (px). */
  width: number;
  /** El cielo del panorama con una charla abierta: la ciudad se mide con él. */
  sky: number;
  /** El cielo más alto que puede tener (la apertura): lo que se pinta hacia arriba. */
  room: number;
  /** Los juegos que mira la respuesta en vivo, en orden: sus edificios se encienden un rato. */
  seen: readonly string[];
  onPlaces: (places: ReadonlyMap<string, CityPlace>) => void;
  /** Con su rótulo a la vista (la apertura): cuántos terminaste y el más alto. */
  labelled?: boolean;
}): React.JSX.Element | null => {
  // La ciudad de la orilla, con el día de juego: cambia a las 06:00 con Talk abierta.
  const now = useDayNow('play');
  const [saved] = useState(readCityModel);
  const { shelf } = useShelf(now);
  const { city: live } = useCity(true, shelf, shelf.hands[0]?.id ?? null);
  const city = live ?? saved?.city ?? null;
  const k = cityScale(sky);
  const designWidth = width / k;
  const designRoom = Math.max(sky, room) / k;
  const layout = useMemo(
    () =>
      city && width > 0
        ? layoutCity(city, { width: designWidth, sky: sky / k, start: 0.02, zoom: 1 })
        : null,
    [city, width, designWidth, sky, k],
  );
  const places = useMemo(
    () => (layout ? placesOf(layout, k, designRoom) : new Map<string, CityPlace>()),
    [layout, k, designRoom],
  );
  useEffect(() => onPlaces(places), [places, onPlaces]);

  // Las carátulas en miniatura: las guardadas primero; las que falten, al ralentí.
  const [restored, setRestored] = useState(coverThumbsRestored);
  useEffect(() => {
    if (restored) return undefined;
    let active = true;
    const done = (): void => {
      if (active) setRestored(true);
    };
    const cap = setTimeout(done, 300);
    void restoreCoverThumbs().then(done);
    return () => {
      active = false;
      clearTimeout(cap);
    };
  }, [restored]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!layout) return undefined;
    const urls = [
      ...layout.sites.map((item) => item.site.coverUrl),
      ...layout.endless.map((item) => item.endless.coverUrl),
      ...[...layout.buildings].sort((a, b) => a.row - b.row).map((item) => item.building.coverUrl),
    ];
    let stop: (() => void) | null = null;
    const idle = requestIdleCallback(
      () => {
        stop = loadCoverThumbs(urls, () => setTick((value) => value + 1));
      },
      { timeout: 1_500 },
    );
    return () => {
      cancelIdleCallback(idle);
      stop?.();
    };
  }, [layout]);

  // La ciudad entera, pintada a tandas en un lienzo aparte y volcada en los tres.
  const body = useRef<HTMLCanvasElement>(null);
  const mirror = useRef<HTMLCanvasElement>(null);
  const bloom = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!layout || !restored) return undefined;
    let stale = false;
    const isStale = (): boolean => stale;
    const scratch = document.createElement('canvas');
    const glow = document.createElement('canvas');
    void (async () => {
      const done =
        (await drawCitySliced(
          scratch,
          layout,
          designWidth,
          designRoom,
          'water',
          coverThumb,
          isStale,
        )) &&
        (await drawCitySliced(glow, layout, designWidth, designRoom, 'bloom', coverThumb, isStale));
      if (!done || stale) return;
      for (const [target, source] of [
        [body.current, scratch],
        [mirror.current, scratch],
        [bloom.current, glow],
      ] as const) {
        if (!target) continue;
        target.width = source.width;
        target.height = source.height;
        target.getContext('2d')?.drawImage(source, 0, 0);
      }
      setDrawn(true);
    })();
    return () => {
      stale = true;
    };
  }, [layout, designWidth, designRoom, restored, tick]);

  // Los edificios que mira: se encienden uno detrás de otro y se apagan solos.
  const [glowing, setGlowing] = useState<ReadonlySet<string>>(new Set());
  const known = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );
  useEffect(() => {
    if (seen.length < known.current) known.current = 0;
    const fresh = seen.slice(known.current);
    known.current = seen.length;
    fresh.forEach((id, index) => {
      const delay = index * SEEN_STEP_MS;
      timers.current.push(
        setTimeout(() => setGlowing((current) => new Set([...current, id])), delay),
        setTimeout(
          () =>
            setGlowing((current) => {
              const next = new Set(current);
              next.delete(id);
              return next;
            }),
          delay + SEEN_MS,
        ),
      );
    });
  }, [seen]);

  if (!layout) return null;
  const height = designRoom * k;
  const canvasStyle = { width, height };
  const lead = layout.sites.find((placed) => placed.site.lead) ?? null;
  // El rótulo de la ciudad: cuántos terminaste y el edificio más alto (el de más horas).
  const tallest = (city?.buildings ?? []).reduce<CityBuilding | null>(
    (best, building) => (best === null || building.hours > best.hours ? building : best),
    null,
  );
  return (
    <div
      aria-hidden
      data-talk-city={layout.buildings.length}
      className={cn(
        'pointer-events-none absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none',
        drawn ? 'opacity-100' : 'opacity-0',
      )}
    >
      {labelled && tallest && (
        <span
          data-city-tag
          className="absolute top-3 right-4 z-4 max-w-[min(360px,40%)] rounded-[4px] bg-[rgb(9_15_26/0.72)] px-1.5 py-px text-right text-[12px] leading-[16px] text-moon"
        >
          {`Your finished games, ${city?.buildings.length ?? 0}. The tallest: ${tallest.title}, ${formatHours(tallest.hours)}`}
        </span>
      )}
      {/* El resplandor de las ventanas en el aire de la noche. */}
      <div className="absolute inset-x-0 bottom-(--water) overflow-hidden" style={{ height }}>
        <canvas
          ref={bloom}
          className="absolute bottom-0 left-0 opacity-60 mix-blend-screen blur-[4px] brightness-170"
          style={canvasStyle}
        />
      </div>
      {/* La ciudad, apoyada en el horizonte. */}
      <div className="absolute inset-x-0 bottom-(--water) z-1" style={{ height }}>
        <canvas ref={body} className="absolute bottom-0 left-0" style={canvasStyle} />
        {lead && (
          <svg
            viewBox="0 0 34 30"
            fill="none"
            stroke="#e9e4d8"
            strokeWidth="1"
            className="absolute -translate-x-[30%] overflow-visible"
            style={{
              left: (lead.left + lead.width / 2) * k,
              bottom: Math.min(lead.top, designRoom) * k,
              width: 40 * k,
              height: 35 * k,
            }}
          >
            <path d="M10 30V3M2 7h31M10 3l-7 4M10 3l15 4M27 7v9" opacity=".85" />
            <rect x="25" y="16" width="4" height="3" fill="#e9e4d8" stroke="none" opacity=".85" />
            <circle cx="10" cy="2" r="1.8" fill="#ff5e57" stroke="none" />
          </svg>
        )}
        {/* Los edificios que mira, encendidos un momento. */}
        {[...places].map(([gameId, place]) => (
          <span
            key={gameId}
            data-city-seen={glowing.has(gameId) ? gameId : undefined}
            className={cn(
              'absolute bottom-0 z-2 rounded-t-[1px] outline-1 outline-offset-1 outline-phosphor shadow-[0_0_16px_3px_rgb(255_179_71/0.6)] transition-opacity duration-400 ease-out motion-reduce:transition-none',
              glowing.has(gameId) ? 'opacity-100' : 'opacity-0',
            )}
            style={{ left: place.x - place.width / 2, width: place.width, height: place.height }}
          />
        ))}
        {/* La bruma pegada al agua. */}
        <span className="absolute inset-x-0 bottom-0 z-3 h-[30px] bg-[linear-gradient(0deg,rgb(74_52_75/0.72),transparent)]" />
      </div>
      {/* El agua: la misma ciudad del revés, aplastada y borrosa. */}
      <div className="absolute inset-x-0 bottom-0 h-(--water) overflow-hidden opacity-50 blur-[1.4px] [mask-image:linear-gradient(180deg,#000,transparent_90%)]">
        <canvas
          ref={mirror}
          className="absolute bottom-full left-0 origin-bottom scale-y-[-0.62]"
          style={canvasStyle}
        />
      </div>
    </div>
  );
};

export default CityBand;
