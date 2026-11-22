import { z } from 'zod';
import {
  PLAYER_DNA_ICONS,
  formatPlayerDnaValue,
  type PlayerDnaFact,
  type PlayerDnaIcon,
  type PlayerDnaProfile,
  type PlayerDnaTrait,
} from '../../shared/playerDna';
import { stripTags } from '../curiosities/stripTags';

// LA RESPUESTA DEL MODELO, VALIDADA CONTRA EL RESUMEN QUE SE LE ENVIÓ.
//
// Dos capas, las dos puras (se prueban sin red):
//   1. Forma: zod. Si el JSON no tiene la forma pedida, no hay perfil.
//   2. Fidelidad: cada rasgo cita un `factId` y tiene que existir en el
//      resumen; además, cualquier número que escriba en el título o el texto
//      tiene que aparecer en ese resumen (en una cifra o en una etiqueta). El
//      rasgo que no cuadra se DESCARTA, no se corrige. La cifra que se pinta
//      sale siempre del hecho citado, nunca del texto del modelo.
//
// Si tras el descarte quedan menos de MIN_TRAITS, el perfil entero no vale
// (se trata como error y el usuario puede reintentar).

export const MIN_TRAITS = 3;
export const MAX_TRAITS = 6;

const responseSchema = z.object({
  archetype: z.string(),
  tagline: z.string(),
  traits: z.array(
    z.object({
      title: z.string(),
      body: z.string(),
      factId: z.string(),
      icon: z.string(),
    }),
  ),
  closingLine: z.string(),
  didYouKnow: z.object({ text: z.string(), factId: z.string() }).nullable().optional(),
});

export type PlayerDnaModelResponse = z.infer<typeof responseSchema>;

// Los números de un texto, normalizados: "1,234" → "1234", "1.5" → "1.5",
// "3x" → "3". Las horas tipo "22:00" salen como "22" y "00" → "0".
const NUMBER = /\d+(?:[.,]\d+)*/g;

const normalizeNumber = (raw: string): string[] => {
  // "1,234" (miles) y "1.5" (decimal): se aceptan las dos lecturas.
  const noThousands = raw.replace(/,(?=\d{3}\b)/g, '');
  const variants = new Set<string>([noThousands]);
  const asNumber = Number(noThousands.replace(',', '.'));
  if (Number.isFinite(asNumber)) variants.add(String(asNumber));
  return [...variants];
};

export const numbersIn = (text: string): string[] =>
  (text.match(NUMBER) ?? []).flatMap(normalizeNumber);

/** Todos los números que el modelo tenía delante: cifras formateadas, valores y etiquetas. */
export const allowedNumbersFor = (facts: readonly PlayerDnaFact[]): Set<string> => {
  const allowed = new Set<string>();
  for (const fact of facts) {
    for (const source of [
      formatPlayerDnaValue(fact.unit, fact.value),
      fact.label,
      String(fact.value),
    ]) {
      for (const number of numbersIn(source)) allowed.add(number);
    }
  }
  return allowed;
};

const usesOnlyKnownNumbers = (text: string, allowed: ReadonlySet<string>): boolean =>
  (text.match(NUMBER) ?? []).every((raw) => normalizeNumber(raw).some((n) => allowed.has(n)));

const clean = (text: string, max: number): string =>
  stripTags(text).replace(/\s+/g, ' ').trim().slice(0, max).trim();

const toIcon = (icon: string): PlayerDnaIcon =>
  (PLAYER_DNA_ICONS as readonly string[]).includes(icon) ? (icon as PlayerDnaIcon) : 'sparkles';

/** Extrae el primer objeto JSON del texto (el modelo puede envolverlo). */
const extractJson = (raw: string): unknown => {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
};

/**
 * La respuesta en bruto → el perfil que se guarda, o null si no vale. Los
 * rasgos que citan un hecho inexistente, repiten hecho o escriben un número
 * que no estaba en el resumen se descartan.
 */
export const parsePlayerDnaResponse = (
  raw: string,
  facts: readonly PlayerDnaFact[],
): PlayerDnaProfile | null => {
  const parsed = responseSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const response = parsed.data;

  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const allowed = allowedNumbersFor(facts);

  const archetype = clean(response.archetype, 60);
  const tagline = clean(response.tagline, 200);
  if (archetype.length === 0) return null;
  // El arquetipo es un nombre, no un dato: si cuela una cifra, que sea real.
  if (!usesOnlyKnownNumbers(archetype, allowed)) return null;

  const traits: PlayerDnaTrait[] = [];
  const usedFacts = new Set<string>();
  for (const trait of response.traits) {
    const fact = byId.get(trait.factId.trim());
    if (!fact || usedFacts.has(fact.id)) continue;
    const title = clean(trait.title, 70);
    const body = clean(trait.body, 260);
    if (title.length === 0 || body.length === 0) continue;
    if (!usesOnlyKnownNumbers(`${title} ${body}`, allowed)) continue;
    usedFacts.add(fact.id);
    traits.push({ title, body, icon: toIcon(trait.icon.trim()), fact });
    if (traits.length === MAX_TRAITS) break;
  }
  if (traits.length < MIN_TRAITS) return null;

  let didYouKnow: PlayerDnaProfile['didYouKnow'] = null;
  if (response.didYouKnow) {
    const fact = byId.get(response.didYouKnow.factId.trim());
    const text = clean(response.didYouKnow.text, 260);
    if (fact && text.length > 0 && usesOnlyKnownNumbers(text, allowed)) {
      didYouKnow = { text, fact };
    }
  }

  const closing = clean(response.closingLine, 220);
  return {
    archetype,
    tagline: usesOnlyKnownNumbers(tagline, allowed) ? tagline : '',
    traits,
    // Una frase de cierre con una cifra inventada se pierde entera: mejor sin
    // cierre que con un dato falso.
    closingLine: usesOnlyKnownNumbers(closing, allowed) ? closing : '',
    didYouKnow,
  };
};
