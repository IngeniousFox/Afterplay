import { and, asc, eq, isNull } from 'drizzle-orm';
import { localSessionBeats, sessions, type SessionClosedBy, type SessionRow } from '../../schema';
import { alive, isStoreError, type StoreError } from '../../store';
import type { QueryContext } from './context';
import { describeError } from '../../../../lib/safeLog';

// Cerrar sesiones PROPIAS (CONSULTAS.md §2.2 "sessions" y "stateEvents", §3.2;
// decisiones R-10 y R-12).
//
// Lo comparten el paquete de sesiones (Stop, el watcher) y el de estados
// (marcar Completed/Dropped/On hold/Resting cierra la sesión abierta), y vive
// aquí para que ninguno escriba en la carpeta del otro.
//
// Reglas:
// - Solo el dueño cierra su sesión (§10.1, F-01 a F-03). La de otro PC no se
//   toca: se devuelve `not_owner` sin lanzar, y la interfaz la sigue viendo
//   "en vivo" hasta que su dueño la cierre (R-10). Única excepción: un
//   cronómetro (`startedBy = 'timer'`, dueño el dispositivo `web`) lo puede
//   parar CUALQUIER PC si quien cierra es una persona (`closedBy: 'user'`;
//   §7.4, §13.3). Los cierres automáticos (`'owner'`, `'janitor'`) de un
//   cronómetro ajeno siguen siendo `not_owner`: los rancios los cierra el hub.
//   La puerta lo admite con `timerForeignWriteRule`, que hay que registrar al
//   abrir la base (`runtime.ts`); sin ella, parar un cronómetro ajeno lanza
//   `not_owner` desde la puerta.
// - Idempotente: una sesión ya cerrada no se recalcula. Si no, el cierre real
//   del proceso, horas después de un Stop, inflaría la duración (la cicatriz
//   de closeSession.ts en la 1.x).
// - Un fin anterior al inicio no se guarda: la sesión se queda abierta, que es
//   reversible (el watcher la cerrará bien). Igual que la 1.x. Lo que pide una
//   persona AHORA no se conforma con eso (`closeOwnSessionNow`: el Stop y un
//   estado marcado ahora): reintenta en lo último que se sabe de ella, porque
//   un cierre "ahora" que no cierra no lo ve nadie (H-010).
// - `closedBy` es obligatorio para quien llama (R-12): `'user'` si lo pide una
//   persona (Stop, marcar un estado), `'owner'` si es un cierre automático del
//   watcher. No hay valor por defecto a propósito.
//
// CONTRATO DE ERRORES. Los casos esperados (no existe, borrada, ya cerrada, de
// otro PC, fin antes del inicio) son resultados, no excepciones. Un
// `StoreError` inesperado de la puerta al cerrar UNA sesión:
// - en `closeOwnSession`, se propaga (quien cierra una sola quiere saberlo);
// - en `closeOpenOwnSessions`, se captura por sesión, se deshace solo esa
//   (cada cierre va en su propio SAVEPOINT) y se devuelve en `failed`: un
//   fallo en una no tumba el bucle ni la transacción de quien llama (el
//   evento de estado se registra igual). Cualquier otro error (SQLite, un
//   fallo de programación) se propaga siempre.

/**
 * Los segundos con mando de una sesión que se cierra (§10.9), acotados a
 * [0, durationSec], o null si no se midieron. Un fallo del medidor no impide
 * cerrar: la sesión se cierra sin el dato.
 */
function measuredControllerSec(
  ctx: QueryContext,
  row: SessionRow,
  endedAt: Date,
  durationSec: number,
): number | null {
  if (!ctx.controllerTime) return null;
  let seconds: number | null;
  try {
    seconds = ctx.controllerTime.secondsFor({ id: row.id, startedAt: row.startedAt }, endedAt);
  } catch (error) {
    console.warn(`[sessions] no pude medir el mando de ${row.id}:`, describeError(error));
    return null;
  }
  if (seconds === null || !Number.isFinite(seconds)) return null;
  return Math.min(durationSec, Math.max(0, Math.round(seconds)));
}

/** Duración en segundos, nunca negativa, redondeada (copia de la 1.x: `sessionDuration.ts`). */
export const computeDurationSec = (startedAt: Date, endedAt: Date): number =>
  Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000));

export type CloseSessionResult =
  /** Cerrada ahora por esta llamada. `session` es la fila ya cerrada. */
  | { readonly status: 'closed'; readonly session: SessionRow }
  /** Ya estaba cerrada: no se ha tocado. */
  | { readonly status: 'already_closed'; readonly session: SessionRow }
  /** Abierta, pero de otro dispositivo: no se puede cerrar desde aquí. */
  | { readonly status: 'not_owner'; readonly session: SessionRow }
  /** `endedAt` es anterior al inicio: se deja abierta. */
  | { readonly status: 'ends_before_start'; readonly session: SessionRow }
  /** No existe o tiene lápida. */
  | { readonly status: 'not_found' | 'deleted' };

