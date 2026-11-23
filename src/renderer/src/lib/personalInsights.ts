import {
  consistency,
  dropRates,
  finishByLength,
  finishChances,
  hltbRatio,
  outcomeOf,
  returns,
  sagas,
  startOfLocalDay,
  yearOf,
  type DropRates,
  type FinishByLength,
  type FinishChances,
  type HltbRatio,
  type InsightPlaythrough,
  type InsightSession,
  type LengthBand,
  type Ms,
  type Sagas,
} from '../../../shared/domain/insights';
import { dayKeyOf, fmtMoney, timedSessions } from '../../../shared/domain/insights/dh/core';
import { purchaseValue, type D1Result } from '../../../shared/domain/insights/dh/money';
import { H2_MIN_SESSIONS, recordLine } from '../../../shared/domain/insights/dh/records';
import type { DhSession } from '../../../shared/domain/insights/dh/types';
import { libraryGamesOf, type StatsInsights } from '../../../shared/domain/statsInsights';
import {
  c3Ready,
  c7Ready,
  dominantCurrencyOf,
  finishPlaythroughsOf,
  finishSessionsOf,
  type FinishSessionInput,
} from '../components/stats/cards/howYouFinishAdapter';
import { libraryOf } from '../components/stats/cards/whatDrawsYouAdapter';
import { toDhPlaythroughs, toDhPurchases } from '../components/stats/cards/whatItCostsAdapter';
import type { HeadlineCandidate, HeadlineText } from '../components/stats/kit/headlineScore';

// LOS DATOS DE STATS FUERA DE STATS (fase 4): unas pocas frases sobre ti que
// asoman en la ficha de un juego, en el aviso de sesión cerrada, en Home y en
// el Plan. Puro: del DTO de `stats:getInsights` (y de las sesiones sueltas
// que ya pide Stats) a frases de plantilla, sin React ni IPC.
//
// Reglas (las de la obra, stats-plan.md):
//   · Cada frase sale SOLO con la muestra mínima del cálculo de Stats que la
//     respalda; sin ella, no hay frase (ni un cero ni un «faltan datos»).
//   · Los `endless` no entran en tasas ni estimaciones de terminar.
//   · Lo medido (sesiones) no se mezcla con lo registrado: el aviso de sesión
//     solo mira sesiones medidas; el resto, horas totales de partida.
//   · Nada de IA: plantillas deterministas. Home rota por FECHA, no al azar.

/**
 * El capítulo de Stats al que lleva una frase (`#stats-<id>`) y su pestaña;
 * sin capítulo, la cabecera de la pestaña (los titulares del año viven en el
 * hero de Overview).
 */
export type StatsChapterLink = {
  tab: 'overview' | 'you';
  chapter: 'how-you-finish' | 'what-draws-you' | 'what-it-costs' | 'when-you-played' | null;
};

export type PersonalLine = {
  /** Estable: sale en `data-for-you-line` (e2e). */
  id: string;
  text: HeadlineText;
  link: StatsChapterLink;
  /** Explicación corta (tooltip): de dónde sale la cifra. */
  detail: string;
};

const FINISH: StatsChapterLink = { tab: 'you', chapter: 'how-you-finish' };
const DRAWS: StatsChapterLink = { tab: 'you', chapter: 'what-draws-you' };
const COSTS: StatsChapterLink = { tab: 'you', chapter: 'what-it-costs' };
const WHEN: StatsChapterLink = { tab: 'overview', chapter: 'when-you-played' };
const OVERVIEW: StatsChapterLink = { tab: 'overview', chapter: null };

/** La URL de la pestaña (el capítulo se busca después, por su id). */
export const statsHrefOf = (link: StatsChapterLink): string =>
  link.tab === 'you' ? '/stats?tab=you' : '/stats';

// ── Formato ────────────────────────────────────────────────────────────────

/** «37h»; por debajo de 2 h, con minutos («1h 30m»). */
export const roundHours = (hours: number): string => {
  if (hours >= 2) return `${Math.round(hours)}h`;
  const minutes = Math.max(1, Math.round(hours * 60));
  const whole = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (whole === 0) return `${rest}m`;
  return rest ? `${whole}h ${rest}m` : `${whole}h`;
};

