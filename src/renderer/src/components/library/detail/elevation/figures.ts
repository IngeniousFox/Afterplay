import { formatMoney } from '../../../../lib/format';
import {
  formatMoneyIn,
  formatMoneyTotals,
  type MoneyTotals,
} from '../../../../../../shared/format';
import { singleCurrencyOf } from '../../../../../../shared/domain/spend';
import { dur, hrs, num, playDayOf, shortDay } from './words';

// LAS CIFRAS DEL PANEL: lo que la fila de cifras de antes daba de un vistazo,
// otra vez como cifras, justo bajo el titular. Ninguna repite el titular (el
// tiempo jugado ya lo dice él: en su sitio va la sentada media), y lo que cada
// frase añadía va en una línea pequeña bajo su cifra («over 12 days, in two
// spells»). Cada una dice adónde lleva, si lleva a algún sitio. Puro.

export type FigureKey =
  'average' | 'sessions' | 'achievements' | 'spent' | 'perHour' | 'last' | 'since' | 'waiting';

export type PanelFigure = {
  key: FigureKey;
  label: string;
  /** La cifra (para contarla al entrar), o null si no hay dato («—»). */
  value: number | null;
  /** Cómo se escribe la cifra. */
  format: (value: number) => string;
  /** Adónde lleva: su pestaña, el gasto o el piso de ese día. */
  goes: 'sessions' | 'achievements' | 'spend' | 'day' | null;
  /** Lo que la frase de antes añadía, en una línea bajo la etiqueta. */
  sub?: string;
};

// El euro de la casa, con separador de miles (TRA-H5).
const money = formatMoney;

// Money in the currencies it was paid in (P2-H5: «Pixel Garden» said €15.00 for
// 15 USD). A plain number is the old EUR figure. One currency counts up like
// any figure; several are written whole («€20.00 + $15.00»), never added.
const moneyCell = (
  spent: number | MoneyTotals,
  perHourOver: number | null = null,
): { value: number | null; format: (value: number) => string } => {
  const totals: MoneyTotals =
    typeof spent === 'number'
      ? spent > 0
        ? [{ currency: 'EUR', amount: spent }]
        : []
      : spent.filter((total) => total.amount > 0);
  const shown =
    perHourOver === null
      ? totals
      : totals.map((total) => ({ currency: total.currency, amount: total.amount / perHourOver }));
  const only = singleCurrencyOf(shown);
  if (shown.length === 0) return { value: null, format: money };
  if (only) return { value: only.amount, format: (value) => formatMoneyIn(value, only.currency) };
  return { value: shown[0]!.amount, format: () => formatMoneyTotals(shown) };
};

/** Su sitio en Up next (1 = el primero fijado), o null si no está fijado. */
export const upNextPlace = (
  pinned: readonly { id: string; pinnedAt: number | null }[],
  gameId: string,
): number | null => {
  const order = pinned
    .filter((entry) => entry.pinnedAt !== null)
    .sort((a, b) => (a.pinnedAt as number) - (b.pinnedAt as number) || a.id.localeCompare(b.id));
  const index = order.findIndex((entry) => entry.id === gameId);
  return index < 0 ? null : index + 1;
};

