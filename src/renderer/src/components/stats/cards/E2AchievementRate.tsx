import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  achievementRate,
  E2_HUNTER_SHARE,
  type E2Game,
} from '../../../../../shared/domain/insights/dh/achievements';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { chartGroup, useInView } from '../../fx/chart';
import { CoverThumb } from '../kit/CoverStrip';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatHoursCompact, formatNumber, formatShare, formatWholeHours } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { toDhAchievements, toDhCatalogs } from './cabinetAdapter';
import { svgLabel, svgLabelStrong, useChartWidth } from './howYouFinishFormat';
import { toDhPlaythroughs } from './whatItCostsAdapter';

// E2 «LOGROS POR HORA»: ¿en qué juegos persigues los logros? Dispersión de
// cada juego con logros, catálogo conocido y horas: horas registradas (eje X,
// logarítmico: de 1 h a cientos) frente al % de su lista que tienes (eje Y).
// Los que pasan del 90 % («los persigues») brillan en fósforo; el que más
// horas tiene de ellos lleva su nombre. Debajo, los cazados con su ritmo.
// Cálculo: insights/dh/achievements.ts `achievementRate`.

const ID = 'cabinet.achievement-rate';
const TITLE = 'Achievements per hour';

// Geometría del SVG: el viewBox mide lo que mide la tarjeta (useChartWidth),
// así el texto sale a 12 px reales a cualquier ancho.
const H = 220;
const PAD = { left: 44, right: 16, top: 14, bottom: 30 };
const PLOT_H = H - PAD.top - PAD.bottom;
const MIN_HOURS = 1;

const Scatter = ({ points }: { points: readonly E2Game[] }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const { width: W, measure } = useChartWidth();
  const PLOT_W = W - PAD.left - PAD.right;
  const maxHours = Math.max(10, ...points.map((point) => point.hours));
  const logMax = Math.log10(maxHours);
  const logMin = Math.log10(MIN_HOURS);
  const x = (hours: number): number =>
    PAD.left +
    ((Math.log10(Math.max(MIN_HOURS, hours)) - logMin) / (logMax - logMin || 1)) * PLOT_W;
  const y = (share: number): number => PAD.top + (1 - share) * PLOT_H;
  const ticks = [1, 10, 100, 1000, 10000].filter((tick) => tick <= maxHours * 1.05);
  const hunters = points.filter((point) => (point.catalogShare ?? 0) >= E2_HUNTER_SHARE);
  const named = [...hunters].sort((a, b) => b.hours - a.hours || a.title.localeCompare(b.title))[0];
  const namedX = named ? x(named.hours) : 0;
  return (
    <div ref={measure} className="min-w-0">
      <svg
        ref={observe}
        data-inview={inView || undefined}
        viewBox={`0 0 ${W} ${H}`}
        className={cn('block h-auto w-full overflow-visible', chartGroup)}
        role="img"
        aria-label={`Share of each game's achievement list against hours played, ${points.length} games; ${hunters.length} past ${formatShare(E2_HUNTER_SHARE)}`}
      >
        {/* Rejilla: 0, 50, 90 (umbral) y 100 % */}
        {[0, 0.5, 1].map((share) => (
          <g key={share}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(share)}
              y2={y(share)}
              className="stroke-line"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(share) + 4}
              textAnchor="end"
              className={cn(svgLabel, 'tabular-nums')}
            >
              {formatShare(share)}
            </text>
          </g>
        ))}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(E2_HUNTER_SHARE)}
          y2={y(E2_HUNTER_SHARE)}
          className="stroke-phosphor/40"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        {ticks.map((tick) => (
          <text
            key={tick}
            x={x(tick)}
            y={H - 8}
            textAnchor={tick === MIN_HOURS ? 'start' : 'middle'}
            className={cn(svgLabel, 'tabular-nums')}
          >
            {formatWholeHours(tick)}
          </text>
        ))}
        {points.map((point, index) => {
          const hunter = (point.catalogShare ?? 0) >= E2_HUNTER_SHARE;
          return (
            <circle
              key={point.gameId}
              cx={x(point.hours)}
              cy={y(point.catalogShare ?? 0)}
              r={hunter ? 5.5 : 4}
              className={cn(
                'origin-center [transform-box:fill-box]',
                'animate-pop-in [animation-play-state:paused] group-data-inview/chart:[animation-play-state:running] motion-reduce:animate-none',
                hunter
                  ? 'fill-phosphor drop-shadow-[0_0_5px_rgb(255_179_71/0.55)]'
                  : 'fill-tube/55',
              )}
              style={{ animationDelay: `${Math.min(index, 40) * 12}ms` }}
            >
              <title>
                {`${point.title}: ${formatNumber(point.unlocked)} of ${formatNumber(point.catalogTotal ?? 0)} (${formatShare(point.catalogShare ?? 0)}) in ${formatHoursCompact(point.hours)}`}
              </title>
            </circle>
          );
        })}
        {named && (
          <text
            x={namedX > W / 2 ? namedX - 9 : namedX + 9}
            y={y(named.catalogShare ?? 0) + 22}
            textAnchor={namedX > W / 2 ? 'end' : 'start'}
            className={svgLabelStrong}
          >
            {`${named.title}: ${formatShare(named.catalogShare ?? 0)}`}
          </text>
        )}
      </svg>
    </div>
  );
};

