// ¿ESTE FALLO ES QUE NO HAY RED? (PLN-H7, BIB-H29)
//
// Con la salida bloqueada (cortafuegos, sin conexión) Node no dice «no hay
// red»: lanza un AggregateError cuyo mensaje es la lista de intentos, uno por
// dirección IP («connect EACCES 18.67.250.6:443; connect EACCES …»), o un
// ENOTFOUND, ETIMEDOUT… Ese texto llegaba tal cual a un aviso. Aquí se reconoce
// la familia entera, mirando el código, la causa y los errores agregados, para
// que quien avisa diga una frase llana en su lugar.

const NETWORK_CODES = new Set([
  'EACCES',
  'ECONNREFUSED',
  'ECONNRESET',
  'ECONNABORTED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ENETUNREACH',
  'ENETDOWN',
  'EHOSTUNREACH',
  'EPIPE',
  'ERR_NETWORK',
  'ERR_INTERNET_DISCONNECTED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
]);

// Los mismos, cuando solo queda el mensaje («connect EACCES 1.2.3.4:443»,
// «getaddrinfo ENOTFOUND api.igdb.com», «fetch failed», «Network Error»).
const NETWORK_MESSAGE =
  /\b(connect (EACCES|ECONNREFUSED|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH)|getaddrinfo (ENOTFOUND|EAI_AGAIN)|ECONNRESET|ETIMEDOUT|socket hang up|fetch failed|Network Error|net::ERR_[A-Z_]+)\b/i;

type Inspectable = {
  code?: unknown;
  message?: unknown;
  cause?: unknown;
  errors?: unknown;
};

const isObject = (value: unknown): value is Inspectable =>
  typeof value === 'object' && value !== null;

export const isNetworkFailure = (error: unknown, depth = 0): boolean => {
  if (depth > 4) return false;
  if (typeof error === 'string') return NETWORK_MESSAGE.test(error);
  if (!isObject(error)) return false;
  if (typeof error.code === 'string' && NETWORK_CODES.has(error.code)) return true;
  if (typeof error.message === 'string' && NETWORK_MESSAGE.test(error.message)) return true;
  if (
    Array.isArray(error.errors) &&
    error.errors.some((inner) => isNetworkFailure(inner, depth + 1))
  )
    return true;
  return (
    error.cause !== undefined && error.cause !== error && isNetworkFailure(error.cause, depth + 1)
  );
};

/** La frase llana de «no hay red», con el servicio al que no se llegó. */
export const noConnectionMessage = (service: string): string =>
  `No connection — couldn’t reach ${service}. Check your connection and try again.`;
