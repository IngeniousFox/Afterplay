import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import {
  cityZoom,
  layoutCity,
  type CityLayout,
  type CityWindows,
  type PlacedBuilding,
  type PlacedEndless,
  type PlacedShore,
  type PlacedSite,
} from '../../../../../shared/domain/home/city';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { TipBody } from '../../ui/tip';
import { TooltipContent } from '../../ui/tooltip';
import { bookDay } from '../bookcase/bookcaseWords';
import { useCity } from './useCity';
import { hm } from './words';

// LA CIUDAD AL OTRO LADO DEL AGUA: un edificio por partida terminada, tan alto
// como sus horas, cortado de su carátula bajo un velo que oscurece con la
// distancia; las ventanas encendidas; las obras de lo que tienes en las manos
// (lo construido y el plano discontinuo, con la grúa en la de delante) y las
// torres sin tejado de lo enchufado. Encima, su copia desenfocada y sumada (el
// resplandor); en el agua, su copia invertida, aplastada y desenfocada tras una
// ondulación.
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

/** El velo de cada capa: cuanto más lejos, más noche. */
const VEIL = { near: 0.42, mid: 0.6, far: 0.74 } as const;
const SITE_VEIL = 0.3;
const ENDLESS_VEIL = 0.46;
/** La subida de los edificios: ≈ 1 s en total, sea cual sea la ciudad. */
const RISE_SPREAD_MS = 420;

