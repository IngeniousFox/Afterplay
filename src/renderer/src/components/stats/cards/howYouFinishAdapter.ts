import {
  dropRates,
  finishByLength,
  finishByOriginAndPrice,
  hangover,
  hltbRatio,
  hookCurve,
  pace,
  pauseFlow,
  replays,
  returns,
  survivalCurve,
  type DropRates,
  type FinishByLength,
  type FinishByOriginAndPrice,
  type Hangover,
  type HltbRatio,
  type HookCurve,
  type InsightPlaythrough,
  type InsightPrecision,
  type InsightSession,
  type InsightSpend,
  type Ms,
  type Pace,
  type PauseFlow,
  type Replays,
  type Returns,
  type SurvivalCurve,
} from '../../../../../shared/domain/insights';
import {
  libraryGamesOf,
  measuredHoursOf,
  playthroughHoursOf,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
  type StatsStateEventFact,
} from '../../../../../shared/domain/statsInsights';

// ADAPTADOR DEL CAPÍTULO «HOW YOU FINISH» (You, capítulo 5): del DTO de
// `stats:getInsights` (y de las sesiones medidas, que el DTO no trae una a una)
// a las entradas de los cálculos de `shared/domain/insights`. Puro: sin React
// ni IPC, para probarlo con datos sintéticos.
//
// Reglas que aplica aquí (las demás las aplican los cálculos):
// - Solo juegos de la BIBLIOTECA (los del Plan no tienen partidas).
// - Horas de una partida = medidas + importadas + manuales (`playthroughHoursOf`):
//   los cálculos de este capítulo solo usan el TOTAL de una partida (avance
//   frente a HLTB, ritmo de un tramo), nunca lo reparten en el tiempo.
// - Fechas normalizadas a la convención de `insights/types.ts`: un evento «de
//   día» llega como la medianoche local de ese día; «de mes», como el día 1;
//   «de año», como el 1 de enero. `unknown` pasa tal cual (los cálculos lo
//   descartan de las duraciones).
// - Compras: solo `purchase` y solo en la moneda mayoritaria de la biblioteca
//   (no se convierte). Una compra sin partida se ata a la primera partida del
//   juego: C10 suma las compras de TODO el juego, así que no se pierde.
// - Sesiones: solo MEDIDAS y cerradas (`isManual` = `legacy_manual` fuera).

/** Lo mínimo de una sesión que necesita el adaptador (`SessionWithGame` lo cumple). */
export type FinishSessionInput = {
  id: string;
  gameId: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  isManual: boolean;
  deviceId?: string | null;
};

/** Título y portada de un juego, para el desglose. */
export type FinishGameRef = { gameId: string; title: string; coverUrl: string | null };

export const normalizeEventAt = (at: number, precision: InsightPrecision): Ms => {
  if (precision === 'datetime' || precision === 'unknown') return at;
  const d = new Date(at);
  if (precision === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (precision === 'month') return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return new Date(d.getFullYear(), 0, 1).getTime();
};

const toEvents = (events: readonly StatsStateEventFact[]): InsightPlaythrough['events'] =>
  events.map((event) => ({
    type: event.type,
    at: normalizeEventAt(event.at, event.precision),
    precision: event.precision,
  }));

/** La moneda con más compras de la biblioteca (`EUR` si no hay ninguna). */
export const dominantCurrencyOf = (games: readonly StatsGameFacts[]): string => {
  const counts = new Map<string, number>();
  for (const game of games)
    for (const spend of game.spend)
      if (spend.type === 'purchase')
        counts.set(spend.currency, (counts.get(spend.currency) ?? 0) + 1);
  let best = 'EUR';
  let bestCount = 0;
  for (const [currency, count] of counts)
    if (count > bestCount || (count === bestCount && currency < best)) {
      best = currency;
      bestCount = count;
    }
  return best;
};

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value);

const toPlaythrough = (
  game: StatsGameFacts,
  playthrough: StatsPlaythroughFact,
  spend: InsightSpend[],
): InsightPlaythrough => ({
  playthroughId: playthrough.id,
  gameId: game.gameId,
  title: game.title,
  genres: game.genres,
  steamTags: game.steamTags,
  hltbMain: game.hltb.main,
  hltbMainExtras: game.hltb.mainExtras,
  hltbCompletionist: game.hltb.completionist,
  ratingCritics: game.ratings.critics,
  ratingUsers: game.ratings.users,
  steamPositive: game.ratings.steamPositive,
  steamNegative: game.ratings.steamNegative,
  releaseDate: game.releaseDate,
  igdbCollections: game.collections.map((collection) => collection.name),
  developer: game.developer,
  origin: blankToNull(playthrough.origin),
  playedPlatform: blankToNull(playthrough.platform),
  rating: playthrough.rating,
  hours: playthroughHoursOf(playthrough),
  measuredHours: measuredHoursOf(playthrough),
  endless: game.endless,
  events: toEvents(playthrough.events),
  spend,
});

/** Todas las partidas de la biblioteca como entradas de los cálculos. */
export const finishPlaythroughsOf = (insights: StatsInsights): InsightPlaythrough[] => {
  const games = libraryGamesOf(insights);
  const currency = dominantCurrencyOf(games);
  const out: InsightPlaythrough[] = [];
  for (const game of games) {
    const purchases = game.spend.filter(
      (spend) => spend.type === 'purchase' && spend.currency === currency && spend.amount > 0,
    );
    const ids = new Set(game.playthroughs.map((playthrough) => playthrough.id));
    game.playthroughs.forEach((playthrough, index) => {
      const spend = purchases
        .filter(
          (purchase) =>
            purchase.playthroughId === playthrough.id ||
            // Sin partida (o con una que ya no está): a la primera del juego.
            (index === 0 && (purchase.playthroughId === null || !ids.has(purchase.playthroughId))),
        )
        .map((purchase) => ({ amount: purchase.amount, at: purchase.at }));
      out.push(toPlaythrough(game, playthrough, spend));
    });
  }
  return out;
};

