import {
  currentState,
  dayKeyOf,
  fmtDayKey,
  fmtNumber,
  hoursByGame,
  notEnoughSentence,
  sampleOf,
  sentence,
  sum,
  type DhSample,
  type DhSentence,
} from './core';
import type { DhOptions, DhPlanEntry, DhPlaythrough } from './types';

// H3 · ¿Y SI…? Fechas estimadas para lo que está en marcha y para Up next a
// un ritmo elegido. Tono de posibilidad, no de deuda. Determinista: «ahora»
// entra por opciones.

export const H3_MIN_ITEMS = 1;
export const H3_DEFAULT_RATIO = 1;

export interface H3Options extends DhOptions {
  hoursPerWeek: number;
  // Si se da, deja fuera lo que (ya ajustado por tu ratio) pase de N horas.
  excludeOverHours?: number | null;
  // Tu ratio personal frente a HLTB por género (C3), p. ej. { RPG: 1.3 }.
  ratioByGenre?: Readonly<Record<string, number>>;
  // Ratio cuando no hay uno del género; 1 por defecto (HLTB tal cual).
  defaultRatio?: number;
}

export interface H3Item {
  gameId: string;
  title: string;
  source: 'in-progress' | 'up-next';
  hltbMainHours: number;
  ratio: number;
  ratioSource: 'genre' | 'default';
  genre: string | null;
  estimatedHours: number;
  playedHours: number;
  remainingHours: number;
  // Horas acumuladas de la cola al terminar este juego.
  cumulativeHours: number;
  finishAt: Date | null;
  finishDayKey: string | null;
}

export interface H3Skipped {
  gameId: string;
  title: string;
  source: 'in-progress' | 'up-next';
  reason: 'no-estimate' | 'too-long';
  estimatedHours: number | null;
}

export interface H3Result extends DhSample {
  basis: 'reconstructed';
  hoursPerWeek: number;
  // Cola: primero lo empezado (de menos a más pendiente), luego Up next en orden.
  queue: H3Item[];
  skipped: H3Skipped[];
  inProgressDone: Date | null;
  upNextDone: Date | null;
  // Todo el Plan con estimación, al mismo ritmo (tras la cola).
  plan: {
    estimatedHours: number;
    withEstimate: number;
    withoutEstimate: number;
    weeks: number | null;
  };
  sentence: DhSentence;
}

const ratioFor = (
  genres: readonly string[] | undefined,
  options: H3Options,
): { ratio: number; source: 'genre' | 'default'; genre: string | null } => {
  for (const genre of genres ?? []) {
    const ratio = options.ratioByGenre?.[genre];
    if (ratio !== undefined && ratio > 0 && Number.isFinite(ratio))
      return { ratio, source: 'genre', genre };
  }
  const fallback = options.defaultRatio;
  return {
    ratio:
      fallback !== undefined && fallback > 0 && Number.isFinite(fallback)
        ? fallback
        : H3_DEFAULT_RATIO,
    source: 'default',
    genre: null,
  };
};

