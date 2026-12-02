import { playDayOf, playYearOf } from '../../../../../shared/playDay';
import { sessionYearOf } from '../../../../../shared/domain/insights/dh/core';
import {
  libraryGamesOf,
  type StatsGameFacts,
  type StatsInsights,
} from '../../../../../shared/domain/statsInsights';
import {
  controllerShareOf,
  type ControllerSessionInput,
} from '../../../../../shared/domain/insights/controllerShare';
import { fmtPercent } from '../../../../../shared/domain/insights/dh/core';
import type { DhSession, DhPlaythrough } from '../../../../../shared/domain/insights/dh/types';
import type {
  DhOfficialYear,
  DhYearInput,
  H1Metric,
} from '../../../../../shared/domain/insights/dh/yearMetrics';
import { finishedGamesIn, playedIn, spentIn } from '../../../../../shared/domain/statsTotals';
import type { GameListItem } from '../../../../../shared/types';
import { toDhPlaythroughs, toDhPurchases, type AdapterSession } from './whatsNextAdapter';

// ADAPTADOR DE COMPARE (H1): del DTO de Stats, de la biblioteca (que trae el
// año de las horas manuales) y de las sesiones a la entrada de `compareYears`
// y `yearPhrases`, más lo que pintan las miniaturas de cada año. Puro.
//
// Las horas de un año salen de las SESIONES del año (todas: medidas e
// importadas de la 1.x) más las horas manuales ancladas a él, igual que
// `yearTotals`. Por eso aquí la partida lleva en `measuredHours` todo lo que
// viene de sesiones y en `manualHours` solo lo tecleado: así el total de una
// partida terminada (el ratio frente a HLTB) no pierde las importadas y las
// horas del año no las cuentan dos veces.

/** El año de las horas manuales de cada partida, por id (de `GameListItem.manualIterations`). */
export const manualYearsOf = (games: readonly GameListItem[]): Map<string, number | null> => {
  const out = new Map<string, number | null>();
  for (const game of games)
    for (const manual of game.manualIterations) out.set(manual.iterationId, manual.year);
  return out;
};

/** Las sesiones (medidas e importadas) en la forma de D-H. Las abiertas no aportan tiempo. */
export const toDhSessions = (
  sessions: readonly AdapterSession[],
  titles: ReadonlyMap<string, string>,
): DhSession[] =>
  sessions.map((session) => ({
    id: session.id,
    gameId: session.gameId,
    gameTitle: titles.get(session.gameId) ?? '',
    startedAt: session.startedAt,
    durationSec: session.durationSec,
    deviceId: '',
    deviceName: '',
    deviceKind: session.isManual ? 'legacy' : 'desktop',
    measured: !session.isManual,
  }));

/**
 * Overview's figures of each year, for `DhYearInput.official` (P2-H7, P2-H1):
 * Compare and the year phrases give the same hours, games played, games
 * finished and spend as Overview because they are the same functions.
 */
export const officialYears = (
  games: Parameters<typeof playedIn>[0],
  sessionStats: Parameters<typeof playedIn>[1],
  spendEvents: Parameters<typeof spentIn>[0],
  stateEvents: Parameters<typeof finishedGamesIn>[0],
): ((year: number) => DhOfficialYear) => {
  const cache = new Map<number, DhOfficialYear>();
  return (year) => {
    const cached = cache.get(year);
    if (cached) return cached;
    const played = playedIn(games, sessionStats, year);
    const figures: DhOfficialYear = {
      hours: played.hours,
      games: played.games,
      finished: finishedGamesIn(stateEvents, year),
      spent: spentIn(spendEvents, year),
    };
    cache.set(year, figures);
    return figures;
  };
};

export const toYearInput = (
  insights: StatsInsights,
  games: readonly GameListItem[],
  sessions: readonly AdapterSession[],
): DhYearInput => {
  const byId = new Map<string, StatsGameFacts>(
    libraryGamesOf(insights).map((game) => [game.gameId, game]),
  );
  const playthroughs: DhPlaythrough[] = toDhPlaythroughs(insights, manualYearsOf(games)).map(
    (playthrough) => {
      const fact = byId
        .get(playthrough.gameId)
        ?.playthroughs.find((item) => item.id === playthrough.id);
      return fact
        ? {
            ...playthrough,
            measuredHours: (fact.measuredSeconds + fact.importedSeconds) / 3600,
            manualHours: fact.manualHours,
          }
        : playthrough;
    },
  );
  const titles = new Map([...byId.values()].map((game) => [game.gameId, game.title]));
  return {
    playthroughs,
    sessions: toDhSessions(sessions, titles),
    purchases: toDhPurchases(insights).filter((purchase) => purchase.type === 'purchase'),
  };
};

// ── Lo que pinta cada año ──────────────────────────────────────────────

/** Horas de cada juego en un año: sesiones del año + horas manuales ancladas a él. */
export const hoursByGameInYear = (input: DhYearInput, year: number): Map<string, number> => {
  const out = new Map<string, number>();
  for (const session of input.sessions) {
    if (!session.durationSec || session.durationSec <= 0) continue;
    // El año de juego (de 06:00 a 06:00) si es medida; su fecha si es manual antigua.
    if (sessionYearOf(session) !== year) continue;
    out.set(session.gameId, (out.get(session.gameId) ?? 0) + session.durationSec / 3600);
  }
  for (const playthrough of input.playthroughs)
    if (playthrough.manualYear === year && playthrough.manualHours > 0)
      out.set(playthrough.gameId, (out.get(playthrough.gameId) ?? 0) + playthrough.manualHours);
  return out;
};

