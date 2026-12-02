import {
  endsPlaythrough,
  latestRealStateEvent,
  type RealStateEventCandidate,
} from '../playthroughState';
import type { EntityId, EntityIdLike, IterationId } from '../entityIds';
import type { MoneyAmount, MoneyTotals } from '../format';
import type { StateEvent } from '../types';
import { compareRowsByCreation } from './creationOrder';

// EL GASTO DE UN JUEGO Y SU REPARTO ENTRE PLAYTHROUGHS, escrito UNA vez
// (AFTERPLAY-2.0.md §15.2, F-26).
//
// Estaba copiado en getGameById.ts y en worker/src/queries/game.ts, y la copia
// del Worker divergió DOS veces —el escritorio corrigió y el puerto se quedó
// con la versión vieja—: la misma ficha repartía el dinero distinto en el
// móvil que en el PC. Ahora los dos llaman aquí.

// Lo mínimo de un evento de estado para cerrar (o no) la ventana de gasto.
export type SpendStateEvent<Id extends EntityIdLike = EntityId> = RealStateEventCandidate<Id> & {
  type: StateEvent['type'];
};
export type SpendRow = { amount: number; occurredAt: Date; currency?: string | null };

// Cuándo se CERRÓ un playthrough, o null si sigue abierto. Sale del último
// estado REAL (latestRealStateEvent) y no de la última fila del log: ignora
// 'plan_to_play' (historial de intención, nunca estado) y desempata por id,
// así que no depende del ORDER BY de nadie. Con la última fila a secas,
// cualquier juego promovido desde el Plan tenía su plan_to_play —fechado AHORA
// por createPlannedGame— tapando el completed/dropped tecleado con fecha del
// pasado: la ventana del Playthrough 1 no se cerraba nunca y todo el gasto
// posterior (el DLC de años después) se le colgaba a él.
//
// on_hold y resting NO cierran: son pausas, y retomarlas es seguir el mismo
// playthrough (mismo criterio que resolveIterationForPlay).
export const playthroughClosedAt = <Id extends EntityIdLike>(
  events: readonly SpendStateEvent<Id>[],
): Date | null => {
  const latest = latestRealStateEvent(events);
  return latest && endsPlaythrough(latest.type) ? latest.occurredAt : null;
};

// Reparto del gasto entre playthroughs. Los gastos NO llevan iterationId
// (SPEC 4: el gasto es del juego, no de un recorrido concreto), así que se
// infiere por fecha: cada gasto cae en el PRIMER playthrough que seguía
// abierto en su fecha. Uno ya cerrado no puede reclamar gasto ESTRICTAMENTE
// posterior a su cierre — eso pasa al siguiente (o al último si no hay más).
// Un gasto anterior al primer playthrough (el juego comprado semanas antes de
// arrancarlo) cae en ese primero.
//
// El instante del cierre entra TODAVÍA en su propia ventana ('<=' y no '<'),
// y eso es una corrección, no un detalle: la fecha del completed y la del
// gasto se teclean las dos con precisión de día (medianoche), así que comprar
// el DLC el mismo día que te pasas el juego empata exacto. Con el '<' estricto
// ese dinero se le colgaba al playthrough siguiente, que ese día ni existía.
//
// `iterations` tiene que llegar en orden cronológico de creación, que en la
// 2.0 es el de `syncCreated` (F-09: el id no dice cuál se creó después entre
// dos PCs) y en la 1.x, sin `syncCreated`, el de id; se ordena aquí por si
// acaso, para que la regla no dependa del ORDER BY de quien llama. Sin
// playthroughs no hay a quién atribuir nada y el mapa sale vacío (el total del
// juego sigue contando, ver totalSpendOf).
export const assignSpendToPlaythroughs = <Id extends EntityIdLike, Row extends SpendRow>(
  iterations: readonly { id: IterationId<Id>; syncCreated?: string | null }[],
  eventsByIteration: ReadonlyMap<IterationId<Id>, readonly SpendStateEvent<Id>[]>,
  spends: readonly Row[],
): Map<IterationId<Id>, Row[]> => {
  const ordered = [...iterations].sort(compareRowsByCreation);
  const closedAt = ordered.map((iteration) =>
    playthroughClosedAt(eventsByIteration.get(iteration.id) ?? []),
  );

  const rowsByIteration = new Map<IterationId<Id>, Row[]>();
  if (ordered.length === 0) return rowsByIteration;
  for (const spend of spends) {
    let chosen = ordered[0];
    for (let index = 0; index < ordered.length; index++) {
      chosen = ordered[index];
      const terminalAt = closedAt[index];
      if (terminalAt === null || spend.occurredAt.getTime() <= terminalAt.getTime()) break;
    }
    rowsByIteration.set(chosen.id, [...(rowsByIteration.get(chosen.id) ?? []), spend]);
  }
  return rowsByIteration;
};

