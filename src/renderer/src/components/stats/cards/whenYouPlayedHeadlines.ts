import { playYearOf } from '../../../../../shared/playDay';
import { consistency } from '../../../../../shared/domain/insights/consistency';
import { focus } from '../../../../../shared/domain/insights/focus';
import { biggestDays } from '../../../../../shared/domain/insights/dh/records';
import type { DhSession } from '../../../../../shared/domain/insights/dh/types';
import type { InsightSession, Ms } from '../../../../../shared/domain/insights/types';
import { formatDay, formatHours, formatShare } from '../kit/format';
import { rarityVsHistory, type HeadlineCandidate } from '../kit/headlineScore';
import { versusHistory } from '../kit/phrases';
import { dayKeyToMs, type PeriodYear } from './whenYouPlayedAdapter';

// CANDIDATOS A TITULAR DE «WHEN YOU PLAYED» (A3, A5 y H5). Constructores
// puros: el año elegido frente a TUS otros años con muestra suficiente. Sin
// otro año con el que comparar no hay titular (nada es raro sin historia).
// Con «All time» tampoco: el titular habla del periodo.

const SOURCE = 'when-you-played';

// Años de juego (de 06:00 a 06:00): una noche de Nochevieja es del año viejo.
const yearsOf = (startedAt: readonly number[]): number[] =>
  [...new Set(startedAt.map((at) => playYearOf(at)))].sort((a, b) => a - b);

/** A5: la parte de tus días que jugaste ese año frente a tus otros años. */
export const consistencyHeadline = (
  sessions: readonly InsightSession[],
  now: Ms,
  year: PeriodYear,
): HeadlineCandidate | null => {
  if (year === 'all') return null;
  const current = consistency(sessions, now, year);
  if (!current.sample.enough) return null;
  const history = yearsOf(sessions.map((s) => s.startedAt))
    .filter((other) => other !== year)
    .map((other) => consistency(sessions, now, other))
    .filter((other) => other.sample.enough)
    .map((other) => other.activeShare);
  const comparison = versusHistory(current.activeShare, history, {
    higher: 'highest',
    lower: 'lowest',
  });
  if (!comparison) return null;
  return {
    id: `${SOURCE}.consistency`,
    source: SOURCE,
    rarity: rarityVsHistory(current.activeShare, history),
    text: {
      before: 'You played on ',
      emphasis: `${formatShare(current.activeShare)} of your days`,
      after: `, ${comparison}.`,
    },
  };
};

/** A3: las semanas de un solo juego ese año frente a tus otros años. */
export const focusHeadline = (
  sessions: readonly InsightSession[],
  year: PeriodYear,
): HeadlineCandidate | null => {
  if (year === 'all') return null;
  const current = focus(sessions, year);
  if (!current.sample.enough) return null;
  const history = yearsOf(sessions.map((s) => s.startedAt))
    .filter((other) => other !== year)
    .map((other) => focus(sessions, other))
    .filter((other) => other.sample.enough)
    .map((other) => other.singleGameShare);
  const comparison = versusHistory(current.singleGameShare, history, {
    higher: 'highest',
    lower: 'lowest',
  });
  if (!comparison) return null;
  return {
    id: `${SOURCE}.focus`,
    source: SOURCE,
    rarity: rarityVsHistory(current.singleGameShare, history),
    text: {
      before: '',
      emphasis: formatShare(current.singleGameShare),
      after: ` of your weeks were one-game weeks, ${comparison}.`,
    },
  };
};

/** H5: el día más grande del año frente al de tus otros años. */
export const biggestDayHeadline = (
  sessions: readonly DhSession[],
  year: PeriodYear,
): HeadlineCandidate | null => {
  if (year === 'all') return null;
  const current = biggestDays(sessions, { year, limit: 1 });
  const day = current.days[0];
  if (!current.enough || !day) return null;
  const history = yearsOf(sessions.map((s) => s.startedAt.getTime()))
    .filter((other) => other !== year)
    .map((other) => biggestDays(sessions, { year: other, limit: 1 }))
    .filter((other) => other.enough && other.days[0])
    .map((other) => other.days[0]!.seconds);
  const comparison = versusHistory(day.seconds, history, {
    higher: 'biggest',
    lower: 'smallest',
  });
  if (!comparison) return null;
  return {
    id: `${SOURCE}.biggest-day`,
    source: SOURCE,
    rarity: rarityVsHistory(day.seconds, history),
    text: {
      before: 'Your biggest day: ',
      emphasis: formatHours(day.seconds / 3600),
      after: ` on ${formatDay(dayKeyToMs(day.key))}, ${comparison}.`,
    },
  };
};
