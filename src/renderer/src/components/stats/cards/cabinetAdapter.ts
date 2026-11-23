import { E1_SESSION_GRACE_MIN } from '../../../../../shared/domain/insights/dh/achievements';
import type {
  DhAchievement,
  DhAchievementCatalog,
  DhSession,
} from '../../../../../shared/domain/insights/dh/types';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';

// ADAPTADOR DEL CAPÍTULO «THE CABINET»: el DTO de `stats:getInsights` (y las
// sesiones de la pantalla, `useAllSessions`) en la forma de las entradas de
// `insights/dh/achievements.ts`. Puro: sin React ni IPC.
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
// E2 «Logros por hora»
//   · Rareza de cada desbloqueo: `reliablePercent` / `unreliablePercent`,
//     paralelas a las fechas. Tamaño del catálogo: `catalogTotal` por juego.
//
// E3 «La línea de tus hazañas»
//   · El DTO no trae el nombre de cada logro, pero sí una lista corta de
//     candidatos por año (`feats`: los más raros con fecha fiable). Entran en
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
        globalPercent: series.reliablePercent[index] ?? null,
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
        globalPercent: series.unreliablePercent[index] ?? null,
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

/** El tamaño del catálogo de cada juego con logros (E2). */
export const toDhCatalogs = (insights: StatsInsights): DhAchievementCatalog[] =>
  insights.achievements.flatMap((series) =>
    series.catalogTotal === null ? [] : [{ gameId: series.gameId, total: series.catalogTotal }],
  );

/**
 * Los candidatos de E3 (los más raros de cada año, con fecha fiable) en la
 * forma de los cálculos. El id es la clave de la ficha, para señalar el logro.
 */
export const toFeatCandidates = (insights: StatsInsights): DhAchievement[] => {
  const titles = new Map(insights.games.map((game) => [game.gameId, game.title]));
  return insights.feats.map((feat) => ({
    id: feat.achievementId,
    gameId: feat.gameId,
    gameTitle: titles.get(feat.gameId) ?? '',
    name: feat.name,
    unlockedAt: new Date(feat.at),
    dateReliable: true,
    globalPercent: feat.globalPercent,
  }));
};
