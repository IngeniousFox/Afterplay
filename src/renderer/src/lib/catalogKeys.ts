import { isIgdbKeysRejected } from '../../../shared/igdbErrors';

// CLV-H2: Twitch answered, and turned the IGDB keys down — not the connection.
// Apart from lib/addGame.ts: only the dialogs that load on demand («Add game»,
// Ctrl K, «Find in catalog») say it, and addGame.ts is in the startup bundle.

/** Said with the one door to where the keys are. */
export const CATALOG_KEYS_REJECTED =
  'Twitch didn’t accept your IGDB keys — check the client ID and secret in Integrations.';

/**
 * The retry rule of a catalog search: up to `times` more tries, none when
 * the keys were turned down (they would be turned down again).
 */
export const catalogRetry =
  (times: number) =>
  (failures: number, error: Error): boolean =>
    !isIgdbKeysRejected(error) && failures < times;
