// SI SE MUERE EL RENDERER DE LA VENTANA PRINCIPAL (RES-H1).
//
// Antes la ventana se quedaba en blanco para siempre: nadie escuchaba
// `render-process-gone`. El proceso principal (el vigilante de juegos, las
// sesiones, la bandeja) sigue vivo sin el renderer —la pasada lo comprobó: la
// sesión abierta se cerró bien—, así que lo único que hay que recuperar es la
// página.
//
// La regla: recargar sola dos veces, con espera creciente (0,5 s y 3 s); si se
// vuelve a morir una tercera vez en menos de un minuto, dejar de insistir y
// preguntar con «Reload» y «Quit». La pregunta es ASÍNCRONA: un diálogo síncrono
// pararía el proceso principal entero, vigilante incluido, mientras espera.
// Un renderer que aguanta un minuto vivo borra la cuenta.
//
// Puro (con el reloj y los temporizadores inyectados) para probar la regla sin
// Electron; mainWindow.ts lo conecta a la ventana.

export const RELOAD_DELAYS_MS = [500, 3000] as const;
export const CRASH_WINDOW_MS = 60_000;

export interface RendererRecoveryDeps {
  readonly now: () => number;
  readonly schedule: (run: () => void, delayMs: number) => void;
  readonly reload: () => void;
  /** Pregunta «Reload» / «Quit»; resuelve con lo elegido. */
  readonly ask: () => Promise<'reload' | 'quit'>;
  readonly quit: () => void;
  readonly log?: (message: string) => void;
}

export interface RendererRecovery {
  /** `render-process-gone` de la ventana principal. */
  onGone(reason: string): void;
}

export function createRendererRecovery(deps: RendererRecoveryDeps): RendererRecovery {
  const log = deps.log ?? ((message: string) => console.warn(message));
  let crashes: number[] = [];
  let asking = false;

  return {
    onGone(reason) {
      // Un cierre normal (la ventana se destruye al salir) no es una muerte.
      if (reason === 'clean-exit') return;
      const now = deps.now();
      crashes = crashes.filter((at) => now - at < CRASH_WINDOW_MS);
      crashes.push(now);
      const attempt = crashes.length;

      if (attempt <= RELOAD_DELAYS_MS.length) {
        const delay = RELOAD_DELAYS_MS[attempt - 1];
        log(
          `[window] el renderer se ha ido (${reason}): recargo en ${delay} ms (intento ${attempt})`,
        );
        deps.schedule(deps.reload, delay);
        return;
      }

      if (asking) return;
      asking = true;
      log(`[window] el renderer se ha ido ${attempt} veces en un minuto (${reason}): pregunto`);
      void deps.ask().then((choice) => {
        asking = false;
        if (choice === 'quit') {
          deps.quit();
          return;
        }
        // Quien pulsa «Reload» empieza de cero: si vuelve a fallar, otra vez
        // dos intentos solos antes de preguntar.
        crashes = [];
        deps.reload();
      });
    },
  };
}

/** El texto de la pregunta, en inglés y en frases. */
export const RENDERER_GONE_PROMPT = {
  message: 'Afterplay’s window stopped working.',
  detail:
    'It was reloaded twice and stopped again. Afterplay is still running in the background ' +
    'and keeps timing your games. You can try reloading the window again, or quit Afterplay.',
  buttons: ['Reload', 'Quit'] as const,
};
