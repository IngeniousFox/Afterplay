import { useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import { focusRing, focusRingInset } from '../../shell/controls';
import { Figure } from '../Figure';
import type { LegendGame, TowerFacts, UsualWeek } from './towerModel';
import { moreGames, weekSentence } from './towerSays';
import { hourOf, hoursFigure, scaleLabel, shortDuration } from './towerWords';

// LOS NÚMEROS AL LADO DEL EDIFICIO (lo que daban las tarjetas de antes),
// compactos pero dibujados: qué jugaste más (barras con su parte, que son
// también la leyenda de colores y filtran), cuándo juegas (la semana de
// costumbre con el total de cada día), cuánto te sientas (media y mediana como
// cifras y el histograma de duraciones).

export const railTitleClass =
  'mb-3 text-[14px] leading-tight font-semibold text-[rgb(217_228_255/0.78)]';

/** Cuántos juegos enseña «Most played» antes de «And N more games»: nueve en la columna, cinco en la banda. */
export const MOST_PLAYED_SHOWN = 9;
const MOST_PLAYED_BAND = 5;

const WIDE = '(min-width: 1700px)';
const subscribeWide = (onChange: () => void): (() => void) => {
  const query = globalThis.matchMedia?.(WIDE);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
};
const isWide = (): boolean => globalThis.matchMedia?.(WIDE).matches ?? true;

export const MostPlayed = ({
  games,
  total,
  only,
  titleOf,
  colorOf,
  onOnly,
  onOpen,
}: {
  games: readonly LegendGame[];
  /** Los segundos de todo el alcance: la parte de cada juego. */
  total: number;
  only: string | null;
  titleOf: (gameId: string) => string;
  colorOf: (gameId: string) => string;
  onOnly: (gameId: string | null) => void;
  onOpen: (gameId: string) => void;
}): React.JSX.Element | null => {
  const [all, setAll] = useState(false);
  const limit = useSyncExternalStore(subscribeWide, isWide) ? MOST_PLAYED_SHOWN : MOST_PLAYED_BAND;
  if (games.length === 0) return null;
  // El juego elegido se ve siempre, aunque quede más allá del límite: se
  // añade a los primeros en vez de desplegar la lista entera, y «Show fewer»
  // / «And N more» siguen ahí (SES-H14).
  const onlyIndex = only ? games.findIndex((game) => game.gameId === only) : -1;
  const shown = all
    ? games
    : onlyIndex >= limit
      ? [...games.slice(0, limit), games[onlyIndex] as LegendGame]
      : games.slice(0, limit);
  const top = games[0]?.seconds ?? 1;
  return (
    <section aria-label="Most played">
      <h3 className={railTitleClass}>Most played</h3>
      <ol className="flex flex-col gap-0.5">
        {shown.map((game) => {
          const picked = only === game.gameId;
          const title = titleOf(game.gameId);
          const share = total > 0 ? Math.round((game.seconds / total) * 100) : 0;
          return (
            <li
              key={game.gameId}
              className={cn('flex items-center gap-1 rounded-md', picked && 'bg-phosphor/10')}
              style={{ '--c': colorOf(game.gameId) } as React.CSSProperties}
            >
              <button
                type="button"
                aria-pressed={picked}
                data-legend={game.gameId}
                onClick={() => onOnly(picked ? null : game.gameId)}
                className={cn(
                  'grid min-h-10 min-w-0 flex-1 cursor-pointer grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 rounded-md px-2 py-1.5 text-left hover:bg-bone/4',
                  focusRingInset,
                )}
              >
                <span
                  aria-hidden
                  className="size-3 rounded-[2px] bg-(--c) shadow-[0_0_8px_color-mix(in_srgb,var(--c)_60%,transparent)]"
                />
                {/* P2-H8: dos renglones con «…»; entero en su ficha. */}
                <span className="line-clamp-2 min-w-0 text-[14.5px] leading-[19px] wrap-break-word text-bone">
                  {title}
                </span>
                <span className="text-[13px] whitespace-nowrap text-dust tabular-nums">
                  {shortDuration(game.seconds)}
                  <span className="ml-2 inline-block w-9 text-right text-bone/80">{share}%</span>
                </span>
                <span
                  aria-hidden
                  className="col-start-2 col-end-4 block h-1 overflow-hidden rounded-full bg-bone/8"
                >
                  <span
                    className="block h-full rounded-full bg-(--c) opacity-80"
                    style={{ width: `${Math.max(2, (game.seconds / top) * 100)}%` }}
                  />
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
      {games.length > limit && (
        <button
          type="button"
          onClick={() => setAll((value) => !value)}
          className={cn(
            'mx-2 mt-1.5 min-h-9 cursor-pointer rounded-xs text-[13.5px] text-dust underline underline-offset-3 hover:text-bone',
            focusRing,
          )}
        >
          {all ? 'Show fewer' : moreGames(games, shown.length)}
        </button>
      )}
    </section>
  );
};

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Cuándo juegas: la semana de costumbre, con el total de cada día al final de su fila. */
export const WhenYouPlay = ({
  week,
  peakHour,
  timeFormat,
}: {
  week: UsualWeek;
  peakHour: number | null;
  timeFormat: TimeFormat;
}): React.JSX.Element => {
  const top = Math.max(1, ...week.grid.flat());
  return (
    <section aria-label="When you play">
      <h3 className={railTitleClass}>When you play</h3>
      <div role="img" aria-label={weekSentence(week)} className="flex flex-col">
        {week.grid.map((cells, row) => (
          <div
            key={WEEKDAY_SHORT[row]}
            className={cn(
              'grid h-[17px] grid-cols-[34px_minmax(0,1fr)_52px] items-stretch',
              row === week.brightest && '[&>span:first-child]:text-phosphor-hi',
            )}
          >
            <span aria-hidden className="text-micro leading-[17px] text-dust">
              {WEEKDAY_SHORT[row]}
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
            <span className="text-right text-micro leading-[17px] text-dust tabular-nums">
              {(week.byWeekday[row] ?? 0) > 0 ? hoursFigure(week.byWeekday[row] ?? 0) : ''}
            </span>
          </div>
        ))}
        <div aria-hidden className="mt-1 grid grid-cols-[34px_minmax(0,1fr)_52px]">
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
      <p className="mt-2 text-[13.5px] text-dust">
        {peakHour !== null && (
          <>
            Most light around{' '}
            <b className="font-semibold text-bone">{hourOf(peakHour, timeFormat)}</b>.{' '}
          </>
        )}
        {weekSentence(week)}
      </p>
    </section>
  );
};

const LENGTH_LABELS = ['<30m', '30m–1h', '1–2h', '2–4h', '4h+'];

/** Cuánto te sientas: media y mediana como cifras y el histograma de duraciones. */
export const HowLongYouSit = ({
  facts,
}: {
  facts: Pick<TowerFacts, 'average' | 'usual' | 'lengths' | 'allShort'>;
}): React.JSX.Element => {
  const max = Math.max(...facts.lengths);
  const peak = max > 0 ? facts.lengths.indexOf(max) : -1;
  return (
    <section aria-label="How long you sit">
      <h3 className={railTitleClass}>How long you sit</h3>
      <dl className="flex gap-8">
        {[
          ['average', facts.average],
          ['median', facts.usual],
        ].map(([label, seconds]) => (
          <div key={label as string} className="flex flex-col-reverse">
            <dt className="mt-1 text-micro text-dust">{label}</dt>
            <dd>
              <Figure value={hoursFigure(seconds as number)} className="text-[28px] text-bone" />
            </dd>
          </div>
        ))}
      </dl>
      {/* Sin una sola sentada de cinco minutos, las cifras son de todas las
          sesiones (con «under 1m» si toca) y se dice (SES-H15). */}
      {facts.allShort && (
        <p className="mt-1 text-[13px] text-dust">Every session here was under five minutes.</p>
      )}
      <div
        role="img"
        aria-label={`Session lengths: ${facts.lengths
          .map((count, index) => `${LENGTH_LABELS[index]} ${count}`)
          .join(', ')}`}
        className="mt-3 grid h-24 grid-cols-5 items-end gap-1.5"
      >
        {facts.lengths.map((count, index) => (
          <span
            key={LENGTH_LABELS[index]}
            className="flex h-full min-w-0 flex-col items-center justify-end gap-1"
          >
            <span className="text-micro text-dust tabular-nums">{count}</span>
            <span
              className={cn(
                'block w-full rounded-t-[3px]',
                index === peak ? 'bg-tube/80 shadow-[0_0_10px_rgb(95_211_224/0.35)]' : 'bg-tube/30',
              )}
              style={{ height: `${max > 0 ? Math.max(4, (count / max) * 100) : 4}%` }}
            />
            <span className="text-micro whitespace-nowrap text-dust">{LENGTH_LABELS[index]}</span>
          </span>
        ))}
      </div>
    </section>
  );
};
