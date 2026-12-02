import type { LaunchExecutableResult } from '../../../shared/types';

// LO QUE SE DICE CUANDO PLAY NO ARRANCA EL JUEGO, igual en todas las puertas
// del escritorio: el Play de la ficha, «Continue»/«Start»/«Play» junto a la
// caja de delante de Home y dentro de cada caja (HOM-H5). Antes había dos
// versiones que solo se diferenciaban en una raya o un punto.

export type LaunchFailure = Exclude<LaunchExecutableResult, { ok: true }>;

/**
 * Lo que hace «Stop» de verdad (REC-H14): deja de contar, no cierra el juego
 * (BIB-119). El botón lo dice («Stop timing») y, al pulsarlo, el aviso también.
 */
export const STOP_TIMING_LABEL = 'Stop timing';
export const stoppedTimingMessage = (title: string): string =>
  `Stopped timing ${title}. The game itself stays open until you close it.`;

export const launchFailureMessage = (result: LaunchFailure): string => {
  switch (result.reason) {
    case 'missing':
      return 'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.';
    case 'not_installed':
      return 'Not installed on this PC.';
    case 'error':
      return `Couldn’t launch the game: ${result.message}`;
  }
};
