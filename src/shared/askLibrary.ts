import { z } from 'zod';

// «ASK YOUR LIBRARY»: LA FRASE SE TRADUCE A UN FILTRO, NO A UNA LISTA DE JUEGOS.
//
// El modelo nunca ve la biblioteca. Recibe la frase del usuario y, como mucho,
// los nombres de género que existen (para que los escriba igual que la app),
// y devuelve un filtro con ESTE esquema cerrado. El renderer lo aplica en local
// sobre `games.getAll` y `games.getPlanned` (lib/askLibrary.ts), así que lo
// que viaja a la API es una frase, no una biblioteca.
//
// Solo hay campos que la app ya sabe calcular con los datos de esas dos listas
// (y los extras del Plan para fecha de salida y notas). Nada de plataforma: la
// app no la guarda en la lista de juegos, y un filtro que no se puede aplicar
// sería mentir. Lo que el modelo no pueda expresar lo dice en `unsupported`.
//
// Convención de los rangos: `atLeast` es inclusivo (>=) y `under` exclusivo
// (<). «Menos de 5 h» es `under: 5`; «20 h o más», `atLeast: 20`. Los años sí
// van cerrados por los dos lados: `from` y `to` incluidos.

export const ASK_LIBRARY_STATUSES = [
  'playing',
  'beaten',
  'dropped',
  'on_hold',
  'resting',
  'unplayed',
] as const;
export type AskLibraryStatus = (typeof ASK_LIBRARY_STATUSES)[number];

export const ASK_LIBRARY_SCOPES = ['library', 'plan', 'all'] as const;
export type AskLibraryScope = (typeof ASK_LIBRARY_SCOPES)[number];

export const ASK_LIBRARY_SORTS = [
  'title',
  'last-played',
  'hours-desc',
  'hours-asc',
  'added-desc',
  'added-asc',
  'release-desc',
  'release-asc',
  'sessions-desc',
  'hltb-asc',
  'hltb-desc',
  'rating-desc',
] as const;
export type AskLibrarySort = (typeof ASK_LIBRARY_SORTS)[number];

export const ASK_LIBRARY_MAX_TEXT = 300;

/** Si lo escrito pasa del tope de una pregunta: entonces ni se envía (ARM-H14). */
export const askTextTooLong = (text: string): boolean => text.trim().length > ASK_LIBRARY_MAX_TEXT;
export const ASK_LIBRARY_MAX_LIMIT = 50;

// Horas: no negativas y con un techo generoso; un 1e9 solo puede ser basura.
const hours = z.number().finite().min(0).max(100_000);
const year = z.number().int().min(1950).max(2100);

const hoursRange = z.strictObject({
  atLeast: hours.nullable(),
  under: hours.nullable(),
});
export type HoursRange = z.infer<typeof hoursRange>;

const yearRange = z.strictObject({
  from: year.nullable(),
  to: year.nullable(),
});
export type YearRange = z.infer<typeof yearRange>;

// Lo que el modelo tiene que devolver, tal cual. Todos los campos presentes;
// «sin condición» es null o lista vacía.
export const libraryQuerySchema = z.strictObject({
  scope: z.enum(ASK_LIBRARY_SCOPES),
  statuses: z.array(z.enum(ASK_LIBRARY_STATUSES)).max(ASK_LIBRARY_STATUSES.length),
  genres: z.array(z.string().trim().min(1).max(80)).max(10),
  titleContains: z.string().trim().max(80).nullable(),
  hoursPlayed: hoursRange.nullable(),
  started: z.boolean().nullable(),
  hltbMain: hoursRange.nullable(),
  releaseYear: yearRange.nullable(),
  released: z.boolean().nullable(),
  upNext: z.boolean().nullable(),
  emulated: z.boolean().nullable(),
  endless: z.boolean().nullable(),
  minRating: z.number().min(0).max(100).nullable(),
  sort: z.enum(ASK_LIBRARY_SORTS).nullable(),
  limit: z.number().int().min(1).max(ASK_LIBRARY_MAX_LIMIT).nullable(),
  unsupported: z.string().trim().max(200).nullable(),
});
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

export const EMPTY_LIBRARY_QUERY: LibraryQuery = {
  scope: 'all',
  statuses: [],
  genres: [],
  titleContains: null,
  hoursPlayed: null,
  started: null,
  hltbMain: null,
  releaseYear: null,
  released: null,
  upNext: null,
  emulated: null,
  endless: null,
  minRating: null,
  sort: null,
  limit: null,
  unsupported: null,
};