/** «7 in 10», sin bajar de 1 ni pasar de 10 para lo que no es 0 ni 1. */
export const inTen = (share: number): string => {
  const raw = Math.round(share * 10);
  const value = share > 0 && share < 1 ? Math.min(9, Math.max(1, raw)) : raw;
  return `${value} in 10`;
};

const ratioLabel = (ratio: number): string => `${(Math.round(ratio * 10) / 10).toFixed(1)}×`;

const lowerBand = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

// ── El modelo (todo lo que comparten las frases) ──────────────────────────

export type PersonalModel = {
  playthroughs: InsightPlaythrough[];
  ratio: HltbRatio;
  lengths: FinishByLength;
  drops: DropRates;
  chances: FinishChances;
  sagas: Sagas;
  value: D1Result;
  currency: string;
};

export const personalModel = (
  insights: StatsInsights,
  sessions: readonly FinishSessionInput[],
  now: Ms,
): PersonalModel => {
  const playthroughs = finishPlaythroughsOf(insights);
  const measured = finishSessionsOf(sessions);
  const currency = dominantCurrencyOf(libraryGamesOf(insights));
  return {
    playthroughs,
    ratio: hltbRatio(playthroughs),
    lengths: finishByLength(playthroughs),
    drops: dropRates(playthroughs),
    chances: finishChances(playthroughs, measured, returns(measured, now), now),
    sagas: sagas(playthroughs, libraryOf(insights)),
    value: purchaseValue(toDhPurchases(insights), toDhPlaythroughs(insights), { currency }),
    currency,
  };
};

// ── Tu tiempo estimado (C3) ───────────────────────────────────────────────

export type PersonalEstimate = {
  hours: number;
  ratio: number;
  /** El género cuyo ratio se usó, o null si es tu ratio general. */
  genre: string | null;
};

/**
 * Tu ratio frente a HLTB para unos géneros: el del primer género del juego
 * con muestra propia (C3, `C3_MIN_PER_GENRE`) y, si no, tu mediana general
 * (con la muestra de C3). La misma regla que la previsión del Plan (H3).
 */
export const ratioForGenres = (
  ratio: HltbRatio,
  genres: readonly string[],
): { ratio: number; genre: string | null } | null => {
  if (!c3Ready(ratio)) return null;
  for (const genre of genres) {
    const match = ratio.genres.find((item) => item.genre === genre);
    if (match && match.medianRatio > 0) return { ratio: match.medianRatio, genre };
  }
  return ratio.medianRatio !== null && ratio.medianRatio > 0
    ? { ratio: ratio.medianRatio, genre: null }
    : null;
};

export const estimateFor = (
  ratio: HltbRatio,
  genres: readonly string[],
  hltbMain: number | null,
): PersonalEstimate | null => {
  if (hltbMain === null || !(hltbMain > 0)) return null;
  const match = ratioForGenres(ratio, genres);
  return match ? { hours: hltbMain * match.ratio, ratio: match.ratio, genre: match.genre } : null;
};

const paceDetail = (estimate: PersonalEstimate, hltbMain: number): string =>
  `HowLongToBeat main story ${roundHours(hltbMain)} × your ${ratioLabel(estimate.ratio)} pace${
    estimate.genre ? ` in ${estimate.genre}` : ''
  } (median of your finished games).`;

/** El tramo de duración (C7) de un juego, si tiene muestra. */
export const lengthBandFor = (
  lengths: FinishByLength,
  hltbMain: number | null,
): LengthBand | null => {
  if (hltbMain === null || !(hltbMain > 0) || !c7Ready(lengths)) return null;
  const band = lengths.bands.find((item) => hltbMain >= item.from && hltbMain < item.to);
  return band && band.enough ? band : null;
};

// ── 1. La ficha del juego: «For you» ──────────────────────────────────────

export const FOR_YOU_MAX_LINES = 4;

