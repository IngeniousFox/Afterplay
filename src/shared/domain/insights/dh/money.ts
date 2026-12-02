import {
  byDesc,
  calendarDaysBetween,
  currentState,
  fmtHours,
  fmtMoney,
  fmtPercent,
  hoursByGame,
  isDurationPrecision,
  isMonthPrecision,
  localParts,
  median,
  MONTH_NAMES,
  notEnoughSentence,
  pluralize,
  safeRatio,
  sampleOf,
  sentence,
  sum,
  type DhSample,
  type DhSentence,
} from './core';
import type { DhOptions, DhPlaythrough, DhPurchase } from './types';

// CAPÍTULO D: EL DINERO.

const purchaseTotalsByGame = (purchases: readonly DhPurchase[]): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const purchase of purchases) {
    if (!(purchase.amount > 0)) continue;
    totals.set(purchase.gameId, (totals.get(purchase.gameId) ?? 0) + purchase.amount);
  }
  return totals;
};

// ── D1 · El valor de cada compra ───────────────────────────────────────────

export const D1_MIN_GAMES = 5;
// Diagonales de €/h constante que pinta la dispersión.
export const D1_DIAGONALS: readonly number[] = [0.5, 1, 5, 20];
export const D1_LIST_SIZE = 5;

export interface D1Point {
  gameId: string;
  title: string;
  spend: number;
  hours: number;
  measuredHours: number;
  manualHours: number;
  costPerHour: number;
  endless: boolean;
}

export interface D1Result extends DhSample {
  basis: 'registered';
  // Juegos con gasto Y horas: los puntos de la dispersión log-log.
  points: D1Point[];
  // Dominio de los ejes en potencias de 10 (log10), para pintar sin recalcular.
  domain: { spend: [number, number]; hours: [number, number] };
  diagonals: readonly number[];
  bestValue: D1Point[];
  mostExpensive: D1Point[];
  // Juegos con gasto y CERO horas: sin €/h (sería una división por cero).
  unplayed: { gameIds: string[]; spend: number };
  totalSpend: number;
  overallCostPerHour: number | null;
  medianCostPerHour: number | null;
  gameIds: string[];
  sentence: DhSentence;
}

const log10Domain = (values: readonly number[]): [number, number] => {
  if (values.length === 0) return [0, 1];
  const low = Math.floor(Math.log10(Math.min(...values)));
  const high = Math.ceil(Math.log10(Math.max(...values)));
  return [low, high === low ? low + 1 : high];
};

// €/h de cada juego: todo su gasto (compras y gasto dentro) entre todas sus
// horas (medidas + manuales: el coste se amortiza con todo lo jugado, venga
// de donde venga). Sin horas no hay €/h: esos juegos salen aparte.
export const purchaseValue = (
  purchases: readonly DhPurchase[],
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): D1Result => {
  const currency = options.currency ?? 'EUR';
  const spendByGame = purchaseTotalsByGame(purchases);
  const hours = hoursByGame(playthroughs);

  const points: D1Point[] = [];
  const unplayedIds: string[] = [];
  let unplayedSpend = 0;
  let pointHours = 0;
  let pointSpend = 0;
  for (const [gameId, spend] of spendByGame) {
    const game = hours.get(gameId);
    const costPerHour = game ? safeRatio(spend, game.totalHours) : null;
    if (!game || costPerHour === null) {
      unplayedIds.push(gameId);
      unplayedSpend += spend;
      continue;
    }
    pointHours += game.totalHours;
    pointSpend += spend;
    points.push({
      gameId,
      title: game.title,
      spend,
      hours: game.totalHours,
      measuredHours: game.measuredHours,
      manualHours: game.manualHours,
      costPerHour,
      endless: game.endless,
    });
  }
  points.sort(
    byDesc<D1Point>(
      (point) => point.spend,
      (point) => point.gameId,
    ),
  );

  const ascending = [...points].sort(
    (a, b) => a.costPerHour - b.costPerHour || a.gameId.localeCompare(b.gameId),
  );
  const bestValue = ascending.slice(0, D1_LIST_SIZE);
  const mostExpensive = [...ascending].reverse().slice(0, D1_LIST_SIZE);
  const sample = sampleOf(points.length, D1_MIN_GAMES);
  const best = bestValue[0];

  return {
    ...sample,
    basis: 'registered',
    points,
    domain: {
      spend: log10Domain(points.map((point) => point.spend)),
      hours: log10Domain(points.map((point) => point.hours)),
    },
    diagonals: D1_DIAGONALS,
    bestValue,
    mostExpensive,
    unplayed: { gameIds: unplayedIds.sort(), spend: unplayedSpend },
    totalSpend: sum([...spendByGame.values()]),
    overallCostPerHour: safeRatio(pointSpend, pointHours),
    medianCostPerHour: median(points.map((point) => point.costPerHour)),
    gameIds: points.map((point) => point.gameId),
    sentence:
      sample.enough && best
        ? sentence('Your best buy was {title}: {costPerHour} an hour over {hours}.', {
            title: best.title,
            costPerHour: fmtMoney(best.costPerHour, currency),
            hours: fmtHours(best.hours),
          })
        : notEnoughSentence(
            sample,
            'game with spending and hours',
            'games with spending and hours',
          ),
  };
};

