import { useMemo } from 'react';
import { usePersonalModel } from '../../../../hooks/personalInsights';
import { gameForYouLines } from '../../../../lib/personalInsights';

/** Las líneas «For you» de un juego, sin las que la página ya dice de otra forma. */
export const useGameForYouLines = (
  gameId: string,
  skip: readonly string[] = [],
): ReturnType<typeof gameForYouLines> => {
  const model = usePersonalModel();
  const skipped = skip.join();
  return useMemo(
    () =>
      (model ? gameForYouLines(model, gameId) : []).filter(
        (line) => !skipped.split(',').includes(line.id),
      ),
    [model, gameId, skipped],
  );
};
