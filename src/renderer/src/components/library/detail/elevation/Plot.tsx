import { cn } from '@/lib/utils';
import { useImageSrc } from '../../../../hooks/useImageSrc';
import { BUILDING_W, Marks, Mural, slabsClass, Street, Ticks } from './drawing';
import type { Neighbour, Plot as PlotModel } from './lot';
import { hrs } from './words';

// EL SOLAR (B3): donde iría el edificio de un juego que aún no has empezado.
// Un contorno a rayas tan alto como sería a tu ritmo, con la carátula apenas
// dentro; a los lados, para dar escala, edificios tuyos de un tamaño parecido,
// cada uno con su carátula de mural, su tejado, su nombre y sus horas bajo la
// calle. Sin tiempos o sin salir: el solar se desvanece hacia arriba y lleva
// un cartel clavado.

const NEIGHBOUR_W = 64;
/** El solar no lleva rótulos a la izquierda (van sobre sus líneas): solo la regla. */
const PLOT_GUTTER = 84;
/** El alto del solar cuando no se sabe cuánto medirá. */
const UNKNOWN_LOT = 210;

const NeighbourBuilding = ({
  neighbour,
  pxPerHour,
  floor,
}: {
  neighbour: Neighbour;
  pxPerHour: number;
  floor: number;
}): React.JSX.Element => {
  const src = useImageSrc(neighbour.coverUrl, 'covers');
  return (
    <div
      data-plot-neighbour={neighbour.gameId}
      className="relative flex-none bg-[#18222a] shadow-[0_0_40px_-14px_rgb(127_159_201/0.5)]"
      style={
        {
          width: NEIGHBOUR_W,
          height: Math.max(4, neighbour.hours * pxPerHour),
          '--floor': `${floor.toFixed(2)}px`,
        } as React.CSSProperties
      }
    >
      <div className="absolute inset-0 overflow-hidden">
        <Mural src={src} className="opacity-70" />
        <i aria-hidden className={slabsClass} />
      </div>
      <i
        aria-hidden
        className="absolute -inset-x-2 -top-[9px] h-[9px] rounded-t-[2px] bg-[#36444d]"
      />
      <p className="absolute top-[calc(100%+20px)] left-1/2 w-28 -translate-x-1/2 text-center text-micro leading-4 text-dust tabular-nums">
        <b className="block font-semibold text-bone [overflow-wrap:anywhere]">{neighbour.title}</b>
        {hrs(neighbour.hours)}
      </p>
    </div>
  );
};

/** El relleno del contorno mientras no se sabe la luz del juego: el fósforo. */
const DEFAULT_FILL = '#ffb347';

export const Plot = ({
  plot,
  coverUrl,
  light = null,
}: {
  plot: PlotModel;
  coverUrl: string | null;
  /** La luz del juego: tiñe el relleno del contorno (sin ella, el ámbar de siempre). */
  light?: string | null;
}): React.JSX.Element => {
  const cover = useImageSrc(coverUrl, 'covers');

  if (plot.kind === 'sign') {
    return (
      <figure data-plot="sign" className="m-0 min-w-0">
        <div className="relative pt-[92px]">
          <div
            className="relative flex h-[300px] items-end justify-center"
            style={{ paddingLeft: PLOT_GUTTER }}
          >
            <div className="relative flex-none" style={{ width: BUILDING_W, height: UNKNOWN_LOT }}>
              <Mural
                src={cover}
                className="opacity-25 [mask-image:linear-gradient(transparent,#000_70%)]"
              />
              <i
                aria-hidden
                className="absolute inset-0 border-2 border-b-0 border-dashed border-bone/50 bg-[linear-gradient(rgb(233_228_216/0.02),rgb(233_228_216/0.07))] [mask-image:linear-gradient(transparent,#000_70%)]"
              />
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
            </div>
            <Street />
          </div>
        </div>
        <figcaption className="mt-[30px] max-w-[74ch] text-small text-dust">
          {plot.caption}
        </figcaption>
      </figure>
    );
  }

  const { scale } = plot;
  const floor = scale.unit * scale.pxPerHour;
  const left = plot.neighbours.filter((n) => n.side === 'left');
  const right = plot.neighbours.filter((n) => n.side === 'right');

  return (
    <figure data-plot="outline" className="m-0 min-w-0">
      <div className="relative min-w-[560px] pt-[92px]">
        {plot.furtherUp && (
          <p data-elevation-above className="absolute top-0 left-0 max-w-60 text-small text-tube">
            {plot.furtherUp}
          </p>
        )}
        <div className="relative" style={{ height: scale.height }}>
          <Ticks ticks={plot.ticks} scale={scale} gutter={PLOT_GUTTER} />
          <Marks marks={plot.marks} width="100%" />
          <div
            className="absolute inset-y-0 right-0 flex items-end justify-center gap-6"
            style={{ left: PLOT_GUTTER }}
          >
            {left.map((neighbour) => (
              <NeighbourBuilding
                key={neighbour.gameId}
                neighbour={neighbour}
                pxPerHour={scale.pxPerHour}
                floor={floor}
              />
            ))}
            <div
              data-plot-lot
              className="relative flex-none"
              style={{ width: BUILDING_W, height: plot.yours * scale.pxPerHour }}
            >
              <Mural src={cover} className="opacity-20" />
              <i
                aria-hidden
                data-plot-light={light ?? undefined}
                className="absolute inset-0 border-2 border-b-0 border-dashed border-phosphor-hi/80 bg-[linear-gradient(color-mix(in_srgb,var(--light)_3%,transparent),color-mix(in_srgb,var(--light)_14%,transparent))]"
                style={{ '--light': light ?? DEFAULT_FILL } as React.CSSProperties}
              />
            </div>
            {right.map((neighbour) => (
              <NeighbourBuilding
                key={neighbour.gameId}
                neighbour={neighbour}
                pxPerHour={scale.pxPerHour}
                floor={floor}
              />
            ))}
          </div>
          <Street />
        </div>
        {/* Sitio para los nombres de los vecinos bajo la calle. */}
        {plot.neighbours.length > 0 && <div aria-hidden className="h-[58px]" />}
      </div>
      <figcaption className="mt-[30px] max-w-[74ch] text-small text-dust">
        {plot.caption}
      </figcaption>
    </figure>
  );
};