/** Las 2 a 4 frases de «For you» de un juego. Menos de dos: no hay bloque. */
export const gameForYouLines = (model: PersonalModel, gameId: string): PersonalLine[] => {
  const own = model.playthroughs.filter((pt) => pt.gameId === gameId);
  const first = own[0];
  if (!first) return [];
  const latest = own[own.length - 1]!;
  const outcome = outcomeOf(latest);
  const lines: PersonalLine[] = [];

  // C8: la probabilidad de terminarlo, si lo estás jugando.
  const chance = model.chances.items.find(
    (item) => item.gameId === gameId && item.verdict !== 'unknown' && item.chance !== null,
  );
  if (chance && chance.chance !== null && chance.progress !== null) {
    const idle =
      chance.returnRate !== null && chance.idleDays !== null
        ? ` and ${Math.floor(chance.idleDays)} days away`
        : '';
    lines.push({
      id: 'finish-chance',
      text: {
        before: `At ${Math.round(chance.progress)}% of the story${idle}, you finish `,
        emphasis: chance.chance >= 0.95 ? 'almost every' : inTen(chance.chance),
        after: chance.chance >= 0.95 ? ' game like this.' : ' games like this.',
      },
      link: FINISH,
      detail: `Of your ${chance.similar} finished or dropped games that got this far, how many you finished${
        chance.returnRate !== null ? ', times how often you come back after a break this long' : ''
      }.`,
    });
  }

  // C3: tu tiempo, si no está terminado.
  if (!first.endless && outcome !== 'completed') {
    const estimate = estimateFor(model.ratio, first.genres, first.hltbMain);
    if (estimate && first.hltbMain !== null) {
      const left = estimate.hours - latest.hours;
      lines.push({
        id: 'estimate',
        text: {
          before: 'About ',
          emphasis: roundHours(estimate.hours),
          after:
            latest.hours > 0 && left >= 1
              ? ` for you, so roughly ${roundHours(left)} to go.`
              : ` for you, at your ${ratioLabel(estimate.ratio)} pace${
                  estimate.genre ? ` in ${estimate.genre}` : ''
                }.`,
        },
        link: FINISH,
        detail: paceDetail(estimate, first.hltbMain),
      });
    }
  }

  // C4 / C7: de este tipo, cuántos terminas.
  if (!first.endless && model.drops.sample.enough) {
    const group = model.drops.groups
      .filter((item) => item.dimension === 'genre' && first.genres.includes(item.key))
      .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key))[0];
    const band = group ? null : lengthBandFor(model.lengths, first.hltbMain);
    if (group) {
      lines.push({
        id: 'finish-rate',
        text: {
          before: `Of the ${group.key} games you've closed, you finished `,
          emphasis: inTen(group.finishRate),
          after: '.',
        },
        link: FINISH,
        detail: `${group.completed} finished and ${group.dropped} dropped. Endless games and games still in progress don't count.`,
      });
    } else if (band) {
      lines.push({
        id: 'finish-rate',
        text: {
          before: `Of the games ${lowerBand(band.label)} long you've closed, you finished `,
          emphasis: inTen(band.finishRate),
          after: '.',
        },
        link: FINISH,
        detail: `By HowLongToBeat main story. ${band.completed} finished and ${band.dropped} dropped.`,
      });
    }
  }

  // B4: dónde cae en su saga.
  const saga = model.sagas.sagas.find((item) => item.gameIds.includes(gameId));
  if (saga) {
    const position = saga.entries.findIndex((entry) => entry.gameId === gameId) + 1;
    const finished =
      saga.completed === 0
        ? " You haven't finished one yet."
        : ` You've finished ${saga.completed}.`;
    lines.push({
      id: 'saga',
      text: {
        before: '',
        emphasis: `${position} of ${saga.entries.length}`,
        after: ` in the ${saga.collection} games you own, by release.${finished}`,
      },
      link: DRAWS,
      detail: 'Series from IGDB collections; only the games in your library count.',
    });
  }

  // D1: €/h de su compra frente a tu mediana.
  const point = model.value.points.find((item) => item.gameId === gameId);
  if (model.value.enough && point && model.value.medianCostPerHour !== null) {
    const median = model.value.medianCostPerHour;
    const versus =
      Math.abs(point.costPerHour - median) < median * 0.1
        ? `, about your median of ${fmtMoney(median, model.currency)}.`
        : point.costPerHour < median
          ? `, better than your median of ${fmtMoney(median, model.currency)}.`
          : `, above your median of ${fmtMoney(median, model.currency)}.`;
    lines.push({
      id: 'cost-per-hour',
      text: {
        before: 'It has cost you ',
        emphasis: `${fmtMoney(point.costPerHour, model.currency)} an hour`,
        after: versus,
      },
      link: COSTS,
      detail: `What you spent on it (${fmtMoney(point.spend, model.currency)}) over all its hours, measured and logged.`,
    });
  }

  return lines.length >= 2 ? lines.slice(0, FOR_YOU_MAX_LINES) : [];
};