export const E2AchievementRate = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const result = useMemo(
    () =>
      achievementRate(
        toDhAchievements(insights, []),
        toDhCatalogs(insights),
        toDhPlaythroughs(insights),
      ),
    [insights],
  );
  const covers = useMemo(
    () => new Map(insights.games.map((game) => [game.gameId, game.coverUrl])),
    [insights],
  );
  const hunters = [...result.hunters].sort(
    (a, b) => (b.perHour ?? 0) - (a.perHour ?? 0) || a.title.localeCompare(b.title),
  );

  const openDrilldown = (): void =>
    drilldown.open({
      title: TITLE,
      subtitle: 'Games with a known achievement list and hours, by share of the list',
      items: [...result.points]
        .sort(
          (a, b) => (b.catalogShare ?? 0) - (a.catalogShare ?? 0) || a.title.localeCompare(b.title),
        )
        .map((game) => ({
          key: game.gameId,
          gameId: game.gameId,
          title: game.title,
          coverUrl: covers.get(game.gameId) ?? null,
          value: formatShare(game.catalogShare ?? 0),
          detail: `${formatNumber(game.unlocked)} of ${formatNumber(game.catalogTotal ?? 0)} in ${formatHoursCompact(game.hours)}${game.perHour !== null ? ` · ${game.perHour.toFixed(1)} an hour` : ''}`,
        })),
    });

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={<SentenceText sentence={result.sentence} />}
      sample={{
        n: result.n,
        unit: 'game with achievements and hours',
        unitPlural: 'games with achievements and hours',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula: `For each game: achievements you have ÷ the size of its achievement lists (Steam and RetroAchievements together), against its hours (measured, imported and hand-logged). Past ${formatShare(E2_HUNTER_SHARE)} of the list, you are chasing them. The overall rate is every achievement in games with hours ÷ those hours.`,
        sample: `${formatNumber(result.points.length)} games with a known list and hours; ${formatNumber(result.games.length)} games with achievements in all`,
        exclusions: [
          'Games without a known achievement list or without hours (they stay out of the chart)',
          'Achievements count whatever their date: re-stamped unlocks are still yours',
        ],
      }}
      onDrilldown={openDrilldown}
      drilldownLabel="See the games"
    >
      <div className="@container">
        <div className="grid gap-x-8 gap-y-5 @min-[720px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <Scatter points={result.points} />
            <p className="mt-1 text-micro text-dust">
              Hours on a log scale · each dot is a game · dashed line:{' '}
              {formatShare(E2_HUNTER_SHARE)} of its list
            </p>
          </div>
          <section aria-label="Games you chase" className="min-w-0">
            <h4 className="mb-2 text-small font-semibold text-bone">
              {hunters.length > 0 ? 'Where you chase them' : 'Closest to the full list'}
            </h4>
            <ul className="flex flex-col divide-y divide-line">
              {(hunters.length > 0
                ? hunters
                : [...result.points].sort((a, b) => (b.catalogShare ?? 0) - (a.catalogShare ?? 0))
              )
                .slice(0, 5)
                .map((game) => (
                  <li key={game.gameId} className="flex min-w-0 items-center gap-3 py-1.5">
                    <CoverThumb
                      item={{ title: game.title, coverUrl: covers.get(game.gameId) ?? null }}
                      size="xs"
                    />
                    <span className="min-w-0 flex-1 text-small break-words text-bone">
                      {game.title}
                    </span>
                    <span className="flex-none text-micro text-dust tabular-nums">
                      {formatShare(game.catalogShare ?? 0)} · {formatHoursCompact(game.hours)}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        </div>
      </div>
    </InsightCard>
  );
};