export interface CloseSessionInput {
  readonly endedAt: Date;
  readonly closedBy: SessionClosedBy;
}

function readSession(ctx: QueryContext, sessionId: string): SessionRow | undefined {
  return ctx.db.select().from(sessions).where(eq(sessions.id, sessionId)).get();
}

/** ¿Puede esta llamada cerrar una sesión de otro dispositivo? Solo un cronómetro, parado por una persona. */
const canStopForeignTimer = (row: SessionRow, input: CloseSessionInput): boolean =>
  row.startedBy === 'timer' && input.closedBy === 'user';

/**
 * Cierra una sesión propia (o un cronómetro ajeno parado por una persona) si sigue abierta, con `endedAt`, `durationSec` y
 * `closedBy`, en una transacción (relee la fila dentro). Ver el contrato de
 * errores arriba.
 */
export function closeOwnSession(
  ctx: QueryContext,
  sessionId: string,
  input: CloseSessionInput,
): CloseSessionResult {
  return ctx.store.transaction((): CloseSessionResult => {
    const row = readSession(ctx, sessionId);
    if (!row) return { status: 'not_found' };
    if (row.syncDeleted !== null) return { status: 'deleted' };
    if (row.endedAt !== null) return { status: 'already_closed', session: row };
    if (row.deviceId !== ctx.deviceId && !canStopForeignTimer(row, input)) {
      return { status: 'not_owner', session: row };
    }
    if (input.endedAt.getTime() < row.startedAt.getTime()) {
      return { status: 'ends_before_start', session: row };
    }
    const durationSec = computeDurationSec(row.startedAt, input.endedAt);
    // Solo el dueño mide (§10.9): un cronómetro ajeno parado aquí no se midió aquí.
    const controllerSec =
      row.deviceId === ctx.deviceId
        ? measuredControllerSec(ctx, row, input.endedAt, durationSec)
        : null;
    ctx.store.patch('sessions', sessionId, {
      endedAt: input.endedAt,
      durationSec,
      closedBy: input.closedBy,
      // Null = sin medir: no se escribe y la columna se queda con su BOTTOM.
      ...(controllerSec === null ? {} : { controllerSec }),
    });
    const closed = readSession(ctx, sessionId);
    if (!closed) throw new Error(`sessions: la fila ${sessionId} desapareció al cerrarla`);
    return { status: 'closed', session: closed };
  });
}

export interface CloseOpenSessionsResult {
  /** Las que esta llamada ha cerrado. */
  readonly closed: readonly SessionRow[];
  /** Abiertas que empezaron DESPUÉS de `endedAt`: se dejan abiertas. */
  readonly startedLater: readonly SessionRow[];
  /** Las que la puerta rechazó; cada una deshecha por separado. */
  readonly failed: readonly { readonly sessionId: string; readonly error: StoreError }[];
}

/**
 * Cierra en `endedAt` todas las sesiones abiertas PROPIAS y vivas de un
 * playthrough (R-10: las de otros PCs no se tocan ni se cuentan). Es lo que
 * hace registrar un estado que cierra sesión (`closesOpenSessions`). El corte
 * es `>=`: una sesión que empezó exactamente en `endedAt` se cierra con
 * duración 0 (arrancar y marcar Dropped acto seguido no deja una abierta para
 * siempre); una que empezó después se deja (`startedLater`).
 *
 * Pensada para ir dentro de la `store.transaction` de quien llama. Ver el
 * contrato de errores arriba.
 */
export function closeOpenOwnSessions(
  ctx: QueryContext,
  playthroughId: string,
  input: CloseSessionInput,
): CloseOpenSessionsResult {
  return forEachOpenOwnSession(ctx, playthroughId, (row) => closeOwnSession(ctx, row.id, input));
}

/** El último latido local de una sesión, o null si nunca latió en este PC. */
export function readSessionBeat(ctx: QueryContext, sessionId: string): Date | null {
  const row = ctx.db
    .select({ beatAt: localSessionBeats.beatAt })
    .from(localSessionBeats)
    .where(eq(localSessionBeats.sessionId, sessionId))
    .get();
  return row?.beatAt ?? null;
}