// ── 4. El Plan: tu tiempo y tu tasa por duración ──────────────────────────

export type PlanForYou = {
  estimate: PersonalEstimate;
  /** «About 37h for you». */
  label: string;
  /** Explicación del cálculo (tooltip). */
  detail: string;
  /** «You finish 2 in 10 games over 50 h long», si el tramo tiene muestra. */
  finish: HeadlineText | null;
  finishLine: string | null;
};

/** Para cada juego del Plan con HLTB, tu tiempo estimado (y tu tasa en su tramo). */
export const planForYou = (
  insights: StatsInsights,
  model: Pick<PersonalModel, 'ratio' | 'lengths'>,
): Map<string, PlanForYou> => {
  const out = new Map<string, PlanForYou>();
  for (const game of insights.games) {
    if (!game.planned || game.endless || game.hltb.main === null) continue;
    const estimate = estimateFor(model.ratio, game.genres, game.hltb.main);
    if (!estimate) continue;
    const band = lengthBandFor(model.lengths, game.hltb.main);
    const finish: HeadlineText | null = band
      ? {
          before: 'You finish ',
          emphasis: inTen(band.finishRate),
          after: ` games ${lowerBand(band.label)} long.`,
        }
      : null;
    out.set(game.gameId, {
      estimate,
      label: `About ${roundHours(estimate.hours)} for you`,
      detail: paceDetail(estimate, game.hltb.main),
      finish,
      finishLine: finish ? `${finish.before}${finish.emphasis}${finish.after}` : null,
    });
  }
  return out;
};

// ── 2. El aviso de sesión cerrada: ¿es notable? ───────────────────────────

export type NotableSession = {
  kind: 'longest-ever' | 'biggest-day' | 'longest-of-year' | 'streak';
  text: string;
};

export const STREAK_MIN_DAYS = 3;

const isLastStepOf = (steps: readonly { sessionIds: string[] }[], sessionId: string): boolean => {
  const last = steps[steps.length - 1];
  return steps.length >= 2 && last !== undefined && last.sessionIds.includes(sessionId);
};

/** Racha (días activos seguidos, dentro del mismo año) que acaba en `day`. */
const runEndingOn = (activeDays: ReadonlySet<Ms>, day: Ms): number => {
  let run = 0;
  let cursor = day;
  const year = yearOf(day);
  while (activeDays.has(cursor) && yearOf(cursor) === year) {
    run += 1;
    const d = new Date(cursor);
    cursor = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
  }
  return run;
};

/**
 * UNA línea opcional para el aviso de «acabas de cerrar X» cuando la sesión
 * es notable, con sesiones MEDIDAS y cerradas solamente. Por orden: tu sesión
 * más larga de siempre (H2), tu día más grande (H2), tu sesión más larga del
 * año, o una racha de días activos nueva (A5). Cada una con la muestra de su
 * tarjeta de Stats (H2: 10 sesiones; A5: 10 días activos).
 */
export const notableSession = (
  sessions: readonly DhSession[],
  sessionId: string,
  now: Ms,
): NotableSession | null => {
  const timed = timedSessions(sessions);
  const me = timed.find((session) => session.id === sessionId);
  if (!me || timed.length < H2_MIN_SESSIONS) return null;

  const records = recordLine(timed);
  if (isLastStepOf(records.longestSession, sessionId))
    return { kind: 'longest-ever', text: 'Your longest session ever.' };

  const dayKey = dayKeyOf(me.startedAt);
  const lastDay = records.biggestDay[records.biggestDay.length - 1];
  if (
    records.biggestDay.length >= 2 &&
    lastDay !== undefined &&
    lastDay.dayKey === dayKey &&
    lastDay.sessionIds.includes(sessionId)
  )
    return { kind: 'biggest-day', text: 'Your biggest day of playing yet.' };

  const year = me.startedAt.getFullYear();
  const inYear = timed.filter((session) => session.startedAt.getFullYear() === year);
  if (
    inYear.length >= H2_MIN_SESSIONS &&
    isLastStepOf(recordLine(inYear).longestSession, sessionId)
  )
    return { kind: 'longest-of-year', text: `Your longest session of ${year}.` };

  const toInsight = (list: readonly DhSession[]): InsightSession[] =>
    list.map((session) => ({
      sessionId: session.id,
      gameId: session.gameId,
      startedAt: session.startedAt.getTime(),
      durationSec: session.durationSec ?? 0,
      deviceId: session.deviceId || null,
    }));
  const withMe = consistency(toInsight(timed), now);
  if (withMe.sample.enough) {
    const run = runEndingOn(
      new Set(withMe.sessionIdsByDay.keys()),
      startOfLocalDay(me.startedAt.getTime()),
    );
    const before = consistency(
      toInsight(timed.filter((session) => session.id !== sessionId)),
      now,
    ).longestStreak;
    if (run >= STREAK_MIN_DAYS && run > (before?.days ?? 0))
      return { kind: 'streak', text: `${run} days in a row: your longest streak yet.` };
  }
  return null;
};

