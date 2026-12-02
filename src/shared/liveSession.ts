// UNA SESIÓN EN VIVO EN OTRO DISPOSITIVO (AFTERPLAY-2.0.md §10.8).
//
// Una sesión abierta de otro PC se pinta "Playing on PC-A" y sin botón Stop:
// solo su dueño la cierra (§10.1). Dos excepciones, ambas aquí y no repartidas
// por la interfaz:
//  · un CRONÓMETRO (`startedBy === 'timer'`) lo para cualquier PC, porque lo
//    abrió una persona a mano (móvil o escritorio) y otra persona lo cierra;
//  · si lleva más de 3 minutos sin señal, se dice («Still open on X, last seen
//    …», `remoteOpenWords`) para que nadie espere a un PC apagado. No se
//    cierra sola por eso: la limpieza es del barrido del hub (§10.5).

import type { TimeFormat } from './dateTypes';
import { formatDayMonthYear, formatTime } from './format';

/** Cuánto puede callarse una sesión ajena antes de avisar de que no hay señal. */
export const NO_SIGNAL_AFTER_MS = 3 * 60_000;

// Lo mínimo que hace falta saber de una sesión abierta. `lastHeartbeatAt` es la
// señal de vida SINCRONIZADA (`lastSeenAt`, cada ≥60 s), no el latido local.
export type LiveSessionSignal = {
  readonly startedAt: Date;
  readonly lastHeartbeatAt: Date | null;
};

/** La última señal de vida, o el arranque si nunca llegó a latir. */
export const lastSignalAt = (session: LiveSessionSignal): Date =>
  session.lastHeartbeatAt ?? session.startedAt;

/** Cuánto lleva sin dar señal (nunca negativo: relojes de dos PCs no cuadran). */
export const signalAgeMs = (session: LiveSessionSignal, now: number): number =>
  Math.max(0, now - lastSignalAt(session).getTime());

/** ¿Lleva más de 3 minutos sin señal? Justo 3 minutos todavía no. */
export const hasNoSignal = (session: LiveSessionSignal, now: number): boolean =>
  signalAgeMs(session, now) > NO_SIGNAL_AFTER_MS;

/** «4m», «2h 5m», «1d 3h»: para «No signal for X», con la duración de la casa (§2.5). */
export const formatSignalAge = (ms: number): string => {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? `${days}d` : `${days}d ${restHours}h`;
};

// ── Hasta dónde cuenta una sesión abierta (P3-H2) ───────────────────────────
//
// Una sola regla para todo lo que suma tiempo con una sesión abierta (el
// edificio de Sessions, su marcador y su diario, la Home, la ficha):
//  · la de ESTE PC cuenta hasta ahora: se está jugando aquí y crece;
//  · la de OTRO dispositivo cuenta hasta su última señal sincronizada
//    (`lastSeenAt`, o su arranque si nunca latió) y nunca con el reloj de este
//    PC. Mientras la señal es fresca se dice «Playing on X now»; sin señal,
//    «Still open on X, last seen…», y su tiempo se queda donde la vio.
// Antes contaba hasta «ahora» siempre: una sesión de otro PC que se apagó sin
// cerrarla sumaba horas sin tope (146 h en «Last two weeks» a los seis días).

export type OpenSessionClock = LiveSessionSignal & { readonly deviceId: string };

/**
 * El instante (ms) hasta el que cuenta una sesión ABIERTA: `now` si es de este
 * PC; su última señal si es de otro (entre su arranque y `now`: dos relojes no
 * cuadran). Sin la lista de dispositivos (`thisDeviceId` null) se trata como
 * propia, como `isOwnLiveSession`.
 */
export const openSessionEndMs = (
  session: OpenSessionClock,
  thisDeviceId: string | null,
  now: number,
): number => {
  const start = session.startedAt.getTime();
  if (isOwnLiveSession(session, thisDeviceId)) return Math.max(start, now);
  return remoteLastSeenMs(session, now);
};

/**
 * Hasta dónde cuenta una sesión abierta de OTRO dispositivo: su última señal,
 * entre su arranque y `now` (dos relojes no cuadran).
 */
export const remoteLastSeenMs = (session: LiveSessionSignal, now: number): number => {
  const start = session.startedAt.getTime();
  return Math.min(Math.max(start, lastSignalAt(session).getTime()), Math.max(start, now));
};

