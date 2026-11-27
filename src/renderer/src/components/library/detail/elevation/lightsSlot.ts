import type { Spell } from '../../../sessions/tower/towerModel';
import { dayKeyOf, floorKeyOf, type DayKey } from '../../../sessions/tower/towerTime';

// LAS LUCES DEL JUEGO EN SU OVERVIEW (Parte C) y el piso de cada frase. Puro:
// qué pisos se enseñan bajo el pliegue (la última temporada, el día más nuevo
// arriba, ocho como mucho) y a qué piso de la pestaña Sessions lleva una frase
// que nombra un día (con la regla del día de 06:00 a 06:00 del edificio).

export const OVERVIEW_FLOORS = 8;

export type SlotDay = { key: DayKey; seconds: number };

/** La última temporada y sus pisos, del más nuevo al más viejo; null sin temporadas. */
export function latestSpellFloors<D extends SlotDay>(
  days: readonly D[],
  spells: readonly Spell[],
  max = OVERVIEW_FLOORS,
): { spell: Spell; floors: D[]; hidden: number } | null {
  const spell = spells.at(-1);
  if (!spell) return null;
  const all = days.slice(spell.from, spell.to + 1).reverse();
  return { spell, floors: all.slice(0, max), hidden: Math.max(0, all.length - max) };
}

export type NamedDay = {
  at: number;
  precision: 'datetime' | 'day' | 'month' | 'year' | 'unknown';
};

/**
 * El piso del que habla una frase: una hora del reloj cae en su día de juego
 * (06:00 a 06:00); un día sin hora es ese día. Solo si el juego tiene ese piso
 * (entre su primer y su último día con luz); si no, la frase no lleva a nada.
 */
export function floorOfNamedDay(
  day: NamedDay | null | undefined,
  days: readonly SlotDay[],
): DayKey | null {
  if (!day || days.length === 0) return null;
  let key: DayKey;
  if (day.precision === 'datetime') key = floorKeyOf(day.at);
  else if (day.precision === 'day') key = dayKeyOf(new Date(day.at));
  else return null;
  const first = days[0]!.key;
  const last = days.at(-1)!.key;
  return key >= first && key <= last ? key : null;
}
