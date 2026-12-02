// UN JUEGO RECIÉN LANZADO NO SE VUELVE A LANZAR (V19-6). En el modo TV, tres
// espacios de una frase tecleada fueron tres Play en dos segundos y tres
// procesos del juego. La guarda del renderer (playClickGuard) solo cubre el
// Play en curso y el segundo siguiente, y la del main (`isGameRunning`) depende
// del watcher, que tarda hasta una pasada (5 s) en ver el proceso nuevo. En
// ese hueco, cualquier Play de cualquier puerta (TV, Home, la ficha, Talk)
// lanzaba otro. Aquí el main recuerda lo que acaba de lanzar hasta que el
// watcher ha tenido tiempo de verlo.

/** Dos pasadas del watcher (POLL_INTERVAL_MS = 5 s) con margen. */
export const LAUNCH_SETTLE_MS = 12_000;

export type RecentLaunches = {
  /** ¿Se lanzó este juego hace menos de LAUNCH_SETTLE_MS? */
  justLaunched: (gameId: string) => boolean;
  /** Apunta un lanzamiento que arrancó. */
  remember: (gameId: string) => void;
};

/** `now` monótono: la hora de pared puede saltar hacia atrás. */
export const createRecentLaunches = (
  now: () => number = () => performance.now(),
): RecentLaunches => {
  const launchedAt = new Map<string, number>();
  return {
    justLaunched: (gameId) => {
      const at = launchedAt.get(gameId);
      if (at === undefined) return false;
      const elapsed = now() - at;
      if (elapsed >= 0 && elapsed < LAUNCH_SETTLE_MS) return true;
      launchedAt.delete(gameId);
      return false;
    },
    remember: (gameId) => {
      launchedAt.set(gameId, now());
    },
  };
};
