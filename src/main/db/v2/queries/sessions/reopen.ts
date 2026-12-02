import { and, eq, gt, gte, inArray, isNull, ne, or } from 'drizzle-orm';
import { playthroughs, sessions, stateEvents } from '../../schema';
import { alive } from '../../store';
import { liveSession, type QueryContext } from '../common';
import type { Session } from '../../../../../shared/dto';
import { readSessionRow, rereadSession } from './dto';

// VOLVER A ABRIR la sesión que cerró un Quit (decisión del dueño, 2026-12-02).
//
// Cerrar Afterplay cierra a la hora de salir lo que se estaba cronometrando
// (watcher.closeAllForQuit). Si al volver a abrirla la MISMA ejecución del
// juego sigue viva (mismo pid y misma hora de nacimiento, lo decide el
// watcher con sessionHandoff.ts), esa sesión sigue: se reabre la misma fila y
// el watcher la vuelve a seguir, de modo que queda UNA sesión que cubre el
// hueco. Se eligió cerrar y reabrir, y no dejarla abierta al salir, porque si
// Afterplay no vuelve a abrirse nunca (o vuelve días después) la sesión ya
// está cerrada donde debía: nada queda «jugando ahora» en otros dispositivos.
//
// Para la sincronización es una actualización corriente de la fila (§8.3,
// fusión por campo): `endedAt`, `durationSec` y `closedBy` vuelven a null y
// `lastSeenAt` es ahora, con relojes nuevos del dueño. El protocolo no
// cambia, y `lastSeenAt` nuevo evita que el barrido de abandonadas del hub
// la confunda con una sesión muerta antes del primer latido.
//
// Solo se reabre si NADA ha pasado desde el Quit que lo impida: la fila sigue
// siendo propia, viva, cerrada por el dueño exactamente a esa hora (`closedAt`,
// la que apuntó el watcher al salir); un Stop de una persona (`closedBy:
// 'user'`), una edición o un borrado llegados por sync la dejan como está.
// Tampoco si después del Quit hay otra sesión propia de ese juego (o de ese
// emulador) o un cambio de estado del juego (un Beaten marcado en el móvil):
// lo que cerró eso no se resucita. Devuelve la sesión reabierta o null.

export interface ReopenAfterQuitInput {
  /** La hora a la que el Quit la cerró (su `endedAt`). */
  readonly closedAt: Date;
  /** Ahora: su nueva señal de vida. */
  readonly at: Date;
}

export function reopenSessionClosedAtQuit(
  ctx: QueryContext,
  sessionId: string,
  input: ReopenAfterQuitInput,
): Session<string> | null {
  const reopened = ctx.store.transaction((): boolean => {
    const row = readSessionRow(ctx, sessionId);
    if (!row || row.syncDeleted !== null) return false;
    if (row.deviceId !== ctx.deviceId || row.startedBy === 'timer') return false;
    if (row.endedAt === null || row.endedAt.getTime() !== input.closedAt.getTime()) return false;
    if (row.closedBy !== 'owner') return false;
    if (!isLive(ctx, sessionId)) return false;
    if (somethingHappenedSince(ctx, row, input.closedAt)) return false;
    ctx.store.patch('sessions', sessionId, {
      endedAt: null,
      durationSec: null,
      closedBy: null,
      lastSeenAt: input.at,
    });
    return true;
  });
  return reopened ? rereadSession(ctx, sessionId) : null;
}

function isLive(ctx: QueryContext, sessionId: string): boolean {
  return (
    ctx.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), liveSession()))
      .get() !== undefined
  );
}

type Row = NonNullable<ReturnType<typeof readSessionRow>>;

function somethingHappenedSince(ctx: QueryContext, row: Row, closedAt: Date): boolean {
  // Otra sesión propia del mismo objetivo, abierta o posterior al Quit.
  const laterOrOpen = and(
    eq(sessions.deviceId, ctx.deviceId),
    ne(sessions.id, row.id),
    alive(sessions),
    or(isNull(sessions.endedAt), gt(sessions.endedAt, closedAt), gte(sessions.startedAt, closedAt)),
  );
  if (row.playthroughId !== null) {
    const playthrough = ctx.db
      .select({ gameId: playthroughs.gameId })
      .from(playthroughs)
      .where(eq(playthroughs.id, row.playthroughId))
      .get();
    if (!playthrough) return true;
    const sameGame = ctx.db
      .select({ id: playthroughs.id })
      .from(playthroughs)
      .where(and(eq(playthroughs.gameId, playthrough.gameId), alive(playthroughs)));
    const otherSession = ctx.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(laterOrOpen, inArray(sessions.playthroughId, sameGame)))
      .get();
    if (otherSession) return true;
    const laterEvent = ctx.db
      .select({ id: stateEvents.id })
      .from(stateEvents)
      .where(
        and(
          gt(stateEvents.occurredAt, closedAt),
          alive(stateEvents),
          inArray(stateEvents.playthroughId, sameGame),
        ),
      )
      .get();
    return laterEvent !== undefined;
  }
  if (row.emulatorId !== null) {
    return (
      ctx.db
        .select({ id: sessions.id })
        .from(sessions)
        .where(and(laterOrOpen, eq(sessions.emulatorId, row.emulatorId)))
        .get() !== undefined
    );
  }
  return true;
}
