import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import {
  cityConcreteBand,
  cityRowTopZ,
  cityZoom,
  layoutCity,
  type CityLayout,
  type CityWindows,
  type PlacedBuilding,
  type PlacedEndless,
  type PlacedSite,
} from '../../../../../shared/domain/home/city';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { TipBody } from '../../ui/tip';
import { TooltipContent } from '../../ui/tooltip';
import { bookDay } from '../bookcase/bookcaseWords';
import { drawCitySliced, type CityCanvasKind } from './cityCanvas';
import { captureCity } from './cityCapture';
import { coverThumb, loadCoverThumbs } from './cityCovers';
import { useCity } from './useCity';
import { hm } from './words';

// LA CIUDAD AL OTRO LADO DEL AGUA: un edificio por partida terminada, tan alto
// como sus horas, cortado de su carátula bajo un velo que oscurece con la
// distancia; las ventanas encendidas; las obras de lo que tienes en las manos
// (lo construido y el plano discontinuo, con la grúa en la de delante) y las
// torres sin tejado de lo enchufado. Con muchas partidas, la ciudad gana filas
// de profundidad (city.ts): las de fondo, más pequeñas y oscuras, pintadas en
// un lienzo. Encima, el resplandor de las ventanas; en el agua, la ciudad
// invertida, aplastada y desenfocada tras una ondulación. Esas dos copias son
// un lienzo cada una (cityCanvas.ts), no un nodo por edificio. Lo emulado lleva
// su carátula con zócalo y cornisa de hormigón.
//
// Cuando está completa, la releva a la instantánea que hubiera en pantalla
// (WindowSky) y guarda la suya para el próximo arranque (cityCapture.ts).
//
// Se carga aparte (React.lazy) cuando Home ya está pintado: ni su código ni su
// consulta cuentan en el arranque. Es SOLO para ratón: todo cuelga de una
// ventana `aria-hidden` y nada entra en el orden de tabulación; por teclado,
// los mismos juegos están en el mueble («Step back»).

export type CityPick =
  | { kind: 'book'; book: BookcaseBook }
  | { kind: 'site'; id: string }
  | { kind: 'endless'; id: string };

type TipPayload = { title: string; detail: string };
type TipHandle = TooltipPrimitive.Handle<TipPayload>;

/** El lienzo de las filas de fondo, por debajo de todas ellas. */
const BACKDROP_Z = -20000;
const SITE_VEIL = 0.3;
const ENDLESS_VEIL = 0.46;
/** La subida de los edificios: ≈ 1 s en total, sea cual sea la ciudad. */
const RISE_SPREAD_MS = 420;

/**
 * El velo de la distancia y, abajo, el pie: los últimos píxeles de cada pieza
 * se oscurecen hacia el agua, para que la base sea lo más firme del edificio.
 * Un solo degradado: con dos fondos por edificio, repintar una ciudad de
 * cientos al pasar el ratón cuesta fotogramas.
 */
const veilStyle = (veil: number): React.CSSProperties => ({
  backgroundImage: `linear-gradient(180deg, rgb(9 15 29 / ${veil}), rgb(20 22 42 / ${Math.min(1, veil + 0.1)}) calc(100% - 18px), rgb(4 6 11 / 0.6) calc(100% - 8px), rgb(4 6 11 / 0.92))`,
});

const windowsStyle = (windows: CityWindows): React.CSSProperties | null =>
  windows.cells.length === 0
    ? null
    : {
        width: windows.width,
        height: windows.height,
        boxShadow: windows.cells.map((cell) => `${cell.x}px ${cell.y}px 0 ${cell.color}`).join(','),
      };

const siteLine = ({ hours, plan }: { hours: number; plan: number | null }): string => {
  if (plan === null) return `going up: ${hm(hours)} built so far`;
  if (hours <= 0) return `going up: nothing built yet of about ${hm(plan)}`;
  return hours < plan
    ? `going up: ${hm(hours)} built of about ${hm(plan)}`
    : `going up: ${hm(hours)} built, ${hm(hours - plan)} past the plans`;
};

const Facade = ({ url }: { url: string | null }): React.JSX.Element | null => {
  const src = useImageSrc(url, 'covers');
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      className="pointer-events-none absolute inset-0 size-full rounded-[inherit] object-cover"
    />
  );
};

