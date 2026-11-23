import { E1_SESSION_GRACE_MIN } from '../../../../../shared/domain/insights/dh/achievements';
import type { DhAchievement, DhSession } from '../../../../../shared/domain/insights/dh/types';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';

// ADAPTADOR DEL CAPÍTULO «THE CABINET»: el DTO de `stats:getInsights` (y dos
// lecturas que ya existen: las sesiones medidas por rango y la vista de
// logros por año) en la forma de las entradas de `insights/dh/achievements.ts`.
// Puro: sin React ni IPC.
//
// E1 «Cuándo caen tus logros»
//   · Las series del DTO (`reliableAt` / `unreliableAt` por juego) dan un
//     logro por fecha. Solo `reliableAt` entra en lo temporal; los de
//     `unreliableAt` llegan con `dateReliable: false` y el cálculo los cuenta
//     aparte (`unreliable`).
//   · El DTO no dice en qué sesión cayó cada logro (solo cuántos, `inSession`).
//     La sesión se reconstruye por tiempo: la sesión medida y cerrada del
//     MISMO juego que contiene el desbloqueo (con el mismo margen tras el
//     cierre que acepta el cálculo, `E1_SESSION_GRACE_MIN`).
//   · Sin `playthroughId` por logro: el cálculo atribuye el logro a la única
//     partida del juego cuando hay una sola (su regla de siempre).
//
// E3 «La línea de tus hazañas»
//   · El DTO no trae nombre ni rareza por logro. La vista de logros acotada a
//     un año (`achievements:getOverview(year)`) sí: su `hallOfFame` son los
//     más raros de ESE año, solo con fecha fiable. Esos candidatos entran en
//     `rarestPerYear`, que elige el más raro de cada año.

/** El subconjunto de `SessionWithGame` que usa E1. */
export type CabinetSessionInput = {
  id: string;
  gameId: string;
  gameTitle: string;
  iterationId: string | null;
  isManual: boolean;
  startedAt: Date;
  durationSec: number | null;
};

/** Las sesiones medidas en la forma de los cálculos (las manuales llegan marcadas). */
export const toDhSessions = (sessions: readonly CabinetSessionInput[]): DhSession[] =>
  sessions.map((session) => ({
    id: session.id,
    gameId: session.gameId,
    gameTitle: session.gameTitle,
    playthroughId: session.iterationId,
    startedAt: session.startedAt,
    durationSec: session.durationSec,
    deviceId: '',
    deviceName: '',
    deviceKind: 'desktop',
    measured: !session.isManual,
  }));

/** Id estable de un logro de la serie: juego, lista y posición. */
export const achievementIdOf = (gameId: string, reliable: boolean, index: number): string =>
  `${gameId}#${reliable ? 'r' : 'u'}${index}`;

/** El juego de un id de logro de la serie. */
export const gameIdOfAchievement = (achievementId: string): string =>
  achievementId.slice(0, achievementId.lastIndexOf('#'));

const GRACE_MS = E1_SESSION_GRACE_MIN * 60_000;

/**
 * La sesión medida y cerrada del juego que contiene el instante, o null.
 * `sessionsByGame` en orden de inicio.
 */
const sessionAt = (sessions: readonly DhSession[] | undefined, at: number): string | null => {
  if (!sessions) return null;
  for (const session of sessions) {
    const start = session.startedAt.getTime();
    if (start > at) break;
    if (session.durationSec === null || session.durationSec <= 0) continue;
    if (at <= start + session.durationSec * 1000 + GRACE_MS) return session.id;
  }
  return null;
};

/** Los logros de las series del DTO, con su sesión reconstruida por tiempo. */
export const toDhAchievements = (
  insights: StatsInsights,
  sessions: readonly DhSession[],
): DhAchievement[] => {
  const titles = new Map(insights.games.map((game) => [game.gameId, game.title]));
  const sessionsByGame = new Map<string, DhSession[]>();
  for (const session of sessions) {
    if (!session.measured) continue;
    const list = sessionsByGame.get(session.gameId) ?? [];
    list.push(session);
    sessionsByGame.set(session.gameId, list);
  }
  for (const list of sessionsByGame.values())
    list.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  const out: DhAchievement[] = [];
  for (const series of insights.achievements) {
    const gameTitle = titles.get(series.gameId) ?? '';
    const gameSessions = sessionsByGame.get(series.gameId);
    series.reliableAt.forEach((at, index) => {
      out.push({
        id: achievementIdOf(series.gameId, true, index),
        gameId: series.gameId,
        gameTitle,
        name: '',
        unlockedAt: new Date(at),
        dateReliable: true,
        globalPercent: null,
        sessionId: sessionAt(gameSessions, at),
        playthroughId: null,
      });
    });
    series.unreliableAt.forEach((at, index) => {
      out.push({
        id: achievementIdOf(series.gameId, false, index),
        gameId: series.gameId,
        gameTitle,
        name: '',
        unlockedAt: new Date(at),
        dateReliable: false,
        globalPercent: null,
        sessionId: null,
        playthroughId: null,
      });
    });
  }
  return out;
};

/** Desde cuándo hay sesiones medidas (ms), según el DTO; null si ninguna. */
export const firstMeasuredAtOf = (insights: StatsInsights): number | null => {
  let first: number | null = null;
  for (const game of insights.games) {
    for (const playthrough of game.playthroughs) {
      const at = playthrough.firstMeasuredAt;
      if (at !== null && (first === null || at < first)) first = at;
    }
  }
  return first;
};

/** Una entrada del `hallOfFame` de la vista de logros de un año. */
export type HallOfFameInput = {
  achievementId: string;
  gameId: string;
  gameTitle: string;
  displayName: string;
  globalPercent: number;
  unlockedAt: Date | null;
};

/**
 * Los candidatos de E3: los logros más raros de cada año (las vistas por año)
 * con fecha fiable. Los de fecha no fiable (`unlockedAt: null`) no entran.
 */
export const toRarestCandidates = (
  halls: readonly (readonly HallOfFameInput[])[],
): DhAchievement[] => {
  const out: DhAchievement[] = [];
  const seen = new Set<string>();
  for (const hall of halls) {
    for (const entry of hall) {
      if (entry.unlockedAt === null) continue;
      const key = `${entry.achievementId}@${entry.unlockedAt.getTime()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: entry.achievementId,
        gameId: entry.gameId,
        gameTitle: entry.gameTitle,
        name: entry.displayName,
        unlockedAt: entry.unlockedAt,
        dateReliable: true,
        globalPercent: entry.globalPercent,
      });
    }
  }
  return out;
};

/** Los años con logros de fecha fiable (de la vista de todos los años), en orden. */
export const yearsWithUnlocks = (
  unlockedByYear: readonly { year: number; total: number }[] | undefined,
): number[] =>
  (unlockedByYear ?? [])
    .filter((entry) => entry.total > 0)
    .map((entry) => entry.year)
    .sort((a, b) => a - b);
