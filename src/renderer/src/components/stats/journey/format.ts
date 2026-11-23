import type { RecapMood } from '../../../../../shared/memory/payload';

// Formatos y temas compartidos por las piezas del Journey.

export const monthLong = (month: number): string =>
  new Date(2020, month, 1).toLocaleDateString('en-US', { month: 'long' });

export const monthShort = (month: number): string =>
  new Date(2020, month, 1).toLocaleDateString('en-US', { month: 'short' });

export const monthYearLabel = (year: number, month: number): string =>
  `${monthLong(month)} ${year}`;

// '2026-06' (scopeKey del recap, mes humano) desde año y mes 0-11.
export const scopeKeyFor = (year: number, month: number): string =>
  `${year}-${String(month + 1).padStart(2, '0')}`;

// La clave de los nodos de mes del Journey (y de los e2e): mes 0-11.
export const monthNodeKey = (year: number, month: number): string => `${year}-${month}`;

export const formatMoney = (amount: number, currency: string | null): string => {
  if (!currency) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
};

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

// El mood del recap tematiza su página: un acento (filo, cifras, comillas) y
// una palabra. Colores de la paleta Fósforo, nunca nuevos.
export const MOOD_THEME: Record<RecapMood, { accent: string; label: string }> = {
  triumphant: { accent: 'var(--color-st-beaten)', label: 'Triumphant' },
  cozy: { accent: 'var(--color-phosphor)', label: 'Cozy' },
  restless: { accent: 'var(--color-st-resting)', label: 'Restless' },
  grinding: { accent: 'var(--color-st-playing)', label: 'Grinding' },
  wandering: { accent: 'var(--color-tube)', label: 'Wandering' },
  quiet: { accent: 'var(--color-st-dropped)', label: 'Quiet' },
};

export const moodAccent = (mood: RecapMood | null | undefined): string =>
  mood ? MOOD_THEME[mood].accent : 'var(--color-phosphor)';

// J6: el Journey filtrado a un juego (lo enlaza la ficha).
export const journeyGameHref = (gameId: string): string =>
  `/stats?view=journey&follow=${encodeURIComponent(gameId)}`;
