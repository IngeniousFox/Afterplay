// SALIR CON UN JUEGO EN MARCHA (TV-H16).
//
// Cerrar Afterplay cierra las sesiones propias a la hora de salir
// (watcher.closeAllForQuit). Desde el relevo (watcher/sessionHandoff.ts, 2026-12-02),
// si al volver a abrirla el MISMO proceso del juego sigue vivo, la misma
// sesión sigue y cuenta el hueco, salvo que pasen más de 12 h o el PC duerma
// por medio (lo dormido no cuenta). Si el juego se cerró antes, la sesión
// acaba donde se salió. Como ese tiempo solo cuenta si Afterplay vuelve a
// abrirse, salir con algo cronometrándose lo dice y pregunta antes. Puro (sin
// Electron) para probar la regla y los textos, y en
// shared/ porque lo dicen igual el diálogo nativo (main/lifecycle/requestQuit)
// y la confirmación del modo TV (TvQuitConfirm).

/** Lo mínimo de una sesión abierta que hace falta para decidir. */
export interface QuitSessionLike {
  readonly gameId: string | null;
  readonly deviceId: string;
  readonly startedBy: string;
}

/**
 * Los títulos de lo que ESTE PC está cronometrando ahora. Fuera los
 * cronómetros (`startedBy = 'timer'`: los lleva el móvil y salir de aquí no
 * los para) y las sesiones de otros dispositivos. Una sesión sin juego (un
 * emulador sin asignar) también se mide aquí y también se corta al salir.
 */
export function timedTitles(
  sessions: readonly QuitSessionLike[],
  thisDeviceId: string,
  titleOf: (gameId: string) => string | null,
): string[] {
  const titles: string[] = [];
  for (const session of sessions) {
    if (session.startedBy === 'timer' || session.deviceId !== thisDeviceId) continue;
    const title = (session.gameId ? titleOf(session.gameId) : null) ?? 'An emulator game';
    if (!titles.includes(title)) titles.push(title);
  }
  return titles;
}

// «Lantern», «Lantern and Quill», «Lantern, Quill and Marsh».
const joinTitles = (titles: readonly string[]): string =>
  titles.length <= 1
    ? (titles[0] ?? '')
    : `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]}`;

/** La frase de lo que pasa al salir, para este diálogo y para el del modo TV. */
export function quitConsequence(titles: readonly string[]): string {
  const one = titles.length === 1;
  const games = one ? 'the game is' : 'the games are';
  const carry = one ? 'its session carries on' : 'their sessions carry on';
  const end = one ? 'the session ends' : 'the sessions end';
  return `If ${games} still running when you start Afterplay again within 12 hours, ${carry} and the time in between counts, except while the PC sleeps. Otherwise ${end} at the moment you quit.`;
}

export interface QuitPrompt {
  readonly message: string;
  readonly detail: string;
  /** «Keep Afterplay open» (0, por defecto y Esc) y «Quit» (1). */
  readonly buttons: readonly [string, string];
  readonly keepIndex: 0;
  readonly quitIndex: 1;
}

/** La pregunta antes de salir, o null si no hay nada cronometrándose. */
export function quitPromptFor(titles: readonly string[]): QuitPrompt | null {
  if (titles.length === 0) return null;
  const verb = titles.length === 1 ? 'is' : 'are';
  return {
    message: `${joinTitles(titles)} ${verb} still being timed.`,
    detail: quitConsequence(titles),
    buttons: ['Keep Afterplay open', 'Quit'],
    keepIndex: 0,
    quitIndex: 1,
  };
}

/**
 * La confirmación del modo TV: allí se confirma SIEMPRE (la entrada vive al
 * lado de «Exit Big Picture» y un mando no tiene Deshacer), y la frase de lo
 * que se pierde solo cuando hay algo cronometrándose.
 */
export function tvQuitConfirmText(titles: readonly string[]): {
  readonly title: string;
  readonly detail: string | null;
} {
  const prompt = quitPromptFor(titles);
  if (!prompt) return { title: 'Quit Afterplay?', detail: null };
  return { title: prompt.message, detail: prompt.detail };
}

/** El texto del «Restart now» del actualizador, con el aviso si hay algo en marcha. */
export function updateRestartDetail(titles: readonly string[]): string {
  const base = 'It was downloaded in the background. Restart now to apply it?';
  if (titles.length === 0) return base;
  const one = titles.length === 1;
  return `${base}\n\n${joinTitles(titles)} ${one ? 'is' : 'are'} still being timed. ${
    one ? 'Its session carries on' : 'Their sessions carry on'
  } after the restart if ${one ? 'the game is' : 'the games are'} still running; otherwise ${
    one ? 'it ends' : 'they end'
  } at the moment Afterplay closes.`;
}
