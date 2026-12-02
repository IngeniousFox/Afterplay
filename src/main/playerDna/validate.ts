import { z } from 'zod';
import {
  PLAYER_DNA_ATTRIBUTES,
  PLAYER_DNA_ICONS,
  formatPlayerDnaValue,
  type PlayerDnaAttribute,
  type PlayerDnaDetails,
  type PlayerDnaFact,
  type PlayerDnaIcon,
  type PlayerDnaLevel,
  type PlayerDnaNextQuest,
  type PlayerDnaProfile,
  type PlayerDnaRival,
  type PlayerDnaSheetData,
  type PlayerDnaSignatureGame,
  type PlayerDnaTrait,
} from '../../shared/playerDna';
import { stripTags } from '../curiosities/stripTags';
import type { ComputedAttribute } from './attributes';
import type { PlayerDnaPlanCandidate, PlayerDnaSummary } from './summary';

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
//
// La ficha de personaje (prompt v2) añade piezas OPCIONALES, cada una con su
// propia validación y sin tumbar el perfil si falla:
//   · flavor por atributo: texto; números solo del resumen.
//   · rótulo de cada juego firma: tiene que citar `top.1`…`top.3`.
//   · némesis y alma gemela: el sujeto y sus cifras los fija el resumen; el
//     modelo solo pone título y texto.
//   · siguiente misión: `planId` tiene que ser una clave de la lista del Plan
//     que se le mandó; si no, no hay misión.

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
  // Las piezas de la ficha se leen sueltas (abajo): una mal formada no tumba el resto.
  attributes: z.unknown().optional(),
  signatureGames: z.unknown().optional(),
  nemesis: z.unknown().optional(),
  soulmate: z.unknown().optional(),
  nextQuest: z.unknown().optional(),
});

const flavorSchema = z.record(z.string(), z.string());
const signatureSchema = z.array(z.object({ factId: z.string(), caption: z.string() }));
const rivalSchema = z.object({ title: z.string(), text: z.string() });
const questSchema = z.object({ planId: z.string(), text: z.string() });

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

/**
 * Todos los números que el modelo tenía delante: cifras formateadas, valores y
 * etiquetas de los hechos, más los textos extra que vio (la lista del Plan, las
 * puntuaciones de los atributos).
 */