const Lights = ({ windows }: { windows: CityWindows }): React.JSX.Element | null => {
  const style = useMemo(() => windowsStyle(windows), [windows]);
  return style ? (
    <i aria-hidden className="pointer-events-none absolute top-0 left-0" style={style} />
  ) : null;
};

/**
 * Una pieza de la ciudad. Al señalarla sube por encima de sus vecinas: un
 * edificio, solo hasta lo alto de su fila (`--zh`), para no tapar a los de
 * delante (el puntero sigue encontrando el que se ve); una obra o una torre,
 * por encima de todo.
 */
const pieceClass = (rise: boolean, lift: 'row' | 'top' | 'none'): string =>
  cn(
    'group/b pointer-events-auto absolute cursor-pointer rounded-t-[1px] bg-[#1b2436] outline-phosphor outline-offset-1 hover:outline-1 in-data-[dragging]:pointer-events-none',
    lift === 'row' && 'hover:z-(--zh)!',
    lift === 'top' && 'hover:z-[6000]!',
    rise &&
      'animate-[afterplay-city-rise_.9s_cubic-bezier(.2,.8,.3,1)_backwards] motion-reduce:animate-none',
  );

/**
 * Al señalar una pieza, el velo se aparta y se ve la carátula. Con fundido
 * solo en la fila de delante: en las de detrás, un velo animado bajo los
 * edificios de delante obliga al compositor a separar en capas todo lo que lo
 * tapa, y con cientos de edificios el recorrido con el ratón da tirones.
 */
const Veil = ({ veil, fade }: { veil: number; fade: boolean }): React.JSX.Element => (
  <span
    aria-hidden
    className={cn(
      'pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_1px_0_0_rgb(160_190_255/0.12)] group-hover/b:opacity-15',
      fade && 'transition-opacity duration-180 motion-reduce:transition-none',
    )}
    style={veilStyle(veil)}
  />
);

type Pieces = {
  rise: boolean;
  delay: number;
  handle: TipHandle;
  onPick: (pick: CityPick) => void;
  books: Map<string, BookcaseBook>;
  /** El zoom de la ciudad (la grúa crece con él). */
  zoom: number;
};

/** Un elemento de la ciudad, con su Tip y su clic. */
const Spot = ({
  handle,
  payload,
  onClick,
  children,
}: {
  handle: TipHandle;
  payload: TipPayload;
  onClick: () => void;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}): React.JSX.Element => (
  <TooltipPrimitive.Trigger handle={handle} payload={payload} render={children} onClick={onClick} />
);

/**
 * Lo emulado: su carátula, como todo, con un zócalo y una cornisa de hormigón
 * (el eco de la caja corta y gris del mueble). Bajo el velo, para que también
 * se apaguen con la distancia; dos bordes, que pintan barato.
 */
const Concrete = ({ height }: { height: number }): React.JSX.Element => {
  const band = cityConcreteBand(height);
  return (
    <span
      aria-hidden
      data-concrete
      className="pointer-events-none absolute inset-0 rounded-[inherit] border-t-[#7d878e] border-b-[#4f585e] border-x-0 border-solid"
      style={{ borderTopWidth: band, borderBottomWidth: band }}
    />
  );
};

const Building = ({
  placed,
  index,
  pieces,
}: {
  placed: PlacedBuilding;
  index: number;
  pieces: Pieces;
}): React.JSX.Element => {
  const { building } = placed;
  return (
    <Spot
      handle={pieces.handle}
      payload={{
        title: building.title,
        detail:
          building.hours > 0
            ? `${hm(building.hours)}, finished ${bookDay(building)}`
            : `finished ${bookDay(building)}`,
      }}
      onClick={() => {
        const book = pieces.books.get(building.key);
        if (book) pieces.onPick({ kind: 'book', book });
      }}
    >
      <span
        data-building={building.key}
        data-row={placed.row}
        className={cn(
          pieceClass(pieces.rise, placed.row === 0 ? 'row' : 'none'),
          // Las filas de fondo van pintadas en su lienzo: aquí, solo el sitio
          // donde se señalan.
          placed.backdrop && 'animate-none bg-transparent',
        )}
        style={
          {
            left: placed.left,
            width: placed.width,
            height: placed.height,
            bottom: 0,
            zIndex: placed.z,
            '--zh': cityRowTopZ(placed.row),
            animationDelay: pieces.rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
          } as React.CSSProperties
        }
      >
        {!placed.backdrop && (
          <>
            <Facade url={building.coverUrl} />
            {building.emulated && <Concrete height={placed.height} />}
            <Veil veil={placed.veil} fade={placed.row === 0} />
            <Lights windows={placed.windows} />
          </>
        )}
        {building.gold && !placed.backdrop && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-0.5 h-0.5 bg-[#e9c46a] shadow-[0_0_8px_1px_rgb(233_196_106/0.85)]"
          />
        )}
      </span>
    </Spot>
  );
};

