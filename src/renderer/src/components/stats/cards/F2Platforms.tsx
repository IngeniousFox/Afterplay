import { useMemo } from 'react';
import {
  F2_MIN_PLAYTHROUGHS,
  platformsByYear,
  UNKNOWN_CATEGORY,
  type DhPlaythrough,
} from '../../../../../shared/domain/insights/dh';
import { useStatsInsights } from '../../../hooks/stats';
import {
  formatHoursCompact,
  formatNumber,
  formatShare,
  formatWholeHours,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import {
  emulatorRowsOf,
  gameIndexOf,
  toDhPlaythroughs,
  type EmulatorRow,
} from './whatYouPlayedAdapter';
import { BarRows, Legend, StackedYears, type BarTone } from './whatYouPlayedRows';

// F2 «PLATAFORMAS, ORIGEN Y EMULACIÓN». Reconstruido: cuenta partidas por la
// plataforma y el origen que tecleaste, por su año de INICIO (vale la
// precisión de año). Cálculo: shared/domain/insights/dh/library.ts.
//
// All time: columnas apiladas por año de inicio y el reparto por plataforma
// con sus horas. Un año: plataformas y orígenes de lo que empezaste ese año.
// Device: solo las partidas medidas en ese PC (con sus horas medidas allí).
// Debajo, los emuladores con sus horas MEDIDAS (sesiones del vigilante con
// emulador) en el mismo año y dispositivo: lo medido va aparte y lo dice.

const TONES: readonly BarTone[] = ['phosphor', 'tube', 'resting', 'beaten'];
const STACKED = 3;

const toneMap = (categories: readonly string[]): Map<string, BarTone> =>
  new Map(categories.map((category, index) => [category, TONES[index] ?? 'dust']));

/** El tono de «Emulated» si la gráfica lo pinta; si no, el segundo de la paleta. */
const emulatedTone = (tones: ReadonlyMap<string, BarTone>): BarTone => {
  for (const [category, tone] of tones) if (category.toLowerCase() === 'emulated') return tone;
  return 'tube';
};

/** La lista de emuladores (maqueta V.F2): horas medidas, de más a menos. */
const Emulators = ({
  rows,
  tone,
  onSelect,
}: {
  rows: readonly EmulatorRow[];
  /** El color de la plataforma «Emulated» en la gráfica de al lado, si sale. */
  tone: BarTone;
  onSelect: (row: EmulatorRow) => void;
}): React.JSX.Element | null => {
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((row) => row.hours));
  return (
    <section aria-label="Emulators" className="mt-5">
      <h4 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-small font-semibold text-bone">
        Emulators
        <span className="font-normal text-dust">measured sessions only</span>
      </h4>
      <BarRows
        label="Measured hours by emulator"
        items={rows.map((row) => ({
          key: row.id,
          label: row.name,
          fraction: max > 0 ? row.hours / max : 0,
          value: formatHoursCompact(row.hours),
          tone,
          ariaLabel: `${row.name}: ${formatHoursCompact(row.hours)} measured over ${plural(row.sessions, 'session')}. See its games`,
          onSelect: row.gameIds.length > 0 ? () => onSelect(row) : undefined,
        }))}
      />
    </section>
  );
};

