import type { SessionHourGrid } from '../../../../../shared/domain/insights/hourGrid';
import { formatHours, formatShare, InsightCard, useDrilldown } from '../kit';
import { HourWeekGrid } from './A8A1HourWeekGrid';
import { noSessionsLine, peakLabel, type GameRef, type PeriodYear } from './whenYouPlayedAdapter';

// A1 «Mapa hora × día de la semana»: los segundos de las sesiones MEDIDAS
// repartidos por minuto real en una rejilla 7 × 24 (una sesión de 23:30 a
// 02:00 pinta tres celdas, dos de ellas en el día siguiente). Las horas
// manuales no tienen reloj y no entran. Responde a Year y Device.
//
// Con `feature` (cuando A8 no tiene muestra en el periodo) es la pieza
// principal del capítulo: la franja pico de titular y la rejilla más alta.

export const A1SessionHourMap = ({
  grid,
  year,
  coverage,
  secondsByGame,
  games,
  feature = false,
}: {
  grid: SessionHourGrid;
  year: PeriodYear;
  coverage: string;
  /** Segundos medidos de cada juego en el periodo (desglose). */
  secondsByGame: ReadonlyMap<string, number>;
  games: ReadonlyMap<string, GameRef>;
  feature?: boolean;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const peak = grid.peak;

  const openDrilldown = (): void => {
    const items = [...secondsByGame]
      .sort((a, b) => b[1] - a[1])
      .map(([gameId, seconds]) => {
        const game = games.get(gameId);
        return {
          key: gameId,
          gameId,
          title: game?.title ?? 'Unknown game',
          coverUrl: game?.coverUrl ?? null,
          value: formatHours(seconds / 3600),
          sessions: true as const,
        };
      });
    drilldown.open({
      title: 'Games on your hour map',
      subtitle: `Measured sessions ${year === 'all' ? 'in every year' : `in ${year}`}`,
      items,
    });
  };

  return (
    <InsightCard
      id="when-you-played.hour-map"
      title="Hour by weekday"
      coverage={coverage}
      variant={feature ? 'feature' : 'card'}
      headline={feature && peak ? peakLabel(peak) : undefined}
      conclusion={
        peak ? (
          feature ? (
            <>
              <b>{formatShare(peak.share)}</b> of your measured time lands in that slot.
            </>
          ) : (
            <>
              Busiest slot: <b>{peakLabel(peak)}</b>, {formatShare(peak.share)} of the measured
              time.
            </>
          )
        ) : undefined
      }
      insufficientText={noSessionsLine(grid.sample.n, year)}
      sample={{ n: grid.sample.n, unit: 'measured session', min: grid.sample.min }}
      empty={!peak && grid.sample.enough}
      howCalculated={{
        formula: (
          <>
            Every minute of a measured session goes to the weekday and local hour it was played in,
            so a session from 23:30 to 02:00 paints three cells and the last two land on the next
            day. The outlined slot is the three hours in a row with the most time.
          </>
        ),
        exclusions: [
          'Hours logged by hand and sessions imported from Afterplay 1.x: they have no clock',
          'Sessions still running',
        ],
      }}
      onDrilldown={openDrilldown}
    >
      <HourWeekGrid
        values={grid.values}
        peak={peak}
        label={
          peak
            ? `Measured time by weekday and hour. Busiest: ${peakLabel(peak)}.`
            : 'Measured time by weekday and hour.'
        }
        describeCell={(seconds) => ({
          value: formatHours(seconds / 3600),
          detail:
            seconds > 0 && grid.totalSeconds > 0
              ? `${formatShare(seconds / grid.totalSeconds)} of the measured time`
              : 'Nothing measured in this hour',
        })}
        size={feature ? 'lg' : 'md'}
      />
      <p className="mt-3 text-small text-dust">
        {formatHours(grid.totalSeconds / 3600)} measured. Sessions that cross midnight paint both
        days.
      </p>
    </InsightCard>
  );
};
