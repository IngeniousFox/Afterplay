import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../../shared/types';
import { useImageSrc } from '../../../../hooks/useImageSrc';
import { formatTime } from '../../../../lib/format';
import { sessionClockSpan } from '../../../../../../shared/sessionClock';
import { focusRing } from '../../../shell/controls';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../ui/tooltip';
import { DEFAULT_LIGHT, Mural, slabsClass, Street, Ticks } from './drawing';
import { placeLengthLabels, type LabelBox } from './lengths';
import type { Elevation, ElevBand } from './model';
import { NightStars } from './NightSky';
import type { StreetNeighbour } from './neighbours';
import { hltbMarks, markText, placeMarks, scaleFor, ticksFor, type HltbTimes } from './scale';
import type { LengthKey } from './sentences';
import { dur, hrs, longDay, playDayOf } from './words';
import { useWidth } from './useWidth';

// LA CALLE DE NOCHE (columna izquierda del Overview): el edificio del juego
// a su tamaño de verdad, en un recuadro con cielo, luna y la ciudad lejos. En
// su eje, las tres duraciones como líneas (la elegida, sólida); su total en
// una placa junto al tejado. A los lados, en penumbra, el juego de antes y el
// de después de la Library (un edificio si se jugó, un solar a puntos si no),
// cada uno un enlace a su ficha. Cada franja se puede señalar o enfocar y
// enseña su tarjeta; la sesión «encendida» (la misma en la tabla y en el
// calendario) se ilumina aquí también. Nada se mueve.

const PAD = 14;
/** El hueco de cada vecino y el ancho de su edificio. */
const SLOT = 64;
const NB_W = 46;
/** La regla de horas a la izquierda del edificio. */
const TICK_W = 32;
/** Sitio a la derecha del edificio para la placa del total. */
const PLATE_ROOM = 76;
const BUILDING_MAX = 200;
const BUILDING_MIN = 120;
/** Cielo sobre el dibujo (grúa, bandera) y suelo bajo la calle (los nombres de los vecinos). */
const SKY = 88;
const GROUND = 56;
/** Ancho del texto de un vecino bajo la calle. */
const NAME_W = 140;
/** Un vecino llega como mucho a esta parte del alto del recuadro. */
const NEIGHBOUR_CAP = 0.8;
/** Alto del solar de un juego sin tiempos. */
const UNKNOWN_PLOT = 0.42;
/** El color de la sesión encendida en las tres vistas. */
export const HOT = '#ffd27a';

const Crane = (): React.JSX.Element => (
  <svg
    aria-hidden
    viewBox="0 0 68 60"
    fill="none"
    stroke="#e9e4d8"
    strokeWidth="1.6"
    className="absolute -top-[74px] -right-9 h-[74px] w-[84px] overflow-visible"
  >
    <path d="M20 60V6M4 14h62M20 6L6 14M20 6l30 8M54 14v18" opacity=".85" />
    <rect x="50" y="32" width="8" height="6" fill="#e9e4d8" stroke="none" opacity=".85" />
    <circle cx="20" cy="4" r="3.4" fill="#ff5e57" stroke="none" />
  </svg>
);

const Rebar = (): React.JSX.Element => (
  <i
    aria-hidden
    className="absolute inset-x-2.5 -top-[13px] h-[13px] bg-[repeating-linear-gradient(90deg,#7b868c_0_2px,transparent_2px_26px)] opacity-80"
  />
);

const Roof = (): React.JSX.Element => (
  <>
    <i
      aria-hidden
      className="absolute -inset-x-2 -top-[9px] h-[9px] rounded-t-[2px] bg-[#36444d]"
    />
    <i aria-hidden className="absolute -top-[66px] left-6 h-[58px] w-0.5 bg-[#cfd6dc]">
      <b className="absolute top-0 left-0.5 h-[21px] w-9 bg-(--light) [clip-path:polygon(0_0,100%_0,78%_50%,100%_100%,0_100%)]" />
    </i>
  </>
);

type CityBlock = { x: number; w: number; h: number; lit: { x: number; y: number }[] };

