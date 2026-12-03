import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { mulberry32 } from '../../../../../shared/domain/home/sky';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip';
import { lightTipHandle, towerGridClass, type LightTipPayload } from './towerKit';
import type { TowerLight } from './towerModel';
import { placeOnFloor, SCALE_HOURS, dateOfKey, type DayKey } from './towerTime';

// LAS PIEZAS DEL EDIFICIO, compartidas por la pestaña Sessions (tu edificio) y
// la pestaña Sessions de un juego («Its lights»): la noche, el tejado, la
// regla de horas, la cornisa de un mes, un piso de cerca con sus luces, los
// pisos de lejos (un lienzo) y la calle.
//
// Los materiales del edificio (muros, forjados, cristal) son variables en la
// raíz (`towerVars`); el cielo usa los colores de la noche de Home y de Talk
// (ShelfWindow, Panorama), no un juego propio.

// ── La noche ────────────────────────────────────────────────────────────────

const STAR_FIELD = { width: 2400, height: 520, count: 150 } as const;
let starField: string | null = null;
/** Las estrellas fijas, las mismas cada noche (la semilla de las de Talk). */
const starsOf = (): string => {
  const random = mulberry32(4242);
  const out: string[] = [];
  for (let index = 0; index < STAR_FIELD.count; index++) {
    const x = Math.round(random() * STAR_FIELD.width);
    const y = Math.round(random() * STAR_FIELD.height);
    const spread = random() < 0.12 ? 0.5 : 0;
    out.push(
      `${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.12 + random() * 0.45).toFixed(2)})`,
    );
  }
  return out.join(',');
};