// El esquema en JSON Schema para `output_config.format` (salidas
// estructuradas). Escrito a mano y no generado: las salidas estructuradas
// piden `additionalProperties: false` y todos los campos en `required`, y no
// admiten `minimum`/`maxItems`; los límites los vuelve a poner zod al validar.
//
// LA FORMA QUE VIAJA NO ES `LibraryQuery`. La API compila el esquema a una
// gramática y limita a 16 los parámetros con unión (`anyOf` o `type` en lista,
// o sea, cada `nullable`) sumando todo el esquema; la forma interna tenía 19 y
// la API devolvía 400 en cada pregunta. Así que en el cable «sin condición» se
// dice sin null siempre que hay un valor neutro:
//   · titleContains y unsupported: cadena vacía;
//   · sort: 'none';
//   · limit y minRating: 0 (un mínimo de 0 no filtra nada);
//   · los tres rangos siempre presentes, con sus dos límites a null.
// Solo quedan con null los cinco sí/no (null = «no importa») y los seis límites
// de rango (0 es un límite válido): 11 uniones. `coerceLibraryQuery` lo
// devuelve a la forma interna, así que nada aguas abajo cambia. Un test cuenta
// las uniones para que no vuelvan a crecer hasta el límite.
export const ASK_LIBRARY_NO_SORT = 'none';
const nullable = (schema: Record<string, unknown>): Record<string, unknown> => ({
  anyOf: [schema, { type: 'null' }],
});
const rangeJson = (low: string, high: string): Record<string, unknown> => ({
  type: 'object',
  properties: { [low]: nullable({ type: 'number' }), [high]: nullable({ type: 'number' }) },
  required: [low, high],
  additionalProperties: false,
});

export const LIBRARY_QUERY_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    scope: { type: 'string', enum: [...ASK_LIBRARY_SCOPES] },
    statuses: { type: 'array', items: { type: 'string', enum: [...ASK_LIBRARY_STATUSES] } },
    genres: { type: 'array', items: { type: 'string' } },
    titleContains: { type: 'string' },
    hoursPlayed: rangeJson('atLeast', 'under'),
    started: nullable({ type: 'boolean' }),
    hltbMain: rangeJson('atLeast', 'under'),
    releaseYear: rangeJson('from', 'to'),
    released: nullable({ type: 'boolean' }),
    upNext: nullable({ type: 'boolean' }),
    emulated: nullable({ type: 'boolean' }),
    endless: nullable({ type: 'boolean' }),
    minRating: { type: 'number' },
    sort: { type: 'string', enum: [ASK_LIBRARY_NO_SORT, ...ASK_LIBRARY_SORTS] },
    limit: { type: 'integer' },
    unsupported: { type: 'string' },
  },
  required: Object.keys(EMPTY_LIBRARY_QUERY),
  additionalProperties: false,
};

// El filtro vacío tal como lo escribe el modelo con ese esquema.
export const EMPTY_LIBRARY_QUERY_WIRE = {
  scope: 'all',
  statuses: [],
  genres: [],
  titleContains: '',
  hoursPlayed: { atLeast: null, under: null },
  started: null,
  hltbMain: { atLeast: null, under: null },
  releaseYear: { from: null, to: null },
  released: null,
  upNext: null,
  emulated: null,
  endless: null,
  minRating: 0,
  sort: ASK_LIBRARY_NO_SORT,
  limit: 0,
  unsupported: '',
} as const;

// Before validating, pull a slightly-off model answer back inside the schema
// instead of throwing the whole filter away: unknown keys go, missing keys take
// their "no condition" value, out-of-range numbers are clamped or dropped, long
// strings are cut, and unknown enum values become null (or "all" for scope).
// Only an answer that is not an object at all is rejected.
//
// It also turns the wire shape (LIBRARY_QUERY_JSON_SCHEMA) into the internal
// one, and accepts both, because the plain-JSON fallback may answer either way:
// "" becomes null, sort "none" becomes null, limit 0 and minRating 0 become
// null. Ranges with both bounds null are collapsed later by parseLibraryQuery.
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const numberOrNull = (value: unknown, min: number, max: number, int = false): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const v = int ? Math.round(n) : n;
  return v < min || v > max ? null : v;
};
const stringOrNull = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : null;
const boolOrNull = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;
const rangeOf = (
  value: unknown,
  low: string,
  high: string,
  min: number,
  max: number,
  int = false,
): Record<string, number | null> | null => {
  if (!isRecord(value)) return null;
  return {
    [low]: numberOrNull(value[low], min, max, int),
    [high]: numberOrNull(value[high], min, max, int),
  };
};