/** Sesiones medidas y cerradas como `InsightSession`. */
export const finishSessionsOf = (sessions: readonly FinishSessionInput[]): InsightSession[] =>
  sessions
    .filter(
      (session) =>
        !session.isManual &&
        session.endedAt !== null &&
        session.durationSec !== null &&
        session.durationSec > 0,
    )
    .map((session) => ({
      sessionId: session.id,
      gameId: session.gameId,
      startedAt: session.startedAt.getTime(),
      durationSec: session.durationSec!,
      deviceId: session.deviceId ?? null,
    }));

/**
 * Desde cuándo hay que pedir sesiones: el primer arranque medido de toda la
 * biblioteca (null si no hay ninguno, y entonces no se pide nada).
 */
export const firstMeasuredAtOf = (insights: StatsInsights): number | null => {
  let first: number | null = null;
  for (const game of libraryGamesOf(insights))
    for (const playthrough of game.playthroughs)
      if (
        playthrough.firstMeasuredAt !== null &&
        (first === null || playthrough.firstMeasuredAt < first)
      )
        first = playthrough.firstMeasuredAt;
  return first;
};

/** Títulos y portadas por juego. */
export const gameRefsOf = (insights: StatsInsights): Map<string, FinishGameRef> =>
  new Map(
    insights.games.map((game) => [
      game.gameId,
      { gameId: game.gameId, title: game.title, coverUrl: game.coverUrl },
    ]),
  );

export type HowYouFinishModel = {
  playthroughs: InsightPlaythrough[];
  games: Map<string, FinishGameRef>;
  /** Primer día con sesión medida (ms), para la cobertura; null sin sesiones. */
  measuredSince: number | null;
  currency: string;
  c7: FinishByLength;
  c1: SurvivalCurve;
  c10: FinishByOriginAndPrice;
  c3: HltbRatio;
  c2: Pace;
  c9: Hangover;
  a7: HookCurve;
  a4: Returns;
  c4: DropRates;
  c5: PauseFlow;
  c6: Replays;
};

/** Todos los cálculos del capítulo de una vez (la pestaña You usa todo el historial). */
export const howYouFinishModel = (
  insights: StatsInsights,
  sessions: readonly FinishSessionInput[],
  now: Ms,
): HowYouFinishModel => {
  const playthroughs = finishPlaythroughsOf(insights);
  const measured = finishSessionsOf(sessions);
  let measuredSince: number | null = null;
  for (const session of measured)
    if (measuredSince === null || session.startedAt < measuredSince)
      measuredSince = session.startedAt;
  return {
    playthroughs,
    games: gameRefsOf(insights),
    measuredSince,
    currency: dominantCurrencyOf(libraryGamesOf(insights)),
    c7: finishByLength(playthroughs),
    c1: survivalCurve(playthroughs),
    c10: finishByOriginAndPrice(playthroughs),
    c3: hltbRatio(playthroughs),
    c2: pace(playthroughs),
    c9: hangover(playthroughs),
    a7: hookCurve(measured, now),
    a4: returns(measured, now),
    c4: dropRates(playthroughs),
    c5: pauseFlow(playthroughs, now),
    c6: replays(playthroughs),
  };
};

// ── ¿Tiene la tarjeta algo que enseñar? ──────────────────────────────────
// Más estricto que `sample.enough` cuando la frase necesita algo más (dos
// tramos con muestra, un abandono…). El capítulo lo usa para maquetar: las
// tarjetas listas van en parejas y las de una línea, a lo ancho.

export const c7Ready = (f: FinishByLength): boolean =>
  f.sample.enough && f.bands.filter((band) => band.enough).length >= 2;

export const c1Ready = (c: SurvivalCurve): boolean =>
  c.sample.enough && c.medianDropProgress !== null;

export const c10Ready = (f: FinishByOriginAndPrice): boolean =>
  f.sample.enough &&
  (f.byPrice.filter((band) => band.enough).length >= 2 ||
    f.byOrigin.filter((group) => group.enough).length >= 2);

export const c3Ready = (h: HltbRatio): boolean => h.sample.enough && h.medianRatio !== null;

export const c2Ready = (p: Pace): boolean => p.sample.enough;

export const c9Ready = (h: Hangover): boolean => h.sample.enough && h.medianDays !== null;

export const a7Ready = (h: HookCurve): boolean => h.sample.enough;

/** El punto de la curva de regresos que cita la frase (el último con dato hasta 30 días). */
export const a4Point = (r: Returns): Returns['curve'][number] | null =>
  [...r.curve].reverse().find((point) => point.days <= 30 && point.rate !== null) ?? null;

export const a4Ready = (r: Returns): boolean => r.sample.enough && a4Point(r) !== null;

export const c4Ready = (d: DropRates): boolean => d.sample.enough && d.groups.length > 0;

export const c5Ready = (p: PauseFlow): boolean => p.sample.enough;

export const c6Ready = (r: Replays): boolean => r.sample.enough && r.home !== null;