/** Los bloques de la ciudad lejana: siempre los mismos para un ancho. */
const farCityBlocks = (width: number): CityBlock[] => {
  let seed = 11;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const out: CityBlock[] = [];
  for (let x = -6; x < width;) {
    const w = 22 + next() * 34;
    const h = 24 + next() * 92;
    const lit: { x: number; y: number }[] = [];
    for (let k = 0; k < 3; k++)
      if (next() > 0.45) lit.push({ x: x + 4 + next() * (w - 9), y: 6 + next() * (h - 14) });
    out.push({ x, w, h, lit });
    x += w + 2;
  }
  return out;
};

/** La ciudad lejana: siempre la misma, a lo ancho del recuadro. */
const FarCity = ({ width }: { width: number }): React.JSX.Element => {
  const blocks = useMemo(() => farCityBlocks(width), [width]);
  return (
    <svg
      aria-hidden
      width={width}
      height={130}
      className="pointer-events-none absolute bottom-0 left-0"
    >
      {blocks.map((block, index) => (
        <g key={index}>
          <rect x={block.x} y={130 - block.h} width={block.w} height={block.h} fill="#111830" />
          {block.lit.map((light, k) => (
            <rect
              key={k}
              x={light.x}
              y={130 - block.h + light.y}
              width={2.4}
              height={3.4}
              fill="#f3d38a"
              opacity={0.45}
            />
          ))}
        </g>
      ))}
    </svg>
  );
};

const NeighbourLink = ({
  neighbour,
  pxPerHour,
  floorPx,
  maxHeight,
  ground,
  onNameHeight,
}: {
  neighbour: StreetNeighbour;
  pxPerHour: number;
  floorPx: number;
  maxHeight: number;
  /** El suelo bajo la calle, donde va su nombre. */
  ground: number;
  /** Cuánto ocupa su nombre: un título largo pide más suelo (BIB-H19). */
  onNameHeight: (side: StreetNeighbour['side'], height: number) => void;
}): React.JSX.Element => {
  const src = useImageSrc(neighbour.coverUrl, 'covers');
  const nameRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const name = nameRef.current;
    if (!name) return;
    const report = (): void => onNameHeight(neighbour.side, name.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(name);
    return () => observer.disconnect();
  }, [neighbour.side, onNameHeight]);
  const prev = neighbour.side === 'prev';
  const hours = neighbour.played ? neighbour.hours : (neighbour.main ?? 0);
  const full = Math.max(neighbour.played ? 4 : 40, hours > 0 ? hours * pxPerHour : 120);
  const height = Math.min(maxHeight, full);
  const capped = full > maxHeight;
  return (
    <Link
      to={`/games/${neighbour.id}`}
      data-street-neighbour={neighbour.side}
      data-neighbour-title={neighbour.title}
      aria-label={
        neighbour.finished
          ? `A game you finished that took you about as long: ${neighbour.title}, ${neighbour.line}`
          : `${prev ? 'Before it' : 'After it'} in your library: ${neighbour.title}, ${neighbour.line}`
      }
      className={cn(
        'group/nb absolute z-[1] opacity-55 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none',
        'rounded-sm',
        focusRing,
      )}
      style={{
        [prev ? 'left' : 'right']: PAD,
        bottom: -ground,
        // El enlace ocupa el hueco del vecino; su nombre, bajo la calle, se sale a lo ancho.
        width: SLOT,
        height: height + ground,
      }}
    >
      <span
        data-neighbour-capped={capped || undefined}
        className={cn(
          'absolute',
          neighbour.played ? 'bg-[#18222a]' : '',
          capped && '[mask-image:linear-gradient(to_bottom,transparent,#000_60px)]',
        )}
        style={
          {
            [prev ? 'left' : 'right']: (SLOT - NB_W) / 2,
            bottom: ground,
            width: NB_W,
            height,
            '--floor': `${floorPx.toFixed(2)}px`,
          } as React.CSSProperties
        }
      >
        {neighbour.played ? (
          <>
            <span className="absolute inset-0 overflow-hidden">
              <Mural src={src} className="opacity-70" />
              <i aria-hidden className={slabsClass} />
            </span>
            <i
              aria-hidden
              className="absolute -inset-x-1.5 -top-[7px] h-[7px] rounded-t-[2px] bg-[#36444d]"
            />
          </>
        ) : (
          <i
            aria-hidden
            className="absolute inset-0 border-2 border-b-0 border-dotted border-tube/70 bg-tube/[0.05]"
          />
        )}
      </span>
      <span
        ref={nameRef}
        className={cn(
          'absolute bottom-0 flex flex-col gap-0.5 pb-1.5 text-micro leading-4',
          prev ? 'left-0 text-left' : 'right-0 text-right',
        )}
        // Sin alto fijo: el nombre entero, envuelto, y el suelo crece con él
        // en vez de cortarlo (BIB-H19: un título de 150 letras salía cortado).
        style={{ width: NAME_W, minHeight: GROUND - 14 }}
      >
        <b className="font-semibold text-bone [overflow-wrap:anywhere] group-hover/nb:text-phosphor-hi group-focus-visible/nb:text-phosphor-hi">
          {neighbour.finished
            ? neighbour.title
            : prev
              ? `‹ ${neighbour.title}`
              : `${neighbour.title} ›`}
        </b>
        <span className="text-dust">{neighbour.line}</span>
      </span>
    </Link>
  );
};

