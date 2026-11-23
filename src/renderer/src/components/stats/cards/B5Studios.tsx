import { useMemo } from 'react';
import {
  B5_MIN_CLOSED,
  B5_MIN_GAMES,
  B5_MIN_GAMES_FOR_VERDICT,
  studios as computeStudios,
  type Studio,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { InsightCard, formatHours, formatWholeHours, plural, useDrilldown } from '../kit';
import { HBarList } from './whatDrawsYouBars';
import { gameIndexOf, playthroughsOf } from './whatDrawsYouAdapter';

// B5 «Your studios»: de qué desarrolladoras te fías. Horas por estudio (total)
// y su tasa de terminados sin endless, solo con partidas cerradas
// suficientes. Cálculo: insights/studios.ts.

const ID = 'what-draws-you.studios';
const TITLE = 'Your studios';
const VISIBLE = 6;

const rateLine = (studio: Studio): string =>
  studio.rate.enough
    ? `${studio.rate.completed} of ${studio.rate.n} finished · ${plural(studio.games, 'game')}`
    : plural(studio.games, 'game');

export const B5Studios = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const playthroughs = useMemo(() => playthroughsOf(insights), [insights]);
  const result = useMemo(() => computeStudios(playthroughs), [playthroughs]);
  const index = useMemo(() => gameIndexOf(insights), [insights]);

  const top = result.studios[0];
  const best = result.best;
  const bestIsTop = best !== null && top !== undefined && best.developer === top.developer;
  const conclusion = top ? (
    <>
      <b>{top.developer}</b> has your most hours: {formatWholeHours(top.hours)}
      {bestIsTop ? (
        <>
          , and you finished <b>{best.rate.completed}</b> of its {best.rate.n} playthroughs.
        </>
      ) : (
        '.'
      )}
      {best && !bestIsTop && (
        <>
          {' '}
          The one you finish most: {best.developer}, <b>{best.rate.completed}</b> of {best.rate.n}.
        </>
      )}
      {result.worst && (
        <>
          {' '}
          The one you finish least: {result.worst.developer}, {result.worst.rate.completed} of{' '}
          {result.worst.rate.n}.
        </>
      )}
    </>
  ) : undefined;
  const maxHours = Math.max(0, ...result.studios.map((studio) => studio.hours));

  const open = (list: readonly Studio[], title: string): void => {
    const hours = new Map<string, number>();
    for (const pt of playthroughs) hours.set(pt.gameId, (hours.get(pt.gameId) ?? 0) + pt.hours);
    drilldown.open({
      title,
      subtitle: 'Games by studio, with their total hours',
      items: list.flatMap((studio) =>
        studio.gameIds
          .map((gameId) => ({ gameId, total: hours.get(gameId) ?? 0 }))
          .sort((a, b) => b.total - a.total)
          .map(({ gameId, total }) => {
            const game = index.get(gameId);
            return {
              key: `${studio.developer}:${gameId}`,
              gameId,
              title: game?.title ?? gameId,
              coverUrl: game?.coverUrl ?? null,
              value: formatHours(total),
              detail: studio.developer,
            };
          }),
      ),
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={conclusion}
      sample={{
        n: result.sample.n,
        unit: `studio with ${B5_MIN_GAMES} games`,
        unitPlural: `studios with ${B5_MIN_GAMES} games`,
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            Total hours of each developer&apos;s games, and its finish rate: finished ÷ (finished +
            dropped) playthroughs. The rate shows with {B5_MIN_CLOSED} closed playthroughs or more;
            the best and worst studios need {B5_MIN_GAMES_FOR_VERDICT} different games.
          </>
        ),
        sample: `Developers with at least ${B5_MIN_GAMES} games you have played or own. Showing the top ${Math.min(VISIBLE, result.studios.length)} by hours.`,
        exclusions: [
          'Endless games are left out of finish rates',
          'Games without a developer',
          'Hours are totals (measured, imported and logged), not spread over time',
        ],
      }}
      onDrilldown={() => open(result.studios, 'Your studios')}
    >
      <HBarList
        labelWidthClass="w-[38%]"
        bars={result.studios.slice(0, VISIBLE).map((studio) => ({
          key: studio.developer,
          label: (
            <button
              type="button"
              onClick={() => open([studio], studio.developer)}
              className="rounded-sm text-left break-words outline-hidden transition-colors duration-150 hover:text-phosphor focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor"
            >
              {studio.developer}
            </button>
          ),
          detail: rateLine(studio),
          fraction: maxHours > 0 ? studio.hours / maxHours : 0,
          value: formatWholeHours(studio.hours),
          tone: studio.rate.enough && studio.rate.completed === 0 ? 'dust' : 'phosphor',
          ariaLabel: `${studio.developer}: ${formatWholeHours(studio.hours)}, ${rateLine(studio)}`,
        }))}
      />
    </InsightCard>
  );
};
