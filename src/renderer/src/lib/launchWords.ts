import type { LaunchExecutableResult } from '../../../shared/types';

// LO QUE SE DICE CUANDO PLAY NO ARRANCA EL JUEGO, igual en todas las puertas
// del escritorio: el Play de la ficha, «Continue»/«Start»/«Play» junto a la
// caja de delante de Home y dentro de cada caja (HOM-H5). Antes había dos
// versiones que solo se diferenciaban en una raya o un punto.

export type LaunchFailure = Exclude<LaunchExecutableResult, { ok: true }>;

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
