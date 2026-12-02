import axios from 'axios';
import { z } from 'zod';
import { IGDB_KEYS_REJECTED_ERROR } from '../../shared/igdbErrors';
import type { KeyState } from '../../shared/keyHealth';
import {
  forgetRejectedKeys,
  isKeyRejected,
  keyStateOf,
  noteKeyRejected,
  noteKeyWorked,
} from '../config/keyHealth';

const tokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(), // segundos de vida que le quedan al token
});

// Tipo para el genérico de axios.post<T> — así response.data ya no es any
// antes incluso de pasar por el .parse() de zod (que valida en runtime).
type TwitchTokenResponse = z.infer<typeof tokenResponseSchema>;

// Caché EN MEMORIA del app access token de Twitch (dura ~60 días): variable
// de módulo en el main, mismo patrón singleton que dbInstance en db/index.ts.
// Si la app se reinicia se pierde y se pide otro — es gratis y así el token
// no toca el disco.
let cachedToken: { token: string; expiresAt: number } | null = null;

// La petición de token EN VUELO, si la hay. En un arranque en frío (sin token
// cacheado) media docena de llamadas a IGDB concurrentes —la biblioteca
// pidiendo detalles de varios juegos— pasaban todas el check de frescura de
// abajo y cada una lanzaba su propio POST a Twitch, pisándose cachedToken.
// Compartiendo la misma promesa, solo se pide uno. Mismo patrón inFlight que
// images/cache.ts.
let inFlight: Promise<string> | null = null;

// CLV-H2: keys that Twitch turned down. With an invented secret every search
// asked for a token again (four requests for two searches: «Add game» and its
// retry, twice) and «Add game» said «check your connection» although Twitch
// had answered. The refusal is remembered for THOSE keys until they change
// (or invalidateToken, called whenever the keys are saved): no more requests
// with keys already known to be wrong, and an error that says what happened.
// In memory only, like the token. Since V19-7 it lives in the mechanism every
// service shares (config/keyHealth.ts), which also remembers a key that worked.

/** The keys were refused by Twitch. Its name crosses IPC (contractHandlers.ts). */
export class IgdbKeysRejectedError extends Error {
  constructor() {
    super(
      "Twitch didn't accept your IGDB keys. Check the client ID and the client secret in Settings → Integrations.",
    );
    this.name = IGDB_KEYS_REJECTED_ERROR;
  }
}

// 400 «invalid client», 401, 403 «invalid client secret»: the keys, not the
// network. Anything else (no answer, 429, 5xx) may pass, and is not kept.
const isKeysRefusal = (error: unknown): boolean => {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return status === 400 || status === 401 || status === 403;
};

const getCredentials = (): { clientId: string; clientSecret: string } => {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Faltan las credenciales de Twitch/IGDB — configúralas en Ajustes.');
  }
  return { clientId, clientSecret };
};

export const getClientId = (): string => getCredentials().clientId;

export const getValidToken = async (): Promise<string> => {
  // Margen de 5 minutos: si está a punto de caducar, mejor pedir uno nuevo ya que
  // arriesgarse a que muera en mitad de una petición.
  if (cachedToken && Date.now() < cachedToken.expiresAt - 300_000) {
    return cachedToken.token;
  }
  // Ya hay una petición en vuelo: reusarla en vez de lanzar otra en paralelo.
  if (inFlight) return inFlight;

  const { clientId, clientSecret } = getCredentials();
  if (isKeyRejected('igdb')) throw new IgdbKeysRejectedError();

  inFlight = (async () => {
    let response;
    try {
      response = await axios.post<TwitchTokenResponse>(
        'https://id.twitch.tv/oauth2/token',
        new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'client_credentials',
        }),
        { timeout: 10_000 },
      );
    } catch (error) {
      if (!isKeysRefusal(error)) throw error;
      noteKeyRejected('igdb');
      throw new IgdbKeysRejectedError();
    }

    const parsed = tokenResponseSchema.parse(response.data);
    noteKeyWorked('igdb');
    cachedToken = {
      token: parsed.access_token,
      expiresAt: Date.now() + parsed.expires_in * 1000,
    };
    return cachedToken.token;
  })();

  try {
    return await inFlight;
  } finally {
    // Se limpia salga bien o mal: un fallo (sin red, credenciales malas) no
    // debe dejar la siguiente llamada esperando una promesa ya rechazada.
    inFlight = null;
  }
};

// Para el reintento tras un 401: Twitch puede revocar el token antes de su
// expiresAt teórico; se tira el cacheado y la siguiente llamada pide otro.
// También al guardar claves (config/credentialsInvalidate.ts): unas claves
// nuevas merecen una petición nueva aunque las de antes se rechazaran.
export const invalidateToken = (): void => {
  cachedToken = null;
  forgetRejectedKeys('igdb');
};

/**
 * «Check now» for IGDB (V19-8): one token request to Twitch, which is free.
 * A token already in hand means the keys were accepted; otherwise ask again,
 * even if these keys were turned down before.
 */
export const checkIgdbKeys = async (): Promise<KeyState> => {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 300_000) return keyStateOf('igdb');
  forgetRejectedKeys('igdb');
  try {
    await getValidToken();
  } catch (error) {
    if (!(error instanceof IgdbKeysRejectedError)) throw error;
  }
  return keyStateOf('igdb');
};
