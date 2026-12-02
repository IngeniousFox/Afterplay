// LOS HECHOS DE UN RECAP v6, CALCULADOS Y ETIQUETADOS EN CÓDIGO.
//
// El contrato es el de «Tu ADN de jugador» (main/playerDna/validate.ts): cada
// hecho lleva un id, un texto que el modelo puede citar y, si tiene una cifra
// que merezca pintarse en grande, esa cifra ya formateada. El modelo redacta y
// cita ids; la app pinta las cifras desde aquí, nunca desde su texto. Y nada
// de lo que suene a comparación ("más que en abril", "tu primer final del
// año", "el tercer mes con más horas") lo deduce el modelo: llega escrito.
//
// Lib PURA (sin DB ni Electron): los tests la ejercen a pelo y el main la
// alimenta con `getMemoryFacts` + `getRecapContext`. Solo ids de texto: el
// esquema 2.0 es el único que genera recaps.
//
// Frontera de privacidad (§3.5), igual que en el prompt v5: cifras, títulos,
// fechas, sinopsis públicas de IGDB y nombres de logros. Jamás notas de
// sesión, rutas ni nada de la máquina.

import type { Chapter, ChapterStateEvent, ChapterUnlock, ManualBlock } from './chapters';
import { isMeaningfulStateEvent, scopeRange } from './chapters';
import { formatDayMonthYear, formatHours, type MoneyTotals } from '../format';
import { measuredSessionStarts, stateEventDayOf } from '../eventDay';
import { moneyTotalsOf } from '../domain/spend';
import { placesInMonth, type EventDatePrecision } from '../dateTypes';
import type { MemorySession } from './moments';
import type { RecapAward, RecapNumber } from './payload';
import type { StatsPendingRow } from '../domain/sessionStats';
import { playDayOf, playMonthKeyOf } from '../playDay';

// ── Entrada ─────────────────────────────────────────────────────────────────

export type RecapGameInfo = {
  gameId: string;
  title: string;
  // Sinopsis de IGDB (nunca `storyline`, que lleva spoilers).
  summary: string | null;
  genres: string[];
  // Las etiquetas de Steam más votadas, ya ordenadas.
  tags: string[];
  releaseDate: Date | null;
  releasePrecision: 'day' | 'month' | 'year' | null;
  collections: string[];
  hltbMain: number | null;
  endless: boolean;
  // Origen del playthrough más reciente (Purchased, Gift…), o null.
  origin: string | null;
};

/**
 * A spend row: what was paid for a game (P2-H14). «Spent» counts every row;
 * the «Bought …» lines, the purchase counts and what opens a quiet month only
 * the purchases (`isPurchase`).
 */
export type RecapPurchase = {
  gameId: string;
  amount: number;
  currency: string;
  occurredAt: Date;
  /** Absent = day-precise, as before. A «year» purchase goes in no month. */
  datePrecision?: EventDatePrecision;
  /** Absent = 'purchase' (rows read before in-game spending was included). */
  type?: 'purchase' | 'ingame_spend';
};

export const isPurchase = (row: Pick<RecapPurchase, 'type'>): boolean =>
  row.type !== 'ingame_spend';

// Toda la historia: los momentos, los rankings del año y las comparaciones
// solo se pueden calcular mirando más allá del periodo.
export type RecapWorld = {
  sessions: MemorySession<string>[];
  events: ChapterStateEvent<string>[];
  titlesByGame: ReadonlyMap<string, string>;
  manualBlocks: ManualBlock<string>[];
  unlocks: ChapterUnlock<string>[];
  games: ReadonlyMap<string, RecapGameInfo>;
  purchases: RecapPurchase[];
  /**
   * Emulator sessions not linked to a game yet (P3-H4): their time is in a
   * month's hours, said apart, and in no game's. Absent = none (the recaps).
   */
  pendingSessions?: readonly StatsPendingRow[];
};

// ── Salida ──────────────────────────────────────────────────────────────────

export type RecapFigure = { value: string; label: string };

export type RecapFact = {
  id: string;
  text: string;
  // Cifra pintable (candidata a `numbers`). Sin ella, el hecho solo se cita.
  figure?: RecapFigure;
};

export type RecapSection = { title: string; facts: RecapFact[] };

// Un juego destacado del mes: el modelo lo conoce por `key` (g1…g3) y su
// viñeta se valida contra esta lista.
export type RecapFeatured = { key: string; gameId: string; title: string };

export type RecapAwardCandidate = {
  id: string;
  label: string;
  gameId: string | null;
  subject: string;
  value: string;
  factId: string;
};

export type RecapFactSheet = {
  scope: 'month' | 'year' | 'quiet';
  scopeKey: string;
  periodLabel: string;
  sections: RecapSection[];
  featured: RecapFeatured[];
  awards: RecapAwardCandidate[];
  // Cifras por defecto (en orden) si el modelo no elige bien las suyas.
  defaultNumbers: string[];
};

export const allFacts = (sheet: RecapFactSheet): RecapFact[] =>
  sheet.sections.flatMap((section) => section.facts);

// ── Formato ─────────────────────────────────────────────────────────────────

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const monthName = (month: number): string => MONTHS[month] ?? '';

const round1 = (value: number): number => Math.round(value * 10) / 10;

// STA-H4: la duración de la casa (`formatDuration`: «7h 10m», «45m», «under
// 1m»), la misma que enseña Overview; antes «0.1 hours» y «7.2 h».
export const hoursText = (hours: number): string => formatHours(hours);

export const hoursFigure = (hours: number): string => formatHours(hours);

const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/**
 * A day in the facts given to the model, in the house date («25 Oct 2026»,
 * `formatDayMonthYear`), the one the Journey's chips and the game page show
 * (P3-H5): «October 25» invited the model to write a second date format.
 */
export const dayText = (date: Date): string => formatDayMonthYear(date);

/**
 * The day said of a state event (P3-H5): a `started` written by a session at
 * 01:30 is of the play day before, as its chip says (`shared/eventDay`).
 */
const eventDayIn = (
  world: RecapWorld,
  change: { gameId: string; type?: string; occurredAt: Date },
): Date => {
  const type = change.type ?? 'completed';
  const stored = world.events.find(
    (event) =>
      event.gameId === change.gameId &&
      event.type === type &&
      event.occurredAt.getTime() === change.occurredAt.getTime(),
  );
  const starts = measuredSessionStarts(
    world.sessions.filter((session) => session.gameId === change.gameId),
  );
  return stateEventDayOf(
    { type, occurredAt: change.occurredAt, datePrecision: stored?.datePrecision ?? null },
    starts,
  );
};

export const monthLabel = (year: number, month: number): string => `${monthName(month)} ${year}`;

export const moneyText = (amount: number, currency: string): string => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
};

/** «€118.98 + $12.99»: one amount per currency, never one sum (P2-H5). */
export const moneyTotalsText = (totals: MoneyTotals): string =>
  totals.map((total) => moneyText(total.amount, total.currency)).join(' + ');

const ordinal = (value: number): string => {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
};

