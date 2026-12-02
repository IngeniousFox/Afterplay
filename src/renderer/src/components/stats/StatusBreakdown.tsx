import { Info } from 'lucide-react';
import { useState } from 'react';
import type { GameListItem, StateEvent, StateEventSummary } from '../../../../shared/types';
import { STATE_TO_STATUS_KEY, STATUS_META, type StatusKey } from '../../lib/gameStatus';
import { pluralize } from '../../lib/format';
import { eventInPeriod } from '../../../../shared/domain/statsTotals';
import { cn } from '../../lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { ChartTip, ChartTipBody } from './kit/chartHover';
import { chartTipPosition, hoverDim, nearestIndex } from './kit/chartHoverMath';
import { ChartHeading, StatCard } from './StatCard';
import { StatCardEmpty } from './StatCardEmpty';

type StatusBreakdownProps =
  | { mode: 'all-time'; games: GameListItem[] }
  | { mode: 'year'; stateEvents: StateEventSummary[]; year: number };

// SPEC sección 8 — "All Time" es una FOTO (estado actual de cada juego);
// un año concreto son TRANSICIONES (cuántas veces se pasó a ese estado ese
// año) — dos preguntas distintas, por eso cambia hasta el título de la
// card. Unplayed no tiene transición (nunca hay un stateEvent "unplayed"),
// así que solo aparece en el modo All Time, nunca por año.
// Resting (an endless game set down) is a status too: without its row the
// breakdown added up to one game less than the library (candidate C.6: 28 of 29).
const ALL_TIME_KEYS: StatusKey[] = [
  'unplayed',
  'playing',
  'beaten',
  'on_hold',
  'resting',
  'dropped',
];

const YEAR_ENTRIES: { type: StateEvent['type']; label: string }[] = [
  { type: 'started', label: 'Started' },
  { type: 'completed', label: 'Beaten' },
  { type: 'dropped', label: 'Dropped' },
  { type: 'on_hold', label: 'Put on Hold' },
];

