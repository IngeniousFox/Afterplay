import Anthropic from '@anthropic-ai/sdk';
import { anthropicKeyFetch } from '../config/anthropicKeyFetch';
import type { PlayerDnaFact, PlayerDnaProfile } from '../../shared/playerDna';
import { PLAYER_DNA_ICONS, formatPlayerDnaValue } from '../../shared/playerDna';
import { MODEL } from '../memories/generate';
import { renderAttributesForPrompt } from './attributes';
import { renderFactsForPrompt, renderPlanForPrompt } from './summary';
import { parsePlayerDnaResponse, type PlayerDnaSheetContext } from './validate';
import { safeErrorMessage } from '../lib/safeLog';

// LA LLAMADA AL MODELO: el resumen agregado → el perfil «Tu ADN de jugador».
//
// Mismo patrón que las memories (memories/generate.ts), y por los mismos
// motivos: Sonnet (el MODEL de las memories, un modelo que escribe bien y no
// se equivoca contando), sin herramientas ni búsqueda, prompt pequeño (v2:
// ~3-4k de entrada con la lista corta del Plan, ~1,2k de salida más el
// thinking: unos céntimos), y la clave de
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
//   v1  arquetipo, rasgos, dato curioso y cierre.
//   v2  la ficha de personaje: flavor por atributo, rótulos de los juegos
//       firma, némesis, alma gemela y siguiente misión del Plan.
export const PROMPT_VERSION = 2;

const MAX_TOKENS = 8_192;

let cachedClient: { apiKey: string; client: Anthropic } | null = null;

const getClient = (apiKey: string): Anthropic => {
  if (cachedClient?.apiKey !== apiKey) {
    cachedClient = { apiKey, client: new Anthropic({ apiKey, fetch: anthropicKeyFetch }) };
  }
  return cachedClient.client;
};

export const SYSTEM_PROMPT = `You write a player profile — "your player DNA" — for Afterplay, a personal game-tracking app. It is shown as an arcade character-select sheet. You receive a compact list of facts about one person's play history, already computed, plus a few sections the app prepared. Each fact has an id in square brackets, a figure, and what that figure means. Turn them into a playful character sheet addressed to the player in second person.

About the data: Afterplay tracks sessions automatically, and people also log past games by hand, so some games have hours but no tracked sessions. That is ordinary bookkeeping, not a story. Never point out missing or low play time.

Accuracy rules — these outrank everything else:
- Every trait must be built on exactly one fact, cited by its id in "factId". Use ids exactly as given. Never cite an id that is not in the list.
- The app shows every figure itself, next to your text, so you do not need to repeat numbers. If you do write a number anywhere, it must appear verbatim in what you were given. Never compute, round differently, estimate or combine numbers.
- Never derive rankings, firsts, lasts or streaks yourself; only use what a fact states.
- Read each fact's meaning literally. Do not claim causes, feelings or reasons behind a number.
- Pick facts that say something distinctive about this person: what hooks them, when they quit, how their pace compares with HowLongToBeat, when in the day and week they play, and anything curious. Prefer contrasts and surprises over plain totals.

The app's sections:
- ATTRIBUTES: six scores from 0 to 100 the app computed, each from one fact. Write one short flavor line per attribute you were given, like an item description in an RPG. Do not restate the score.
- SIGNATURE GAMES: the facts top.1, top.2 and top.3. Write a short caption for each on why that game defines this player, using its status and genre from the fact.
- NEMESIS and SOULMATE: the subject and its facts are fixed by the app. Write a short title and one or two sentences for each. If a section is missing, return null for it.
- PLAN: a short list of games this player plans to play, with genres and HowLongToBeat main story. Choose the one that best fits this player's DNA as their next quest and say why in one or two sentences. Use the plan id exactly as given. If there is no PLAN section, return null.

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
  "didYouKnow": { "text": "one surprising sentence the player probably never noticed", "factId": "the id it rests on" },
  "attributes": { "focus": "flavor line under 100 characters", "finisher": "...", "night_owl": "...", "explorer": "...", "patience": "...", "loyalty": "..." },
  "signatureGames": [ { "factId": "top.1", "caption": "under 110 characters" } ],
  "nemesis": { "title": "under 40 characters", "text": "one or two sentences, under 180 characters" },
  "soulmate": { "title": "under 40 characters", "text": "one or two sentences, under 180 characters" },
  "nextQuest": { "planId": "the plan id you chose", "text": "one or two sentences, under 180 characters" }
}
Write 5 or 6 traits, each on a different fact, and put the most defining one first: the app shows it large. Do not build traits on top.1, top.2 or top.3; they have their own section. The "didYouKnow" fact must not be one of the traits' facts. In "attributes", include only the attributes listed under ATTRIBUTES.`;

/** El prompt del usuario: hechos y, si los hay, atributos, firma, rivales y Plan. */
export const buildUserPrompt = (
  facts: readonly PlayerDnaFact[],
  context?: PlayerDnaSheetContext,
): string => {
  const sections = [`Facts about this player's history:\n${renderFactsForPrompt(facts)}`];
  if (!context) return sections[0];
  const format = (fact: PlayerDnaFact): string =>
    `${formatPlayerDnaValue(fact.unit, fact.value, fact.currency)} ${fact.label}`;
  const attributes = renderAttributesForPrompt(context.attributes, format);
  if (attributes) sections.push(`ATTRIBUTES:\n${attributes}`);
  if (context.signature.length > 0) {
    sections.push(`SIGNATURE GAMES: ${context.signature.map((game) => game.factId).join(', ')}`);
  }
  const rivalLine = (label: string, subject: PlayerDnaSheetContext['nemesis']): void => {
    if (!subject) return;
    const cited = [subject.factId, subject.secondaryFactId].filter(Boolean).join(' and ');
    sections.push(`${label}: ${subject.name} (${subject.kind}), see [${cited}]`);
  };
  rivalLine('NEMESIS', context.nemesis);
  rivalLine('SOULMATE', context.soulmate);
  if (context.planCandidates.length > 0) {
    sections.push(`PLAN:\n${renderPlanForPrompt(context.planCandidates)}`);
  }
  return sections.join('\n\n');
};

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
  return safeErrorMessage(error);
};

/** Llama al modelo y devuelve el perfil validado. Lanza si no hay perfil que guardar. */
export const generatePlayerDnaProfile = async (
  facts: readonly PlayerDnaFact[],
  context?: PlayerDnaSheetContext,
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
      messages: [{ role: 'user', content: buildUserPrompt(facts, context) }],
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

  const profile = parsePlayerDnaResponse(text, facts, context);
  if (profile === null) {
    throw new Error("The response didn't match your stats closely enough. Try again.");
  }
  return profile;
};
