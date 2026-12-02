import { and, eq, isNull, lte, max } from 'drizzle-orm';
import { isTimerStale } from '../../../../../shared/timerFreshness';
import { emulators, games, playthroughs, sessions, stateEvents } from '../../schema';
import { alive } from '../../store';
import { liveEmulator, liveGame, liveSession, type QueryContext } from '../common';
import type { Session } from '../../../../../shared/dto';
import { rereadSession } from './dto';
import { resolvePlaythroughForSession } from './resolvePlaythrough';

// Abrir sesiones (sustituye a `startGameSession.ts` y `createEmulatorSession.ts`
// de la 1.x; CONSULTAS.md §2.2 y §3.2).
//
// Toda sesión que abre el escritorio es de ESTE dispositivo (§10.1), medida,
// con precisión de instante y con su primera señal de vida en el arranque:
// `deviceId` = este, `source: 'measured'`, `datePrecision: 'datetime'`,
// `lastSeenAt = startedAt`. `startedBy` dice quién la abrió: `'watcher'` o
// `'play'` (el botón Play). Los cronómetros (`'timer'`) no los crea nunca el
// escritorio: su dueño es el dispositivo `web` (§13.3).
//
// UNICIDAD (§7.7, §10.4): como mucho una sesión abierta por juego (o por
// emulador) EN ESTE DISPOSITIVO. La consulta lo comprueba antes de crear y
// devuelve `null`, como hoy; la regla de la puerta (`open_session`) queda solo
// como red de seguridad. Lo que cambia respecto a la 1.x: una sesión abierta
// en OTRO PC ya no bloquea. Si el juego arranca aquí, se abre la mía y habrá
// dos abiertas, una por PC, que es lo que pasó (D-15).
//
// CONTRATO DE ERRORES: `null` para todo caso esperado (ya abierta, juego o
// emulador borrado o inexistente, cronómetro vivo). Un `StoreError` de la
// puerta se propaga sin escribir nada (la transacción se deshace entera); el
// watcher lo captura por sesión con `captureStoreError` (ver `errors.ts`).

export type SessionOpener = 'watcher' | 'play';

/** ¿Hay una sesión propia abierta para algún playthrough del juego? */
function ownOpenSessionForGame(ctx: QueryContext, gameId: string): boolean {
  // La misma condición que la red de seguridad de la puerta
  // (`assertSingleOpenSession`): sesión propia, abierta y sin lápida, de
  // cualquier playthrough VIVO del juego. Si fueran
  // distintas, la puerta podría rechazar lo que esta consulta deja pasar.
  const row = ctx.db
    .select({ id: sessions.id })
    .from(sessions)
    .innerJoin(playthroughs, eq(playthroughs.id, sessions.playthroughId))
    .where(
      and(
        eq(playthroughs.gameId, gameId),
        eq(sessions.deviceId, ctx.deviceId),
        isNull(sessions.endedAt),
        alive(sessions),
        // Una sesión propia que sigue abierta pero cuelga de un playthrough con
        // lápida (borrado o fusionado en otro PC mientras se jugaba aquí) ya no
        // existe para nadie: getOpenSessions no la devuelve, así que el watcher
        // nunca la cerraría. Si contara, ese juego no volvería a medirse.
        alive(playthroughs),
      ),
    )
    .get();
  return row !== undefined;
}

/**
 * ¿Lleva el tiempo de este juego un cronómetro vivo (de cualquier
 * dispositivo)? §10.4: "como hoy, no se abre otra; el tiempo lo lleva el
 * cronómetro". Solo si NO está rancio (`isTimerStale`, 24 h sin señal): en la
 * 1.x el watcher cerraba el rancio en el mismo ciclo y luego abría la suya;
 * en la 2.0 ese barrido es del hub (§10.5) y este PC no puede cerrarlo (no es
 * el dueño), así que contar uno rancio bloquearía el juego para siempre. La
 * señal de vida del cronómetro es su `lastSeenAt`. En la fase 2 no llega
 * ninguno (sin sync), pero la rama se conserva.
 */
