import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../../shared/types';
import { useImageSrc } from '../../../../hooks/useImageSrc';
import { formatTime } from '../../../../lib/format';
import { Tip, TipBody } from '../../../ui/tip';
import {
  BUILDING_W,
  DEFAULT_LIGHT,
  GUTTER,
  LABELS_X,
  Marks,
  Mural,
  SKY_ROOM,
  slabsClass,
  Street,
  Ticks,
} from './drawing';
import { useWidth } from './useWidth';
import { buildElevation, type ElevationInput, type ElevBand } from './model';
import { dur, longDay } from './words';
import type { NamedDay } from './lightsSlot';
import type { DayKey } from '../../../sessions/tower/towerTime';
import { focusRing } from '../../../shell/controls';

// EL EDIFICIO DE UN JUEGO, EN ALZADO (B2). Lo calcula `buildElevation`; aquí
// solo se pinta: el cuerpo con la carátula de mural bajo las plantas, la base
// rayada de lo escrito a mano, una franja por sentada (con el tooltip de la
// app al pasar), las luces de los logros, las juntas entre playthroughs, lo
// de arriba según el estado, y a la derecha lo que pasó con su línea de
// puntos hasta la planta. Nada se mueve.

const LABEL_MAX_W = 330;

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

const bandTip = (band: ElevBand, now: number, timeFormat: TimeFormat): React.ReactNode => {
  const start = new Date(band.start);
  const end = new Date(band.start + band.seconds * 1000);
  return (
    <TipBody
      title={longDay(band.start, now)}
      detail={
        band.live
          ? `From ${formatTime(start, timeFormat)}, still going`
          : `${formatTime(start, timeFormat)} to ${formatTime(end, timeFormat)}`
      }
      value={dur(band.seconds)}
    />
  );
};

