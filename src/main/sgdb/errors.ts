// QUÉ SE PUEDE IMPRIMIR DE UN ERROR DE STEAMGRIDDB.
//
// El paquete "steamgriddb" lanza el AxiosError tal cual (solo le reescribe el
// message con response.data.errors). Pasarlo entero a console.* vuelca cientos
// de líneas por juego y, dentro de config.headers y de request._header, la
// clave de la API en claro ("Authorization: Bearer ..."). Aquí se saca solo lo
// que sirve para diagnosticar: estado HTTP, mensaje y code. Nunca el objeto,
// ni config, ni request, ni cabeceras.
//
// Ojo con un detalle del paquete (v2.2.1): si axios falla SIN respuesta
// (timeout de red, DNS...), su catch hace error.response.data sobre undefined y
// lo que llega aquí es un TypeError, no el AxiosError. Se describe igual que
// cualquier Error.

const MAX_LENGTH = 300;

type Inspectable = {
  message?: unknown;
  code?: unknown;
  response?: { status?: unknown; data?: { errors?: unknown } };
};

const asInspectable = (error: unknown): Inspectable | null =>
  typeof error === 'object' && error !== null ? (error as Inspectable) : null;

const statusOf = (error: unknown): number | null => {
  const status = asInspectable(error)?.response?.status;
  return typeof status === 'number' ? status : null;
};

// "No lo tiene" es una respuesta, no un fallo: SGDB contesta 404 "Game not
// found" cuando no conoce el appid o no tiene imágenes de ese tipo.
export const isSgdbNotFound = (error: unknown): boolean => statusOf(error) === 404;

const messageOf = (error: unknown): string => {
  const target = asInspectable(error);
  if (target === null) return typeof error === 'string' ? error : 'error desconocido';
  const errors = target.response?.data?.errors;
  if (Array.isArray(errors)) {
    const texts = errors.filter((item): item is string => typeof item === 'string');
    if (texts.length > 0) return texts.join(', ');
  }
  return typeof target.message === 'string' && target.message !== ''
    ? target.message
    : 'error sin mensaje';
};

// Una línea, corta y sin la clave aunque algún mensaje la hubiera arrastrado.
const sanitize = (text: string): string => {
  let clean = text.replace(/\s+/g, ' ').trim();
  const key = process.env.STEAMGRIDDB_API_KEY;
  if (key) clean = clean.split(key).join('***');
  return clean.length > MAX_LENGTH ? `${clean.slice(0, MAX_LENGTH)}...` : clean;
};

export const describeSgdbError = (error: unknown): string => {
  const parts: string[] = [];
  const status = statusOf(error);
  if (status !== null) parts.push(`HTTP ${status}`);
  parts.push(messageOf(error));
  const code = asInspectable(error)?.code;
  if (typeof code === 'string' && code !== '') parts.push(`(${code})`);
  return sanitize(parts.join(' '));
};
