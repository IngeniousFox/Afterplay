import { useMemo } from 'react';
import { tagFingerprint } from '../../../../../shared/domain/insights/tagFingerprint';
import { useStatsInsights } from '../../../hooks/stats';
import { toInsightLibrary, toInsightPlaythroughs } from '../../stats/cards/whatYouPlayedAdapter';

// «For you» de Upcoming: las etiquetas que más pesan en tus horas según la
// huella de Stats (B1, `tagFingerprint`, con el mismo adaptador que su
// tarjeta), y las sagas de las que tienes algún juego en la biblioteca. Sin
// muestra suficiente para la huella no hay etiquetas, y el filtro se oculta.

/** Cuántas etiquetas de la huella cuentan como «tuyas». */
export const TASTE_TAGS = 6;

export type UpcomingTaste = {
  /** Vacío si la huella no tiene muestra suficiente. */
  tags: string[];
  tagSet: ReadonlySet<string>;
  /** Colecciones de IGDB de los juegos de tu biblioteca. */
  sagaIds: ReadonlySet<number>;
};

export const useUpcomingTaste = (): UpcomingTaste => {
  const { insights } = useStatsInsights();
  return useMemo(() => {
    const fingerprint = tagFingerprint(toInsightPlaythroughs(insights), toInsightLibrary(insights));
    const tags = fingerprint.sample.enough
      ? fingerprint.played.slice(0, TASTE_TAGS).map((score) => score.tag)
      : [];
    const sagaIds = new Set(
      insights.games
        .filter((game) => !game.planned)
        .flatMap((game) => game.collections.map((collection) => collection.id)),
    );
    return { tags, tagSet: new Set(tags), sagaIds };
  }, [insights]);
};
