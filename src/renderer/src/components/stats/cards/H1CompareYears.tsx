import { cn } from '@/lib/utils';
import {
  YEAR_METRICS,
  type H1Result,
  type H4Result,
} from '../../../../../shared/domain/insights/dh/yearMetrics';
import type { TagFingerprint } from '../../../../../shared/domain/insights/tagFingerprint';
import { chartGroup, growX, useInView } from '../../fx/chart';
import {
  InsightCard,
  formatHours,
  formatMonthYear,
  formatWholeHours,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { dumbbellRows, missingMetrics, type YearTopGame } from './compareAdapter';
import { sentenceParts } from './whatsNextAdapter';

// H1 · COMPARE TWO YEARS: las piezas de la pestaña Compare. Cada bloque es
// una InsightCard con su frase de conclusión: las tres diferencias en
// palabras, las mancuernas de las ~12 métricas (`compareYears`), cómo
// destacó cada año frente a tu historia (`yearPhrases`), los mini heatmaps de
// lo medido y el top de juegos de cada año con su huella de etiquetas.
//
// El año A va en Tube (punto hueco) y el B en Phosphor (punto lleno), igual
// en todas las piezas.

const BASIS_LABEL: Record<'measured' | 'registered' | 'reconstructed', string> = {
  measured: 'sessions only',
  registered: 'sessions + logged',
  reconstructed: 'status dates',
};

const hrs = (hours: number): string => (hours >= 10 ? formatWholeHours(hours) : formatHours(hours));

/** La leyenda de los dos años. */
export const YearKey = ({ yearA, yearB }: { yearA: number; yearB: number }): React.JSX.Element => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-small text-dust">
    <span className="inline-flex items-center gap-1.5">
      <i className="size-2.5 rounded-full border-2 border-tube bg-panel" aria-hidden />
      {yearA}
    </span>
    <span className="inline-flex items-center gap-1.5">
      <i className="size-2.5 rounded-full bg-phosphor shadow-glow-bar" aria-hidden />
      {yearB}
    </span>
  </div>
);

// ── Las tres diferencias ───────────────────────────────────────────────

export const H1Differences = ({ result }: { result: H1Result }): React.JSX.Element => {
  const top = result.differences;
  const metricOf = (key: string): H1Result['metrics'][number] | undefined =>
    result.metrics.find((metric) => metric.key === key);
  const first = top[0] ? metricOf(top[0].key) : undefined;
  return (
    <InsightCard
      id="compare.differences"
      title={`What changed most from ${result.yearA} to ${result.yearB}`}
      conclusion={
        first ? (
          <>
            The biggest change was in <b>{first.label.toLowerCase()}</b>: {first.a.display} in{' '}
            {result.yearA}, {first.b.display} in {result.yearB}.
          </>
        ) : null
      }
      empty={result.enough && top.length === 0}
      insufficientText={result.sentence.text}
      sample={{
        n: result.n,
        unit: 'number in both years',
        unitPlural: 'numbers in both years',
        min: result.min,
      }}
      howCalculated={{
        formula:
          'Every number is scored by how much it moved: shares in percentage points (50 points = the most), the rest as a change relative to the larger of the two years. The three biggest are written out.',
        exclusions: ['Numbers without enough data in one of the two years.'],
      }}
    >
      <div className="grid gap-3 min-[900px]:grid-cols-3">
        {top.map((difference) => {
          const metric = metricOf(difference.key);
          return (
            <div
              key={difference.key}
              className="flex min-w-0 flex-col gap-1.5 rounded-sm border border-line bg-inset/60 p-3.5"
            >
              <span className="text-small text-dust">{metric?.label}</span>
              <span className="flex flex-wrap items-baseline gap-x-2 font-display leading-none font-bold tabular-nums">
                <span className="text-[22px] text-tube">{metric?.a.display}</span>
                <span className="text-[18px] text-dust" aria-hidden>
                  →
                </span>
                <span className="text-[30px] text-phosphor">{metric?.b.display}</span>
              </span>
              <span className="text-small text-bone">{difference.sentence.text}</span>
            </div>
          );
        })}
      </div>
    </InsightCard>
  );
};

// ── Las mancuernas ─────────────────────────────────────────────────────