/** La grúa de la obra de delante; su luz parpadea solo con una sesión en vivo. */
const Crane = ({
  top,
  live,
  zoom,
}: {
  top: number;
  live: boolean;
  zoom: number;
}): React.JSX.Element => (
  <svg
    aria-hidden
    viewBox="0 0 34 30"
    fill="none"
    stroke="#e9e4d8"
    strokeWidth="1"
    className="pointer-events-none absolute left-1/2 -translate-x-[30%] overflow-visible"
    style={{ bottom: top, width: Math.round(48 * zoom), height: Math.round(42 * zoom) }}
  >
    <path d="M10 30V3M2 7h31M10 3l-7 4M10 3l15 4M27 7v9" opacity=".85" />
    <rect x="25" y="16" width="4" height="3" fill="#e9e4d8" stroke="none" opacity=".85" />
    <circle
      data-beacon={live ? 'live' : 'still'}
      cx="10"
      cy="2"
      r="1.8"
      fill="#ff5e57"
      stroke="none"
      className={
        live
          ? 'animate-[afterplay-city-beacon_1.7s_steps(1)_infinite] motion-reduce:animate-none'
          : undefined
      }
    />
  </svg>
);

const Site = ({
  placed,
  index,
  pieces,
}: {
  placed: PlacedSite;
  index: number;
  pieces: Pieces;
}): React.JSX.Element => {
  const { site } = placed;
  const plan = placed.planHeight;
  return (
    <Spot
      handle={pieces.handle}
      payload={{ title: site.title, detail: siteLine(site) }}
      onClick={() => pieces.onPick({ kind: 'site', id: site.id })}
    >
      <span
        data-site={site.id}
        className={cn(
          pieceClass(pieces.rise, 'top'),
          site.lead && 'shadow-[0_0_16px_3px_rgb(255_179_71/0.5)]',
        )}
        style={{
          left: placed.left,
          width: placed.width,
          height: placed.height,
          bottom: 0,
          zIndex: placed.z,
          animationDelay: pieces.rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
        }}
      >
        <Facade url={site.coverUrl} />
        <Veil veil={SITE_VEIL} fade />
        {plan !== null && plan > placed.height && (
          <u
            aria-hidden
            className="pointer-events-none absolute -inset-x-0.5 bottom-0 border border-b-0 border-dashed border-bone/65 bg-[repeating-linear-gradient(45deg,rgb(233_228_216/0.12)_0_1px,transparent_1px_5px)]"
            style={{ height: plan }}
          />
        )}
        {site.lead && <Crane top={placed.top} live={site.live} zoom={pieces.zoom} />}
      </span>
    </Spot>
  );
};

const Endless = ({
  placed,
  index,
  pieces,
}: {
  placed: PlacedEndless;
  index: number;
  pieces: Pieces;
}): React.JSX.Element => {
  const { endless } = placed;
  return (
    <Spot
      handle={pieces.handle}
      payload={{
        title: endless.title,
        detail: `${hm(endless.hours)} and no roof: there are no credits to reach`,
      }}
      onClick={() => pieces.onPick({ kind: 'endless', id: endless.id })}
    >
      <span
        data-endless={endless.id}
        className={cn(
          pieceClass(pieces.rise, 'top'),
          placed.mast &&
            'after:absolute after:bottom-full after:left-1/2 after:h-[15px] after:w-px after:bg-bone/70 after:shadow-[0_-2px_0_1px_var(--color-live)]',
        )}
        style={{
          left: placed.left,
          width: placed.width,
          height: placed.height,
          bottom: 0,
          zIndex: placed.z,
          animationDelay: pieces.rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
        }}
      >
        <Facade url={endless.coverUrl} />
        <Veil veil={ENDLESS_VEIL} fade />
        <Lights windows={placed.windows} />
      </span>
    </Spot>
  );
};

