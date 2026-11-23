// La forma del JSON que guarda cada fila de generated_memories (AFTERPLAY-
// LOOP.md §3.1) — lo ÚNICO que la IA produce. Vive en su propio módulo (y no
// en shared/types.ts) porque el esquema de la DB lo necesita para tipar la
// columna payload, y schema.ts no puede importar de shared/types (sería un
// ciclo: types reexporta el esquema).
//
// DOS GENERACIONES CONVIVEN EN LA MISMA COLUMNA, y las dos se leen siempre:
//   · v5 (los 119 recaps escritos hasta noviembre de 2026): titular, relato en
//     una cadena, hasta 3 apuntes y una frase de cierre. Nada más.
//   · v6 (prompt v6, Journey rehecho): la MISMA base v5 rellenada (para que
//     TV, Home, y cualquier cliente que solo conozca v5 sigan pintando algo
//     correcto sin cambiar una línea) más las piezas nuevas en campos
//     opcionales, marcadas con `version: 6` y su `kind`.
// Un recap v5 nunca se convierte ni se "arregla" al leerlo: se pinta con lo
// que tiene y queda marcado como "se puede reescribir" (ver isRecapV6).

export type RecapPayloadV5 = {
  // El titular del periodo — corto, va junto al número del mes/año.
  headline: string;
  // La historia en sí: unas pocas frases en segunda persona. En v6 son los
  // párrafos unidos por una línea en blanco (ver RecapV6Fields.paragraphs).
  narrative: string;
  // 0-3 apuntes sueltos que merecen quedarse (récords, regresos, remates).
  // En v6: las viñetas ("Título: texto") o los premios del año.
  highlights: string[];
  // Una frase tranquila de cierre.
  closingLine: string;
};

// El estado de ánimo del periodo, de una lista CERRADA: tematiza la página
// (acento y textura). El modelo elige; si devuelve otra cosa, no hay mood.
export const RECAP_MOODS = [
  'triumphant',
  'cozy',
  'restless',
  'grinding',
  'wandering',
  'quiet',
] as const;
export type RecapMood = (typeof RECAP_MOODS)[number];

// Las tres voces del narrador (J8). Solo cambian un bloque del system prompt.
export const RECAP_VOICES = ['friend', 'chronicler', 'deadpan'] as const;
export type RecapVoice = (typeof RECAP_VOICES)[number];

// Una cifra que pinta la APP (nunca el texto del modelo): sale del hecho
// citado tal cual se calculó al generar.
export type RecapNumber = { factId: string; value: string; label: string };

export type RecapVignette = { gameId: string; title: string; text: string };

export type RecapMoment = { factId: string; text: string };

export type RecapAct = { title: string; text: string };

// Un premio del año: el ganador, la cifra y la etiqueta los elige la app; la
// IA solo pone `line` (puede quedar vacía si su línea no validó).
export type RecapAward = {
  id: string;
  label: string;
  gameId: string | null;
  subject: string;
  value: string;
  line: string;
};

type RecapV6Common = {
  version: 6;
  standfirst: string;
  mood: RecapMood | null;
  voice: RecapVoice;
};

export type RecapMonthV6 = RecapV6Common & {
  kind: 'month';
  paragraphs: string[];
  vignettes: RecapVignette[];
  moment: RecapMoment | null;
  numbers: RecapNumber[];
};

export type RecapYearV6 = RecapV6Common & {
  kind: 'year';
  acts: RecapAct[];
  awards: RecapAward[];
  numbers: RecapNumber[];
};

// Un mes tranquilo (J3): actividad sin capítulo narrable (solo logros o una
// compra). Una o dos frases escritas con Haiku; headline/narrative v5 llevan
// lo mismo para que un lector v5 no pinte un panel vacío.
export type RecapQuietV6 = {
  version: 6;
  kind: 'quiet';
  line: string;
};

export type RecapV6Fields = RecapMonthV6 | RecapYearV6 | RecapQuietV6;

// La columna: siempre la base v5 y, en v6, los campos extra.
export type RecapPayload = RecapPayloadV5 &
  ({ version?: undefined; kind?: undefined } | RecapMonthV6 | RecapYearV6 | RecapQuietV6);

export const isRecapV6 = (payload: RecapPayload): payload is RecapPayloadV5 & RecapV6Fields =>
  payload.version === 6;

export const isQuietRecap = (payload: RecapPayload): payload is RecapPayloadV5 & RecapQuietV6 =>
  payload.version === 6 && payload.kind === 'quiet';

// Los párrafos de cualquier generación: v6 los trae; v5 es un bloque.
export const recapParagraphs = (payload: RecapPayload): string[] => {
  if (payload.version === 6 && payload.kind === 'month') return payload.paragraphs;
  if (payload.version === 6 && payload.kind === 'year') {
    return payload.acts.map((act) => act.text);
  }
  return payload.narrative
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
};