export const allowedNumbersFor = (
  facts: readonly PlayerDnaFact[],
  extraTexts: readonly string[] = [],
): Set<string> => {
  const allowed = new Set<string>();
  const sources = [
    ...facts.flatMap((fact) => [
      formatPlayerDnaValue(fact.unit, fact.value, fact.currency),
      fact.label,
      String(fact.value),
    ]),
    ...extraTexts,
  ];
  for (const source of sources) {
    for (const number of numbersIn(source)) allowed.add(number);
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

/** Lo que el main sabe ANTES de llamar al modelo y con lo que se monta la ficha. */
export type PlayerDnaSheetContext = Pick<
  PlayerDnaSummary,
  'details' | 'signature' | 'nemesis' | 'soulmate' | 'planCandidates'
> & {
  attributes: readonly ComputedAttribute[];
  level: PlayerDnaLevel;
};

/** Los textos con números que el modelo ve fuera de la lista de hechos. */
export const extraPromptTexts = (context: PlayerDnaSheetContext): string[] => [
  ...context.planCandidates.flatMap((candidate: PlayerDnaPlanCandidate) => [
    candidate.title,
    candidate.hltbMain !== null ? formatPlayerDnaValue('hours', candidate.hltbMain) : '',
  ]),
  ...context.attributes.map((attribute) => String(attribute.score ?? '')),
  `LV ${context.level.level}`,
];

const buildSheet = (
  response: PlayerDnaModelResponse,
  facts: readonly PlayerDnaFact[],
  context: PlayerDnaSheetContext,
  allowed: ReadonlySet<string>,
): PlayerDnaSheetData => {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const safe = (text: string, max: number): string => {
    const cleaned = clean(text, max);
    return usesOnlyKnownNumbers(cleaned, allowed) ? cleaned : '';
  };

  // Flavor por atributo: solo para atributos con puntuación.
  const flavors = flavorSchema.safeParse(response.attributes);
  const attributes: PlayerDnaAttribute[] = PLAYER_DNA_ATTRIBUTES.map((id) => {
    const computed = context.attributes.find((attribute) => attribute.id === id);
    const score = computed?.score ?? null;
    const raw = flavors.success ? flavors.data[id] : undefined;
    return {
      id,
      score,
      fact: computed?.fact ?? null,
      flavor: score !== null && raw ? safe(raw, 140) : '',
    };
  });

  // Juegos firma: los tres del resumen siempre; el rótulo, si cita su `top.N`.
  const captions = signatureSchema.safeParse(response.signatureGames);
  const signatureGames: PlayerDnaSignatureGame[] = context.signature.flatMap((game) => {
    const fact = byId.get(game.factId);
    if (!fact) return [];
    const caption = captions.success
      ? captions.data.find((entry) => entry.factId.trim() === game.factId)?.caption
      : undefined;
    return [
      {
        gameId: game.gameId,
        title: game.title,
        coverUrl: game.coverUrl,
        fact,
        caption: caption ? safe(caption, 160) : '',
      },
    ];
  });

  const rival = (
    subject: PlayerDnaSheetContext['nemesis'],
    raw: unknown,
  ): PlayerDnaRival | null => {
    if (!subject) return null;
    const fact = byId.get(subject.factId);
    if (!fact) return null;
    const parsed = rivalSchema.safeParse(raw);
    return {
      kind: subject.kind,
      name: subject.name,
      coverUrl: subject.coverUrl,
      fact,
      secondary: subject.secondaryFactId ? (byId.get(subject.secondaryFactId) ?? null) : null,
      title: parsed.success ? safe(parsed.data.title, 60) : '',
      text: parsed.success ? safe(parsed.data.text, 240) : '',
    };
  };

  // Siguiente misión: la elección tiene que estar en la lista que se mandó.
  let nextQuest: PlayerDnaNextQuest | null = null;
  const quest = questSchema.safeParse(response.nextQuest);
  if (quest.success) {
    const candidate = context.planCandidates.find(
      (entry) => entry.key === quest.data.planId.trim(),
    );
    const text = safe(quest.data.text, 240);
    if (candidate && text.length > 0) {
      nextQuest = {
        gameId: candidate.gameId,
        title: candidate.title,
        coverUrl: candidate.coverUrl,
        genres: candidate.genres,
        hltbMain: candidate.hltbMain,
        text,
      };
    }
  }

  return {
    attributes,
    level: context.level,
    details: context.details satisfies PlayerDnaDetails,
    signatureGames,
    nemesis: rival(context.nemesis, response.nemesis),
    soulmate: rival(context.soulmate, response.soulmate),
    nextQuest,
  };
};

/**
 * La respuesta en bruto → el perfil que se guarda, o null si no vale. Los
 * rasgos que citan un hecho inexistente, repiten hecho o escriben un número
 * que no estaba en el resumen se descartan. Con `context`, monta además la
 * ficha de personaje (atributos, nivel, juegos firma, némesis…).
 */
export const parsePlayerDnaResponse = (
  raw: string,
  facts: readonly PlayerDnaFact[],
  context?: PlayerDnaSheetContext,
): PlayerDnaProfile | null => {
  const parsed = responseSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const response = parsed.data;

  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const allowed = allowedNumbersFor(facts, context ? extraPromptTexts(context) : []);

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
  const profile: PlayerDnaProfile = {
    archetype,
    tagline: usesOnlyKnownNumbers(tagline, allowed) ? tagline : '',
    traits,
    // Una frase de cierre con una cifra inventada se pierde entera: mejor sin
    // cierre que con un dato falso.
    closingLine: usesOnlyKnownNumbers(closing, allowed) ? closing : '',
    didYouKnow,
  };
  if (context) profile.sheet = buildSheet(response, facts, context, allowed);
  return profile;
};