export const H1Metrics = ({
  result,
  games,
}: {
  result: H1Result;
  /** Los juegos con horas en alguno de los dos años (el desglose). */
  games: readonly DrilldownItem[];
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const rows = dumbbellRows(result.metrics);
  const missing = missingMetrics(result.metrics);
  const numeric = result.metrics.filter(
    (metric) => metric.delta !== null && metric.a.available && metric.b.available,
  );
  const up = numeric.filter((metric) => (metric.delta ?? 0) > 0).length;
  const down = numeric.filter((metric) => (metric.delta ?? 0) < 0).length;

  return (
    <InsightCard
      id="compare.metrics"
      title="Side by side"
      aside={<YearKey yearA={result.yearA} yearB={result.yearB} />}
      conclusion={
        <>
          Of the {plural(rows.length, 'number')} you can compare, <b>{up}</b> went up and{' '}
          <b>{down}</b> went down from {result.yearA} to {result.yearB}.
        </>
      }
      sample={{
        n: result.n,
        unit: 'number in both years',
        unitPlural: 'numbers in both years',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula: (
          <>
            {YEAR_METRICS.length} numbers per year. Hours are the sessions of that year plus the
            hours logged by hand for games finished (or started) in it. Session length, night play
            and active days use measured sessions only. Finishes, drops and release gaps come from
            the dated status changes.
          </>
        ),
        exclusions: [
          'A number needs a minimum in both years (5 sessions, 5 closed games or 3 games).',
          'Endless games do not count in finishes or drops.',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: `Your games in ${result.yearA} and ${result.yearB}`,
          subtitle: 'Hours in each year: sessions plus hours logged by hand',
          items: games,
        })
      }
    >
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('afterplay-compare-dumbbells flex flex-col', chartGroup)}
      >
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[minmax(0,10em)_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-2 last:border-b-0"
            data-metric={row.key}
          >
            <span className="min-w-0">
              <span className="block text-body text-bone">{row.label}</span>
              <span className="block text-micro text-dust">{BASIS_LABEL[row.basis]}</span>
            </span>
            {row.a !== null && row.b !== null ? (
              <span className="relative h-4.5" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
                <span
                  className={cn(
                    'absolute top-1/2 -mt-[1.5px] h-0.75 rounded-full bg-phosphor/45',
                    growX,
                  )}
                  style={{
                    left: `${Math.min(row.a, row.b)}%`,
                    width: `${Math.abs(row.b - row.a)}%`,
                  }}
                />
                <span
                  className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-tube bg-panel"
                  style={{ left: `${row.a}%` }}
                />
                <span
                  className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-phosphor shadow-glow-bar"
                  style={{ left: `${row.b}%` }}
                />
              </span>
            ) : (
              <span className="text-small text-dust" aria-hidden>
                {row.aText === row.bText ? 'Same both years' : 'Changed'}
              </span>
            )}
            <span className="text-right text-small whitespace-nowrap text-dust tabular-nums">
              {row.aText} → <b className="font-semibold text-bone">{row.bText}</b>
            </span>
          </div>
        ))}
      </div>
      {missing.length > 0 && (
        <p className="mt-3 text-small text-dust">
          Not comparable yet: {missing.map((metric) => metric.label.toLowerCase()).join(', ')}.
          {missing.some((metric) => metric.basis === 'measured')
            ? ' Session numbers only exist since the app started measuring.'
            : ''}
        </p>
      )}
    </InsightCard>
  );
};

// ── Cómo destacó cada año ──────────────────────────────────────────────