function freshTimerForGame(ctx: QueryContext, gameId: string, now: Date): boolean {
  const timers = ctx.db
    .select({ startedAt: sessions.startedAt, lastSeenAt: sessions.lastSeenAt })
    .from(sessions)
    .innerJoin(playthroughs, eq(playthroughs.id, sessions.playthroughId))
    .where(
      and(
        eq(playthroughs.gameId, gameId),
        eq(sessions.startedBy, 'timer'),
        isNull(sessions.endedAt),
        liveSession(),
      ),
    )
    .all();
  return timers.some(
    (timer) =>
      !isTimerStale(
        { startedAt: timer.startedAt, lastHeartbeatAt: timer.lastSeenAt },
        now.getTime(),
      ),
  );
}

/**
 * El final más reciente de una sesión PROPIA y viva de este juego (de
 * cualquier playthrough vivo, medida o manual), sin contar finales en el
 * futuro; null si no hay ninguna. Es el suelo de una sesión fechada hacia
 * atrás: lo que cerró un Quit, un Stop o un bloqueo no se vuelve a pisar
 * (H-008). El watcher la lee además para saber si el proceso que ve es el
 * mismo que ya se midió.
 */
export function latestOwnSessionEndForGame(
  ctx: QueryContext,
  gameId: string,
  now: Date = ctx.now(),
): Date | null {
  const row = ctx.db
    .select({ endedAt: max(sessions.endedAt) })
    .from(sessions)
    .innerJoin(playthroughs, eq(playthroughs.id, sessions.playthroughId))
    .where(
      and(
        eq(playthroughs.gameId, gameId),
        eq(sessions.deviceId, ctx.deviceId),
        lte(sessions.endedAt, now),
        alive(sessions),
        alive(playthroughs),
      ),
    )
    .get();
  return row?.endedAt ?? null;
}

/** El evento de estado vivo más reciente del juego que no esté en el futuro. */
function latestStateEventForGame(ctx: QueryContext, gameId: string, now: Date): Date | null {
  const row = ctx.db
    .select({ occurredAt: max(stateEvents.occurredAt) })
    .from(stateEvents)
    .innerJoin(playthroughs, eq(playthroughs.id, stateEvents.playthroughId))
    .where(
      and(
        eq(playthroughs.gameId, gameId),
        lte(stateEvents.occurredAt, now),
        alive(stateEvents),
        alive(playthroughs),
      ),
    )
    .get();
  return row?.occurredAt ?? null;
}

export interface StartGameSessionOptions {
  /**
   * Cuándo empezó de verdad (H-008: el proceso nació antes de que el watcher
   * lo viera). Sin ella, ahora. Nunca se queda en el futuro ni antes del
   * último final de una sesión propia del juego ni de su último evento de
   * estado: se sube hasta ahí sin avisar. Las demás cotas (bloqueo, despertar,
   * el tope de horas) son del watcher, que es quien sabe de ellas.
   */
  readonly startedAt?: Date;
  /**
   * La hora de pared buena cuando el watcher sabe que la del proceso va
   * atrasada (SYN-H12: tras adelantar el reloj de Windows, la de Node tarda
   * hasta un minuto en seguirlo). Sustituye a `ctx.now()` como techo del inicio
   * y como `lastSeenAt`. Sin ella, `ctx.now()`.
   */
  readonly now?: Date;
}

/**
 * Empezar a jugar un juego: garantiza un playthrough activo
 * (`resolvePlaythroughForSession`, creando uno si toca) y le cuelga una
 * sesión medida abierta, todo en una transacción. El evento `started` y la
 * sesión comparten el mismo instante: el inicio de la sesión, que es
 * `ctx.now()` (leído una sola vez) salvo que se pida otro con
 * `options.startedAt`. `lastSeenAt` es siempre ese `ctx.now()`: la última vez
 * que se supo vivo es al abrirla, así que si la app muere antes del primer
 * latido se cierra ahí y lo fechado hacia atrás no se pierde. Sin
 * `startedAt`, las dos coinciden.
 *
 * Devuelve `null` sin escribir nada si: el juego no existe o está borrado; ya
 * hay una sesión propia abierta del juego; o un cronómetro vivo lleva su
 * tiempo. Un `StoreError` inesperado se propaga.
 */