// La sinopsis recortada a frase completa: sobra para saber "de qué va", y el
// prompt se paga por token.
export const trimSummary = (summary: string, max = 320): string => {
  const clean = summary.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return lastStop > max * 0.4 ? cut.slice(0, lastStop + 1) : `${cut.replace(/\s+\S*$/, '')}…`;
};

// ── Métricas por mes (para el contexto y los rankings) ─────────────────────

export type MonthMetrics = {
  hours: number;
  /** The part of `hours` from emulator sessions not linked to a game yet (P3-H4). */
  pendingHours: number;
  sessions: number;
  finishes: number;
  achievements: number;
  /** Purchases only (not in-game spending). Money is never summed here: see `spentOf`. */
  purchases: number;
  // Cualquier cambio de estado real (empezar, soltar…) además de finales.
  decisions: number;
};

export const monthIndex = (date: Date): number => date.getFullYear() * 12 + date.getMonth();

const isMeasured = (session: MemorySession<string>): boolean =>
  !session.isManual && session.endedAt !== null && (session.durationSec ?? 0) > 0;

const emptyMetrics = (): MonthMetrics => ({
  hours: 0,
  pendingHours: 0,
  sessions: 0,
  finishes: 0,
  achievements: 0,
  purchases: 0,
  decisions: 0,
});

export const computeMonthMetrics = (world: RecapWorld): Map<number, MonthMetrics> => {
  const metrics = new Map<number, MonthMetrics>();
  const at = (key: number): MonthMetrics => {
    const existing = metrics.get(key);
    if (existing) return existing;
    const created = emptyMetrics();
    metrics.set(key, created);
    return created;
  };
  for (const session of world.sessions) {
    if (!isMeasured(session)) continue;
    // El mes de juego (de 06:00 a 06:00): la misma vara que los capítulos.
    const entry = at(playMonthKeyOf(session.startedAt));
    entry.hours += (session.durationSec ?? 0) / 3600;
    entry.sessions += 1;
  }
  // P3-H4: played, in the month's time (as Sessions counts it), in no game's
  // and in no session count (the building does not count it as one either).
  for (const pending of world.pendingSessions ?? []) {
    if (pending.endedAt === null || (pending.durationSec ?? 0) <= 0) continue;
    const entry = at(playMonthKeyOf(pending.startedAt));
    const hours = (pending.durationSec ?? 0) / 3600;
    entry.hours += hours;
    entry.pendingHours += hours;
  }
  // A date that says only its year goes in no month (decision of
  // 2026-12-02): the Journey shows it at year level (buildJourneyTimeline).
  for (const block of world.manualBlocks) {
    if (block.anchor === null || block.hours <= 0) continue;
    if (!placesInMonth(block.anchorPrecision)) continue;
    at(monthIndex(block.anchor)).hours += block.hours;
  }
  for (const event of world.events) {
    if (!isMeaningfulStateEvent(event) || !placesInMonth(event.datePrecision)) continue;
    const entry = at(monthIndex(event.occurredAt));
    if (event.type === 'completed') entry.finishes += 1;
    else entry.decisions += 1;
  }
  for (const unlock of world.unlocks) at(monthIndex(unlock.unlockedAt)).achievements += 1;
  for (const purchase of world.purchases) {
    if (!placesInMonth(purchase.datePrecision)) continue;
    // A month with only in-game spending still exists (its money is shown).
    const entry = at(monthIndex(purchase.occurredAt));
    if (isPurchase(purchase)) entry.purchases += 1;
  }
  return metrics;
};

/**
 * «Spent» in a month (P2-H14): every spend row placed in it — purchase, DLC and
 * in-game — per currency. The Journey's month page and the recap's total.
 */
export const spentOf = (rows: readonly RecapPurchase[]): MoneyTotals => moneyTotalsOf(rows);

const hasActivity = (metrics: MonthMetrics | undefined): boolean =>
  metrics !== undefined &&
  (metrics.hours > 0 ||
    metrics.finishes > 0 ||
    metrics.achievements > 0 ||
    metrics.purchases > 0 ||
    metrics.decisions > 0);

// ── Piezas comunes ──────────────────────────────────────────────────────────

const titleOf = (world: RecapWorld, gameId: string): string =>
  world.games.get(gameId)?.title ?? world.titlesByGame.get(gameId) ?? 'an untitled game';

const meaningfulCompletions = (world: RecapWorld): ChapterStateEvent<string>[] =>
  world.events
    .filter((event) => event.type === 'completed' && isMeaningfulStateEvent(event))
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

// Horas totales de un juego hasta una fecha: sesiones medidas + bloques
// manuales anclados antes (los bloques sin ancla no cuentan para nadie).
const gameHoursUntil = (world: RecapWorld, gameId: string, end: Date): number => {
  let hours = 0;
  for (const session of world.sessions) {
    if (session.gameId !== gameId || !isMeasured(session)) continue;
    if (playDayOf(session.startedAt) < end) hours += (session.durationSec ?? 0) / 3600;
  }
  for (const block of world.manualBlocks) {
    if (block.gameId !== gameId || block.anchor === null) continue;
    if (block.anchor < end) hours += block.hours;
  }
  return hours;
};

const unlocksIn = (world: RecapWorld, start: Date, end: Date): ChapterUnlock<string>[] =>
  world.unlocks.filter((unlock) => unlock.unlockedAt >= start && unlock.unlockedAt < end);

const purchasesIn = (world: RecapWorld, start: Date, end: Date): RecapPurchase[] =>
  world.purchases
    .filter((purchase) => purchase.occurredAt >= start && purchase.occurredAt < end)
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

// The purchases of a MONTH: one dated only by its year is in no month.
const monthPurchasesIn = (world: RecapWorld, start: Date, end: Date): RecapPurchase[] =>
  purchasesIn(world, start, end).filter((purchase) => placesInMonth(purchase.datePrecision));

// Logros agrupados por juego, los juegos con más primero.
type AchievementGroup = {
  gameId: string;
  unlocks: ChapterUnlock<string>[];
  days: number;
  burst: { date: Date; count: number } | null;
  rarest: ChapterUnlock<string> | null;
};

