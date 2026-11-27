import type { SessionLights, SessionsFilter } from '../../../../../shared/types';
import { readSessionUnlocks } from '../achievements/gameAchievements';
import type { QueryContext } from '../common';
import { getAllSessions } from '../sessions/read';

// LAS LUCES DEL EDIFICIO (pestaña Sessions): solo lectura, sobre las mismas
// consultas que el diario (`getAllSessions`, `readSessionUnlocks`).
//
// La fachada pinta un piso por día y una luz por sesión de toda la historia del
// filtro, y sus frases (la racha más larga, el día más brillante, la noche más
// oscura) necesitan verla entera. Por eso no va a tramos: cada sesión cruza el
// IPC reducida a lo que se pinta (sin título, carátula ni texto de la nota), y
// los juegos van una vez cada uno. Tres años, unas 3.000 sesiones, son unos
// cientos de KB. Lo pesado de un día (notas, logros con nombre, momentos) se
// pide aparte al elegirlo, con el diario de siempre.

export function getSessionLights(
  ctx: QueryContext,
  filter: SessionsFilter<string>,
): SessionLights<string> {
  const rows = getAllSessions(ctx, {
    ...(filter.gameId === null ? {} : { gameId: filter.gameId }),
    ...(filter.deviceId === null ? {} : { deviceId: filter.deviceId }),
    ...(filter.from === null ? {} : { startedFrom: filter.from }),
    ...(filter.to === null ? {} : { startedBefore: filter.to }),
  });

  const games = new Map<string, SessionLights<string>['games'][number]>();
  const ids = new Set<string>();
  const sessions = rows.map((row) => {
    ids.add(row.id);
    if (!games.has(row.gameId)) {
      games.set(row.gameId, { id: row.gameId, title: row.gameTitle, coverUrl: row.coverUrl });
    }
    return {
      id: row.id,
      gameId: row.gameId,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      durationSec: row.durationSec,
      datePrecision: row.datePrecision,
      hasNote: row.note !== null && row.note.trim() !== '',
      isManual: row.isManual,
      deviceId: row.deviceId,
      lastHeartbeatAt: row.lastHeartbeatAt,
    };
  });

  const unlocks = ids.size
    ? readSessionUnlocks(ctx)
        .filter((unlock) => ids.has(unlock.sessionId))
        .map((unlock) => ({ sessionId: unlock.sessionId, at: unlock.unlockedAt }))
    : [];

  return { sessions, games: [...games.values()], unlocks };
}
