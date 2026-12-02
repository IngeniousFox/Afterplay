// Solo el TIPO se importa estático (se borra en compilación) — el valor en
// runtime se carga con import() dinámico más abajo. "steamgriddb" es un
// paquete puramente ESM ("type":"module"), y el build del proceso main de
// electron-vite deja los node_modules externalizados como require() — un
// require() de un paquete ESM puro revienta o (como pasó aquí, comprobado en
// vivo en la app empaquetada) devuelve el objeto namespace del módulo entero
// en vez de la clase, así que `new SGDB(...)` fallaba con "SGDB is not a
// constructor". import() dinámico sí sabe cargar ESM desde código CJS.
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import type SGDB from 'steamgriddb';
import {
  KeyRejectedError,
  isKeyRejected,
  noteKeyRejected,
  noteKeyWorked,
} from '../config/keyHealth';

const BASE_URL = 'https://www.steamgriddb.com/api/v2';
const SGDB_REQUEST_TIMEOUT_MS = 10_000;

let cachedClient: SGDB | null = null;

const getApiKey = (): string => {
  const key = process.env.STEAMGRIDDB_API_KEY;
  if (!key) {
    throw new Error('Falta la clave de SteamGridDB — configúrala en Ajustes.');
  }
  return key;
};

// El cliente captura la clave al construirse — si se cambia desde Ajustes
// hay que tirar el cacheado para que la siguiente llamada use la nueva.
export const resetSgdbClient = (): void => {
  cachedClient = null;
};

/**
 * LA PETICIÓN DE VERDAD, en vez de la del paquete (V19-5, V19-7).
 *
 * El paquete (v2.2.1) hace `error.response.data` en su catch: sin respuesta
 * (sin red, DNS, timeout) lo que salía era «Cannot read properties of undefined
 * (reading 'data')», un fallo de red tratado como una respuesta que nunca llegó.
 * Aquí el AxiosError sube intacto (con su `code`, ENOTFOUND…), y lo que sí es
 * una respuesta se lee como tal:
 *
 *   · 401/403: SteamGridDB no acepta la clave. Se apunta (config/keyHealth.ts)
 *     y sale `KeyRejectedError[sgdb]`, que la pantalla dice con su nombre; con
 *     la clave ya rechazada ni se pregunta.
 *   · Cualquier otra respuesta (también un 404 «Game not found») dice que la
 *     clave vale.
 *
 * Los métodos del paquete (searchGame, getGridsById…) se quedan: solo cambia el
 * embudo por el que todos pasan, que el paquete expone como público.
 */
type SgdbBody = { success?: unknown; data?: unknown; errors?: unknown };

export const sgdbRequest = async (
  apiKey: string,
  method: string,
  url: string,
  params: Record<string, unknown> = {},
  send: (config: AxiosRequestConfig) => Promise<{ data: SgdbBody | undefined }> = (config) =>
    axios.request<SgdbBody>(config),
): Promise<unknown> => {
  if (isKeyRejected('sgdb')) throw new KeyRejectedError('sgdb');
  let body: SgdbBody;
  try {
    const response = await send({
      url: `${BASE_URL}${url}`,
      method,
      params,
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: SGDB_REQUEST_TIMEOUT_MS,
    });
    body = response.data ?? {};
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      const status = error.response.status;
      if (status === 401 || status === 403) {
        noteKeyRejected('sgdb');
        throw new KeyRejectedError('sgdb');
      }
      noteKeyWorked('sgdb');
      const errors = (error.response.data as { errors?: unknown } | undefined)?.errors;
      if (Array.isArray(errors) && errors.length > 0) error.message = errors.join(', ');
    }
    throw error;
  }
  noteKeyWorked('sgdb');
  if (body.success) return body.data ?? body.success;
  const errors = Array.isArray(body.errors) ? body.errors.join(', ') : '';
  throw new AxiosError(errors || 'Unknown SteamGridDB error.');
};

// Lazy por el mismo motivo que getDb(): así el .env ya está cargado cuando
// de verdad se use el cliente, en vez de asumirlo en el momento de importar
// este módulo.
export const getSgdbClient = async (): Promise<SGDB> => {
  if (!cachedClient) {
    const { default: SGDBCtor } = await import('steamgriddb');
    const apiKey = getApiKey();
    class SafeSgdb extends SGDBCtor {
      override async handleRequest(
        method: string,
        url: string,
        params: Record<string, unknown> = {},
      ): Promise<unknown> {
        return sgdbRequest(apiKey, method, url, params);
      }
    }
    cachedClient = new SafeSgdb(apiKey);
  }
  return cachedClient;
};