const localDayKey = (date: Date): string =>
  `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export const groupAchievements = (unlocks: ChapterUnlock<string>[]): AchievementGroup[] => {
  const byGame = new Map<string, ChapterUnlock<string>[]>();
  for (const unlock of unlocks) {
    const list = byGame.get(unlock.gameId) ?? [];
    list.push(unlock);
    byGame.set(unlock.gameId, list);
  }
  return [...byGame.entries()]
    .map(([gameId, list]): AchievementGroup => {
      const perDay = new Map<string, { date: Date; count: number }>();
      for (const unlock of list) {
        const key = localDayKey(unlock.unlockedAt);
        const entry = perDay.get(key) ?? { date: unlock.unlockedAt, count: 0 };
        entry.count += 1;
        perDay.set(key, entry);
      }
      let burst: { date: Date; count: number } | null = null;
      for (const entry of perDay.values()) {
        if (!burst || entry.count > burst.count) burst = entry;
      }
      const rated = list.filter((unlock) => unlock.globalPercent !== null);
      const rarest =
        rated.sort(
          (a, b) =>
            (a.globalPercent ?? 100) - (b.globalPercent ?? 100) ||
            (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
        )[0] ?? null;
      return {
        gameId,
        unlocks: list,
        days: perDay.size,
        // Una ráfaga es un día con al menos 3 y que no sea el único día.
        burst: burst && burst.count >= 3 && perDay.size > 1 ? burst : null,
        rarest,
      };
    })
    .sort((a, b) => b.unlocks.length - a.unlocks.length || (a.gameId < b.gameId ? -1 : 1));
};

const percentText = (value: number): string => `${round1(value)}%`;

const achievementFacts = (
  world: RecapWorld,
  unlocks: ChapterUnlock<string>[],
  periodWord: string,
  maxGames: number,
): RecapFact[] => {
  if (unlocks.length === 0) return [];
  const facts: RecapFact[] = [];
  const rare = unlocks.filter(
    (unlock) => unlock.globalPercent !== null && unlock.globalPercent < 10,
  );
  facts.push({
    id: 'ach.total',
    text: `Achievements unlocked this ${periodWord}: ${unlocks.length} total${
      rare.length > 0 ? `, ${rare.length} of them rare (under 10% of players)` : ''
    }. Use these exact numbers if you state a count.`,
    figure: {
      value: String(unlocks.length),
      label: unlocks.length === 1 ? 'achievement' : 'achievements',
    },
  });
  const groups = groupAchievements(unlocks);
  groups.slice(0, maxGames).forEach((group, index) => {
    const n = index + 1;
    const title = titleOf(world, group.gameId);
    const burst = group.burst
      ? `; ${group.burst.count} of them on ${dayText(group.burst.date)}`
      : '';
    facts.push({
      id: `ach.${n}`,
      text: `In ${title}: ${plural(group.unlocks.length, 'achievement')} over ${plural(group.days, 'day')}${burst}.`,
    });
    if (group.rarest && group.rarest.globalPercent !== null) {
      const description = group.rarest.description ? ` ("${group.rarest.description}")` : '';
      facts.push({
        id: `ach.${n}.rarest`,
        text: `Rarest in ${title}: "${group.rarest.name}"${description}, held by ${percentText(group.rarest.globalPercent)} of players.`,
        figure: {
          value: percentText(group.rarest.globalPercent),
          label: `of players have “${group.rarest.name}”`,
        },
      });
    }
  });
  const rest = groups.slice(maxGames);
  if (rest.length > 0) {
    const count = rest.reduce((sum, group) => sum + group.unlocks.length, 0);
    facts.push({
      id: 'ach.more',
      text: `...and ${plural(count, 'more achievement')} across ${plural(rest.length, 'other game')}.`,
    });
  }
  return facts;
};

// The money of a period (P2-H14): one «Bought …» line per PURCHASE and one
// total of EVERYTHING paid — purchases, DLC and in-game spending — per currency
// (P2-H5; the old total kept the main currency and dropped the rest). The
// automatic September recap said «€118.98» (its two purchases) for a month
// that spent €136.97.
const purchaseFacts = (
  world: RecapWorld,
  spendRows: RecapPurchase[],
  periodWord: string,
): RecapFact[] => {
  if (spendRows.length === 0) return [];
  const purchases = spendRows.filter(isPurchase);
  const inGame = spendRows.length - purchases.length;
  const spent = spentOf(spendRows);
  const facts: RecapFact[] = [];
  purchases.slice(0, 8).forEach((purchase, index) => {
    facts.push({
      id: `buy.${index + 1}`,
      text: `Bought ${titleOf(world, purchase.gameId)} on ${dayText(purchase.occurredAt)}${
        purchase.amount > 0 ? ` for ${moneyText(purchase.amount, purchase.currency)}` : ' (free)'
      }.`,
    });
  });
  if (purchases.length > 8) {
    facts.push({
      id: 'buy.more',
      text: `...and ${plural(purchases.length - 8, 'more purchase')}.`,
    });
  }
  if (spent.length > 0) {
    const games = new Set(spendRows.map((row) => row.gameId)).size;
    const parts = [
      ...(purchases.length > 0 ? [plural(purchases.length, 'purchase')] : []),
      ...(inGame > 0 ? [plural(inGame, 'in-game purchase')] : []),
    ];
    const total = moneyTotalsText(spent);
    facts.push({
      id: 'buy.total',
      text: `Spent this ${periodWord}: ${total} on ${plural(games, 'game')} (${parts.join(' and ')})${
        spent.length > 1 ? '; each currency is its own total, never added together' : ''
      }.`,
      figure: { value: total, label: 'spent' },
    });
  }
  return facts;
};

// ── Mes ─────────────────────────────────────────────────────────────────────

const DECISION_VERBS: Record<string, string> = {
  started: 'started',
  dropped: 'dropped',
  on_hold: 'put on hold',
  resting: 'set aside to rest',
};

const OUTCOME_TEXT: Record<string, string> = {
  completed: 'finished',
  dropped: 'dropped',
  on_hold: 'on hold',
  resting: 'resting',
  started: 'still in progress',
};

const releaseFact = (key: string, info: RecapGameInfo, playedAt: Date): RecapFact | null => {
  if (!info.releaseDate || !info.releasePrecision) return null;
  const release = info.releaseDate;
  const released =
    info.releasePrecision === 'year'
      ? `Released in ${release.getFullYear()}`
      : info.releasePrecision === 'month'
        ? `Released in ${monthLabel(release.getFullYear(), release.getMonth())}`
        : `Released on ${dayText(release)}`;
  const months = monthIndex(playedAt) - monthIndex(release);
  let relation = '';
  if (info.releasePrecision !== 'year') {
    if (months < 0) relation = '';
    else if (months === 0) relation = '; you played it in its release month';
    else if (months < 12) relation = `; you played it ${plural(months, 'month')} after release`;
    else relation = `; you played it ${plural(Math.floor(months / 12), 'year')} after release`;
  } else {
    const years = playedAt.getFullYear() - release.getFullYear();
    if (years === 0) relation = '; you played it the year it came out';
    else if (years > 0) relation = `; you played it about ${plural(years, 'year')} after release`;
  }
  return { id: `${key}.release`, text: `${released}${relation}.` };
};

const sagaFact = (key: string, info: RecapGameInfo, world: RecapWorld): RecapFact | null => {
  const collection = info.collections[0];
  if (!collection) return null;
  const siblings = [...world.games.values()]
    .filter((game) => game.collections.includes(collection))
    .sort(
      (a, b) =>
        (a.releaseDate?.getTime() ?? Number.POSITIVE_INFINITY) -
          (b.releaseDate?.getTime() ?? Number.POSITIVE_INFINITY) || (a.gameId < b.gameId ? -1 : 1),
    );
  if (siblings.length < 2 || siblings.some((game) => game.releaseDate === null)) {
    return { id: `${key}.saga`, text: `Part of the ${collection} series.` };
  }
  const position = siblings.findIndex((game) => game.gameId === info.gameId) + 1;
  return {
    id: `${key}.saga`,
    text: `Part of the ${collection} series: by release date, the ${ordinal(position)} of the ${siblings.length} games from it in your library.`,
  };
};

// Los destacados del mes: primero por horas, luego lo terminado, lo que más
// logros dio, lo comprado y lo decidido. Hasta tres.
const pickFeatured = (
  chapter: Chapter<string>,
  unlocks: ChapterUnlock<string>[],
  purchases: RecapPurchase[],
): string[] => {
  const picked: string[] = [];
  const add = (gameId: string): void => {
    if (picked.length < 3 && !picked.includes(gameId)) picked.push(gameId);
  };
  for (const game of chapter.games) if (game.hours > 0) add(game.gameId);
  for (const completion of chapter.completions) add(completion.gameId);
  for (const group of groupAchievements(unlocks)) add(group.gameId);
  for (const purchase of purchases) if (isPurchase(purchase)) add(purchase.gameId);
  for (const change of chapter.stateChanges) add(change.gameId);
  return picked;
};

const momentLine = (chapter: Chapter<string>, world: RecapWorld): RecapFact[] =>
  chapter.moments.map((moment, index) => {
    const title = titleOf(world, moment.gameId);
    // A moment is a session: its day is the play day (06:00 to 06:00).
    const when = dayText(playDayOf(moment.occurredAt));
    const id = `moment.${index + 1}`;
    switch (moment.type) {
      case 'first_session':
        return { id, text: `First session with ${title} (${when}).` };
      case 'return':
        return {
          id,
          text: `Back to ${title} after ${plural(moment.awayDays, 'day')} away (${when}).`,
          figure: { value: `${moment.awayDays} days`, label: `away from ${title}` },
        };
      case 'longest_session':
        return {
          id,
          text: `New longest session with ${title}: ${hoursText(moment.durationSec / 3600)} (${when}).`,
          figure: {
            value: hoursFigure(moment.durationSec / 3600),
            label: `longest session in ${title}`,
          },
        };
      case 'hours_milestone':
        return {
          id,
          text: `Crossed ${moment.hours} total hours with ${title} (${when}).`,
          figure: { value: `${moment.hours} h`, label: `total in ${title}` },
        };
      case 'sessions_milestone':
        return { id, text: `Session number ${moment.count} with ${title} (${when}).` };
    }
  });

const compareLine = (label: string, current: MonthMetrics, other: MonthMetrics): string | null => {
  const parts: string[] = [];
  const add = (name: string, a: number, b: number, format: (value: number) => string): void => {
    if (a === 0 && b === 0) return;
    const word = a > b ? 'more' : a < b ? 'fewer' : 'the same';
    parts.push(`${name} ${format(a)} vs ${format(b)} (${word})`);
  };
  if (current.hours > 0 && other.hours > 0) {
    const word =
      current.hours > other.hours ? 'more' : current.hours < other.hours ? 'less' : 'the same';
    parts.push(`hours ${round1(current.hours)} vs ${round1(other.hours)} (${word})`);
  }
  add('finishes', current.finishes, other.finishes, String);
  add('achievements', current.achievements, other.achievements, String);
  add('purchases', current.purchases, other.purchases, String);
  if (parts.length === 0) return null;
  return `Compared with ${label}: ${parts.join('; ')}.`;
};

// El puesto de este mes entre los meses del año HASTA él (así no cambia
// cuando el año sigue). Solo se dice si es podio y hay con quién comparar.
const rankFact = (
  id: string,
  metric: keyof MonthMetrics,
  noun: string,
  year: number,
  month: number,
  metrics: Map<number, MonthMetrics>,
): RecapFact | null => {
  const value = metrics.get(year * 12 + month)?.[metric] ?? 0;
  if (value <= 0) return null;
  const candidates: number[] = [];
  for (let m = 0; m <= month; m++) {
    const other = metrics.get(year * 12 + m)?.[metric] ?? 0;
    if (other > 0) candidates.push(other);
  }
  if (candidates.length < 3) return null;
  const rank = 1 + candidates.filter((other) => other > value).length;
  if (rank > 3) return null;
  const tied = candidates.filter((other) => other === value).length > 1;
  const place = rank === 1 ? 'the most' : `the ${ordinal(rank)}-most`;
  return {
    id,
    text: `${tied ? 'Tied for ' : ''}${place} ${noun} of any month of ${year} so far (out of ${candidates.length} months with ${noun}).`,
  };
};

export const buildMonthFacts = (
  chapter: Chapter<string>,
  world: RecapWorld,
  metrics: Map<number, MonthMetrics> = computeMonthMetrics(world),
): RecapFactSheet => {
  const year = chapter.year;
  const month = chapter.month ?? 0;
  const { start, end } = scopeRange({ type: 'month', year, month });
  const periodLabel = monthLabel(year, month);
  const unlocks = unlocksIn(world, start, end);
  const purchases = monthPurchasesIn(world, start, end);

  // Periodo
  const period: RecapFact[] = [];
  const measured = chapter.hours - chapter.manualHours;
  if (chapter.hours > 0) {
    const parts: string[] = [];
    if (chapter.sessionCount > 0) {
      parts.push(
        `tracked play ${hoursText(measured)} across ${plural(chapter.sessionCount, 'session')}`,
      );
    }
    if (chapter.manualHours > 0) {
      parts.push(`${hoursText(chapter.manualHours)} logged by hand (past or untracked play)`);
    }
    period.push({
      id: 'period.hours',
      text: `Time this month: ${parts.join(', plus ')}.`,
      figure: {
        value: hoursFigure(chapter.hours),
        label: chapter.sessionCount > 0 ? 'played' : 'logged',
      },
    });
  }
  if (chapter.sessionCount > 0) {
    period.push({
      id: 'period.sessions',
      text: `Sessions this month: ${chapter.sessionCount}.`,
      figure: {
        value: String(chapter.sessionCount),
        label: chapter.sessionCount === 1 ? 'session' : 'sessions',
      },
    });
  }
  const gamesWithTime = chapter.games.filter((game) => game.hours > 0);
  if (gamesWithTime.length > 1) {
    period.push({
      id: 'period.games',
      text: `Games with time this month: ${gamesWithTime.length}.`,
      figure: { value: String(gamesWithTime.length), label: 'games played' },
    });
  }

  // Finales, con su ordinal del año calculado aquí.
  const finishes: RecapFact[] = [];
  if (chapter.completions.length > 0) {
    finishes.push({
      id: 'period.finishes',
      text: `Total finishes this month: ${chapter.completions.length}. Use this exact number if you state a count.`,
      figure: {
        value: String(chapter.completions.length),
        label: chapter.completions.length === 1 ? 'finish' : 'finishes',
      },
    });
    const yearCompletions = meaningfulCompletions(world).filter(
      (event) => event.occurredAt.getFullYear() === year,
    );
    chapter.completions.forEach((completion, index) => {
      const position =
        yearCompletions.findIndex(
          (event) =>
            event.gameId === completion.gameId &&
            event.occurredAt.getTime() === completion.occurredAt.getTime(),
        ) + 1;
      const last = index === chapter.completions.length - 1 && chapter.completions.length > 1;
      finishes.push({
        id: `finish.${index + 1}`,
        text: `Finished ${completion.title} on ${dayText(eventDayIn(world, completion))}${
          position > 0 ? `, your ${ordinal(position)} finish of ${year}` : ''
        }${last ? " (the month's last finish)" : ''}.`,
      });
    });
  }
  chapter.stateChanges.slice(0, 12).forEach((change, index) => {
    finishes.push({
      id: `decision.${index + 1}`,
      text: `${(DECISION_VERBS[change.type] ?? change.type).replace(/^./, (c) => c.toUpperCase())} ${change.title} (${dayText(eventDayIn(world, change))}).`,
    });
  });

  // Destacados
  const featuredIds = pickFeatured(chapter, unlocks, purchases);
  const featured: RecapFeatured[] = featuredIds.map((gameId, index) => ({
    key: `g${index + 1}`,
    gameId,
    title: titleOf(world, gameId),
  }));
  const featuredSections: RecapSection[] = featured.map(({ key, gameId, title }) => {
    const facts: RecapFact[] = [];
    const info = world.games.get(gameId);
    facts.push({
      id: `${key}.about`,
      text: `${title}${info?.summary ? `. Premise: ${trimSummary(info.summary)}` : '.'}`,
    });
    if (info && (info.genres.length > 0 || info.tags.length > 0)) {
      const genres = info.genres.slice(0, 3).join(', ');
      const tags = info.tags.slice(0, 5).join(', ');
      facts.push({
        id: `${key}.genres`,
        text:
          [genres && `Genres: ${genres}`, tags && `tags: ${tags}`].filter(Boolean).join('; ') + '.',
      });
    }
    const chapterGame = chapter.games.find((game) => game.gameId === gameId);
    if (chapterGame && chapterGame.hours > 0) {
      const parts: string[] = [];
      if (chapterGame.sessionCount > 0) {
        parts.push(
          `${hoursText(chapterGame.hours - chapterGame.manualHours)} in ${plural(chapterGame.sessionCount, 'session')}`,
        );
      }
      if (chapterGame.manualHours > 0)
        parts.push(`${hoursText(chapterGame.manualHours)} logged by hand`);
      facts.push({
        id: `${key}.hours`,
        text: `Time with it this month: ${parts.join(' plus ')}.`,
        figure: { value: hoursFigure(chapterGame.hours), label: `in ${title}` },
      });
    }
    if (info) {
      const firstActivity =
        world.sessions
          .filter(
            (session) =>
              session.gameId === gameId &&
              playDayOf(session.startedAt) >= start &&
              playDayOf(session.startedAt) < end,
          )
          .map((session) => session.startedAt)
          .sort((a, b) => a.getTime() - b.getTime())[0] ?? start;
      const release = releaseFact(key, info, firstActivity);
      if (release) facts.push(release);
      const saga = sagaFact(key, info, world);
      if (saga) facts.push(saga);
    }
    const purchase = purchases.find(
      (candidate) => isPurchase(candidate) && candidate.gameId === gameId,
    );
    if (purchase) {
      const origin =
        info?.origin && info.origin !== 'Purchased' && info.origin !== 'Pirate'
          ? ` (${info.origin})`
          : '';
      facts.push({
        id: `${key}.bought`,
        text: `Bought this month, on ${dayText(purchase.occurredAt)}${
          purchase.amount > 0
            ? `, for ${moneyText(purchase.amount, purchase.currency)}`
            : ', for free'
        }${origin}.`,
      });
    }
    const completion = chapter.completions.find((candidate) => candidate.gameId === gameId);
    if (completion && info?.hltbMain && info.hltbMain > 0) {
      const total = gameHoursUntil(world, gameId, end);
      const ratio = total / info.hltbMain;
      // Fuera de esta banda la diferencia es contabilidad (horas sin
      // registrar), no historia: el prompt prohíbe contrastarla.
      if (total > 0 && ratio >= 0.4 && ratio <= 3) {
        const percent = Math.round(ratio * 100);
        facts.push({
          id: `${key}.hltb`,
          text: `Finished it with ${hoursText(total)} on record in total; HowLongToBeat's main story is ${hoursText(info.hltbMain)}, so ${percent}% of the usual time.`,
          figure: { value: `${percent}%`, label: `of the HowLongToBeat time for ${title}` },
        });
      }
    }
    const lastEvent = world.events
      .filter(
        (event) =>
          event.gameId === gameId && isMeaningfulStateEvent(event) && event.occurredAt < end,
      )
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
      .at(-1);
    if (info?.endless) {
      facts.push({ id: `${key}.outcome`, text: 'An endless game: there is no ending to reach.' });
    } else if (lastEvent) {
      const outcome = OUTCOME_TEXT[lastEvent.type] ?? lastEvent.type;
      facts.push({
        id: `${key}.outcome`,
        text: `Where it stood at the end of the month: ${outcome}${
          lastEvent.type !== 'started' ? ` (since ${dayText(eventDayIn(world, lastEvent))})` : ''
        }.`,
      });
    }
    return { title: `Featured game ${key}`, facts };
  });

  // Contexto, siempre precalculado
  const context: RecapFact[] = [];
  const current = metrics.get(year * 12 + month) ?? emptyMetrics();
  const prevKey = year * 12 + month - 1;
  const prev = metrics.get(prevKey);
  const prevLabel = monthLabel(Math.floor(prevKey / 12), prevKey % 12);
  if (hasActivity(prev)) {
    const line = compareLine(`the previous month, ${prevLabel}`, current, prev as MonthMetrics);
    if (line) context.push({ id: 'ctx.prev', text: line });
  } else {
    context.push({
      id: 'ctx.prev',
      text: `The previous month, ${prevLabel}, had no recorded activity.`,
    });
  }
  const yoy = metrics.get((year - 1) * 12 + month);
  if (hasActivity(yoy)) {
    const line = compareLine(
      `the same month a year earlier, ${monthLabel(year - 1, month)}`,
      current,
      yoy as MonthMetrics,
    );
    if (line) context.push({ id: 'ctx.yoy', text: line });
  }
  const ranks = [
    rankFact('ctx.rank.hours', 'hours', 'hours', year, month, metrics),
    rankFact('ctx.rank.finishes', 'finishes', 'finishes', year, month, metrics),
    rankFact('ctx.rank.achievements', 'achievements', 'achievements', year, month, metrics),
  ].filter((fact): fact is RecapFact => fact !== null);
  context.push(...ranks);
  if (chapter.completions.length > 0) {
    const earlier = meaningfulCompletions(world).some(
      (event) => event.occurredAt.getFullYear() === year && event.occurredAt < start,
    );
    if (!earlier) {
      context.push({
        id: 'ctx.firstFinish',
        text: `${chapter.completions[0].title} was your first finish of ${year}.`,
      });
    }
    let yearSoFar = 0;
    for (let m = 0; m <= month; m++) yearSoFar += metrics.get(year * 12 + m)?.finishes ?? 0;
    context.push({
      id: 'ctx.yearFinishes',
      text: `By the end of this month, ${year} had ${plural(yearSoFar, 'finish', 'finishes')} in total.`,
    });
  }

  const sections: RecapSection[] = [
    { title: 'The month', facts: period },
    { title: 'Finishes and decisions, in chronological order', facts: finishes },
    ...featuredSections,
    { title: 'Achievements, grouped by game', facts: achievementFacts(world, unlocks, 'month', 4) },
    { title: 'Purchases', facts: purchaseFacts(world, purchases, 'month') },
    { title: 'Notable moments', facts: momentLine(chapter, world) },
    { title: 'Context (already computed — use exactly as labeled)', facts: context },
  ].filter((section) => section.facts.length > 0);

  const figureIds = sections.flatMap((section) =>
    section.facts.filter((fact) => fact.figure).map((fact) => fact.id),
  );
  const preferred = [
    'period.hours',
    'period.finishes',
    'ach.total',
    'buy.total',
    'period.sessions',
    'g1.hltb',
    'period.games',
  ];
  const defaultNumbers = [
    ...preferred.filter((id) => figureIds.includes(id)),
    ...figureIds.filter((id) => !preferred.includes(id)),
  ].slice(0, 3);

  return {
    scope: 'month',
    scopeKey: chapter.scopeKey,
    periodLabel,
    sections,
    featured,
    awards: [],
    defaultNumbers,
  };
};

