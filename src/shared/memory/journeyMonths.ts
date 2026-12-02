// LOS MESES DEL JOURNEY, CON TODO LO QUE PASÓ EN CADA UNO (J2, J5, J7).
//
// El Journey de antes solo veía playthroughs colocados por su fecha de fin.
// La página de mes necesita además las compras, los logros agrupados, cada
// cambio de estado como chip, las horas medidas y las registradas a mano, si
// el mes es narrable (tiene capítulo), si es el mes en curso, su calor para el
// índice y las «eras» (partidas largas con inicio y fin). Todo derivado aquí,
// sin IA y sin DB: el main lo alimenta con los mismos hechos que los recaps.

import {
  placesInMonth,
  type DatePrecision,
  type EventDatePrecision,
  type StateEventDatePrecision,
} from '../dateTypes';
import { isMeaningfulStateEvent, listClosedPeriodsWithActivity } from './chapters';
import {
  computeMonthMetrics,
  groupAchievements,
  isPurchase,
  monthIndex,
  spentOf,
  type RecapPurchase,
  type RecapWorld,
} from './recapFacts';
import type { MoneyTotals } from '../format';
import { playDayOf, playMonthKeyOf } from '../playDay';
import { measuredSessionStarts, stateEventDayOf, writtenBySession } from '../eventDay';

export type JourneyEventKind =
  'bought' | 'started' | 'finished' | 'dropped' | 'resting' | 'on_hold';

export type JourneyMonthEvent = {
  kind: JourneyEventKind;
  gameId: string;
  title: string;
  at: Date;
  /**
   * El día que se dice (medianoche local): el de su calendario, salvo el
   * `started` que escribió una sesión al arrancar, que es de su día de juego
   * (de 06:00 a 06:00, `shared/playDay`) como la sesión misma.
   */
  day: Date;
  precision: EventDatePrecision;
  amount: number | null;
  currency: string | null;
};

export type JourneyAchievementGroup = {
  gameId: string;
  title: string;
  count: number;
  rarest: { name: string; percent: number } | null;
};

export type JourneyMonthGame = {
  gameId: string;
  title: string;
  hours: number;
  // Peso para el mosaico cuando el mes no tiene horas: eventos y logros.
  weight: number;
};

export type JourneyMonth = {
  key: string; // '2025-05', el scopeKey del recap
  year: number;
  month: number; // 0-11
  hours: number;
  measuredHours: number;
  /**
   * The part of `hours` (and of `measuredHours`) from emulator sessions not
   * linked to a game yet (P3-H4): said where the month's time is shown.
   */
  pendingHours: number;
  sessions: number;
  finishes: number;
  achievements: number;
  /** Purchases (the «Bought» chips); in-game spending is not one. */
  purchases: number;
  /** Everything paid in the month — purchases, DLC, in-game — per currency (P2-H14, H5). */
  spent: MoneyTotals;
  events: JourneyMonthEvent[];
  achievementGroups: JourneyAchievementGroup[];
  games: JourneyMonthGame[];
  // Tiene capítulo (sesiones, horas, cambios de estado): se narra con un
  // recap completo. Si no, es un mes tranquilo (solo logros o compras).
  narratable: boolean;
  current: boolean;
  // 0 (nada) a 4 (de los meses más intensos), para la tira de calor.
  heat: 0 | 1 | 2 | 3 | 4;
};

export type JourneyEra = {
  gameId: string;
  title: string;
  start: Date;
  end: Date;
  outcome: 'finished' | 'dropped';
};

/**
 * What is dated only by its YEAR (decision of 2026-12-02): a «Beaten · 2026»
 * saved before that day sits on whatever day the picker had, so it is shown
 * at year level instead of under that month. Same shapes as a month.
 */
export type JourneyYearOnly = {
  year: number;
  hours: number;
  events: JourneyMonthEvent[];
  games: JourneyMonthGame[];
};

export type JourneyTimeline = {
  months: JourneyMonth[];
  eras: JourneyEra[];
  /** Newest year first; only years with something dated by year alone. */
  yearOnly: JourneyYearOnly[];
};

const KIND_BY_TYPE: Record<string, JourneyEventKind> = {
  started: 'started',
  completed: 'finished',
  dropped: 'dropped',
  resting: 'resting',
  on_hold: 'on_hold',
};

