import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { DayKey } from './towerTime';
import type { LegendGame, TowerFacts, UsualWeek } from './towerModel';
import {
  daySpan,
  dayMonth,
  fullDate as fullDateOf,
  hourOf,
  longDay,
  longDuration,
  MONTHS as MONTH_NAMES,
  numberWord,
  plural,
  roundHours,
  shortDay,
  weekdayName,
} from './towerWords';

// LO QUE DICEN LAS LUCES, EN FRASES (sustituyen a las tarjetas de cifras). Cada
// frase lleva el piso al que te lleva, si lo tiene. Puro.

export type SaysRow = {
  label: string;
  value: string;
  /** El piso al que lleva la frase. */
  go: DayKey | null;
  /** O el juego que enciende solo. */
  only?: string;
};

const LENGTH_WORDS = [
  'under half an hour',
  'half an hour to an hour',
  'one to two hours',
  'two to four hours',
  'four hours or more',
];

/**
 * Las frases del alcance. `withGame` nombra el juego de la sentada más larga
 * (en la vista de todos los juegos); `extra` va delante (la ficha: «Came back»).
 */
export function saysRows(
  facts: TowerFacts,
  options: {
    today: Date;
    timeFormat: TimeFormat;
    titleOf: (gameId: string) => string;
    withGame: boolean;
    extra?: SaysRow[];
  },
): SaysRow[] {
  const { today, timeFormat, titleOf, withGame } = options;
  const rows: SaysRow[] = [...(options.extra ?? [])];
  if (facts.sessions === 0) return rows;

  if (withGame && facts.top && facts.games > 1) {
    rows.push({
      label: 'Most light from',
      value: `${titleOf(facts.top.gameId)}, ${Math.round(facts.top.share * 100)}% of the time`,
      go: null,
      only: facts.top.gameId,
    });
  }
  if (facts.hour !== null) {
    rows.push({ label: 'Most light around', value: hourOf(facts.hour, timeFormat), go: null });
  }
  if (facts.run) {
    rows.push({
      label: 'Longest run',
      value:
        facts.run.days === 1
          ? `One day, ${dayMonth(facts.run.to, today)}`
          : `${plural(facts.run.days, 'day')} in a row, ${daySpan(facts.run.from, facts.run.to, today)}`,
      go: facts.run.to,
    });
  }
  if (facts.current && facts.current.days > 1 && facts.current.from !== facts.run?.from) {
    rows.push({
      label: 'Lit right now',
      value: `${plural(facts.current.days, 'day')} in a row, since ${dayMonth(facts.current.from, today)}`,
      go: facts.current.from,
    });
  }
  if (facts.longest) {
    const { light, key } = facts.longest;
    rows.push({
      label: 'Longest sitting',
      value: `${longDuration(light.seconds)}${withGame ? `, ${titleOf(light.gameId)}` : ''}, ${shortDay(key, today)}`,
      go: key,
    });
  }
  if (facts.brightest) {
    rows.push({
      label: 'Brightest day',
      value: `${longDay(facts.brightest.key, today)}, ${longDuration(facts.brightest.seconds)}`,
      go: facts.brightest.key,
    });
  }
  if (facts.dark) {
    rows.push({
      label: 'Longest dark stretch',
      value: `${plural(facts.dark.nights, 'night')}, ${daySpan(facts.dark.from, facts.dark.to, today)}`,
      go: facts.dark.to,
    });
  }
  if (facts.usual > 0) {
    rows.push({
      label: 'A usual sitting',
      value:
        Math.abs(facts.average - facts.usual) >= 300
          ? `${longDuration(facts.usual)}, ${longDuration(facts.average)} on average`
          : longDuration(facts.usual),
      go: null,
    });
  }
  if (facts.sittings >= 4) {
    const max = Math.max(...facts.lengths);
    const index = facts.lengths.indexOf(max);
    rows.push({
      label: 'Most sittings run',
      value: `${LENGTH_WORDS[index]}: ${max} of ${facts.sittings}`,
      go: null,
    });
  }
  return rows;
}

/** «Sundays are the brightest: 40 h in all.» */
export function weekSentence(week: UsualWeek): string {
  if (week.brightest === null) return 'No lights in this view yet.';
  const weekday = weekdayName((week.brightest + 1) % 7);
  return `${weekday}s are the brightest: ${roundHours(week.byWeekday[week.brightest] as number)} in all.`;
}

/** «Came back 8 times, last on 2 October», para un juego de varias temporadas. */
export function cameBackRow(spells: number, lastStart: DayKey, today: Date): SaysRow {
  return {
    label: 'Came back',
    value:
      spells === 1
        ? `Once, on ${dayMonth(lastStart, today)}`
        : `${spells <= 12 ? numberWord(spells).replace(/^./, (c) => c.toUpperCase()) : spells} times, last on ${dayMonth(lastStart, today)}`,
    go: lastStart,
  };
}

export type SignPeriod = 'week' | 'month' | 'year' | 'all';

/**
 * El cartel del tejado: dice QUÉ se mira, no cuánto (las cifras son del
 * marcador). En grande, el periodo («All time», «This week», «November 2026»,
 * «2026») o el juego elegido; debajo, el tramo («since 21 February 2024»,
 * «23 to 29 November»).
 */
export function signLines(options: {
  period: SignPeriod;
  /** El primer y el último día del periodo (claves), o null sin bordes. */
  from: DayKey | null;
  to: DayKey | null;
  /** El primer piso con luz del alcance (para «since …»). */
  since: DayKey | null;
  gameTitle: string | null;
  today: Date;
}): { big: string; small: string } {
  const { period, from, to, since, gameTitle, today } = options;
  const name =
    period === 'all'
      ? 'All time'
      : period === 'week'
        ? 'This week'
        : period === 'year'
          ? String(today.getFullYear())
          : `${MONTH_NAMES[today.getMonth()]} ${today.getFullYear()}`;
  const span =
    period === 'all' || from === null || to === null
      ? since
        ? `since ${fullDateOf(since)}`
        : 'No lights in this view yet'
      : daySpan(from, to, today);
  return gameTitle
    ? { big: gameTitle, small: period === 'all' ? span : `${name}, ${span}` }
    : { big: name, small: span };
}

/** «And 13 more games». */
export const moreGames = (legend: readonly LegendGame[], shown: number): string =>
  `And ${legend.length - shown} more ${legend.length - shown === 1 ? 'game' : 'games'}`;