export type YearTopGame = { gameId: string; title: string; hours: number };

/** Los juegos con más horas de un año (por defecto, tres). */
export const topGamesOfYear = (
  input: DhYearInput,
  year: number,
  titles: ReadonlyMap<string, string>,
  limit = 3,
): YearTopGame[] =>
  [...hoursByGameInYear(input, year).entries()]
    .filter(([, hours]) => hours > 0)
    .map(([gameId, hours]) => ({ gameId, title: titles.get(gameId) ?? gameId, hours }))
    .sort((a, b) => b.hours - a.hours || a.title.localeCompare(b.title))
    .slice(0, limit);

/** Segundos MEDIDOS por día de juego de un año (`día del año` desde 0 → segundos). */
export const measuredDaysOfYear = (input: DhYearInput, year: number): Map<number, number> => {
  const out = new Map<number, number>();
  const start = new Date(year, 0, 1);
  for (const session of input.sessions) {
    if (!session.measured || !session.durationSec || session.durationSec <= 0) continue;
    const at = playDayOf(session.startedAt);
    if (at.getFullYear() !== year) continue;
    const day = Math.round((at.getTime() - start.getTime()) / 86_400_000);
    out.set(day, (out.get(day) ?? 0) + session.durationSec);
  }
  return out;
};

/** Juegos con sesiones medidas en un año (el desglose de la miniatura). */
export const measuredGamesOfYear = (input: DhYearInput, year: number): Map<string, number> => {
  const out = new Map<string, number>();
  for (const session of input.sessions) {
    if (!session.measured || !session.durationSec || session.durationSec <= 0) continue;
    if (playYearOf(session.startedAt) !== year) continue;
    out.set(session.gameId, (out.get(session.gameId) ?? 0) + session.durationSec / 3600);
  }
  return out;
};

// ── Las mancuernas ─────────────────────────────────────────────────────

export type DumbbellRow = {
  key: H1Metric['key'] | 'controllerShare';
  label: string;
  basis: H1Metric['basis'];
  aText: string;
  bText: string;
  /** Posición de cada año en la pista, 0-100. `null` en las categorías (sin pista). */
  a: number | null;
  b: number | null;
};

/**
 * La pista de cada métrica disponible en los dos años: las cuotas en su
 * escala natural (0-100 %); el resto, sobre el mayor de los dos con un 20 %
 * de aire, para que el cambio se vea sin que una cifra pegue al borde.
 */
export const dumbbellRows = (metrics: readonly H1Metric[]): DumbbellRow[] =>
  metrics
    .filter((metric) => metric.a.available && metric.b.available)
    .map((metric) => {
      const base = {
        key: metric.key,
        label: metric.label,
        basis: metric.basis,
        aText: metric.a.display ?? '',
        bText: metric.b.display ?? '',
      };
      if (metric.kind === 'category' || metric.a.value === null || metric.b.value === null)
        return { ...base, a: null, b: null };
      const scale =
        metric.kind === 'share' ? 1 : Math.max(metric.a.value, metric.b.value, 0) * 1.2 || 1;
      const position = (value: number): number =>
        Math.min(100, Math.max(0, (Math.max(0, value) / scale) * 100));
      return { ...base, a: position(metric.a.value), b: position(metric.b.value) };
    });

/**
 * La fila «Controller time» (§10.9): la cuota de tiempo con mando de cada año,
 * solo si los DOS años tienen muestra (`CONTROLLER_MIN_SESSIONS` sesiones con
 * el dato). No es una de las métricas de `compareYears`: el dato solo existe
 * desde el esquema 2, y como métrica saldría «no comparable» en casi todos los
 * pares de años y entraría en las frases de cada año sin historia.
 */
export const controllerDumbbellRow = (
  sessions: readonly ControllerSessionInput[],
  yearA: number,
  yearB: number,
): DumbbellRow | null => {
  const a = controllerShareOf(sessions, yearA);
  const b = controllerShareOf(sessions, yearB);
  if (!a.sample.enough || !b.sample.enough || a.share === null || b.share === null) return null;
  return {
    key: 'controllerShare',
    label: 'Controller time',
    basis: 'measured',
    aText: fmtPercent(a.share),
    bText: fmtPercent(b.share),
    a: a.share * 100,
    b: b.share * 100,
  };
};

/** Las métricas que no se pueden comparar (falta muestra en uno de los dos años). */
export const missingMetrics = (metrics: readonly H1Metric[]): H1Metric[] =>
  metrics.filter((metric) => !metric.a.available || !metric.b.available);

/** Los dos años por defecto: el más reciente frente al anterior con actividad. */
export const defaultYearPair = (years: readonly number[]): [number, number] | null => {
  const sorted = [...new Set(years)].sort((a, b) => b - a);
  return sorted.length >= 2 ? [sorted[1], sorted[0]] : null;
};
