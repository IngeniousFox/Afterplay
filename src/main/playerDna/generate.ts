import Anthropic from '@anthropic-ai/sdk';
import type { PlayerDnaFact, PlayerDnaProfile } from '../../shared/playerDna';
import { PLAYER_DNA_ICONS } from '../../shared/playerDna';
import { MODEL } from '../memories/generate';
import { renderFactsForPrompt } from './summary';
import { parsePlayerDnaResponse } from './validate';

// LA LLAMADA AL MODELO: el resumen agregado → el perfil «Tu ADN de jugador».
//
// Mismo patrón que las memories (memories/generate.ts), y por los mismos
// motivos: Sonnet (el MODEL de las memories, un modelo que escribe bien y no
// se equivoca contando), sin herramientas ni búsqueda, prompt pequeño (~1-2k
// de entrada, ~600 de salida: unos céntimos), y la clave de
// process.env.ANTHROPIC_API_KEY (la que Ajustes > Integrations guarda como
// `anthropicApiKey`). Sin clave no se llama a nada.
//
// El contrato de la API de Sonnet 5.5 que ya documenta memories/generate.ts
// vale igual aquí: sin `temperature`, thinking adaptativo y respuesta leída
// por tipo de bloque.
//
// Solo se genera a petición (botón «Read my player DNA» / «Regenerate»):
// nada se paga por sorpresa.

export { MODEL };

// Versión del prompt: un perfil escrito con otra versión cuenta como
// desactualizado (se ofrece regenerar, no se regenera solo).
export const PROMPT_VERSION = 1;

const MAX_TOKENS = 8_192;

let cachedClient: { apiKey: string; client: Anthropic } | null = null;

const getClient = (apiKey: string): Anthropic => {
  if (cachedClient?.apiKey !== apiKey) {
    cachedClient = { apiKey, client: new Anthropic({ apiKey }) };
  }
  return cachedClient.client;
};

export const SYSTEM_PROMPT = `You write a player profile — "your player DNA" — for Afterplay, a personal game-tracking app. You receive a compact list of facts about one person's play history, already computed. Each fact has an id in square brackets, a figure, and what that figure means. Turn them into a playful, character-sheet style profile addressed to the player in second person.

About the data: Afterplay tracks sessions automatically, and people also log past games by hand, so some games have hours but no tracked sessions. That is ordinary bookkeeping, not a story. Never point out missing or low play time.

Accuracy rules — these outrank everything else:
- Every trait must be built on exactly one fact, cited by its id in "factId". Use ids exactly as given. Never cite an id that is not in the list.
- The app shows the cited fact's figure next to your text, so you do not need to repeat it. If you do write a number anywhere, it must appear verbatim in the facts. Never compute, round differently, estimate or combine numbers.
- Never derive rankings, firsts, lasts or streaks yourself; only use what a fact states.
- Read each fact's meaning literally. Do not claim causes, feelings or reasons behind a number.
- Pick facts that say something distinctive about this person: what hooks them, when they quit, how their pace compares with HowLongToBeat, when in the day and week they play, and anything curious. Prefer contrasts and surprises over plain totals.

Style rules:
- English. Witty, warm and specific, like an arcade cabinet reading your character sheet. Never mean, never guilt about backlogs or spending.
- The archetype is a short invented title with a proper-noun feel, 2 to 4 words, no digits, like "The Midnight Completionist" or "The Weekend Wanderer".
- No hedging, no exclamation marks, no emoji, no markdown, no tags.

Respond with ONLY a JSON object in exactly this shape, no other text:
{
  "archetype": "2 to 4 words, title case, no digits",
  "tagline": "one sentence under 120 characters explaining the archetype",
  "traits": [
    {
      "title": "a punchy trait name, under 40 characters",
      "body": "one or two sentences, under 200 characters, second person",
      "factId": "the id of the one fact this trait rests on",
      "icon": "one of: ${PLAYER_DNA_ICONS.join(', ')}"
    }
  ],
  "closingLine": "one sentence to sign off the sheet",
  "didYouKnow": { "text": "one surprising sentence the player probably never noticed", "factId": "the id it rests on" }
}
Write 5 or 6 traits, each on a different fact. The "didYouKnow" fact must not be one of the traits' facts.`;

export const buildUserPrompt = (facts: readonly PlayerDnaFact[]): string =>
  `Facts about this player's history:\n${renderFactsForPrompt(facts)}`;

// El error del SDK trae el cuerpo JSON de la API: a la UI le llega una frase.
export const friendlyApiError = (error: unknown): string => {
  if (error instanceof Anthropic.APIConnectionError) {
    return "Couldn't reach Anthropic. Check your connection and try again.";
  }
  if (error instanceof Anthropic.APIError) {
    if (error.status === 401 || error.status === 403) {
      return 'Anthropic rejected the key. Check it in Integrations.';
    }
    if (error.status === 429) return 'Anthropic is rate limiting this key. Try again in a minute.';
    if (error.status !== undefined && error.status >= 500) {
      return 'Anthropic is having trouble right now. Try again in a moment.';
    }
    return 'Anthropic refused the request. Try again later.';
  }
  return error instanceof Error ? error.message : String(error);
};

/** Llama al modelo y devuelve el perfil validado. Lanza si no hay perfil que guardar. */
export const generatePlayerDnaProfile = async (
  facts: readonly PlayerDnaFact[],
): Promise<PlayerDnaProfile> => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('Add your Anthropic key in Integrations first.');

  let response: Anthropic.Message;
  try {
    response = await getClient(apiKey).messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'adaptive' },
      // 'medium', como las memories: elegir hechos y no escribir cifras
      // propias es verificación, y es justo lo que 'low' recorta.
      output_config: { effort: 'medium' },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserPrompt(facts) }],
    });
  } catch (error) {
    throw new Error(friendlyApiError(error), { cause: error });
  }

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to write the profile. Try again later.');
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('The response was cut short. Try again.');
  }

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');

  const profile = parsePlayerDnaResponse(text, facts);
  if (profile === null) {
    throw new Error("The response didn't match your stats closely enough. Try again.");
  }
  return profile;
};