// ── Año ─────────────────────────────────────────────────────────────────────

// Los premios del año, elegidos por la app. Cada uno con su hecho citable.
export const computeYearAwards = (year: number, world: RecapWorld): RecapAwardCandidate[] => {
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const awards: RecapAwardCandidate[] = [];

  const hoursByGame = new Map<string, number>();
  for (const session of world.sessions) {
    if (!isMeasured(session)) continue;
    const playDay = playDayOf(session.startedAt);
    if (playDay < start || playDay >= end) continue;
    hoursByGame.set(
      session.gameId,
      (hoursByGame.get(session.gameId) ?? 0) + (session.durationSec ?? 0) / 3600,
    );
  }
  for (const block of world.manualBlocks) {
    if (block.anchor === null || block.anchor < start || block.anchor >= end) continue;
    hoursByGame.set(block.gameId, (hoursByGame.get(block.gameId) ?? 0) + block.hours);
  }
  const mostPlayed = [...hoursByGame.entries()].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  )[0];
  if (mostPlayed && mostPlayed[1] >= 1) {
    awards.push({
      id: 'most_played',
      label: 'Most played',
      gameId: mostPlayed[0],
      subject: titleOf(world, mostPlayed[0]),
      value: hoursFigure(mostPlayed[1]),
      factId: 'award.most_played',
    });
  }

  const yearUnlocks = unlocksIn(world, start, end);
  const rarest = yearUnlocks
    .filter((unlock) => unlock.globalPercent !== null)
    .sort(
      (a, b) => (a.globalPercent ?? 100) - (b.globalPercent ?? 100) || (a.name < b.name ? -1 : 1),
    )[0];
  if (rarest && rarest.globalPercent !== null) {
    awards.push({
      id: 'rarest_feat',
      label: 'Rarest feat',
      gameId: rarest.gameId,
      subject: `${titleOf(world, rarest.gameId)}, “${rarest.name}”`,
      value: percentText(rarest.globalPercent),
      factId: 'award.rarest_feat',
    });
  }

  // Final más rápido: del último 'started' (fecha de día) al final, ambos de
  // día y el final dentro del año.
  let fastest: { gameId: string; days: number } | null = null;
  for (const completion of meaningfulCompletions(world)) {
    if (completion.occurredAt < start || completion.occurredAt >= end) continue;
    if (
      completion.datePrecision !== undefined &&
      completion.datePrecision !== 'day' &&
      completion.datePrecision !== 'datetime'
    )
      continue;
    const started = world.events
      .filter(
        (event) =>
          event.gameId === completion.gameId &&
          event.type === 'started' &&
          isMeaningfulStateEvent(event) &&
          (event.datePrecision === undefined ||
            event.datePrecision === 'day' ||
            event.datePrecision === 'datetime') &&
          event.occurredAt <= completion.occurredAt,
      )
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0];
    if (!started) continue;
    const days = Math.max(
      1,
      Math.round((completion.occurredAt.getTime() - started.occurredAt.getTime()) / 86_400_000),
    );
    if (!fastest || days < fastest.days) fastest = { gameId: completion.gameId, days };
  }
  if (fastest) {
    awards.push({
      id: 'fastest_finish',
      label: 'Fastest finish',
      gameId: fastest.gameId,
      subject: titleOf(world, fastest.gameId),
      value: plural(fastest.days, 'day'),
      factId: 'award.fastest_finish',
    });
  }

  // Mejor compra: menor coste por hora entre lo comprado este año, con al
  // menos 2 horas registradas en total.
  const yearPurchases = purchasesIn(world, start, end).filter(
    (purchase) => isPurchase(purchase) && purchase.amount > 0,
  );
  let bestBuy: { purchase: RecapPurchase; perHour: number } | null = null;
  for (const purchase of yearPurchases) {
    const hours = gameHoursUntil(world, purchase.gameId, new Date(8.64e15));
    if (hours < 2) continue;
    const perHour = purchase.amount / hours;
    if (!bestBuy || perHour < bestBuy.perHour) bestBuy = { purchase, perHour };
  }
  if (bestBuy) {
    awards.push({
      id: 'best_buy',
      label: 'Best buy',
      gameId: bestBuy.purchase.gameId,
      subject: titleOf(world, bestBuy.purchase.gameId),
      value: `${moneyText(Math.round(bestBuy.perHour * 100) / 100, bestBuy.purchase.currency)}/h`,
      factId: 'award.best_buy',
    });
  }

  const groups = groupAchievements(yearUnlocks);
  if (groups[0] && groups[0].unlocks.length >= 5) {
    awards.push({
      id: 'trophy_haul',
      label: 'Trophy haul',
      gameId: groups[0].gameId,
      subject: titleOf(world, groups[0].gameId),
      value: plural(groups[0].unlocks.length, 'achievement'),
      factId: 'award.trophy_haul',
    });
  }
  return awards;
};

