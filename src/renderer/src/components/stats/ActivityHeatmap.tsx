import { cn } from '../../lib/utils';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, DAY_MS, startOfDay, startOfDayMs } from '../../lib/dateMath';
import {
  formatDayMonth,
  formatDuration,
  formatHours,
  formatTime,
  pluralize,
} from '../../lib/format';
import { isMeasuredSession } from '../../../../shared/domain/sessionMeasure';
import { playDayOf, sessionDayMsOf } from '../../../../shared/playDay';
import { useTimeFormat } from '../../hooks/settings';
import { useDayNow } from '../../hooks/useDayNow';
import { chartGroup, chartPaused, useInView } from '../fx/chart';
import { ChartTip, ChartTipBody } from './kit/chartHover';
import { chartTipPosition, pointerIn } from './kit/chartHoverMath';
import { ChartHeading, StatCard } from './StatCard';

type HeatmapSession = {
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  isManual: boolean;
  // Solo lo trae el heatmap global (SessionWithGame) — en el de un juego
  // concreto todas las sesiones son suyas y no hace falta título.
  gameTitle?: string;
};

type ActivityHeatmapProps = {
  sessions: HeatmapSession[];
  title?: string;
  // 'all' = últimas 52 semanas terminando hoy (actividad reciente); un año
  // concreto = ESE año entero (1 ene - 31 dic) — nada de mostrar siempre lo
  // mismo sin importar el filtro.
  year: 'all' | number;
  // Selector de año propio de esta card (Bloque 5F: Activity de un juego
  // individual tiene el suyo, independiente del de toda la página) — hueco
  // opcional en la cabecera, entre el título y la leyenda. Sin esto (Stats
  // global), el año ya lo decide el selector de la página entera.
  yearPicker?: React.ReactNode;
  // Qué cubre la gráfica (solo en Stats global).
  coverage?: string;
};

const ROLLING_WEEKS = 52;
const GAP_PX = 3;
const DAY_LABEL_WIDTH_PX = 26;

// Mismos 5 colores que el prototipo (Backlog.html, heatColor) — del blanco
// casi transparente al verde de acento sólido.
const LEVEL_COLORS = [
  'var(--color-raised)',
  'color-mix(in srgb, var(--color-phosphor) 30%, var(--color-panel))',
  'color-mix(in srgb, var(--color-phosphor) 50%, var(--color-panel))',
  'color-mix(in srgb, var(--color-phosphor) 74%, var(--color-panel))',
  'var(--color-phosphor)',
];

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', ''];

// El encendido: cada celda se enciende en diagonal (semana + día) y un haz
// de fósforo barre la rejilla de izquierda a derecha al mismo paso. Solo
// opacidad en las celdas (371 nodos): nada de filtros ni sombras por celda.
const HEAT_STEP_MS = 12;
// Con un día señalado, el resto se apaga (hoverDim) desde el contenedor.
const heatCellClass = `afterplay-heat-cell rounded-[2px] animate-[afterplay-heat-on_380ms_var(--ease-out)_backwards] transition-opacity duration-150 group-data-[hovering]/heat:opacity-30 motion-reduce:transition-none ${chartPaused}`;
// La ficha: la cabecera habitual y hasta dos sesiones del día debajo.
const TIP_WIDTH = 248;
const TIP_SESSIONS = 2;
const tipHeightFor = (rows: number): number => 80 + (rows > 0 ? 9 + rows * 18 : 0);

// Lunes de la semana de `date` — semanas empiezan en lunes (SPEC: etiquetas
// Mon/Wed/Fri), a diferencia de getDay() de JS que empieza en domingo.
const mondayOf = (date: Date): Date => {
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return startOfDay(addDays(date, diffToMonday));
};

