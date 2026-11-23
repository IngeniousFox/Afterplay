import {
  C9_LONG_HLTB,
  C9_MIN_GROUP,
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
import { FigureRow, HugeFigure } from './howYouFinishParts';

// C9 «La resaca»: días entre terminar un juego y empezar el siguiente, y qué
// eliges después (más corto, otro género). Sin caja (`variant="bare"`): la
// mediana es una cifra enorme sobre el fondo; debajo, la comparación de dos
// cifras (tras un largo y tras un corto) y el cambio de género.

const conclusionOf = (h: Hangover): React.ReactNode =>
  h.afterLong.shorterShare !== null ? (
    <>
      After a game over {C9_LONG_HLTB}h, a shorter one comes next{' '}
      <b>{Math.round(h.afterLong.shorterShare * 10)} times in 10</b>.
    </>
  ) : undefined;

export const C9Hangover = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const h = model.c9;
  const drilldown = useDrilldown();
  const ready = c9Ready(h);
  const groups = [
    { key: 'long', label: `After a long one (${C9_LONG_HLTB}h+)`, ...h.afterLong },
    { key: 'short', label: `After a short one (under ${C9_SHORT_HLTB}h)`, ...h.afterShort },
  ];
  const median = Math.round(h.medianDays ?? 0);
  return (
    <InsightCard
      id="how-you-finish.hangover"
      title="The hangover"
      variant="bare"
      // Sin caja junto a una tarjeta más alta: el bloque entero se centra en
      // la fila, en lugar de dejar el título arriba y el aire en medio.
      className="h-auto self-center"
      empty={!ready && h.sample.enough}
      insufficientText={
        h.sample.enough ? 'No finish dated to the day has a next start yet.' : undefined
      }
      sample={{
        n: h.sample.n,
        unit: 'finish followed by a new start',
        unitPlural: 'finishes followed by a new start',
        min: C9_MIN_PAIRS,
      }}
      howCalculated={{
        formula: `For each finish dated to the day, the next start of another playthrough on that day or later. Days between them (0 = same day). Long means an HLTB main story of ${C9_LONG_HLTB}h or more; short, under ${C9_SHORT_HLTB}h.`,
        sample: `${h.sample.n} finishes followed by a start. A group needs ${C9_MIN_GROUP}.`,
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
      {ready && (
        <div className="flex flex-col gap-6">
          <HugeFigure
            value={String(median)}
            unit={median === 1 ? 'day' : 'days'}
            caption="between finishing a game and starting the next, as a median."
          />
          <FigureRow
            size="md"
            className="max-w-lg"
            label="Median days before the next start"
            items={groups.map((group) => {
              const enough = group.medianDays !== null && group.n >= C9_MIN_GROUP;
              return {
                key: group.key,
                label: group.label,
                value: enough ? plural(Math.round(group.medianDays!), 'day') : 'too few',
                muted: !enough,
                note: plural(group.n, 'time'),
              };
            })}
          />
          {(conclusionOf(h) || h.genreChangeShare !== null) && (
            <p className="max-w-[48ch] text-body text-bone/80 [&_b]:font-semibold [&_b]:text-phosphor">
              {conclusionOf(h)}
              {h.genreChangeShare !== null && (
                <>
                  {conclusionOf(h) ? ' ' : ''}
                  The next game shares no genre with the last one{' '}
                  <b>{formatShare(h.genreChangeShare)}</b> of the time.
                </>
              )}
            </p>
          )}
        </div>
      )}
    </InsightCard>
  );
};
