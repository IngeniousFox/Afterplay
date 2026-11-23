import { z } from 'zod';
import {
  RECAP_MOODS,
  type RecapAct,
  type RecapAward,
  type RecapMood,
  type RecapMoment,
  type RecapNumber,
  type RecapPayload,
  type RecapVignette,
  type RecapVoice,
} from '../../shared/memory/payload';
import { allFacts, type RecapFactSheet } from '../../shared/memory/recapFacts';
import { stripTags } from '../curiosities/stripTags';

// LA RESPUESTA v6 DEL MODELO, VALIDADA CONTRA LOS HECHOS QUE SE LE MANDARON.
//
// El mismo contrato que «Tu ADN de jugador» (playerDna/validate.ts):
//   1. Forma (zod). Lo que no tiene forma de recap no se guarda.
//   2. Fidelidad. Cada id citado tiene que existir; cada número escrito tiene
//      que aparecer en lo que el modelo tenía delante. Las piezas que no
//      cuadran CAEN SOLAS (un párrafo, una viñeta, el momento…) sin tumbar el
//      recap; solo el titular y el relato son imprescindibles.
//   3. Las cifras grandes las pinta la app desde el hecho citado, nunca desde
//      el texto del modelo.
//
// Todo puro: los tests lo ejercen sin red.

const NUMBER = /\d+(?:[.,]\d+)*/g;

const normalizeNumber = (raw: string): string[] => {
  const noThousands = raw.replace(/,(?=\d{3}\b)/g, '');
  const variants = new Set<string>([noThousands]);
  const asNumber = Number(noThousands.replace(',', '.'));
  if (Number.isFinite(asNumber)) variants.add(String(asNumber));
  return [...variants];
};

export const allowedNumbers = (sheet: RecapFactSheet): Set<string> => {
  const sources = [
    sheet.periodLabel,
    ...sheet.featured.map((game) => game.title),
    ...sheet.awards.flatMap((award) => [award.subject, award.value]),
    ...allFacts(sheet).flatMap((fact) => [
      fact.text,
      fact.figure?.value ?? '',
      fact.figure?.label ?? '',
    ]),
  ];
  const allowed = new Set<string>();
  for (const source of sources) {
    for (const raw of source.match(NUMBER) ?? []) {
      for (const variant of normalizeNumber(raw)) allowed.add(variant);
    }
  }
  return allowed;
};

export const usesOnlyKnownNumbers = (text: string, allowed: ReadonlySet<string>): boolean =>
  (text.match(NUMBER) ?? []).every((raw) => normalizeNumber(raw).some((n) => allowed.has(n)));

const clean = (text: string, max: number): string =>
  stripTags(text)
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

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

const toMood = (value: unknown): RecapMood | null =>
  typeof value === 'string' && (RECAP_MOODS as readonly string[]).includes(value)
    ? (value as RecapMood)
    : null;

// Un texto opcional: limpio y con números conocidos, o vacío.
const optionalText = (value: unknown, max: number, allowed: ReadonlySet<string>): string => {
  if (typeof value !== 'string') return '';
  const text = clean(value, max);
  return usesOnlyKnownNumbers(text, allowed) ? text : '';
};

// Las cifras elegidas: ids con figura, sin repetir; si faltan, la app rellena
// con sus cifras por defecto hasta `count`.
const pickNumbers = (
  sheet: RecapFactSheet,
  chosen: readonly string[],
  count: number,
): RecapNumber[] => {
  const byId = new Map(allFacts(sheet).map((fact) => [fact.id, fact]));
  const ids: string[] = [];
  for (const id of [...chosen, ...sheet.defaultNumbers]) {
    if (ids.length >= count) break;
    if (ids.includes(id)) continue;
    if (byId.get(id)?.figure) ids.push(id);
  }
  return ids.map((id) => {
    const figure = byId.get(id)?.figure as { value: string; label: string };
    return { factId: id, value: figure.value, label: figure.label };
  });
};

// ── Mes ─────────────────────────────────────────────────────────────────────

const monthSchema = z.object({
  headline: z.string(),
  standfirst: z.string().optional().default(''),
  narrative: z.union([z.array(z.string()), z.string()]),
  vignettes: z.unknown().optional(),
  moment: z.unknown().optional(),
  numbers: z.unknown().optional(),
  closingLine: z.string().optional().default(''),
  mood: z.unknown().optional(),
});

const vignetteSchema = z.array(z.object({ gameId: z.string(), text: z.string() }));
const momentSchema = z.object({ factId: z.string(), text: z.string() });
const numbersSchema = z.array(z.string());