export const whatIf = (
  planEntries: readonly DhPlanEntry[],
  playthroughs: readonly DhPlaythrough[],
  options: H3Options,
): H3Result => {
  const now = options.now ?? new Date();
  const perWeek = Number.isFinite(options.hoursPerWeek) ? Math.max(0, options.hoursPerWeek) : 0;
  const limit = options.excludeOverHours ?? null;
  const hours = hoursByGame(playthroughs);
  const skipped: H3Skipped[] = [];
  type Draft = Omit<H3Item, 'cumulativeHours' | 'finishAt' | 'finishDayKey'>;

  const consider = (
    gameId: string,
    title: string,
    source: H3Item['source'],
    hltb: number | null | undefined,
    genres: readonly string[] | undefined,
    playedHours: number,
  ): Draft | null => {
    if (!hltb || !(hltb > 0)) {
      skipped.push({ gameId, title, source, reason: 'no-estimate', estimatedHours: null });
      return null;
    }
    const { ratio, source: ratioSource, genre } = ratioFor(genres, options);
    const estimatedHours = hltb * ratio;
    if (limit !== null && estimatedHours > limit) {
      skipped.push({ gameId, title, source, reason: 'too-long', estimatedHours });
      return null;
    }
    return {
      gameId,
      title,
      source,
      hltbMainHours: hltb,
      ratio,
      ratioSource,
      genre,
      estimatedHours,
      playedHours,
      remainingHours: Math.max(0, estimatedHours - playedHours),
    };
  };

  // Lo que está en marcha: última partida en `started`, sin infinitos (no se
  // acaban). Un juego con varias partidas empezadas entra una vez.
  const inProgress: Draft[] = [];
  const seen = new Set<string>();
  for (const playthrough of playthroughs) {
    if (
      playthrough.endless ||
      seen.has(playthrough.gameId) ||
      currentState(playthrough) !== 'started'
    )
      continue;
    seen.add(playthrough.gameId);
    const draft = consider(
      playthrough.gameId,
      playthrough.title,
      'in-progress',
      playthrough.hltbMainHours,
      playthrough.genres,
      hours.get(playthrough.gameId)?.totalHours ?? 0,
    );
    if (draft) inProgress.push(draft);
  }
  inProgress.sort(
    (a, b) => a.remainingHours - b.remainingHours || a.gameId.localeCompare(b.gameId),
  );

  const upNext: Draft[] = [];
  const pinned = planEntries
    .filter((entry) => entry.pinned && !seen.has(entry.gameId))
    .sort(
      (a, b) =>
        (a.sortKey ?? Number.POSITIVE_INFINITY) - (b.sortKey ?? Number.POSITIVE_INFINITY) ||
        a.title.localeCompare(b.title),
    );
  for (const entry of pinned) {
    const draft = consider(
      entry.gameId,
      entry.title,
      'up-next',
      entry.hltbMainHours,
      entry.genres,
      0,
    );
    if (draft) upNext.push(draft);
  }

  const dateAfter = (cumulative: number): Date | null =>
    perWeek > 0 ? new Date(now.getTime() + (cumulative / perWeek) * 7 * 86_400_000) : null;
  let cumulative = 0;
  const queue: H3Item[] = [...inProgress, ...upNext].map((draft) => {
    cumulative += draft.remainingHours;
    const finishAt = dateAfter(cumulative);
    return {
      ...draft,
      cumulativeHours: cumulative,
      finishAt,
      finishDayKey: finishAt ? dayKeyOf(finishAt, options.timeZone) : null,
    };
  });
  const lastOf = (source: H3Item['source']): Date | null =>
    [...queue].reverse().find((item) => item.source === source)?.finishAt ?? null;

  // El Plan entero (sin lo ya en cola), con la misma regla de exclusión.
  const queued = new Set(queue.map((item) => item.gameId));
  let planHours = 0;
  let withEstimate = 0;
  let withoutEstimate = 0;
  for (const entry of planEntries) {
    // Up next ya está en la cola o en `skipped`: aquí solo el resto del Plan.
    if (entry.pinned || queued.has(entry.gameId) || seen.has(entry.gameId)) continue;
    if (!entry.hltbMainHours || !(entry.hltbMainHours > 0)) {
      withoutEstimate++;
      continue;
    }
    const estimate = entry.hltbMainHours * ratioFor(entry.genres, options).ratio;
    if (limit !== null && estimate > limit) continue;
    withEstimate++;
    planHours += estimate;
  }
  const planWeeks =
    perWeek > 0 ? (sum(queue.map((item) => item.remainingHours)) + planHours) / perWeek : null;

  const sample = sampleOf(queue.length, H3_MIN_ITEMS);
  const upNextDone = lastOf('up-next');
  const inProgressDone = lastOf('in-progress');
  const values = {
    hours: fmtNumber(perWeek, 1),
    // Menos de un año se dice en semanas: «0.4 years» no se lee.
    span:
      planWeeks === null
        ? ''
        : planWeeks < 52
          ? `${fmtNumber(Math.max(1, Math.round(planWeeks)))} weeks`
          : `${fmtNumber(planWeeks / 52.18, 1)} years`,
  };

  let text: DhSentence;
  if (!sample.enough)
    text = notEnoughSentence(sample, 'game with an HLTB estimate', 'games with an HLTB estimate');
  else if (perWeek <= 0) text = sentence('Pick how many hours a week you play to see dates.');
  else if (upNextDone)
    text = sentence(
      withEstimate > 0
        ? "At {hours} h a week, you'd clear Up next around {date} and the whole Plan in about {span}."
        : "At {hours} h a week, you'd clear Up next around {date}.",
      { ...values, date: fmtDayKey(dayKeyOf(upNextDone, options.timeZone)) },
    );
  else
    text = sentence("At {hours} h a week, you'd finish what you're playing around {date}.", {
      ...values,
      date: fmtDayKey(dayKeyOf(inProgressDone as Date, options.timeZone)),
    });

  return {
    ...sample,
    basis: 'reconstructed',
    hoursPerWeek: perWeek,
    queue,
    skipped,
    inProgressDone,
    upNextDone,
    plan: { estimatedHours: planHours, withEstimate, withoutEstimate, weeks: planWeeks },
    sentence: text,
  };
};
