import { useMemo } from 'react';
import {
  B2_DEVOTION_RATIO,
  B2_HIGH_SCORE,
  B2_LOW_SCORE,
  B2_MIN_PER_GROUP,
  B2_MIN_STEAM_REVIEWS,
  consensusOf,
  criticsVsYou,
  outcomeOf,
  type ConsensusSource,
  type CriticItem,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import {
  InsightCard,
  formatHours,
  formatShare,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { HBarList } from './whatDrawsYouBars';
import { gameIndexOf, playthroughsOf } from './whatDrawsYouAdapter';

// B2 «You versus the critics», reformulada (NOTE de la propuesta): casi no
// hay notas tuyas, así que compara lo que TERMINASTE o DEJASTE con la nota de
// referencia de cada juego (crítica → público → Steam). Tu nota solo entra
// cuando hay bastantes (`yourRating`). Cálculo: insights/critics.ts.

const ID = 'what-draws-you.critics';
const TITLE = 'You versus the critics';

const SOURCE: Record<ConsensusSource, string> = {
  critics: 'critics',
  users: 'players',
  steam: 'Steam reviews',
};

const outcomeLine = (item: CriticItem): string =>
  item.outcome === 'dropped'
    ? `Dropped at ${formatHours(item.hours)}`
    : `Finished, ${formatHours(item.hours)}`;

const ScoreRows = ({
  heading,
  items,
  tone,
}: {
  heading: string;
  items: readonly CriticItem[];
  tone: 'live' | 'beaten';
}): React.JSX.Element | null => {
  if (items.length === 0) return null;
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-small font-semibold text-dust">{heading}</h4>
      <ul className="flex flex-col divide-y divide-line">
        {items.map((item) => (
          <li key={item.playthroughId} className="flex min-w-0 items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-small break-words text-bone">{item.title}</span>
              <span className="block text-micro text-dust">{outcomeLine(item)}</span>
            </span>
            <span
              className={cn(
                'flex-none font-display text-[22px] leading-none font-bold tabular-nums',
                tone === 'live' ? 'text-ink-live' : 'text-st-beaten',
                tone === 'live' && 'rounded-sm bg-live px-1.5 py-0.5',
              )}
              title={`Score from ${SOURCE[item.source]}`}
            >
              {Math.round(item.score)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const B2CriticsVsYou = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const result = useMemo(() => criticsVsYou(playthroughsOf(insights)), [insights]);
  const index = useMemo(() => gameIndexOf(insights), [insights]);

  const conclusion =
    result.influence === null ? undefined : (
      <>
        You finish <b>{formatShare(result.high.finishRate)}</b> of games scored {B2_HIGH_SCORE}+ and{' '}
        <b>{formatShare(result.rest.finishRate)}</b> of the rest:{' '}
        {result.influence === 'little'
          ? 'critics barely sway you.'
          : result.influence === 'more'
            ? 'acclaim keeps you going.'
            : 'you stick with the overlooked ones.'}
      </>
    );

  // La muestra llega pero uno de los dos grupos no: una línea que dice cuál.
  const missingGroup = !result.high.enough
    ? `Needs ${B2_MIN_PER_GROUP - result.high.n} more finished or dropped games scored ${B2_HIGH_SCORE}+ to compare.`
    : !result.rest.enough
      ? `Needs ${B2_MIN_PER_GROUP - result.rest.n} more finished or dropped games scored under ${B2_HIGH_SCORE} to compare.`
      : undefined;

  const open = (): void => {
    const ids = new Set([...result.high.playthroughIds, ...result.rest.playthroughIds]);
    const items: DrilldownItem[] = playthroughsOf(insights)
      .filter((pt) => ids.has(pt.playthroughId))
      .map((pt) => ({ pt, score: consensusOf(pt)?.score ?? 0 }))
      .sort((a, b) => b.score - a.score)
      .map(({ pt, score }) => ({
        key: pt.playthroughId,
        gameId: pt.gameId,
        title: pt.title,
        coverUrl: index.get(pt.gameId)?.coverUrl ?? null,
        value: String(Math.round(score)),
        detail: `${outcomeOf(pt) === 'dropped' ? 'Dropped' : 'Finished'} · ${formatHours(pt.hours)}`,
      }));
    drilldown.open({
      title: 'Finished and dropped, by score',
      subtitle: 'Reference score: critics, then players, then Steam reviews',
      items,
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={conclusion}
      sample={{
        n: result.sample.n,
        unit: 'finished or dropped game with a score',
        unitPlural: 'finished or dropped games with a score',
        min: result.sample.min,
      }}
      empty={result.sample.enough && missingGroup !== undefined}
      insufficientText={result.sample.enough ? missingGroup : undefined}
      howCalculated={{
        formula: (
          <>
            For every finished or dropped playthrough: did you finish it, against the game&apos;s
            reference score (IGDB critics; if missing, IGDB players; if missing, the share of
            positive Steam reviews with at least {B2_MIN_STEAM_REVIEWS} reviews). Finish rate of
            games scored {B2_HIGH_SCORE}+ against the rest; a gap under 10 points means the score
            barely sways you.
          </>
        ),
        sample: `${plural(result.high.n, 'playthrough')} scored ${B2_HIGH_SCORE}+, ${plural(result.rest.n, 'playthrough')} below.${result.yourRating ? ` Your own ratings: ${result.yourRating.n}.` : ' Your own rating joins once you have rated enough games.'}`,
        exclusions: [
          `Endless games (${result.endlessExcluded} closed): they have no ending to reach`,
          'Games still in progress or never started',
          'Games with no score anywhere',
          `"Finished anyway": scored ${B2_LOW_SCORE} or less, or you put in ${B2_DEVOTION_RATIO}× their HowLongToBeat main story`,
        ],
      }}
      onDrilldown={open}
      bodyAlign="center"
    >
      <HBarList
        labelWidthClass="w-[30%]"
        bars={[
          {
            key: 'high',
            label: `Scored ${B2_HIGH_SCORE}+`,
            detail: `${result.high.completed} of ${result.high.n} finished`,
            fraction: result.high.finishRate,
            value: formatShare(result.high.finishRate),
            ariaLabel: `Games scored ${B2_HIGH_SCORE} or more: ${result.high.completed} of ${result.high.n} finished`,
          },
          {
            key: 'rest',
            label: `Under ${B2_HIGH_SCORE}`,
            detail: `${result.rest.completed} of ${result.rest.n} finished`,
            fraction: result.rest.finishRate,
            value: formatShare(result.rest.finishRate),
            tone: 'tube',
            ariaLabel: `Games scored under ${B2_HIGH_SCORE}: ${result.rest.completed} of ${result.rest.n} finished`,
          },
        ]}
      />
      {(result.lovedButDropped.length > 0 || result.finishedAnyway.length > 0) && (
        <div className="mt-5 grid gap-x-6 gap-y-4 min-[560px]:grid-cols-2">
          <ScoreRows
            heading="Critics loved them, you dropped them"
            items={result.lovedButDropped.slice(0, 3)}
            tone="live"
          />
          <ScoreRows
            heading="You finished them anyway"
            items={result.finishedAnyway.slice(0, 3)}
            tone="beaten"
          />
        </div>
      )}
    </InsightCard>
  );
};
