import { useMemo, useState } from 'react';
import {
  B4_MIN_ENTRIES,
  sagas as computeSagas,
  type Saga,
  type SagaEntry,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import { useRadarGames } from '../../../hooks/radar';
import {
  InsightCard,
  formatDay,
  formatHours,
  formatWholeHours,
  plural,
  useDrilldown,
} from '../kit';
import { focusRing } from '../../shell/controls';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim } from '../kit/chartHoverMath';
import { type TipAt } from '../kit/chartHoverMath';
import { boxIn, tipIn } from '../kit/chartHoverDom';
import { gameIndexOf, libraryOf, playthroughsOf, upcomingOf } from './whatDrawsYouAdapter';
import { CoverArt } from './yourHistoryCovers';

// B4 «Your series»: a qué sagas eres fiel y cuáles dejaste a medias. La pieza
// principal del capítulo (`variant="feature"`): una estantería de portadas por
// saga. Terminada, a medias, dejada y sin jugar se distinguen por el
// tratamiento de la portada (color, apagada, gris, casi transparente) y por un
// LED, no solo por un color.
// Saga = colección de IGDB; entregas = las que tienes en la biblioteca. La
// próxima entrega sale del radar de secuelas. Cálculo: insights/sagas.ts.

const ID = 'what-draws-you.sagas';
const TITLE = 'Your series';
const VISIBLE = 6;

type EntryState = 'finished' | 'dropped' | 'played' | 'not played';

const entryState = (entry: SagaEntry): EntryState =>
  entry.completed ? 'finished' : entry.dropped ? 'dropped' : entry.played ? 'played' : 'not played';

// El marco de la portada según el estado de la entrega.
const COVER_CLASS: Record<EntryState, string> = {
  finished: 'border-st-beaten/70',
  played: 'border-line-strong',
  dropped: 'border-line',
  'not played': 'border-dashed border-line-strong bg-transparent opacity-45',
};

// La imagen: a color lo terminado y lo jugado, en gris lo dejado.
const IMG_CLASS: Record<EntryState, string> = {
  finished: '',
  played: '',
  dropped: 'grayscale opacity-60',
  'not played': 'grayscale',
};

const LED_CLASS: Record<EntryState, string> = {
  finished: 'bg-st-beaten shadow-[0_0_6px_var(--color-st-beaten)]',
  played: 'bg-phosphor shadow-[0_0_6px_var(--color-phosphor)]',
  dropped: 'bg-st-dropped',
  'not played': 'border border-bone/50 bg-cabinet',
};

const LEGEND: Record<EntryState, string> = {
  finished: 'Finished',
  played: 'Played, not finished',
  dropped: 'Dropped (in grey)',
  'not played': 'Not played yet (faded)',
};

