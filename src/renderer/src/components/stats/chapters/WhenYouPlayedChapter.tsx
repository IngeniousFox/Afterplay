import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  lengthSummaryFor,
  playedDayKeysOf,
  recordsFor,
  secondsByWeekdayOf,
  type SessionStats,
} from '../../../../../shared/domain/sessionStats';
import { currentStreak, longestStreak } from '../../../../../shared/domain/streaks';
import type { SessionWithGame } from '../../../../../shared/types';
import { textLinkClass } from '../../shell/controls';
import { ActivityHeatmap } from '../ActivityHeatmap';
import { hoursByMonthWindowSeconds } from '../chartWindows';
import { HoursByMonthChart } from '../HoursByMonthChart';
import { SessionLengthHistogram } from '../SessionLengthHistogram';
import { StreakCard } from '../StreakCard';
import { WhenDoYouPlayChart } from '../WhenDoYouPlayChart';
import type { Year } from '../YearPicker';
import {
  InsightLine,
  longestSessionHeadline,
  peakMonthHeadline,
  useHeadlineCandidate,
} from '../kit';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 1 DE OVERVIEW: «WHEN YOU PLAYED». El pulso del periodo, solo con
// sesiones MEDIDAS (cada gráfica lo dice en su línea de cobertura). Responde a
// Year y Device.
//
// SLOTS, en este orden (añade tu tarjeta en su sitio; ver kit/README.md):
//   1. Heatmap del año → Sessions                     [hecho]
//   2. A8 «Tu reloj, según tus logros»                 [hueco: después del heatmap]
//   3. A1 «Mapa hora × día de la semana»              [hueco]
//   4. Horas por mes + día de la semana                [hecho]
//   5. Duración de sesión + racha                      [hecho]
//   6. A3 «¿Monógamo o picoteador?»                    [hueco]
//   7. A5 «Constancia, sin culpa»                      [hueco; sustituirá a la racha]
//   8. H5 «Días para el recuerdo»                      [hueco]
//   9. Enlace «More detail in Sessions»                [hecho, siempre el último]
//
// Las gráficas sin datos del periodo se reducen a UNA línea al final.

export type WhenYouPlayedChapterProps = {
  year: Year;
  deviceId: string | null;
  sessionStats: SessionStats;
  heatmapSessions: SessionWithGame[];
  coverage: string;
};

const periodText = (year: Year): string => (year === 'all' ? 'yet' : `in ${year}`);

export const WhenYouPlayedChapter = ({
  year,
  deviceId,
  sessionStats,
  heatmapSessions,
  coverage,
}: WhenYouPlayedChapterProps): React.JSX.Element => {
  const presence = useMemo(() => {
    const dayKeys = playedDayKeysOf(sessionStats);
    const streakValue = year === 'all' ? currentStreak(dayKeys) : longestStreak(dayKeys, year);
    return {
      heatmap: heatmapSessions.length > 0,
      months: hoursByMonthWindowSeconds(sessionStats, year) > 0,
      streak: streakValue > 0,
      bestStreak: longestStreak(dayKeys),
      weekdays: secondsByWeekdayOf(sessionStats, year).some((seconds) => seconds > 0),
      lengths: lengthSummaryFor(sessionStats, year).total > 0,
    };
  }, [sessionStats, heatmapSessions, year]);

  // Titulares: la sesión más larga frente a la habitual y el mes más cargado.
  const { longest } = recordsFor(sessionStats, year);
  useHeadlineCandidate(
    'when-you-played.longest-session',
    longestSessionHeadline(longest, lengthSummaryFor(sessionStats, year).medianSec),
  );
  useHeadlineCandidate('when-you-played.peak-month', peakMonthHeadline(sessionStats.days, year));

  const lines: { id: string; title: string; text: string }[] = [];
  if (!presence.heatmap)
    lines.push({
      id: 'heatmap',
      title: 'Activity',
      text: `No measured sessions ${periodText(year)}.`,
    });
  if (!presence.months)
    lines.push({
      id: 'hours-per-month',
      title: 'Hours per month',
      text: `No measured hours ${year === 'all' ? 'in the last 12 months' : `in ${year}`}.`,
    });
  if (!presence.streak)
    lines.push({
      id: 'streak',
      title: 'Daily streak',
      text:
        presence.bestStreak > 0
          ? year === 'all'
            ? `No run going right now. Your best is ${presence.bestStreak} ${presence.bestStreak === 1 ? 'day' : 'days'}.`
            : `No multi-day run in ${year}.`
          : 'Starts with your first measured session.',
    });
  if (!presence.weekdays)
    lines.push({
      id: 'weekdays',
      title: 'When do you play?',
      text: `No measured hours ${periodText(year)}.`,
    });
  if (!presence.lengths)
    lines.push({
      id: 'session-length',
      title: 'Session length',
      text: `No closed sessions ${periodText(year)}.`,
    });

  const sessionsHref = deviceId ? `/sessions?device=${encodeURIComponent(deviceId)}` : '/sessions';

  return (
    <ChapterSection
      id="when-you-played"
      title="When you played"
      description="Days, months and habits, from the sessions Afterplay measured."
      order={1}
    >
      {/* 1. Heatmap */}
      {presence.heatmap && (
        <ActivityHeatmap sessions={heatmapSessions} year={year} coverage={coverage} />
      )}
      {/* 2-3. Huecos A8 y A1 */}
      {/* 4. Horas por mes + día de la semana (dos barras de la misma altura) */}
      <ChapterRow>
        {presence.months && (
          <HoursByMonthChart stats={sessionStats} year={year} coverage={coverage} />
        )}
        {presence.weekdays && (
          <WhenDoYouPlayChart stats={sessionStats} year={year} coverage={coverage} />
        )}
      </ChapterRow>
      {/* 5. Duración de sesión + racha */}
      <ChapterRow layout="halves">
        {presence.lengths && (
          <SessionLengthHistogram
            stats={sessionStats}
            year={year}
            variant="overview"
            coverage={coverage}
          />
        )}
        {presence.streak && <StreakCard stats={sessionStats} year={year} coverage={coverage} />}
      </ChapterRow>
      {/* 6-8. Huecos A3, A5 y H5 */}
      {lines.length > 0 && (
        <div className="flex flex-col gap-2">
          {lines.map((line) => (
            <InsightLine
              key={line.id}
              id={`when-you-played.${line.id}`}
              title={line.title}
              text={line.text}
            />
          ))}
        </div>
      )}
      {/* 9. Enlace a Sessions */}
      <Link
        to={sessionsHref}
        className={cn(
          textLinkClass,
          'afterplay-stats-sessions-link inline-flex w-fit items-center gap-1.5 text-body',
        )}
      >
        More detail in Sessions: every session, day by day
        <ArrowRight size={15} aria-hidden />
      </Link>
    </ChapterSection>
  );
};
