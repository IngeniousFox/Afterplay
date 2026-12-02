import { and, desc, eq, isNull } from 'drizzle-orm';
import { buildSessionStats, type SessionStats } from '../../../../../shared/domain/sessionStats';
import type { StatsPendingRow, StatsSessionRow } from '../../../../../shared/domain/sessionStats';
import { emulators, games, playthroughs, sessions } from '../../schema';
import { liveEmulator, liveSession, type QueryContext } from '../common';

// El resumen de sesiones de las Estadísticas (AFTERPLAY-2.0.md §15.6, F-41).
//
// El renderer ya no pide todas las sesiones para pintar Stats: el main las lee
// con las columnas mínimas (sin carátula ni nota) y las reduce con la regla
// compartida (`shared/domain/sessionStats`) a días, años y distribuciones. Lo
// que cruza el IPC es del orden de los días jugados, no de las sesiones.
//
// Las filas van en el orden de siempre de la lista de sesiones (más reciente
// primero; a igual inicio, la creada después primero): varios desempates de la
// regla ("gana el primero que aparece") dependen de él.

/** Las sesiones asignadas y vivas, con lo mínimo que usa el resumen. */
export function readStatsSessionRows(
  ctx: QueryContext,
  deviceId: string | null = null,
): StatsSessionRow<string>[] {
  const rows = ctx.db
    .select({
      id: sessions.id,
      iterationId: playthroughs.id,
      gameId: games.id,
      gameTitle: games.title,
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
      durationSec: sessions.durationSec,
      source: sessions.source,
      datePrecision: sessions.datePrecision,
    })
    .from(sessions)
    .innerJoin(playthroughs, eq(playthroughs.id, sessions.playthroughId))
    .innerJoin(games, eq(games.id, playthroughs.gameId))
    .where(deviceId === null ? liveSession() : and(liveSession(), eq(sessions.deviceId, deviceId)))
    .orderBy(desc(sessions.startedAt), desc(sessions.syncCreated), desc(sessions.id))
    .all();
  return rows.map(({ source, ...row }) => ({ ...row, isManual: source === 'legacy_manual' }));
}

/**
 * Las sesiones de emulador aún sin juego (la bandeja «Pending», con su emulador
 * vivo): cuentan en el tiempo jugado de Stats, no en el de ningún juego (P3-H4).
 */
export function readPendingStatsRows(
  ctx: QueryContext,
  deviceId: string | null = null,
): StatsPendingRow[] {
  const pendingOnly = and(isNull(sessions.playthroughId), liveSession(), liveEmulator());
  return ctx.db
    .select({
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
      durationSec: sessions.durationSec,
    })
    .from(sessions)
    .innerJoin(emulators, eq(emulators.id, sessions.emulatorId))
    .where(deviceId === null ? pendingOnly : and(pendingOnly, eq(sessions.deviceId, deviceId)))
    .all();
}

/** El resumen de sesiones de toda la biblioteca. `now` fija la ventana del ritmo reciente. */
export function getSessionStats(ctx: QueryContext, now: Date = ctx.now()): SessionStats<string> {
  return buildSessionStats(readStatsSessionRows(ctx), now, readPendingStatsRows(ctx));
}

/**
 * El mismo resumen con solo las sesiones de un dispositivo (filtro Device de
 * Stats). Las horas manuales no tienen dispositivo: no entran aquí.
 */
export function getDeviceSessionStats(
  ctx: QueryContext,
  deviceId: string,
  now: Date = ctx.now(),
): SessionStats<string> {
  return buildSessionStats(
    readStatsSessionRows(ctx, deviceId),
    now,
    readPendingStatsRows(ctx, deviceId),
  );
}
