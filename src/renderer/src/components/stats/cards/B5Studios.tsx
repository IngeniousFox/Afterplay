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
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import { gameIndexOf, playthroughsOf } from './whatDrawsYouAdapter';
import { CoverArt } from './yourHistoryCovers';

// B5 «Your studios»: de qué desarrolladoras te fías. Horas por estudio (total)
// y su tasa de terminados sin endless, solo con partidas cerradas
// suficientes. Cálculo: insights/studios.ts.
// Cada estudio, con las portadas de sus juegos más jugados en baraja (no una
// barra): la cifra de horas al lado.

const ID = 'what-draws-you.studios';
const TITLE = 'Your studios';
const VISIBLE = 6;
/** Portadas por estudio: sus juegos con más horas. */
const COVERS = 4;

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
  const hours = useMemo(() => {
    const map = new Map<string, number>();
    for (const pt of playthroughs) map.set(pt.gameId, (map.get(pt.gameId) ?? 0) + pt.hours);
    return map;
  }, [playthroughs]);
  const topGames = (studio: Studio): string[] =>
    [...studio.gameIds].sort((a, b) => (hours.get(b) ?? 0) - (hours.get(a) ?? 0)).slice(0, COVERS);

  const open = (list: readonly Studio[], title: string): void => {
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
      <ul className="grid gap-x-8 gap-y-1 min-[620px]:grid-cols-2">
        {result.studios.slice(0, VISIBLE).map((studio) => {
          const cold = studio.rate.enough && studio.rate.completed === 0;
          return (
            <li key={studio.developer} className="min-w-0">
              <button
                type="button"
                onClick={() => open([studio], studio.developer)}
                aria-label={`${studio.developer}: ${formatWholeHours(studio.hours)}, ${rateLine(studio)}. See the games`}
                className={cn(
                  'group/studio flex w-full min-w-0 items-center gap-4 rounded-sm px-1 py-2.5 text-left',
                  'transition-colors duration-150 hover:bg-raised/60',
                  focusRing,
                )}
              >
                <span className="flex flex-none items-end [&>*+*]:-ml-5">
                  {topGames(studio).map((gameId, position) => (
                    <CoverArt
                      key={gameId}
                      url={index.get(gameId)?.coverUrl ?? null}
                      title={index.get(gameId)?.title ?? gameId}
                      className={cn(
                        'h-[78px] w-[52px] border-cabinet',
                        // La más jugada, arriba de la baraja.
                        ['relative z-[4]', 'relative z-[3]', 'relative z-[2]', 'relative z-[1]'][
                          position
                        ],
                        cold && 'grayscale',
                      )}
                      iconSize={14}
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold break-words text-bone transition-colors duration-150 group-hover/studio:text-phosphor">
                    {studio.developer}
                  </span>
                  <span className="block text-micro text-dust">{rateLine(studio)}</span>
                </span>
                <span
                  className={cn(
                    'flex-none font-display text-[22px] leading-none font-bold tabular-nums',
                    cold ? 'text-dust' : 'text-phosphor',
                  )}
                >
                  {formatWholeHours(studio.hours)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </InsightCard>
  );
};
