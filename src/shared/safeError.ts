// QUÉ SE PUEDE ESCRIBIR DE UN ERROR SIN QUE SALGA UNA CREDENCIAL (ARM-H1).
//
// Un error de Axios lleva dentro su `config` (cabeceras con `Authorization:
// Bearer …`, `params` con `key=…`, el cuerpo del POST de Twitch con
// `client_secret`) y su `request` (la ruta con la query y la cabecera ya
// escrita). Pasarlo entero a `console.*` lo vuelca todo: así salió la clave de
// Steam en la consola cuando falló la red. Lo mismo vale, con otras formas,
// para los errores del SDK de Anthropic, del de S3 y del transporte del hub.
//
// Aquí está la única forma de describir un error para un registro o para un
// mensaje que vea la persona: nombre, mensaje, estado HTTP, método, URL SIN
// query ni usuario/contraseña, y el `code`. Nunca cabeceras, ni `config`, ni
// `request`, ni `response`, por mucho que el objeto los traiga. Y todo el texto
// pasa al final por `redactText`, que tapa lo que tenga pinta de secreto
// aunque se haya colado dentro de un mensaje.
//
// Es código compartido y sin dependencias: lo usan el main (que añade los
// valores reales de las claves para taparlos también) y el renderer.

const MAX_MESSAGE = 500;
const MAX_FRAMES = 8;
const MAX_DEPTH = 2;
const MIN_SECRET_LENGTH = 6;
const MASK = '***';

// Parámetros de una query que llevan una credencial en algún cliente: `key`
// (Steam), `y` (RetroAchievements), `api_key`, tokens, secretos de cliente y
// las firmas de una URL prefirmada de S3.
const SECRET_PARAM_NAMES = [
  'key',
  'y',
  'api_?key',
  'apikey',
  'token',
  'access_?token',
  'refresh_?token',
  'auth_?token',
  'id_?token',
  'client_?secret',
  'secret',
  'password',
  'passwd',
  'pwd',
  'sig',
  'signature',
  'x-amz-signature',
  'x-amz-credential',
  'x-amz-security-token',
];
const SECRET_PARAM_RE = new RegExp(
  `([?&;]|\\b)(${SECRET_PARAM_NAMES.join('|')})=([^&#\\s'"]+)`,
  'gi',
);

