// WHAT AFTERPLAY KNOWS ABOUT EACH SAVED KEY (V19-7, V19-8). Saving a key does
// not try it, so a key never used reads «Saved, not checked yet», not «Ready»;
// it becomes «Working» after its first successful use, and a key the service
// turned down (401/403, or the provider's own «invalid key» answer) is a state
// of its own, said where the key was used and on its card in Integrations,
// until the key changes or is saved again. One mechanism for every service
// (main/config/keyHealth.ts); IGDB was the first (CLV-H2), cloud saves have
// their own reachability check (CLV-H5).

export type KeyService = 'igdb' | 'sgdb' | 'anthropic' | 'steam' | 'ra';

export const KEY_SERVICES: readonly KeyService[] = ['igdb', 'sgdb', 'anthropic', 'steam', 'ra'];

/** For a key that is saved: never used, used with success, or turned down. */
export type KeyState = 'unchecked' | 'working' | 'rejected';

export type KeyHealth = Record<KeyService, KeyState>;

export const KEY_SERVICE_NAMES: Record<KeyService, string> = {
  igdb: 'IGDB',
  sgdb: 'SteamGridDB',
  anthropic: 'Anthropic',
  steam: 'Steam',
  ra: 'RetroAchievements',
};

/**
 * The services with ONE cheap, free request that tries the key («Check now»):
 * a Twitch token (IGDB), a SteamGridDB search, a Steam achievement schema, the
 * RetroAchievements console list. Anthropic has none that is free: its key is
 * tried by the features that use it (Talk, Ask your library…), never by a check.
 */
export const CHECKABLE_KEYS = ['igdb', 'sgdb', 'steam', 'ra'] as const;

export type CheckableKey = (typeof CHECKABLE_KEYS)[number];

export const isCheckableKey = (service: KeyService): service is CheckableKey =>
  (CHECKABLE_KEYS as readonly KeyService[]).includes(service);

/** The sentence a place that used the key says when it was turned down. */
export const keyRejectedMessage = (service: KeyService): string =>
  `${KEY_SERVICE_NAMES[service]} didn't accept your key. Check it in Settings → Integrations.`;

// The error's NAME crosses IPC inside the message («Error invoking remote
// method 'sgdb:getImages': KeyRejectedError[sgdb]: …», contractHandlers.ts),
// so the renderer can tell which service turned its key down.
export const KEY_REJECTED_ERROR = 'KeyRejectedError';

export const keyRejectedErrorName = (service: KeyService): string =>
  `${KEY_REJECTED_ERROR}[${service}]`;

/** The service whose key was turned down, read from an error (also one that crossed IPC). */
export const rejectedKeyService = (error: unknown): KeyService | null => {
  const text =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const match = /KeyRejectedError\[(\w+)\]/.exec(text);
  const service = match?.[1] as KeyService | undefined;
  return service && KEY_SERVICES.includes(service) ? service : null;
};

/** The words of a card in Settings › Integrations for a saved key. */
export const keyStateWords = (
  service: KeyService,
  state: KeyState,
): { badge: string; line: string; tone: 'ok' | 'muted' | 'error' } => {
  const name = KEY_SERVICE_NAMES[service];
  switch (state) {
    case 'working':
      return { badge: 'Working', line: `Working — ${name} accepted this key.`, tone: 'ok' };
    case 'rejected':
      return {
        badge: 'Key not accepted',
        line: `${name} didn't accept this key. Check it on ${name}'s site, then save it again.`,
        tone: 'error',
      };
    case 'unchecked':
      return {
        badge: 'Saved, not checked yet',
        line: isCheckableKey(service)
          ? 'Saved, not checked yet: saving keeps the key, it doesn’t try it.'
          : 'Saved, not checked yet: it is tried the first time Talk or another feature uses it.',
        tone: 'muted',
      };
  }
};