// The same split as one number per playthrough. It adds amounts across
// currencies: what is SHOWN uses `assignSpendToPlaythroughs` + `moneyTotalsOf`.
export const splitSpendByPlaythrough = <Id extends EntityIdLike>(
  iterations: readonly { id: IterationId<Id>; syncCreated?: string | null }[],
  eventsByIteration: ReadonlyMap<IterationId<Id>, readonly SpendStateEvent<Id>[]>,
  spends: readonly SpendRow[],
): Map<IterationId<Id>, number> =>
  new Map(
    [...assignSpendToPlaythroughs(iterations, eventsByIteration, spends)].map(([id, rows]) => [
      id,
      totalSpendOf(rows),
    ]),
  );

// El gasto total del juego: TODOS sus gastos, tenga playthroughs o no. Un
// juego comprado y sin tocar ha costado dinero aunque no haya a quién
// atribuírselo.
export const totalSpendOf = (spends: readonly { amount: number }[]): number => {
  let total = 0;
  for (const spend of spends) total += spend.amount;
  return total;
};

// Sin horas no hay coste por hora: dividir entre cero daría Infinity, que en
// pantalla es peor que un guion.
export const costPerHourOf = (totalSpend: number, totalHours: number): number | null =>
  totalHours > 0 ? totalSpend / totalHours : null;

// ── «SPENT», ONE DEFINITION (P2-H5, P2-H14) ─────────────────────────────────
//
// What a period «spent» is EVERYTHING paid for games in it: the purchase, DLC
// and in-game spending (`type` 'purchase' and 'ingame_spend'), each in the
// currency it was paid in. A screen that shows a narrower figure (only the
// purchases) has to say so in its label. Without exchange rates the total is
// one amount per currency and is never summed across currencies.

/** The currency of a spend row saved before rows carried one (the 1.x schema). */
export const SPEND_FALLBACK_CURRENCY = 'EUR';

export const moneyTotalsOf = (
  rows: readonly { amount: number; currency?: string | null }[],
): MoneyTotals => {
  // Amounts in different currencies cannot be ranked against each other: the
  // currency used most often goes first, then by code.
  const byCurrency = new Map<string, { amount: number; rows: number }>();
  for (const row of rows) {
    const currency = row.currency || SPEND_FALLBACK_CURRENCY;
    const entry = byCurrency.get(currency) ?? { amount: 0, rows: 0 };
    entry.amount += row.amount;
    entry.rows += 1;
    byCurrency.set(currency, entry);
  }
  return [...byCurrency]
    .filter(([, entry]) => Math.abs(entry.amount) >= 0.005)
    .sort(([codeA, a], [codeB, b]) => b.rows - a.rows || (codeA < codeB ? -1 : 1))
    .map(([currency, entry]) => ({ currency, amount: entry.amount }));
};

/**
 * Cost per hour, per currency: each currency's amount over the SAME hours, so
 * the parts add up to the honest whole («€0.94 + $0.09 an hour» is exactly
 * «€9,120.40 + $861.74» over 9,715h). Null without hours or spend.
 */
export const costPerHourByCurrency = (spent: MoneyTotals, hours: number): MoneyTotals | null =>
  hours > 0 && spent.length > 0
    ? spent.map((total) => ({ currency: total.currency, amount: total.amount / hours }))
    : null;

/**
 * What a spend row is, said: a negative amount is a refund («−€59.99
 * refunded», V19-M2-1), whatever its type; otherwise its type.
 */
export const spendKindLabel = (type: 'purchase' | 'ingame_spend', amount: number): string =>
  amount < 0 ? 'Refunded' : type === 'purchase' ? 'Purchase' : 'In-game spend';

/**
 * A chart with ONE money axis (Spent per month / per year, V19-M2-1): it draws
 * the most-used currency of the range and says the rest apart, never a sum
 * across currencies. `others` are the totals left out of the bars.
 */
export const chartCurrencyOf = (
  rows: readonly { amount: number; currency?: string | null }[],
): { currency: string; others: MoneyTotals } => {
  const totals = moneyTotalsOf(rows);
  const currency = totals[0]?.currency ?? SPEND_FALLBACK_CURRENCY;
  return { currency, others: totals.filter((total) => total.currency !== currency) };
};

/** Whether a spend row is in a chart's currency (`chartCurrencyOf`). */
export const inCurrency = (row: { currency?: string | null }, currency: string): boolean =>
  (row.currency || SPEND_FALLBACK_CURRENCY) === currency;

/** The one currency of a figure, or null when it mixes several (or has none). */
export const singleCurrencyOf = (totals: MoneyTotals): MoneyAmount | null =>
  totals.length === 1 ? (totals[0] as MoneyAmount) : null;

/**
 * Two money figures can only be compared in one currency (P2-H5): the amounts
 * of both when each was paid in the same single currency, else null.
 */
export const comparableMoney = (
  current: MoneyTotals | null,
  previous: MoneyTotals | null,
): { currency: string; current: number; previous: number } | null => {
  const now = current ? singleCurrencyOf(current) : null;
  const before = previous ? singleCurrencyOf(previous) : null;
  return now && before && now.currency === before.currency
    ? { currency: now.currency, current: now.amount, previous: before.amount }
    : null;
};
