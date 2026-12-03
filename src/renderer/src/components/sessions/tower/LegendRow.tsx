import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import { LEGEND_SIZE } from './calmLight';
import type { LegendGame } from './towerModel';
import { moreGames } from './towerSays';
import { shortDuration } from './towerWords';

// LA FILA «MOST PLAYED» DE SESSIONS (rediseño 2.0): los más jugados del
// periodo como chips con su color, que son a la vez la leyenda del edificio y
// el filtro (pulsar uno deja encendidas solo sus ventanas; otra vez, todas).
// Al final, la frase de cuándo y cuánto juegas y el enlace a Stats, donde
// viven el mapa de calor, el histograma y la lista larga.

const chipClass = cn(
  'inline-flex min-h-9 max-w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-left text-[13.5px] leading-[18px] font-semibold',
  'transition-[border-color,background-color,opacity] duration-150 motion-reduce:transition-none',
  focusRing,
);

export const LegendRow = ({
  games,
  only,
  titleOf,
  colorOf,
  onOnly,
  onOpen,
  summary,
}: {
  games: readonly LegendGame[];
  only: string | null;
  titleOf: (gameId: string) => string;
  colorOf: (gameId: string) => string;
  onOnly: (gameId: string | null) => void;
  /** Abre la ficha del juego. */
  onOpen: (gameId: string) => void;
  /** La frase de cuándo y cuánto, con su enlace. */
  summary: React.ReactNode;
}): React.JSX.Element | null => {
  const [all, setAll] = useState(false);
  if (games.length === 0 && !summary) return null;
  // El juego elegido se ve siempre, aunque quede más allá de los cinco (SES-H14).
  const onlyIndex = only ? games.findIndex((game) => game.gameId === only) : -1;
  const shown = all
    ? games
    : onlyIndex >= LEGEND_SIZE
      ? [...games.slice(0, LEGEND_SIZE), games[onlyIndex] as LegendGame]
      : games.slice(0, LEGEND_SIZE);
  return (
    <section
      aria-label="Most played"
      data-legend-row
      className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line py-3"
    >
      {games.length > 0 && (
        <>
          <h2 className="mr-1 text-[14px] font-semibold text-[rgb(217_228_255/0.78)]">
            Most played
          </h2>
          <ol className="contents">
            {shown.map((game) => {
              const picked = only === game.gameId;
              return (
                <li key={game.gameId} className="flex min-w-0">
                  <button
                    type="button"
                    aria-pressed={picked}
                    data-legend={game.gameId}
                    onClick={() => onOnly(picked ? null : game.gameId)}
                    className={cn(
                      chipClass,
                      'rounded-r-none',
                      picked
                        ? 'border-phosphor bg-phosphor/10 text-phosphor-hi'
                        : 'border-line-strong bg-[rgb(12_18_28/0.7)] text-bone hover:border-phosphor/70',
                      only !== null && !picked && 'opacity-60 hover:opacity-100',
                    )}
                  >
                    <span
                      aria-hidden
                      data-legend-swatch
                      className="size-2.5 flex-none rounded-[2px]"
                      style={{ background: colorOf(game.gameId) }}
                    />
                    <span className="min-w-0 wrap-break-word">{titleOf(game.gameId)}</span>
                    <span className="flex-none font-normal text-dust tabular-nums">
                      {shortDuration(game.seconds)}
                    </span>
                  </button>
                  {/* Abrir su ficha: un clic a la vista, como el «Open» de antes. */}
                  <button
                    type="button"
                    data-legend-open={game.gameId}
                    onClick={() => onOpen(game.gameId)}
                    aria-label={`Open ${titleOf(game.gameId)}`}
                    className={cn(
                      'inline-flex min-h-9 flex-none cursor-pointer items-center rounded-r-md border border-l-0 border-line-strong bg-[rgb(12_18_28/0.7)] px-2.5 text-[13px] text-dust hover:text-bone',
                      'transition-colors duration-150 motion-reduce:transition-none',
                      focusRing,
                    )}
                  >
                    Open
                  </button>
                </li>
              );
            })}
          </ol>
          {games.length > LEGEND_SIZE && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll((value) => !value)}
              className={cn(
                'min-h-9 cursor-pointer rounded-xs px-1 text-[13.5px] text-dust underline underline-offset-3 hover:text-bone',
                focusRing,
              )}
            >
              {all ? 'Show fewer' : moreGames(games, shown.length)}
            </button>
          )}
        </>
      )}
      {summary && (
        <p
          data-sessions-summary
          className="ml-auto max-w-[62ch] min-w-[min(100%,28ch)] text-[13.5px] leading-5 text-dust"
        >
          {summary}
        </p>
      )}
    </section>
  );
};

/** El enlace a Stats, al final de la frase resumen. */
export const StatsLink = ({
  to,
  children,
}: {
  to: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <Link
    to={to}
    data-sessions-stats-link
    className={cn(
      'rounded-xs font-semibold whitespace-nowrap text-tube underline-offset-3 hover:underline',
      focusRing,
    )}
  >
    {children}
  </Link>
);
