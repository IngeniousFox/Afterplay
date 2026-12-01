import { getOpenSessions } from '../db/v2/queries/sessions/open';
import type { ControllerTimeSource, QueryContext } from '../db/v2/queries/common/context';
import type { WriteStore } from '../db/v2/store';
import { sdlPadReader } from '../gamepad';
import { ControllerMeter } from './meter';
import { describeError } from '../lib/safeLog';

// El medidor de tiempo con mando de la app (§10.9): UNO por proceso, con el
// lector de SDL. La base lo recibe como `controllerTime` de su contexto
// (`appDb.ts`), y el cierre de una sesión propia (`closeOwnSession`) le pide
// sus segundos con mando. Qué sesiones sigue lo decide `startControllerMeter`,
// mirando las sesiones propias abiertas tras cada cambio en `sessions`.

const meter = new ControllerMeter({
  reader: sdlPadReader,
  now: Date.now,
  every: (ms, fn) => {
    const timer = setInterval(fn, ms);
    // Que el muestreo no retenga el proceso al salir.
    timer.unref();
    return () => clearInterval(timer);
  },
  log: (message) => console.log(message),
});

/** Lo que el contexto de la base consulta al cerrar una sesión propia. */
export const appControllerTime: ControllerTimeSource = {
  secondsFor: (session, endedAt) => meter.secondsFor(session, endedAt),
};

/** Las sesiones propias abiertas que mide el medidor: de juego o de emulador, sin cronómetros. */
const ownOpenSessions = (ctx: QueryContext): { id: string; startedAt: Date }[] =>
  getOpenSessions(ctx)
    .filter((session) => session.deviceId === ctx.deviceId && session.startedBy !== 'timer')
    .map((session) => ({ id: session.sessionId, startedAt: session.startedAt }));

/**
 * Engancha el medidor a la base: mira las sesiones propias abiertas ahora y
 * tras cada transacción que toque `sessions` (abrir, cerrar, adoptar, borrar).
 * Devuelve la función que lo suelta todo (salida de la app).
 */
export function startControllerMeter(store: WriteStore, ctx: QueryContext): () => void {
  const refresh = (): void => {
    try {
      meter.setOpenSessions(ownOpenSessions(ctx));
    } catch (error) {
      // Medir es accesorio: un fallo aquí nunca toca las sesiones.
      console.warn('[controller] no pude leer las sesiones abiertas:', describeError(error));
    }
  };
  refresh();
  const unsubscribe = store.onChange((change) => {
    if (change.tables.includes('sessions')) refresh();
  });
  return () => {
    unsubscribe();
    meter.dispose();
  };
}