export const Building = ({
  input,
  title,
  coverUrl,
  light,
  timeFormat,
  floorOf,
  onGoToDay,
}: {
  input: Omit<ElevationInput, 'labelWidth'>;
  title: string;
  coverUrl: string | null;
  /** La luz del juego (`useSettledGameLight`); null mientras se lee: el azul de luna. */
  light?: string | null;
  timeFormat: TimeFormat;
  /** El piso de la pestaña Sessions del que habla una nota (o null). */
  floorOf?: (day: NamedDay | null | undefined) => DayKey | null;
  onGoToDay?: (key: DayKey) => void;
}): React.JSX.Element => {
  const [measure, width] = useWidth();
  const labelWidth = Math.max(180, Math.min(LABEL_MAX_W, (width || 900) - LABELS_X));
  const elevation = useMemo(() => buildElevation({ ...input, labelWidth }), [input, labelWidth]);
  const cover = useImageSrc(coverUrl, 'covers');
  const { scale, hours } = elevation;
  const y = (h: number): number => h * scale.pxPerHour;
  const height = Math.max(3, y(Math.min(hours, scale.axis)));
  const bay = (BUILDING_W - 24) / 5;
  const right = GUTTER + BUILDING_W;

  return (
    <figure data-elevation={elevation.cap} className="m-0 min-w-0">
      <div ref={measure} className="relative min-w-[560px]" style={{ paddingTop: SKY_ROOM }}>
        {elevation.furtherUp && (
          <p data-elevation-above className="absolute top-0 left-0 max-w-60 text-small text-tube">
            {elevation.furtherUp}
          </p>
        )}
        <div className="relative" style={{ height: scale.height }}>
          <Ticks ticks={elevation.ticks} scale={scale} />

          {elevation.ghost && (
            <i
              aria-hidden
              data-elevation-ghost
              className="absolute border-2 border-b-0 border-dashed border-phosphor/70 bg-[linear-gradient(rgb(255_179_71/0.02),rgb(255_179_71/0.08))]"
              style={{
                left: GUTTER,
                width: BUILDING_W,
                bottom: y(elevation.ghost.from),
                height: y(Math.min(elevation.ghost.to, scale.axis) - elevation.ghost.from),
              }}
            />
          )}

          <div
            role="img"
            aria-label={`${title}, drawn as a building as tall as its hours`}
            data-elevation-light-color={light ?? undefined}
            className="absolute bottom-0 bg-[color-mix(in_srgb,var(--light)_30%,#141c21)] shadow-[0_0_70px_-10px_color-mix(in_srgb,var(--light)_42%,transparent)] transition-[background-color,box-shadow] duration-700 ease-out motion-reduce:transition-none"
            style={
              {
                left: GUTTER,
                width: BUILDING_W,
                height,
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
            {elevation.bands.map((band) => (
              <Tip key={band.id} label={bandTip(band, input.now, timeFormat)}>
                <span
                  data-elevation-band={band.id}
                  className={cn(
                    'absolute inset-x-0 border-t border-bone/25 transition-colors duration-150 hover:bg-white/20 motion-reduce:transition-none',
                    band.live && 'bg-phosphor/22',
                  )}
                  style={{ bottom: y(band.from), height: y(band.to - band.from) }}
                />
              </Tip>
            ))}
            {elevation.lights.map((light, index) => (
              <i
                key={index}
                aria-hidden
                data-elevation-light
                className="pointer-events-none absolute -mb-[3px] h-1.5 w-2 rounded-[1px] bg-[#ffeeb8] shadow-[0_0_8px_2px_rgb(255_205_100/0.9)]"
                style={{
                  bottom: y(light.hours),
                  left: Math.round(12 + light.slot * bay + bay / 2 - 4),
                }}
              />
            ))}
            {elevation.cap === 'roof' && <Roof />}
            {elevation.cap === 'rebar' && <Rebar />}
            {elevation.cap === 'crane' && (
              <>
                <Rebar />
                <Crane />
              </>
            )}
          </div>

          <Marks marks={elevation.marks} width={right + 16} />

          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
          >
            {elevation.annotations.map((note) => (
              <g key={note.key}>
                <path
                  d={`M${right} ${note.anchorY.toFixed(1)}H${right + 14}L${LABELS_X - 12} ${(note.top + 10).toFixed(1)}H${LABELS_X - 5}`}
                  fill="none"
                  stroke="rgb(200 215 255 / 0.36)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <circle cx={right} cy={note.anchorY.toFixed(1)} r="2.6" fill="#e9e4d8" />
              </g>
            ))}
          </svg>
          {elevation.annotations.map((note) => {
            const key = floorOf?.(note.day) ?? null;
            const body = (
              <>
                <span
                  className={cn(
                    'block text-[14.5px] leading-5 text-bone [overflow-wrap:anywhere]',
                    note.quote ? 'font-normal italic' : 'font-semibold',
                    key && 'transition-colors duration-150 group-hover/note:text-phosphor-hi',
                  )}
                >
                  {note.title}
                </span>
                {note.detail && (
                  <span className="block text-small text-dust [overflow-wrap:anywhere]">
                    {note.detail}
                  </span>
                )}
              </>
            );
            const style = { left: LABELS_X, top: note.top, width: labelWidth };
            return key && onGoToDay ? (
              <button
                key={note.key}
                type="button"
                data-elevation-note={note.key}
                data-goes-to={key}
                onClick={() => onGoToDay(key)}
                className={cn(
                  'group/note absolute cursor-pointer rounded-xs text-left',
                  // El blanco crece sin mover el rótulo: 36 px aunque sea una línea.
                  'before:absolute before:-inset-x-1 before:-top-2 before:-bottom-2',
                  focusRing,
                )}
                style={style}
              >
                {body}
              </button>
            ) : (
              <div key={note.key} data-elevation-note={note.key} className="absolute" style={style}>
                {body}
              </div>
            );
          })}
          <Street />
        </div>
      </div>
      <figcaption className="mt-[30px] max-w-[74ch] text-small text-dust">
        {elevation.caption}
      </figcaption>
    </figure>
  );
};
