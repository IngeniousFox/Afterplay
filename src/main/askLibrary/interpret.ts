import Anthropic from '@anthropic-ai/sdk';
import {
  LIBRARY_QUERY_JSON_SCHEMA,
  parseLibraryQuery,
  type AskLibraryErrorKind,
  type AskLibraryRequest,
  type AskLibraryResult,
  type LibraryQuery,
} from '../../shared/askLibrary';

// «ASK YOUR LIBRARY» (paleta de Ctrl K): una frase en lenguaje natural se
// convierte en un filtro estructurado (shared/askLibrary.ts). El modelo NO
// elige juegos ni ve la biblioteca: recibe la frase, los nombres de género que
// existen y el año en curso, y devuelve el filtro. El renderer lo aplica en
// local.
//
// Haiku 5.5, igual que curiosities (ver allí el porqué y su contrato: piensa
// por defecto, el pensamiento cuenta en max_tokens, nada de temperature). Aquí
// el esfuerzo es 'low': traducir una frase corta a un JSON de 16 campos es
// justo el caso de «petición simple y rápida».
//
// Salidas estructuradas (`output_config.format`) en vez de una herramienta
// forzada: este modelo piensa siempre, y forzar la herramienta no casa con el
// pensamiento. El esquema garantiza la forma; zod vuelve a validar los
// límites que el JSON Schema de la API no admite (rangos, longitudes).
//
// Coste y privacidad:
//   · una llamada por Enter (o Tab), nunca por tecla: la paleta solo llama
//     al confirmar;
//   · caché en memoria de las frases ya preguntadas (mismas palabras y mismos
//     géneros = mismo filtro), con tope y sin persistir;
//   · 8 s de tope y sin reintentos: es una interacción en vivo, y un
//     reintento silencioso dejaría la paleta esperando 24 s.
const MODEL = 'claude-haiku-5-5';
const MAX_TOKENS = 2_048;
export const ASK_TIMEOUT_MS = 8_000;
const CACHE_LIMIT = 64;

export const SYSTEM_PROMPT = `You turn a short request about the user's own video game collection into a filter for Afterplay, a personal game-tracking app. You never pick games yourself: the app applies your filter locally. Fill every field of the output schema; use null or an empty list for "no condition".

The collection has two parts:
- library: games the user owns and plays or played. Each has a status, hours played, sessions, genres, release year, HowLongToBeat main-story length, and flags for emulated and endless games.
- plan: the "Plan to play" wishlist/backlog of games not started yet. Each has genres, release date, HowLongToBeat length, critic/user ratings, and may be pinned as "Up next".

Fields:
- scope: "plan" for things the user wants to play next, plans to play, has pending/queued/wishlisted, or picks what to play next from; "library" when the request is about status, hours played, sessions or games already played; otherwise "all".
- statuses (library only): playing, beaten (finished/completed), dropped (abandoned), on_hold (paused), resting (endless games taking a break), unplayed (in the library but never started). "Unfinished" means playing, on_hold, dropped and unplayed. "Left half-done" or "abandoned midway" means dropped and on_hold.
- genres: only names from the provided genre list, spelled exactly as listed. Pick the closest listed genre for synonyms (e.g. "cosy" may map to a listed simulation or puzzle genre only if one fits; "horror" to a listed horror genre). If nothing listed fits, leave it out and mention it in unsupported. Several genres mean the game must have all of them, so prefer one.
- titleContains: part of a title or series name the user named, else null.
- hoursPlayed: hours the user already played. atLeast is inclusive, under is exclusive.
- started: false for "never played / not started / untouched" library games, true for "started"; else null.
- hltbMain: how long the game is to beat (HowLongToBeat main story, hours). Words like short, quick, a weekend, long, epic, or "under 30 h" without saying "played" refer to this, not to hours played. A rough guide: short is under 8, a weekend under 12, long at least 30.
- releaseYear: from/to inclusive. Decades are full ranges (the 2000s: 2000-2009). "Recent" means the last three years.
- released: false for unreleased/upcoming games, true for games already out; else null.
- upNext: true for games pinned as "Up next" in the plan.
- emulated, endless: true or false only when the user asks about them.
- minRating: 0-100 when the user asks for well rated (75) or highly acclaimed (85) games.
- sort: the ordering the user asked for, or the natural one (shortest first is hltb-asc, best rated is rating-desc, most played is hours-desc, newest release is release-desc, recently added is added-desc, longest waiting in the plan is added-asc). null if nothing suggests an order.
- limit: only when the user asks for a number of games ("top 5", "one game").
- unsupported: a few plain words on anything you could not express (for example platform, price, multiplayer or a mood with no matching genre), else null.

If the request is not about filtering the user's games at all, return the empty filter (scope "all", everything else null or empty) and explain briefly in unsupported.`;