const keyOf = (index: number): string =>
  `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

const toPrecision = (precision: StateEventDatePrecision | undefined): EventDatePrecision =>
  precision === undefined || precision === 'unknown' ? 'day' : precision;

const isDayPrecise = (precision: StateEventDatePrecision | undefined): boolean =>
  precision === undefined || precision === 'day' || precision === 'datetime';

const ERA_MIN_DAYS = 30;

export const buildJourneyTimeline = (world: RecapWorld, now: Date): JourneyTimeline => {
  const titleOf = (gameId: string): string =>
    world.games.get(gameId)?.title ?? world.titlesByGame.get(gameId) ?? 'Untitled game';
  // El mes en curso y el de cada sesión van por el día de juego (de 06:00 a
  // 06:00, `shared/playDay`); las fechas de calendario (estados, compras,
  // logros), por su medianoche.
  const today = playDayOf(now);
  const currentIndex = playMonthKeyOf(now);
  const metrics = computeMonthMetrics(world);

  // Qué meses tienen capítulo: la misma regla que el Loop, incluido el mes en
  // curso (por eso se le pide "el mes que viene" como ahora).
  const narratableKeys = new Set(
    listClosedPeriodsWithActivity(
      world.sessions,
      world.events,
      new Date(today.getFullYear(), today.getMonth() + 1, 1, 12),
      world.manualBlocks,
    ).months.map((scope) => (scope.type === 'month' ? scope.year * 12 + scope.month : -1)),
  );

  const eventsByMonth = new Map<number, JourneyMonthEvent[]>();
  const push = (index: number, event: JourneyMonthEvent): void => {
    const list = eventsByMonth.get(index) ?? [];
    list.push(event);
    eventsByMonth.set(index, list);
  };
  // Dated by year alone: kept apart, shown at year level (JourneyYearOnly).
  const yearOnlyEvents = new Map<number, JourneyMonthEvent[]>();
  const yearOnlyHours = new Map<number, Map<string, number>>();
  const pushYearOnly = (event: JourneyMonthEvent): void => {
    const year = event.at.getFullYear();
    const list = yearOnlyEvents.get(year) ?? [];
    list.push(event);
    yearOnlyEvents.set(year, list);
  };
  // Un `started` con hora que cae en el arranque de una sesión del mismo juego
  // lo escribió esa sesión (`resolvePlaythrough`): no es una fecha tecleada,
  // es cuándo se jugó, y va por su día de juego. «Started Tetris Effect» de una
  // primera sesión a las 00:32 del día 2 es del día 1, como la sesión en Sessions.
  // La regla vive en `shared/eventDay`.
  const sessionsByGame = new Map<string, RecapWorld['sessions']>();
  for (const session of world.sessions) {
    const list = sessionsByGame.get(session.gameId) ?? [];
    list.push(session);
    sessionsByGame.set(session.gameId, list);
  }
  const startsByGame = new Map<string, number[]>();
  for (const [gameId, sessions] of sessionsByGame)
    startsByGame.set(gameId, measuredSessionStarts(sessions));
  for (const event of world.events) {
    if (!isMeaningfulStateEvent(event)) continue;
    const kind = KIND_BY_TYPE[event.type];
    if (!kind) continue;
    const starts = startsByGame.get(event.gameId) ?? [];
    const day = stateEventDayOf(event, starts);
    const at = event.occurredAt;
    const entry: JourneyMonthEvent = {
      kind,
      gameId: event.gameId,
      title: titleOf(event.gameId),
      at,
      day,
      precision: toPrecision(event.datePrecision),
      amount: null,
      currency: null,
    };
    if (!placesInMonth(event.datePrecision)) {
      pushYearOnly(entry);
      continue;
    }
    push(writtenBySession(event, starts) ? playMonthKeyOf(at) : monthIndex(at), entry);
  }
  const spendByMonth = new Map<number, RecapPurchase[]>();
  for (const purchase of world.purchases) {
    const precision: EventDatePrecision = purchase.datePrecision ?? ('day' satisfies DatePrecision);
    if (placesInMonth(precision)) {
      const index = monthIndex(purchase.occurredAt);
      spendByMonth.set(index, [...(spendByMonth.get(index) ?? []), purchase]);
    }
    if (!isPurchase(purchase)) continue;
    const entry: JourneyMonthEvent = {
      kind: 'bought',
      gameId: purchase.gameId,
      title: titleOf(purchase.gameId),
      at: purchase.occurredAt,
      day: new Date(
        purchase.occurredAt.getFullYear(),
        purchase.occurredAt.getMonth(),
        purchase.occurredAt.getDate(),
      ),
      precision,
      amount: purchase.amount,
      currency: purchase.currency,
    };
    if (!placesInMonth(precision)) {
      pushYearOnly(entry);
      continue;
    }
    push(monthIndex(purchase.occurredAt), entry);
  }

  const hoursByMonthGame = new Map<number, Map<string, number>>();
  const addHours = (index: number, gameId: string, hours: number): void => {
    const perGame = hoursByMonthGame.get(index) ?? new Map<string, number>();
    perGame.set(gameId, (perGame.get(gameId) ?? 0) + hours);
    hoursByMonthGame.set(index, perGame);
  };
  for (const session of world.sessions) {
    if (session.isManual || session.endedAt === null || (session.durationSec ?? 0) <= 0) continue;
    addHours(playMonthKeyOf(session.startedAt), session.gameId, (session.durationSec ?? 0) / 3600);
  }
  for (const block of world.manualBlocks) {
    if (block.anchor === null || block.hours <= 0) continue;
    if (!placesInMonth(block.anchorPrecision)) {
      const year = block.anchor.getFullYear();
      const perGame = yearOnlyHours.get(year) ?? new Map<string, number>();
      perGame.set(block.gameId, (perGame.get(block.gameId) ?? 0) + block.hours);
      yearOnlyHours.set(year, perGame);
      continue;
    }
    addHours(monthIndex(block.anchor), block.gameId, block.hours);
  }

  const unlocksByMonth = new Map<number, RecapWorld['unlocks']>();
  for (const unlock of world.unlocks) {
    const index = monthIndex(unlock.unlockedAt);
    const list = unlocksByMonth.get(index) ?? [];
    list.push(unlock);
    unlocksByMonth.set(index, list);
  }

  const indexes = new Set<number>([...metrics.keys()].filter((index) => index <= currentIndex));
  const months: JourneyMonth[] = [];
  for (const index of [...indexes].sort((a, b) => b - a)) {
    const entry = metrics.get(index);
    if (!entry) continue;
    const events = (eventsByMonth.get(index) ?? []).sort((a, b) => a.at.getTime() - b.at.getTime());
    const groups = groupAchievements(unlocksByMonth.get(index) ?? []).map((group) => ({
      gameId: group.gameId,
      title: titleOf(group.gameId),
      count: group.unlocks.length,
      rarest:
        group.rarest && group.rarest.globalPercent !== null
          ? { name: group.rarest.name, percent: group.rarest.globalPercent }
          : null,
    }));
    const measuredOfGames = [...world.sessions]
      .filter(
        (session) =>
          !session.isManual &&
          session.endedAt !== null &&
          (session.durationSec ?? 0) > 0 &&
          playMonthKeyOf(session.startedAt) === index,
      )
      .reduce((sum, session) => sum + (session.durationSec ?? 0) / 3600, 0);
    // Lo de emulador sin juego también se midió (P3-H4): va en las dos cifras.
    const measured = measuredOfGames + entry.pendingHours;

    const gameWeights = new Map<string, JourneyMonthGame>();
    const touch = (gameId: string, hours: number, weight: number): void => {
      const existing = gameWeights.get(gameId) ?? {
        gameId,
        title: titleOf(gameId),
        hours: 0,
        weight: 0,
      };
      existing.hours += hours;
      existing.weight += weight;
      gameWeights.set(gameId, existing);
    };
    for (const [gameId, hours] of hoursByMonthGame.get(index) ?? []) touch(gameId, hours, hours);
    for (const event of events) touch(event.gameId, 0, event.kind === 'finished' ? 3 : 1);
    for (const group of groups) touch(group.gameId, 0, Math.min(3, group.count / 4));
    const games = [...gameWeights.values()].sort(
      (a, b) => b.hours - a.hours || b.weight - a.weight || (a.gameId < b.gameId ? -1 : 1),
    );

    months.push({
      key: keyOf(index),
      year: Math.floor(index / 12),
      month: index % 12,
      hours: entry.hours,
      measuredHours: measured,
      pendingHours: entry.pendingHours,
      sessions: entry.sessions,
      finishes: entry.finishes,
      achievements: entry.achievements,
      purchases: entry.purchases,
      spent: spentOf(spendByMonth.get(index) ?? []),
      events,
      achievementGroups: groups,
      games,
      narratable: narratableKeys.has(index),
      current: index === currentIndex,
      heat: 0,
    });
  }

  // Calor por cuartiles de una puntuación de actividad: así la tira se lee
  // igual con 13 años sin sesiones que con meses de 60 horas.
  const score = (month: JourneyMonth): number =>
    month.hours +
    month.finishes * 6 +
    month.events.filter((event) => event.kind !== 'finished' && event.kind !== 'bought').length *
      2 +
    month.achievements * 0.6 +
    month.purchases * 2;
  const scores = months
    .map(score)
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  const quantile = (q: number): number =>
    scores[Math.min(scores.length - 1, Math.floor(q * scores.length))] ?? 0;
  const [q1, q2, q3] = [quantile(0.25), quantile(0.5), quantile(0.75)];
  for (const month of months) {
    const value = score(month);
    month.heat = value <= 0 ? 0 : value <= q1 ? 1 : value <= q2 ? 2 : value <= q3 ? 3 : 4;
  }

  const yearOnly: JourneyYearOnly[] = [];
  const years = new Set([...yearOnlyEvents.keys(), ...yearOnlyHours.keys()]);
  for (const year of [...years].sort((a, b) => b - a)) {
    if (year > today.getFullYear()) continue;
    const events = (yearOnlyEvents.get(year) ?? []).sort(
      (a, b) => a.at.getTime() - b.at.getTime() || (a.title < b.title ? -1 : 1),
    );
    const perGame = new Map<string, JourneyMonthGame>();
    const touch = (gameId: string, hours: number, weight: number): void => {
      const existing = perGame.get(gameId) ?? {
        gameId,
        title: titleOf(gameId),
        hours: 0,
        weight: 0,
      };
      existing.hours += hours;
      existing.weight += weight;
      perGame.set(gameId, existing);
    };
    for (const [gameId, hours] of yearOnlyHours.get(year) ?? []) touch(gameId, hours, hours);
    for (const event of events) touch(event.gameId, 0, event.kind === 'finished' ? 3 : 1);
    const games = [...perGame.values()].sort(
      (a, b) => b.hours - a.hours || b.weight - a.weight || (a.gameId < b.gameId ? -1 : 1),
    );
    yearOnly.push({
      year,
      hours: games.reduce((sum, game) => sum + game.hours, 0),
      events,
      games,
    });
  }

  return { months, eras: buildEras(world, titleOf), yearOnly };
};

// Las eras: partidas largas (empezadas y terminadas o soltadas, las dos con
// fecha de día, de al menos un mes), sin solaparse. Se eligen de la más larga
// a la más corta: lo que queda es la cinta de las grandes etapas.
const buildEras = (world: RecapWorld, titleOf: (gameId: string) => string): JourneyEra[] => {
  const byGame = new Map<string, RecapWorld['events']>();
  for (const event of world.events) {
    if (!isMeaningfulStateEvent(event) || !isDayPrecise(event.datePrecision)) continue;
    const list = byGame.get(event.gameId) ?? [];
    list.push(event);
    byGame.set(event.gameId, list);
  }
  const spans: JourneyEra[] = [];
  for (const [gameId, list] of byGame) {
    const sorted = [...list].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
    let open: Date | null = null;
    for (const event of sorted) {
      if (event.type === 'started') {
        open = open ?? event.occurredAt;
      } else if ((event.type === 'completed' || event.type === 'dropped') && open) {
        const days = (event.occurredAt.getTime() - open.getTime()) / 86_400_000;
        if (days >= ERA_MIN_DAYS) {
          spans.push({
            gameId,
            title: titleOf(gameId),
            start: open,
            end: event.occurredAt,
            outcome: event.type === 'completed' ? 'finished' : 'dropped',
          });
        }
        open = null;
      }
    }
  }
  const length = (era: JourneyEra): number => era.end.getTime() - era.start.getTime();
  const chosen: JourneyEra[] = [];
  for (const era of spans.sort((a, b) => length(b) - length(a))) {
    if (chosen.some((other) => era.start < other.end && other.start < era.end)) continue;
    chosen.push(era);
  }
  return chosen.sort((a, b) => a.start.getTime() - b.start.getTime());
};
