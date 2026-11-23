import { useQueries } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { GameId } from '../../../../../shared/entityIds';
import {
  E3_MIN_YEARS,
  rarestPerYear,
  type E3Year,
} from '../../../../../shared/domain/insights/dh/achievements';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import type { AchievementsOverview } from '../../../../../shared/types';
import { queryKeys } from '../../../hooks/queryKeys';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { useInView } from '../../fx/chart';
import { StatCard } from '../StatCard';
import { InsightCard, InsightLine } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatDay, formatNumber } from '../kit/format';
import { insufficientLine } from '../kit/sample';
import { SentenceText } from './costsCabinetText';
import { toRarestCandidates, yearsWithUnlocks } from './cabinetAdapter';

// E3 «LA LÍNEA DE TUS HAZAÑAS»: un logro por año, el más raro (menor % de
// jugadores) con fecha fiable. Una fila de medallas por año con su rareza
// encima; la hazaña más rara de todas brilla. Pulsar una medalla abre el
// juego con ese logro señalado.
//
// Datos: el DTO no trae nombre ni rareza por logro, así que los candidatos
// salen de la vista de logros de CADA año (`hallOfFame`, los más raros de ese
// año con fecha fiable; ver cabinetAdapter). Es la consulta más cara de la
// app: se piden solo cuando la tarjeta se acerca a la pantalla y quedan en la
// misma caché que usa Overview al elegir un año.

const ID = 'cabinet.rarest-per-year';
const TITLE = 'The line of your feats';

type Hall = AchievementsOverview['hallOfFame'];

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
  unlockedByYear,
  onOpenGame,
}: {
  insights: StatsInsights;
  unlockedByYear: AchievementsOverview['unlockedByYear'] | undefined;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const years = useMemo(() => yearsWithUnlocks(unlockedByYear), [unlockedByYear]);
  const tooFew = years.length < E3_MIN_YEARS;

  const halls = useQueries({
    queries: years.map((year) => ({
      queryKey: queryKeys.achievements.overview(year),
      queryFn: () => window.api.achievements.getOverview(year),
      staleTime: Infinity,
      enabled: inView && !tooFew,
    })),
    combine: (results) => ({
      done: results.length > 0 && results.every((result) => result.data !== undefined),
      halls: results.map((result) => result.data?.hallOfFame ?? ([] as Hall)),
    }),
  });

  const { result, entries } = useMemo(() => {
    const entries = new Map<string, Hall[number]>();
    for (const hall of halls.halls)
      for (const entry of hall) entries.set(String(entry.achievementId), entry);
    return {
      result: rarestPerYear(
        toRarestCandidates(
          halls.halls.map((hall) =>
            hall.map((entry) => ({
              achievementId: String(entry.achievementId),
              gameId: String(entry.gameId),
              gameTitle: entry.gameTitle,
              displayName: entry.displayName,
              globalPercent: entry.globalPercent,
              unlockedAt: entry.unlockedAt ? new Date(entry.unlockedAt) : null,
            })),
          ),
        ),
      ),
      entries,
    };
  }, [halls.halls]);

  if (tooFew) {
    return (
      <InsightLine
        id={ID}
        title={TITLE}
        text={insufficientLine({
          n: years.length,
          unit: 'year with dated achievements',
          unitPlural: 'years with dated achievements',
          min: E3_MIN_YEARS,
        })}
      />
    );
  }
  if (!halls.done) {
    return (
      <div ref={observe}>
        <StatCard
          className="flex min-h-[180px] flex-col"
          dataAttributes={{ 'data-insight': ID, 'data-insight-state': 'loading' }}
        >
          <h3 className="text-[16px] leading-tight font-semibold text-bone">{TITLE}</h3>
          <p className="mt-2 text-small text-dust">Looking for the rarest feat of each year…</p>
        </StatCard>
      </div>
    );
  }

  const covers = new Map(insights.games.map((game) => [game.gameId, game.coverUrl]));
  const open = (year: E3Year): void => {
    const entry = entries.get(year.achievementId);
    if (entry) requestAchievementFlash(entry.achievementId);
    onOpenGame((entry?.gameId ?? year.gameId) as GameId);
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