export function startGameSession(
  ctx: QueryContext,
  gameId: string,
  startedBy: SessionOpener,
  options: StartGameSessionOptions = {},
): Session<string> | null {
  const sessionId = ctx.store.transaction((): string | null => {
    if (!isGameAlive(ctx, gameId)) return null;
    if (ownOpenSessionForGame(ctx, gameId)) return null;
    const now = options.now ?? ctx.now();
    if (freshTimerForGame(ctx, gameId, now)) return null;

    const startedAt = clampStart(ctx, gameId, options.startedAt, now);
    const { playthroughId } = resolvePlaythroughForSession(ctx, gameId, startedAt);
    return ctx.store.create('sessions', {
      playthroughId,
      deviceId: ctx.deviceId,
      startedBy,
      source: 'measured',
      startedAt,
      datePrecision: 'datetime',
      lastSeenAt: now,
    }).id;
  });
  return sessionId === null ? null : rereadSession(ctx, sessionId);
}

// El inicio pedido, entre sus cotas: no después de ahora, no antes del último
// final de una sesión propia del juego (no se solapan) ni de su último evento
// de estado (el `started` del playthrough no puede quedar antes de lo que ya
// pasó: un Beaten, un On hold). Sin inicio pedido, ahora.
function clampStart(
  ctx: QueryContext,
  gameId: string,
  requested: Date | undefined,
  now: Date,
): Date {
  if (requested === undefined || Number.isNaN(requested.getTime())) return now;
  let start = Math.min(requested.getTime(), now.getTime());
  const lastEnd = latestOwnSessionEndForGame(ctx, gameId, now);
  if (lastEnd) start = Math.max(start, lastEnd.getTime());
  const lastEvent = latestStateEventForGame(ctx, gameId, now);
  if (lastEvent) start = Math.max(start, lastEvent.getTime());
  return start === now.getTime() ? now : new Date(start);
}

/** ¿Existe el juego y está vivo? */
export function isGameAlive(ctx: QueryContext, gameId: string): boolean {
  return (
    ctx.db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.id, gameId), liveGame()))
      .get() !== undefined
  );
}

/** ¿Existe el emulador y está vivo? */
export function isEmulatorAlive(ctx: QueryContext, emulatorId: string): boolean {
  return (
    ctx.db
      .select({ id: emulators.id })
      .from(emulators)
      .where(and(eq(emulators.id, emulatorId), liveEmulator()))
      .get() !== undefined
  );
}

/**
 * El watcher ha visto un emulador en marcha: sesión SIN juego asignado
 * (`playthroughId` null, `emulatorId` puesto), la bandeja "Pending".
 *
 * Devuelve `null` sin escribir si el emulador no existe o está borrado, o si
 * ya hay una sesión PROPIA abierta con ese emulador, asignada o no. Es la
 * regla de hoy y es más estricta que la de la puerta, que solo cuenta las no
 * asignadas como "del emulador" (`store.ts`, `assertSingleOpenSession`): una
 * sesión de emulador asignada en caliente sigue siendo la del proceso que el
 * watcher vigila (clave `emu:`), y abrir otra contaría dos veces la misma
 * tarde. Un `StoreError` inesperado se propaga.
 */
export function createEmulatorSession(
  ctx: QueryContext,
  emulatorId: string,
  /** `now`: la hora de pared buena si la del proceso va atrasada (SYN-H12). */
  options: { readonly now?: Date } = {},
): Session<string> | null {
  const sessionId = ctx.store.transaction((): string | null => {
    if (!isEmulatorAlive(ctx, emulatorId)) return null;
    const open = ctx.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.emulatorId, emulatorId),
          eq(sessions.deviceId, ctx.deviceId),
          isNull(sessions.endedAt),
          alive(sessions),
        ),
      )
      .get();
    if (open) return null;

    const now = options.now ?? ctx.now();
    return ctx.store.create('sessions', {
      emulatorId,
      deviceId: ctx.deviceId,
      startedBy: 'watcher',
      source: 'measured',
      startedAt: now,
      datePrecision: 'datetime',
      lastSeenAt: now,
    }).id;
  });
  return sessionId === null ? null : rereadSession(ctx, sessionId);
}
