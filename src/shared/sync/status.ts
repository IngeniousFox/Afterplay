// Lo que el proceso principal le cuenta a la interfaz del sync (§9.3, §16):
// el estado del emparejado y del último ciclo, con el fallo ya traducido a una
// frase que se pueda leer sin saber qué es un hub. Sin electron ni red: lo
// usan main, preload y renderer.

import { isLinuxPlatform } from '../platformWords';

export interface SyncProblem {
  /** El código del motor o del protocolo (`clock_ahead`, `unauthorized`…). */
  readonly code: string;
  /** La frase para el usuario, en inglés como el resto de la interfaz. */
  readonly message: string;
  /** ¿Se arregla solo? false = hace falta que el usuario haga algo. */
  readonly retrying: boolean;
}

export interface SyncStatus {
  /** false en un test E2E: el sync no existe en ese proceso. */
  readonly available: boolean;
  readonly paired: boolean;
  readonly hubUrl: string | null;
  /** Hay un ciclo en marcha ahora mismo. */
  readonly running: boolean;
  /**
   * Lo que la interfaz enseña como «Syncing»: un ciclo que sube cambios de este
   * PC o que pidió la persona, durante al menos un instante perceptible aunque
   * el ciclo dure menos. Los sondeos periódicos sin nada que subir no cuentan.
   */
  readonly busy: boolean;
  /** Filas de este PC que el hub aún no tiene (`syncDirty`). */
  readonly pendingChanges: number;
  /** Cuándo (hora de pared) está armado el siguiente intento, o null. */
  readonly nextAttemptAt: number | null;
  readonly lastPushAt: number | null;
  readonly lastPullAt: number | null;
  readonly problem: SyncProblem | null;
  /** Emparejado pero parado a propósito (un perfil de desarrollo con un hub de producción). */
  readonly disabledReason: string | null;
}

export interface PairRequest {
  readonly hubUrl: string;
  readonly code: string;
}

/** Los códigos que no se arreglan reintentando, con su frase. */
const BLOCKING: Readonly<Record<string, string>> = {
  clock_ahead:
    "This PC's clock is ahead of the real time. Fix the date and time in Windows and Afterplay will sync again.",
  schema_too_old: 'Update Afterplay to keep syncing.',
  protocol_mismatch: 'Update Afterplay to keep syncing.',
  unauthorized: 'This PC is no longer authorized. Unpair it and pair it again with a new code.',
  restart_required: 'Restart Afterplay to keep syncing.',
};

const CLOCK_AHEAD_ELSEWHERE =
  "This PC's clock is ahead of the real time. Fix this PC's date and time and Afterplay will sync again.";

/**
 * Traduce un fallo de ciclo a una frase. `clock_ahead` se reintenta solo (el
 * usuario corrige la hora y el siguiente ciclo pasa), pero hace falta que lo
 * sepa, así que se cuenta entre los que piden una acción.
 */
export function describeSyncProblem(
  code: string | null,
  rawMessage: string | null,
  platform = 'win32',
): SyncProblem | null {
  if (code === null && rawMessage === null) return null;
  const key = code ?? 'internal';
  // On Linux the clock is not set "in Windows" (`platform` is process.platform).
  const blocking =
    key === 'clock_ahead' && isLinuxPlatform(platform) ? CLOCK_AHEAD_ELSEWHERE : BLOCKING[key];
  if (blocking) return { code: key, message: blocking, retrying: key === 'clock_ahead' };
  switch (key) {
    case 'network':
      return {
        code: key,
        message: "Can't reach the hub. Afterplay will keep trying.",
        retrying: true,
      };
    case 'quota_exceeded':
      return {
        code: key,
        message: 'The hub is over its storage or request quota. Afterplay will keep trying.',
        retrying: true,
      };
    case 'hub_behind':
      return {
        code: key,
        message: 'The hub has not been updated for this version of Afterplay yet.',
        retrying: true,
      };
    default:
      // El texto crudo (del motor o del hub) no se enseña: son notas internas,
      // a veces en español (SYN-H7). El código sí, para poder buscarlo.
      return {
        code: key,
        message: `Sync failed (${key}). Afterplay will try again.`,
        retrying: true,
      };
  }
}

export type SyncTone = 'ok' | 'busy' | 'offline' | 'error' | 'off';

/** Lo que enseñan la pastilla, Ajustes y la tele: una sola derivación (SYN-H2). */
export interface SyncView {
  readonly tone: SyncTone;
  /** La palabra de la pastilla. */
  readonly label: string;
  /** El titular del desplegable y de Ajustes. */
  readonly heading: string;
  /** La frase de debajo. Solo dice «todo enviado» si no queda nada pendiente. */
  readonly sentence: string;
}

/** «Next try in…» a partir de la hora armada del siguiente intento. */
export function describeNextTry(nextAttemptAt: number | null, now: number): string | null {
  if (nextAttemptAt === null) return null;
  const seconds = (nextAttemptAt - now) / 1000;
  return seconds < 60
    ? 'Next try in under a minute.'
    : `Next try in about ${Math.round(seconds / 60)} min.`;
}