/** La ciudad de verdad: un nodo (con su Tip y su clic) por pieza. */
const Skyline = memo(function Skyline({
  buildings,
  layout,
  pieces,
}: {
  /** Los edificios que ya se pintan (llegan por tandas). */
  buildings: PlacedBuilding[];
  layout: CityLayout;
  pieces: Pieces;
}): React.JSX.Element {
  const count = layout.buildings.length;
  return (
    <>
      {buildings.map((placed, index) => (
        <Building key={placed.building.key} placed={placed} index={index} pieces={pieces} />
      ))}
      {layout.endless.map((placed, index) => (
        <Endless
          key={`endless:${placed.endless.id}`}
          placed={placed}
          index={count + index}
          pieces={pieces}
        />
      ))}
      {layout.sites.map((placed, index) => (
        <Site
          key={`site:${placed.site.id}`}
          placed={placed}
          index={count + layout.endless.length + index}
          pieces={pieces}
        />
      ))}
    </>
  );
});

/**
 * Un lienzo de la ciudad (el resplandor, el agua o el fondo), redibujado si
 * cambia la ciudad o llegan carátulas (`tick`).
 */
const Copy = ({
  layout,
  width,
  height,
  kind,
  tick,
  className,
  style,
}: {
  layout: CityLayout;
  width: number;
  height: number;
  kind: CityCanvasKind;
  tick: number;
  className: string;
  style?: React.CSSProperties;
}): React.JSX.Element => {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Se pinta a tandas cortas en un lienzo aparte (con cientos de carátulas, de
  // golpe sería una tarea larga) y se vuelca entero de una vez: sin parpadeo.
  useEffect(() => {
    let stale = false;
    const scratch = document.createElement('canvas');
    void drawCitySliced(scratch, layout, width, height, kind, coverThumb, () => stale).then(
      (done) => {
        const element = canvas.current;
        if (!done || stale || !element) return;
        element.width = scratch.width;
        element.height = scratch.height;
        element.getContext('2d')?.drawImage(scratch, 0, 0);
      },
    );
    return () => {
      stale = true;
    };
    // `tick` solo pide repintar: las miniaturas viven fuera de React (cityCovers).
  }, [layout, width, height, kind, tick]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-city-copy={kind}
      className={className}
      style={{ ...style, width, height }}
    />
  );
};

const CityTip = ({ handle }: { handle: TipHandle }): React.JSX.Element => (
  <TooltipPrimitive.Root handle={handle}>
    {({ payload }) =>
      payload ? (
        <TooltipContent>
          <TipBody title={payload.title} detail={payload.detail} />
        </TooltipContent>
      ) : null
    }
  </TooltipPrimitive.Root>
);

/**
 * Los edificios llegan por tandas, de delante atrás, un fotograma cada una:
 * con cientos, montarlos de golpe bloquearía la ventana más de lo que se nota.
 */
const BATCH = 60;

const useBatches = (layout: CityLayout | null): PlacedBuilding[] => {
  const ordered = useMemo(
    () => (layout ? [...layout.buildings].sort((a, b) => a.row - b.row) : []),
    [layout],
  );
  const [shown, setShown] = useState(BATCH);
  useEffect(() => {
    if (shown >= ordered.length) return;
    const frame = requestAnimationFrame(() => setShown((value) => value + BATCH));
    return () => cancelAnimationFrame(frame);
  }, [shown, ordered.length]);
  // En el DOM, siempre en orden cronológico (como `layout.buildings`).
  return useMemo(() => {
    if (!layout || shown >= ordered.length) return layout?.buildings ?? [];
    const ready = new Set(ordered.slice(0, shown));
    return layout.buildings.filter((placed) => ready.has(placed));
  }, [layout, ordered, shown]);
};

// La subida es una vez por sesión de la app: al volver a Home, la ciudad ya está.
let risen = false;

const CityView = ({
  shelf,
  leadId,
  width,
  sky,
  start,
  roof,
  onPick,
  still = false,
  covered = false,
  onSettled,
}: {
  shelf: Shelf;
  leadId: string | null;
  width: number;
  sky: number;
  start: number;
  /** El juego que se acaba de terminar desde Home: chispas sobre su tejado. */
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
  /** Hay una instantánea en pantalla (o leyéndose): sin subida. */
  still?: boolean;
  /** La instantánea tapa la ciudad: el resplandor y el agua esperan a relevarla. */
  covered?: boolean;
  /** La ciudad ya está completa (edificios y carátulas): la instantánea se puede ir. */
  onSettled?: () => void;
}): React.JSX.Element | null => {
  const { city, bookcase } = useCity(true, shelf, leadId);
  const handle = useMemo(() => TooltipPrimitive.createHandle<TipPayload>(), []);
  // La ciudad crece con el cielo: el perfil ocupa una parte parecida a
  // cualquier tamaño de ventana.
  const zoom = cityZoom(sky);
  const height = Math.max(1, sky);
  const layout = useMemo(
    () => (city && width > 0 ? layoutCity(city, { width, sky: height, start, zoom }) : null),
    [city, width, height, start, zoom],
  );
  const shown = useBatches(layout);

  // Las carátulas pequeñas de los lienzos (agua y fondo): de delante atrás,
  // pocas a la vez, cuando la ciudad ya está pintada; cada tanda que llega
  // repinta los lienzos. Mientras, color plano.
  const [tick, setTick] = useState(0);
  const [thumbsFor, setThumbsFor] = useState<CityLayout | null>(null);
  useEffect(() => {
    if (!layout) return;
    const urls = [
      ...layout.sites.map((item) => item.site.coverUrl),
      ...layout.endless.map((item) => item.endless.coverUrl),
      ...[...layout.buildings].sort((a, b) => a.row - b.row).map((item) => item.building.coverUrl),
    ];
    // Lo que va en el DOM, en grande: también pinta la instantánea.
    const large = new Set(
      [
        ...layout.sites.map((item) => item.site.coverUrl),
        ...layout.endless.map((item) => item.endless.coverUrl),
        ...layout.buildings.filter((item) => !item.backdrop).map((item) => item.building.coverUrl),
      ].filter((url): url is string => !!url),
    );
    let stop: (() => void) | null = null;
    const idle = requestIdleCallback(
      () => {
        stop = loadCoverThumbs(
          urls,
          large,
          () => setTick((value) => value + 1),
          () => {
            setTick((value) => value + 1);
            setThumbsFor(layout);
          },
        );
      },
      { timeout: 1_500 },
    );
    return () => {
      cancelIdleCallback(idle);
      stop?.();
    };
  }, [layout]);
  // De la primera pieza a la última, con un poco de margen.
  const dock = useMemo(() => {
    if (!layout) return null;
    const spans = [...layout.buildings, ...layout.sites, ...layout.endless].map(
      (item) => [item.left, item.left + item.width] as const,
    );
    if (spans.length === 0) return null;
    const left = Math.min(...spans.map(([from]) => from)) - 6;
    const right = Math.max(...spans.map(([, to]) => to)) + 6;
    return { left, width: right - left };
  }, [layout]);
  const books = useMemo(
    () => new Map((bookcase?.books ?? []).map((book) => [book.key, book])),
    [bookcase],
  );

  // La subida: la primera vez que llega la ciudad, y nada más.
  const [rise, setRise] = useState(() => {
    // Con instantánea, la ciudad ya estaba: no sube.
    if (still) risen = true;
    return !risen;
  });
  const ready = layout !== null;
  useEffect(() => {
    if (!ready || !rise) return;
    risen = true;
    const timer = setTimeout(() => setRise(false), 2_000);
    return () => clearTimeout(timer);
  }, [ready, rise]);

  // Las chispas: un edificio NUEVO del juego que se acaba de terminar.
  const known = useRef<Set<string> | null>(null);
  const [boom, setBoom] = useState<{ key: string; left: number; bottom: number } | null>(null);
  useEffect(() => {
    if (!layout) return;
    const before = known.current;
    known.current = new Set(layout.buildings.map((placed) => placed.building.key));
    if (!before || !roof || Date.now() - roof.at > 30_000) return;
    const fresh = layout.buildings.filter(
      (placed) => placed.building.gameId === roof.gameId && !before.has(placed.building.key),
    );
    const up = fresh[fresh.length - 1];
    if (!up) return;
    setBoom({
      key: up.building.key,
      left: up.left + up.width / 2,
      bottom: up.height + 30,
    });
  }, [layout, roof]);
  useEffect(() => {
    if (!boom) return;
    const timer = setTimeout(() => setBoom(null), 2_600);
    return () => clearTimeout(timer);
  }, [boom]);

  const total = layout ? layout.buildings.length + layout.endless.length + layout.sites.length : 0;
  const pieces = useMemo(
    () => ({
      rise,
      delay: Math.min(6, RISE_SPREAD_MS / Math.max(1, total)),
      handle,
      onPick,
      books,
      zoom,
    }),
    [rise, total, handle, onPick, books, zoom],
  );

  // Completa: todos los edificios montados y todas las carátulas llegadas (o
  // dadas por perdidas). Entonces releva a la instantánea y, en un rato
  // ocioso, se guarda la suya para la próxima vez.
  const complete =
    layout !== null && shown.length === layout.buildings.length && thumbsFor === layout;
  useEffect(() => {
    if (!complete || !layout) return;
    onSettled?.();
    let stale = false;
    const idle = requestIdleCallback(
      () => {
        void captureCity(layout, width, height, () => stale).catch(() => {});
      },
      { timeout: 3_000 },
    );
    return () => {
      stale = true;
      cancelIdleCallback(idle);
    };
  }, [complete, layout, width, height, onSettled]);

  if (!layout) return null;

  return (
    <>
      {/* El resplandor de las ventanas en el aire de la noche. */}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) overflow-hidden opacity-60 mix-blend-screen blur-[5px] brightness-170',
          'transition-opacity duration-300 ease-out motion-reduce:transition-none',
          covered && 'opacity-0',
        )}
      >
        <Copy
          layout={layout}
          width={width}
          height={height}
          kind="bloom"
          tick={0}
          className="absolute bottom-0 left-0"
        />
      </div>
      {/* El agua: la misma ciudad del revés, aplastada y borrosa, tras una ondulación. */}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 h-(--hz) overflow-hidden [mask-image:linear-gradient(180deg,#000,transparent_86%)] after:absolute after:inset-0 after:bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(5_8_15/0.5)_2px_4px)]',
          'transition-opacity duration-300 ease-out motion-reduce:transition-none',
          covered && 'opacity-0',
        )}
      >
        <div className="absolute bottom-full left-0 origin-bottom scale-y-[-0.82] opacity-62 blur-[2px] brightness-150 saturate-[1.3]">
          <Copy
            layout={layout}
            width={width}
            height={height}
            kind="water"
            tick={tick}
            className="block"
          />
        </div>
      </div>
      <div
        data-city
        data-buildings={layout.buildings.length}
        data-rows={layout.rows}
        className="absolute inset-x-0 top-0 bottom-(--hz) z-1 overflow-hidden"
      >
        {/* Las filas de fondo, pintadas; sus nodos (transparentes) van encima. */}
        <Copy
          layout={layout}
          width={width}
          height={height}
          kind="backdrop"
          tick={tick}
          className="pointer-events-none absolute bottom-0 left-0"
          style={{ zIndex: BACKDROP_Z }}
        />
        <Skyline buildings={shown} layout={layout} pieces={pieces} />
        {boom && (
          <i
            key={boom.key}
            aria-hidden
            data-sparks
            className="pointer-events-none absolute z-[6500] size-0.5 animate-[afterplay-city-boom_1.2s_ease-out_2_both] rounded-full motion-reduce:hidden"
            style={{ left: boom.left, bottom: boom.bottom }}
          />
        )}
        {/* El muelle: una línea fina y casi negra pegada al agua bajo toda la
            ciudad, por delante de las bases. */}
        {dock && (
          <span
            aria-hidden
            data-dock-line
            className="pointer-events-none absolute bottom-0 z-[5000] h-[3px] bg-[#05070c]"
            style={{ left: dock.left, width: dock.width }}
          />
        )}
      </div>
      <CityTip handle={handle} />
    </>
  );
};

export default CityView;