// Una URL con query: se deja la ruta y se quita la query entera. Ninguna query
// hace falta para diagnosticar y alguna lleva la clave (Steam, RA).
const URL_WITH_QUERY_RE = /\b(https?:\/\/[^\s?#'"<>]+)\?[^\s#'"<>]*/gi;
// Usuario y contraseña dentro de una URL (`https://user:pass@host`).
const URL_USERINFO_RE = /\b(https?:\/\/)[^\s/@'"<>]+@/gi;
// Cabeceras escritas como texto (`Authorization: Bearer …`, `x-api-key: …`).
const HEADER_RE =
  /\b(authorization|proxy-authorization|x-api-key|api-key|client-secret|cookie|set-cookie|x-amz-security-token)(["']?\s*[:=]\s*["']?)[^\r\n,"'}]+/gi;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g;
// Formatos de credencial que se reconocen solos: la clave de Anthropic, el
// token de dispositivo del hub (`ap1.<inquilino>.<secreto>`) y las firmas de
// AWS dentro de una cabecera ya escrita.
const ANTHROPIC_KEY_RE = /\bsk-ant-[A-Za-z0-9_-]+/g;
const HUB_TOKEN_RE = /\bap1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const AWS_SIGNATURE_RE = /\b(Signature|Credential)=[A-Za-z0-9/_+=-]+/g;

// Claves de un objeto que nunca se escriben, ni siquiera para decir qué traía.
const HIDDEN_KEYS_RE =
  /^(headers|config|request|response|_header|_options|socket|agent|auth|authorization|cookie|password|secret|token|apiKey|api_key|key|params|data|body|credentials)$/i;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Tapa en un texto todo lo que tenga pinta de credencial: queries de URL,
 * usuario/contraseña en una URL, parámetros con nombre de clave, cabeceras de
 * autorización, formatos conocidos de clave y, si se dan, los valores exactos
 * de los secretos configurados.
 */
export const redactText = (text: string, secrets: readonly string[] = []): string => {
  let clean = text;
  for (const secret of secrets) {
    if (secret.length < MIN_SECRET_LENGTH) continue;
    clean = clean.replace(new RegExp(escapeRegExp(secret), 'g'), MASK);
    // También codificado en una URL (`%2B`, `%3D`…), que es como viaja en la query.
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) clean = clean.replace(new RegExp(escapeRegExp(encoded), 'g'), MASK);
  }
  return clean
    .replace(URL_USERINFO_RE, '$1')
    .replace(URL_WITH_QUERY_RE, '$1?…')
    .replace(SECRET_PARAM_RE, `$1$2=${MASK}`)
    .replace(HEADER_RE, `$1$2${MASK}`)
    .replace(BEARER_RE, `$1 ${MASK}`)
    .replace(ANTHROPIC_KEY_RE, `sk-ant-${MASK}`)
    .replace(HUB_TOKEN_RE, `ap1.${MASK}`)
    .replace(AWS_SIGNATURE_RE, `$1=${MASK}`);
};

/** Una URL sin query, sin fragmento y sin usuario/contraseña. */
export const stripUrl = (raw: string): string => {
  try {
    const url = new URL(raw);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    // Relativa o rota: se corta a mano por el primer `?` o `#`.
    return raw.replace(/[?#].*$/, '');
  }
};

type Inspectable = Record<string, unknown> & {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  stack?: unknown;
  cause?: unknown;
  config?: { method?: unknown; url?: unknown; baseURL?: unknown };
  response?: { status?: unknown };
  $metadata?: { httpStatusCode?: unknown };
};

const isObject = (value: unknown): value is Inspectable =>
  typeof value === 'object' && value !== null;

const statusOf = (target: Inspectable): number | null => {
  const candidates = [
    target.response?.status,
    target.status,
    target.statusCode,
    target.$metadata?.httpStatusCode,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
  }
  return null;
};

const requestOf = (target: Inspectable): string | null => {
  const config = isObject(target.config) ? target.config : null;
  if (!config) return null;
  const method = typeof config.method === 'string' ? config.method.toUpperCase() : null;
  const url = typeof config.url === 'string' ? config.url : null;
  const base = typeof config.baseURL === 'string' ? config.baseURL : null;
  if (!url && !method) return null;
  let full = url ?? '';
  if (base && url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    full = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  }
  return [method, full ? stripUrl(full) : null].filter(Boolean).join(' ');
};

const nameOf = (target: Inspectable): string | null => {
  if (typeof target.name === 'string' && target.name !== '') return target.name;
  const ctor = (target as { constructor?: { name?: unknown } }).constructor?.name;
  return typeof ctor === 'string' && ctor !== 'Object' ? ctor : null;
};

const truncate = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;

// Un objeto que no es un error (un `result.error` con forma de registro, un
// `{ ok: false, … }`): se escribe en JSON quitando las claves peligrosas.
const safeJson = (value: unknown): string => {
  const seen = new WeakSet<object>();
  try {
    const json = JSON.stringify(value, (key, inner: unknown) => {
      if (key !== '' && HIDDEN_KEYS_RE.test(key)) return '[hidden]';
      if (isObject(inner)) {
        if (seen.has(inner)) return '[circular]';
        seen.add(inner);
      }
      return inner;
    });
    return json ?? String(value);
  } catch {
    return '[unserializable]';
  }
};

const describeObject = (target: Inspectable, depth: number): string => {
  const hasMessage = typeof target.message === 'string';
  const looksLikeError = target instanceof Error || hasMessage;
  if (!looksLikeError) return truncate(safeJson(target), MAX_MESSAGE);

  const name = nameOf(target);
  const message = hasMessage
    ? truncate(String(target.message).replace(/\s+/g, ' ').trim(), MAX_MESSAGE)
    : '';
  const head = [name, message].filter((part) => part && part.length > 0).join(': ') || 'Error';

  const details: string[] = [];
  const status = statusOf(target);
  if (status !== null) details.push(`HTTP ${status}`);
  const request = requestOf(target);
  if (request) details.push(request);
  if (typeof target.code === 'string' || typeof target.code === 'number') {
    details.push(String(target.code));
  }

  let text = details.length > 0 ? `${head} [${details.join(' · ')}]` : head;

  if (depth < MAX_DEPTH && target.cause !== undefined && target.cause !== target) {
    text += ` (cause: ${describe(target.cause, depth + 1, false)})`;
  }
  return text;
};

// Las líneas `at …` de la pila: sirven para depurar un fallo inesperado y no
// llevan datos. Las de una petición HTTP sobran (son de Axios por dentro).
const framesOf = (target: Inspectable): string => {
  if (typeof target.stack !== 'string') return '';
  if (requestOf(target) !== null || statusOf(target) !== null) return '';
  const frames = target.stack
    .split('\n')
    .filter((line) => /^\s+at\s/.test(line))
    .slice(0, MAX_FRAMES);
  return frames.length > 0 ? `\n${frames.join('\n')}` : '';
};

const describe = (error: unknown, depth: number, withStack: boolean): string => {
  if (error === undefined) return 'undefined';
  if (error === null) return 'null';
  if (typeof error === 'string') return truncate(error, MAX_MESSAGE);
  if (!isObject(error)) return String(error);
  const text = describeObject(error, depth);
  return withStack ? `${text}${framesOf(error)}` : text;
};

export type DescribeErrorOptions = {
  /** Valores exactos que hay que tapar además de los formatos conocidos. */
  readonly secrets?: readonly string[];
  /** Añadir las líneas `at …` de la pila (por defecto, sí). */
  readonly stack?: boolean;
};

/**
 * Describe cualquier cosa lanzada en una línea apta para un registro: nombre,
 * mensaje, `[HTTP 403 · GET https://host/ruta · ECODE]` y la causa. Jamás
 * cabeceras, `config`, `request`, `response` ni la query de una URL.
 */
export const describeError = (error: unknown, options: DescribeErrorOptions = {}): string =>
  redactText(describe(error, 0, options.stack ?? true), options.secrets);

/**
 * Solo el mensaje, ya tapado: para lo que llega a la persona (un aviso, un
 * resultado de IPC, un texto guardado en la base).
 */
export const safeErrorMessage = (error: unknown, secrets: readonly string[] = []): string => {
  const raw =
    error instanceof Error
      ? error.message
      : isObject(error) && typeof error.message === 'string'
        ? error.message
        : typeof error === 'string'
          ? error
          : describe(error, 0, false);
  return redactText(raw, secrets);
};

/**
 * Un argumento cualquiera de `console.*`, listo para escribirse: el texto se
 * tapa, los números y booleanos pasan, y un error u objeto se describe.
 */
export const safeLogArg = (value: unknown, secrets: readonly string[] = []): unknown => {
  if (typeof value === 'string') return redactText(value, secrets);
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return value;
  }
  if (typeof value === 'symbol' || typeof value === 'function') return String(value);
  return describeError(value, { secrets });
};