const AWARD_TEXT: Record<string, (award: RecapAwardCandidate) => string> = {
  most_played: (award) => `Award "Most played": ${award.subject}, ${award.value} this year.`,
  rarest_feat: (award) =>
    `Award "Rarest feat": ${award.subject}, held by ${award.value} of players.`,
  fastest_finish: (award) =>
    `Award "Fastest finish": ${award.subject}, from start to credits in ${award.value}.`,
  best_buy: (award) =>
    `Award "Best buy": ${award.subject}, ${award.value} for the hours on record.`,
  trophy_haul: (award) => `Award "Trophy haul": ${award.subject}, ${award.value} this year.`,
};

export const buildYearFacts = (
  chapter: Chapter<string>,
  world: RecapWorld,
  metrics: Map<number, MonthMetrics> = computeMonthMetrics(world),
): RecapFactSheet => {
  const year = chapter.year;
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const unlocks = unlocksIn(world, start, end);
  const purchases = purchasesIn(world, start, end);

  const totals: RecapFact[] = [];
  if (chapter.hours > 0) {
    totals.push({
      id: 'year.hours',
      text: `Time this year: ${hoursText(chapter.hours)}${
        chapter.sessionCount > 0
          ? ` (${hoursText(chapter.hours - chapter.manualHours)} tracked across ${plural(chapter.sessionCount, 'session')}${chapter.manualHours > 0 ? `, ${hoursText(chapter.manualHours)} logged by hand` : ''})`
          : ' logged by hand'
      }.`,
      figure: {
        value: hoursFigure(chapter.hours),
        label: chapter.sessionCount > 0 ? 'played' : 'logged',
      },
    });
  }
  const gamesWithTime = chapter.games.filter((game) => game.hours > 0).length;
  if (gamesWithTime > 0) {
    totals.push({
      id: 'year.games',
      text: `Games with time this year: ${gamesWithTime}.`,
      figure: {
        value: String(gamesWithTime),
        label: gamesWithTime === 1 ? 'game played' : 'games played',
      },
    });
  }
  if (chapter.completions.length > 0) {
    totals.push({
      id: 'year.finishes',
      text: `Total finishes this year: ${chapter.completions.length}. Use this exact number if you state a count — do not count the list yourself.`,
      figure: {
        value: String(chapter.completions.length),
        label: chapter.completions.length === 1 ? 'finish' : 'finishes',
      },
    });
  }
  const started = chapter.stateChanges.filter((change) => change.type === 'started').length;
  const dropped = chapter.stateChanges.filter((change) => change.type === 'dropped').length;
  if (started > 0) {
    totals.push({
      id: 'year.started',
      text: `Games started this year: ${started}.`,
      figure: { value: String(started), label: 'started' },
    });
  }
  if (dropped > 0) {
    totals.push({
      id: 'year.dropped',
      text: `Games dropped this year: ${dropped}.`,
      figure: { value: String(dropped), label: 'dropped' },
    });
  }
  if (chapter.sessionCount > 0) {
    totals.push({
      id: 'year.sessions',
      text: `Sessions this year: ${chapter.sessionCount}.`,
      figure: { value: String(chapter.sessionCount), label: 'sessions' },
    });
  }

  const finishes: RecapFact[] = chapter.completions.map((completion, index) => ({
    id: `finish.${index + 1}`,
    text: `${completion.title} (${dayText(eventDayIn(world, completion))})${
      index === chapter.completions.length - 1 && chapter.completions.length > 1
        ? " — the year's last finish"
        : ''
    }${index === 0 && chapter.completions.length > 1 ? " — the year's first finish" : ''}.`,
  }));

  // El año mes a mes: la materia de los actos.
  const months: RecapFact[] = [];
  for (let m = 0; m < 12; m++) {
    const entry = metrics.get(year * 12 + m);
    if (!hasActivity(entry)) continue;
    const monthStart = new Date(year, m, 1);
    const monthEnd = new Date(year, m + 1, 1);
    const parts: string[] = [];
    if ((entry as MonthMetrics).hours > 0) parts.push(hoursText((entry as MonthMetrics).hours));
    const monthFinishes = chapter.completions.filter(
      (completion) => completion.occurredAt >= monthStart && completion.occurredAt < monthEnd,
    );
    if (monthFinishes.length > 0)
      parts.push(`finished ${monthFinishes.map((c) => c.title).join(', ')}`);
    const monthStarted = chapter.stateChanges.filter(
      (change) =>
        change.type === 'started' &&
        change.occurredAt >= monthStart &&
        change.occurredAt < monthEnd,
    );
    if (monthStarted.length > 0)
      parts.push(
        `started ${monthStarted
          .slice(0, 3)
          .map((c) => c.title)
          .join(', ')}${monthStarted.length > 3 ? ` and ${monthStarted.length - 3} more` : ''}`,
      );
    const monthDropped = chapter.stateChanges.filter(
      (change) =>
        change.type === 'dropped' &&
        change.occurredAt >= monthStart &&
        change.occurredAt < monthEnd,
    );
    if (monthDropped.length > 0)
      parts.push(`dropped ${monthDropped.map((c) => c.title).join(', ')}`);
    if ((entry as MonthMetrics).achievements > 0)
      parts.push(plural((entry as MonthMetrics).achievements, 'achievement'));
    if ((entry as MonthMetrics).purchases > 0)
      parts.push(plural((entry as MonthMetrics).purchases, 'purchase'));
    months.push({ id: `month.${m + 1}`, text: `${monthName(m)}: ${parts.join('; ')}.` });
  }

  const awards = computeYearAwards(year, world);
  const awardFacts: RecapFact[] = awards.map((award) => ({
    id: award.factId,
    text: (
      AWARD_TEXT[award.id] ?? ((a: RecapAwardCandidate) => `${a.label}: ${a.subject}, ${a.value}.`)
    )(award),
  }));

  const context: RecapFact[] = [];
  const sum = (y: number, key: keyof MonthMetrics): number => {
    let total = 0;
    for (let m = 0; m < 12; m++) total += metrics.get(y * 12 + m)?.[key] ?? 0;
    return total;
  };
  const prevYear = year - 1;
  const current: MonthMetrics = {
    hours: sum(year, 'hours'),
    pendingHours: sum(year, 'pendingHours'),
    sessions: sum(year, 'sessions'),
    finishes: sum(year, 'finishes'),
    achievements: sum(year, 'achievements'),
    purchases: sum(year, 'purchases'),
    decisions: sum(year, 'decisions'),
  };
  const previous: MonthMetrics = {
    hours: sum(prevYear, 'hours'),
    pendingHours: sum(prevYear, 'pendingHours'),
    sessions: sum(prevYear, 'sessions'),
    finishes: sum(prevYear, 'finishes'),
    achievements: sum(prevYear, 'achievements'),
    purchases: sum(prevYear, 'purchases'),
    decisions: sum(prevYear, 'decisions'),
  };
  if (hasActivity(previous)) {
    const line = compareLine(String(prevYear), current, previous);
    if (line) context.push({ id: 'ctx.prevYear', text: line });
  }
  // ¿El año con más finales de tu historia hasta entonces?
  if (current.finishes > 0) {
    const years = new Set<number>();
    for (const key of metrics.keys()) years.add(Math.floor(key / 12));
    const earlier = [...years].filter((y) => y < year).map((y) => sum(y, 'finishes'));
    if (earlier.length >= 2 && earlier.every((value) => value < current.finishes)) {
      context.push({
        id: 'ctx.recordFinishes',
        text: `More finishes than any earlier year on record.`,
      });
    }
  }
  let bestMonth: { m: number; hours: number } | null = null;
  for (let m = 0; m < 12; m++) {
    const hours = metrics.get(year * 12 + m)?.hours ?? 0;
    if (hours > 0 && (!bestMonth || hours > bestMonth.hours)) bestMonth = { m, hours };
  }
  if (bestMonth) {
    context.push({
      id: 'ctx.bestMonth',
      text: `The month with the most hours was ${monthName(bestMonth.m)} (${hoursText(bestMonth.hours)}).`,
    });
  }

  const sections: RecapSection[] = [
    { title: 'The year', facts: totals },
    { title: 'Finished, in chronological order', facts: finishes },
    { title: 'Month by month', facts: months },
    { title: 'Awards (chosen by the app — write one line for each)', facts: awardFacts },
    { title: 'Achievements, grouped by game', facts: achievementFacts(world, unlocks, 'year', 4) },
    {
      title: 'Purchases',
      facts: purchaseFacts(world, purchases, 'year').filter((fact) => fact.id === 'buy.total'),
    },
    { title: 'Context (already computed — use exactly as labeled)', facts: context },
  ].filter((section) => section.facts.length > 0);

  const figureIds = sections.flatMap((section) =>
    section.facts.filter((fact) => fact.figure).map((fact) => fact.id),
  );
  const preferred = [
    'year.hours',
    'year.finishes',
    'year.games',
    'ach.total',
    'buy.total',
    'year.started',
    'year.sessions',
    'year.dropped',
  ];
  const defaultNumbers = preferred.filter((id) => figureIds.includes(id)).slice(0, 5);

  return {
    scope: 'year',
    scopeKey: String(year),
    periodLabel: String(year),
    sections,
    featured: [],
    awards,
    defaultNumbers,
  };
};

