import { useMemo } from 'react';
import {
  B4_MIN_ENTRIES,
  sagas as computeSagas,
  type Saga,
  type SagaEntry,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import { useRadarGames } from '../../../hooks/radar';
import { InsightCard, formatDay, formatHours, formatWholeHours, useDrilldown } from '../kit';
import { gameIndexOf, libraryOf, playthroughsOf, upcomingOf } from './whatDrawsYouAdapter';

// B4 «Your series»: a qué sagas eres fiel y cuáles dejaste a medias.
// Saga = colección de IGDB; entregas = las que tienes en la biblioteca. La
// próxima entrega sale del radar de secuelas. Cálculo: insights/sagas.ts.

const ID = 'what-draws-you.sagas';
const TITLE = 'Your series';
const VISIBLE = 6;

const entryState = (entry: SagaEntry): string =>
  entry.completed ? 'finished' : entry.dropped ? 'dropped' : entry.played ? 'played' : 'not played';

const ENTRY_CLASS: Record<string, string> = {
  finished: 'bg-st-beaten',
  dropped: 'bg-st-dropped',
  played: 'bg-phosphor',
  'not played': 'border border-line-strong bg-transparent',
};

const summaryOf = (saga: Saga): string => {
  const parts = [`${saga.played} of ${saga.entries.length} played`];
  if (saga.completed > 0) parts.push(`${saga.completed} finished`);
  if (saga.leftHalfway) parts.push('left halfway');
  else if (saga.dropped > 0) parts.push(`${saga.dropped} dropped`);
  return parts.join(' · ');
};

export const B4Sagas = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { data: radar = [] } = useRadarGames();
  const result = useMemo(
    () => computeSagas(playthroughsOf(insights), libraryOf(insights), upcomingOf(radar)),
    [insights, radar],
  );
  const index = useMemo(() => gameIndexOf(insights), [insights]);

  const loyal = result.mostLoyal;
  const halfway = result.halfway.find((saga) => saga.collection !== loyal?.collection);
  const conclusion = loyal ? (
    <>
      Your most loyal series is <b>{loyal.collection}</b>: {loyal.completed} of{' '}
      {loyal.entries.length} finished.
      {halfway && (
        <>
          {' '}
          <b>{halfway.collection}</b> was left halfway.
        </>
      )}
    </>
  ) : halfway ? (
    <>
      <b>{halfway.collection}</b> was left halfway, and you have not finished a series entry yet.
    </>
  ) : (
    <>
      You have played <b>{result.sagas.length}</b> series without finishing an entry yet.
    </>
  );

  const openSagas = (list: readonly Saga[], title: string): void => {
    drilldown.open({
      title,
      subtitle: 'Series entries in your library, oldest release first',
      items: list.flatMap((saga) =>
        saga.entries.map((entry) => ({
          key: `${saga.collection}:${entry.gameId}`,
          gameId: entry.gameId,
          title: entry.title,
          coverUrl: index.get(entry.gameId)?.coverUrl ?? null,
          value: entry.hours > 0 ? formatHours(entry.hours) : undefined,
          detail: `${saga.collection} · ${entryState(entry)}`,
        })),
      ),
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={result.sample.enough ? conclusion : undefined}
      sample={{
        n: result.sample.n,
        unit: `series with ${B4_MIN_ENTRIES} games in your library`,
        unitPlural: `series with ${B4_MIN_ENTRIES} games in your library`,
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            A series is an IGDB collection. Per series: total hours of its games, entries played
            (with hours or any status), finished (a completed playthrough) and dropped (dropped and
            never finished). The most loyal series is the one with the highest share finished. The
            next entry comes from the sequel radar.
          </>
        ),
        sample: `Series with at least ${B4_MIN_ENTRIES} games in your library and one played. Ordered by hours.`,
        exclusions: [
          "Entries you don't own are not counted",
          'Endless games count as played, never as finished or dropped',
          'Hours are totals (measured, imported and logged), not spread over time',
        ],
      }}
      onDrilldown={() => openSagas(result.sagas, 'Your series')}
      drilldownLabel="See every series"
    >
      <ul className="grid gap-x-6 gap-y-1 min-[900px]:grid-cols-2">
        {result.sagas.slice(0, VISIBLE).map((saga) => (
          <li key={saga.collection} className="min-w-0">
            <button
              type="button"
              onClick={() => openSagas([saga], saga.collection)}
              className="flex w-full min-w-0 flex-col gap-2 rounded-sm px-2 py-2.5 text-left outline-hidden transition-colors duration-150 hover:bg-raised/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-phosphor"
            >
              <span className="flex min-w-0 items-baseline gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold break-words text-bone">
                    {saga.collection}
                  </span>
                  <span className="block text-micro text-dust">{summaryOf(saga)}</span>
                </span>
                <span className="flex-none font-display text-[20px] leading-none font-bold text-phosphor tabular-nums">
                  {formatWholeHours(saga.hours)}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                {saga.entries.map((entry) => (
                  <span
                    key={entry.gameId}
                    title={`${entry.title}: ${entryState(entry)}`}
                    className={cn('h-3 w-5 rounded-[2px]', ENTRY_CLASS[entryState(entry)])}
                  />
                ))}
                {saga.next && (
                  <span className="ml-1 text-micro font-semibold text-tube">
                    Next: {saga.next.title}
                    {saga.next.releaseDate !== null && `, ${formatDay(saga.next.releaseDate)}`}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-micro text-dust" aria-hidden>
        {(['finished', 'dropped', 'played', 'not played'] as const).map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5">
            <span className={cn('h-2.5 w-4 rounded-[2px]', ENTRY_CLASS[state])} />
            {state}
          </span>
        ))}
      </p>
    </InsightCard>
  );
};
