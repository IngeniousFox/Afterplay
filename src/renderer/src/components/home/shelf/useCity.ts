import { useMemo } from 'react';
import type { Bookcase } from '../../../../../shared/domain/home/bookcase';
import { buildCity, type City } from '../../../../../shared/domain/home/city';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { useBookcase } from './useBookcase';

// LOS DATOS DE LA CIUDAD DE LA VENTANA: los libros del mueble entero (la misma
// consulta y caché que «Step back», `stats:getInsights`) más lo que ya sabe la
// estantería (lo que tienes en las manos, tu ritmo y lo enchufado), pasados por
// `buildCity`. Devuelve también el mueble, para abrir la caja de un edificio.
//
// `enabled: false` no pide nada: la ciudad no cuenta en el arranque, y la
// escena la enciende cuando Home ya está pintado. Al terminar un juego o
// deshacerlo, el cambio en `state_events` invalida `stats.all` (y con ello los
// hechos de Stats; ver domainQueryKeys.ts), así que el edificio aparece o se va.

export const useCity = (
  enabled: boolean,
  shelf: Shelf,
  leadId: string | null,
): { city: City | null; bookcase: Bookcase | null } => {
  const { bookcase } = useBookcase(enabled);
  const year = new Date(shelf.now).getFullYear();
  const { hands, plugged, pace } = shelf;
  const city = useMemo(
    () =>
      bookcase
        ? buildCity({
            books: bookcase.books,
            hands,
            ratio: pace.ratio,
            plugged,
            year,
            leadId,
          })
        : null,
    [bookcase, hands, plugged, pace.ratio, year, leadId],
  );
  return { city, bookcase };
};