/** La línea de la ficha de una entrega. */
const STATE_WORD: Record<EntryState | 'none', string> = {
  finished: 'Finished',
  played: 'Played, not finished',
  dropped: 'Dropped',
  'not played': 'Not played yet',
  none: 'No hours',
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

  // La entrega señalada de una estantería: su ficha flota junto a la portada
  // y las demás de la misma saga se apagan. Las portadas no son enfocables (el
  // botón es la saga entera), así que solo el ratón las señala.
  const [hovered, setHovered] = useState<{
    key: string;
    collection: string;
    entry: SagaEntry;
    tip: TipAt;
  } | null>(null);
  const pointAt = (saga: Saga, entry: SagaEntry, target: Element): void => {
    const key = `${saga.collection}:${entry.gameId}`;
    const shelf = target.closest('li');
    if (!shelf || hovered?.key === key) return;
    const box = boxIn(target, shelf);
    setHovered({
      key,
      collection: saga.collection,
      entry,
      tip: tipIn(shelf, box.right - 8, box.cy),
    });
  };

  const loyal = result.mostLoyal;
  const halfway = result.halfway.find((saga) => saga.collection !== loyal?.collection);
  const headline = loyal ? (
    <>
      Loyal to <b>{loyal.collection}</b>
    </>
  ) : halfway ? (
    <>
      <b>{halfway.collection}</b>, left halfway
    </>
  ) : (
    <>
      <b>{plural(result.sagas.length, 'series', 'series')}</b>, no entry finished
    </>
  );
  const conclusion = loyal ? (
    <>
      <b>{loyal.completed}</b> of its {loyal.entries.length} finished, the best record of any
      series.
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
      variant="feature"
      headline={result.sample.enough ? headline : undefined}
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
      {/* Una estantería por saga: sus entregas por fecha de salida, cada
          portada tratada según lo que hiciste con ella y con su LED. */}
      <ul className="afterplay-saga-shelves grid gap-x-10 gap-y-6 min-[980px]:grid-cols-2">
        {result.sagas.slice(0, VISIBLE).map((saga) => (
          <li
            key={saga.collection}
            className="relative min-w-0"
            onMouseLeave={() => setHovered(null)}
          >
            <button
              type="button"
              onClick={() => openSagas([saga], saga.collection)}
              aria-label={`${saga.collection}: ${summaryOf(saga)}, ${formatWholeHours(saga.hours)}. See the games`}
              className={cn(
                'group/saga flex w-full min-w-0 flex-col gap-3 rounded-sm text-left',
                'transition-colors duration-150',
                focusRing,
              )}
            >
              <span className="flex min-w-0 items-baseline gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold break-words text-bone transition-colors duration-150 group-hover/saga:text-phosphor">
                    {saga.collection}
                  </span>
                  <span className="block text-micro text-dust">{summaryOf(saga)}</span>
                </span>
                <span className="flex-none font-display text-[22px] leading-none font-bold text-phosphor tabular-nums">
                  {formatWholeHours(saga.hours)}
                </span>
              </span>
              <span className="flex flex-wrap items-end gap-x-2.5 gap-y-3 border-b border-line-strong pb-2">
                {saga.entries.map((entry) => {
                  const state = entryState(entry);
                  const key = `${saga.collection}:${entry.gameId}`;
                  const marked = hovered?.key === key;
                  return (
                    <span
                      key={entry.gameId}
                      data-saga-entry
                      onMouseEnter={(event) => pointAt(saga, entry, event.currentTarget)}
                      className={cn(
                        'relative block flex-none transition-opacity duration-150 motion-reduce:transition-none',
                        hovered?.collection === saga.collection && !marked && hoverDim,
                      )}
                    >
                      <CoverArt
                        url={index.get(entry.gameId)?.coverUrl ?? null}
                        title={`${entry.title}: ${state}`}
                        tooltip={false}
                        className={cn(
                          'h-[105px] w-[70px]',
                          COVER_CLASS[state],
                          marked && 'border-phosphor shadow-[0_0_10px_var(--color-phosphor)]',
                        )}
                        imgClassName={IMG_CLASS[state]}
                        iconSize={16}
                      />
                      <span
                        aria-hidden
                        className={cn(
                          'absolute bottom-1.5 left-1.5 size-2 rounded-full ring-2 ring-cabinet',
                          LED_CLASS[state],
                        )}
                      />
                    </span>
                  );
                })}
                {saga.next && (
                  <span className="flex h-[105px] w-[70px] flex-none flex-col justify-end rounded-sm border border-dashed border-tube/60 p-1.5 text-micro leading-tight font-semibold break-words text-tube">
                    Next
                  </span>
                )}
              </span>
              {saga.next && (
                <span className="text-micro font-semibold text-tube">
                  Next: {saga.next.title}
                  {saga.next.releaseDate !== null && `, ${formatDay(saga.next.releaseDate)}`}
                </span>
              )}
            </button>
            {hovered?.collection === saga.collection && (
              <ChartTip left={hovered.tip.left} top={hovered.tip.top}>
                <ChartTipBody
                  cover={{
                    title: hovered.entry.title,
                    coverUrl: index.get(hovered.entry.gameId)?.coverUrl ?? null,
                  }}
                  title={hovered.entry.title}
                  value={
                    hovered.entry.hours > 0
                      ? formatHours(hovered.entry.hours)
                      : STATE_WORD[entryState(hovered.entry)]
                  }
                  detail={
                    hovered.entry.hours > 0
                      ? `${saga.collection} · ${STATE_WORD[entryState(hovered.entry)]}`
                      : `${saga.collection} · ${STATE_WORD.none}`
                  }
                  tone={entryState(hovered.entry) === 'finished' ? 'success' : 'phosphor'}
                />
              </ChartTip>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-micro text-dust" aria-hidden>
        {(['finished', 'played', 'dropped', 'not played'] as const).map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', LED_CLASS[state])} />
            {LEGEND[state]}
          </span>
        ))}
      </p>
    </InsightCard>
  );
};
