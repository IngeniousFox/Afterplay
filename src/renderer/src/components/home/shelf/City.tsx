import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import {
  CITY_BACKDROP_Z,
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
import {
  cityCoverUrls,
  cityFrontPieces,
  cityPieceKey,
  citySignature,
  freshCityPieces,
  type CitySize,
} from '../../../../../shared/domain/home/cityModel';
import {
  CITY_ARRIVAL_MS,
  CITY_ARRIVAL_WAVE_DELAY_MS,
  CITY_GLIDE_MS,
  cityArrivalOrigin,
  cityArrivalRects,
  cityArrivalWave,
  cityGlide,
  cityRiseEndMs,
  type ArrivalRect,
  type CityFrame,
} from '../../../../../shared/domain/home/cityMotion';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { workingSites } from '../../../../../shared/domain/home/windowLife';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { TipBody } from '../../ui/tip';
import { TooltipContent } from '../../ui/tooltip';
import { bookDay } from '../bookcase/bookcaseWords';
import { drawCitySliced, type CityCanvasKind } from './cityCanvas';
import {
  coverThumb,
  coverThumbsRestored,
  frontCoversRestored,
  evictCoverThumbs,
  frontCover,
  loadCoverThumbs,
  rememberFrontCover,
  restoreCoverThumbs,
  restoreFrontCovers,
} from './cityCovers';
import { readCityModel, writeCityModel } from './cityModelStore';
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
// Se carga aparte (React.lazy): ni su código ni su consulta cuentan en el
// arranque. Si hay una ciudad guardada (cityModelStore.ts), sale de ella en
// cuanto se monta, colocada para el ancho de hoy, y la consulta, pedida
// cuando el renderer está ocioso, solo la confirma o la corrige en su sitio;
// si no, llega con la consulta, como siempre. Es SOLO para ratón: todo cuelga de una
// ventana `aria-hidden` y nada entra en el orden de tabulación; por teclado,
// los mismos juegos están en el mueble («Step back»).

export type CityPick =
  | { kind: 'book'; book: BookcaseBook }
  | { kind: 'site'; id: string }
  | { kind: 'endless'; id: string };

type TipPayload = { title: string; detail: string };
type TipHandle = TooltipPrimitive.Handle<TipPayload>;

const SITE_VEIL = 0.3;
const ENDLESS_VEIL = 0.46;
/** La subida de los edificios: ≈ 1 s en total, sea cual sea la ciudad. */
const RISE_SPREAD_MS = 420;
/** Lo más que espera la ciudad guardada a sus carátulas guardadas (ms). */
const RESTORE_WAIT_MS = 300;

/** Qué sube: todo, solo esas piezas (`cityPieceKey`) o nada. */
type Rise = 'all' | ReadonlySet<string> | null;
const rises = (rise: Rise, key: string): boolean =>
  rise === 'all' || (rise !== null && rise.has(key));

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

const facadeClass = 'pointer-events-none absolute inset-0 size-full rounded-[inherit] object-cover';

/**
 * La carátula de una pieza de delante. Si hay copia guardada (cityCovers),
 * sale con el edificio, ya decodificada; la entera llega después y la releva
 * con un fundido corto, como cuando no hay copia: nada aparece de golpe (con
 * movimiento reducido, sin fundido). Pintada la entera, se guarda o se rehace
 * su copia para la próxima vez.
 */
const Facade = ({ url, pieces }: { url: string | null; pieces: Pieces }): React.JSX.Element => {
  const src = useImageSrc(url, 'covers');
  const early = frontCover(url);
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <>
      {early && (
        <img src={early} alt="" draggable={false} data-facade="early" className={facadeClass} />
      )}
      {src && (
        <img
          src={src}
          alt=""
          crossOrigin="anonymous"
          decoding="async"
          draggable={false}
          data-facade="full"
          onLoad={(event) => {
            setLoaded(src);
            if (url) rememberFrontCover(url, event.currentTarget, pieces.fronts.get(url) ?? []);
          }}
          className={cn(
            facadeClass,
            'transition-opacity duration-180 ease-out motion-reduce:transition-none',
            loaded === src ? 'opacity-100' : 'opacity-0',
          )}
        />
      )}
    </>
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
  rise: Rise;
  delay: number;
  handle: TipHandle;
  onPick: (pick: CityPick) => void;
  books: Map<string, BookcaseBook>;
  /** El zoom de la ciudad (la grúa crece con él). */
  zoom: number;
  /** Las piezas de delante que lleva cada carátula (para el tamaño de su copia). */
  fronts: Map<string, CitySize[]>;
  /** Las obras cuya grúa trabaja (`workingSites`). */
  working: ReadonlySet<string>;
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
  const rise = rises(pieces.rise, cityPieceKey.building(building));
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
          pieceClass(rise, placed.row === 0 ? 'row' : 'none'),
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
            animationDelay: rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
          } as React.CSSProperties
        }
      >
        {!placed.backdrop && (
          <>
            <Facade url={building.coverUrl} pieces={pieces} />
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

const craneClass = 'pointer-events-none absolute left-1/2 -translate-x-[30%] overflow-visible';

/**
 * La grúa de la obra de delante: el mástil con su luz, que parpadea solo con
 * una sesión en vivo, y el brazo, que gira despacio de un lado a otro solo si
 * el juego se jugó estos días (`craneWorks`). El brazo es su propio SVG para
 * que el giro (un `scale` alrededor del mástil) lo haga el compositor.
 */
const Crane = ({
  top,
  live,
  working,
  zoom,
}: {
  top: number;
  live: boolean;
  working: boolean;
  zoom: number;
}): React.JSX.Element => {
  const box = { bottom: top, width: Math.round(48 * zoom), height: Math.round(42 * zoom) };
  return (
    <>
      <svg
        aria-hidden
        data-crane={working ? 'working' : 'still'}
        viewBox="0 0 34 30"
        fill="none"
        stroke="#e9e4d8"
        strokeWidth="1"
        className={cn(
          craneClass,
          'origin-[29.41%_50%]',
          working && 'motion-safe:animate-[afterplay-city-swing_46s_ease-in-out_infinite]',
        )}
        style={box}
      >
        <path d="M2 7h31M10 3l-7 4M10 3l15 4M27 7v9" opacity=".85" />
        <rect x="25" y="16" width="4" height="3" fill="#e9e4d8" stroke="none" opacity=".85" />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 34 30"
        fill="none"
        stroke="#e9e4d8"
        strokeWidth="1"
        className={craneClass}
        style={box}
      >
        <path d="M10 30V3" opacity=".85" />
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
    </>
  );
};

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
  const rise = rises(pieces.rise, cityPieceKey.site(site));
  return (
    <Spot
      handle={pieces.handle}
      payload={{ title: site.title, detail: siteLine(site) }}
      onClick={() => pieces.onPick({ kind: 'site', id: site.id })}
    >
      <span
        data-site={site.id}
        className={cn(
          pieceClass(rise, 'top'),
          site.lead && 'shadow-[0_0_16px_3px_rgb(255_179_71/0.5)]',
        )}
        style={{
          left: placed.left,
          width: placed.width,
          height: placed.height,
          bottom: 0,
          zIndex: placed.z,
          animationDelay: rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
        }}
      >
        <Facade url={site.coverUrl} pieces={pieces} />
        <Veil veil={SITE_VEIL} fade />
        {plan !== null && plan > placed.height && (
          <u
            aria-hidden
            className="pointer-events-none absolute -inset-x-0.5 bottom-0 border border-b-0 border-dashed border-bone/65 bg-[repeating-linear-gradient(45deg,rgb(233_228_216/0.12)_0_1px,transparent_1px_5px)]"
            style={{ height: plan }}
          />
        )}
        {site.lead && (
          <Crane
            top={placed.top}
            live={site.live}
            working={pieces.working.has(site.id)}
            zoom={pieces.zoom}
          />
        )}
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
  const rise = rises(pieces.rise, cityPieceKey.endless(endless));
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
          pieceClass(rise, 'top'),
          placed.mast &&
            'after:absolute after:bottom-full after:left-1/2 after:h-[15px] after:w-px after:bg-bone/70 after:shadow-[0_-2px_0_1px_var(--color-live)]',
        )}
        style={{
          left: placed.left,
          width: placed.width,
          height: placed.height,
          bottom: 0,
          zIndex: placed.z,
          animationDelay: rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
        }}
      >
        <Facade url={endless.coverUrl} pieces={pieces} />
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

/** Lo que dura el fundido de un lienzo nuevo sobre el anterior (ms). */
const COPY_FADE_MS = 180;

type Glide = NonNullable<ReturnType<typeof cityGlide>>;

/**
 * Un reacomodo tras cambiar de tamaño la app: cuánto se corría la ciudad
 * retenida (px) y cómo se desliza lo nuevo desde donde se veía lo retenido
 * (null con movimiento reducido o si no hay nada que mover). Un objeto nuevo
 * por reacomodo.
 */
type CitySettle = { held: number; glide: Glide | null };

/** El deslizamiento (Web Animations): sale donde se veía lo retenido y llega a su sitio. */
const glideFrom = (element: HTMLElement | null, glide: Glide): void => {
  if (!element) return;
  element.style.transformOrigin = `${glide.originX}px 100%`;
  element.animate(
    [{ transform: `scale(${glide.scaleX}, ${glide.scaleY})` }, { transform: 'none' }],
    { duration: CITY_GLIDE_MS, easing: 'cubic-bezier(.2,.8,.3,1)' },
  );
};

/**
 * Un lienzo de la ciudad (el resplandor, el agua o el fondo), redibujado si
 * cambia la ciudad o llegan carátulas (`tick`). Son dos lienzos que se
 * turnan: el nuevo entra con un fundido sobre el anterior, que se apaga
 * después; así lo que cambia (una carátula que llega, la ciudad confirmada
 * con diferencias) no aparece de golpe. Con movimiento reducido, sin fundido.
 *
 * Cada lienzo guarda el tamaño con que se pintó y se apoya abajo a la
 * izquierda. Tras cambiar de tamaño la app (`settle`), el que se ve sigue
 * donde se veía (también lo que se corría la ciudad retenida) y se desliza
 * con la ciudad hacia donde caerá lo nuevo: el lienzo entero hace el mismo
 * deslizamiento que los edificios y el anterior lleva la escala contraria,
 * así que sale tal cual estaba y acaba aproximadamente en su sitio nuevo,
 * hasta que el nuevo entra con su fundido. Nada se queda atrás ni se estira.
 */
const Copy = ({
  layout,
  width,
  height,
  kind,
  tick,
  settle = null,
  ready = true,
  className,
  style,
}: {
  layout: CityLayout;
  width: number;
  height: number;
  kind: CityCanvasKind;
  tick: number;
  /** El último reacomodo tras cambiar de tamaño (ver `CitySettle`). */
  settle?: CitySettle | null;
  /** Con las carátulas guardadas aún por llegar, se espera para no pintar dos veces. */
  ready?: boolean;
  className: string;
  style?: React.CSSProperties;
}): React.JSX.Element => {
  const root = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLCanvasElement>(null);
  const second = useRef<HTMLCanvasElement>(null);
  const top = useRef<0 | 1 | null>(null);
  const fade = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offsets = useRef<[number, number]>([0, 0]);
  useEffect(
    () => () => {
      if (fade.current) clearTimeout(fade.current);
    },
    [],
  );
  useLayoutEffect(() => {
    if (!settle) return;
    const index = top.current;
    const shown = index === null ? null : [first.current, second.current][index];
    if (shown && index !== null) {
      offsets.current[index] += settle.held;
      const offset = offsets.current[index];
      shown.style.translate = offset === 0 ? '' : `${offset}px 0`;
      if (settle.glide) {
        shown.style.transformOrigin = `${settle.glide.originX - offset}px 100%`;
        shown.style.transform = `scale(${1 / settle.glide.scaleX}, ${1 / settle.glide.scaleY})`;
      }
    }
    if (settle.glide) glideFrom(root.current, settle.glide);
  }, [settle]);
  // Se pinta a tandas cortas en un lienzo aparte (con cientos de carátulas, de
  // golpe sería una tarea larga) y se vuelca entero de una vez.
  useEffect(() => {
    if (!ready) return;
    let stale = false;
    const scratch = document.createElement('canvas');
    void drawCitySliced(scratch, layout, width, height, kind, coverThumb, () => stale).then(
      (done) => {
        const layers = [first.current, second.current] as const;
        const next = top.current === 0 ? 1 : 0;
        const incoming = layers[next];
        const outgoing = top.current === null ? null : layers[top.current];
        if (!done || stale || !incoming) return;
        incoming.width = scratch.width;
        incoming.height = scratch.height;
        incoming.getContext('2d')?.drawImage(scratch, 0, 0);
        incoming.style.width = `${width}px`;
        incoming.style.height = `${height}px`;
        incoming.style.translate = '';
        incoming.style.transform = '';
        offsets.current[next] = 0;
        incoming.style.zIndex = '1';
        incoming.style.opacity = '1';
        if (outgoing) outgoing.style.zIndex = '0';
        top.current = next;
        if (fade.current) clearTimeout(fade.current);
        fade.current = setTimeout(() => {
          if (outgoing) outgoing.style.opacity = '0';
        }, COPY_FADE_MS + 20);
      },
    );
    return () => {
      stale = true;
    };
    // `tick` solo pide repintar: las miniaturas viven fuera de React (cityCovers).
  }, [layout, width, height, kind, tick, ready]);
  const layer =
    'absolute bottom-0 left-0 block opacity-0 transition-opacity duration-180 ease-out motion-reduce:transition-none';
  return (
    <div
      ref={root}
      aria-hidden
      data-city-copy={kind}
      className={className}
      style={{ ...style, width, height }}
    >
      <canvas ref={first} className={layer} />
      <canvas ref={second} className={layer} />
    </div>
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
 * Las filas de delante (las que pinta el DOM) van todas en la primera, para
 * que el perfil esté entero desde el principio; las de fondo ya están en su
 * lienzo, y sus nodos (solo para señalarlas) llegan después.
 */
const BATCH = 60;

const useBatches = (layout: CityLayout | null): PlacedBuilding[] => {
  const ordered = useMemo(
    () => (layout ? [...layout.buildings].sort((a, b) => a.row - b.row) : []),
    [layout],
  );
  const front = useMemo(() => {
    const first = ordered.findIndex((placed) => placed.backdrop);
    return first === -1 ? ordered.length : first;
  }, [ordered]);
  const [shown, setShown] = useState(BATCH);
  const count = Math.max(shown, front);
  useEffect(() => {
    if (count >= ordered.length) return;
    const frame = requestAnimationFrame(() => setShown(count + BATCH));
    return () => cancelAnimationFrame(frame);
  }, [count, ordered.length]);
  // En el DOM, siempre en orden cronológico (como `layout.buildings`).
  return useMemo(() => {
    if (!layout || count >= ordered.length) return layout?.buildings ?? [];
    const ready = new Set(ordered.slice(0, count));
    return layout.buildings.filter((placed) => ready.has(placed));
  }, [layout, ordered, count]);
};

/**
 * La subida, una vez por sesión de la app (al volver a Home, la ciudad ya
 * está). Sin ciudad guardada, sube entera en cuanto llega, como siempre; con
 * ella, lo guardado ya está construido y solo suben las piezas nuevas desde
 * entonces, cuando llega la de verdad.
 */
let risen = false;

/**
 * La llegada, una vez por sesión de la app (cityMotion.ts): la ciudad sale de
 * la bruma como siluetas y se enciende en una ola desde la obra de delante.
 * Con la ciudad guardada, en cuanto sale; sin ella, oscura mientras sube
 * (`rise`) y encendida al acabar. Al volver a Home ya está encendida; con
 * movimiento reducido, simplemente está.
 */
let arrived = false;
type Arrival = 'rise' | 'light' | 'done';

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pinta las siluetas (negro opaco; la opacidad la pone el lienzo). */
const drawVeil = (
  canvas: HTMLCanvasElement,
  rects: readonly ArrivalRect[],
  width: number,
  height: number,
): void => {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = '#000';
  for (const rect of rects) {
    context.globalAlpha = rect.alpha;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
  context.globalAlpha = 1;
};

const veilHalfClass =
  'absolute bottom-0 overflow-hidden animate-[afterplay-city-wipe_1s_linear_both]';
const veilClass =
  'absolute bottom-0 block opacity-82 animate-[afterplay-city-unwipe_1s_linear_both]';

/**
 * El velo de la llegada: las siluetas de la ciudad en negro al 82 % (lo que
 * `CITY_ARRIVAL_DARK` dice), en dos mitades que se retiran hacia fuera desde
 * el origen de la ola con un borde blando de 48 px (`CITY_ARRIVAL_FEATHER`).
 * Cada mitad es una ventana que se corre mientras su lienzo se corre al revés
 * (los dos con la misma animación): el lienzo no se mueve y solo avanza el
 * borde. Cuatro nodos animados, sea cual sea la ciudad, y todo `translate`.
 */
const ArrivalVeil = ({
  layout,
  width,
  height,
  origin,
  className,
}: {
  layout: CityLayout;
  width: number;
  height: number;
  origin: number;
  className?: string;
}): React.JSX.Element => {
  const left = useRef<HTMLCanvasElement>(null);
  const right = useRef<HTMLCanvasElement>(null);
  // Antes de pintar: el primer fotograma ya sale a oscuras.
  useLayoutEffect(() => {
    const rects = cityArrivalRects(layout, height);
    for (const canvas of [left.current, right.current]) {
      if (canvas) drawVeil(canvas, rects, width, height);
    }
  }, [layout, width, height]);
  const wave = cityArrivalWave(width, origin);
  const timing = (duration: number): React.CSSProperties => ({
    animationDuration: `${duration}ms`,
    animationDelay: `${CITY_ARRIVAL_WAVE_DELAY_MS}ms`,
  });
  return (
    <div
      aria-hidden
      data-arrival-veil
      className={cn('pointer-events-none absolute bottom-0 left-0 motion-reduce:hidden', className)}
      style={{ width, height }}
    >
      <div
        className={cn(veilHalfClass, '[mask-image:linear-gradient(to_left,transparent,#000_48px)]')}
        style={
          {
            left: wave.left.left,
            width: wave.left.width,
            height,
            '--wipe': `${wave.left.travel}px`,
            ...timing(wave.left.duration),
          } as React.CSSProperties
        }
      >
        <canvas
          ref={left}
          className={veilClass}
          style={{ left: -wave.left.left, width, height, ...timing(wave.left.duration) }}
        />
      </div>
      <div
        className={cn(
          veilHalfClass,
          '[mask-image:linear-gradient(to_right,transparent,#000_48px)]',
        )}
        style={
          {
            left: wave.right.left,
            width: wave.right.width,
            height,
            '--wipe': `${wave.right.travel}px`,
            ...timing(wave.right.duration),
          } as React.CSSProperties
        }
      >
        <canvas
          ref={right}
          className={veilClass}
          style={{ left: -wave.right.left, width, height, ...timing(wave.right.duration) }}
        />
      </div>
    </div>
  );
};

/** Dónde empieza la ciudad a partir de lo guardado (como en ShelfWindow). */
const savedStart = (edge: number, width: number): number =>
  Math.round(Math.min(0.6, edge / width) * 1000) / 1000;

const CityView = ({
  shelf,
  leadId,
  width,
  sky,
  start,
  edge,
  shift,
  resized,
  fetch,
  roof,
  onPick,
}: {
  shelf: Shelf;
  leadId: string | null;
  width: number;
  sky: number;
  start: number;
  /** El borde derecho de la caja de delante (px), o null si no hay caja. */
  edge: number | null;
  /** Lo que se corría la ciudad retenida antes de colocarla para esta medida (px). */
  shift: number;
  /** Cuántas veces se ha vuelto a colocar la ventana tras cambiar de tamaño. */
  resized: number;
  /** Pedir ya la ciudad de verdad (con la guardada en pantalla, puede esperar). */
  fetch: boolean;
  /** El juego que se acaba de terminar desde Home: chispas sobre su tejado. */
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
}): React.JSX.Element | null => {
  // La ciudad guardada se pinta en cuanto se monta; la de verdad la confirma.
  // Si es la misma, se sigue usando el mismo objeto: nada se recoloca, nada se
  // remonta y nada vuelve a subir. Si cambia, se actualiza en su sitio.
  const [saved] = useState(readCityModel);
  const { city: live, bookcase } = useCity(fetch, shelf, leadId);
  const savedSignature = useMemo(() => (saved ? citySignature(saved.city) : null), [saved]);
  const city = useMemo(() => {
    if (!live) return saved?.city ?? null;
    return saved && savedSignature === citySignature(live) ? saved.city : live;
  }, [live, saved, savedSignature]);
  // Mientras se pinta lo guardado y la caja de delante aún no está, la ciudad
  // empieza donde empezaba la última vez.
  const from =
    !live && edge === null && saved?.startPx != null && width > 0
      ? savedStart(saved.startPx, width)
      : start;
  useEffect(() => {
    if (!live) return;
    const idle = requestIdleCallback(() => writeCityModel(live, edge), { timeout: 2_000 });
    return () => cancelIdleCallback(idle);
  }, [live, edge]);

  const handle = useMemo(() => TooltipPrimitive.createHandle<TipPayload>(), []);
  // La ciudad crece con el cielo: el perfil ocupa una parte parecida a
  // cualquier tamaño de ventana.
  const zoom = cityZoom(sky);
  const height = Math.max(1, sky);
  const layout = useMemo(
    () => (city && width > 0 ? layoutCity(city, { width, sky: height, start: from, zoom }) : null),
    [city, width, height, from, zoom],
  );
  const shown = useBatches(layout);

  // Las carátulas pequeñas de los lienzos (agua y fondo). Las guardadas
  // llegan de una vez: los lienzos esperan a tenerlas (poco, y con tope) para
  // no pasar de color plano a carátula a la vista. Las que falten, de delante
  // atrás, pocas a la vez y cuando el renderer está ocioso; cada tanda que
  // llega repinta los lienzos, y se guardan para la próxima vez.
  const [restored, setRestored] = useState(coverThumbsRestored);
  useEffect(() => {
    if (restored) return;
    let active = true;
    const done = (): void => {
      if (active) setRestored(true);
    };
    const cap = setTimeout(done, RESTORE_WAIT_MS);
    void restoreCoverThumbs().then(done);
    return () => {
      active = false;
      clearTimeout(cap);
    };
  }, [restored]);
  const [frontsReady, setFrontsReady] = useState(frontCoversRestored);
  useEffect(() => {
    if (frontsReady) return;
    let active = true;
    const done = (): void => {
      if (active) setFrontsReady(true);
    };
    const cap = setTimeout(done, RESTORE_WAIT_MS);
    void restoreFrontCovers().then(done);
    return () => {
      active = false;
      clearTimeout(cap);
    };
  }, [frontsReady]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!layout) return;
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
  // Las carátulas de delante, con las piezas que las llevan (para sus copias).
  const fronts = useMemo(
    () => (layout ? cityFrontPieces(layout) : new Map<string, CitySize[]>()),
    [layout],
  );
  // Lo guardado de carátulas que ya no están en la ciudad (o ya no delante), fuera.
  useEffect(() => {
    if (!live) return;
    const idle = requestIdleCallback(
      () => void evictCoverThumbs(cityCoverUrls(live), [...fronts.keys()]),
      { timeout: 5_000 },
    );
    return () => cancelIdleCallback(idle);
  }, [live, fronts]);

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

  // La subida (ver `risen`).
  const [rise, setRise] = useState<Rise>(() => (risen || saved ? null : 'all'));
  // Con ciudad guardada, lo nuevo se decide una vez, al llegar la de verdad
  // (ajustando el estado en el render, sin un pintado de más).
  const [compared, setCompared] = useState(() => risen || !saved);
  if (!compared && saved && live) {
    setCompared(true);
    const fresh = freshCityPieces(saved.city, live);
    if (fresh && fresh.size > 0) setRise(fresh);
  }
  const ready = layout !== null;
  useEffect(() => {
    if (saved ? compared : ready) risen = true;
  }, [saved, compared, ready]);
  useEffect(() => {
    if (!ready || !rise) return;
    const timer = setTimeout(() => setRise(null), 2_000);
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
  // Por su contenido: una estantería recalculada con las mismas grúas no
  // repinta la ciudad.
  const workingKey = [...workingSites(shelf.hands)].sort().join('\n');
  const working = useMemo(
    () => new Set(workingKey === '' ? [] : workingKey.split('\n')),
    [workingKey],
  );
  const pieces = useMemo(
    () => ({
      rise,
      delay: Math.min(6, RISE_SPREAD_MS / Math.max(1, total)),
      handle,
      onPick,
      books,
      zoom,
      fronts,
      working,
    }),
    [rise, total, handle, onPick, books, zoom, fronts, working],
  );

  // Con ciudad guardada, los edificios esperan (poco, con tope) a sus
  // carátulas guardadas, para salir con ellas puestas.
  const visible = layout !== null && !(saved && !frontsReady);

  // La llegada (ver `arrived`): con la ciudad guardada, en cuanto sale; sin
  // ella, oscura mientras sube y encendida al acabar de subir.
  const [arrival, setArrival] = useState<Arrival>(() =>
    arrived || reducedMotion() ? 'done' : rise === 'all' ? 'rise' : 'light',
  );
  // La bruma solo si la ciudad sale ya construida (si sube, la subida es su llegada).
  const [hazed] = useState(() => arrival === 'light');
  const riseEnd = cityRiseEndMs(total, pieces.delay);
  useEffect(() => {
    if (!visible || arrival === 'done') return;
    arrived = true;
    const timer = setTimeout(
      () => setArrival(arrival === 'rise' ? 'light' : 'done'),
      arrival === 'rise' ? riseEnd : CITY_ARRIVAL_MS + 80,
    );
    return () => clearTimeout(timer);
  }, [visible, arrival, riseEnd]);
  const origin = layout ? cityArrivalOrigin(layout, Math.round(from * width)) : 0;

  // Tras cambiar de tamaño la app, la ciudad recién colocada sale donde se
  // veía la retenida y se desliza a su sitio: los edificios como una sola
  // capa y cada lienzo igual (Copy), sin JS por fotograma (Web Animations).
  // Se decide al pintar (ajustando el estado, como `compared`), una vez por
  // reacomodo, y solo con la ciudad ya a la vista.
  const glider = useRef<HTMLDivElement>(null);
  const frameNow: CityFrame = { width, startPx: Math.round(from * width), zoom };
  const [frames, setFrames] = useState<{
    frame: CityFrame;
    resized: number;
    settle: CitySettle | null;
  }>({ frame: frameNow, resized, settle: null });
  if (
    frames.resized !== resized ||
    frames.frame.width !== frameNow.width ||
    frames.frame.startPx !== frameNow.startPx ||
    frames.frame.zoom !== frameNow.zoom
  ) {
    setFrames({
      frame: frameNow,
      resized,
      settle: visible
        ? {
            // Lo retenido solo se corría si esto viene de un reacomodo nuevo.
            held: frames.resized !== resized ? shift : 0,
            glide: reducedMotion() ? null : cityGlide(frames.frame, frameNow),
          }
        : null,
    });
  }
  const settle = frames.settle;
  useLayoutEffect(() => {
    if (settle?.glide) glideFrom(glider.current, settle.glide);
  }, [settle]);

  if (!layout || !visible) return null;

  return (
    <>
      {/* El resplandor de las ventanas en el aire de la noche; a la llegada,
          se enciende con la ola. */}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) translate-x-(--city-shift) overflow-hidden opacity-60 mix-blend-screen blur-[5px] brightness-170',
          arrival === 'rise' && 'opacity-0',
          arrival === 'light' &&
            'animate-[afterplay-city-lightup_600ms_linear_140ms_both] motion-reduce:animate-none',
        )}
      >
        <Copy
          layout={layout}
          width={width}
          height={height}
          kind="bloom"
          tick={0}
          settle={settle}
          className="absolute bottom-0 left-0"
        />
      </div>
      {/* El agua: la misma ciudad del revés, aplastada y borrosa, tras una ondulación. */}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 h-(--hz) translate-x-(--city-shift) overflow-hidden [mask-image:linear-gradient(180deg,#000,transparent_86%)] after:absolute after:inset-0 after:bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(5_8_15/0.5)_2px_4px)]',
          arrival === 'rise' && 'opacity-0',
          arrival === 'light' &&
            'animate-[afterplay-city-haze_360ms_ease-out_both] motion-reduce:animate-none',
        )}
      >
        <div className="absolute bottom-full left-0 origin-bottom scale-y-[-0.82] opacity-62 blur-[2px] brightness-150 saturate-[1.3]">
          <Copy
            layout={layout}
            width={width}
            height={height}
            kind="water"
            tick={tick}
            settle={settle}
            ready={restored}
            className="relative"
          />
          {/* Por encima de los lienzos del reflejo (que llevan z 0 y 1). */}
          {arrival === 'light' && (
            <ArrivalVeil
              layout={layout}
              width={width}
              height={height}
              origin={origin}
              className="z-2"
            />
          )}
        </div>
      </div>
      <div
        data-city
        data-city-source={live ? 'live' : 'saved'}
        data-city-arrival={arrival}
        data-layout={`${width}x${height}`}
        data-city-start={from}
        data-resized={resized}
        data-buildings={layout.buildings.length}
        data-rows={layout.rows}
        className={cn(
          'absolute inset-x-0 top-0 bottom-(--hz) z-1 translate-x-(--city-shift) overflow-hidden',
          // Mientras sube, a oscuras: lo mismo que el velo de la llegada.
          arrival === 'rise' && 'brightness-[.18]',
          arrival === 'light' &&
            hazed &&
            'animate-[afterplay-city-haze_360ms_ease-out_both] motion-reduce:animate-none',
        )}
      >
        {/* Las filas de fondo, pintadas; sus nodos (transparentes) van encima. */}
        <Copy
          layout={layout}
          width={width}
          height={height}
          kind="backdrop"
          tick={tick}
          settle={settle}
          ready={restored}
          className="pointer-events-none absolute bottom-0 left-0"
          style={{ zIndex: CITY_BACKDROP_Z }}
        />
        {/* Lo que se desliza tras cambiar de tamaño. Nunca recibe el puntero
            (las piezas lo vuelven a pedir) y es siempre su propio contexto de
            apilado (`isolate`): las filas de atrás llevan `z` negativo y, sin
            él, la caja de este envoltorio quedaba por encima de ellas y se
            tragaba el ratón; con él, el orden es el mismo animándose o no
            (encima del lienzo de fondo, debajo del velo y de las chispas). */}
        <div ref={glider} data-city-glide className="pointer-events-none absolute inset-0 isolate">
          <Skyline buildings={shown} layout={layout} pieces={pieces} />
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
        {boom && (
          <i
            key={boom.key}
            aria-hidden
            data-sparks
            className="pointer-events-none absolute z-[6500] size-0.5 animate-[afterplay-city-boom_1.2s_ease-out_2_both] rounded-full motion-reduce:hidden"
            style={{ left: boom.left, bottom: boom.bottom }}
          />
        )}
        {arrival === 'light' && (
          <ArrivalVeil
            layout={layout}
            width={width}
            height={height}
            origin={origin}
            className="z-[5900]"
          />
        )}
      </div>
      <CityTip handle={handle} />
    </>
  );
};

export default CityView;
