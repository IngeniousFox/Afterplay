import {
  C9_LONG_HLTB,
  C9_MIN_PAIRS,
  C9_SHORT_HLTB,
  type Hangover,
} from '../../../../../shared/domain/insights';
import {
  formatDay,
  formatShare,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { c9Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { BigFigure, HBarList } from './howYouFinishParts';
import { type HBarRow } from './howYouFinishFormat';

// C9 «La resaca»: días entre terminar un juego y empezar el siguiente, y qué
// eliges después (más corto, otro género).

const dayCount = (days: number): string => `${Math.round(days)} d`;

const conclusionOf = (h: Hangover): React.ReactNode => (
  <>
    A median of <b>{plural(Math.round(h.medianDays!), 'day')}</b> between finishing a game and
    starting the next.
    {h.afterLong.shorterShare !== null && (
      <>
        {' '}
        After a game over {C9_LONG_HLTB} h, you pick a shorter one{' '}
        <b>{Math.round(h.afterLong.shorterShare * 10)} times in 10</b>.
      </>
    )}
  </>
);

export const C9Hangover = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const h = model.c9;
  const drilldown = useDrilldown();
  const ready = c9Ready(h);
  const groups = [
    {
      key: 'long',
      label: `After a long one (${C9_LONG_HLTB} h+)`,
      ...h.afterLong,
      tone: 'phosphor' as const,
    },
    {
      key: 'short',
      label: `After a short one (under ${C9_SHORT_HLTB} h)`,
      ...h.afterShort,
      tone: 'tube' as const,
    },
  ];
  const max = Math.max(1, ...groups.map((g) => g.medianDays ?? 0));
  const rows: HBarRow[] = groups.map((group) => ({
    key: group.key,
    label: group.label,
    note: `${group.n} ${group.n === 1 ? 'time' : 'times'}`,
    fraction: group.medianDays !== null && group.n >= 3 ? group.medianDays / max : 0,
    value: group.medianDays !== null && group.n >= 3 ? dayCount(group.medianDays) : 'too few',
    tone: group.tone,
    muted: group.medianDays === null || group.n < 3,
  }));
  return (
    <InsightCard
      id="how-you-finish.hangover"
      title="The hangover"
      sample={{
        n: h.sample.n,
        unit: 'finish followed by a new start',
        unitPlural: 'finishes followed by a new start',
        min: C9_MIN_PAIRS,
      }}
      conclusion={ready ? conclusionOf(h) : undefined}
      howCalculated={{
        formula: `For each finish dated to the day, the next start of another playthrough on that day or later. Days between them (0 = same day). Long means an HLTB main story of ${C9_LONG_HLTB} h or more; short, under ${C9_SHORT_HLTB} h.`,
        sample: `${h.sample.n} finishes followed by a start. A group needs 3.`,
        exclusions: [
          'Finishes of endless games (they can still be the next start)',
          'Dates known only to the month, year or not at all',
        ],
      }}
      onDrilldown={() => {
        const items: DrilldownItem[] = [...h.pairs]
          .sort((a, b) => b.finishedAt - a.finishedAt)
          .map((pair) => {
            const finished = model.games.get(pair.finishedGameId);
            const next = model.games.get(pair.nextGameId);
            return {
              key: `${pair.finishedId}-${pair.finishedAt}`,
              gameId: pair.finishedGameId,
              title: finished?.title ?? 'Unknown game',
              coverUrl: finished?.coverUrl ?? null,
              value: plural(pair.days, 'day'),
              detail: `Finished ${formatDay(pair.finishedAt)} · next: ${next?.title ?? 'unknown'}`,
            };
          });
        drilldown.open({
          title: 'What came after each finish',
          subtitle: 'Each finished game and the next one you started',
          items,
        });
      }}
    >
      <div className="flex flex-col gap-5">
        <BigFigure
          value={String(Math.round(h.medianDays ?? 0))}
          unit="days"
          caption="median between finishing a game and starting the next"
        />
        <HBarList label="Median days before the next start" rows={rows} />
        {h.genreChangeShare !== null && (
          <p className="text-small text-dust">
            The next game shares no genre with the last one{' '}
            <span className="font-semibold text-bone">{formatShare(h.genreChangeShare)}</span> of
            the time.
          </p>
        )}
      </div>
    </InsightCard>
  );
};