/** Lo último que se sabe de una sesión abierta, nunca antes de su inicio. */
function lastKnownAliveAt(ctx: QueryContext, row: SessionRow): Date {
  let end = row.startedAt.getTime();
  for (const mark of [readSessionBeat(ctx, row.id), row.lastSeenAt]) {
    if (mark !== null && mark.getTime() > end) end = mark.getTime();
  }
  return new Date(end);
}

/**
 * El cierre que pide una persona AHORA (`closedBy: 'user'`): el Stop
 * (`stopSession`) y un estado marcado ahora (`addStateEvent` con
 * `occurredAt: 'now'`). `endedAt` es el "ahora" de esa sesión: el reloj del
 * watcher si la sigue, la pared si no.
 *
 * La diferencia con `closeOwnSession`: un `endedAt` anterior al inicio no la
 * deja abierta. "Ahora" solo queda antes del inicio porque la hora del sistema
 * ha ido hacia atrás desde que empezó (H-010; la hora de red corrigiendo un
 * reloj adelantado), y dejarla abierta era un cierre que parecía funcionar
 * mientras la sesión seguía "jugando ahora" sin que nada lo dijera. Se cierra
 * en lo último que se sabe de ella —su latido local o su señal de vida— y, si
 * no hay nada posterior al inicio, en el inicio: duración 0, sin inventar ni
 * restar. El resto de resultados, como `closeOwnSession`.
 */
export function closeOwnSessionNow(
  ctx: QueryContext,
  sessionId: string,
  endedAt: Date,
): CloseSessionResult {
  return ctx.store.transaction((): CloseSessionResult => {
    const input = { endedAt, closedBy: 'user' } as const;
    const result = closeOwnSession(ctx, sessionId, input);
    if (result.status !== 'ends_before_start') return result;
    const retried = closeOwnSession(ctx, sessionId, {
      ...input,
      endedAt: lastKnownAliveAt(ctx, result.session),
    });
    if (retried.status === 'ends_before_start') {
      throw new Error(`sessions: el cierre de ${sessionId} no la cierra ni en su inicio`);
    }
    return retried;
  });
}

/**
 * El "ahora" de una sesión que el watcher sigue con su reloj monótono, o null
 * si no la sigue. Lo inyecta quien llama (el IPC, vía `trackedSessionNow`): las
 * consultas no conocen el watcher.
 */
export type TrackedSessionNow = (sessionId: string) => Date | null;

/**
 * `closeOpenOwnSessions` para un cambio de estado marcado AHORA: cada sesión
 * abierta propia se cierra en SU ahora (`sessionNow` si el watcher la sigue,
 * `wall` si no) con la regla de `closeOwnSessionNow`, así que ninguna queda
 * abierta por haber "empezado después" (`startedLater` siempre vacío). Los
 * fines pueden ser distintos entre sí: cada una el suyo, sin estirar ninguna.
 * Mismo contrato de errores que `closeOpenOwnSessions`.
 */
export function closeOpenOwnSessionsNow(
  ctx: QueryContext,
  playthroughId: string,
  now: { readonly wall: Date; readonly sessionNow?: TrackedSessionNow },
): CloseOpenSessionsResult {
  return forEachOpenOwnSession(ctx, playthroughId, (row) =>
    closeOwnSessionNow(ctx, row.id, now.sessionNow?.(row.id) ?? now.wall),
  );
}

/** Si el playthrough tiene alguna sesión abierta de ESTE dispositivo (R-10). */
export function hasOpenOwnSession(ctx: QueryContext, playthroughId: string): boolean {
  return (
    ctx.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.playthroughId, playthroughId),
          eq(sessions.deviceId, ctx.deviceId),
          isNull(sessions.endedAt),
          alive(sessions),
        ),
      )
      .get() !== undefined
  );
}

function forEachOpenOwnSession(
  ctx: QueryContext,
  playthroughId: string,
  close: (row: SessionRow) => CloseSessionResult,
): CloseOpenSessionsResult {
  const open = ctx.db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.playthroughId, playthroughId),
        eq(sessions.deviceId, ctx.deviceId),
        isNull(sessions.endedAt),
        alive(sessions),
      ),
    )
    .orderBy(asc(sessions.startedAt), asc(sessions.syncCreated), asc(sessions.id))
    .all();

  const closed: SessionRow[] = [];
  const startedLater: SessionRow[] = [];
  const failed: { sessionId: string; error: StoreError }[] = [];
  for (const session of open) {
    try {
      const result = close(session);
      if (result.status === 'closed') closed.push(result.session);
      else if (result.status === 'ends_before_start') startedLater.push(result.session);
    } catch (error) {
      if (!isStoreError(error)) throw error;
      failed.push({ sessionId: session.id, error });
    }
  }
  return { closed, startedLater, failed };
}
