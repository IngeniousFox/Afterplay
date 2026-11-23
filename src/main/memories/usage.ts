// COSTE DE LOS RECAPS: tokens reales de esta sesión o, si aún no hubo
// llamadas, una estimación documentada. Lo usa la vista de reescritura de
// Ajustes para enseñar el coste ANTES de pulsar nada.
//
// Precios por millón de tokens (tarifa de la API de Anthropic, noviembre de
// 2026): Sonnet 5.5 $2 entrada / $10 salida, lecturas de caché $0,10 y
// escrituras de caché a 1,25× la entrada; Haiku 5.5 $0,10 / $0,50.
//
// Estimación por defecto (sin llamadas en la sesión), medida sobre los
// prompts v6 que arma este código con los datos reales del usuario:
//   · mes:   ~1.600 tokens de system + ~1.200 de hechos ≈ 2.800 de entrada, y
//            ~700 de JSON + ~1.500 de pensamiento (esfuerzo 'medium') ≈ 2.200
//            de salida → 2.800 × $2/M + 2.200 × $10/M ≈ $0,028.
//   · año:   ~1.500 + ~2.500 ≈ 4.000 de entrada y ~3.200 de salida ≈ $0,040.
//   · tranquilo (Haiku, esfuerzo 'low'): ~500 de entrada y ~200 de salida
//            ≈ $0,0002.
// El pensamiento es lo que más pesa y varía de un mes a otro: por eso, en
// cuanto hay llamadas de verdad, manda la media medida.

export type RecapCallKind = 'month' | 'year' | 'quiet';

export type RecapUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

const SONNET: Price = { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 };
const HAIKU: Price = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };

export const PRICE_BY_KIND: Record<RecapCallKind, Price> = {
  month: SONNET,
  year: SONNET,
  quiet: HAIKU,
};

export const ESTIMATED_TOKENS: Record<RecapCallKind, { input: number; output: number }> = {
  month: { input: 2_800, output: 2_200 },
  year: { input: 4_000, output: 3_200 },
  quiet: { input: 500, output: 200 },
};

export const costOfUsage = (kind: RecapCallKind, usage: RecapUsage): number => {
  const price = PRICE_BY_KIND[kind];
  return (
    (usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite) /
    1_000_000
  );
};

const log: Record<RecapCallKind, { calls: number; usd: number }> = {
  month: { calls: 0, usd: 0 },
  year: { calls: 0, usd: 0 },
  quiet: { calls: 0, usd: 0 },
};

export const recordRecapUsage = (
  kind: RecapCallKind,
  usage: RecapUsage | null | undefined,
): void => {
  if (!usage) return;
  log[kind].calls += 1;
  log[kind].usd += costOfUsage(kind, usage);
};

export type RecapCostEstimate = {
  usd: number;
  source: 'measured' | 'estimated';
  samples: number;
};

export const estimateRecapCost = (kind: RecapCallKind): RecapCostEstimate => {
  const entry = log[kind];
  if (entry.calls > 0) {
    return { usd: entry.usd / entry.calls, source: 'measured', samples: entry.calls };
  }
  const tokens = ESTIMATED_TOKENS[kind];
  return {
    usd: costOfUsage(kind, { input_tokens: tokens.input, output_tokens: tokens.output }),
    source: 'estimated',
    samples: 0,
  };
};

// Solo para tests.
export const resetRecapUsage = (): void => {
  for (const kind of Object.keys(log) as RecapCallKind[]) log[kind] = { calls: 0, usd: 0 };
};
