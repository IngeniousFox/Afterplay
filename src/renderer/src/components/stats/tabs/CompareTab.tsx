import { useMemo, useState } from 'react';
import { compareYears, yearPhrases } from '../../../../../shared/domain/insights/dh/yearMetrics';
import { tagFingerprint } from '../../../../../shared/domain/insights/tagFingerprint';
import { useGames } from '../../../hooks/games';
import { useSessionsInRange } from '../../../hooks/sessions';
import { useStatsInsights } from '../../../hooks/stats';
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
  topGamesOfYear,
  toYearInput,
} from '../cards/compareAdapter';
import {
  allHistoryRange,
  toInsightLibrary,
  toInsightPlaythroughs,
} from '../cards/whatsNextAdapter';
import { ChapterRow } from '../chapters/ChapterSection';
import { InsightLine, formatHours, formatWholeHours, type DrilldownItem } from '../kit';

// LA PESTAÑA COMPARE (H1): dos años frente a frente, con su propio par de
// selectores (no el filtro Year de la cabecera). Los años candidatos son los
// mismos que los del selector de la cabecera (prop `years`, de mayor a menor);
// por defecto, el último frente al anterior.
//
//   · Lo que más cambió (las tres diferencias en palabras)
//   · Lado a lado: las mancuernas de las ~12 métricas de `compareYears`
//   · Cómo destacó cada año frente a tu historia (`yearPhrases`)
//   · Mini heatmaps de lo medido y el top de juegos con su huella
//
// Con menos de dos años con actividad: una línea.

const EMPTY_SESSIONS: never[] = [];

const hrs = (hours: number): string => (hours >= 10 ? formatWholeHours(hours) : formatHours(hours));

export const CompareTab = ({ years }: { years: readonly number[] }): React.JSX.Element => {
  const pair = defaultYearPair(years);
  const [chosen, setChosen] = useState<{ a: number; b: number } | null>(null);
  const [now] = useState(() => Date.now());
  const [range] = useState(() => allHistoryRange(now));
  const { insights } = useStatsInsights();
  const { data: games = [] } = useGames();
  const { data: sessions = EMPTY_SESSIONS } = useSessionsInRange(pair ? range : null);

  // El par elegido solo vale si sus años siguen en la lista.
  const valid =
    chosen && years.includes(chosen.a) && years.includes(chosen.b) && chosen.a !== chosen.b
      ? chosen
      : null;
  const yearA = valid?.a ?? pair?.[0] ?? 0;
  const yearB = valid?.b ?? pair?.[1] ?? 0;

  const base = useMemo(() => {
    const input = toYearInput(insights, games, sessions);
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
  }, [insights, games, sessions]);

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
    };
  }, [base, pair, yearA, yearB, now]);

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
          <H1Differences result={view.result} />
          <H1Metrics result={view.result} games={view.gameItems} />
          <H1YearPhrases a={view.phrasesA} b={view.phrasesB} />
          <ChapterRow layout="halves">
            <H1Heatmaps
              yearA={yearA}
              yearB={yearB}
              daysA={view.daysA}
              daysB={view.daysB}
              firstMeasured={base.firstMeasured}
              gamesA={view.measuredA}
              gamesB={view.measuredB}
            />
            <H1TopGames a={view.topA} b={view.topB} covers={base.covers} />
          </ChapterRow>
        </>
      )}
    </section>
  );
};
