import { formatMoney } from '../../../../lib/format';
import { formatPercent, SITTING_SECONDS, type ElevState } from './model';
import { cap, daysApart, dur, hrs, num, playDayOf, plural, roundH, shortDay } from './words';

// LO QUE DICE EL EDIFICIO, EN FRASES (B2, columna derecha). Un titular en la
// letra grande y una segunda línea en fósforo según el estado, y luego frases
// de etiqueta y valor que sustituyen a la fila de cifras, a la barra de
// HowLongToBeat y al cartel de estado. Puras.

/** Una racha de juego: días con no más de seis noches a oscuras entre medias. */
export const SPELL_DARK_NIGHTS = 6;

export type HeadlineInput = {
  state: ElevState | 'unplayed';
  endless: boolean;
  /** Horas del juego (todas). */
  hours: number;
  /** Horas del último playthrough terminado, para «Finished in». */
  finishedHours: number | null;
  main: number | null;
  ratio: number;
  /** Hay playthroughs anteriores: `hours` son las de este, el de ahora. */
  again?: boolean;
  /**
   * De qué duración habla la segunda línea (`main` son sus horas): la habitual
   * por defecto, o la que se eligió bajo el edificio.
   */
  length?: LengthKey;
};

/** Las tres duraciones de la gente, en el eje del edificio. */
export type LengthKey = 'main' | 'extras' | 'full';

/** Cómo se nombra cada una dentro de una frase. */
const LENGTH_WORDS: Record<LengthKey, { to: string; take: string; you: string }> = {
  main: { to: 'the usual ending', take: '', you: 'for you' },
  extras: { to: 'the extras', take: ' with the extras', you: 'with the extras' },
  full: { to: 'everything', take: ' for everything', you: 'for everything' },
};

/** [titular, segunda línea]; la segunda puede ir vacía. */
export const headline = (input: HeadlineInput): [string, string] => {
  const { hours, main, ratio } = input;
  const words = LENGTH_WORDS[input.length ?? 'main'];
  if (input.state === 'unplayed' || hours <= 0) {
    return [
      input.state === 'unplayed' ? 'Not started yet.' : 'No hours in it yet.',
      main && !input.endless ? `About ${roundH(main * ratio)} ${words.you}, at your pace.` : '',
    ];
  }
  const you = hrs(hours);
  const inWord = input.again ? 'in this time' : 'in';
  if (input.endless) {
    return [`${you}, and no roof.`, 'It has no credits to reach, so its building never gets one.'];
  }
  if (input.state === 'finished') {
    const done = input.finishedHours ?? hours;
    if (!main) return [`Finished in ${hrs(done)}.`, ''];
    const gap = hrs(Math.abs(done - main));
    return [
      `Finished in ${hrs(done)}.`,
      done > main * 1.08
        ? `${gap} more than most people take${words.take}.`
        : done < main * 0.92
          ? `${gap} less than most people take${words.take}.`
          : `About what most people take${words.take}.`,
    ];
  }
  if (input.state === 'dropped') {
    if (!main) return [`${you} ${inWord}, then put down.`, ''];
    return [
      `${you} ${inWord}, then put down.`,
      hours >= main
        ? `${hrs(hours - main)} past ${words.to}.`
        : `${Math.round((hours / main) * 100)}% of the way to ${words.to}.`,
    ];
  }
  if (!main) return [`${you} ${inWord}.`, ''];
  if (hours >= main) return [`${you} ${inWord}.`, `${hrs(hours - main)} past ${words.to}.`];
  // Las otras dos duraciones dicen lo que falta hasta su línea (lo mismo que
  // su botón); la habitual, como siempre, a tu ritmo.
  if (input.length && input.length !== 'main')
    return [`${you} ${inWord}.`, `${hrs(main - hours)} short of ${words.to}.`];
  const left = main * ratio - hours;
  return [
    `${you} ${inWord}.`,
    left < 0.25
      ? `Close to ${words.to}, at your pace.`
      : `About ${hrs(left)} from ${words.to}, at your pace.`,
  ];
};

export type FactSession = { start: number; seconds: number };

export type Spell = { from: number; to: number; days: number; seconds: number };

