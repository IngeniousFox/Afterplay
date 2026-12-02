// LO QUE SE DICE CUANDO UN GUARDADO FALLA, en los diálogos de juego (Add game,
// Edit game, Change cover).
//
// El error de un `invoke` que el main rechaza llega con el envoltorio de
// Electron y el texto interno del main: «Error invoking remote method
// 'games:createPlanned': StoreError: games.sgdbId: se esperaba un entero y
// llegó 2.5» (ALT-20). Ese texto es para el registro, no para la persona: nombra
// canales y columnas, y está en español. Aquí se traduce a una frase en inglés
// según de qué tipo es; el detalle sigue en la consola (cada diálogo lo apunta
// con console.error al recogerlo).

const IPC_PREFIX = /^Error invoking remote method '[^']*': /;

// Los errores del main que significan «un valor no vale»: la validación del
// contrato IPC, la puerta del almacén y las reglas de negocio de un juego.
const REJECTED_VALUE = /^(IpcValidationError|StoreError|GameWriteError|ZodError)\b/;

// El código del error (GameWriteError.code) no cruza el IPC, solo su texto: el
// de «ya existe» es el único que cambia lo que hay que hacer, y se reconoce
// por sus dos frases (newGame.ts e ipc/games.ts).
const ALREADY_EXISTS = /^GameWriteError: .*ya está (en Afterplay|en tu biblioteca)/;

// EMU-H3: an .exe already registered as an emulator. The main's sentence is
// already written for the person; it says why and what to do.
const EXECUTABLE_TAKEN = /^GameWriteError: (This \.exe is registered as the emulator .*)$/s;

export const saveErrorMessage = (error: Error | null | undefined): string => {
  const text = (error?.message ?? '').replace(IPC_PREFIX, '');
  if (ALREADY_EXISTS.test(text)) return 'this game is already in Afterplay.';
  const taken = EXECUTABLE_TAKEN.exec(text);
  if (taken) return `${taken[1].charAt(0).toLowerCase()}${taken[1].slice(1)}`;
  if (REJECTED_VALUE.test(text)) {
    return 'one of the values wasn’t accepted. Check the fields above and try again.';
  }
  return 'something went wrong while saving. Try again.';
};