const BandCard = ({
  band,
  now,
  timeFormat,
}: {
  band: ElevBand;
  now: number;
  timeFormat: TimeFormat;
}): React.JSX.Element => {
  const start = new Date(band.start);
  const end = new Date(band.start + band.seconds * 1000);
  return (
    <span data-band-card className="flex max-w-[230px] flex-col gap-0.5 py-1">
      <b className="text-small font-semibold text-bone">{longDay(playDayOf(band.start), now)}</b>
      <span className="text-micro text-dust">
        {band.live
          ? `From ${formatTime(start, timeFormat)}, still going`
          : sessionClockSpan(start, end, timeFormat)}
        , {dur(band.seconds)}
      </span>
      {band.unlocks > 0 && (
        <span className="text-micro text-phosphor">
          {band.unlocks === 1 ? '1 achievement' : `${band.unlocks} achievements`}
        </span>
      )}
      {band.note?.trim() && (
        <em className="mt-0.5 text-small text-bone [overflow-wrap:anywhere]">{band.note}</em>
      )}
    </span>
  );
};

export type SceneProps = {
  title: string;
  coverUrl: string | null;
  light: string | null;
  now: number;
  timeFormat: TimeFormat;
  /** El edificio; null para un juego sin empezar (se ve su solar). */
  elevation: Elevation | null;
  /** Sin empezar: las duraciones (para las líneas) y la elegida (el alto del solar). */
  plot?: { hltb: HltbTimes; hours: number | null; sign?: string | null };
  chosen: LengthKey | null;
  neighbours: { prev: StreetNeighbour | null; next: StreetNeighbour | null };
  hot: string | null;
  onHot: (id: string | null) => void;
  onPickBand: (band: ElevBand) => void;
};

