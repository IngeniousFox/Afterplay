// LA PRIMERA X (REC-H11). La X de la ventana no cierra Afterplay: la deja en
// la bandeja, contando lo que juegas (SPEC 3E). Nadie lo decía, y la ventana
// desaparecía sin icono en la barra de tareas. La PRIMERA vez que pasa en este
// PC, una notificación de Windows lo dice y explica cómo salir de verdad; se
// apunta en config.json para no repetirlo.

export const TRAY_HINT = {
  title: 'Afterplay is still running',
  body: 'It keeps timing your games from the tray, next to the clock. To quit, right-click its icon there and choose Quit.',
} as const;

export type TrayHintDeps = {
  /** ¿Ya se dio en este PC? */
  shown: () => boolean;
  markShown: () => void;
  /** Enseña la notificación; false si Windows no la admite. */
  notify: (title: string, body: string) => boolean;
};

/** Da el aviso si es la primera vez. Devuelve si lo dio. */
export const maybeShowTrayHint = (deps: TrayHintDeps): boolean => {
  if (deps.shown()) return false;
  if (!deps.notify(TRAY_HINT.title, TRAY_HINT.body)) return false;
  deps.markShown();
  return true;
};
