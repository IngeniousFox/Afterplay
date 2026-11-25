import type { StatsAchievementSeries } from '../../../../../shared/domain/statsInsights';
import type { UnlockHourGrid } from '../../../../../shared/domain/insights/hourGrid';
import { InsightCard, plural, formatNumber, formatShare, useDrilldown } from '../kit';
import { HourWeekGrid } from './A8A1HourWeekGrid';
import {
  peakLabel,
  unlockGridFor,
  unlocksByGame,
  yearOrNull,
  type GameRef,
  type PeriodYear,
} from './whenYouPlayedAdapter';

// A8 «Tu reloj, según tus logros»: la rejilla 7 × 24 hecha con la hora de
// cada logro con fecha fiable (desde 2012 en la biblioteca real), para ver
// los años sin sesiones medidas. Es RECONSTRUIDA: dice cuándo caen los
// logros, no cuánto juegas, y no se mezcla con A1 (medida).
//
// Responde a Year. Device no: un logro no lleva dispositivo, y la tarjeta lo
// dice en su línea de cobertura cuando hay uno elegido.
//
// Con `feature` es la pieza principal del capítulo (de lado a lado): la franja
// pico va de titular y la rejilla, con filas más altas. Es la que más historia
// tiene (logros desde 2012 frente a sesiones medidas desde 2026).

export const A8AchievementClock = ({
  unlocks,
  year,
  deviceSelected,
  achievements,
  games,
  feature = false,
}: {
  unlocks: UnlockHourGrid;
  year: PeriodYear;
  deviceSelected: boolean;
  achievements: readonly StatsAchievementSeries[];
  games: ReadonlyMap<string, GameRef>;
  feature?: boolean;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { grid, sample } = unlockGridFor(unlocks, year);
  const peak = grid?.peak ?? null;
  const since = year === 'all' ? ` since ${unlocks.firstYear}` : ` in ${year}`;

  const openDrilldown = (): void => {
    const items = unlocksByGame(achievements, yearOrNull(year)).map(({ gameId, count }) => {
      const game = games.get(gameId);
      return {
        key: gameId,
        gameId,
        title: game?.title ?? 'Unknown game',
        coverUrl: game?.coverUrl ?? null,
        value: plural(count, 'achievement'),
      };
    });
    drilldown.open({
      title: 'Achievements behind your clock',
      subtitle: `Achievements with a reliable unlock time${since}`,
      items,
    });
  };

  return (
    <InsightCard
      id="when-you-played.achievement-clock"
      title="Your clock, by achievements"
      coverage={`Reconstructed from achievement unlock times${deviceSelected ? ', on every device' : ''}`}
      variant={feature ? 'feature' : 'card'}
      headline={feature && peak ? peakLabel(peak) : undefined}
      conclusion={
        peak ? (
          feature ? (
            <>
              <b>{formatShare(peak.share)}</b> of your hours with an unlock fall in that slot, out
              of {formatNumber(sample.n)} dated achievements{since}.
            </>
          ) : (
            <>
              {formatNumber(sample.n)} dated achievements{since} land most on{' '}
              <b>{peakLabel(peak)}</b>.
            </>
          )
        ) : undefined
      }
      sample={{ n: sample.n, unit: 'dated achievement', min: sample.min }}
      empty={!grid || !peak}
      insufficientText={
        !grid || grid.total === 0
          ? `No achievements with a reliable date ${year === 'all' ? 'yet' : `in ${year}`}.`
          : undefined
      }
      howCalculated={{
        formula: (
          <>
            Each achievement with a reliable unlock time goes to its weekday and local hour. Several
            unlocks of the same game in the same hour count once, so a burst of forty doesn&apos;t
            outweigh forty evenings. The outlined slot is the three hours in a row with the most.
          </>
        ),
        exclusions: [
          'Achievements whose date is a rescue or import date, not the unlock',
          'Games without achievements, so it shows when achievements land, not how long you play',
          'Not filtered by device: achievements are not tied to a PC',
        ],
      }}
      onDrilldown={openDrilldown}
    >
      {grid && (
        <>
          <HourWeekGrid
            values={grid.values}
            peak={peak}
            label={
              peak
                ? `Achievement hours by weekday and hour. Busiest: ${peakLabel(peak)}.`
                : 'Achievement hours by weekday and hour.'
            }
            describeCell={(value) => ({
              value: formatNumber(value),
              unit: value === 1 ? ' hour' : ' hours',
              detail: value > 0 ? 'with at least one unlock' : 'No unlocks in this hour',
            })}
            size={feature ? 'lg' : 'md'}
          />
          {peak && (
            <p className="mt-3 text-small text-dust">
              {feature
                ? 'It shows when achievements land, not how long you play.'
                : `That slot holds ${formatShare(peak.share)} of your hours with an unlock. It shows when achievements land, not how long you play.`}
            </p>
          )}
        </>
      )}
    </InsightCard>
  );
};