// ── 3. Home: un dato sobre ti al día ──────────────────────────────────────

export type HomeFact = {
  id: string;
  text: HeadlineText;
  link: StatsChapterLink;
};

/** «In 2026, you played…»: el pronombre de la plantilla pasa a minúscula; un título, no. */
export const inYear = (year: number, before: string): string =>
  `In ${year}, ${/^(?:You|Your|Each)\s/.test(before) ? before.charAt(0).toLowerCase() + before.slice(1) : before}`;

/**
 * Los datos candidatos de Home: los titulares del año que ya calcula Stats
 * (candidatos del hero con rareza) y unos pocos rasgos de todo el historial,
 * cada uno solo con su muestra.
 */
export const homeFacts = (
  model: Pick<PersonalModel, 'ratio' | 'lengths'>,
  longest: { durationSec: number; gameTitle: string; enough: boolean } | null,
  headlines: readonly HeadlineCandidate[],
  year: number,
): HomeFact[] => {
  // En Home no hay selector de año: el titular dice de qué año habla.
  const facts: HomeFact[] = headlines
    .filter((candidate) => candidate.rarity > 0 && candidate.text.emphasis !== '')
    .map((candidate) => ({
      id: `headline.${candidate.id}`,
      text: { ...candidate.text, before: inYear(year, candidate.text.before) },
      link: OVERVIEW,
    }));

  if (c3Ready(model.ratio) && model.ratio.medianRatio !== null)
    facts.push({
      id: 'history.hltb-ratio',
      text: {
        before: 'You take ',
        emphasis: ratioLabel(model.ratio.medianRatio),
        after: ' the HowLongToBeat main story to finish a game.',
      },
      link: FINISH,
    });

  if (c7Ready(model.lengths)) {
    const ok = model.lengths.bands.filter((band) => band.enough);
    const short = ok[0]!;
    const long = ok[ok.length - 1]!;
    facts.push({
      id: 'history.finish-by-length',
      text: {
        before: `You finish ${inTen(short.finishRate)} games ${lowerBand(short.label)} long, but only `,
        emphasis: inTen(long.finishRate),
        after: ` ${lowerBand(long.label)}.`,
      },
      link: FINISH,
    });
  }

  if (longest && longest.enough && longest.durationSec > 0)
    facts.push({
      id: 'history.longest-session',
      text: {
        before: 'Your longest session: ',
        emphasis: roundHours(longest.durationSec / 3600),
        after: ` of ${longest.gameTitle}.`,
      },
      link: WHEN,
    });

  return facts.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
};

/** Número de día local (estable todo el día, cambia a medianoche). */
export const localDayNumber = (now: Ms): number => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

/** El dato del día (`localDayNumber`): determinista por fecha, no aleatorio por render. */
export const factOfTheDay = (facts: readonly HomeFact[], day: number): HomeFact | null =>
  facts.length === 0 ? null : facts[((day % facts.length) + facts.length) % facts.length]!;

/** La sesión más larga (H2) en forma de dato, con su muestra. */
export const longestSessionOf = (
  sessions: readonly DhSession[],
): { durationSec: number; gameTitle: string; enough: boolean } | null => {
  const result = recordLine(sessions);
  const record = result.longestSession[result.longestSession.length - 1];
  return record
    ? { durationSec: record.seconds, gameTitle: record.gameTitles[0] ?? '', enough: result.enough }
    : null;
};