const veilStyle = (veil: number): React.CSSProperties => ({
  backgroundImage: `linear-gradient(180deg, rgb(9 15 29 / ${veil}), rgb(20 22 42 / ${Math.min(1, veil + 0.1)}))`,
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

/** La copia que se pinta: la de verdad (con Tip y clic), el resplandor o el reflejo. */
type Copy = 'city' | 'bloom' | 'water';

const Facade = ({ url, copy }: { url: string | null; copy: Copy }): React.JSX.Element | null => {
  const src = useImageSrc(copy === 'bloom' ? null : url, 'covers');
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

const buildingClass = (copy: Copy, rise: boolean): string =>
  cn(
    'absolute rounded-t-[1px]',
    copy === 'bloom' ? 'bg-transparent' : 'bg-[#1b2436]',
    copy === 'city'
      ? 'group/b pointer-events-auto cursor-pointer outline-phosphor outline-offset-1 hover:z-[6000]! hover:outline-1 in-data-[dragging]:pointer-events-none'
      : 'pointer-events-none',
    rise &&
      'animate-[afterplay-city-rise_.9s_cubic-bezier(.2,.8,.3,1)_backwards] motion-reduce:animate-none',
  );

const Veil = ({ veil, copy }: { veil: number; copy: Copy }): React.JSX.Element | null =>
  copy === 'bloom' ? null : (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_1px_0_0_rgb(160_190_255/0.12)] transition-opacity duration-180 group-hover/b:opacity-15 motion-reduce:transition-none"
      style={veilStyle(veil)}
    />
  );

type Pieces = {
  copy: Copy;
  rise: boolean;
  delay: number;
  handle: TipHandle;
  onPick: (pick: CityPick) => void;
  books: Map<string, BookcaseBook>;
  /** El zoom de la ciudad (la grúa crece con él). */
  zoom: number;
};

/** Un elemento de la ciudad: en la copia de verdad, con su Tip y su clic. */
const Spot = ({
  copy,
  handle,
  payload,
  onClick,
  children,
}: {
  copy: Copy;
  handle: TipHandle;
  payload: TipPayload;
  onClick: () => void;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}): React.JSX.Element =>
  copy === 'city' ? (
    <TooltipPrimitive.Trigger
      handle={handle}
      payload={payload}
      render={children}
      onClick={onClick}
    />
  ) : (
    children
  );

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
  const { copy } = pieces;
  return (
    <Spot
      copy={copy}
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
        data-building={copy === 'city' ? building.key : undefined}
        className={cn(
          buildingClass(copy, pieces.rise),
          building.emulated && copy !== 'bloom' && 'bg-[linear-gradient(90deg,#6b757c,#454e54)]',
        )}
        style={{
          left: placed.left,
          width: placed.width,
          height: placed.height,
          bottom: placed.base,
          zIndex: placed.z,
          animationDelay: pieces.rise ? `${Math.round(index * pieces.delay)}ms` : undefined,
        }}
      >
        {!building.emulated && <Facade url={building.coverUrl} copy={copy} />}
        <Veil veil={VEIL[building.layer]} copy={copy} />
        <Lights windows={placed.windows} />
        {building.gold && (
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
  const { copy } = pieces;
  const plan = placed.planHeight;
  return (
    <Spot
      copy={copy}
      handle={pieces.handle}
      payload={{ title: site.title, detail: siteLine(site) }}
      onClick={() => pieces.onPick({ kind: 'site', id: site.id })}
    >
      <span
        data-site={copy === 'city' ? site.id : undefined}
        className={cn(
          buildingClass(copy, pieces.rise),
          site.lead && copy === 'city' && 'shadow-[0_0_16px_3px_rgb(255_179_71/0.5)]',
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
        <Facade url={site.coverUrl} copy={copy} />
        <Veil veil={SITE_VEIL} copy={copy} />
        {copy !== 'bloom' && plan !== null && plan > placed.height && (
          <u
            aria-hidden
            className="pointer-events-none absolute -inset-x-0.5 bottom-0 border border-b-0 border-dashed border-bone/65 bg-[repeating-linear-gradient(45deg,rgb(233_228_216/0.12)_0_1px,transparent_1px_5px)]"
            style={{ height: plan }}
          />
        )}
        {copy !== 'bloom' && site.lead && (
          <Crane top={placed.top} live={site.live} zoom={pieces.zoom} />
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
  const { copy } = pieces;
  return (
    <Spot
      copy={copy}
      handle={pieces.handle}
      payload={{
        title: endless.title,
        detail: `${hm(endless.hours)} and no roof: there are no credits to reach`,
      }}
      onClick={() => pieces.onPick({ kind: 'endless', id: endless.id })}
    >
      <span
        data-endless={copy === 'city' ? endless.id : undefined}
        className={cn(
          buildingClass(copy, pieces.rise),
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
        <Facade url={endless.coverUrl} copy={copy} />
        <Veil veil={ENDLESS_VEIL} copy={copy} />
        <Lights windows={placed.windows} />
      </span>
    </Spot>
  );
};

/**
 * La tierra de cada capa elevada, con las luces sueltas del barrio bajo de la
 * orilla (tres filas de distinto paso, para que no se vea la rejilla): la
 * lejana, algo más clara por la distancia.
 */
const SHORE_CLASS = {
  far: {
    body: 'bg-[radial-gradient(circle_at_50%_62%,rgb(255_196_120/0.5)_0_0.8px,transparent_1.4px),radial-gradient(circle_at_30%_34%,rgb(198_226_255/0.36)_0_0.7px,transparent_1.3px),radial-gradient(circle_at_70%_80%,rgb(255_224_173/0.42)_0_0.7px,transparent_1.3px),linear-gradient(180deg,#181b2e,#111425)]',
    roofs: 'bg-[#181b2e]',
  },
  mid: {
    body: 'bg-[radial-gradient(circle_at_50%_58%,rgb(255_190_92/0.55)_0_0.9px,transparent_1.5px),radial-gradient(circle_at_30%_30%,rgb(198_226_255/0.4)_0_0.8px,transparent_1.4px),radial-gradient(circle_at_70%_78%,rgb(255_224_173/0.45)_0_0.8px,transparent_1.4px),linear-gradient(180deg,#131726,#0d101c)]',
    roofs: 'bg-[#131726]',
  },
} as const;
/** Lo que asoman los tejados bajos de la orilla sobre la base de su capa (px a zoom 1). */
const SHORE_ROOFS = 6;

/**
 * La orilla de una capa elevada: tierra opaca de su base al agua, para que sus
 * edificios no floten sobre la niebla. Encima de la base asoman, detrás de los
 * edificios, los tejados bajos de la orilla (bloques de dos alturas en
 * máscara); a los lados, en talud.
 */
const Shore = ({ placed, zoom }: { placed: PlacedShore; zoom: number }): React.JSX.Element => {
  const roofs = Math.round(SHORE_ROOFS * zoom);
  const look = SHORE_CLASS[placed.layer];
  return (
    <span
      aria-hidden
      data-shore={placed.layer}
      className="pointer-events-none absolute bottom-0 flex flex-col [clip-path:polygon(0_100%,7px_0,calc(100%-7px)_0,100%_100%)]"
      style={{
        left: placed.left,
        width: placed.width,
        height: placed.height + roofs,
        zIndex: placed.z,
      }}
    >
      <i
        className={cn(
          'block flex-none',
          '[mask-image:repeating-linear-gradient(90deg,transparent_0_9px,#000_9px_17px,transparent_17px_33px,#000_33px_40px,transparent_40px_58px,#000_58px_64px,transparent_64px_83px),repeating-linear-gradient(90deg,#000_0_23px,transparent_23px_26px,#000_26px_47px,transparent_47px_51px,#000_51px_62px,transparent_62px_64px)]',
          '[mask-position:bottom] [mask-repeat:repeat-x] [mask-size:auto_100%,auto_55%]',
          look.roofs,
        )}
        style={{ height: roofs }}
      />
      <i className={cn('block flex-1 bg-size-[41px_100%,67px_100%,97px_100%,auto]', look.body)} />
    </span>
  );
};

/** Una copia entera de la ciudad. */
const Skyline = memo(function Skyline({
  layout,
  pieces,
}: {
  layout: CityLayout;
  pieces: Pieces;
}): React.JSX.Element {
  const count = layout.buildings.length;
  return (
    <>
      {pieces.copy !== 'bloom' &&
        layout.shores.map((placed) => (
          <Shore key={`shore:${placed.layer}`} placed={placed} zoom={pieces.zoom} />
        ))}
      {layout.buildings.map((placed, index) => (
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
}: {
  shelf: Shelf;
  leadId: string | null;
  width: number;
  sky: number;
  start: number;
  /** El juego que se acaba de terminar desde Home: chispas sobre su tejado. */
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
}): React.JSX.Element | null => {
  const { city, bookcase } = useCity(true, shelf, leadId);
  const handle = useMemo(() => TooltipPrimitive.createHandle<TipPayload>(), []);
  // La ciudad crece con el cielo: el perfil ocupa una parte parecida a
  // cualquier tamaño de ventana.
  const zoom = cityZoom(sky);
  const layout = useMemo(
    () =>
      city && width > 0 ? layoutCity(city, { width, sky: Math.max(1, sky), start, zoom }) : null,
    [city, width, sky, start, zoom],
  );
  const books = useMemo(
    () => new Map((bookcase?.books ?? []).map((book) => [book.key, book])),
    [bookcase],
  );

  // La subida: la primera vez que llega la ciudad, y nada más.
  const [rise, setRise] = useState(() => !risen);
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
      bottom: up.base + up.height + 30,
    });
  }, [layout, roof]);
  useEffect(() => {
    if (!boom) return;
    const timer = setTimeout(() => setBoom(null), 2_600);
    return () => clearTimeout(timer);
  }, [boom]);

  const total = layout ? layout.buildings.length + layout.endless.length + layout.sites.length : 0;
  const pieces = useMemo(() => {
    const base = {
      rise,
      delay: Math.min(6, RISE_SPREAD_MS / Math.max(1, total)),
      handle,
      onPick,
      books,
      zoom,
    };
    return {
      city: { ...base, copy: 'city' as const },
      bloom: { ...base, copy: 'bloom' as const },
      water: { ...base, copy: 'water' as const },
    };
  }, [rise, total, handle, onPick, books, zoom]);

  if (!layout) return null;

  return (
    <>
      {/* El resplandor de las ventanas en el aire de la noche. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) overflow-hidden opacity-60 mix-blend-screen blur-[5px] brightness-170"
      >
        <Skyline layout={layout} pieces={pieces.bloom} />
      </div>
      {/* El agua: la misma ciudad del revés, aplastada y borrosa, tras una ondulación. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-(--hz) overflow-hidden [mask-image:linear-gradient(180deg,#000,transparent_86%)] after:absolute after:inset-0 after:bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(5_8_15/0.5)_2px_4px)]"
      >
        <div className="absolute inset-x-0 bottom-full h-[240px] origin-bottom scale-y-[-0.82] opacity-62 blur-[2px] brightness-150 saturate-[1.3]">
          <Skyline layout={layout} pieces={pieces.water} />
        </div>
      </div>
      <div
        data-city
        data-buildings={layout.buildings.length}
        className="absolute inset-x-0 top-0 bottom-(--hz) z-1 overflow-hidden"
      >
        <Skyline layout={layout} pieces={pieces.city} />
        {boom && (
          <i
            key={boom.key}
            aria-hidden
            data-sparks
            className="pointer-events-none absolute z-[6500] size-0.5 animate-[afterplay-city-boom_1.2s_ease-out_2_both] rounded-full motion-reduce:hidden"
            style={{ left: boom.left, bottom: boom.bottom }}
          />
        )}
        {/* La niebla en la base, fina: la orilla de cada capa se ve debajo. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[5000] bg-[linear-gradient(0deg,rgb(74_52_75/0.42),rgb(74_52_75/0.14)_45%,transparent)]"
          style={{ height: Math.round(40 * zoom) }}
        />
      </div>
      <CityTip handle={handle} />
    </>
  );
};

export default CityView;
