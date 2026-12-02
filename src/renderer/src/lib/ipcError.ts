// THE SENTENCE OF A FAILED IPC CALL, WITHOUT ELECTRON'S WRAPPING (PAR-H7).
//
// A handler that throws reaches the renderer as «Error invoking remote method
// 'saves:restore': SavesUserError: The game is running…». The main already
// turns the save-backup errors into plain sentences (saves/userMessage.ts);
// this drops the wrapping around them: the channel and the error class.

const IPC_PREFIX = /^Error invoking remote method '[^']*': /;
// "Error: ", "SavesUserError: ", "LudusaviUnavailableError: "…
const ERROR_CLASS = /^(?:[A-Z][A-Za-z]*)?Error: /;

export const plainIpcError = (error: unknown): string => {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String(error ?? '');
  return raw.replace(IPC_PREFIX, '').replace(ERROR_CLASS, '').trim();
};