/** Las rachas de un juego, de la más vieja a la más nueva (por días de juego de 06:00 a 06:00). */
export const spellsOf = (sessions: readonly FactSession[]): Spell[] => {
  const byDay = new Map<number, number>();
  for (const session of sessions) {
    const day = playDayOf(session.start);
    byDay.set(day, (byDay.get(day) ?? 0) + session.seconds);
  }
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
  const spells: Spell[] = [];
  for (const [day, seconds] of days) {
    const current = spells.at(-1);
    if (current && daysApart(current.to, day) - 1 <= SPELL_DARK_NIGHTS) {
      current.to = day;
      current.days += 1;
      current.seconds += seconds;
    } else spells.push({ from: day, to: day, days: 1, seconds });
  }
  return spells;
};

export type FactsInput = {
  now: number;
  endless: boolean;
  finished: boolean;
  /** Las sesiones con hora, en cualquier orden. */
  sessions: readonly FactSession[];
  /** Todas las sesiones (también las sin hora), para contarlas. */
  sessionCount: number;
  hltb: { main: number | null; extras: number | null; full: number | null };
  achievements: {
    unlocked: number;
    total: number;
    rarest: { name: string; percent: number } | null;
  } | null;
  rating: number | null;
  spend: number;
  hours: number;
};

export type Fact = {
  key: string;
  label: string;
  value: string;
  /** El inicio de la sesión de la que habla (para ir a su piso). */
  at?: number;
};

/** «Most people take»: «12 h. With the extras, 23 h; everything, 35 h». */
export const mostPeopleTake = (hltb: FactsInput['hltb']): string | null => {
  const head = hltb.main ? roundH(hltb.main) : null;
  const rest: string[] = [];
  if (hltb.extras) rest.push(`with the extras, ${roundH(hltb.extras)}`);
  if (hltb.full) rest.push(`everything, ${roundH(hltb.full)}`);
  const tail = rest.join('; ');
  if (!head) return tail ? cap(tail) : null;
  return tail ? `${head}. ${cap(tail)}` : head;
};

export const gameFacts = (input: FactsInput): Fact[] => {
  const { now } = input;
  const facts: Fact[] = [];
  const ordered = [...input.sessions].sort((a, b) => a.start - b.start);
  const sittings = ordered.filter((s) => s.seconds >= SITTING_SECONDS);
  const last = sittings.at(-1) ?? ordered.at(-1);
  if (last)
    facts.push({
      key: 'last',
      label: 'Last sat down',
      value: `${shortDay(playDayOf(last.start), now)}, ${dur(last.seconds)}`,
      at: last.start,
    });
  if (input.sessionCount > 0) {
    const spells = spellsOf(ordered);
    const days = spells.reduce((sum, spell) => sum + spell.days, 0);
    facts.push({
      key: 'came',
      label: 'Came to it',
      value:
        days > 0
          ? `${plural(input.sessionCount, 'session')} over ${plural(days, 'day')}${spells.length > 1 ? `, in ${num(spells.length)} spells` : ''}`
          : plural(input.sessionCount, 'session'),
    });
  }
  const take = input.endless ? null : mostPeopleTake(input.hltb);
  if (take) facts.push({ key: 'take', label: 'Most people take', value: take });
  if (input.achievements && input.achievements.total > 0) {
    const { unlocked, total, rarest } = input.achievements;
    facts.push({
      key: 'achievements',
      label: 'Achievements',
      value: `${unlocked} of ${total}${rarest ? `. Rarest so far: ${rarest.name}, ${formatPercent(rarest.percent)} of players` : ''}`,
    });
  }
  if (input.rating)
    facts.push({ key: 'rating', label: 'You gave it', value: `${input.rating} of 5` });
  if (input.spend > 0) {
    // El euro de la casa, con separador de miles (TRA-H5).
    const money = formatMoney;
    facts.push({
      key: 'paid',
      label: 'Paid',
      value:
        input.hours > 0.05
          ? `${money(input.spend)}, which is ${money(input.spend / input.hours)} an hour${input.finished ? '' : ' so far'}`
          : money(input.spend),
    });
  }
  return facts;
};
