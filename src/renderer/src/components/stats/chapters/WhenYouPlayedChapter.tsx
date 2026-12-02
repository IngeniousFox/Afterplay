import { ArrowRight } from 'lucide-react';
import { Children, Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  lengthSummaryFor,
  recordsFor,
  secondsByWeekdayOf,
  type SessionStats,
} from '../../../../../shared/domain/sessionStats';
import { consistency } from '../../../../../shared/domain/insights/consistency';
import { focus } from '../../../../../shared/domain/insights/focus';
import { sessionHourGrid, unlockHourGrid } from '../../../../../shared/domain/insights/hourGrid';
import { biggestDays } from '../../../../../shared/domain/insights/dh/records';
import { controllerShareOf } from '../../../../../shared/domain/insights/controllerShare';
import type { SessionWithGame } from '../../../../../shared/types';
import { useAllSessions } from '../cards/useAllSessions';
import { useStatsInsights } from '../../../hooks/stats';
import { useDayNow } from '../../../hooks/useDayNow';
import { textLinkClass } from '../../shell/controls';
import { ActivityHeatmap } from '../ActivityHeatmap';
import { hoursByMonthWindowSeconds } from '../chartWindows';
import { HoursByMonthChart } from '../HoursByMonthChart';
import { SessionLengthHistogram } from '../SessionLengthHistogram';
import { WhenDoYouPlayChart } from '../WhenDoYouPlayChart';
import type { Year } from '../YearPicker';
import {
  InsightLine,
  longestSessionHeadline,
  peakMonthHeadline,
  useHeadlineCandidate,
} from '../kit';
import { A1SessionHourMap } from '../cards/A1SessionHourMap';
import { A3FocusWeeks } from '../cards/A3FocusWeeks';
import { A5Consistency } from '../cards/A5Consistency';
import { A8AchievementClock } from '../cards/A8AchievementClock';
import { ControllerOrKeyboard } from '../cards/ControllerOrKeyboard';
import { H5MemorableDays } from '../cards/H5MemorableDays';
import {
  closedMeasuredSessions,
  gameRefsOf,
  memorableDays,
  secondsByGame,
  toDhSessions,
  toInsightSessions,
  toInsightUnlocks,
  unlockGridFor,
  yearOrNull,
  type GameRef,
} from '../cards/whenYouPlayedAdapter';
import {
  biggestDayHeadline,
  consistencyHeadline,
  focusHeadline,
} from '../cards/whenYouPlayedHeadlines';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 1 DE OVERVIEW: «WHEN YOU PLAYED». El pulso del periodo, sobre todo
// con sesiones MEDIDAS (cada gráfica lo dice en su línea de cobertura); A8 es
// la excepción reconstruida (logros) y lo dice. Responde a Year y Device.
//
// SLOTS, en este orden (ver kit/README.md). Jerarquía: UNA pieza manda (la
// rejilla con más historia, de lado a lado), tres van sin caja sobre el fondo
// (A3, A5, H5) y el resto son tarjetas de anchos distintos.
//   1. Pieza principal: A8 «Tu reloj, según tus logros» (feature); si A8 no
//      tiene muestra en el periodo, A1 ocupa su sitio      [hecho]
//   2. Heatmap del año → Sessions                         [hecho]
//   3. La otra rejilla (A1, o A8) · A3 «¿Monógamo o picoteador?» sin caja [hecho]
//   4. Horas por mes + día de la semana                   [hecho]
//   5. A5 «Constancia, sin culpa» sin caja · duración de sesión [hecho]
//   5b. «Controller or keyboard»: el reparto con mando del periodo, solo de
//      las sesiones que tienen el dato (esquema 2, §10.9) [hecho]
//   6. H5 «Días para el recuerdo», sin caja y con portadas [hecho]
//   7. Enlace «More detail in Sessions»                   [hecho, siempre el último]
//
// Las tarjetas nuevas leen TODAS las sesiones medidas una vez (una consulta
// para todos los años) y filtran Year y Device aquí, en el renderer. Las
// gráficas o tarjetas sin datos o sin muestra del periodo se reducen a UNA
// línea al final.

export type WhenYouPlayedChapterProps = {
  year: Year;
  deviceId: string | null;
  sessionStats: SessionStats;
  heatmapSessions: SessionWithGame[];
  coverage: string;
};

const periodText = (year: Year): string => (year === 'all' ? 'yet' : `in ${year}`);

