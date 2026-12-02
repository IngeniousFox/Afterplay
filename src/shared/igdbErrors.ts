// CLV-H2: Twitch turned down the IGDB keys (main/igdb/auth.ts). The error's
// name crosses IPC inside the message («Error invoking remote method
// 'igdb:search': IgdbKeysRejectedError: …»), so the renderer can tell a
// refusal of the keys from a catalog that does not answer.
export const IGDB_KEYS_REJECTED_ERROR = 'IgdbKeysRejectedError';

export const isIgdbKeysRejected = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return message.includes(IGDB_KEYS_REJECTED_ERROR);
};
