import { hrs, shortDay } from './words';

// LAS CIFRAS DEL PANEL (segunda pasada): lo que la fila de cifras de antes
// daba de un vistazo, otra vez como cifras: tiempo jugado, sesiones, logros,
// gastado, por hora y la última vez. Cada una dice adónde lleva, si lleva a
// algún sitio. Puro: los textos y los destinos; el componente cuenta y pinta.

export type FigureKey =
  | 'played'
  | 'sessions'
  | 'achievements'
  | 'spent'
  | 'perHour'
  | 'last'
  | 'toBeat'
  | 'pace'
  | 'waiting'
  | 'place';

export type PanelFigure = {
  key: FigureKey;
  label: string;
  /** La cifra (para contarla al entrar), o null si no hay dato («—»). */
  value: number | null;
  /** Cómo se escribe la cifra. */
  format: (value: number) => string;
  /** Adónde lleva: su pestaña, el gasto o el piso de ese día. */
  goes: 'sessions' | 'achievements' | 'spend' | 'day' | null;
  /** Una línea pequeña bajo la etiqueta (la sesión en marcha). */
  hint?: string;
};

const money = (value: number): string => `€${value.toFixed(2)}`;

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

/** Las cifras del panel de un juego del Plan. */
export const planFigures = (input: {
  now: number;
  main: number | null;
  yours: number | null;
  plannedAt: number;
  achievementsToEarn: number | null;
  spent: number;
  place: number | null;
}): PanelFigure[] => {
  const waitingDays = Math.max(0, (input.now - input.plannedAt) / 86_400_000);
  const figures: PanelFigure[] = [
    {
      key: 'toBeat',
      label: 'To beat',
      value: input.main,
      format: (value) => `${Math.max(1, Math.round(value))} h`,
      goes: null,
    },
    {
      key: 'pace',
      label: 'At your pace',
      value: input.yours,
      format: (value) => `${Math.max(1, Math.round(value))} h`,
      goes: null,
    },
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
  figures.push(
    {
      key: 'spent',
      label: 'Already spent',
      value: input.spent,
      format: money,
      goes: 'spend',
    },
    {
      key: 'place',
      label: input.place === null ? 'Not in Up next' : 'In Up next',
      value: input.place,
      format: (value) => `#${Math.round(value)}`,
      goes: null,
    },
  );
  return figures;
};

export const gameFigures = (input: {
  now: number;
  hours: number;
  sessions: number;
  achievements: { unlocked: number; total: number } | null;
  spent: number;
  /** Inicio de la última sentada, o null. */
  lastAt: number | null;
  /** Minutos de la sesión en marcha, o null. */
  liveMinutes: number | null;
}): PanelFigure[] => {
  const { now } = input;
  const figures: PanelFigure[] = [
    {
      key: 'played',
      label: 'Time played',
      value: input.hours,
      format: (value) => (value <= 0 ? '0 h' : hrs(value)),
      goes: null,
      hint: input.liveMinutes === null ? undefined : `+${input.liveMinutes} min this sitting`,
    },
    {
      key: 'sessions',
      label: 'Sessions',
      value: input.sessions,
      format: (value) => String(Math.round(value)),
      goes: 'sessions',
    },
  ];
  if (input.achievements && input.achievements.total > 0) {
    const { total } = input.achievements;
    figures.push({
      key: 'achievements',
      label: 'Achievements',
      value: input.achievements.unlocked,
      format: (value) => `${Math.round(value)} of ${total}`,
      goes: 'achievements',
    });
  }
  figures.push(
    {
      key: 'spent',
      label: 'Spent',
      value: input.spent,
      format: money,
      goes: 'spend',
    },
    {
      key: 'perHour',
      label: 'Per hour',
      value: input.spent > 0 && input.hours >= 0.05 ? input.spent / input.hours : null,
      format: money,
      goes: null,
    },
    {
      key: 'last',
      label: 'Last played',
      value: input.lastAt,
      format: (value) => shortDay(value, now).replace(/^\w+ /, ''),
      goes: input.lastAt === null ? null : 'day',
    },
  );
  return figures;
};