// ── D2 · El dinero en juegos que dejaste ───────────────────────────────────

// «Casi sin jugar»: menos de 2 h o menos del 10 % de su HLTB.
export const D2_MAX_HOURS = 2;
export const D2_MAX_HLTB_SHARE = 0.1;
// Mínimo de juegos con gasto y partida cerrada para que la cifra diga algo.
export const D2_MIN_CLOSED_GAMES = 5;

export interface D2Game {
  gameId: string;
  title: string;
  spend: number;
  hours: number;
  hltbMainHours: number | null;
  // Días desde la primera compra con fecha de día; null si no la hay.
  purchaseAgeDays: number | null;
}

export interface D2Result extends DhSample {
  basis: 'reconstructed';
  games: D2Game[];
  totalSpend: number;
  count: number;
  costPerHour: number | null;
  meanPurchaseAgeYears: number | null;
  endlessExcluded: number;
  gameIds: string[];
  sentence: DhSentence;
}

// Juegos con gasto cuya última partida está `dropped` y que se dejaron casi
// sin jugar. Los infinitos van aparte (no se «abandonan»). La antigüedad de
// la compra solo cuenta compras con fecha de día.
export const moneyInBarelyPlayed = (
  purchases: readonly DhPurchase[],
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): D2Result => {
  const currency = options.currency ?? 'EUR';
  const now = options.now ?? new Date();
  const spendByGame = purchaseTotalsByGame(purchases);
  const hours = hoursByGame(playthroughs);

  const byGame = new Map<string, DhPlaythrough[]>();
  for (const playthrough of playthroughs) {
    const list = byGame.get(playthrough.gameId) ?? [];
    list.push(playthrough);
    byGame.set(playthrough.gameId, list);
  }

  let closedGames = 0;
  let endlessExcluded = 0;
  const games: D2Game[] = [];
  for (const [gameId, spend] of spendByGame) {
    const list = byGame.get(gameId);
    const game = hours.get(gameId);
    if (!list || !game) continue;
    if (game.endless) {
      endlessExcluded++;
      continue;
    }
    const states = list.map((playthrough) => currentState(playthrough));
    if (!states.some((state) => state === 'completed' || state === 'dropped')) continue;
    closedGames++;
    // Si alguna partida se terminó, el juego no está «dejado».
    if (states.includes('completed') || !states.includes('dropped')) continue;
    const hltb = list.find((playthrough) => playthrough.hltbMainHours)?.hltbMainHours ?? null;
    const barely =
      game.totalHours < D2_MAX_HOURS ||
      (hltb !== null && hltb > 0 && game.totalHours < hltb * D2_MAX_HLTB_SHARE);
    if (!barely) continue;
    const dated = purchases
      .filter((purchase) => purchase.gameId === gameId && isDurationPrecision(purchase.precision))
      .map((purchase) => purchase.occurredAt.getTime());
    games.push({
      gameId,
      title: game.title,
      spend,
      hours: game.totalHours,
      hltbMainHours: hltb,
      purchaseAgeDays: dated.length
        ? calendarDaysBetween(new Date(Math.min(...dated)), now, options.timeZone)
        : null,
    });
  }
  games.sort(
    byDesc<D2Game>(
      (game) => game.spend,
      (game) => game.gameId,
    ),
  );

  const totalSpend = sum(games.map((game) => game.spend));
  const totalHours = sum(games.map((game) => game.hours));
  const ages = games
    .map((game) => game.purchaseAgeDays)
    .filter((age): age is number => age !== null);
  const sample = sampleOf(closedGames, D2_MIN_CLOSED_GAMES);
  const costPerHour = safeRatio(totalSpend, totalHours);

  let text: DhSentence;
  if (!sample.enough) {
    text = notEnoughSentence(
      sample,
      'finished or dropped game you paid for',
      'finished or dropped games you paid for',
    );
  } else if (games.length === 0) {
    text = sentence('Every game you paid for and dropped got at least {hours} of play.', {
      hours: `${D2_MAX_HOURS} hours`,
    });
  } else if (costPerHour === null) {
    text = sentence('{spend} went on {games} you dropped without playing.', {
      spend: fmtMoney(totalSpend, currency),
      games: pluralize(games.length, 'game', 'games'),
    });
  } else {
    text = sentence(
      '{spend} went on {games} you dropped early. They came out at {costPerHour} an hour.',
      {
        spend: fmtMoney(totalSpend, currency),
        games: pluralize(games.length, 'game', 'games'),
        costPerHour: fmtMoney(costPerHour, currency),
      },
    );
  }

  return {
    ...sample,
    basis: 'reconstructed',
    games,
    totalSpend,
    count: games.length,
    costPerHour,
    meanPurchaseAgeYears: ages.length ? sum(ages) / ages.length / 365.25 : null,
    endlessExcluded,
    gameIds: games.map((game) => game.gameId),
    sentence: text,
  };
};