/** «4 months», «12 days», «a year»: cuánto lleva esperando en el Plan. */
export const waitingWords = (days: number): string => {
  if (days < 1) return 'Today';
  if (days < 45) return `${Math.round(days)} ${Math.round(days) === 1 ? 'day' : 'days'}`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${months} months`;
  const years = Math.round((days / 365.25) * 10) / 10;
  return years === 1 ? '1 year' : `${years} years`;
};

/**
 * Las cifras de un juego del Plan, bajo su titular (sin «to beat» ni «a tu
 * ritmo»: los dice el titular). Desde cuándo lo dice la cabecera y su sitio en
 * Up next el panel: aquí no se repiten. Sin gasto no hay cifra de gastado
 * (apuntar uno está en el panel, «Add spend»).
 */
export const planFigures = (input: {
  now: number;
  plannedAt: number;
  achievementsToEarn: number | null;
  /** Per currency (`GameDetail.spentBy`); a number is EUR. */
  spent: number | MoneyTotals;
}): PanelFigure[] => {
  const waitingDays = Math.max(0, (input.now - input.plannedAt) / 86_400_000);
  const figures: PanelFigure[] = [
    {
      key: 'waiting',
      label: 'Waiting',
      value: waitingDays,
      format: waitingWords,
      goes: null,
    },
  ];
  if (input.achievementsToEarn !== null)
    figures.push({
      key: 'achievements',
      label: 'Achievements to earn',
      value: input.achievementsToEarn,
      format: (value) => String(Math.round(value)),
      goes: 'achievements',
    });
  const spent = moneyCell(input.spent);
  if (spent.value !== null)
    figures.push({
      key: 'spent',
      label: 'Already spent',
      ...spent,
      goes: 'spend',
    });
  return figures;
};

export const gameFigures = (input: {
  now: number;
  hours: number;
  sessions: number;
  /** Días con luz y rachas (de las sesiones con hora). */
  days: number;
  spells: number;
  /** Sentada media (segundos), de las de dos minutos o más; null sin ninguna. */
  averageSeconds: number | null;
  achievements: {
    unlocked: number;
    total: number;
    rarest: { name: string; percent: string } | null;
  } | null;
  /** Everything paid, per currency (`GameDetail.spentBy`); a number is EUR. */
  spent: number | MoneyTotals;
  /** La última sentada, o null. */
  last: { at: number; seconds: number } | null;
  /** Cuándo entró en la biblioteca: la cifra de un juego sin sesiones. */
  addedAt?: number | null;
}): PanelFigure[] => {
  const { now } = input;
  // Una cifra sin nada que decir no se dibuja: sin sesiones, ni sesiones ni
  // media ni última vez (y en su lugar, desde cuándo lo tienes); sin gasto, ni
  // gastado ni «por hora»; sin horas, sin «por hora».
  const figures: PanelFigure[] = [
    {
      key: 'average',
      label: 'Average sitting',
      value: input.averageSeconds,
      format: (value) => dur(value),
      goes: null,
    },
    {
      key: 'sessions',
      label: 'Sessions',
      value: input.sessions,
      format: (value) => String(Math.round(value)),
      goes: 'sessions',
      // Una sola sesión no tiene tramo («Sessions 1 · over 1 day» con una de
      // menos de un minuto), y varias en un día van «in one day», las palabras
      // de la ficha (lot.ts), nunca «over 1 day».
      sub:
        input.days > 1
          ? `over ${input.days} days${input.spells > 1 ? `, in ${num(input.spells)} spells` : ''}`
          : input.days === 1 && input.sessions > 1
            ? 'in one day'
            : undefined,
    },
  ];
  if (input.achievements && input.achievements.total > 0) {
    const { total, rarest } = input.achievements;
    figures.push({
      key: 'achievements',
      label: 'Achievements',
      value: input.achievements.unlocked,
      format: (value) => `${Math.round(value)} of ${total}`,
      goes: 'achievements',
      sub: rarest ? `rarest: ${rarest.name}, ${rarest.percent}` : undefined,
    });
  }
  // Sin gasto no se dibuja (como en el Plan): «€0.00» no es una cifra, y
  // apuntar uno ya está en la cabecera, «Add spend».
  const spentCell = moneyCell(input.spent);
  const perHourCell = input.hours >= 0.05 ? moneyCell(input.spent, input.hours) : null;
  figures.push(
    {
      key: 'spent',
      label: 'Spent',
      ...spentCell,
      goes: 'spend',
    },
    {
      key: 'perHour',
      label: 'Per hour',
      value: perHourCell?.value ?? null,
      format: perHourCell?.format ?? money,
      goes: null,
    },
    {
      key: 'last',
      label: 'Last played',
      value: input.last?.at ?? null,
      // El día de juego (de 06:00 a 06:00): las 03:05 del miércoles son del martes.
      format: (value) => shortDay(playDayOf(value), now).replace(/^\w+ /, ''),
      goes: input.last === null ? null : 'day',
      sub: input.last ? `for ${hrs(input.last.seconds / 3600)}` : undefined,
    },
  );
  if (input.sessions === 0 && input.addedAt !== undefined && input.addedAt !== null) {
    const days = Math.max(0, Math.floor((now - input.addedAt) / 86_400_000));
    figures.push({
      key: 'since',
      label: 'In your library since',
      value: input.addedAt,
      format: (value) => shortDay(value, now).replace(/^\w+ /, ''),
      goes: null,
      sub: days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'}`,
    });
  }
  return figures.filter(
    (figure) => figure.value !== null && !(figure.key === 'sessions' && figure.value === 0),
  );
};
