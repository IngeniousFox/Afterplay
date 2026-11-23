import { cn } from '../../lib/utils';
import { formatHours } from '../../lib/format';
import type { PlayedEntry } from '../../lib/playedEntries';
import { topPlayedEntries } from '../../lib/playedEntries';
import { GameCover } from '../GameCover';
import { focusRing } from '../shell/controls';
import { ChartHeading } from './StatCard';
import { StatCardEmpty } from './StatCardEmpty';
import type { Year } from './YearPicker';
import type { GameId } from '../../../../shared/entityIds';

type MostPlayedListProps = {
  entries: PlayedEntry[];
  /** Para decir de qué horas es la cuota del líder. */
  year: Year;
  onOpenGame: (gameId: GameId) => void;
};

const MAX_ENTRIES = 6;

const formatShare = (share: number): string =>
  share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;

// SPEC 10.7 — top 6 por horas. Fuera los juegos con 0h en la ventana activa:
// con un año concreto, `entries` trae TODOS los juegos de la biblioteca.
//
// Sin caja y con portadas (las carátulas son el material propio de la
// biblioteca): el líder en grande, con sus horas y su cuota del periodo al
// lado, y los cinco siguientes como una fila de portadas con su título entero
// y sus horas debajo. Clic en cualquiera abre la ficha.
export const MostPlayedList = ({
  entries,
  year,
  onOpenGame,
}: MostPlayedListProps): React.JSX.Element => {
  const top = topPlayedEntries(entries, MAX_ENTRIES);
  const played = entries.filter((entry) => entry.hours > 0);
  const totalHours = played.reduce((sum, entry) => sum + entry.hours, 0);
  const [leader, ...rest] = top;

  return (
    <section
      aria-label="Most played"
      className="afterplay-most-played-card flex h-full min-w-0 flex-col py-1"
    >
      <ChartHeading
        title="Most played"
        right={top.length > 0 ? `Top ${top.length} of ${played.length}, by hours` : undefined}
      />
      {!leader ? (
        <div className="mt-4">
          <StatCardEmpty>Nothing tracked yet.</StatCardEmpty>
        </div>
      ) : (
        <div className="mt-4 grid items-end gap-x-10 gap-y-6 min-[760px]:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] max-[1279px]:min-[760px]:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <button
            type="button"
            onClick={() => onOpenGame(leader.id)}
            aria-label={`Open ${leader.title}`}
            className={cn(
              'afterplay-most-played-row group/played flex min-w-0 items-end gap-5 rounded-md text-left',
              focusRing,
            )}
          >
            <GameCover
              url={leader.coverUrl}
              className={cn(
                'afterplay-most-played-cover h-[300px] w-[200px] flex-none max-[1279px]:h-[210px] max-[1279px]:w-[140px] overflow-hidden rounded-md border border-line-strong bg-raised',
                'transition-[translate,border-color] duration-150 group-hover/played:-translate-y-0.5 group-hover/played:border-line-hover',
                'motion-reduce:transition-none',
              )}
              iconSize={28}
            />
            <span className="flex min-w-0 flex-col pb-1">
              <span className="text-lead leading-snug font-semibold break-words text-bone">
                {leader.title}
              </span>
              <span className="mt-2 font-display text-[72px] leading-[0.9] max-[1279px]:text-[52px] font-bold text-phosphor tabular-nums [text-shadow:var(--shadow-glow-text)]">
                {formatHours(leader.hours)}
              </span>
              {totalHours > 0 && (
                <span className="mt-2 text-small text-dust">
                  {formatShare(leader.hours / totalHours)} of{' '}
                  {year === 'all' ? 'all your hours' : `your ${year} hours`}
                </span>
              )}
            </span>
          </button>
          {rest.length > 0 && (
            <ol className="grid max-w-[44rem] grid-cols-5 gap-x-5 gap-y-5 max-[560px]:grid-cols-3">
              {rest.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenGame(entry.id)}
                    aria-label={`Open ${entry.title}`}
                    className={cn(
                      'afterplay-most-played-row group/played flex w-full min-w-0 flex-col rounded-sm text-left',
                      focusRing,
                    )}
                  >
                    <GameCover
                      url={entry.coverUrl}
                      className={cn(
                        'afterplay-most-played-cover aspect-[2/3] w-full overflow-hidden rounded-sm border border-line bg-raised',
                        'transition-[translate,border-color] duration-150 group-hover/played:-translate-y-0.5 group-hover/played:border-line-hover',
                        'motion-reduce:transition-none',
                      )}
                      iconSize={18}
                    />
                    <span className="mt-2 font-display text-[22px] leading-none font-bold text-bone tabular-nums">
                      {formatHours(entry.hours)}
                    </span>
                    <span className="mt-1 text-small leading-snug break-words text-dust">
                      {entry.title}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
};