const buildUserPrompt = (request: AskLibraryRequest, year: number): string => {
  const genres = request.genres.length > 0 ? request.genres.join(', ') : '(none yet)';
  return `Current year: ${year}\nGenres in the collection: ${genres}\n\nRequest: <request>${request.text}</request>`;
};

// Lo mínimo del cliente que se usa: así los tests le pasan un doble sin red.
export type CreateMessage = (
  params: Anthropic.MessageCreateParamsNonStreaming,
  options: { timeout: number; maxRetries: number; signal?: AbortSignal },
) => Promise<Anthropic.Message>;

let cachedClient: { apiKey: string; client: Anthropic } | null = null;

const defaultCreate =
  (apiKey: string): CreateMessage =>
  (params, options) => {
    if (cachedClient?.apiKey !== apiKey) {
      cachedClient = { apiKey, client: new Anthropic({ apiKey }) };
    }
    return cachedClient.client.messages.create(params, options);
  };

const errorKindOf = (error: unknown): AskLibraryErrorKind => {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.AuthenticationError) return 'auth';
  if (error instanceof Anthropic.PermissionDeniedError) return 'auth';
  if (error instanceof Anthropic.RateLimitError) return 'rate-limit';
  if (error instanceof Anthropic.APIConnectionError) return 'network';
  if (error instanceof Anthropic.APIError) {
    // 529 (saturada) y 5xx: no es culpa de la frase; se reintenta a mano.
    return error.status !== undefined && error.status >= 500 ? 'rate-limit' : 'invalid';
  }
  return 'network';
};

const cacheKey = (request: AskLibraryRequest): string =>
  `${request.text.trim().toLowerCase().replace(/\s+/g, ' ')}\u0000${[...request.genres].sort().join('\u0001')}`;

export type Interpreter = {
  interpret: (request: AskLibraryRequest) => Promise<AskLibraryResult>;
  clearCache: () => void;
};

export const createInterpreter = ({
  getApiKey,
  createFor = defaultCreate,
  now = () => new Date(),
}: {
  getApiKey: () => string | undefined;
  createFor?: (apiKey: string) => CreateMessage;
  now?: () => Date;
}): Interpreter => {
  // Map conserva el orden de inserción: el primero es el más antiguo.
  const cache = new Map<string, LibraryQuery>();
  // Dos Enter seguidos con la misma frase comparten la misma llamada.
  const inFlight = new Map<string, Promise<AskLibraryResult>>();

  const call = async (apiKey: string, request: AskLibraryRequest): Promise<AskLibraryResult> => {
    let response: Anthropic.Message;
    try {
      response = await createFor(apiKey)(
        {
          model: MODEL,
          max_tokens: MAX_TOKENS,
          output_config: {
            effort: 'low',
            format: { type: 'json_schema', schema: LIBRARY_QUERY_JSON_SCHEMA },
          },
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: buildUserPrompt(request, now().getFullYear()) }],
        },
        { timeout: ASK_TIMEOUT_MS, maxRetries: 0 },
      );
    } catch (error) {
      return { ok: false, error: errorKindOf(error) };
    }

    if (response.stop_reason === 'refusal') return { ok: false, error: 'refused' };
    if (response.stop_reason === 'max_tokens') return { ok: false, error: 'invalid' };

    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return { ok: false, error: 'invalid' };
    }
    const query = parseLibraryQuery(raw, request.genres);
    if (query === null) return { ok: false, error: 'invalid' };
    return { ok: true, query, cached: false };
  };

  return {
    interpret: async (request) => {
      const apiKey = getApiKey();
      if (!apiKey) return { ok: false, error: 'no-key' };

      const key = cacheKey(request);
      const hit = cache.get(key);
      if (hit) {
        // Refresca su sitio: lo usado hace poco es lo último en salir.
        cache.delete(key);
        cache.set(key, hit);
        return { ok: true, query: hit, cached: true };
      }
      const pending = inFlight.get(key);
      if (pending) return pending;

      const promise = call(apiKey, request).then((result) => {
        if (result.ok) {
          cache.set(key, result.query);
          if (cache.size > CACHE_LIMIT) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
          }
        }
        return result;
      });
      inFlight.set(key, promise);
      try {
        return await promise;
      } finally {
        inFlight.delete(key);
      }
    },
    clearCache: () => cache.clear(),
  };
};

// La instancia de la app: la clave sale del entorno, como en curiosities y
// memories (config/credentials la pone ahí y la actualiza al editarla en
// Ajustes). Sin clave, la función está apagada.
export const askLibrary = createInterpreter({
  getApiKey: () => process.env.ANTHROPIC_API_KEY,
});

export const isAskLibraryAvailable = (): boolean => Boolean(process.env.ANTHROPIC_API_KEY);