// ── Meses tranquilos (J3) ──────────────────────────────────────────────────

// Los meses CERRADOS con logros o compras pero sin capítulo narrable. Los
// narrables llegan de fuera (listClosedPeriodsWithActivity) para no repetir
// la regla de qué abre un capítulo.
export const listQuietMonths = (
  world: RecapWorld,
  narratableMonths: ReadonlySet<string>,
  now: Date,
): { year: number; month: number; key: string }[] => {
  const keys = new Set<number>();
  for (const unlock of world.unlocks) keys.add(monthIndex(unlock.unlockedAt));
  for (const purchase of world.purchases) {
    if (isPurchase(purchase) && placesInMonth(purchase.datePrecision))
      keys.add(monthIndex(purchase.occurredAt));
  }
  // Cerrado con la misma vara que los capítulos: el mes de juego de ahora.
  const currentKey = playMonthKeyOf(now);
  return [...keys]
    .filter((key) => key < currentKey)
    .sort((a, b) => a - b)
    .map((key) => {
      const year = Math.floor(key / 12);
      const month = key % 12;
      return { year, month, key: `${year}-${String(month + 1).padStart(2, '0')}` };
    })
    .filter((entry) => !narratableMonths.has(entry.key));
};

export const buildQuietFacts = (year: number, month: number, world: RecapWorld): RecapFactSheet => {
  const { start, end } = scopeRange({ type: 'month', year, month });
  const unlocks = unlocksIn(world, start, end);
  const purchases = monthPurchasesIn(world, start, end);
  const sections: RecapSection[] = [
    { title: 'Achievements, grouped by game', facts: achievementFacts(world, unlocks, 'month', 3) },
    { title: 'Purchases', facts: purchaseFacts(world, purchases, 'month') },
  ].filter((section) => section.facts.length > 0);
  return {
    scope: 'quiet',
    scopeKey: `${year}-${String(month + 1).padStart(2, '0')}`,
    periodLabel: monthLabel(year, month),
    sections,
    featured: [],
    awards: [],
    defaultNumbers: [],
  };
};

