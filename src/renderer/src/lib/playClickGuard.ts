// EL SEGUNDO CLIC DE UN DOBLE CLIC EN PLAY (H-007).
//
// El botón Play de la ficha se convierte en Stop en cuanto la sesión abre, así
// que el segundo clic de un doble clic caía en Stop: una sesión de 0 s en el
// historial y, segundos después, otra que abría el watcher. En la Home el
// botón desaparece con el juego en marcha, pero el segundo clic podía llegar
// antes y lanzar el .exe dos veces.
//
// La regla, la misma en los dos sitios: mientras un Play está en curso y
// durante un segundo después de terminar, otro clic en ese botón no hace
// nada. Pasado ese segundo, Stop funciona como siempre.

export const PLAY_SETTLE_MS = 1000;

export type PlayClickGuard = {
  /** ¿Hay que ignorar este clic? */
  ignores: () => boolean;
  /** Corre un Play: mientras dura, y un segundo después, ignores() es true. */
  run: (play: () => Promise<void>) => Promise<void>;
};

// El reloj de serie es MONÓTONO (performance.now), no el de pared: si la hora
// del sistema retrocedía tras un Play (ajuste de hora, sincronización NTP),
// `now() - settledAt` salía negativo, ignores() se quedaba en true y todo clic
// posterior en Stop o Play se tragaba hasta volver a montar la página. Y por
// si un reloj inyectado retrocede igual, un tiempo transcurrido negativo
// tampoco cuenta como "acaba de terminar".
const monotonicNow = (): number => performance.now();

export const createPlayClickGuard = (now: () => number = monotonicNow): PlayClickGuard => {
  let running = false;
  let settledAt = Number.NEGATIVE_INFINITY;
  return {
    ignores: () => {
      if (running) return true;
      const elapsed = now() - settledAt;
      return elapsed >= 0 && elapsed < PLAY_SETTLE_MS;
    },
    run: async (play) => {
      running = true;
      try {
        await play();
      } finally {
        running = false;
        settledAt = now();
      }
    },
  };
};