export const F2Platforms = ({
  year,
  deviceId,
}: {
  year: number | 'all';
  deviceId: string | null;
}): React.JSX.Element => {
  const { insights } = useStatsInsights();
  const drilldown = useDrilldown();
  const { playthroughs, result, index } = useMemo(() => {
    const list = toDhPlaythroughs(insights, { deviceId });
    return { playthroughs: list, result: platformsByYear(list), index: gameIndexOf(insights) };
  }, [insights, deviceId]);
  const emulators = useMemo(
    () => emulatorRowsOf(insights, { year, deviceId }),
    [insights, year, deviceId],
  );
  const openEmulator = (row: EmulatorRow): void =>
    drilldown.open({
      title: row.name,
      subtitle: `${formatHoursCompact(row.hours)} measured over ${plural(row.sessions, 'session')}${year === 'all' ? '' : ` in ${year}`}; the games you have played with it`,
      items: row.gameIds
        .map((gameId) => ({ gameId, game: index.get(gameId) }))
        .sort((a, b) => (a.game?.title ?? '').localeCompare(b.game?.title ?? ''))
        .map(({ gameId, game }) => ({
          key: gameId,
          gameId,
          title: game?.title ?? gameId,
          coverUrl: game?.coverUrl ?? null,
          sessions: true as const,
        })),
    });

  const openList = (title: string, subtitle: string, list: readonly DhPlaythrough[]): void => {
    const items: DrilldownItem[] = [...list]
      .sort(
        (a, b) =>
          b.measuredHours + b.manualHours - (a.measuredHours + a.manualHours) ||
          a.title.localeCompare(b.title),
      )
      .map((playthrough) => ({
        key: playthrough.id,
        gameId: playthrough.gameId,
        title: playthrough.title,
        coverUrl: index.get(playthrough.gameId)?.coverUrl ?? null,
        value: formatWholeHours(playthrough.measuredHours + playthrough.manualHours),
        detail: [
          playthrough.platform || UNKNOWN_CATEGORY,
          playthrough.origin || UNKNOWN_CATEGORY,
          playthrough.isEmulated || playthrough.platform?.toLowerCase() === 'emulated'
            ? 'emulated'
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
      }));
    drilldown.open({ title, subtitle, items });
  };

  const how = {
    formula: (
      <>
        Playthroughs counted by the platform and origin you logged for them, grouped by the year
        they started. Emulated = marked as emulated, or logged on the “Emulated” platform.
      </>
    ),
    exclusions: [
      'Playthroughs without a dated start stay out of the years (they still count in the platform totals)',
      deviceId
        ? 'Only playthroughs measured on this device, with their measured hours'
        : 'Hours are measured plus hand-logged and imported',
      'Emulators: only closed sessions the app measured with that emulator, assigned to a game or not',
    ],
  };

  if (year !== 'all') {
    const bucket = result.years.find((item) => item.year === year);
    const total = bucket?.total ?? 0;
    const inYear = playthroughs.filter((playthrough) =>
      bucket?.playthroughIds.includes(playthrough.id),
    );
    const sortCounts = (counts: Record<string, number>): [string, number][] =>
      Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const platforms = sortCounts(bucket?.byPlatform ?? {});
    const origins = sortCounts(bucket?.byOrigin ?? {});
    const tones = toneMap(platforms.map(([category]) => category));
    const [leader, leaderCount] = platforms.find(([category]) => category !== UNKNOWN_CATEGORY) ?? [
      null,
      0,
    ];
    const maxPlatform = Math.max(1, ...platforms.map(([, count]) => count));
    return (
      <InsightCard
        id="what-you-played.platforms"
        title="Where you play"
        aside={`Started in ${year}`}
        sample={{
          n: total,
          unit: 'playthrough started',
          unitPlural: 'playthroughs started',
          min: F2_MIN_PLAYTHROUGHS,
        }}
        conclusion={
          leader && (
            <>
              Of the <b>{plural(total, 'playthrough')}</b> you started in {year},{' '}
              <b>{formatShare(leaderCount / total)}</b> were on <b>{leader}</b>
              {bucket && bucket.emulated > 0 ? `; ${plural(bucket.emulated, 'was', 'were')}` : ''}
              {bucket && bucket.emulated > 0 ? ' emulated.' : '.'}
            </>
          )
        }
        howCalculated={how}
        onDrilldown={() =>
          openList(
            `Playthroughs started in ${year}`,
            'By the platform and origin you logged',
            inYear,
          )
        }
        drilldownLabel="See the playthroughs"
      >
        <div className="grid gap-x-8 gap-y-5 min-[880px]:grid-cols-2">
          <section aria-label="Platforms">
            <h4 className="mb-1.5 text-small font-semibold text-bone">Platform</h4>
            <BarRows
              label="Playthroughs by platform"
              items={platforms.map(([category, count]) => ({
                key: category,
                label: category,
                fraction: count / maxPlatform,
                value: formatNumber(count),
                tone: tones.get(category) ?? 'dust',
                onSelect: () =>
                  openList(
                    `${category} in ${year}`,
                    'Playthroughs started that year',
                    inYear.filter(
                      (playthrough) => (playthrough.platform || UNKNOWN_CATEGORY) === category,
                    ),
                  ),
              }))}
            />
          </section>
          <section aria-label="Origins">
            <h4 className="mb-3 text-small font-semibold text-bone">How you got them</h4>
            {/* Cifras grandes en fila, no otra lista de barras. */}
            <ul aria-label="Playthroughs by origin" className="flex flex-wrap gap-x-7 gap-y-4">
              {origins.map(([category, count]) => (
                <li key={category} className="flex min-w-0 flex-col">
                  <span className="font-display text-[34px] leading-none font-bold text-bone tabular-nums">
                    {formatNumber(count)}
                  </span>
                  <span className="mt-1 text-small break-words text-dust">{category}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <Emulators rows={emulators} tone={emulatedTone(tones)} onSelect={openEmulator} />
      </InsightCard>
    );
  }

  const named = result.platforms.filter((item) => item.category !== UNKNOWN_CATEGORY);
  const top = named[0] ?? null;
  const stacked = named.slice(0, STACKED).map((item) => item.category);
  const tones = toneMap(stacked);
  const emulated = Math.round((result.emulatedShare ?? 0) * playthroughs.length);
  const maxCount = Math.max(1, ...result.platforms.map((item) => item.playthroughs));
  return (
    <InsightCard
      id="what-you-played.platforms"
      title="Where you play"
      aside="All time"
      // STA-H8: con muestra, la n es la base de las filas y de la frase (todas
      // las partidas), no solo las que tienen fecha de inicio: las sin fecha
      // salen en las filas y quedan fuera de los años (lo dice «How it's
      // calculated»). Sin muestra, lo que falta son partidas con fecha.
      sample={
        result.enough
          ? {
              n: playthroughs.length,
              unit: 'playthrough',
              unitPlural: 'playthroughs',
              min: result.min,
            }
          : {
              n: result.n,
              unit: 'playthrough with a start date',
              unitPlural: 'playthroughs with a start date',
              min: result.min,
            }
      }
      conclusion={
        top && (
          <>
            <b>{top.category}</b> carries{' '}
            <b>{formatShare(top.playthroughs / Math.max(1, playthroughs.length))}</b> of your
            playthroughs
            {emulated > 0 ? (
              <>
                ; <b>{plural(emulated, 'playthrough')}</b> {emulated === 1 ? 'was' : 'were'}{' '}
                emulated.
              </>
            ) : (
              '; none were emulated.'
            )}
          </>
        )
      }
      howCalculated={how}
      onDrilldown={() =>
        openList('Every playthrough', 'By the platform and origin you logged', playthroughs)
      }
      drilldownLabel="See the playthroughs"
    >
      <div className="grid gap-x-8 gap-y-5 min-[980px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-label="Playthroughs started per year" className="flex flex-col gap-2.5">
          <h4 className="text-small font-semibold text-bone">Started per year, by platform</h4>
          <StackedYears
            label="Playthroughs started per year, by platform"
            formatTotal={(value) => plural(value, 'playthrough')}
            formatSegment={formatNumber}
            columns={result.years.map((bucket) => {
              const other = Object.entries(bucket.byPlatform)
                .filter(([category]) => !stacked.includes(category))
                .reduce((sum, [, count]) => sum + count, 0);
              return {
                year: bucket.year,
                segments: [
                  ...stacked.map((category) => ({
                    label: category,
                    tone: tones.get(category) ?? 'dust',
                    value: bucket.byPlatform[category] ?? 0,
                  })),
                  { label: 'Other', tone: 'dust' as const, value: other },
                ],
              };
            })}
          />
          <Legend
            items={[
              ...stacked.map((category) => ({ label: category, tone: tones.get(category)! })),
              ...(result.platforms.length > stacked.length
                ? [{ label: 'Other', tone: 'dust' as const }]
                : []),
            ]}
          />
        </section>
        <section aria-label="Platforms, all time">
          <h4 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-small font-semibold text-bone">
            Every playthrough
            <span className="font-normal text-dust">count · hours</span>
          </h4>
          <BarRows
            label="Playthroughs and hours by platform"
            items={result.platforms.slice(0, 6).map((item) => ({
              key: item.category,
              label: item.category,
              fraction: item.playthroughs / maxCount,
              value: `${formatNumber(item.playthroughs)} · ${formatWholeHours(item.measuredHours + item.manualHours)}`,
              tone: tones.get(item.category) ?? 'dust',
              ariaLabel: `${item.category}: ${plural(item.playthroughs, 'playthrough')}, ${formatWholeHours(item.measuredHours)} measured and ${formatWholeHours(item.manualHours)} logged. See them`,
              onSelect: () =>
                openList(
                  item.category,
                  `${formatWholeHours(item.measuredHours)} measured · ${formatWholeHours(item.manualHours)} logged by hand or imported`,
                  playthroughs.filter(
                    (playthrough) => (playthrough.platform || UNKNOWN_CATEGORY) === item.category,
                  ),
                ),
            }))}
          />
          <Emulators rows={emulators} tone={emulatedTone(tones)} onSelect={openEmulator} />
        </section>
      </div>
    </InsightCard>
  );
};