export const parseMonthResponse = (
  raw: string,
  sheet: RecapFactSheet,
  voice: RecapVoice,
): RecapPayload | null => {
  const parsed = monthSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const data = parsed.data;
  const allowed = allowedNumbers(sheet);
  const factIds = new Set(allFacts(sheet).map((fact) => fact.id));

  const headline = clean(data.headline, 120);
  // Sin titular fiable no hay recap: mejor reintentar que guardar una cifra
  // inventada en lo más visible de la página.
  if (headline.length === 0 || !usesOnlyKnownNumbers(headline, allowed)) return null;

  const rawParagraphs = Array.isArray(data.narrative)
    ? data.narrative
    : data.narrative.split(/\n\s*\n/);
  const paragraphs = rawParagraphs
    .map((paragraph) => clean(paragraph, 700))
    .filter((paragraph) => paragraph.length > 0 && usesOnlyKnownNumbers(paragraph, allowed))
    .slice(0, 3);
  if (paragraphs.length === 0) return null;

  const vignettes: RecapVignette[] = [];
  const parsedVignettes = vignetteSchema.safeParse(data.vignettes);
  if (parsedVignettes.success) {
    for (const vignette of parsedVignettes.data) {
      const game = sheet.featured.find((candidate) => candidate.key === vignette.gameId.trim());
      if (!game || vignettes.some((existing) => existing.gameId === game.gameId)) continue;
      const text = clean(vignette.text, 260);
      if (text.length === 0 || !usesOnlyKnownNumbers(text, allowed)) continue;
      vignettes.push({ gameId: game.gameId, title: game.title, text });
    }
  }

  let moment: RecapMoment | null = null;
  const parsedMoment = momentSchema.safeParse(data.moment);
  if (parsedMoment.success && factIds.has(parsedMoment.data.factId.trim())) {
    const text = clean(parsedMoment.data.text, 200);
    if (text.length > 0 && usesOnlyKnownNumbers(text, allowed)) {
      moment = { factId: parsedMoment.data.factId.trim(), text };
    }
  }

  const parsedNumbers = numbersSchema.safeParse(data.numbers);
  const numbers = pickNumbers(
    sheet,
    parsedNumbers.success ? parsedNumbers.data.map((id) => id.trim()) : [],
    3,
  );

  const standfirst = optionalText(data.standfirst, 200, allowed);
  const closingLine = optionalText(data.closingLine, 300, allowed);

  return {
    headline,
    narrative: paragraphs.join('\n\n'),
    highlights: vignettes.map((vignette) => `${vignette.title}: ${vignette.text}`),
    closingLine,
    version: 6,
    kind: 'month',
    standfirst,
    paragraphs,
    vignettes,
    moment,
    numbers,
    mood: toMood(data.mood),
    voice,
  };
};

// ── Año ─────────────────────────────────────────────────────────────────────

const yearSchema = z.object({
  headline: z.string(),
  standfirst: z.string().optional().default(''),
  acts: z.array(z.object({ title: z.string(), text: z.string() })),
  awards: z.unknown().optional(),
  closingLine: z.string().optional().default(''),
  mood: z.unknown().optional(),
});

const awardLinesSchema = z.array(z.object({ id: z.string(), line: z.string() }));

export const parseYearResponse = (
  raw: string,
  sheet: RecapFactSheet,
  voice: RecapVoice,
): RecapPayload | null => {
  const parsed = yearSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const data = parsed.data;
  const allowed = allowedNumbers(sheet);

  const headline = clean(data.headline, 120);
  if (headline.length === 0 || !usesOnlyKnownNumbers(headline, allowed)) return null;

  const acts: RecapAct[] = data.acts
    .map((act) => ({ title: clean(act.title, 60), text: clean(act.text, 900) }))
    .filter(
      (act) =>
        act.title.length > 0 &&
        act.text.length > 0 &&
        usesOnlyKnownNumbers(act.title, allowed) &&
        usesOnlyKnownNumbers(act.text, allowed),
    )
    .slice(0, 4);
  if (acts.length === 0) return null;

  const lines = new Map<string, string>();
  const parsedLines = awardLinesSchema.safeParse(data.awards);
  if (parsedLines.success) {
    for (const entry of parsedLines.data) {
      const text = clean(entry.line, 180);
      if (text.length > 0 && usesOnlyKnownNumbers(text, allowed)) lines.set(entry.id.trim(), text);
    }
  }
  // Los premios existen aunque su línea no valide: el ganador lo puso la app.
  const awards: RecapAward[] = sheet.awards.map((award) => ({
    id: award.id,
    label: award.label,
    gameId: award.gameId,
    subject: award.subject,
    value: award.value,
    line: lines.get(award.id) ?? '',
  }));

  const numbers = pickNumbers(sheet, [], 5);
  const standfirst = optionalText(data.standfirst, 220, allowed);
  const closingLine = optionalText(data.closingLine, 300, allowed);

  return {
    headline,
    narrative: acts.map((act) => act.text).join('\n\n'),
    highlights: awards
      .filter((award) => award.line.length > 0)
      .slice(0, 3)
      .map((award) => `${award.label}: ${award.line}`),
    closingLine,
    version: 6,
    kind: 'year',
    standfirst,
    acts,
    awards,
    numbers,
    mood: toMood(data.mood),
    voice,
  };
};

// ── Mes tranquilo ──────────────────────────────────────────────────────────

export const parseQuietResponse = (raw: string, sheet: RecapFactSheet): RecapPayload | null => {
  const parsed = z.object({ line: z.string() }).safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const line = clean(parsed.data.line, 260);
  if (line.length === 0 || !usesOnlyKnownNumbers(line, allowedNumbers(sheet))) return null;
  return {
    // Un lector v5 (TV, versiones viejas) ve una frase con sentido, no un
    // panel vacío.
    headline: line,
    narrative: line,
    highlights: [],
    closingLine: '',
    version: 6,
    kind: 'quiet',
    line,
  };
};
