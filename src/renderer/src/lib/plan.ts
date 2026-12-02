import type { LucideIcon } from 'lucide-react';
import { Clock3, History, Sparkles, Star } from 'lucide-react';
import { filterQueue, sortHorizon, sortUpNext } from '../../../shared/planShelves';
import type { PlanShelfReaders } from '../../../shared/planShelves';
import { compareTitles } from '../../../shared/titleOrder';
import type { PlannedGameItem } from '../../../shared/types';
import { bestRating } from './ratings';
import { isUnreleased, releaseSortKey } from './releaseDate';

// Las LENTES del Plan (PLAN-TO-PLAY.md §2.4). No son "ordenar por": son
// cuatro PREGUNTAS reales, que es lo que de verdad se le hace a una lista de
// 260 juegos cuando uno se sienta a elegir. De ahí que sean chips a la vista
// y no un desplegable enterrado con "Title A-Z" arriba del todo: el orden
// alfabético no responde a ninguna pregunta que nadie tenga.
export type PlanLens = 'oldest' | 'shortest' | 'best' | 'newest';

export const PLAN_LENSES: {
  id: PlanLens;
  label: string;
  question: string;
  Icon: LucideIcon;
}[] = [
  { id: 'oldest', label: 'Longest waiting', question: 'why is this still here?', Icon: History },
  // Un orden por duración y nada más (regla del dueño): la app nunca invita a
  // elegir juego por el tiempo que tienes esa noche (PLN-H1).
  { id: 'shortest', label: 'Shortest', question: 'how long is each one?', Icon: Clock3 },
  { id: 'best', label: 'Best rated', question: "which one's most worth it?", Icon: Star },
  { id: 'newest', label: 'Just added', question: 'what did I just note down?', Icon: Sparkles },
];

// Los "sin dato" van SIEMPRE al final, en cualquier lente. Un juego sin
// tiempo de HowLongToBeat no es "el más corto" y uno sin notas no es "el
// peor valorado" — tratar un hueco como un cero pondría lo desconocido justo
// en el sitio donde más se mira.
const compareBy = (
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc',
): number | null => {
  if (a === null && b === null) return null;
  if (a === null) return 1;
  if (b === null) return -1;
  if (a === b) return null;
  return direction === 'asc' ? a - b : b - a;
};

// El orden alfabético de la biblioteca (shared/titleOrder, P3-H7).
const byTitle = (a: PlannedGameItem, b: PlannedGameItem): number => compareTitles(a.title, b.title);

export const sortByLens = (games: PlannedGameItem[], lens: PlanLens): PlannedGameItem[] => {
  const sorted = [...games];
  sorted.sort((a, b) => {
    const compared = ((): number | null => {
      switch (lens) {
        case 'oldest':
          return compareBy(a.addedAt.getTime(), b.addedAt.getTime(), 'asc');
        case 'newest':
          return compareBy(a.addedAt.getTime(), b.addedAt.getTime(), 'desc');
        case 'shortest':
          return compareBy(a.hltbMain, b.hltbMain, 'asc');
        case 'best':
          return compareBy(bestRating(a), bestRating(b), 'desc');
      }
    })();
    // Desempate estable por título: sin él, dos juegos añadidos el mismo día
    // (o los dos sin estimación) bailaban de sitio entre repintados.
    return compared ?? byTitle(a, b);
  });
  return sorted;
};

export type PlanSections = {
  // Los fijados a mano, en orden de fijado (el último al final) — §2.2. Las
  // lentes NO los tocan: Up next es una estantería que TÚ has colocado, y
  // reordenarla al cambiar de pregunta sería quitarle justo lo que la hace
  // distinta de la cola.
  upNext: PlannedGameItem[];
  // Lo jugable: todo lo que ya ha salido y no está fijado.
  queue: PlannedGameItem[];
  // Lo que aún no ha salido (§2.5). Aparte porque no compite con lo jugable:
  // no puedes elegirlo esta noche, así que mezclarlo en la cola solo ensucia
  // la decisión. Es espera, no decisión.
  //
  // La ÚNICA de las tres que no es excluyente: un fijado sin salir sale aquí Y
  // en Up next (ver abajo).
  horizon: PlannedGameItem[];
};

