// LA CINTA DE ESTADOS DEL HISTORIAL: una barra del primer día con fecha del
// juego hasta hoy, cortada en tramos según el estado en que estuvo en cada
// uno. Lo de antes de su primer cambio de estado es neutro («In your
// library»). Los gastos son marcas encima. Lo que no tiene fecha usable no se
// coloca (sigue en la lista). Con una sola entrada con fecha, no hay cinta.
// Pura.

const DAY_MS = 86_400_000;

export type RibbonPrecision = 'datetime' | 'day' | 'month' | 'year' | 'unknown';

export type RibbonStatus =
  'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';

export type RibbonInput = {
  now: number;
  /** Cuándo entró en Afterplay (siempre con fecha). */
  addedAt: number | null;
  /** Los cambios de estado, en el orden del log (a igual fecha manda ese orden). */
  statuses: readonly { id: string; type: RibbonStatus; at: number; precision: RibbonPrecision }[];
  spends: readonly { id: string; at: number; precision: RibbonPrecision; amount: number }[];
};

export type RibbonStretch = {
  key: string;
  /** El estado del tramo, o 'library' antes del primer cambio. */
  status: RibbonStatus | 'library';
  from: number;
  to: number;
  /** Posición en la barra, de 0 a 1. */
  start: number;
  end: number;
  /** Días enteros que duró (0: el mismo día). */
  days: number;
  /** Sigue hoy. */
  open: boolean;
};

export type RibbonTick = { key: string; at: number; position: number; amount: number };

export type Ribbon = { from: number; to: number; stretches: RibbonStretch[]; ticks: RibbonTick[] };

const dated = (precision: RibbonPrecision): boolean => precision !== 'unknown';

export const buildRibbon = (input: RibbonInput): Ribbon | null => {
  const statuses = input.statuses
    .map((status, index) => ({ ...status, index }))
    .filter((status) => dated(status.precision))
    // Por fecha; a igual instante, el orden del log.
    .sort((a, b) => a.at - b.at || a.index - b.index);
  const spends = input.spends.filter((spend) => dated(spend.precision));
  const instants = [
    ...(input.addedAt !== null ? [input.addedAt] : []),
    ...statuses.map((s) => s.at),
    ...spends.map((s) => s.at),
  ];
  if (instants.length < 2) return null;
  const from = Math.min(...instants);
  const to = Math.max(input.now, ...instants);
  const span = Math.max(1, to - from);
  const position = (at: number): number => Math.min(1, Math.max(0, (at - from) / span));

  const stretches: RibbonStretch[] = [];
  const push = (
    status: RibbonStretch['status'],
    key: string,
    start: number,
    end: number,
    open: boolean,
  ): void => {
    stretches.push({
      key,
      status,
      from: start,
      to: end,
      start: position(start),
      end: position(end),
      days: Math.max(0, Math.round((end - start) / DAY_MS)),
      open,
    });
  };
  const first = statuses[0];
  if (!first) push('library', 'library', from, to, true);
  else if (first.at > from) push('library', 'library', from, first.at, false);
  statuses.forEach((status, index) => {
    const next = statuses[index + 1];
    push(status.type, status.id, status.at, next ? next.at : to, !next);
  });

  return {
    from,
    to,
    stretches,
    ticks: spends
      .map((spend) => ({
        key: spend.id,
        at: spend.at,
        position: position(spend.at),
        amount: spend.amount,
      }))
      .sort((a, b) => a.at - b.at),
  };
};

/** «296 days», «under a day», «1 day». */
export const stretchDays = (days: number): string =>
  days === 0 ? 'under a day' : days === 1 ? '1 day' : `${days} days`;
