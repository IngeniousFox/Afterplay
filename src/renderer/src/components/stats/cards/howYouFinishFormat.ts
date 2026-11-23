import { useCallback, useState } from 'react';
import type { InsightPlaythrough, RateGroup } from '../../../../../shared/domain/insights';
import { outcomeOf } from '../../../../../shared/domain/insights';
import type { DrilldownItem } from '../kit';
import { formatMoney, formatMonthYear, formatShare } from '../kit';
import type { FinishGameRef } from './howYouFinishAdapter';

// AYUDAS SIN COMPONENTES de las tarjetas de «How you finish» (fichero aparte
// para el fast refresh): ancho de las gráficas, filas de tasas, etiquetas y
// constructores del desglose.

export type HBarTone = 'beaten' | 'phosphor' | 'tube' | 'dust';

export type HBarRow = {
  key: string;
  label: string;
  /** 0..1 del ancho de la pista. */
  fraction: number;
  value: string;
  /** Debajo de la etiqueta, pequeño: «31 games». */
  note?: string;
  tone?: HBarTone;
  /** Grupo sin muestra: pista vacía y valor atenuado. */
  muted?: boolean;
};

/**
 * El ancho real de una gráfica SVG, para que sus unidades sean píxeles de
 * pantalla y las etiquetas no encojan con la tarjeta (como BacklogFlowChart).
 */
export const useChartWidth = (
  initial = 520,
): { width: number; measure: (node: Element | null) => (() => void) | undefined } => {
  const [width, setWidth] = useState(initial);
  const measure = useCallback((node: Element | null) => {
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { width, measure };
};

/** Clases de texto de las gráficas SVG (tamaño real: 12 px como mínimo). */
export const svgLabel = 'fill-dust text-[12px]';
export const svgLabelStrong = 'fill-bone text-[12px] font-semibold';

/** Una tasa de terminados como fila: «64%» o «too few» si el grupo no llega. */
export const rateRow = (group: RateGroup, label: string, unit = 'game'): HBarRow => ({
  key: group.key,
  label,
  fraction: group.enough ? group.finishRate : 0,
  value: group.enough ? formatShare(group.finishRate) : 'too few',
  note: `${group.n} ${group.n === 1 ? unit : `${unit}s`}`,
  tone: !group.enough
    ? 'dust'
    : group.finishRate >= 0.6
      ? 'beaten'
      : group.finishRate >= 0.3
        ? 'phosphor'
        : 'dust',
  muted: !group.enough,
});

export const outcomeWord = (pt: InsightPlaythrough): string => {
  const outcome = outcomeOf(pt);
  return outcome === 'completed'
    ? 'Finished'
    : outcome === 'dropped'
      ? 'Dropped'
      : outcome === 'ongoing'
        ? 'In progress'
        : 'Not started';
};

/** Horas en el desglose: «32h», «4.5h». */
export const hoursLabel = (hours: number): string =>
  `${hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10}h`;

/**
 * Filas del desglose a partir de partidas: una por partida (un juego con dos
 * partidas sale dos veces, cada una con lo suyo).
 */
export const playthroughItems = (
  ids: readonly string[],
  playthroughs: readonly InsightPlaythrough[],
  games: ReadonlyMap<string, FinishGameRef>,
  describe: (pt: InsightPlaythrough) => { value?: string; detail?: string },
): DrilldownItem[] => {
  const byId = new Map(playthroughs.map((pt) => [pt.playthroughId, pt]));
  const items: DrilldownItem[] = [];
  for (const id of new Set(ids)) {
    const pt = byId.get(id);
    if (!pt) continue;
    items.push({
      key: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      coverUrl: games.get(pt.gameId)?.coverUrl ?? null,
      ...describe(pt),
    });
  }
  return items;
};

/** «Measured sessions only, since Jul 2026». */
export const measuredSinceLabel = (since: number | null): string =>
  since === null
    ? 'No measured sessions yet'
    : `Measured sessions only, since ${formatMonthYear(since)}`;

/** «Under €5», «€5–15», «Over €30» (la moneda de la app). */
export const priceBandLabel = (from: number, to: number): string => {
  const money = (value: number): string => formatMoney(value).replace(/\.00$/, '');
  if (from === 0) return `Under ${money(to)}`;
  if (!Number.isFinite(to)) return `Over ${money(from)}`;
  return `${money(from)}–${to}`;
};
