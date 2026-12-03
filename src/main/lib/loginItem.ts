import { app } from 'electron';

// SPEC 3E — "abierta por Windows al iniciar sesión" debe arrancar oculta en
// la bandeja, no mostrar la ventana. `app.getLoginItemSettings().wasOpenedAtLogin`
// (que este archivo usaba antes) es un campo SOLO de macOS — en Windows viene
// siempre `undefined`, así que esa comprobación era papel mojado ahí: la
// ventana se enseñaba siempre, venga el arranque de Windows o no.
//
// Windows no tiene un equivalente nativo a "sé que me abrió el inicio de
// sesión", así que hay que fabricarse uno: al registrar el inicio automático
// se le pasa un argumento propio (HIDDEN_LAUNCH_ARG), y se comprueba si el
// proceso arrancó con él en `process.argv` — así se distingue de un
// doble-click manual del usuario, que nunca lleva ese argumento.
export const HIDDEN_LAUNCH_ARG = '--hidden';

export const wasOpenedHiddenAtLogin = (): boolean => {
  // Linux works the same way: its autostart entry (linuxAutostart.ts) passes
  // the same argument.
  if (process.platform === 'win32' || process.platform === 'linux') {
    return process.argv.includes(HIDDEN_LAUNCH_ARG);
  }
  // macOS sí tiene un campo real para esto — se mantiene el comportamiento
  // previo ahí sin cambios.
  if (process.platform === 'darwin') return app.getLoginItemSettings().wasOpenedAtLogin;
  return false;
};

/** Lo que decide si una ventana que ya puede enseñarse se queda en la bandeja. */
export interface RevealFacts {
  /** El proceso lo arrancó el inicio de sesión (`wasOpenedHiddenAtLogin`). */
  readonly loginStart: boolean;
  /** Se pidió el modo TV (`--bigpicture`): quiere pantalla. */
  readonly bigPicture: boolean;
  /** Una persona pidió la ventana durante el arranque (doble clic, acceso directo). */
  readonly personAsked: boolean;
  /** El arranque le enseñó un diálogo a la persona (la base, la identidad…). */
  readonly dialogShown: boolean;
  /** Este proceso ya decidió una vez: esto es una ventana recreada después. */
  readonly decidedBefore: boolean;
}

/**
 * V19-1: SOLO un arranque del inicio de sesión que nadie ha tocado se queda en
 * la bandeja. Tras «Use the backup…» la ventana se quedaba oculta (2 de 5, las
 * dos con «Start with Windows»): el arranque que preguntó era el del inicio de
 * sesión, y quien contestó el diálogo creía haberlo abierto con su doble clic.
 * Un arranque que preguntó algo, uno al que una persona le pidió la ventana, el
 * modo TV, o una ventana recreada más tarde en el mismo proceso (cuyo argv
 * sigue llevando `--hidden`), siempre acaban con la ventana a la vista.
 */
export const startsInTray = (facts: RevealFacts): boolean =>
  facts.loginStart &&
  !facts.bigPicture &&
  !facts.personAsked &&
  !facts.dialogShown &&
  !facts.decidedBefore;