// La firma de un mes tranquilo: cuántos logros y qué compras. Mismas reglas
// de estabilidad que canonicalChapterFacts (fechas en local, nada que mueva
// un servidor ajeno como los porcentajes de rareza).
export const quietSignature = (year: number, month: number, world: RecapWorld): string => {
  const { start, end } = scopeRange({ type: 'month', year, month });
  // Purchases only, as before in-game spending reached the recaps: a quiet
  // recap is not redone for it (the stale ones are named in P2-H14).
  const purchases = monthPurchasesIn(world, start, end)
    .filter(isPurchase)
    .map((purchase) => [
      purchase.gameId,
      localDayKey(purchase.occurredAt),
      Math.round(purchase.amount * 100),
    ])
    .sort((a, b) => (String(a) < String(b) ? -1 : 1));
  return JSON.stringify({
    scope: `quiet:${year}-${month + 1}`,
    achievements: unlocksIn(world, start, end).length,
    purchases,
  });
};

// ── Prompt ──────────────────────────────────────────────────────────────────

export const renderFactSheet = (sheet: RecapFactSheet): string => {
  const lines: string[] = [];
  lines.push(
    sheet.scope === 'year'
      ? `Period: the year ${sheet.periodLabel}`
      : `Period: ${sheet.periodLabel} (one month)`,
  );
  if (sheet.featured.length > 0) {
    lines.push(
      `Featured games (use these ids for vignettes): ${sheet.featured
        .map((game) => `${game.key} = ${game.title}`)
        .join('; ')}`,
    );
  }
  for (const section of sheet.sections) {
    lines.push('', `${section.title}:`);
    for (const fact of section.facts) {
      lines.push(
        `[${fact.id}] ${fact.text}${fact.figure ? `  {figure: ${fact.figure.value} ${fact.figure.label}}` : ''}`,
      );
    }
  }
  return lines.join('\n');
};

