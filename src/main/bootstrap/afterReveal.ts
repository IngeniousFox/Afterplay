// LO ACCESORIO DEL ARRANQUE, DETRÁS DE LA VENTANA (P2-H4).
//
// La copia diaria (VACUUM INTO de la base entera, síncrona) y las pasadas de
// fondo corren en el proceso principal, el mismo que contesta las consultas
// con las que la ventana pinta su primera pantalla. Antes arrancaban en cuanto
// se abría la base, mientras el splash esperaba a Home: con una biblioteca de
// años, tras un cierre brusco (la copia del día por hacer, el disco frío), la
// ventana tardó 12,3 s. Ahora esperan a que la ventana esté a la vista, con un
// tope por si la ventana no llega nunca (un renderer roto): lo accesorio se
// retrasa, nunca se pierde. Puro: los relojes entran de fuera.

/** Lo más que espera lo accesorio a la ventana. */
export const STARTUP_EXTRAS_MAX_WAIT_MS = 30_000;

export type AfterRevealDeps = {
  /** Avisa (una vez) cuando la ventana está a la vista. */
  whenRevealed: (run: () => void) => void;
  setTimer: (run: () => void, ms: number) => void;
  maxWaitMs?: number;
};

/** Corre `run` una sola vez: al estar la ventana a la vista, o al tope. */
export const runAfterReveal = (deps: AfterRevealDeps, run: () => void): void => {
  let done = false;
  const once = (): void => {
    if (done) return;
    done = true;
    run();
  };
  deps.whenRevealed(once);
  deps.setTimer(once, deps.maxWaitMs ?? STARTUP_EXTRAS_MAX_WAIT_MS);
};
