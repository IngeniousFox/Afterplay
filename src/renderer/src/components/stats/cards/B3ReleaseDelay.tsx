import { useMemo } from 'react';
import {
  B3_ARCHAEOLOGIST_YEARS,
  B3_DAY_ONE_YEARS,
  releaseDelay,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { Ticker } from '../../fx/Ticker';
import { InsightCard, formatMonthYear, formatShare, plural, useDrilldown } from '../kit';
import { BigFigure, HBarList } from './whatDrawsYouBars';
import { firstSessionsOf, gameIndexOf, playthroughsOf } from './whatDrawsYouAdapter';

// B3 «Day-one or archaeologist?»: cuánto tardas en jugar algo desde que sale.
// Cálculo: shared/domain/insights/releaseDelay.ts. Todo el historial.

const ID = 'what-draws-you.release-delay';
const TITLE = 'Day one or years later?';
const BY_YEAR_MIN_GAMES = 3;
const BY_YEAR_MIN_YEARS = 3;
const BY_YEAR_MAX = 12;

const years = (value: number): string => (Math.round(value * 10) / 10).toFixed(1);

const delayLabel = (days: number): string => {
  if (days <= 0) return 'At launch';
  if (days < 60) return plural(days, 'day');
  if (days < 365) return plural(Math.round(days / 30.44), 'month');
  return `${years(days / 365.25)} years`;
};

export const B3ReleaseDelay = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const result = useMemo(
    () => releaseDelay(playthroughsOf(insights), firstSessionsOf(insights)),
    [insights],
  );
  const index = useMemo(() => gameIndexOf(insights), [insights]);

  const { observe, inView } = useInView();
  // Los años con pocas primeras partidas no dicen nada de su mediana.
  const byYear = result.byYear.filter((year) => year.n >= BY_YEAR_MIN_GAMES).slice(-BY_YEAR_MAX);
  const maxYearMedian = Math.max(0.1, ...byYear.map((year) => year.medianYears));
  const measured = result.items.filter((item) => item.firstPlay.source === 'measured').length;
  const maxShare = Math.max(0, ...result.buckets.map((bucket) => bucket.share));
  const verdict =
    result.verdict === 'archaeologist' ? (
      <>
        You&apos;re more of an <b>archaeologist</b> than a day-one player.
      </>
    ) : result.verdict === 'day-one' ? (
      <>
        You&apos;re a <b>day-one</b> player: most games get played soon after launch.
      </>
    ) : (
      <>
        Neither day one nor archaeology: you usually get there <b>within a couple of years</b>.
      </>
    );

  const openBucket = (bucketIndex: number | null): void => {
    const items = result.items
      .filter((item) => bucketIndex === null || item.bucket === bucketIndex)
      .sort((a, b) => a.days - b.days);
    drilldown.open({
      title: bucketIndex === null ? 'Release to first play' : result.buckets[bucketIndex]!.label,
      subtitle: 'Days from release to your first session or first dated start',
      items: items.map((item) => {
        const game = index.get(item.gameId);
        return {
          key: item.gameId,
          gameId: item.gameId,
          title: item.title,
          coverUrl: game?.coverUrl ?? null,
          value: delayLabel(item.days),
          detail: `Released ${game?.releaseDate ? formatMonthYear(game.releaseDate) : '—'} · first played ${formatMonthYear(item.firstPlay.at)} (${item.firstPlay.source === 'measured' ? 'measured session' : 'dated start'})`,
          sessions: item.firstPlay.source === 'measured' ? true : undefined,
        };
      }),
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={result.verdict ? verdict : undefined}
      sample={{
        n: result.sample.n,
        unit: 'game with a release date and a dated start',
        unitPlural: 'games with a release date and a dated start',
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            Calendar days from a game&apos;s release date to the first time you played it: your
            first measured session or your first dated &ldquo;started&rdquo;, whichever is earlier.
            Median under {years(B3_DAY_ONE_YEARS)} years reads as day one; {B3_ARCHAEOLOGIST_YEARS}{' '}
            years or more, as archaeology. The strip shows the median for each year you first
            played, for years with at least {BY_YEAR_MIN_GAMES} games.
          </>
        ),
        sample: `${plural(result.sample.n, 'game')}: ${measured} dated by a measured session, ${result.sample.n - measured} by a logged start. Each is a date, not a sum of hours.`,
        exclusions: [
          'Starts dated only to the year, or with no date',
          'Games whose release date is only known to the year',
          'Games you have never started',
        ],
      }}
      onDrilldown={() => openBucket(null)}
    >
      {result.medianYears !== null && (
        <BigFigure
          value={
            <Ticker value={result.medianYears} format={(value) => years(value)} duration={800} />
          }
          unit="years"
          caption="median between release and your first play"
        />
      )}
      <HBarList
        className="mt-5"
        labelWidthClass="w-[34%]"
        bars={result.buckets.map((bucket, bucketIndex) => ({
          key: bucket.label,
          label: (
            <button
              type="button"
              onClick={() => openBucket(bucketIndex)}
              className="rounded-sm text-left outline-hidden transition-colors duration-150 hover:text-phosphor focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor"
            >
              {bucket.label}
            </button>
          ),
          detail: plural(bucket.count, 'game'),
          fraction: maxShare > 0 ? bucket.share / maxShare : 0,
          value: formatShare(bucket.share),
          tone: bucketIndex < 2 ? 'tube' : 'phosphor',
          ariaLabel: `${bucket.label}: ${plural(bucket.count, 'game')}, ${formatShare(bucket.share)}`,
        }))}
      />
      {byYear.length >= BY_YEAR_MIN_YEARS && (
        <div className="mt-6">
          <h4 className="text-small font-semibold text-dust">
            Median wait by the year you first played
          </h4>
          <ol
            ref={observe}
            data-inview={inView || undefined}
            className={cn('mt-2 flex items-end gap-1.5', chartGroup)}
          >
            {byYear.map((year, column) => (
              <li
                key={year.year}
                aria-label={`${year.year}: ${years(year.medianYears)} years, ${plural(year.n, 'game')}`}
                className="flex min-w-0 flex-1 flex-col items-center gap-1"
              >
                <span className="text-micro text-bone tabular-nums">{years(year.medianYears)}</span>
                <span className="flex h-14 w-full max-w-9 items-end">
                  <span
                    className={cn('w-full rounded-t-[2px] bg-phosphor/70', growY)}
                    style={{
                      height: `${Math.max(4, (year.medianYears / maxYearMedian) * 100)}%`,
                      animationDelay: `${column * 40}ms`,
                    }}
                  />
                </span>
                <span className="text-micro text-dust tabular-nums">{year.year}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </InsightCard>
  );
};