// ── A STORED RECAP'S FIGURES, TODAY ────────────────────────────────────────
//
// A recap stores the figures it was written with (`numbers`, the awards'
// `value`): a recap from before the per-currency «spent» (516b72f7) said
// «€1,000,000 spent» where the year now spends «€999,940.01». The prose is the
// model's and stays as written; the FIGURES the app paints next to it are
// today's (the same fact, recomputed), and a recap whose figures moved is out
// of date. Its signature (`chapterHash`) does not carry money or the awards, so
// this is the check that sees them. Nothing is regenerated: Settings offers it.

export type RecapFiguresRefresh = {
  numbers: RecapNumber[];
  awards: RecapAward[];
  /** Fact or award ids whose figure is not the stored one (or is gone). */
  changed: string[];
  /**
   * The changed MONEY facts (`buy.*`). These make the recap out of date: the
   * chapter signature does not carry money, while hours and finishes are in it,
   * and an award like «Best buy» moves with every hour played since (its hours
   * are the game's lifetime), so it is refreshed but never marks a recap.
   */
  moneyChanged: string[];
};

export const refreshRecapFigures = (
  stored: { numbers: readonly RecapNumber[]; awards?: readonly RecapAward[] },
  sheet: RecapFactSheet,
): RecapFiguresRefresh => {
  const facts = new Map(allFacts(sheet).map((fact) => [fact.id, fact]));
  const changed: string[] = [];
  const numbers: RecapNumber[] = [];
  for (const number of stored.numbers) {
    const figure = facts.get(number.factId)?.figure;
    if (!figure) {
      // The fact no longer has a figure: nothing true to paint.
      changed.push(number.factId);
      continue;
    }
    if (figure.value !== number.value) changed.push(number.factId);
    numbers.push({ factId: number.factId, value: figure.value, label: figure.label });
  }
  const candidates = new Map(sheet.awards.map((award) => [award.id, award]));
  const awards = (stored.awards ?? []).map((award): RecapAward => {
    const live = candidates.get(award.id);
    // Another winner: the line was written about the stored one, so the award
    // stays as written and the recap is out of date.
    if (!live || live.gameId !== award.gameId) {
      changed.push(award.id);
      return award;
    }
    if (live.value !== award.value) changed.push(award.id);
    return { ...award, value: live.value };
  });
  return { numbers, awards, changed, moneyChanged: changed.filter((id) => id.startsWith('buy.')) };
};
