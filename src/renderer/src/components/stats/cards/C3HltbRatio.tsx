import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import {
  C3_MIN_GAMES,
  C3_MIN_PER_GENRE,
  type HltbRatio,
  type HltbTier,
} from '../../../../../shared/domain/insights';
import { chartGroup, chartPaused, growX, useInView } from '../../fx/chart';
import { formatRatio, InsightCard, useDrilldown } from '../kit';
import { c3Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { BigFigure } from './howYouFinishParts';
import { hoursLabel, playthroughItems } from './howYouFinishFormat';

// C3 «HLTB por género y por tramo»: cuántas veces la historia principal te
// lleva terminar un juego, por género (mediana), y a qué tramo de HLTB se
// parece cada partida. Sustituye a la vieja lista «You vs HowLongToBeat».
// Titular corto con la mediana («Slower than the clock: 1.3×»); la frase de
// apoyo nombra los géneros extremos.

const TIER_LABEL: Record<HltbTier, string> = {
  main: 'Main story',
  mainExtras: 'Main + extras',
  completionist: 'Completionist',
};

const TIER_FILL: Record<HltbTier, string> = {
  main: 'bg-tube/80',
  mainExtras: 'bg-phosphor/80',
  completionist: 'bg-st-beaten/80',
};

/** Escala logarítmica centrada en 1×: ±log2(3) llena media pista. */
const LOG_SPAN = Math.log2(3);
const half = (ratio: number): number =>
  Math.min(1, Math.abs(Math.log2(Math.max(ratio, 0.01))) / LOG_SPAN) * 50;

const GENRE_LIMIT = 8;
const growXFromRight = `origin-right animate-grow-x ${chartPaused}`;

const conclusionOf = (h: HltbRatio): React.ReactNode =>
  h.slowest && h.fastest ? (
    <>
      In {h.slowest.genre} you take <b>{formatRatio(h.slowest.medianRatio)}</b> the main story; in{' '}
      {h.fastest.genre}, <b>{formatRatio(h.fastest.medianRatio)}</b>.
    </>
  ) : (
    <>
      You take <b>{formatRatio(h.medianRatio!)}</b> the main story time to finish a game.
    </>
  );

/** Titular corto según la mediana: más lento, más rápido o a la par. */
const headlineOf = (h: HltbRatio): React.ReactNode => {
  const ratio = h.medianRatio!;
  if (ratio >= 1.05)
    return (
      <>
        Slower than the clock: <b>{formatRatio(ratio)}</b>
      </>
    );
  if (ratio <= 0.95)
    return (
      <>
        Faster than the clock: <b>{formatRatio(ratio)}</b>
      </>
    );
  return <>Right on the clock</>;
};

const GenreBars = ({ h }: { h: HltbRatio }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const genres = h.genres.slice(0, GENRE_LIMIT);
  return (
    <div>
      <ul
        ref={observe}
        data-inview={inView || undefined}
        aria-label="Median time against the HLTB main story, by genre"
        className={cn(
          'afterplay-hltb-ratio-genres grid grid-cols-[minmax(7rem,max-content)_minmax(6rem,1fr)_auto] items-center gap-x-3 gap-y-2',
          chartGroup,
        )}
      >
        {genres.map((genre, index) => {
          const slower = genre.medianRatio >= 1;
          return (
            <li key={genre.genre} className="col-span-3 grid grid-cols-subgrid items-center">
              <span className="min-w-0 text-small leading-tight text-bone">
                {genre.genre}
                <span className="block text-micro text-dust">{genre.n} games</span>
              </span>
              <span className="relative h-3" aria-hidden>
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
                <span
                  className={cn(
                    'absolute inset-y-0 rounded-sm',
                    slower ? 'left-1/2 bg-phosphor/85' : 'right-1/2 bg-tube/80',
                    slower ? growX : growXFromRight,
                  )}
                  style={
                    {
                      width: `${Math.max(1, half(genre.medianRatio))}%`,
                      animationDelay: `${index * 50}ms`,
                    } as CSSProperties
                  }
                />
              </span>
              <span className="text-right text-small font-semibold text-bone tabular-nums">
                {formatRatio(genre.medianRatio)}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 grid grid-cols-[minmax(7rem,max-content)_minmax(6rem,1fr)_auto] gap-x-3 text-micro text-dust">
        <span />
        <span className="grid grid-cols-3">
          <span>faster</span>
          <span className="text-center">1× = main story</span>
          <span className="text-right">slower</span>
        </span>
        <span className="invisible tabular-nums">0.0×</span>
      </div>
    </div>
  );
};

const TierStrip = ({ h }: { h: HltbRatio }): React.JSX.Element => {
  const total = h.items.length;
  const tiers: HltbTier[] = ['main', 'mainExtras', 'completionist'];
  return (
    <div>
      <h4 className="mb-2 text-small font-semibold text-dust">Closest HowLongToBeat time</h4>
      <div className="flex h-3 overflow-hidden rounded-sm bg-inset" aria-hidden>
        {tiers.map((tier) =>
          h.tiers[tier] > 0 ? (
            <span
              key={tier}
              className={cn('h-full', TIER_FILL[tier])}
              style={{ width: `${(h.tiers[tier] / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-small text-dust">
        {tiers.map((tier) => (
          <li key={tier} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 rounded-[2px]', TIER_FILL[tier])} />
            {TIER_LABEL[tier]}
            <span className="font-semibold text-bone tabular-nums">{h.tiers[tier]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const C3HltbRatio = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const h = model.c3;
  const drilldown = useDrilldown();
  const ready = c3Ready(h);
  return (
    <InsightCard
      id="how-you-finish.hltb-ratio"
      title="You vs HowLongToBeat"
      headline={ready ? headlineOf(h) : undefined}
      sample={{
        n: h.sample.n,
        unit: 'finished game with an HLTB time',
        unitPlural: 'finished games with an HLTB time',
        min: C3_MIN_GAMES,
      }}
      conclusion={ready ? conclusionOf(h) : undefined}
      howCalculated={{
        formula:
          'Ratio = your hours ÷ the HowLongToBeat main story. Each genre shows the median ratio of its finished games; a game counts in every genre it has. The closest time is the nearest of Main, Main + Extras and Completionist on a log scale.',
        sample: `${h.sample.n} finished games with hours and an HLTB time. A genre needs ${C3_MIN_PER_GENRE}.`,
        exclusions: [
          'Endless games',
          'Dropped or unfinished games',
          'Hours are the playthrough total (measured, imported and typed by hand)',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'Your finished games against HowLongToBeat',
          subtitle: 'Ratio of your hours to the main story, slowest first',
          items: playthroughItems(
            [...h.items].sort((a, b) => b.ratio - a.ratio).map((item) => item.playthroughId),
            model.playthroughs,
            model.games,
            (pt) => {
              const item = h.items.find((i) => i.playthroughId === pt.playthroughId)!;
              return {
                value: formatRatio(item.ratio),
                detail: `${hoursLabel(item.hours)} vs ${hoursLabel(pt.hltbMain ?? 0)} · closest to ${TIER_LABEL[item.tier]}`,
              };
            },
          ),
        })
      }
    >
      <div className="flex flex-col gap-6">
        {h.genres.length > 0 ? (
          <GenreBars h={h} />
        ) : (
          <BigFigure
            value={formatRatio(h.medianRatio ?? 1)}
            caption="the main story time, median of your finished games"
          />
        )}
        <TierStrip h={h} />
      </div>
    </InsightCard>
  );
};