export const StatusBreakdown = (props: StatusBreakdownProps): React.JSX.Element => {
  // Fila (y tramo de la barra apilada) bajo el ratón — el hover se sincroniza
  // en los dos sentidos: pasar por un tramo resalta su fila y viceversa.
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  // Dónde va la ficha cuando se señala la barra (las filas ya dicen su cifra).
  const [tipAt, setTipAt] = useState<{
    key: string;
    x: number;
    width: number;
    height: number;
  } | null>(null);

  const bars =
    props.mode === 'all-time'
      ? ALL_TIME_KEYS.map((key) => ({
          key: key as string,
          label: STATUS_META[key].label,
          meta: STATUS_META[key],
          count: props.games.filter(
            (game) =>
              (game.currentState === null ? 'unplayed' : STATE_TO_STATUS_KEY[game.currentState]) ===
              key,
          ).length,
        }))
      : YEAR_ENTRIES.map(({ type, label }) => {
          const statusKey = STATE_TO_STATUS_KEY[type];
          return {
            key: type as string,
            label,
            meta: STATUS_META[statusKey],
            // The header's rule (`eventInPeriod`): a change with no said date
            // (`unknown`) is in no year (candidate C.6: «Beaten 4» against
            // «Games finished 3» in 2025).
            count: props.stateEvents.filter(
              (event) => event.type === type && eventInPeriod(event, props.year),
            ).length,
          };
        });

  const total = bars.reduce((sum, bar) => sum + bar.count, 0);
  const tipBar = tipAt ? bars.find((bar) => bar.key === tipAt.key) : undefined;
  const unit = props.mode === 'all-time' ? 'game' : 'change';

  // El hover común de Stats (kit/chartHover) en la barra apilada: el tramo
  // bajo el puntero (o el más cercano) se señala y su dato va en una ficha.
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const strip = event.currentTarget;
    const area = strip.parentElement?.getBoundingClientRect();
    if (!area) return;
    const segments = [...strip.querySelectorAll<HTMLElement>('[data-status-segment]')];
    const centers = segments.map((segment) => {
      const rect = segment.getBoundingClientRect();
      return rect.left - area.left + rect.width / 2;
    });
    const index = nearestIndex(centers, event.clientX - area.left);
    const key = index === null ? null : (segments[index]?.dataset.statusSegment ?? null);
    setHoveredKey(key);
    setTipAt(
      key === null || index === null
        ? null
        : { key, x: centers[index] ?? 0, width: area.width, height: area.height },
    );
  };
  const clear = (): void => {
    setHoveredKey(null);
    setTipAt(null);
  };

  return (
    <StatCard className="flex h-full flex-col">
      <ChartHeading
        title={
          <span className="inline-flex items-center gap-1.5">
            {props.mode === 'all-time' ? 'Status breakdown' : 'Status changes'}
            <Tooltip>
              <TooltipTrigger aria-label="About this card">
                <Info size={13} className="text-dust" />
              </TooltipTrigger>
              <TooltipContent>
                {props.mode === 'all-time'
                  ? "Snapshot of every game's current status right now: one game, one bar, always."
                  : `How many times each status was reached in ${props.year}. A game replayed and beaten twice that year counts twice: these are transitions, not how many games are in that status now.`}
              </TooltipContent>
            </Tooltip>
          </span>
        }
        // Fijo: si cambiara al señalar, la cabecera cambiaría de ancho (y de
        // alto al partirse) y movería la gráfica. El detalle va en la ficha.
        right={total > 0 && pluralize(total, unit)}
      />

      {total === 0 ? (
        <div className="mt-4">
          <StatCardEmpty>Nothing here yet.</StatCardEmpty>
        </div>
      ) : (
        <div className="relative">
          {/* Barra apilada de proporciones: el reparto entero de un vistazo,
              cada tramo con el color de su estado. Los estados a cero no
              pintan tramo. */}
          <div
            className="afterplay-status-strip mt-4 mb-2 flex h-5 gap-0.5 overflow-hidden rounded-[2px]"
            onMouseMove={pick}
            onMouseLeave={clear}
          >
            {bars
              .filter((bar) => bar.count > 0)
              .map((bar) => (
                <div
                  key={bar.key}
                  data-status-segment={bar.key}
                  className={cn(
                    'transition-[width,opacity,box-shadow] duration-500 motion-reduce:transition-none',
                    hoveredKey !== null &&
                      (hoveredKey === bar.key
                        ? 'shadow-[inset_0_0_0_1.5px_var(--color-phosphor)]'
                        : hoverDim),
                  )}
                  style={{
                    width: `${(bar.count / total) * 100}%`,
                    background: bar.meta.color,
                  }}
                />
              ))}
          </div>

          {/* Las filas van pegadas a la barra: si la compañera de fila es más alta,
              el aire queda abajo, con la nota, y no entre la barra y su leyenda. */}
          <div className="flex flex-col">
            {bars.map((bar) => {
              const isDimmed = hoveredKey !== null && hoveredKey !== bar.key;
              return (
                <div
                  key={bar.key}
                  onMouseEnter={() => setHoveredKey(bar.key)}
                  onMouseLeave={clear}
                  className={cn(
                    'grid grid-cols-[10px_minmax(0,1fr)_auto_40px] items-center gap-3 border-b border-line py-2 last:border-b-0',
                    'rounded-sm transition-[opacity,background-color] duration-150 hover:bg-raised motion-reduce:transition-none',
                    isDimmed && hoverDim,
                  )}
                  style={{ opacity: isDimmed ? undefined : bar.count === 0 ? 0.5 : undefined }}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{
                      background: bar.meta.color,
                      boxShadow: bar.count > 0 ? `0 0 6px ${bar.meta.color}99` : undefined,
                    }}
                  />
                  <span className="truncate text-body text-bone">{bar.label}</span>
                  <span className="font-display text-[24px] leading-none font-bold text-bone tabular-nums">
                    {bar.count}
                  </span>
                  <span className="text-right text-micro text-dust tabular-nums">
                    {Math.round((bar.count / total) * 100)}%
                  </span>
                </div>
              );
            })}
          </div>
          {tipAt && tipBar && (
            <ChartTip
              {...chartTipPosition(tipAt.x, 26, {
                left: 0,
                right: tipAt.width,
                top: 0,
                bottom: tipAt.height,
              })}
            >
              <ChartTipBody
                title={tipBar.label}
                value={tipBar.count}
                unit={tipBar.count === 1 ? ` ${unit}` : ` ${unit}s`}
                detail={`${Math.round((tipBar.count / total) * 100)}% of ${pluralize(total, unit)}`}
              />
            </ChartTip>
          )}
        </div>
      )}
      {total > 0 && (
        <p className="mt-auto pt-3 text-small text-dust">
          {props.mode === 'all-time'
            ? 'Pick a year and this counts transitions instead: started, beaten, dropped, put on hold.'
            : `Transitions reached in ${props.year}, not games: a game finished twice that year counts twice.`}
        </p>
      )}
    </StatCard>
  );
};