export const Scene = ({
  title,
  coverUrl,
  light,
  now,
  timeFormat,
  elevation,
  plot,
  chosen,
  neighbours,
  hot,
  onHot,
  onPickBand,
}: SceneProps): React.JSX.Element => {
  const [measure, measured] = useWidth();
  const width = measured || 420;
  const cover = useImageSrc(coverUrl, 'covers');

  // El dibujo: el del edificio o, sin empezar, el de su solar.
  const drawing = useMemo(() => {
    if (elevation)
      return { scale: elevation.scale, marks: elevation.marks, ticks: elevation.ticks };
    const hltb = plot?.hltb ?? { main: null, extras: null, full: null };
    // El eje llega a la de los extras (o la que se eligió, si es más): así el
    // solar crece o encoge al elegir otra duración.
    const top = Math.max(plot?.hours ?? 0, hltb.extras ?? hltb.main ?? 0, 4) * 1.2;
    const scale = scaleFor(top);
    const { placed } = placeMarks(hltbMarks(hltb), scale);
    return {
      scale,
      marks: placed,
      // Sin ninguna duración, la regla de horas no mide nada: fuera.
      ticks:
        placed.length > 0
          ? ticksFor(
              scale,
              placed.map((mark) => mark.hours),
            )
          : [],
    };
  }, [elevation, plot]);
  const { scale } = drawing;
  const y = (h: number): number => h * scale.pxPerHour;

  // Horizontal: vecinos en los bordes, la regla y el edificio entre medias.
  const room = width - 2 * PAD - 2 * SLOT - TICK_W - PLATE_ROOM;
  const bw = Math.max(BUILDING_MIN, Math.min(BUILDING_MAX, room));
  const bx = PAD + SLOT + TICK_W + Math.max(0, (room - bw) / 2);
  const right = width - PAD;

  const hours = elevation?.hours ?? 0;
  const bodyHeight = Math.max(3, y(Math.min(hours, scale.axis)));
  const plate = elevation && hours > 0 ? { low: bodyHeight - 13, high: bodyHeight + 13 } : null;

  // Los rótulos de las playthroughs anteriores, junto a su tramo.
  const earlier =
    elevation && elevation.segments.length > 1
      ? elevation.segments.slice(0, -1).map((segment, index) => ({
          key: segment.playthroughId,
          text: `#${index + 1}, ${hrs(Math.max(0, segment.to - segment.from))}`,
          mid: y((segment.from + segment.to) / 2),
          from: segment.from,
          to: segment.to,
        }))
      : [];
  const obstacles: LabelBox[] = [
    ...(plate ? [plate] : []),
    ...earlier.map((label) => ({ low: label.mid - 10, high: label.mid + 10 })),
  ];
  const labels = placeLengthLabels(
    drawing.marks.map((mark) => ({ key: mark.key, y: mark.y })),
    obstacles,
  );

  const plotHeight = !elevation ? (plot?.hours ? y(plot.hours) : scale.height * UNKNOWN_PLOT) : 0;
  // El suelo bajo la calle: lo de siempre, o lo que pida el nombre más largo de
  // los dos vecinos (envuelto a lo ancho de su hueco, nunca cortado).
  const [nameHeights, setNameHeights] = useState<Record<string, number>>({});
  const onNameHeight = useMemo(
    () =>
      (side: string, height: number): void =>
        setNameHeights((previous) =>
          previous[side] === height ? previous : { ...previous, [side]: height },
        ),
    [],
  );
  const nameRoom = Math.max(
    neighbours.prev ? (nameHeights.prev ?? 0) : 0,
    neighbours.next ? (nameHeights.next ?? 0) : 0,
  );
  const ground = Math.max(GROUND, Math.ceil(nameRoom) + 14);
  // Un vecino más alto que esto se corta y se desvanece hacia arriba: sigue subiendo.
  const maxNeighbour = Math.round(NEIGHBOUR_CAP * (SKY + scale.height + ground)) - ground;
  const floorPx = scale.unit * scale.pxPerHour;

  return (
    <figure
      ref={measure}
      data-overview-scene
      data-elevation={elevation?.cap}
      aria-label={
        elevation
          ? `${title}, drawn as a building as tall as its hours: ${hrs(hours)}`
          : `${title}: an empty plot, nothing built yet`
      }
      className="relative m-0 min-w-0 overflow-hidden rounded-md border border-line bg-[radial-gradient(130%_70%_at_12%_6%,#17214a_0,transparent_68%),linear-gradient(#0a0f1e,#0c1220_44%,#0d1016_80%)]"
      style={{ height: SKY + scale.height + ground }}
    >
      <NightStars />
      <span
        aria-hidden
        className="pointer-events-none absolute top-7 size-9 rounded-full bg-[#e8eeff] shadow-[0_0_44px_14px_rgb(205_217_255/0.22)]"
        style={{ left: PAD + SLOT + 4 }}
      />

      <div className="absolute inset-x-0" style={{ top: SKY, height: scale.height }}>
        <FarCity width={width} />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-[3px] h-4 rounded-[50%] bg-[radial-gradient(closest-side,rgb(255_207_138/0.28),transparent)]"
          style={{ left: bx - 40, width: bw + 80 }}
        />
        <Street />

        <div className="absolute inset-y-0" style={{ left: bx - TICK_W - 6, width: TICK_W + 4 }}>
          <Ticks ticks={drawing.ticks} scale={scale} gutter={TICK_W + 4} />
        </div>

        {neighbours.prev && (
          <NeighbourLink
            neighbour={neighbours.prev}
            pxPerHour={scale.pxPerHour}
            floorPx={floorPx}
            maxHeight={maxNeighbour}
            ground={ground}
            onNameHeight={onNameHeight}
          />
        )}
        {neighbours.next && (
          <NeighbourLink
            neighbour={neighbours.next}
            pxPerHour={scale.pxPerHour}
            floorPx={floorPx}
            maxHeight={maxNeighbour}
            ground={ground}
            onNameHeight={onNameHeight}
          />
        )}

        {elevation ? (
          <div
            data-elevation-light-color={light ?? undefined}
            className="absolute bottom-0 bg-[color-mix(in_srgb,var(--light)_30%,#141c21)] shadow-[0_0_70px_-10px_color-mix(in_srgb,var(--light)_42%,transparent)] transition-[background-color,box-shadow] duration-700 ease-out motion-reduce:transition-none"
            style={
              {
                left: bx,
                width: bw,
                height: bodyHeight,
                '--light': light ?? DEFAULT_LIGHT,
                '--floor': `${y(scale.unit).toFixed(2)}px`,
              } as React.CSSProperties
            }
          >
            <div className="absolute inset-0 overflow-hidden">
              <Mural src={cover} className="opacity-65" />
              <i aria-hidden className={slabsClass} />
              {elevation.bases.map((base) => (
                <i
                  key={base.playthroughId}
                  aria-hidden
                  data-elevation-base
                  className="absolute inset-x-0 border-t-2 border-dashed border-bone/55 bg-[repeating-linear-gradient(135deg,rgb(7_11_15/0.8)_0_5px,rgb(7_11_15/0.52)_5px_10px)]"
                  style={{ bottom: y(base.from), height: y(base.to - base.from) }}
                />
              ))}
              {earlier.map((segment) => (
                <i
                  key={segment.key}
                  aria-hidden
                  data-elevation-earlier
                  className="absolute inset-x-0 bg-[rgb(7_11_15/0.5)]"
                  style={{ bottom: y(segment.from), height: y(segment.to - segment.from) }}
                />
              ))}
              {elevation.joints.map((at) => (
                <i
                  key={at}
                  aria-hidden
                  data-elevation-joint
                  className="absolute -inset-x-px h-[3px] bg-[#36444d] shadow-[0_2px_4px_rgb(0_0_0/0.6)]"
                  style={{ bottom: y(at) - 1.5 }}
                />
              ))}
            </div>
            {elevation.bands.map((band) => {
              const isHot = hot === band.id;
              return (
                <Tooltip key={band.id} open={isHot}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        data-elevation-band={band.id}
                        data-hot={isHot || undefined}
                        aria-label={`${longDay(playDayOf(band.start), now)}, ${dur(band.seconds)}. Open that day in Sessions`}
                        onPointerEnter={() => onHot(band.id)}
                        onPointerLeave={() => onHot(null)}
                        onFocus={() => onHot(band.id)}
                        onBlur={() => onHot(null)}
                        onClick={() => onPickBand(band)}
                        className={cn(
                          'absolute inset-x-0 z-[1] cursor-pointer border-t border-bone/25 outline-hidden transition-colors duration-150 motion-reduce:transition-none',
                          'focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-1 focus-visible:outline-phosphor',
                          band.live && 'bg-phosphor/22',
                          isHot && 'bg-[rgb(255_210_122/0.2)] shadow-[inset_0_0_0_2px_#ffd27a]',
                        )}
                        style={{ bottom: y(band.from), height: y(band.to - band.from) }}
                      />
                    }
                  />
                  <TooltipContent side="right" sideOffset={12} className="max-w-[260px]">
                    <BandCard band={band} now={now} timeFormat={timeFormat} />
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {elevation.lights.map((spot, index) => {
              const bay = (bw - 24) / 5;
              return (
                <i
                  key={index}
                  aria-hidden
                  data-elevation-light
                  className="pointer-events-none absolute z-[2] -mb-[3px] h-1.5 w-2 rounded-[1px] bg-[#ffeeb8] shadow-[0_0_8px_2px_rgb(255_205_100/0.9)]"
                  style={{
                    bottom: y(spot.hours),
                    left: Math.round(12 + spot.slot * bay + bay / 2 - 4),
                  }}
                />
              );
            })}
            {elevation.cap === 'roof' && <Roof />}
            {elevation.cap === 'rebar' && <Rebar />}
            {elevation.cap === 'crane' && (
              <>
                <Rebar />
                <Crane />
              </>
            )}
          </div>
        ) : (
          <div
            data-plot={plot?.sign ? 'sign' : 'outline'}
            className="absolute bottom-0"
            style={{ left: bx, width: bw, height: plotHeight }}
          >
            <Mural
              src={cover}
              className={cn(
                'opacity-20',
                (!plot?.hours || plot.sign) && '[mask-image:linear-gradient(transparent,#000_70%)]',
              )}
            />
            <i
              aria-hidden
              data-plot-light={light ?? undefined}
              className={cn(
                'absolute inset-0 border-2 border-b-0 border-dashed border-tube/70 bg-[linear-gradient(rgb(95_211_224/0.02),rgb(95_211_224/0.08))]',
                (!plot?.hours || plot.sign) && '[mask-image:linear-gradient(transparent,#000_60%)]',
              )}
            />
            {plot?.sign ? (
              // El cartel clavado: sin salir o sin tiempos.
              <p
                data-plot-sign
                className={cn(
                  'absolute bottom-[22px] left-1/2 w-[150px] -translate-x-1/2 rounded-[3px] border border-line-strong bg-[rgb(10_14_18/0.92)] px-2.5 py-2 text-center text-[13.5px] leading-[18px] font-semibold text-bone',
                  'before:absolute before:top-full before:left-[18px] before:h-[22px] before:w-[3px] before:bg-[#55626b]',
                  'after:absolute after:top-full after:right-[18px] after:h-[22px] after:w-[3px] after:bg-[#55626b]',
                )}
              >
                {plot.sign}
              </p>
            ) : (
              // El rótulo va dentro del solar si cabe; en uno bajo (un juego de
              // una hora) va encima, en vez de no salir (BIB-H26).
              <span
                data-plot-label={plotHeight >= 64 ? 'inside' : 'above'}
                className={cn(
                  'absolute text-center',
                  plotHeight >= 64
                    ? 'inset-x-2 top-1/2 -translate-y-1/2'
                    : 'bottom-full left-1/2 mb-2 w-max -translate-x-1/2',
                )}
              >
                <b className="block font-display text-[20px] leading-none font-bold text-bone">
                  Its plot
                </b>
                <span className="mt-1 block text-micro text-dust">Nothing built yet</span>
              </span>
            )}
          </div>
        )}

        {/* Las duraciones, en el eje: la elegida sólida, las otras a rayas. */}
        {drawing.marks.map((mark) => {
          const on = mark.key === chosen;
          return (
            <span
              key={mark.key}
              data-elevation-mark={mark.key}
              data-chosen={on || undefined}
              className="contents"
            >
              <i
                aria-hidden
                className={cn(
                  'pointer-events-none absolute z-[3] border-b',
                  on ? 'border-b-2 border-solid border-tube' : 'border-dashed border-tube/55',
                )}
                style={{ bottom: mark.y, left: bx - 8, width: right - bx + 8 }}
              />
              <span
                className={cn(
                  'pointer-events-none absolute z-[3] rounded-xs bg-[rgb(8_12_22/0.78)] px-1.5 text-micro leading-[18px] whitespace-nowrap text-tube',
                  on ? 'font-semibold' : 'opacity-85',
                )}
                style={{ bottom: labels.get(mark.key) ?? mark.y + 3, right: PAD }}
              >
                {markText(mark)}
              </span>
            </span>
          );
        })}

        {earlier.map((segment) => (
          <span
            key={segment.key}
            className="pointer-events-none absolute z-[3] -mb-[9px] rounded-xs bg-[rgb(8_12_22/0.78)] px-1.5 text-micro leading-[18px] whitespace-nowrap text-dust"
            style={{ bottom: segment.mid, left: bx + bw + 8 }}
          >
            {segment.text}
          </span>
        ))}

        {plate && (
          <span
            data-elevation-total
            className="pointer-events-none absolute z-[3] -mb-[13px] flex h-[26px] items-center rounded-xs bg-[rgb(8_12_22/0.82)] px-1.5 font-display text-[20px] leading-none font-bold text-bone tabular-nums"
            style={{ bottom: bodyHeight, left: bx + bw + 8 }}
          >
            {hrs(hours)}
          </span>
        )}
      </div>
    </figure>
  );
};
