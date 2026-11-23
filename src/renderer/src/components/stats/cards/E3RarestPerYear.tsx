import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import { rarestPerYear, type E3Year } from '../../../../../shared/domain/insights/dh/achievements';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatDay, formatNumber } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { toFeatCandidates } from './cabinetAdapter';

// E3 «LA LÍNEA DE TUS HAZAÑAS»: un logro por año, el más raro (menor % de
// jugadores) con fecha fiable. Una fila de medallas por año con su rareza
// encima; la hazaña más rara de todas brilla. Pulsar una medalla abre el
// juego con ese logro señalado.
//
// Datos: el DTO trae una lista corta de candidatos por año (`feats`, los más
// raros con fecha fiable, con nombre y rareza); ver cabinetAdapter.

const ID = 'cabinet.rarest-per-year';
const TITLE = 'The line of your feats';

const percentLabel = (percent: number): string =>
  `${percent < 10 ? percent.toFixed(1) : formatNumber(percent)}%`;

const Timeline = ({
  years,
  rarest,
  onOpen,
}: {
  years: readonly E3Year[];
  rarest: E3Year | null;
  onOpen: (year: E3Year) => void;
}): React.JSX.Element => {
  const [selected, setSelected] = useState<number | null>(null);
  const shown = years.find((year) => year.year === selected) ?? rarest ?? years[years.length - 1];
  return (
    <div className="min-w-0">
      <div
        className="mb-4 flex min-h-11 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2"
        aria-live="polite"
      >
        {shown && (
          <>
            <div className="min-w-0">
              <span className="block text-micro font-semibold text-dust">
                {selected === null ? 'Rarest of all' : `Rarest of ${shown.year}`}
              </span>
              <strong className="block text-small font-semibold break-words text-bone">
                {shown.name} <span className="font-normal text-dust">· {shown.gameTitle}</span>
              </strong>
            </div>
            <div className="text-right">
              <strong className="block font-display text-[20px] leading-none font-bold text-phosphor tabular-nums">
                {percentLabel(shown.globalPercent)}
              </strong>
              <small className="mt-0.5 block text-micro text-dust tabular-nums">
                of players · {formatDay(shown.unlockedAt)}
              </small>
            </div>
          </>
        )}
      </div>
      <ol className="relative flex flex-wrap" onMouseLeave={() => setSelected(null)}>
        {/* El hilo que une las medallas. */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-[45px] right-[28px] left-[28px] h-px bg-line-strong"
        />
        {years.map((year, index) => {
          const isRarest =
            year.achievementId === rarest?.achievementId && year.year === rarest.year;
          const isSelected = selected === year.year;
          return (
            <li key={year.year} className="flex min-w-14 flex-1 justify-center">
              <button
                type="button"
                onClick={() => onOpen(year)}
                onMouseEnter={() => setSelected(year.year)}
                onFocus={() => setSelected(year.year)}
                onBlur={() => setSelected(null)}
                aria-label={`${year.year}: ${year.name} in ${year.gameTitle}, ${percentLabel(year.globalPercent)} of players`}
                className={cn(
                  'group/feat flex flex-col items-center gap-1.5 rounded-sm px-1 pt-0.5 pb-1 outline-hidden',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                )}
              >
                <span
                  className={cn(
                    'text-micro tabular-nums',
                    isRarest
                      ? 'font-semibold text-phosphor'
                      : 'text-dust group-hover/feat:text-bone',
                  )}
                >
                  {percentLabel(year.globalPercent)}
                </span>
                <span
                  className={cn(
                    'relative flex size-8 items-center justify-center rounded-full border',
                    'animate-pop-in motion-reduce:animate-none',
                    'transition-[scale,border-color,background-color] duration-150 group-hover/feat:scale-110 motion-reduce:transition-none',
                    isRarest
                      ? 'border-phosphor bg-phosphor text-ink shadow-[0_0_14px_rgb(255_179_71/0.6)]'
                      : isSelected
                        ? 'border-bone bg-raised text-bone'
                        : 'border-line-strong bg-raised text-dust',
                  )}
                  style={{ animationDelay: `${index * 45}ms` }}
                >
                  <Check size={15} strokeWidth={2.5} aria-hidden />
                </span>
                <span
                  className={cn(
                    'text-micro tabular-nums',
                    isRarest || isSelected ? 'font-semibold text-bone' : 'text-dust',
                  )}
                >
                  {year.year}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export const E3RarestPerYear = ({
  insights,
  onOpenGame,
}: {
  insights: StatsInsights;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const result = useMemo(() => rarestPerYear(toFeatCandidates(insights)), [insights]);

  const covers = new Map(insights.games.map((game) => [game.gameId, game.coverUrl]));
  const open = (year: E3Year): void => {
    requestAchievementFlash(year.achievementId as AchievementId);
    onOpenGame(year.gameId as GameId);
  };
  const openDrilldown = (): void =>
    drilldown.open({
      title: TITLE,
      subtitle: 'Your rarest achievement of each year, dated unlocks only',
      items: [...result.years].reverse().map((year) => ({
        key: `${year.year}`,
        gameId: year.gameId,
        title: year.gameTitle,
        coverUrl: covers.get(year.gameId) ?? null,
        value: percentLabel(year.globalPercent),
        detail: `${year.year} · ${year.name}`,
      })),
    });

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      conclusion={<SentenceText sentence={result.sentence} plain={['name', 'game', 'year']} />}
      sample={{
        n: result.n,
        unit: 'year with rated achievements',
        unitPlural: 'years with rated achievements',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula:
          'For each year, the unlock with the lowest share of players who have it (Steam or RetroAchievements global percentage). Ties go to the earlier unlock.',
        exclusions: [
          'Unlocks without a reliable date (re-stamped on import): they never make a year',
          'Achievements without a known global percentage',
        ],
      }}
      onDrilldown={openDrilldown}
      drilldownLabel="See the feats"
    >
      <Timeline years={result.years} rarest={result.rarest} onOpen={open} />
    </InsightCard>
  );
};