/**
 * Una fila de dos piezas de anchos distintos (1.6 / 1) a partir de 1180 px.
 * `narrow-first` invierte el orden de las columnas para no repetir la misma
 * forma dos filas seguidas. Con una sola pieza, ancho completo; sin ninguna,
 * nada.
 */
const PairRow = ({
  order = 'wide-first',
  children,
}: {
  order?: 'wide-first' | 'narrow-first';
  children?: React.ReactNode;
}): React.JSX.Element | null => {
  const count = Children.toArray(children).length;
  if (count === 0) return null;
  return (
    <div
      className={cn(
        'afterplay-stats-split grid gap-x-8 gap-y-4',
        count > 1 &&
          (order === 'wide-first'
            ? 'min-[1180px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'
            : 'min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]'),
      )}
    >
      {children}
    </div>
  );
};

export const WhenYouPlayedChapter = ({
  year,
  deviceId,
  sessionStats,
  heatmapSessions,
  coverage,
}: WhenYouPlayedChapterProps): React.JSX.Element => {
  // El día de juego de ahora: cambia a las 06:00 con Stats abierta (REL-H2).
  const dayNow = useDayNow('play');
  const today = useMemo(() => new Date(dayNow), [dayNow]);
  const presence = useMemo(
    () => ({
      heatmap: heatmapSessions.length > 0,
      months: hoursByMonthWindowSeconds(sessionStats, year, today) > 0,
      weekdays: secondsByWeekdayOf(sessionStats, year).some((seconds) => seconds > 0),
      lengths: lengthSummaryFor(sessionStats, year).total > 0,
    }),
    [sessionStats, heatmapSessions, year, today],
  );

  // Todas las sesiones (la consulta compartida de la pantalla) y los logros
  // del DTO compartido.
  const { data: allSessions } = useAllSessions();
  const { insights, isLoading: insightsLoading } = useStatsInsights();
  const periodYear = yearOrNull(year);

  const sessionModel = useMemo(() => {
    if (!allSessions) return null;
    const rows = closedMeasuredSessions(allSessions, deviceId);
    const insightSessions = toInsightSessions(rows);
    const dhSessions = toDhSessions(rows);
    const now = today.getTime();
    const h5 = biggestDays(dhSessions, periodYear === null ? {} : { year: periodYear });
    return {
      rows,
      insightSessions,
      dhSessions,
      now,
      hourGrid: sessionHourGrid(insightSessions, periodYear),
      focus: focus(insightSessions, periodYear),
      consistency: consistency(insightSessions, now, periodYear),
      h5,
      h5Days: memorableDays(h5, rows),
      secondsByGame: secondsByGame(rows, periodYear),
      controller: controllerShareOf(rows, periodYear),
    };
  }, [allSessions, deviceId, periodYear, today]);

  const unlocks = useMemo(
    () => unlockHourGrid(toInsightUnlocks(insights.achievements)),
    [insights],
  );

  const games = useMemo(() => {
    const refs = new Map<string, GameRef>();
    for (const game of insights.games)
      refs.set(game.gameId, { gameId: game.gameId, title: game.title, coverUrl: game.coverUrl });
    if (sessionModel)
      for (const [id, ref] of gameRefsOf(sessionModel.rows)) if (!refs.has(id)) refs.set(id, ref);
    return refs;
  }, [insights, sessionModel]);

  // Titulares: la sesión más larga frente a la habitual y el mes más cargado,
  // y del año frente a tus otros años: constancia, foco y el día más grande.
  const { longest } = recordsFor(sessionStats, year);
  useHeadlineCandidate(
    'when-you-played.longest-session',
    longestSessionHeadline(longest, lengthSummaryFor(sessionStats, year).medianSec),
  );
  useHeadlineCandidate('when-you-played.peak-month', peakMonthHeadline(sessionStats.days, year));
  const periodHeadlines = useMemo(
    () =>
      sessionModel
        ? {
            consistency: consistencyHeadline(sessionModel.insightSessions, sessionModel.now, year),
            focus: focusHeadline(sessionModel.insightSessions, year),
            biggestDay: biggestDayHeadline(sessionModel.dhSessions, year),
          }
        : null,
    [sessionModel, year],
  );
  useHeadlineCandidate('when-you-played.consistency', periodHeadlines?.consistency ?? null);
  useHeadlineCandidate('when-you-played.focus', periodHeadlines?.focus ?? null);
  useHeadlineCandidate('when-you-played.biggest-day', periodHeadlines?.biggestDay ?? null);

  // Cada tarjeta nueva va en su fila si tiene muestra; si no, es una línea
  // más al final del capítulo.
  const ready = {
    a8: !insightsLoading && unlockGridFor(unlocks, year).sample.enough,
    a1: sessionModel?.hourGrid.sample.enough ?? false,
    a5: sessionModel?.consistency.sample.enough ?? false,
    a3: sessionModel?.focus.sample.enough ?? false,
    h5: sessionModel?.h5.enough ?? false,
    controller: sessionModel?.controller.sample.enough ?? false,
  };

  // La pieza principal: el reloj de logros (desde 2012) si tiene muestra en el
  // periodo; si no, el mapa de las sesiones medidas.
  const featured: 'a8' | 'a1' | null = ready.a8 ? 'a8' : ready.a1 ? 'a1' : null;

  const a8 = !insightsLoading && (
    <A8AchievementClock
      feature={featured === 'a8'}
      unlocks={unlocks}
      year={year}
      deviceSelected={deviceId !== null}
      achievements={insights.achievements}
      games={games}
    />
  );
  const a1 = sessionModel && (
    <A1SessionHourMap
      feature={featured === 'a1'}
      grid={sessionModel.hourGrid}
      year={year}
      coverage={coverage}
      secondsByGame={sessionModel.secondsByGame}
      games={games}
    />
  );
  const a5 = sessionModel && (
    <A5Consistency
      result={sessionModel.consistency}
      year={year}
      coverage={coverage}
      sessions={sessionModel.rows}
      games={games}
    />
  );
  const a3 = sessionModel && (
    <A3FocusWeeks
      result={sessionModel.focus}
      year={year}
      coverage={coverage}
      secondsByGame={sessionModel.secondsByGame}
      games={games}
    />
  );
  const h5 = sessionModel && (
    <H5MemorableDays
      result={sessionModel.h5}
      days={sessionModel.h5Days}
      year={year}
      deviceId={deviceId}
      coverage={coverage}
    />
  );

  const controller = sessionModel && (
    <ControllerOrKeyboard sessions={sessionModel.rows} year={year} games={games} />
  );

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
  const shortCards = (
    [
      ['a8', !ready.a8 && a8],
      ['a1', !ready.a1 && a1],
      ['a5', !ready.a5 && a5],
      ['a3', !ready.a3 && a3],
      ['h5', !ready.h5 && h5],
      ['controller', !ready.controller && controller],
    ] as const
  ).filter(([, card]) => Boolean(card));

  const sessionsHref = deviceId ? `/sessions?device=${encodeURIComponent(deviceId)}` : '/sessions';

  return (
    <ChapterSection
      id="when-you-played"
      title="When you played"
      description="Days, hours and habits, from the sessions Afterplay measured and the achievements you unlocked."
      order={1}
    >
      {/* 1. La pieza principal */}
      {featured === 'a8' && a8}
      {featured === 'a1' && a1}
      {/* 2. Heatmap */}
      {presence.heatmap && (
        <ActivityHeatmap sessions={heatmapSessions} year={year} coverage={coverage} />
      )}
      {/* 3. La otra rejilla (A1 medida o A8 reconstruida) y A3, sin caja */}
      <PairRow>
        {featured === 'a8' && ready.a1 && a1}
        {ready.a3 && a3}
      </PairRow>
      {/* 4. Horas por mes + día de la semana (dos barras de la misma altura) */}
      <ChapterRow>
        {presence.months && (
          <HoursByMonthChart stats={sessionStats} year={year} coverage={coverage} />
        )}
        {presence.weekdays && (
          <WhenDoYouPlayChart stats={sessionStats} year={year} coverage={coverage} />
        )}
      </ChapterRow>
      {/* 5. A5 sin caja (sustituye a la racha) y la duración de sesión */}
      <PairRow order="narrow-first">
        {ready.a5 && a5}
        {presence.lengths && (
          <SessionLengthHistogram
            stats={sessionStats}
            year={year}
            variant="overview"
            coverage={coverage}
          />
        )}
      </PairRow>
      {/* 5b. Con mando o con teclado */}
      {ready.controller && controller}
      {/* 6. H5, sin caja y con portadas */}
      {ready.h5 && h5}
      {(lines.length > 0 || shortCards.length > 0) && (
        <div className="flex flex-col gap-2">
          {lines.map((line) => (
            <InsightLine
              key={line.id}
              id={`when-you-played.${line.id}`}
              title={line.title}
              text={line.text}
            />
          ))}
          {shortCards.map(([key, card]) => (
            <Fragment key={key}>{card}</Fragment>
          ))}
        </div>
      )}
      {/* 8. Enlace a Sessions */}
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
