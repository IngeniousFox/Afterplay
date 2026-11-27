import { cn } from '@/lib/utils';
import type { PlacedMark, Scale } from './scale';
import { markText } from './scale';

// LAS PIEZAS COMUNES DEL DIBUJO: el edificio de un juego que tienes y el solar
// de uno del Plan comparten la calle, la regla de horas de la izquierda, las
// líneas a rayas de cuánto tarda la gente y la medida del ancho. Los colores
// de la calle y los muros son los de la ciudad de Home (cornisa #36444d, muro
// bajo #172024); el de cada edificio llega como `--light`.

/** El margen izquierdo (regla y rótulos de las líneas) y el ancho del edificio. */
export const GUTTER = 168;
export const BUILDING_W = 176;
/** Donde empiezan los rótulos de lo que pasó. */
export const LABELS_X = GUTTER + BUILDING_W + 48;
/** Sitio sobre el dibujo para la grúa, la bandera y «Further up». */
export const SKY_ROOM = 92;
/** La luz por defecto de un edificio (Part C la tiñe con el color del juego). */
export const DEFAULT_LIGHT = '#7f9fc9';

export const Street = (): React.JSX.Element => (
  <i
    aria-hidden
    className="pointer-events-none absolute inset-x-0 -bottom-[11px] h-[11px] rounded-[2px] bg-[linear-gradient(#36444d,#172024)] shadow-[0_14px_30px_-12px_rgb(0_0_0/0.9)]"
  />
);

export const Ticks = ({
  ticks,
  scale,
  gutter = GUTTER,
}: {
  ticks: readonly number[];
  scale: Scale;
  /** Ancho del margen izquierdo: la regla se alinea a su derecha. */
  gutter?: number;
}): React.JSX.Element => (
  <>
    {ticks.map((hours) => (
      <span
        key={hours}
        aria-hidden
        className="absolute left-0 -mb-[9px] text-right text-micro leading-[18px] text-dust tabular-nums after:absolute after:top-[9px] after:-right-[10px] after:w-1.5 after:border-t after:border-bone/30"
        style={{ bottom: hours * scale.pxPerHour, width: gutter - 14 }}
      >
        {hours} h
      </span>
    ))}
  </>
);

/** Las líneas de cuánto tarda la gente (y la tuya, en fósforo). */
export const Marks = ({
  marks,
  width,
}: {
  marks: readonly PlacedMark[];
  /** Hasta dónde llega la línea: hasta el edificio, o de lado a lado en el solar. */
  width: number | '100%';
}): React.JSX.Element => (
  <>
    {marks.map((mark) => (
      <span key={mark.key} data-elevation-mark={mark.key} className="contents">
        <i
          aria-hidden
          className={cn(
            'pointer-events-none absolute left-0 z-[2] border-b border-dashed',
            mark.you ? 'border-phosphor/75' : 'border-tube/60',
          )}
          style={{ bottom: mark.y, width }}
        />
        <span
          className={cn(
            'pointer-events-none absolute left-0 z-[2] text-small leading-[17px] whitespace-nowrap',
            mark.you ? 'text-phosphor-hi' : 'text-tube',
          )}
          style={{ bottom: mark.labelY + 3 }}
        >
          {markText(mark)}
        </span>
      </span>
    ))}
  </>
);

/** El mural: la carátula pintada en el muro, bajo las plantas. */
export const Mural = ({
  src,
  className,
}: {
  src: string | null;
  className?: string;
}): React.JSX.Element | null =>
  src ? (
    <img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      className={cn('pointer-events-none absolute inset-0 size-full object-cover', className)}
    />
  ) : null;

/** Las plantas: una línea por planta, los pilares a los lados y la sombra de abajo. */
export const slabsClass =
  'pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(7_11_15/0.62)_0_2px,transparent_2px_var(--floor)),linear-gradient(90deg,rgb(7_11_15/0.5)_0_7px,transparent_7px_calc(100%-7px),rgb(7_11_15/0.68)_calc(100%-7px)),linear-gradient(180deg,rgb(9_15_29/0.06),rgb(9_15_29/0.46))]';
