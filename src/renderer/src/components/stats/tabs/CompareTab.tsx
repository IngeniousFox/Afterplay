import { useMemo } from 'react';
import { compareYears, yearPhrases } from '../../../../../shared/domain/insights/dh/yearMetrics';
import { tagFingerprint } from '../../../../../shared/domain/insights/tagFingerprint';
import { EMPTY_SESSION_STATS } from '../../../../../shared/domain/sessionStats';
import { useGames } from '../../../hooks/games';
import { useDayNow } from '../../../hooks/useDayNow';
import { useSpendEvents } from '../../../hooks/spend';
import { useStateEvents } from '../../../hooks/stateEvents';
import { useAllSessions } from '../cards/useAllSessions';
import { useSessionStats, useStatsInsights } from '../../../hooks/stats';
import { YearPicker } from '../YearPicker';
import {
  H1Differences,
  H1Heatmaps,
  H1Metrics,
  H1TopGames,
  H1YearPhrases,
  YearKey,
  type YearTop,
} from '../cards/H1CompareYears';
import {
  defaultYearPair,
  hoursByGameInYear,
  measuredDaysOfYear,
  measuredGamesOfYear,
  officialYears,
  topGamesOfYear,
  toYearInput,
  controllerDumbbellRow,
} from '../cards/compareAdapter';
import { toInsightLibrary, toInsightPlaythroughs } from '../cards/whatsNextAdapter';
import { ChapterRow } from '../chapters/ChapterSection';
import { InsightLine, formatHoursCompact, type DrilldownItem } from '../kit';

// LA PESTAÑA COMPARE (H1): dos años frente a frente, con su propio par de
// selectores (no el filtro Year de la cabecera). Los años candidatos son los
// mismos que los del selector de la cabecera (prop `years`, de mayor a menor);
// por defecto, el último frente al anterior.
//
//   · Arriba y sin caja, la cara de cada año: las portadas de su top 3,
//     enfrentadas, con su huella de etiquetas
//   · Lo que más cambió (las tres diferencias), también sin caja
//   · Lado a lado: las mancuernas de las ~12 métricas de `compareYears`, la
//     tabla de apoyo
//   · Cómo destacó cada año frente a tu historia (`yearPhrases`), ancha, y
//     los mini heatmaps de lo medido, estrechos
//
// Con menos de dos años con actividad: una línea.

const EMPTY_SESSIONS: never[] = [];

const hrs = formatHoursCompact;

