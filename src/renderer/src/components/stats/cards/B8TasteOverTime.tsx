import { useMemo } from 'react';
import {
  B8_MIN_GAMES_PER_YEAR,
  B8_MIN_TAG_GAMES,
  tasteOverTime,
  type TasteYear,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import { InsightCard, formatHours, plural, useDrilldown } from '../kit';
import { gameIndexOf, libraryOf, playthroughsOf } from './whatDrawsYouAdapter';

// B8 «How your taste has changed»: las etiquetas que definen cada año (la
// huella de B1 calculada año a año, por el año de INICIO de cada partida, no
// por sesiones). Cálculo: insights/tagFingerprint.ts `tasteOverTime`.
// Sin caja (`variant="bare"`): columnas de texto por año, sin ejes.

const ID = 'what-draws-you.taste-over-time';
const TITLE = 'How your taste has changed';
/** Columnas visibles: los últimos años con muestra. */
const VISIBLE_YEARS = 6;
const TOP_PER_YEAR = 3;
// A partir de 1100 px, una columna por año visible (sin huecos al final).
const WIDE_COLUMNS: Record<number, string> = {
  2: 'min-[620px]:grid-cols-2',
  4: 'min-[1100px]:grid-cols-4',
  5: 'min-[1100px]:grid-cols-5',
  6: 'min-[1100px]:grid-cols-6',
};

export const B8TasteOverTime = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const playthroughs = useMemo(() => playthroughsOf(insights), [insights]);
  const result = useMemo(
    () => tasteOverTime(playthroughs, libraryOf(insights)),
    [playthroughs, insights],
  );
  const index = useMemo(() => gameIndexOf(insights), [insights]);

  const enough = result.years.filter((year) => year.enough);
  const shown = enough.slice(-VISIBLE_YEARS);
  const last = enough[enough.length - 1];
  const before = enough[enough.length - 2];
  const leader = last?.top[0];

  const conclusion =
    last && before && leader ? (
      !before.top.includes(leader) ? (
        <>
          <b>{leader}</b> is new in {last.year} and already your number one.
          {before.top[0] && !last.top.includes(before.top[0]) && (
            <>
              {' '}
              <b>{before.top[0]}</b> has left the podium.
            </>
          )}
        </>
      ) : before.top[0] === leader ? (
        <>
          <b>{leader}</b> is still your number one, as in {before.year}.
        </>
      ) : (
        <>
          <b>{leader}</b> climbed to number one in {last.year}; {before.top[0]} led in {before.year}
          .
        </>
      )
    ) : undefined;

  const openYear = (year: TasteYear): void => {
    const tag = year.top[0];
    const score = year.fingerprint.played[0];
    if (!tag || !score) return;
    const hours = new Map<string, number>();
    for (const pt of playthroughs) hours.set(pt.gameId, (hours.get(pt.gameId) ?? 0) + pt.hours);
    drilldown.open({
      title: `${tag} in ${year.year}`,
      subtitle: `Games started in ${year.year} that carry the tag, by hours`,
      items: score.gameIds
        .map((gameId) => ({ gameId, hours: hours.get(gameId) ?? 0 }))
        .sort((a, b) => b.hours - a.hours)
        .map(({ gameId, hours: total }) => {
          const game = index.get(gameId);
          return {
            key: gameId,
            gameId,
            title: game?.title ?? gameId,
            coverUrl: game?.coverUrl ?? null,
            value: formatHours(total),
            detail: `Top tags: ${year.top.join(', ')}`,
          };
        }),
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      variant="bare"
      conclusion={conclusion}
      sample={{
        n: result.sample.n,
        unit: `year with ${B8_MIN_GAMES_PER_YEAR} started games`,
        unitPlural: `years with ${B8_MIN_GAMES_PER_YEAR} started games`,
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            For each year, the tags of the games you started that year, weighted by their Steam
            votes and by your total hours in the game, divided by how common the tag is in your
            whole library. The top {TOP_PER_YEAR} are the tags you played most beyond what your
            library would predict.
          </>
        ),
        sample: `${plural(result.sample.n, 'year')} with at least ${B8_MIN_GAMES_PER_YEAR} started games with tags; a tag needs ${B8_MIN_TAG_GAMES} games in the year. Showing the last ${Math.min(VISIBLE_YEARS, enough.length)}.`,
        exclusions: [
          'Playthroughs whose start has no date at all (a year is enough)',
          'Games without Steam tags fall back to their IGDB genres',
          'Hours are totals per game (measured, imported and logged), not spread over time',
        ],
      }}
      onDrilldown={last ? () => openYear(last) : undefined}
      drilldownLabel={last && leader ? `See ${leader} in ${last.year}` : undefined}
    >
      <ol
        className={cn(
          'grid grid-cols-2 gap-x-4 gap-y-5 min-[620px]:grid-cols-3',
          WIDE_COLUMNS[shown.length],
        )}
      >
        {shown.map((year, column) => (
          <li key={year.year} className="min-w-0">
            <button
              type="button"
              onClick={() => openYear(year)}
              className="w-full rounded-sm text-left outline-hidden transition-colors duration-150 hover:bg-raised/60 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
              aria-label={`${year.year}: ${year.top.slice(0, TOP_PER_YEAR).join(', ')}`}
            >
              <span className="block font-display text-[20px] leading-none font-bold text-bone tabular-nums">
                {year.year}
              </span>
              <span className="mt-0.5 block text-micro text-dust">{plural(year.n, 'game')}</span>
              <span className="mt-2 flex flex-col gap-1">
                {year.top.slice(0, TOP_PER_YEAR).map((tag, rank) => {
                  const isLeader = tag === leader;
                  const isNew = column > 0 && year.entered.includes(tag);
                  return (
                    <span
                      key={tag}
                      className={cn(
                        'flex items-baseline gap-1.5 text-small break-words',
                        isLeader ? 'font-semibold text-phosphor' : 'text-bone',
                      )}
                    >
                      <span className="flex-none text-micro text-dust tabular-nums">
                        {rank + 1}.
                      </span>
                      <span className="min-w-0">
                        {tag}
                        {isNew && (
                          <span className="ml-1 text-micro font-semibold text-tube">new</span>
                        )}
                      </span>
                    </span>
                  );
                })}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </InsightCard>
  );
};