// ── D3 · Compras frente a gasto dentro del juego ───────────────────────────

export const D3_MIN_IN_GAME = 3;

export interface D3Year {
  year: number;
  purchase: number;
  inGame: number;
}

export interface D3Game {
  gameId: string;
  inGame: number;
  purchase: number;
}

export interface D3Result extends DhSample {
  basis: 'reconstructed';
  // 'none' = no hay ni un gasto dentro del juego apuntado.
  reason: 'ok' | 'none' | 'few';
  years: D3Year[];
  topInGame: D3Game[];
  purchaseTotal: number;
  inGameTotal: number;
  /** Null without spending, or when refunds outweigh the in-game spending. */
  inGameShare: number | null;
  /** Entries with a negative amount: refunds, netted against their type. */
  refunds: number;
  gameIds: string[];
  sentence: DhSentence;
}

export const purchasesVsInGame = (
  purchases: readonly DhPurchase[],
  options: DhOptions = {},
): D3Result => {
  const currency = options.currency ?? 'EUR';
  const years = new Map<number, D3Year>();
  const games = new Map<string, D3Game>();
  // P3-H10: the same entries as «Total spent». A NEGATIVE amount is a refund:
  // money given back, of its own type, so it nets against that type (as the
  // total does) and is counted as an entry of that type. It used to be skipped
  // here and then counted as a purchase in the sentence («all 7 entries are
  // purchases» beside an in-game refund of −59.99).
  let inGameCount = 0;
  let purchaseCount = 0;
  let refundCount = 0;
  for (const purchase of purchases) {
    if (!Number.isFinite(purchase.amount) || purchase.amount === 0) continue;
    if (purchase.amount < 0) refundCount++;
    if (purchase.type !== 'ingame_spend') purchaseCount++;
    const year = localParts(purchase.occurredAt, options.timeZone).year;
    const bucket = years.get(year) ?? { year, purchase: 0, inGame: 0 };
    const game = games.get(purchase.gameId) ?? { gameId: purchase.gameId, inGame: 0, purchase: 0 };
    if (purchase.type === 'ingame_spend') {
      inGameCount++;
      bucket.inGame += purchase.amount;
      game.inGame += purchase.amount;
    } else {
      bucket.purchase += purchase.amount;
      game.purchase += purchase.amount;
    }
    years.set(year, bucket);
    games.set(purchase.gameId, game);
  }
  const yearList = [...years.values()].sort((a, b) => a.year - b.year);
  const purchaseTotal = sum(yearList.map((year) => year.purchase));
  const inGameTotal = sum(yearList.map((year) => year.inGame));
  const topInGame = [...games.values()]
    .filter((game) => game.inGame > 0)
    .sort(
      byDesc<D3Game>(
        (game) => game.inGame,
        (game) => game.gameId,
      ),
    );
  const sample = sampleOf(inGameCount, D3_MIN_IN_GAME);
  const reason = inGameCount === 0 ? 'none' : sample.enough ? 'ok' : 'few';
  const share = inGameTotal < 0 ? null : safeRatio(inGameTotal, purchaseTotal + inGameTotal);

  let text: DhSentence;
  if (reason === 'none') {
    // STA-H7: con una sola entrada, «the 1 entry is a purchase», no «all 1 entry are».
    text = sentence(
      purchaseCount > 0
        ? purchaseCount === 1
          ? 'No in-game spending logged yet: the {count} is a purchase.'
          : 'No in-game spending logged yet: all {count} are purchases.'
        : 'No spending logged yet.',
      { count: pluralize(purchaseCount, 'entry', 'entries') },
    );
  } else if (reason === 'few') {
    text = notEnoughSentence(sample, 'in-game spend', 'in-game spends');
  } else if (inGameTotal <= 0) {
    text = sentence(
      'Refunds outweigh what you spent inside games: in-game spending nets {inGame}.',
      {
        inGame: fmtMoney(inGameTotal, currency),
      },
    );
  } else {
    text = sentence('{share} of your spending went on in-game purchases, {inGame} in total.', {
      share: fmtPercent(share ?? 0),
      inGame: fmtMoney(inGameTotal, currency),
    });
  }

  return {
    ...sample,
    basis: 'reconstructed',
    reason,
    years: yearList,
    topInGame,
    purchaseTotal,
    inGameTotal,
    inGameShare: share,
    refunds: refundCount,
    gameIds: topInGame.map((game) => game.gameId),
    sentence: text,
  };
};