/** El cielo detrás de la página: el degradado de la noche y unas estrellas quietas. */
export const NightSky = (): React.JSX.Element => (
  <div
    aria-hidden
    className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[2500px] bg-[linear-gradient(180deg,#04070d_0,#0a1322_280px,#15213a_760px,#0b1424_1700px,var(--color-cabinet)_2500px)]"
  >
    <div className="absolute inset-x-0 top-0 h-[520px] overflow-hidden [mask-image:linear-gradient(180deg,#000_60%,transparent)]">
      <i
        className="absolute top-0 left-0 size-px rounded-full"
        style={{ boxShadow: (starField ??= starsOf()) }}
      />
    </div>
  </div>
);

// ── El tejado ───────────────────────────────────────────────────────────────

/** El tejado: el cartel con la cifra, el depósito, la caseta de la escalera y la antena. */
export const Roof = ({
  big,
  small,
  unlit = false,
}: {
  big: string;
  small: string;
  /** El cartel apagado: todavía no hay luces que contar. */
  unlit?: boolean;
}): React.JSX.Element => (
  <div className={cn(towerGridClass, 'min-h-[132px] items-end')}>
    <div className="relative col-start-2 -mx-[7px] flex h-full min-h-[132px] items-end border-b-[9px] border-b-(--ledge) pt-6">
      <p
        data-tower-sign
        className={cn(
          'pointer-events-none relative z-1 mb-4 ml-[5%] flex max-w-[calc(74%-160px)] max-[1299px]:max-w-[86%] flex-wrap items-baseline gap-x-4 gap-y-2',
          'before:absolute before:-bottom-4 before:left-[18px] before:h-4 before:w-0.5 before:bg-(--ledge)',
          'after:absolute after:-bottom-4 after:left-[150px] after:h-4 after:w-0.5 after:bg-(--ledge)',
        )}
      >
        <b
          className={cn(
            'font-display leading-[0.8] font-extrabold tracking-[1px]',
            unlit
              ? 'text-[clamp(40px,4vw,60px)] text-bone/25'
              : 'text-[clamp(44px,2.9vw,60px)] text-phosphor [text-shadow:0_0_22px_rgb(255_179_71/0.5),0_0_64px_rgb(255_150_60/0.22)]',
          )}
        >
          {big}
        </b>
        <span className="text-[14.5px] text-bone/82">{small}</span>
      </p>
      <i
        aria-hidden
        className={cn(
          'absolute right-[calc(21%+104px)] bottom-0 h-14 w-11',
          'bg-[linear-gradient(90deg,var(--wall-lo)_0_3px,transparent_3px_calc(100%-3px),var(--wall-lo)_calc(100%-3px)),linear-gradient(90deg,var(--wall-hi),var(--wall-lo))]',
          'bg-[position:bottom,top] bg-[size:100%_16px,100%_calc(100%-16px)] bg-no-repeat',
          'before:absolute before:-top-[11px] before:-right-[3px] before:-left-[3px] before:h-3 before:bg-(--wall-hi) before:[clip-path:polygon(50%_0,100%_100%,0_100%)]',
          'max-[1299px]:hidden',
        )}
      />
      <i
        aria-hidden
        className="absolute right-[21%] bottom-0 h-[30px] w-[76px] border-t-[3px] border-t-(--ledge) bg-[linear-gradient(90deg,var(--wall-hi),var(--wall-lo))] max-[1299px]:hidden"
      />
      <i
        aria-hidden
        className={cn(
          'absolute right-[9%] bottom-0 h-[92px] w-0.5 bg-(--mast)',
          'before:absolute before:-top-1 before:-left-0.5 before:size-1.5 before:rounded-full before:bg-live before:shadow-[0_0_9px_2px_rgb(255_94_87/0.7)]',
          'before:motion-safe:animate-[afterplay-tower-beacon_2.4s_steps(1)_infinite]',
          'after:absolute after:top-[22px] after:-left-[9px] after:h-0.5 after:w-5 after:bg-(--mast) after:shadow-[0_16px_0_var(--mast)]',
        )}
      />
    </div>
  </div>
);

// ── La regla de horas ───────────────────────────────────────────────────────

/** La regla, pegada arriba mientras se baja: 06, 09, 12… 03. */
export const HourScale = ({
  labelOf,
  className,
  top = 0,
}: {
  labelOf: (hour: number) => string;
  className?: string;
  /** Dónde se pega (bajo una cabecera que también va pegada). */
  top?: number;
}): React.JSX.Element => (
  <div
    aria-hidden
    style={{ top }}
    className={cn(
      towerGridClass,
      'sticky top-0 z-6 h-[30px] bg-[linear-gradient(180deg,#0a1322_70%,transparent)]',
      className,
    )}
  >
    <ol className="relative col-start-2 mx-2.5">
      {SCALE_HOURS.map((hour, index) => (
        <li
          key={hour}
          className={cn(
            'absolute top-[7px] text-micro text-dust tabular-nums',
            index > 0 && '-translate-x-1/2',
          )}
          style={{ left: `${index * 12.5}%` }}
        >
          {labelOf(hour)}
        </li>
      ))}
    </ol>
  </div>
);

// ── La cornisa de un mes (o el año de una ficha) ────────────────────────────

export const Cornice = ({
  id,
  title,
  detail,
  aside,
  action,
}: {
  id?: string;
  title: string;
  detail: string;
  aside?: React.ReactNode;
  /** Un enlace dentro de la piedra, al final del renglón («Read its story ›»). */
  action?: React.ReactNode;
}): React.JSX.Element => (
  // La cifra del mes puede llevar lo apuntado a mano y lo de emulador sin juego
  // (P3-H3, P3-H4): la cornisa crece y la frase pasa al renglón siguiente en
  // vez de salirse de su piedra.
  <div id={id} className={cn(towerGridClass, 'min-h-11 scroll-mt-10 items-end')}>
    <div className="col-start-2 -mx-[7px] flex min-h-[34px] flex-wrap items-center gap-x-3 gap-y-0.5 rounded-[2px] bg-[linear-gradient(180deg,var(--ledge),var(--wall)_26%,var(--wall-lo))] px-[18px] py-[7px] shadow-[0_7px_10px_-6px_rgb(0_0_0/0.8)]">
      <h2 className="font-display text-[20px] leading-none font-bold tracking-[0.3px] text-[#f1ecdf]">
        {title}
      </h2>
      <span
        className={cn(
          'text-[13px] leading-[1.25] text-dust tabular-nums',
          action ? 'mr-auto' : 'ml-auto',
        )}
      >
        {detail}
      </span>
      {action}
    </div>
    {aside && <div className="flex h-[34px] items-center pl-3">{aside}</div>}
  </div>
);

// ── La calle ────────────────────────────────────────────────────────────────

export const Street = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div className={cn(towerGridClass, 'items-start')}>
    <div className="col-start-2 -mx-[7px] border-t-12 border-t-(--ledge) px-3 pt-3.5 text-[13.5px] leading-5 text-dust [&_b]:font-semibold [&_b]:text-bone">
      {children}
    </div>
  </div>
);

// ── El tooltip de las luces: uno para todo el edificio ──────────────────────

/** El tooltip de la app, compartido por todas las luces del edificio. */
export const LightTipRoot = (): React.JSX.Element => (
  <Tooltip handle={lightTipHandle}>
    {({ payload }: { payload: unknown }) => {
      const tip = payload as LightTipPayload | undefined;
      return (
        <TooltipContent side="bottom" className="max-w-[300px]">
          {tip && (
            <span className="flex flex-col py-0.5">
              <span className="text-small leading-tight font-semibold text-bone">{tip.title}</span>
              <span className="mt-0.5 text-micro text-dust">{tip.detail}</span>
            </span>
          )}
        </TooltipContent>
      );
    }}
  </Tooltip>
);

// ── Un piso de cerca ────────────────────────────────────────────────────────

export type FloorLook = {
  light: TowerLight;
  color: string;
  /** Encendida con el alcance de ahora (juego y periodo). */
  on: boolean;
  tip: LightTipPayload;
};

export type FloorRowProps = {
  dayKey: DayKey;
  label: string;
  /** El total que se lee a la derecha ('' sin luz). */
  total: string;
  lights: readonly FloorLook[];
  /** Lo apuntado a mano ese día, sin hora: la marca rayada de la izquierda. */
  hand: LightTipPayload | null;
  finished: readonly { title: string; color: string }[];
  selected: boolean;
  /** Marcado sin elegirlo: el día de arriba del diario, o la fila que se señala en la lista. */
  marked?: boolean;
  /** Fuera del periodo elegido: el piso entero se apaga un poco. */
  dim: boolean;
  dark: boolean;
  size: 'tab' | 'game';
  /**
   * `quiet` (Sessions 2.0): el día que se lee va recuadrado, como el elegido,
   * y un juego terminado es un banderín al borde del piso (su nombre va en el
   * diario y en la etiqueta del piso). `classic` (la ficha de un juego): la
   * marca al lado de la fecha y el cartel bajo el piso.
   */
  look?: 'classic' | 'quiet';
  ariaLabel: string;
  onPick: (key: DayKey) => void;
};

const lightBase = cn(
  'absolute top-[2px] bottom-px z-1 rounded-[1px] outline-hidden',
  'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--c)_58%,#fff),var(--c)_70%)]',
  'shadow-[0_0_9px_0_color-mix(in_srgb,var(--c)_62%,transparent)]',
  'transition-[opacity,filter] duration-250 motion-reduce:transition-none',
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-phosphor',
);

/** Un piso: la fecha, el cristal con sus luces y el total del día. */
export const FloorRow = ({
  dayKey,
  label,
  total,
  lights,
  hand,
  finished,
  selected,
  marked = false,
  dim,
  dark,
  size,
  look = 'classic',
  ariaLabel,
  onPick,
}: FloorRowProps): React.JSX.Element => {
  const weekday = dateOfKey(dayKey).getDay();
  const weekend = weekday === 0 || weekday === 6;
  const quiet = look === 'quiet';
  return (
    <>
      <div
        data-floor={dayKey}
        data-selected={selected || undefined}
        data-marked={marked || undefined}
        className={cn(
          towerGridClass,
          'group/floor relative w-full',
          size === 'tab' ? 'h-[19px] min-[1700px]:h-[22px]' : 'h-[27px]',
          dim && 'opacity-45',
          quiet &&
            'cursor-pointer rounded-[2px] has-[[data-floor-button]:focus-visible]:outline-2 has-[[data-floor-button]:focus-visible]:-outline-offset-1 has-[[data-floor-button]:focus-visible]:outline-phosphor has-[[data-floor-button]:focus-visible]:outline-solid',
        )}
        // `quiet`: el botón es la fecha y no queda debajo de las luces (que
        // tapaban su centro); el resto del piso se elige con el ratón aquí. Las
        // luces eligen su piso ellas mismas; el teclado va por el botón.
        onClick={
          quiet
            ? (event) => {
                const target = event.target as Element;
                if (target.closest('[data-floor-button],[data-light],[data-hand]')) return;
                onPick(dayKey);
              }
            : undefined
        }
      >
        <button
          type="button"
          data-floor-button={dayKey}
          aria-label={ariaLabel}
          aria-pressed={selected}
          onClick={() => onPick(dayKey)}
          className={cn(
            'absolute z-1 cursor-pointer rounded-[2px] outline-hidden',
            quiet
              ? 'inset-y-0 left-0 w-(--lw)'
              : 'inset-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-1 focus-visible:outline-phosphor',
          )}
        />
        <span
          className={cn(
            'pointer-events-none relative flex items-center justify-end pr-2.5 text-micro whitespace-nowrap tabular-nums',
            'group-hover/floor:text-bone',
            marked &&
              !quiet &&
              'after:absolute after:top-1/2 after:right-0.5 after:h-[calc(100%-6px)] after:w-[3px] after:-translate-y-1/2 after:rounded-full after:bg-phosphor after:shadow-[0_0_6px_rgb(255_179_71/0.8)]',
            selected
              ? 'font-semibold text-bone'
              : marked
                ? cn('text-phosphor-hi', quiet && 'font-semibold')
                : dark
                  ? 'text-dust/45'
                  : weekend
                    ? 'text-[rgb(217_228_255/0.62)]'
                    : 'text-dust/75',
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            'pointer-events-none relative z-2 border-t-[3px] border-r-10 border-l-10 border-r-(--wall-lo) border-l-(--wall-hi)',
            weekday === 1 ? 'border-t-(--ledge)' : 'border-t-(--slab)',
            'bg-[linear-gradient(180deg,rgb(110_145_210/0.16),rgb(110_145_210/0.03)_58%,transparent),var(--glass)]',
            'after:pointer-events-none after:absolute after:inset-0 after:z-2',
            'after:bg-[linear-gradient(90deg,var(--wall-hi)_0_6px,transparent_6px),linear-gradient(90deg,var(--wall)_0_3px,transparent_3px)]',
            'after:bg-[size:25%_100%,calc(100%/24)_100%] after:bg-[position:-3px_0,-1px_0]',
            'group-hover/floor:brightness-[1.22]',
            selected && 'z-4 outline-[1.5px] outline-offset-1 outline-phosphor outline-solid',
            quiet &&
              marked &&
              !selected &&
              'z-4 outline-2 -outline-offset-1 outline-phosphor-hi outline-solid',
          )}
        >
          {hand && (
            <TooltipTrigger
              handle={lightTipHandle}
              payload={hand}
              delay={120}
              render={
                <span
                  data-hand
                  tabIndex={-1}
                  aria-label={`${hand.title}. ${hand.detail}`}
                  onClick={() => onPick(dayKey)}
                  className="pointer-events-auto absolute top-[3px] bottom-[2px] left-0 z-1 w-3.5 cursor-pointer bg-[repeating-linear-gradient(135deg,rgb(205_214_224/0.6)_0_2px,transparent_2px_5px)] outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor"
                />
              }
            />
          )}
          {lights.map(({ light, color, on, tip }) => {
            const { x, w } = placeOnFloor(light.start, light.end, dateOfKey(dayKey));
            return (
              <TooltipTrigger
                key={light.id}
                handle={lightTipHandle}
                payload={tip}
                delay={120}
                render={
                  <span
                    data-light={light.id}
                    data-game={light.gameId}
                    data-on={on || undefined}
                    data-live={light.live || undefined}
                    tabIndex={-1}
                    aria-label={`${tip.title}. ${tip.detail}`}
                    onClick={() => onPick(dayKey)}
                    className={cn(
                      lightBase,
                      'pointer-events-auto cursor-pointer',
                      light.note &&
                        'before:absolute before:-top-[5px] before:left-0 before:border-[3px] before:border-transparent before:border-t-bone before:border-l-bone',
                      light.pending &&
                        'bg-[repeating-linear-gradient(135deg,#cdd6e0_0_3px,#8f9aa6_3px_6px)] shadow-none',
                      light.live &&
                        'motion-safe:animate-[afterplay-tower-breathe_1.4s_ease-in-out_infinite_alternate]',
                      !on && 'opacity-10 shadow-none saturate-[0.3]',
                    )}
                    style={
                      {
                        left: `${(x * 100).toFixed(3)}%`,
                        width: `max(3px, ${(w * 100).toFixed(3)}%)`,
                        '--c': color,
                      } as React.CSSProperties
                    }
                  />
                }
              />
            );
          })}
          {lights.flatMap(({ light, on }) =>
            light.unlocks.map((unlock, index) => (
              <i
                key={`${light.id}-${index}`}
                aria-hidden
                className={cn(
                  'pointer-events-none absolute top-1/2 z-3 -mt-0.5 -ml-0.5 size-1 rounded-full bg-[#fffbe6] shadow-[0_0_5px_1px_#ffd76a]',
                  !on && 'opacity-10',
                )}
                style={{
                  left: `${(placeOnFloor(unlock, unlock, dateOfKey(dayKey)).x * 100).toFixed(3)}%`,
                }}
              />
            )),
          )}
          {quiet && finished.length > 0 && (
            <i
              aria-hidden
              data-floor-flag={dayKey}
              className="pointer-events-none absolute top-1/2 -right-[9px] z-3 size-0 -translate-y-1/2 border-y-[5px] border-l-[8px] border-y-transparent border-l-st-beaten drop-shadow-[0_0_3px_rgb(0_0_0/0.8)]"
            />
          )}
        </span>
        <span className="pointer-events-none flex min-w-0 items-center pl-3 text-micro whitespace-nowrap text-dust tabular-nums group-hover/floor:text-bone">
          {total}
        </span>
      </div>
      {/* El cartel de un juego terminado ese día cuelga DEBAJO del piso, dentro
        de los muros, y baja de línea si no cabe (SES-H2): encima del cristal
        tapaba las luces y un título largo se salía del edificio. */}
      {!quiet && finished.length > 0 && (
        <div data-floor-finished={dayKey} className={cn(towerGridClass, dim && 'opacity-45')}>
          <p
            className={cn(
              'col-start-2 flex flex-wrap gap-x-3 gap-y-0.5 border-r-10 border-l-10 border-r-(--wall-lo) border-l-(--wall-hi) bg-[rgb(7_11_15/0.86)] px-2 py-0.5 text-micro leading-4 font-semibold [overflow-wrap:anywhere]',
            )}
          >
            {finished.map((entry) => (
              <span key={entry.title} className="min-w-0" style={{ color: entry.color }}>
                Finished {entry.title}
              </span>
            ))}
          </p>
        </div>
      )}
    </>
  );
};

// ── Pisos de lejos: un lienzo, no miles de nodos ─────────────────────────────

export type FarFloor = {
  key: DayKey;
  lights: readonly { start: number; end: number; color: string; on: boolean }[];
};

/** Alto de un piso visto de lejos. */
export const FAR_FLOOR_PX = 6;

/**
 * Los pisos de un mes (o de una temporada) vistos de lejos, finos, pintados en
 * un lienzo: el cristal, los pilares cada seis horas y las luces. Se repinta
 * al cambiar de ancho o de alcance.
 */
export const FarFloors = ({
  floors,
  className,
}: {
  floors: readonly FarFloor[];
  className?: string;
}): React.JSX.Element => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paint = (): void => {
      const width = canvas.clientWidth;
      const height = floors.length * FAR_FLOOR_PX;
      if (width === 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = '#070b0f';
      context.fillRect(0, 0, width, height);
      floors.forEach((floor, row) => {
        const y = row * FAR_FLOOR_PX;
        context.fillStyle = '#141c21';
        context.fillRect(0, y, width, 1);
        const day = dateOfKey(floor.key);
        for (const light of floor.lights) {
          const { x, w } = placeOnFloor(light.start, light.end, day);
          context.globalAlpha = light.on ? 0.92 : 0.1;
          context.fillStyle = light.color;
          context.fillRect(x * width, y + 1, Math.max(2, w * width), FAR_FLOOR_PX - 1);
        }
        context.globalAlpha = 1;
      });
      // Los pilares, cada seis horas, por encima de todo (como en los pisos de cerca).
      context.fillStyle = '#27333a';
      for (let pier = 1; pier < 4; pier++) {
        context.fillRect((pier / 4) * width - 3, 0, 6, height);
      }
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [floors]);

  return (
    <span
      className={cn(
        'block border-r-10 border-l-10 border-r-(--wall-lo) border-l-(--wall-hi) bg-(--glass)',
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className="block w-full"
        style={{ height: floors.length * FAR_FLOOR_PX }}
      />
    </span>
  );
};
