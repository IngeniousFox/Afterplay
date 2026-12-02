import { formatMoneyTotals } from '../../../../../shared/format';
import { singleCurrencyOf } from '../../../../../shared/domain/spend';
import { finishedGamesByYear, spentIn } from '../../../../../shared/domain/statsTotals';
import { formatHours, formatShare, formatLongMonthYear } from './format';
import { rarityOfMultiple, rarityVsHistory, type HeadlineCandidate } from './headlineScore';
import { plural, versusHistory } from './phrases';

// LOS PRIMEROS CANDIDATOS A TITULAR, sacados de lo que Stats ya calcula.
// Constructores puros: reciben cifras, devuelven un candidato o null. Las
// tarjetas los registran con `useHeadlineCandidate`. Cada uno compara el
// periodo con TU historia (otros años), nunca con una media ajena.

type Year = number | 'all';

/**
 * Terminados del año frente a tus otros años. Con «All time», tu mejor año.
 * Cuenta JUEGOS con la regla de la tarjeta «Games finished»
 * (`finishedGamesByYear`, P2-H1): antes contaba finales y decía «You finished
 * 40 games» junto a un «Games finished 35».
 */
export const finishesHeadline = (
  events: Parameters<typeof finishedGamesByYear>[0],
  year: Year,
): HeadlineCandidate | null => {
  const byYear = finishedGamesByYear(events);
  if (byYear.size === 0) return null;
  if (year === 'all') {
    const [bestYear, best] = [...byYear].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    if (byYear.size < 2 || best < 2) return null;
    return {
      id: 'what-you-played.finishes',
      source: 'what-you-played',
      rarity: 0.35,
      text: {
        before: 'Your best finishing year was ',
        emphasis: String(bestYear),
        after: `, with ${plural(best, 'game')}.`,
      },
    };
  }
  const value = byYear.get(year) ?? 0;
  if (value === 0) return null;
  const history = [...byYear].filter(([other]) => other !== year).map(([, count]) => count);
  const comparison = versusHistory(value, history);
  return {
    id: 'what-you-played.finishes',
    source: 'what-you-played',
    rarity: rarityVsHistory(value, history),
    text: {
      before: 'You finished ',
      emphasis: plural(value, 'game'),
      after: comparison ? `, ${comparison}.` : '.',
    },
  };
};

/**
 * Gasto del año (`spentIn`: todo lo pagado, P2-H14) frente a tus otros años con
 * gasto. Sin tipos de cambio (P2-H5), solo se compara en una moneda: con dos
 * en el año, la frase da los dos importes y no compara.
 */
export const spendHeadline = (
  events: Parameters<typeof spentIn>[0],
  year: Year,
): HeadlineCandidate | null => {
  if (year === 'all') return null;
  const spent = spentIn(events, year);
  const only = singleCurrencyOf(spent);
  if (spent.length === 0 || (only && only.amount <= 0)) return null;
  const history = only
    ? [...new Set(events.map((event) => event.occurredAt.getFullYear()))]
        .filter((other) => other !== year)
        .map(
          (other) =>
            spentIn(events, other).find((total) => total.currency === only.currency)?.amount ?? 0,
        )
        .filter((amount) => amount > 0)
    : [];
  const value = only?.amount ?? 0;
  const high = only ? rarityVsHistory(value, history) : 0;
  const low = only ? rarityVsHistory(value, history, { direction: 'low' }) : 0;
  const comparison = only
    ? versusHistory(value, history, { higher: 'most', lower: 'least' })
    : null;
  return {
    id: 'what-it-cost.spend',
    source: 'what-you-played',
    rarity: Math.max(high, low) * 0.9,
    text: {
      before: 'You spent ',
      emphasis: formatMoneyTotals(spent),
      after: comparison ? `, ${comparison}.` : '.',
    },
  };
};

/** La sesión más larga del periodo frente a tu sesión habitual (mediana). */
export const longestSessionHeadline = (
  longest: { durationSec: number; gameTitle: string } | null,
  medianSec: number,
): HeadlineCandidate | null => {
  if (!longest || longest.durationSec <= 0 || medianSec <= 0) return null;
  const ratio = longest.durationSec / medianSec;
  if (ratio < 1.5) return null;
  return {
    id: 'when-you-played.longest-session',
    source: 'when-you-played',
    rarity: rarityOfMultiple(ratio, 8) * 0.85,
    text: {
      before: 'Your longest sitting was ',
      emphasis: formatHours(longest.durationSec / 3600),
      after: ` of ${longest.gameTitle}, ${Math.round(ratio)}× your usual session.`,
    },
  };
};

/**
 * El mes más cargado del periodo frente a tus otros meses medidos (todos los
 * años). Solo sesiones medidas: `days` del resumen de sesiones.
 */
export const peakMonthHeadline = (
  days: readonly { dayMs: number; closed: number; seconds: number }[],
  year: Year,
): HeadlineCandidate | null => {
  const byMonth = new Map<number, number>();
  for (const day of days) {
    if (day.closed === 0) continue;
    const date = new Date(day.dayMs);
    const key = date.getFullYear() * 12 + date.getMonth();
    byMonth.set(key, (byMonth.get(key) ?? 0) + day.seconds);
  }
  const inPeriod = [...byMonth].filter(([key]) => year === 'all' || Math.floor(key / 12) === year);
  if (inPeriod.length === 0) return null;
  const [peakKey, peakSeconds] = inPeriod.sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  const history = [...byMonth].filter(([key]) => key !== peakKey).map(([, seconds]) => seconds);
  if (history.length < 2) return null;
  return {
    id: 'when-you-played.peak-month',
    source: 'when-you-played',
    rarity: rarityVsHistory(peakSeconds, history, { minHistory: 3 }) * 0.8,
    text: {
      before: 'Your busiest measured month was ',
      emphasis: formatLongMonthYear(new Date(Math.floor(peakKey / 12), peakKey % 12, 1)),
      after: `, with ${formatHours(peakSeconds / 3600)}.`,
    },
  };
};

/**
 * La cuota del líder del año frente a la del líder de tus otros años: «Hades
 * took 52% of your hours, your deepest dive in any year».
 */
export const leaderShareHeadline = (
  leader: { title: string; share: number } | null,
  otherYearsShares: readonly number[],
  year: Year,
): HeadlineCandidate | null => {
  if (!leader || year === 'all' || leader.share < 0.25) return null;
  const comparison = versusHistory(leader.share, otherYearsShares, {
    higher: 'deepest dive',
    lower: 'most spread-out year',
  });
  const rarity = Math.max(
    rarityVsHistory(leader.share, otherYearsShares),
    leader.share >= 0.6 ? 0.45 : 0,
  );
  return {
    id: 'what-you-played.leader-share',
    source: 'what-you-played',
    rarity,
    text: {
      before: `${leader.title} took `,
      emphasis: formatShare(leader.share),
      after: comparison ? ` of your hours, ${comparison}.` : ' of your hours.',
    },
  };
};
