import { closeOwnSession, type CloseSessionInput, type QueryContext } from '../common';
import type { SessionRow } from '../../schema';
import type { Session } from '../../../../../shared/dto';
import { toSessionDto } from './dto';
import { readSessionBeat } from './heartbeat';

// Cerrar una sesión (sustituye a `closeSession.ts` de la 1.x; CONSULTAS.md
// §2.2 y §3.2). La única forma de cerrar es `closeOwnSession` de
// `common/sessionsClose.ts`: aquí solo se adapta su resultado a los dos
// contratos que el watcher y el IPC ya usan.
//
// `closedBy` es obligatorio y lo decide quien llama (R-12):
// - `'owner'`: los cierres automáticos del watcher (el proceso murió, pausa o
//   bloqueo del PC, reconciliación al arrancar, no visto en 120 s);
// - `'user'`: los que pide una persona (Stop, `sessions:close`: `stopSession`).
//
// Solo el dueño cierra (§10.1). Una sesión abierta de otro PC no se toca: las
// dos funciones lo tratan como "no la he cerrado yo" sin lanzar.
//
// CONTRATO DE ERRORES: los casos esperados son resultados (ver cada función).
// Un `StoreError` inesperado de la puerta se propaga (la transacción de
// `closeOwnSession` ya lo ha deshecho); el watcher lo captura por sesión con
// `captureStoreError`.

/**
 * "Ciérrala SOLO si estaba abierta y dime si has sido tú." Devuelve la sesión
 * ya cerrada si ESTA llamada la ha cerrado, y `null` en cualquier otro caso:
 * no existe, tiene lápida, ya estaba cerrada (no se recalcula: la cicatriz del
 * Stop seguido del cierre real del proceso), es de otro dispositivo, o
 * `endedAt` es anterior a su inicio (se deja abierta, que es reversible).
 *
 * De este valor cuelgan el aviso de sesión cerrada y el backup de la partida
 * en el watcher: "devuelve fila" significa "la he cerrado yo".
 */
export function closeSessionIfOpen(
  ctx: QueryContext,
  sessionId: string,
  input: CloseSessionInput,
): Session<string> | null {
  const result = closeOwnSession(ctx, sessionId, input);
  return result.status === 'closed' ? toSessionDto(result.session) : null;
}

/**
 * El Stop de una persona (`sessions:close`, closedBy `'user'`): la sesión
 * queda CERRADA siempre que se pueda cerrar desde aquí. `endedAt` es el
 * "ahora" de quien pulsa: el reloj de la sesión si el watcher la sigue, la
 * pared si no.
 *
 * La diferencia con `closeSession`: si `endedAt` es anterior a su inicio, no
 * se deja abierta. Para un Stop eso solo pasa porque la hora del sistema ha ido
 * hacia atrás desde que empezó (H-010; la hora de red corrigiendo un reloj
 * adelantado), y dejarla abierta era un Stop que parecía funcionar mientras la
 * sesión seguía "jugando ahora" sin que nada lo dijera. Se cierra en lo último
 * que se sabe de ella —su latido local o su señal de vida— y, si no hay nada
 * posterior al inicio, en el inicio: duración 0, sin inventar ni restar.
 *
 * Lo demás, como `closeSession`: ya cerrada se devuelve sin recalcular, de
 * otro PC (salvo un cronómetro) sin tocar, `null` si no existe o tiene lápida.
 */
export function stopSession(
  ctx: QueryContext,
  sessionId: string,
  endedAt: Date,
): Session<string> | null {
  return ctx.store.transaction((): Session<string> | null => {
    const input = { endedAt, closedBy: 'user' } as const;
    let result = closeOwnSession(ctx, sessionId, input);
    if (result.status === 'ends_before_start') {
      result = closeOwnSession(ctx, sessionId, {
        ...input,
        endedAt: lastKnownAliveAt(ctx, result.session),
      });
      if (result.status === 'ends_before_start') {
        throw new Error(`sessions: el Stop de ${sessionId} no la cierra ni en su inicio`);
      }
    }
    if (!('session' in result)) return null;
    return toSessionDto(result.session);
  });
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
 * Cierra si sigue abierta y devuelve SIEMPRE la sesión tal como queda: la
 * recién cerrada, o la que ya estaba cerrada sin recalcular nada. Si es de
 * otro dispositivo o `endedAt` es anterior a su inicio, la devuelve sin
 * tocar (sigue abierta). `null` solo si no existe o tiene lápida.
 */
export function closeSession(
  ctx: QueryContext,
  sessionId: string,
  input: CloseSessionInput,
): Session<string> | null {
  const result = closeOwnSession(ctx, sessionId, input);
  // No existe o tiene lápida: los únicos resultados sin fila.
  if (!('session' in result)) return null;
  return toSessionDto(result.session);
}
