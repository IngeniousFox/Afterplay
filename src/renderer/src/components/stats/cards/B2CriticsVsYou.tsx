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
import { Tip } from '@/components/ui/tip';
import {
  InsightCard,
  formatHours,
  formatShare,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { gameIndexOf, playthroughsOf } from './whatDrawsYouAdapter';
import { CoverArt } from './yourHistoryCovers';

// B2 «You versus the critics», reformulada (NOTE de la propuesta): casi no
// hay notas tuyas, así que compara lo que TERMINASTE o DEJASTE con la nota de
// referencia de cada juego (crítica → público → Steam). Tu nota solo entra
// cuando hay bastantes (`yourRating`). Cálculo: insights/critics.ts.
// Forma: titular corto, las dos tasas como dos cifras enfrentadas y los
// juegos que contradicen a la crítica por su portada (los dejados, en gris).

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

const ScoreCovers = ({
  heading,
  items,
  tone,
  coverOf,
}: {
  heading: string;
  items: readonly CriticItem[];
  tone: 'live' | 'beaten';
  coverOf: (gameId: string) => string | null;
}): React.JSX.Element | null => {
  if (items.length === 0) return null;
  return (
    <div className="min-w-0">
      <h4 className="mb-2.5 text-small font-semibold text-dust">{heading}</h4>
      <ul className="flex flex-wrap items-start gap-x-4 gap-y-3">
        {items.map((item) => (
          <li key={item.playthroughId} className="w-[84px] min-w-0">
            <span className="relative block">
              <CoverArt
                url={coverOf(item.gameId)}
                title={item.title}
                className="h-[126px] w-[84px]"
                // Lo dejado, apagado y en gris (como en las estanterías de B4).
                imgClassName={item.outcome === 'dropped' ? 'grayscale opacity-60' : undefined}
                iconSize={18}
              />
              <Tip label={`Score from ${SOURCE[item.source]}`}>
                <span
                  className={cn(
                    'absolute top-1 right-1 rounded-sm px-1 py-0.5 font-display text-[18px] leading-none font-bold tabular-nums',
                    tone === 'live' ? 'bg-live text-ink-live' : 'bg-cabinet/90 text-st-beaten',
                  )}
                >
                  {Math.round(item.score)}
                </span>
              </Tip>
            </span>
            <span className="mt-1.5 block text-micro leading-snug font-semibold break-words text-bone">
              {item.title}
            </span>
            <span className="block text-micro text-dust">{outcomeLine(item)}</span>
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

  const headline =
    result.influence === null
      ? undefined
      : result.influence === 'little'
        ? 'Critics barely sway you'
        : result.influence === 'more'
          ? 'Acclaim keeps you going'
          : 'The overlooked ones stick';
  const coverOf = (gameId: string): string | null => index.get(gameId)?.coverUrl ?? null;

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
      headline={headline}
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
    >
      {/* Dos cifras frente a frente en lugar de dos barras gemelas. */}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        {(
          [
            ['high', `Scored ${B2_HIGH_SCORE}+`, result.high, 'text-phosphor'],
            ['rest', `Under ${B2_HIGH_SCORE}`, result.rest, 'text-tube'],
          ] as const
        ).map(([key, label, group, tone], position) => (
          <div key={key} className="flex items-end gap-8">
            {position === 1 && (
              <span aria-hidden className="pb-3 font-display text-[18px] font-bold text-dust">
                vs
              </span>
            )}
            <div
              aria-label={`${label}: ${group.completed} of ${group.n} finished, ${formatShare(group.finishRate)}`}
            >
              <span
                className={cn(
                  'block font-display text-[56px] leading-none font-bold tabular-nums',
                  tone,
                )}
              >
                {formatShare(group.finishRate)}
              </span>
              <span className="mt-1 block text-small font-semibold text-bone">{label}</span>
              <span className="block text-micro text-dust">
                {group.completed} of {group.n} finished
              </span>
            </div>
          </div>
        ))}
      </div>
      {(result.lovedButDropped.length > 0 || result.finishedAnyway.length > 0) && (
        <div className="mt-6 grid gap-x-8 gap-y-5 min-[620px]:grid-cols-2">
          <ScoreCovers
            heading="Critics loved them, you dropped them"
            items={result.lovedButDropped.slice(0, 3)}
            tone="live"
            coverOf={coverOf}
          />
          <ScoreCovers
            heading="You finished them anyway"
            items={result.finishedAnyway.slice(0, 3)}
            tone="beaten"
            coverOf={coverOf}
          />
        </div>
      )}
    </InsightCard>
  );
};
