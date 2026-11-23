import { byDesc, mean, sentence, stdDev, type DhSentence } from './core';

// TITULARES: de varias métricas de un periodo y su historia, cuáles son las
// más raras y cómo se dicen. Determinista y sin IA: puntuación z frente a la
// historia propia, un empujón si es récord, y una plantilla por dirección.

export const HEADLINE_MIN_HISTORY = 3;
export const HEADLINE_MIN_SCORE = 1;
export const HEADLINE_LIMIT = 3;
// Un récord suma esto a la puntuación: batir tu máximo siempre es noticia.
export const HEADLINE_RECORD_BONUS = 0.5;
// Tope de |z|: con historias cortas una desviación casi nula dispara la z.
export const HEADLINE_MAX_Z = 5;

// Huecos disponibles en las plantillas: {value}, {mean}, {diff} (|valor −
// media| formateado), {label} y los `extra` de la métrica.
export interface HeadlineTemplates {
  high: string;
  low: string;
  recordHigh?: string;
  recordLow?: string;
}

export interface HeadlineMetric {
  key: string;
  label: string;
  value: number;
  // Valores de los periodos anteriores comparables (sin el actual).
  history: readonly number[];
  format: (value: number) => string;
  templates: HeadlineTemplates;
  // Multiplica la puntuación (1 por defecto): baja el peso de métricas ruidosas.
  weight?: number;
  extra?: Record<string, string>;
  ids?: readonly string[];
}

export interface Headline {
  key: string;
  label: string;
  value: number;
  mean: number;
  z: number;
  score: number;
  direction: 'high' | 'low';
  record: boolean;
  historySize: number;
  ids: readonly string[];
  sentence: DhSentence;
}

export interface HeadlineOptions {
  limit?: number;
  minHistory?: number;
  minScore?: number;
}

// Puntúa una métrica; null si no tiene historia suficiente o no se mueve.
export const scoreHeadline = (
  metric: HeadlineMetric,
  minHistory = HEADLINE_MIN_HISTORY,
): Headline | null => {
  const history = metric.history.filter((value) => Number.isFinite(value));
  if (history.length < minHistory || !Number.isFinite(metric.value)) return null;
  const avg = mean(history) ?? 0;
  const deviation = stdDev(history) ?? 0;
  const delta = metric.value - avg;
  if (delta === 0) return null;
  const rawZ = deviation > 0 ? delta / deviation : Math.sign(delta) * HEADLINE_MAX_Z;
  const z = Math.max(-HEADLINE_MAX_Z, Math.min(HEADLINE_MAX_Z, rawZ));
  const direction = delta > 0 ? 'high' : 'low';
  const record =
    direction === 'high'
      ? metric.value > Math.max(...history)
      : metric.value < Math.min(...history);
  const score = (Math.abs(z) + (record ? HEADLINE_RECORD_BONUS : 0)) * (metric.weight ?? 1);
  const template =
    direction === 'high'
      ? (record && metric.templates.recordHigh) || metric.templates.high
      : (record && metric.templates.recordLow) || metric.templates.low;
  return {
    key: metric.key,
    label: metric.label,
    value: metric.value,
    mean: avg,
    z,
    score,
    direction,
    record,
    historySize: history.length,
    ids: metric.ids ?? [],
    sentence: sentence(template, {
      ...metric.extra,
      label: metric.label,
      value: metric.format(metric.value),
      mean: metric.format(avg),
      diff: metric.format(Math.abs(delta)),
    }),
  };
};

// Las métricas más llamativas, de más a menos rara.
export const pickHeadlines = (
  metrics: readonly HeadlineMetric[],
  options: HeadlineOptions = {},
): Headline[] => {
  const minScore = options.minScore ?? HEADLINE_MIN_SCORE;
  return metrics
    .map((metric) => scoreHeadline(metric, options.minHistory))
    .filter((headline): headline is Headline => headline !== null && headline.score >= minScore)
    .sort(
      byDesc<Headline>(
        (headline) => headline.score,
        (headline) => headline.key,
      ),
    )
    .slice(0, options.limit ?? HEADLINE_LIMIT);
};