export const coerceLibraryQuery = (raw: unknown): unknown => {
  if (!isRecord(raw)) return raw;
  const statuses = Array.isArray(raw.statuses)
    ? [...new Set(raw.statuses.map((v) => pick(v, ASK_LIBRARY_STATUSES)).filter((v) => v !== null))]
    : [];
  const genres = Array.isArray(raw.genres)
    ? raw.genres
        .map((v) => stringOrNull(v, 80))
        .filter((v): v is string => v !== null)
        .slice(0, 10)
    : [];
  const limit = numberOrNull(raw.limit, -Infinity, Infinity, true);
  const minRating = numberOrNull(raw.minRating, 0, 100);
  return {
    scope: pick(raw.scope, ASK_LIBRARY_SCOPES) ?? 'all',
    statuses,
    genres,
    titleContains: stringOrNull(raw.titleContains, 80),
    hoursPlayed: rangeOf(raw.hoursPlayed, 'atLeast', 'under', 0, 100_000),
    started: boolOrNull(raw.started),
    hltbMain: rangeOf(raw.hltbMain, 'atLeast', 'under', 0, 100_000),
    releaseYear: rangeOf(raw.releaseYear, 'from', 'to', 1950, 2100, true),
    released: boolOrNull(raw.released),
    upNext: boolOrNull(raw.upNext),
    emulated: boolOrNull(raw.emulated),
    endless: boolOrNull(raw.endless),
    minRating: minRating === 0 ? null : minRating,
    sort: pick(raw.sort, ASK_LIBRARY_SORTS),
    limit: limit === null || limit < 1 ? null : Math.min(limit, ASK_LIBRARY_MAX_LIMIT),
    unsupported: stringOrNull(raw.unsupported, 200),
  };
};

// Valida y normaliza lo que devolvió el modelo. null = no se puede usar.
//
// Además del esquema, tres limpiezas que el esquema no puede hacer:
//   · Géneros: se casan sin mayúsculas con los que existen y se escriben como
//     los escribe la app; uno que no existe se cae (y se anota en
//     `unsupported`) en vez de dejar un filtro que nunca casa nada.
//   · Rangos vacíos ({null, null}) pasan a null, y uno al revés (desde 20
//     hasta 5) se da la vuelta: es un despiste, no una petición imposible.
//   · Duplicados fuera.
export const parseLibraryQuery = (
  raw: unknown,
  knownGenres: readonly string[],
): LibraryQuery | null => {
  const parsed = libraryQuerySchema.safeParse(coerceLibraryQuery(raw));
  if (!parsed.success) return null;
  const query = parsed.data;

  const byLower = new Map(knownGenres.map((genre) => [genre.toLowerCase(), genre]));
  const genres: string[] = [];
  const dropped: string[] = [];
  for (const genre of query.genres) {
    const known = byLower.get(genre.toLowerCase());
    if (known === undefined) dropped.push(genre);
    else if (!genres.includes(known)) genres.push(known);
  }

  const hoursOf = (range: HoursRange | null): HoursRange | null => {
    if (range === null || (range.atLeast === null && range.under === null)) return null;
    if (range.atLeast !== null && range.under !== null && range.atLeast > range.under) {
      return { atLeast: range.under, under: range.atLeast };
    }
    return range;
  };
  const yearsOf = (range: YearRange | null): YearRange | null => {
    if (range === null || (range.from === null && range.to === null)) return null;
    if (range.from !== null && range.to !== null && range.from > range.to) {
      return { from: range.to, to: range.from };
    }
    return range;
  };

  const notes = [
    query.unsupported,
    dropped.length > 0 ? `unknown genre: ${dropped.join(', ')}` : null,
  ]
    .filter((note): note is string => note !== null && note !== '')
    .join('; ');

  return {
    ...query,
    statuses: [...new Set(query.statuses)],
    genres,
    titleContains: query.titleContains === '' ? null : query.titleContains,
    hoursPlayed: hoursOf(query.hoursPlayed),
    hltbMain: hoursOf(query.hltbMain),
    releaseYear: yearsOf(query.releaseYear),
    unsupported: notes === '' ? null : notes.slice(0, 200),
  };
};

// Lo que el renderer manda: la frase y los géneros que existen. Nada más.
export const askLibraryRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(ASK_LIBRARY_MAX_TEXT),
  genres: z.array(z.string().max(80)).max(300),
});
export type AskLibraryRequest = z.infer<typeof askLibraryRequestSchema>;

// Los fallos son una respuesta, no una excepción: cada uno lleva su propio
// mensaje corto en la paleta y ninguno toca la búsqueda por título.
export type AskLibraryErrorKind =
  | 'no-key' // sin clave de Anthropic
  | 'auth' // la clave no vale
  | 'network' // sin red o la API no contesta
  | 'timeout' // más de 8 s
  | 'rate-limit' // 429 / saturada
  | 'refused' // el modelo se negó
  | 'invalid' // la respuesta no cumple el esquema
  // Los dos de abajo los pone el renderer, nunca el main (ARM-H14):
  | 'too-long' // más de ASK_LIBRARY_MAX_TEXT caracteres: ni se envía
  | 'rejected'; // la puerta del IPC rechazó la petición (no es la red)

export type AskLibraryResult =
  { ok: true; query: LibraryQuery; cached: boolean } | { ok: false; error: AskLibraryErrorKind };

export type AskLibraryAvailability = { available: boolean };