// Cómo se lee un PlannedGameItem del escritorio para repartirlo. Es solo la
// traducción a la moneda de aquí (Date donde la PWA tiene milisegundos): QUIÉN
// va a cada estantería lo decide src/shared/planShelves, la misma función que
// usa la PWA. Antes este fichero tenía su propia copia del reparto, con la parte
// sutil del horizonte no excluyente incluida, y solo un test de paridad
// vigilaba que no se separasen.
//
// `now` es el «hoy» de la pantalla (hooks/useDayNow, día de calendario): un
// juego que sale a medianoche pasa del horizonte a la cola con el Plan abierto
// (REL-H1). Sin él, la hora del momento de la llamada.
export const planShelfReaders = (now?: Date): PlanShelfReaders<PlannedGameItem> => ({
  pinnedAt: (game) => game.planPinnedAt?.getTime() ?? null,
  title: (game) => game.title,
  unreleased: (game) => isUnreleased(game, now ?? new Date()),
  releaseSortKey: (game) => releaseSortKey(game),
});

export const PLAN_SHELF_READERS: PlanShelfReaders<PlannedGameItem> = planShelfReaders();

// Lo único que esta pantalla añade al reparto compartido es la LENTE sobre la
// cola: el reparto devuelve la cola en el orden en que entra, y el orden dentro
// de ella es una decisión de cada interfaz (la PWA no tiene lentes). Up next y
// el horizonte salen tal cual de shared — el horizonte incluye también a los
// fijados sin salir, a propósito (ver sortHorizon).
export const splitPlanSections = (
  games: PlannedGameItem[],
  lens: PlanLens,
  now?: Date,
): PlanSections => {
  const readers = planShelfReaders(now);
  return {
    upNext: sortUpNext(games, readers),
    queue: sortByLens(filterQueue(games, readers), lens),
    horizon: sortHorizon(games, readers),
  };
};

/**
 * Las tres cifras de la cabecera del Plan, que suman el Plan entero (P2-H10).
 * «Not out yet» (el horizonte) lleva también a los fijados sin salir, a
 * propósito (sortHorizon); contados ahí y en «Up next» a la vez, las cifras
 * sumaban 62 con 60 juegos. La cifra cuenta los que no están en Up next, y
 * `notOutInUpNext` dice cuántos más hay en la sección, ya contados arriba.
 */
export const planHeaderCounts = <T extends { id: unknown }>(sections: {
  upNext: readonly T[];
  queue: readonly T[];
  horizon: readonly T[];
}): {
  upNextCount: number;
  queueCount: number;
  horizonCount: number;
  notOutInUpNext: number;
} => {
  const pinned = new Set(sections.upNext.map((game) => game.id));
  const horizonCount = sections.horizon.filter((game) => !pinned.has(game.id)).length;
  return {
    upNextCount: sections.upNext.length,
    queueCount: sections.queue.length,
    horizonCount,
    notOutInUpNext: sections.horizon.length - horizonCount,
  };
};

// La lente que pide quien navega hasta /plan con `state: { lens }` (el «Open in
// Plan» de la paleta de Ctrl K). Cualquier otra cosa en el estado se ignora.
/**
 * El aviso de fijar un juego desde la cola (REC-H8): dónde ha ido, porque Up
 * next queda arriba, fuera de la vista. `place` es su puesto (va el último).
 */
export const pinnedSay = (title: string, place: number): string =>
  place === 1
    ? `${title} is Next up, at the top of your Plan.`
    : `${title} is in Up next, number ${place} of ${place}, at the top of your Plan.`;

export const lensFromNavigationState = (state: unknown): PlanLens | null => {
  if (typeof state !== 'object' || state === null || !('lens' in state)) return null;
  const { lens } = state;
  return PLAN_LENSES.some((entry) => entry.id === lens) ? (lens as PlanLens) : null;
};