export const H1YearPhrases = ({ a, b }: { a: H4Result; b: H4Result }): React.JSX.Element => {
  const enough = a.enough || b.enough;
  const history = Math.max(a.historyYears.length, b.historyYears.length);
  return (
    <InsightCard
      id="compare.phrases"
      title="How each year stood out"
      conclusion={
        <>
          Each year against your other <b>{plural(history, 'year')}</b> of history: what was most
          unusual about it.
        </>
      }
      empty={!enough}
      insufficientText={!enough ? a.sentence.text : undefined}
      howCalculated={{
        formula:
          'Each number of the year is compared with the same number in your other years (how far from your usual it is). The three most unusual are written out from templates.',
        exclusions: ['Numbers with fewer than three other years to compare with.'],
      }}
    >
      <div className="grid gap-4 min-[900px]:grid-cols-2">
        {[a, b].map((side, index) => (
          <div key={side.year} className="flex min-w-0 flex-col gap-2">
            <span
              className={cn(
                'font-display text-[22px] leading-none font-bold tabular-nums',
                index === 0 ? 'text-tube' : 'text-phosphor',
              )}
            >
              {side.year}
            </span>
            {!side.enough ? (
              <p className="text-small text-dust">{side.sentence.text}</p>
            ) : side.phrases.length === 0 ? (
              <p className="text-body text-bone">{side.sentence.text}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {side.phrases.map((phrase) => (
                  <li
                    key={phrase.key}
                    className="text-body text-bone [&_b]:font-semibold [&_b]:text-phosphor"
                  >
                    {sentenceParts(phrase.sentence).map((part, partIndex) =>
                      part.strong ? (
                        <b key={partIndex}>{part.text}</b>
                      ) : (
                        <span key={partIndex}>{part.text}</span>
                      ),
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </InsightCard>
  );
};

// ── Los mini heatmaps ──────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CELL = 10;
const GAP = 2;
const LEVELS = ['fill-phosphor/25', 'fill-phosphor/45', 'fill-phosphor/70', 'fill-phosphor'];

const MiniHeatmap = ({
  year,
  days,
  accent,
}: {
  year: number;
  days: ReadonlyMap<number, number>;
  accent: 'a' | 'b';
}): React.JSX.Element => {
  const start = new Date(year, 0, 1);
  const offset = (start.getDay() + 6) % 7; // lunes = 0
  const total = Math.round((new Date(year + 1, 0, 1).getTime() - start.getTime()) / 86_400_000);
  const weeks = Math.ceil((total + offset) / 7);
  const values = [...days.values()].sort((x, y) => x - y);
  const cut = (q: number): number => values[Math.floor((values.length - 1) * q)] ?? 0;
  const thresholds = [cut(0.25), cut(0.5), cut(0.75)];
  const levelOf = (seconds: number): string => {
    const index = thresholds.filter((limit) => seconds > limit).length;
    return accent === 'a'
      ? ['fill-tube/25', 'fill-tube/45', 'fill-tube/70', 'fill-tube'][index]
      : LEVELS[index];
  };
  const width = weeks * (CELL + GAP) - GAP;
  const height = 7 * (CELL + GAP) - GAP;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Measured play in ${year}: ${plural(days.size, 'day')} with sessions`}
      >
        {Array.from({ length: total }, (_, day) => {
          const cell = day + offset;
          const seconds = days.get(day) ?? 0;
          return (
            <rect
              key={day}
              x={Math.floor(cell / 7) * (CELL + GAP)}
              y={(cell % 7) * (CELL + GAP)}
              width={CELL}
              height={CELL}
              rx={2}
              className={seconds > 0 ? levelOf(seconds) : 'fill-bone/6'}
            />
          );
        })}
      </svg>
      <div className="grid grid-cols-12 text-micro text-dust" aria-hidden>
        {MONTHS.map((month) => (
          <span key={month}>{month}</span>
        ))}
      </div>
    </div>
  );
};

export const H1Heatmaps = ({
  yearA,
  yearB,
  daysA,
  daysB,
  firstMeasured,
  gamesA,
  gamesB,
}: {
  yearA: number;
  yearB: number;
  daysA: ReadonlyMap<number, number>;
  daysB: ReadonlyMap<number, number>;
  /** Primera sesión medida de toda la historia (ms) o null. */
  firstMeasured: number | null;
  gamesA: readonly DrilldownItem[];
  gamesB: readonly DrilldownItem[];
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const both = daysA.size > 0 && daysB.size > 0;
  const only = daysA.size > 0 ? yearA : daysB.size > 0 ? yearB : null;
  const since = firstMeasured !== null ? formatMonthYear(firstMeasured) : null;
  return (
    <InsightCard
      id="compare.heatmaps"
      title="When you played"
      coverage={since ? `Measured sessions only, since ${since}` : undefined}
      conclusion={
        both ? (
          <>
            You played on <b>{plural(daysB.size, 'day')}</b> in {yearB}, against <b>{daysA.size}</b>{' '}
            in {yearA}.
          </>
        ) : (
          <>
            Only <b>{only}</b> has measured sessions
            {since ? `: Afterplay started measuring in ${since}` : ''}.
          </>
        )
      }
      empty={only === null}
      insufficientText={
        only === null
          ? `Neither ${yearA} nor ${yearB} has measured sessions: the heatmaps start when Afterplay measures your play.`
          : undefined
      }
      howCalculated={{
        formula:
          'One square per day, brighter with more measured time that day (quartiles of that year).',
        exclusions: [
          'Hours logged by hand and sessions imported without a clock: they have no day.',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: `Measured games in ${yearA} and ${yearB}`,
          items: [
            ...gamesB,
            ...gamesA.filter((item) => !gamesB.some((other) => other.gameId === item.gameId)),
          ],
        })
      }
    >
      <div className="flex flex-col gap-5">
        {(
          [
            [yearA, daysA, 'a'],
            [yearB, daysB, 'b'],
          ] as const
        ).map(([year, days, accent]) => (
          <div key={year} className="flex min-w-0 flex-col gap-2">
            <span
              className={cn(
                'font-display text-[20px] leading-none font-bold tabular-nums',
                accent === 'a' ? 'text-tube' : 'text-phosphor',
              )}
            >
              {year}
            </span>
            {days.size > 0 ? (
              <MiniHeatmap year={year} days={days} accent={accent} />
            ) : (
              <p className="rounded-sm border border-dashed border-line px-3 py-2.5 text-small text-dust">
                No measured sessions in {year}.
              </p>
            )}
          </div>
        ))}
      </div>
    </InsightCard>
  );
};

// ── El top de juegos y su huella ───────────────────────────────────────

export type YearTop = {
  year: number;
  games: YearTopGame[];
  fingerprint: TagFingerprint;
};

export const H1TopGames = ({
  a,
  b,
  covers,
}: {
  a: YearTop;
  b: YearTop;
  covers: ReadonlyMap<string, string | null>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const max = Math.max(
    1,
    ...a.games.map((game) => game.hours),
    ...b.games.map((game) => game.hours),
  );
  const leadA = a.games[0];
  const leadB = b.games[0];
  const sameLead = leadA && leadB && leadA.gameId === leadB.gameId;
  const enough = a.games.length > 0 && b.games.length > 0;

  return (
    <InsightCard
      id="compare.top-games"
      title="What you played most"
      conclusion={
        leadA && leadB ? (
          sameLead ? (
            <>
              <b>{leadA.title}</b> led both years.
            </>
          ) : (
            <>
              Your top game went from <b>{leadA.title}</b> to <b>{leadB.title}</b>.
            </>
          )
        ) : null
      }
      empty={!enough}
      insufficientText={
        !enough ? `${a.games.length === 0 ? a.year : b.year} has no hours to rank yet.` : undefined
      }
      howCalculated={{
        formula:
          'Hours of each game in the year: its sessions that year plus the hours logged by hand for it, attributed to the year it ended (or started). The tags are what you played more than your library would suggest, for games started that year.',
        exclusions: ['Tag footprints need five games started that year.'],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: `Top games of ${a.year} and ${b.year}`,
          items: [
            ...b.games.map((game) => ({
              key: `${b.year}:${game.gameId}`,
              gameId: game.gameId,
              title: game.title,
              coverUrl: covers.get(game.gameId) ?? null,
              value: hrs(game.hours),
              detail: String(b.year),
            })),
            ...a.games.map((game) => ({
              key: `${a.year}:${game.gameId}`,
              gameId: game.gameId,
              title: game.title,
              coverUrl: covers.get(game.gameId) ?? null,
              value: hrs(game.hours),
              detail: String(a.year),
            })),
          ],
        })
      }
    >
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('grid gap-5 min-[900px]:grid-cols-2', chartGroup)}
      >
        {[a, b].map((side, index) => (
          <div key={side.year} className="flex min-w-0 flex-col gap-2.5">
            <span
              className={cn(
                'font-display text-[20px] leading-none font-bold tabular-nums',
                index === 0 ? 'text-tube' : 'text-phosphor',
              )}
            >
              {side.year}
            </span>
            <ol className="flex flex-col gap-2">
              {side.games.map((game) => (
                <li key={game.gameId} className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-body text-bone">{game.title}</span>
                    <span className="flex-none text-small font-semibold text-bone tabular-nums">
                      {hrs(game.hours)}
                    </span>
                  </span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-inset" aria-hidden>
                    <span
                      className={cn(
                        'block h-full rounded-full',
                        growX,
                        index === 0 ? 'bg-tube' : 'bg-phosphor',
                      )}
                      style={{ width: `${(game.hours / max) * 100}%` }}
                    />
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-small text-dust">
              {side.fingerprint.sample.enough && side.fingerprint.played.length > 0 ? (
                <>
                  Footprint:{' '}
                  <b className="font-semibold text-bone">
                    {side.fingerprint.played.map((tag) => tag.tag).join(' · ')}
                  </b>
                </>
              ) : (
                `Too few games started in ${side.year} for a tag footprint.`
              )}
            </p>
          </div>
        ))}
      </div>
    </InsightCard>
  );
};