export const CompareTab = ({
  years,
  chosen,
  onChoose: setChosen,
}: {
  years: readonly number[];
  /** The pair picked here; the Stats screen keeps it across tabs (P3-H12). */
  chosen: { a: number; b: number } | null;
  onChoose: (pair: { a: number; b: number }) => void;
}): React.JSX.Element => {
  const pair = defaultYearPair(years);
  // «Este año va a medias» cambia con el día de juego (06:00) con Compare abierta.
  const now = useDayNow('play');
  const { insights } = useStatsInsights();
  const { data: games = [] } = useGames();
  const { data: sessions = EMPTY_SESSIONS } = useAllSessions(pair !== null);
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStats();
  const { data: spendEvents = [] } = useSpendEvents();
  const { data: stateEvents = [] } = useStateEvents();

  // El par elegido solo vale si sus años siguen en la lista.
  const valid =
    chosen && years.includes(chosen.a) && years.includes(chosen.b) && chosen.a !== chosen.b
      ? chosen
      : null;
  const yearA = valid?.a ?? pair?.[0] ?? 0;
  const yearB = valid?.b ?? pair?.[1] ?? 0;

  const base = useMemo(() => {
    // P2-H7: hours, games, finished and cost per hour are Overview's.
    const input = {
      ...toYearInput(insights, games, sessions),
      official: officialYears(games, sessionStats, spendEvents, stateEvents),
    };
    const titles = new Map(insights.games.map((game) => [game.gameId, game.title]));
    const covers = new Map(insights.games.map((game) => [game.gameId, game.coverUrl]));
    const firstMeasured = input.sessions
      .filter((session) => session.measured && (session.durationSec ?? 0) > 0)
      .reduce<number | null>(
        (first, session) =>
          first === null
            ? session.startedAt.getTime()
            : Math.min(first, session.startedAt.getTime()),
        null,
      );
    return {
      input,
      titles,
      covers,
      firstMeasured,
      playthroughs: toInsightPlaythroughs(insights),
      library: toInsightLibrary(insights),
    };
  }, [insights, games, sessions, sessionStats, spendEvents, stateEvents]);

  const view = useMemo(() => {
    if (!pair) return null;
    const { input, titles, covers, playthroughs, library } = base;
    const options = { now: new Date(now) };
    const top = (year: number): YearTop => ({
      year,
      games: topGamesOfYear(input, year, titles),
      fingerprint: tagFingerprint(playthroughs, library, { year, minTagGames: 2, top: 3 }),
    });
    const hoursA = hoursByGameInYear(input, yearA);
    const hoursB = hoursByGameInYear(input, yearB);
    const gameItems: DrilldownItem[] = [...new Set([...hoursB.keys(), ...hoursA.keys()])]
      .map((gameId) => ({ gameId, total: (hoursA.get(gameId) ?? 0) + (hoursB.get(gameId) ?? 0) }))
      .filter((game) => game.total > 0)
      .sort((x, y) => y.total - x.total)
      .map(({ gameId }) => ({
        key: gameId,
        gameId,
        title: titles.get(gameId) ?? gameId,
        coverUrl: covers.get(gameId) ?? null,
        detail: `${yearA}: ${hrs(hoursA.get(gameId) ?? 0)} · ${yearB}: ${hrs(hoursB.get(gameId) ?? 0)}`,
      }));
    const measuredItems = (year: number): DrilldownItem[] =>
      [...measuredGamesOfYear(input, year).entries()]
        .sort((x, y) => y[1] - x[1])
        .map(([gameId, hours]) => ({
          key: `${year}:${gameId}`,
          gameId,
          title: titles.get(gameId) ?? gameId,
          coverUrl: covers.get(gameId) ?? null,
          value: hrs(hours),
          detail: `Measured in ${year}`,
          sessions: true as const,
        }));
    return {
      result: compareYears(input, yearA, yearB, options),
      phrasesA: yearPhrases(input, yearA, options),
      phrasesB: yearPhrases(input, yearB, options),
      topA: top(yearA),
      topB: top(yearB),
      daysA: measuredDaysOfYear(input, yearA),
      daysB: measuredDaysOfYear(input, yearB),
      gameItems,
      measuredA: measuredItems(yearA),
      measuredB: measuredItems(yearB),
      // Con mando (§10.9): una fila más solo si los dos años tienen el dato.
      controllerRow: controllerDumbbellRow(sessions, yearA, yearB),
    };
  }, [base, pair, yearA, yearB, now, sessions]);

  return (
    <section
      aria-labelledby="stats-compare-title"
      data-stats-tab-state={pair ? 'ready' : 'insufficient'}
      className="afterplay-stats-compare mt-2 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h2
          id="stats-compare-title"
          className="font-display text-[34px] leading-none font-bold text-bone"
        >
          Compare two years
        </h2>
        {pair && (
          <div className="flex flex-wrap items-center gap-2.5 text-body text-dust">
            <YearPicker
              years={years.filter((year) => year !== yearB)}
              value={yearA}
              includeAllTime={false}
              onChange={(year) => year !== 'all' && setChosen({ a: year, b: yearB })}
            />
            <span>against</span>
            <YearPicker
              years={years.filter((year) => year !== yearA)}
              value={yearB}
              includeAllTime={false}
              onChange={(year) => year !== 'all' && setChosen({ a: yearA, b: year })}
            />
            <span className="ml-2">
              <YearKey yearA={yearA} yearB={yearB} />
            </span>
          </div>
        )}
      </div>

      {!pair || !view ? (
        <InsightLine
          id="compare.years"
          title="Compare two years"
          text="Comparing needs activity in at least two different years."
        />
      ) : (
        <>
          {/* La cara de cada año, arriba y sin caja */}
          <H1TopGames a={view.topA} b={view.topB} covers={base.covers} />
          <H1Differences result={view.result} />
          <H1Metrics
            result={view.result}
            games={view.gameItems}
            extraRows={view.controllerRow ? [view.controllerRow] : []}
          />
          <ChapterRow layout="wide-narrow">
            <H1YearPhrases a={view.phrasesA} b={view.phrasesB} />
            <H1Heatmaps
              yearA={yearA}
              yearB={yearB}
              daysA={view.daysA}
              daysB={view.daysB}
              firstMeasured={base.firstMeasured}
              gamesA={view.measuredA}
              gamesB={view.measuredB}
            />
          </ChapterRow>
        </>
      )}
    </section>
  );
};
