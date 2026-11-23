// B4 «Tus sagas»: a qué sagas eres fiel y cuáles dejaste a medias.
//
// Saga = colección de IGDB (`igdbCollections`); un juego puede estar en varias.
// Entregas de una saga = juegos de tu biblioteca en esa colección (las que no
// tienes no constan). Por saga: horas totales (manuales incluidas: es un
// total, no un reparto en el tiempo), entregas jugadas (con horas o algún
// estado), terminadas (alguna partida `completed`) y abandonadas (alguna
// `dropped` y ninguna terminada). La próxima entrega sale de `radar_games`.
//
// Solo sagas con al menos `B4_MIN_ENTRIES` entregas en tu biblioteca y una
// jugada: una «saga» de un juego no dice nada de fidelidad. Los `endless`
// cuentan como jugados, pero no como terminados ni abandonados (regla 3).

import { hoursByGame, isStarted, notEnoughLine, outcomeOf, sample, type Sample } from './common';
import type { InsightLibraryGame, InsightPlaythrough, InsightUpcoming, Ms } from './types';

export const B4_MIN_SAGAS = 3;
export const B4_MIN_ENTRIES = 2;

export interface SagaEntry {
  gameId: string;
  title: string;
  releaseDate: Ms | null;
  played: boolean;
  completed: boolean;
  dropped: boolean;
  hours: number;
}

export interface Saga {
  collection: string;
  entries: SagaEntry[];
  played: number;
  completed: number;
  dropped: number;
  hours: number;
  /** Jugadas y ninguna terminada, con al menos un abandono. */
  leftHalfway: boolean;
  next: InsightUpcoming | null;
  gameIds: string[];
}

export interface Sagas {
  sample: Sample;
  sagas: Saga[];
  mostLoyal: Saga | null;
  halfway: Saga[];
}

export const sagas = (
  playthroughs: readonly InsightPlaythrough[],
  library: readonly InsightLibraryGame[],
  upcoming: readonly InsightUpcoming[] = [],
): Sagas => {
  const hours = hoursByGame(playthroughs);
  const byGame = new Map<string, InsightPlaythrough[]>();
  for (const pt of playthroughs) {
    if (!byGame.has(pt.gameId)) byGame.set(pt.gameId, []);
    byGame.get(pt.gameId)!.push(pt);
  }
  const members = new Map<string, Map<string, { title: string }>>();
  const join = (collection: string, gameId: string, title: string): void => {
    if (!members.has(collection)) members.set(collection, new Map());
    members.get(collection)!.set(gameId, { title });
  };
  for (const g of library) for (const c of g.igdbCollections) join(c, g.gameId, g.title);
  for (const pt of playthroughs) for (const c of pt.igdbCollections) join(c, pt.gameId, pt.title);

  const list: Saga[] = [];
  for (const [collection, games] of members) {
    const entries: SagaEntry[] = [...games.entries()].map(([gameId, { title }]) => {
      const pts = byGame.get(gameId) ?? [];
      const outcomes = pts.filter((pt) => !pt.endless).map(outcomeOf);
      const completed = outcomes.includes('completed');
      return {
        gameId,
        title,
        releaseDate: pts[0]?.releaseDate ?? null,
        played: pts.some(isStarted),
        completed,
        dropped: !completed && outcomes.includes('dropped'),
        hours: hours.get(gameId) ?? 0,
      };
    });
    entries.sort(
      (a, b) =>
        (a.releaseDate ?? Number.MAX_SAFE_INTEGER) - (b.releaseDate ?? Number.MAX_SAFE_INTEGER) ||
        a.title.localeCompare(b.title),
    );
    const played = entries.filter((e) => e.played).length;
    if (entries.length < B4_MIN_ENTRIES || played === 0) continue;
    const completed = entries.filter((e) => e.completed).length;
    const dropped = entries.filter((e) => e.dropped).length;
    const next =
      upcoming
        .filter((u) => u.collection === collection)
        .sort((a, b) => (a.releaseDate ?? Infinity) - (b.releaseDate ?? Infinity))[0] ?? null;
    list.push({
      collection,
      entries,
      played,
      completed,
      dropped,
      hours: entries.reduce((sum, e) => sum + e.hours, 0),
      leftHalfway: completed === 0 && dropped > 0,
      next,
      gameIds: entries.map((e) => e.gameId),
    });
  }
  list.sort((a, b) => b.hours - a.hours || a.collection.localeCompare(b.collection));
  const loyal = [...list]
    .filter((s) => s.completed > 0)
    .sort(
      (a, b) =>
        b.completed / b.entries.length - a.completed / a.entries.length || b.hours - a.hours,
    );
  return {
    sample: sample(list.length, B4_MIN_SAGAS),
    sagas: list,
    mostLoyal: loyal[0] ?? null,
    halfway: list.filter((s) => s.leftHalfway),
  };
};

export const describeSagas = (s: Sagas): string => {
  if (!s.sample.enough) return notEnoughLine(s.sample, 'series with two games in your library');
  const parts: string[] = [];
  if (s.mostLoyal)
    parts.push(
      `Your most loyal series: ${s.mostLoyal.collection}, ${s.mostLoyal.completed} of ${s.mostLoyal.entries.length} finished.`,
    );
  if (s.halfway[0]) parts.push(`${s.halfway[0].collection} was left halfway.`);
  return parts.length > 0
    ? parts.join(' ')
    : `You have played ${s.sagas.length} series without finishing one yet.`;
};
