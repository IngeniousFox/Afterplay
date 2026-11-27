import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import { focusRing, focusRingInset } from '../../shell/controls';
import type { LegendGame, UsualWeek } from './towerModel';
import { moreGames, weekSentence, type SaysRow } from './towerSays';
import { scaleLabel, shortDuration } from './towerWords';

// LO QUE VA AL LADO DEL EDIFICIO: lo que dicen las luces (cada frase lleva a su
// piso), una semana de costumbre (siete pisos finos por 24 bahías) y qué juego
// es cada luz (elegir uno deja encendidas solo las suyas).

/** El título de cada bloque del lado. */
export const sideTitleClass =
  'mb-2.5 text-[14px] leading-tight font-semibold text-[rgb(217_228_255/0.78)]';

const sayRowClass =
  'grid min-h-9 w-full grid-cols-[minmax(0,118px)_minmax(0,1fr)] content-center items-baseline gap-3 py-0.5 text-left text-[14.5px] leading-5';

export const LightsSay = ({
  title,
  rows,
  onGo,
  onOnly,
}: {
  title: string;
  rows: readonly SaysRow[];
  onGo: (key: string) => void;
  onOnly?: (gameId: string) => void;
}): React.JSX.Element | null => {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className={sideTitleClass}>{title}</h3>
      <ul className="flex flex-col">
        {rows.map((row) => {
          const action = row.go
            ? () => onGo(row.go as string)
            : row.only && onOnly
              ? () => onOnly(row.only as string)
              : null;
          const content = (
            <>
              <span className="text-[13px] text-dust">{row.label}</span>
              <span className="text-bone group-hover/say:text-phosphor-hi">{row.value}</span>
            </>
          );
          return (
            <li key={row.label}>
              {action ? (
                <button
                  type="button"
                  data-say={row.label}
                  onClick={action}
                  className={cn(
                    sayRowClass,
                    'group/say min-h-9 cursor-pointer rounded-xs',
                    focusRing,
                  )}
                >
                  {content}
                </button>
              ) : (
                <p data-say={row.label} className={sayRowClass}>
                  {content}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/** Una semana de costumbre: siete pisos finos, cada bahía encendida por lo que sueles jugar a esa hora. */
export const UsualWeekView = ({
  week,
  timeFormat,
}: {
  week: UsualWeek;
  timeFormat: TimeFormat;
}): React.JSX.Element => {
  const top = Math.max(1, ...week.grid.flat());
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <section aria-label="A usual week">
      <h3 className={sideTitleClass}>A usual week</h3>
      <div role="img" aria-label={weekSentence(week)} className="flex flex-col">
        {week.grid.map((cells, row) => (
          <div
            key={names[row]}
            className="grid h-[15px] grid-cols-[34px_minmax(0,1fr)] items-stretch"
          >
            <span aria-hidden className="text-micro leading-[15px] text-dust">
              {names[row]}
            </span>
            <span className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5 border-t border-t-(--slab) bg-(--glass) pt-0.5">
              {cells.map((value, bay) => (
                <i
                  key={bay}
                  className="bg-phosphor"
                  style={{ opacity: value ? 0.12 + 0.88 * Math.sqrt(value / top) : 0 }}
                />
              ))}
            </span>
          </div>
        ))}
        <div aria-hidden className="mt-1 grid grid-cols-[34px_minmax(0,1fr)]">
          <ol className="relative col-start-2 h-4">
            {[6, 12, 18, 0].map((hour, index) => (
              <li
                key={hour}
                className={cn('absolute text-micro text-dust', index > 0 && '-translate-x-1/2')}
                style={{ left: `${index * 25}%` }}
              >
                {scaleLabel(hour, timeFormat)}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="mt-2 text-[13.5px] text-dust">{weekSentence(week)}</p>
    </section>
  );
};

/** Cuántos juegos enseña la leyenda antes de «And 13 more games». */
export const LEGEND_SHOWN = 9;

export const LightLegend = ({
  games,
  only,
  titleOf,
  colorOf,
  onOnly,
  onOpen,
}: {
  games: readonly LegendGame[];
  only: string | null;
  titleOf: (gameId: string) => string;
  colorOf: (gameId: string) => string;
  onOnly: (gameId: string | null) => void;
  onOpen: (gameId: string) => void;
}): React.JSX.Element | null => {
  const [all, setAll] = useState(false);
  if (games.length === 0) return null;
  const onlyIndex = only ? games.findIndex((game) => game.gameId === only) : -1;
  const shown = all || onlyIndex >= LEGEND_SHOWN ? games : games.slice(0, LEGEND_SHOWN);
  return (
    <section aria-label="Which game is which light">
      <h3 className={sideTitleClass}>Which game is which light</h3>
      <ol className="flex flex-col">
        {shown.map((game) => {
          const picked = only === game.gameId;
          const title = titleOf(game.gameId);
          return (
            <li
              key={game.gameId}
              className={cn('flex items-center gap-1 rounded-md', picked && 'bg-phosphor/10')}
            >
              <button
                type="button"
                aria-pressed={picked}
                data-legend={game.gameId}
                onClick={() => onOnly(picked ? null : game.gameId)}
                className={cn(
                  'grid min-h-9 min-w-0 flex-1 cursor-pointer grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md px-2 py-[5px] text-left text-[14.5px] leading-[19px] text-bone hover:bg-bone/4',
                  focusRingInset,
                )}
              >
                <span
                  aria-hidden
                  className="size-3 rounded-[2px] bg-(--c) shadow-[0_0_8px_color-mix(in_srgb,var(--c)_60%,transparent)]"
                  style={{ '--c': colorOf(game.gameId) } as React.CSSProperties}
                />
                <span className="min-w-0">{title}</span>
                <span className="text-[13px] whitespace-nowrap text-dust tabular-nums">
                  {shortDuration(game.seconds)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpen(game.gameId)}
                aria-label={`Open ${title}`}
                className={cn(
                  'h-9 flex-none cursor-pointer rounded-sm px-2.5 text-[13px] text-dust hover:text-bone',
                  focusRingInset,
                )}
              >
                Open
              </button>
            </li>
          );
        })}
      </ol>
      {games.length > LEGEND_SHOWN && onlyIndex < LEGEND_SHOWN && (
        <button
          type="button"
          onClick={() => setAll((value) => !value)}
          className={cn(
            'mx-2 mt-2 min-h-9 cursor-pointer rounded-xs text-[13.5px] text-dust underline underline-offset-3 hover:text-bone',
            focusRing,
          )}
        >
          {all ? 'Show fewer' : moreGames(games, LEGEND_SHOWN)}
        </button>
      )}
    </section>
  );
};
