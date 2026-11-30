import { useQueryClient } from '@tanstack/react-query';
import type { GameId } from '../../../../shared/entityIds';
import type { IgdbSearchResult } from '../../../../shared/types';
import { useCreatePlannedGame, useDeleteGame } from '../../hooks/games';
import type { AddDestination } from '../../lib/addGame';

// «Add to Plan» directo desde Ctrl K. Las mutaciones viven aquí, en el armazón
// (RootLayout), porque la paleta se cierra al pulsarlo y su cuerpo se
// desmonta antes de que el alta termine. Lo que hace (el alta, el aviso y el
// Undo) está en quickPlan.ts, que se carga al usarlo: fuera del arranque.
export const useQuickPlan = (
  openGame: (id: GameId, where: AddDestination) => void,
): ((result: IgdbSearchResult) => void) => {
  const queryClient = useQueryClient();
  const createPlanned = useCreatePlannedGame();
  const deleteGame = useDeleteGame();
  return (result) => {
    void import('./quickPlan').then(({ planFromCatalog }) =>
      planFromCatalog(result, { queryClient, createPlanned, deleteGame, openGame }),
    );
  };
};