// SPEC Bloque 5C — a diferencia del prototipo (datos de mentira: nivel
// aleatorio 0-4 por celda, y el mismo heatmap sin importar el año), aquí el
// nivel sale de horas REALES jugadas ese día, en relación al día más
// cargado de la ventana visible, y esa ventana cambia de verdad con el año
// elegido.
export const ActivityHeatmap = ({
  sessions,
  title = 'Activity',
  year,
  yearPicker,
  coverage,
}: ActivityHeatmapProps): React.JSX.Element => {
  // El tamaño de celda se calcula del ancho REAL del contenedor, medido con
  // ResizeObserver, y las pistas de la rejilla van en píxeles exactos. Nada
  // de columnas 1fr: una celda con aspect-ratio dentro de una pista 1fr
  // gana un ancho mínimo implícito (le "transfiere" la altura de la fila),
  // la rejilla no puede encoger por debajo de eso, y en ventanas estrechas
  // desbordaba la tarjeta.
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  // El día señalado (el hover común de Stats, kit/chartHover): la celda más
  // cercana al puntero, con su esquina y su nivel en px del contenedor. Las
  // demás se apagan desde el contenedor (data-hovering), sin volver a crear
  // las 371 celdas (ver el comentario de `grid`).
  const [hovered, setHovered] = useState<{
    dayMs: number;
    level: number;
    cellLeft: number;
    cellTop: number;
    gridBottom: number;
  } | null>(null);
  const { data: timeFormat = '24h' } = useTimeFormat();
  // La primera vez que la tarjeta entra en vista (fx/chart); no se repite.
  const { observe, inView } = useInView();
  const measureAndObserve = useCallback(
    (node: HTMLDivElement | null) => {
      containerRef.current = node;
      return observe(node);
    },
    [observe],
  );

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    // Reading clientWidth in a layout effect forced the entire statistics page
    // to lay out synchronously. Use the size already computed by the observer.
    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // «Hoy» cambia a las 06:00 con la pantalla abierta (REL-H2).
  const dayNow = useDayNow('play');
  const { cells, monthLabels, weeks, sessionsByDay, secondsByDay } = useMemo(() => {
    // «Hoy» y el día de cada sesión van por el día de juego (de 06:00 a 06:00,
    // `shared/playDay`), la misma regla que Sessions.
    const today = playDayOf(dayNow);

    let rangeStart: Date;
    let rangeEnd: Date;
    if (year === 'all') {
      rangeEnd = today;
      rangeStart = mondayOf(addDays(today, -(ROLLING_WEEKS - 1) * 7));
    } else {
      // El año ENTERO aunque sea el actual y esté a medias — así el año en
      // curso tiene las mismas ~52-53 columnas que uno pasado (o que "All
      // Time") y las celdas salen del mismo tamaño en todas las vistas. Los
      // días que aún no han llegado simplemente quedan a nivel 0.
      rangeStart = mondayOf(new Date(year, 0, 1));
      rangeEnd = startOfDay(new Date(year, 11, 31));
    }

    // Días INCLUSIVOS del rango → semanas justas. (Redondeo porque un rango
    // que cruza un cambio de hora no es un múltiplo exacto de 24h.)
    const daysInclusive = Math.round((startOfDayMs(rangeEnd) - rangeStart.getTime()) / DAY_MS) + 1;
    const weeks = Math.max(1, Math.ceil(daysInclusive / 7));

    // Los días que de verdad se PINTAN, y el único filtro de los mapas de
    // abajo. Alinear el 1 de enero a lunes puede arrastrar hasta 6 días del
    // diciembre anterior, y el año en curso trae además días futuros: esas
    // celdas salen forzadas a nivel 0 y NO se les cablea onMouseEnter, así
    // que ni mandan en la escala de color ni pueden abrir tooltip. Acumular
    // sus segundos era dato muerto que solo servía para envenenar maxSeconds:
    // con una maratón de Nochevieja de 10h fijándolo, el día más cargado del
    // año elegido se quedaba en nivel 2 y ninguna celda llegaba nunca al
    // verde sólido, mientras la leyenda seguía anunciando los cinco niveles.
    // SPEC 8.3: el nivel es relativo al día más cargado de la ventana VISIBLE.
    const lastPaintedMs = Math.min(rangeEnd.getTime(), today.getTime());
    const isPainted = (dayMs: number): boolean =>
      dayMs >= rangeStart.getTime() &&
      dayMs <= lastPaintedMs &&
      (year === 'all' || new Date(dayMs).getFullYear() === year);

    const secondsByDay = new Map<number, number>();
    // Para el tooltip: las sesiones de cada día (aquí también las aún
    // abiertas — el nivel de color solo cuenta las cerradas, pero al pasar
    // el ratón tiene sentido ver la que está en marcha).
    const sessionsByDay = new Map<number, HeatmapSession[]>();
    for (const session of sessions) {
      if (!isMeasuredSession(session)) continue;
      const dayMs = sessionDayMsOf(session);
      if (!isPainted(dayMs)) continue;
      const daySessions = sessionsByDay.get(dayMs) ?? [];
      daySessions.push(session);
      sessionsByDay.set(dayMs, daySessions);
      if (session.endedAt === null) continue;
      secondsByDay.set(dayMs, (secondsByDay.get(dayMs) ?? 0) + (session.durationSec ?? 0));
    }
    for (const daySessions of sessionsByDay.values()) {
      daySessions.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    }

    const maxSeconds = Math.max(0, ...secondsByDay.values());

    const levelFor = (seconds: number): number => {
      if (seconds <= 0 || maxSeconds <= 0) return 0;
      const frac = seconds / maxSeconds;
      if (frac <= 0.25) return 1;
      if (frac <= 0.5) return 2;
      if (frac <= 0.75) return 3;
      return 4;
    };

    // Columna-mayor (semana a semana), 7 filas por columna — mismo orden que
    // el `grid-auto-flow:column` del prototipo.
    const cells: { level: number; dayMs: number; inRange: boolean }[] = [];
    const monthLabels: string[] = [];
    let previousMonth = -1;

    for (let week = 0; week < weeks; week++) {
      const weekStart = addDays(rangeStart, week * 7);
      const month = weekStart.getMonth();
      // La semana 0 puede ser un resto de un puñado de días del año/mes
      // ANTERIOR (alinear a lunes el 1 de enero puede caer a mitad de
      // semana, tirando para atrás hasta un lunes de diciembre) — un rótulo
      // para esa semana suelta no cabe al lado del siguiente mes real y se
      // solapan los dos textos, así que esa primera semana no lleva rótulo
      // si de verdad es solo un resto de fuera del año pedido.
      const isLeadingSpillover = week === 0 && year !== 'all' && weekStart.getFullYear() !== year;
      monthLabels.push(
        !isLeadingSpillover && month !== previousMonth
          ? weekStart.toLocaleDateString('en-US', { month: 'short' })
          : '',
      );
      previousMonth = month;

      for (let day = 0; day < 7; day++) {
        const dayDate = addDays(weekStart, day);
        const dayMs = dayDate.getTime();
        // Fuera del rango real (el futuro del año en curso, o el resto de
        // diciembre anterior que se cuela al alinear a lunes): nivel 0 a la
        // fuerza — se pinta igual de tenue que un día sin jugar, para que
        // la rejilla siempre se vea completa, pero nunca con datos que no
        // son de este año. Es el MISMO predicado con el que se llenaron
        // secondsByDay/sessionsByDay: ni la escala de color ni el tooltip
        // pueden salir de días que esta rejilla no pinta.
        const inRange = isPainted(dayMs);
        cells.push({ level: inRange ? levelFor(secondsByDay.get(dayMs) ?? 0) : 0, dayMs, inRange });
      }
    }

    return { cells, monthLabels, weeks, sessionsByDay, secondsByDay };
  }, [sessions, year, dayNow]);

  // Celda cuadrada que hace que la rejilla mida EXACTAMENTE el ancho del
  // contenedor: columnas = etiqueta de días + `weeks` semanas, con un hueco
  // de GAP_PX delante de cada semana.
  const cellPx =
    containerWidth > 0
      ? Math.max(4, (containerWidth - DAY_LABEL_WIDTH_PX - weeks * GAP_PX) / weeks)
      : 0;

  // La celda más cercana al puntero, sacada de la geometría de la rejilla
  // (la primera celda y el paso), sin un manejador por celda: así no hay
  // parpadeo al cruzar el hueco de 3 px entre dos días. Solo días reales del
  // rango: el futuro y los restos de diciembre anterior no cuentan nada.
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const container = event.currentTarget;
    const first = container.querySelector('.afterplay-heat-cell');
    if (!first || cellPx <= 0) return;
    const box = container.getBoundingClientRect();
    const firstBox = first.getBoundingClientRect();
    const left = firstBox.left - box.left;
    const top = firstBox.top - box.top;
    const step = cellPx + GAP_PX;
    const pointer = pointerIn(event);
    const column = Math.floor((pointer.x - left + GAP_PX / 2) / step);
    const row = Math.floor((pointer.y - top + GAP_PX / 2) / step);
    const cell =
      column >= 0 && column < weeks && row >= 0 && row < 7 ? cells[column * 7 + row] : undefined;
    if (!cell?.inRange) {
      setHovered(null);
      return;
    }
    setHovered((current) =>
      current?.dayMs === cell.dayMs
        ? current
        : {
            dayMs: cell.dayMs,
            level: cell.level,
            cellLeft: left + column * step,
            cellTop: top + row * step,
            gridBottom: top + 7 * step - GAP_PX,
          },
    );
  };

  // La rejilla, FUERA del JSX de abajo y sin mirar `hovered` ni una vez.
  //
  // Esta separación es la optimización, no el orden: el compilador de React
  // memoiza por expresión, así que con el `boxShadow` del resalte leyendo
  // `hovered` dentro del map, las 371 celdas eran parte del mismo bloque
  // cacheado que el tooltip — y CADA celda por la que pasaba el ratón volvía
  // a crear las 371 (con sus 742 manejadores) para cambiar el aro de una. Son
  // 0,6 ms de puro createElement por celda medidos en la biblioteca real (24
  // ms en un barrido de 40 celdas), más la reconciliación de 371 nodos que
  // React hace encima. Ahora el resalte es UN div superpuesto y las celdas
  // solo se construyen cuando cambian de verdad los datos o el tamaño.
  //
  // La fila de meses sale por el mismo motivo: son otros 53 nodos que no
  // tienen nada que ver con el ratón.
  const monthRow =
    cellPx > 0 ? (
      <div
        className="mb-1.5 grid text-micro whitespace-nowrap text-dust"
        style={{
          gridTemplateColumns: `${DAY_LABEL_WIDTH_PX}px repeat(${weeks}, ${cellPx}px)`,
          columnGap: GAP_PX,
          height: 14,
        }}
      >
        <span style={{ minWidth: 0 }} />
        {monthLabels.map((label, index) => (
          <span key={index} style={{ minWidth: 0, overflow: 'visible' }}>
            {label}
          </span>
        ))}
      </div>
    ) : null;

  const grid =
    cellPx > 0 ? (
      <div
        className="grid grid-flow-col"
        style={{
          gridTemplateColumns: `${DAY_LABEL_WIDTH_PX}px repeat(${weeks}, ${cellPx}px)`,
          gridTemplateRows: `repeat(7, ${cellPx}px)`,
          gap: GAP_PX,
        }}
      >
        {DAY_LABELS.map((label, index) => (
          <span
            key={`day-${index}`}
            className="flex items-center text-micro leading-none text-dust"
          >
            {label}
          </span>
        ))}
        {cells.map((cell, index) => (
          <div
            key={cell.dayMs}
            className={heatCellClass}
            style={{
              background: LEVEL_COLORS[cell.level],
              animationDelay: `${(Math.floor(index / 7) + (index % 7)) * HEAT_STEP_MS}ms`,
            }}
          />
        ))}
      </div>
    ) : null;

  return (
    <StatCard>
      <ChartHeading
        className="mb-4"
        // STA-H9: con «All time» el mapa pinta las últimas 52 semanas, no toda
        // la historia: el título lo dice, como «Hours per month, last 12 months».
        title={year === 'all' ? `${title}, last 52 weeks` : title}
        coverage={coverage}
        right={
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-micro text-dust">
              Less
              {LEVEL_COLORS.map((color) => (
                <span key={color} className="size-3 rounded-[2px]" style={{ background: color }} />
              ))}
              More
            </div>
            {yearPicker}
          </div>
        }
      />

      <div
        ref={measureAndObserve}
        data-inview={inView || undefined}
        data-hovering={hovered ? '' : undefined}
        className={cn('group/heat relative', chartGroup)}
        onMouseMove={pick}
        onMouseLeave={() => setHovered(null)}
      >
        {cellPx > 0 && (
          <>
            {/* El barrido del encendido: una banda de luz que cruza la
                rejilla al paso de la diagonal y se apaga. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 z-1 overflow-hidden motion-reduce:hidden"
            >
              <span
                className={cn(
                  'absolute inset-y-0 left-0 block w-[8%] mix-blend-screen',
                  'bg-[linear-gradient(90deg,transparent,rgb(255_179_71/0.16)_55%,rgb(255_226_180/0.32)_82%,transparent)]',
                  'animate-[afterplay-heat-sweep_820ms_linear_both]',
                  chartPaused,
                )}
              />
            </span>
            {/* Fila de meses — mismas columnas de semana que la rejilla de
                abajo, con un hueco al principio del ancho de la columna de
                días. */}
            {monthRow}

            {/* Rejilla ÚNICA (columna de días + celdas) — al compartir el
                mismo grid, las filas se alinean solas entre las dos partes;
                con dos contenedores separados (flex aparte para los días) se
                desincronizaban fila a fila según avanzaba hacia abajo. */}
            {grid}

            {/* La celda señalada, superpuesta en vez de dentro de la celda
                (sin meter `hovered` en el bloque de las 371 celdas, ver
                `grid` arriba): su color a plena luz, con aro de fósforo,
                sobre las demás apagadas. */}
            {hovered && (
              <div
                aria-hidden
                className="pointer-events-none absolute rounded-[2px]"
                style={{
                  left: hovered.cellLeft,
                  top: hovered.cellTop,
                  width: cellPx,
                  height: cellPx,
                  background: LEVEL_COLORS[hovered.level],
                  boxShadow: '0 0 0 2px var(--color-phosphor), 0 0 8px var(--color-phosphor)',
                }}
              />
            )}

            {hovered &&
              (() => {
                const daySessions = sessionsByDay.get(hovered.dayMs) ?? [];
                const totalSeconds = secondsByDay.get(hovered.dayMs) ?? 0;
                const shown = daySessions.slice(0, TIP_SESSIONS);
                const hiddenCount = daySessions.length - shown.length;
                const height = tipHeightFor(shown.length);
                const position = chartTipPosition(
                  hovered.cellLeft + cellPx / 2,
                  hovered.cellTop + cellPx / 2,
                  { left: 0, right: containerWidth, top: 0, bottom: hovered.gridBottom },
                  { width: TIP_WIDTH, height },
                );
                // «Mon 17 Apr»: el día de la semana importa en un mapa de
                // semanas; la fecha, la de la casa (shared/format.ts).
                const hoveredDay = new Date(hovered.dayMs);
                const dateLabel = `${hoveredDay.toLocaleDateString('en-GB', { weekday: 'short' })} ${formatDayMonth(hoveredDay)}`;
                return (
                  <ChartTip
                    left={position.left}
                    top={position.top}
                    width={TIP_WIDTH}
                    minHeight={height}
                    className="flex-col items-stretch justify-center gap-2"
                  >
                    <div className="flex items-center gap-3">
                      <ChartTipBody
                        title={dateLabel}
                        value={totalSeconds > 0 ? formatHours(totalSeconds / 3600) : '0h'}
                        detail={
                          daySessions.length === 0
                            ? 'No sessions'
                            : hiddenCount > 0
                              ? `${pluralize(daySessions.length, 'session')}, the first ${shown.length}:`
                              : pluralize(daySessions.length, 'session')
                        }
                      />
                    </div>
                    {shown.length > 0 && (
                      <div className="flex flex-col gap-0.5 border-t border-line pt-2">
                        {shown.map((session, index) => (
                          <div key={index} className="flex h-4 items-center gap-1.75 text-micro">
                            <span className="h-1.5 w-1.5 flex-none rounded-full bg-phosphor" />
                            <span className="flex-none text-dust tabular-nums">
                              {formatTime(session.startedAt, timeFormat)}
                            </span>
                            <span className="flex-none font-semibold text-bone tabular-nums">
                              {session.endedAt === null ? (
                                <span className="text-phosphor">live</span>
                              ) : (
                                formatDuration(session.durationSec ?? 0)
                              )}
                            </span>
                            {session.gameTitle && (
                              <span className="truncate text-dust">{session.gameTitle}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </ChartTip>
                );
              })()}
          </>
        )}
      </div>
    </StatCard>
  );
};