// Compacto a propósito: va en el arranque del escritorio (la pastilla), que
// tiene tope de tamaño (electron.vite.config.ts).
const view = (tone: SyncTone, label: string, heading: string, sentence: string): SyncView => ({
  tone,
  label,
  heading,
  sentence,
});

/**
 * El estado que se enseña, sacado de lo que de verdad hay: cambios sin subir,
 * un ciclo visible en marcha y el resultado del último. Orden: apagado a
 * propósito, ciclo visible, problema, cambios pendientes, al día.
 */
export function describeSyncView(status: SyncStatus, now: number): SyncView {
  const { problem, pendingChanges: pending } = status;
  const unsent =
    pending > 0
      ? `${pending === 1 ? '1 change' : `${pending} changes`} on this PC not sent yet.`
      : '';
  if (status.disabledReason !== null) {
    return view('off', 'Sync off', 'Sync paused', status.disabledReason);
  }
  if (status.busy) return view('busy', 'Syncing', 'Syncing', 'Sending and receiving changes now.');
  if (problem) {
    // "network" es estar sin conexión: nada va mal en la app, así que no va en
    // rojo. El resto de fallos que se reintentan solos también se quedan en
    // gris; solo lo que pide una acción tuya va en rojo.
    const needsYou = !problem.retrying || problem.code === 'clock_ahead';
    const sentence = [
      problem.message,
      unsent,
      needsYou ? null : describeNextTry(status.nextAttemptAt, now),
    ]
      .filter(Boolean)
      .join(' ');
    if (problem.code === 'network') return view('offline', 'Offline', 'Offline', sentence);
    return needsYou
      ? view('error', 'Sync error', 'Sync stopped', sentence)
      : view('offline', 'Retrying', 'Sync will retry', sentence);
  }
  if (pending > 0) return view('busy', 'Syncing', 'Changes to send', unsent);
  return view('ok', 'Synced', 'Up to date', 'Everything on this PC has been sent.');
}

/** Lo que se sabe de la respuesta además del código (para afinar la frase). */
export interface PairErrorDetail {
  /** El estado HTTP si la dirección CONTESTÓ (null: no hubo respuesta). */
  readonly httpStatus?: number | null;
  /** Con `rate_limited`: segundos hasta poder reintentar. */
  readonly retryAfterSec?: number | null;
}

const minutesText = (seconds: number): string => {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
};

/**
 * Frase para un fallo AL EMPAREJAR (el hub contestó o no). Siempre en inglés y
 * diciendo qué hacer: nunca el texto crudo del hub, que un hub anterior manda
 * en español (SYN-H7).
 */
export function describePairError(code: string | null, detail: PairErrorDetail = {}): string {
  switch (code) {
    case 'enroll_code_invalid':
      return 'That code is not valid or has expired. Create a new one in the web app and try again.';
    case 'rate_limited':
      return `Too many wrong pairing codes, so the hub has paused pairing for safety. Try again in ${
        detail.retryAfterSec != null ? minutesText(detail.retryAfterSec) : 'a few minutes'
      }.`;
    case 'network': {
      // La dirección contestó, pero no con el protocolo del hub (SYN-H6): un
      // 404/405 de otro servidor, una página HTML… Revisar la conexión no sirve.
      const status = detail.httpStatus ?? null;
      if (status !== null && status >= 500) {
        return `The hub at that address answered with an error (HTTP ${status}). Try again in a moment, or check the address.`;
      }
      if (status !== null) return "That address doesn't look like an Afterplay hub.";
      return "Couldn't reach the hub. Check the address and your connection.";
    }
    case 'schema_too_old':
    case 'protocol_mismatch':
      return 'This version of Afterplay is too old for that hub. Update Afterplay first.';
    case 'invalid_request':
      return 'The hub did not accept the request. Check the address and the code.';
    case 'not_found':
      return "That address doesn't look like an Afterplay hub.";
    case 'unauthorized':
      return 'The hub did not accept this PC. Create a new code in the web app and try again.';
    case 'quota_exceeded':
      return 'The hub is over its daily quota. Try again later.';
    case 'internal':
      return 'The hub had an unexpected problem. Try again in a moment.';
    default:
      return code
        ? `Pairing failed (${code}). Try again, or create a new code in the web app.`
        : 'Pairing failed unexpectedly. Try again.';
  }
}

/**
 * El aviso ANTES del bloqueo (SYN-H7): tras `failures` códigos fallidos
 * seguidos, cuántos quedan antes de que el hub pare el emparejado. Solo a
 * partir de que queden dos; null antes. El fallo que agota los intentos dice
 * que el emparejado ya está parado y cuánto (antes solo lo sabía el intento
 * siguiente). El hub cuenta por biblioteca y este PC solo ve los suyos, así que
 * es un aviso, no una cuenta exacta; el hub no lo dice él para no revelar qué
 * bibliotecas existen.
 */
export function pairAttemptsWarning(
  failures: number,
  maxFailures: number,
  lockMs: number,
): string | null {
  const left = maxFailures - failures;
  if (left === 0) {
    return `That was the last try: the hub has paused pairing for ${minutesText(lockMs / 1000)}.`;
  }
  if (left > 2 || left < 1) return null;
  return `${left === 1 ? '1 try' : `${left} tries`} left before the hub pauses pairing for ${minutesText(lockMs / 1000)}.`;
}
