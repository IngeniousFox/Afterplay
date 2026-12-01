import type { GameId, SessionId } from '../../shared/entityIds';

// Puente mínimo entre el watcher y quien necesite saber si un juego está
// corriendo AHORA. Existe para una regla concreta de las partidas guardadas
// (PARTIDAS-GUARDADAS.md §10bis.3): nunca restaurar con el juego abierto —
// escribir por debajo de un proceso vivo corrompe la partida, o el juego la
// sobrescribe al salir.
//
// Es una sonda inyectada y no un import directo del watcher a propósito: el
// watcher ya tiene el dato en memoria (su mapa de sesiones activas) y no
// hace falta ni consultar la BD ni escanear procesos otra vez. main/index.ts
// la conecta al crear el watcher.

let probe: (gameId: GameId) => boolean = () => false;

export const setRunningGamesProbe = (next: (gameId: GameId) => boolean): void => {
  probe = next;
};

export const isGameRunning = (gameId: GameId): boolean => {
  try {
    return probe(gameId);
  } catch {
    return false;
  }
};

// La segunda sonda, por la misma razón: el Stop (ipc/sessions.ts) pregunta
// por aquí el "ahora" de una sesión que el watcher sigue con su reloj
// monótono (ProcessWatcher.sessionNowFor). Sin watcher, o si falla, null: el
// Stop cierra con la pared y su suelo.
let sessionClock: (sessionId: SessionId) => Date | null = () => null;

export const setTrackedSessionClock = (next: (sessionId: SessionId) => Date | null): void => {
  sessionClock = next;
};

// La tercera (BIB-H13): el Play acaba de abrir su sesión y el watcher debe
// mirar pronto, no esperar a su tick de 5 s. Sin watcher no hace nada.
let playNudge: () => void = () => {};

export const setPlayNudge = (next: () => void): void => {
  playNudge = next;
};

export const nudgeWatcherAfterPlay = (): void => {
  try {
    playNudge();
  } catch {
    // Un fallo aquí no puede tumbar el Play: el tick de 5 s sigue ahí.
  }
};

export const trackedSessionNow = (sessionId: SessionId): Date | null => {
  try {
    return sessionClock(sessionId);
  } catch {
    return null;
  }
};
