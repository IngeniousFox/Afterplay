import { useEffect, useMemo, useState } from 'react';
import { useBookcase } from '../../../home/shelf/useBookcase';
import { useShelf } from '../../../home/shelf/useShelf';
import { useDayNow } from '../../../../hooks/useDayNow';
import type { PlotFinished } from './lot';

// LO QUE LA FICHA TOMA DE HOME. Tu ritmo es el mismo que usa la estantería
// (`shelf.pace`): la ratio contra HowLongToBeat, la tarde habitual y las horas
// por semana. Los terminados del mueble (`useBookcase`) dan escala al solar de
// un juego del Plan, y se piden cuando el navegador queda libre: nunca en el
// primer pintado de la ficha.

export type Pace = {
  ratio: number;
  ratioKnown: boolean;
  eveningMin: number | null;
  weekHours: number | null;
};

export const usePace = (): Pace => {
  // La estantería se rehace por minuto; aquí basta con el día de juego (06:00):
  // el ritmo cuenta días jugados.
  const now = useDayNow('play');
  const { shelf } = useShelf(now);
  const { ratio, ratioKnown, eveningMin, weekHours } = shelf.pace;
  return useMemo(
    () => ({ ratio, ratioKnown, eveningMin, weekHours }),
    [ratio, ratioKnown, eveningMin, weekHours],
  );
};

/** true cuando el navegador ha quedado libre tras montar (o al cabo de 1,2 s). */
export const useAfterFirstPaint = (): boolean => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const idle = globalThis.requestIdleCallback;
    if (typeof idle === 'function') {
      const handle = idle(() => setReady(true), { timeout: 1200 });
      return () => globalThis.cancelIdleCallback(handle);
    }
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return ready;
};

/** Las partidas terminadas del mueble, para los vecinos y «Next to yours». */
export const useFinishedGames = (enabled: boolean): PlotFinished[] | null => {
  const { bookcase } = useBookcase(enabled);
  return useMemo(
    () =>
      bookcase
        ? bookcase.books.map((book) => ({
            gameId: book.gameId,
            title: book.title,
            coverUrl: book.coverUrl,
            hours: book.hours,
          }))
        : null,
    [bookcase],
  );
};