// ── Cómo se dice una sesión abierta de otro dispositivo (SYN-H10) ──────────
//
// Una sola frase en todas partes (Home, la barra «Now playing», la ficha, el
// edificio de Sessions, el modo TV y la web): con señal fresca, «Playing on
// PC-A now, since 18:01»; sin señal (más de 3 minutos), «Still open on PC-A,
// last seen at 18:40». Y su tiempo es el de `remoteLastSeenMs`: no corre con el
// reloj de quien mira.

/** «at 10:00» si fue hoy (de calendario); si no, «on 10 Dec 2026 at 10:00». */
export const lastSeenWhen = (at: number, now: number, timeFormat: TimeFormat): string => {
  const date = new Date(at);
  const today = new Date(now);
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const clock = formatTime(date, timeFormat);
  return sameDay ? `at ${clock}` : `on ${formatDayMonthYear(date)} at ${clock}`;
};

/**
 * La frase de una sesión abierta en OTRO dispositivo: «Playing on PC-A now,
 * since 18:01» con señal fresca; «Still open on PC-A, last seen at 18:40» sin
 * ella. `lastSeen` es hasta donde cuenta (`remoteLastSeenMs`).
 */
export const remoteOpenWords = (
  deviceName: string,
  start: number,
  lastSeen: number,
  now: number,
  timeFormat: TimeFormat,
): string =>
  now - lastSeen > NO_SIGNAL_AFTER_MS
    ? `Still open on ${deviceName}, last seen ${lastSeenWhen(lastSeen, now, timeFormat)}`
    : `Playing on ${deviceName} now, since ${formatTime(new Date(start), timeFormat)}`;

/** Una sesión abierta de otro dispositivo: si calla, hasta dónde cuenta, cuánto y cómo se dice. */
export type RemoteOpen = {
  /** Más de 3 minutos sin señal: «Still open…» y nada que parezca en marcha. */
  readonly stale: boolean;
  readonly lastSeen: number;
  readonly seconds: number;
  readonly words: string;
};

export const remoteOpenOf = (
  session: LiveSessionSignal,
  deviceName: string,
  now: number,
  timeFormat: TimeFormat,
): RemoteOpen => {
  const start = session.startedAt.getTime();
  const lastSeen = remoteLastSeenMs(session, now);
  return {
    stale: now - lastSeen > NO_SIGNAL_AFTER_MS,
    lastSeen,
    seconds: (lastSeen - start) / 1000,
    words: remoteOpenWords(deviceName, start, lastSeen, now, timeFormat),
  };
};

/** Los segundos que lleva una sesión abierta con la regla de `openSessionEndMs`. */
export const openSessionSeconds = (
  session: OpenSessionClock,
  thisDeviceId: string | null,
  now: number,
): number => (openSessionEndMs(session, thisDeviceId, now) - session.startedAt.getTime()) / 1000;

export type LiveSessionOwner = {
  readonly deviceId: string;
  readonly startedBy: string;
};

/** ¿La sesión abierta es de este dispositivo? */
export const isOwnLiveSession = (
  session: Pick<LiveSessionOwner, 'deviceId'>,
  thisDeviceId: string | null,
): boolean => thisDeviceId === null || session.deviceId === thisDeviceId;

/**
 * ¿Un juego de la biblioteca está en vivo en OTRO dispositivo? (`liveDeviceId`
 * es el de este PC si hay una propia abierta, así que "ajeno" = solo ajenas.)
 */
export const isLiveElsewhere = (
  game: { readonly isLive: boolean; readonly liveDeviceId?: string | null },
  thisDeviceId: string | null,
): boolean =>
  game.isLive &&
  thisDeviceId !== null &&
  game.liveDeviceId !== undefined &&
  game.liveDeviceId !== null &&
  game.liveDeviceId !== thisDeviceId;

/**
 * ¿Se puede parar desde este PC? La propia, siempre; la ajena solo si es un
 * cronómetro. `sessions:close` cierra con `closedBy: 'user'`, que es lo que
 * permite el cierre de un cronómetro desde otro dispositivo.
 *
 * Con `thisDeviceId` null (la lista de dispositivos aún no ha llegado) se
 * trata como propia: es el comportamiento de antes y dura un parpadeo.
 */
export const canStopLiveSession = (
  session: LiveSessionOwner,
  thisDeviceId: string | null,
): boolean => isOwnLiveSession(session, thisDeviceId) || session.startedBy === 'timer';
