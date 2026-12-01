import {
  describeError as describeErrorCore,
  redactText as redactTextCore,
  safeErrorMessage as safeErrorMessageCore,
  safeLogArg,
} from '../../shared/safeError';

// EL CAMINO SEGURO PARA REGISTRAR UN ERROR EN EL MAIN (ARM-H1).
//
// Lo que se escribe con `console.*` acaba en la salida del proceso: la de
// `npm run dev`, la del banco de pruebas que la redirige a un fichero, la de
// quien arranque la app desde una consola. Un error de un cliente de red trae
// dentro la petición entera, y en ella la clave. Por eso:
//
//   · `describeError(error)` es lo que se pasa a `console.*` en lugar del
//     error. Saca nombre, mensaje, estado, método, URL sin query y code; tapa
//     además el valor exacto de cada clave configurada.
//   · `safeErrorMessage(error)` es lo que puede llegar a la persona (un aviso,
//     el rechazo de un IPC, un texto guardado).
//   · `installSafeConsole()` es la red de debajo: hace pasar CUALQUIER
//     argumento de `console.*` por lo mismo, para que un `console.warn(…,
//     error)` olvidado (o el de una librería) no pueda escribir la clave.
//
// El test `noRawErrorLogs.test.ts` falla si alguien vuelve a pasar un error
// sin describir a la consola.

// Las variables de entorno cuyo valor es secreto. Fuera quedan las que solo
// dicen dónde (el bucket, la región, el endpoint) y el id de Steam del perfil.
const SECRET_ENV_NAMES = [
  'TWITCH_CLIENT_ID',
  'TWITCH_CLIENT_SECRET',
  'STEAMGRIDDB_API_KEY',
  'DATABASE_AUTH_TOKEN',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'ANTHROPIC_API_KEY',
  'STEAM_API_KEY',
  'RA_API_KEY',
] as const;

/** Los valores de las claves configuradas ahora mismo (se leen en cada uso: cambian en Ajustes). */
export const configuredSecrets = (env: NodeJS.ProcessEnv = process.env): string[] =>
  SECRET_ENV_NAMES.map((name) => env[name]).filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );

export const describeError = (error: unknown): string =>
  describeErrorCore(error, { secrets: configuredSecrets() });

export const safeErrorMessage = (error: unknown): string =>
  safeErrorMessageCore(error, configuredSecrets());

export const redactText = (text: string): string => redactTextCore(text, configuredSecrets());

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;
let installed = false;

/**
 * Hace que todo `console.*` del proceso principal escriba sus argumentos ya
 * tapados. Se llama una vez, lo primero del main. Idempotente.
 */
export const installSafeConsole = (target: Console = console): void => {
  if (installed && target === console) return;
  for (const method of CONSOLE_METHODS) {
    const original = target[method].bind(target) as (...args: unknown[]) => void;
    target[method] = (...args: unknown[]): void => {
      const secrets = configuredSecrets();
      original(...args.map((arg) => safeLogArg(arg, secrets)));
    };
  }
  if (target === console) installed = true;
};