// ── D4 · Tu calendario de compras ──────────────────────────────────────────

export const D4_MIN_PURCHASES = 12;

export interface D4Month {
  // 1-12.
  month: number;
  amount: number;
  count: number;
  purchaseIds: string[];
}

export interface D4Result extends DhSample {
  basis: 'reconstructed';
  months: D4Month[];
  // Los dos meses de más gasto (1-12), de mayor a menor.
  peakMonths: number[];
  peakShare: number | null;
  medianPrice: number | null;
  yearsCovered: number;
  // Compras con fecha de solo año: no se pueden situar en un mes.
  undated: number;
  sentence: DhSentence;
}

// Gasto por mes del AÑO sumando todos los años. Solo compras (`purchase`):
// el precio típico es el de un juego, no el de una microtransacción.
export const purchaseCalendar = (
  purchases: readonly DhPurchase[],
  options: DhOptions = {},
): D4Result => {
  const currency = options.currency ?? 'EUR';
  const months: D4Month[] = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    amount: 0,
    count: 0,
    purchaseIds: [],
  }));
  const prices: number[] = [];
  const years = new Set<number>();
  let undated = 0;
  for (const purchase of purchases) {
    if (purchase.type !== 'purchase' || !(purchase.amount > 0)) continue;
    prices.push(purchase.amount);
    if (!isMonthPrecision(purchase.precision)) {
      undated++;
      continue;
    }
    const parts = localParts(purchase.occurredAt, options.timeZone);
    years.add(parts.year);
    const bucket = months[parts.month - 1];
    bucket.amount += purchase.amount;
    bucket.count++;
    bucket.purchaseIds.push(purchase.id);
  }
  const dated = sum(months.map((month) => month.count));
  const total = sum(months.map((month) => month.amount));
  const peakMonths = [...months]
    .filter((month) => month.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.month - b.month)
    .slice(0, 2)
    .map((month) => month.month);
  const peakShare = safeRatio(sum(peakMonths.map((month) => months[month - 1].amount)), total);
  const medianPrice = median(prices);
  const sample = sampleOf(dated, D4_MIN_PURCHASES);

  let text: DhSentence;
  if (!sample.enough) text = notEnoughSentence(sample, 'dated purchase', 'dated purchases');
  else if (peakMonths.length === 1)
    text = sentence('All your spending lands in {first}. Typical price: {median}.', {
      first: MONTH_NAMES[peakMonths[0] - 1],
      median: fmtMoney(medianPrice ?? 0, currency),
    });
  else
    text = sentence(
      '{first} and {second} are your big months: {share} of your spending. Typical price: {median}.',
      {
        first: MONTH_NAMES[peakMonths[0] - 1],
        second: MONTH_NAMES[peakMonths[1] - 1],
        share: fmtPercent(peakShare ?? 0),
        median: fmtMoney(medianPrice ?? 0, currency),
      },
    );

  return {
    ...sample,
    basis: 'reconstructed',
    months,
    peakMonths,
    peakShare,
    medianPrice,
    yearsCovered: years.size,
    undated,
    sentence: text,
  };
};
