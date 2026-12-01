import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import type { GameId } from '../../../../../shared/entityIds';
import type { GameDetail } from '../../../../../shared/types';
import {
  useMoveToPlan,
  usePromotePlannedGame,
  useReorderUpNext,
  useSetPlanPinned,
} from '../../../hooks/games';
import { useCreateIteration, useDeleteIteration } from '../../../hooks/iterations';
import { queryKeys } from '../../../hooks/queryKeys';
import { useAddStateEvent, useDeleteStateEvent } from '../../../hooks/stateEvents';
import type { ShelfPiece, ShelfVerb } from './piece';

// MOVER UN JUEGO DE SITIO ES CAMBIAR SU ESTADO, con las MISMAS mutaciones y el
// mismo flujo que la ficha y el Plan:
//
//   · empezar (pila o puerta → manos): promocionar el planeado y dejarlo en
//     Playing, como «Start playing» del Plan más «Save status» de la ficha;
//   · terminar y dejar: `applyStatusChange`, el flujo de
//     «Save status» (lib/statusChange.ts);
//   · fijar, reordenar, quitar de la pila: `useSetPlanPinned` y
//     `useReorderUpNext`, los del Plan.
//
// Cada movimiento devuelve su deshacer, que lo deshace de VERDAD (borra los
// eventos y el playthrough que creó, devuelve al Plan con `useMoveToPlan`,
// restaura el fijado y el orden). El aviso con «Undo» es el de sonner, el de
// toda la app. Qué hace cada verbo está en shelfMoves.ts, que se carga con el
// primer movimiento.

export type MoveRequest = {
  verb: ShelfVerb;
  piece: ShelfPiece;
  /** Dónde va en la pila (fijar o reordenar), contado sin el propio juego. */
  at?: number;
  /** De dónde sale el chispazo al terminar. */
  origin?: Element | null;
};

/** Lo que un movimiento necesita: el estado de la estantería y las mutaciones. */
export type MoveContext = {
  shelf: Shelf;
  bringToFront: (gameId: string | null) => void;
  fetchDetail: (id: GameId) => Promise<GameDetail | null>;
  setPinned: ReturnType<typeof useSetPlanPinned>;
  reorder: ReturnType<typeof useReorderUpNext>;
  promote: ReturnType<typeof usePromotePlannedGame>;
  moveToPlan: ReturnType<typeof useMoveToPlan>;
  addIteration: ReturnType<typeof useCreateIteration>;
  deleteIteration: ReturnType<typeof useDeleteIteration>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
  deleteStateEvent: ReturnType<typeof useDeleteStateEvent>;
};

export const useShelfMoves = ({
  shelf,
  say,
  hush,
  bringToFront,
  onMoved,
}: {
  shelf: Shelf;
  say: (text: string) => void;
  /** Nada que decir: el movimiento no cambió nada (y la línea vuelve a su pie). */
  hush?: () => void;
  bringToFront: (gameId: string | null) => void;
  /** Tras un movimiento hecho (no al deshacerlo): la ciudad celebra un tejado. */
  onMoved?: (request: MoveRequest) => void;
}): { run: (request: MoveRequest) => Promise<void>; busy: boolean } => {
  const queryClient = useQueryClient();
  const context: MoveContext = {
    shelf,
    bringToFront,
    fetchDetail: (id) =>
      queryClient.fetchQuery({
        queryKey: queryKeys.games.detail(id),
        queryFn: () => window.api.games.getById(id),
        staleTime: 0,
      }),
    setPinned: useSetPlanPinned(),
    reorder: useReorderUpNext(),
    promote: usePromotePlannedGame(),
    moveToPlan: useMoveToPlan(),
    addIteration: useCreateIteration(),
    deleteIteration: useDeleteIteration(),
    addStateEvent: useAddStateEvent(),
    deleteStateEvent: useDeleteStateEvent(),
  };
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const run = async (request: MoveRequest): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const title = request.piece.item.title;
    try {
      const { perform } = await import('./shelfMoves');
      const move = await perform(request, context);
      if (!move) {
        hush?.();
        return;
      }
      say(move.say);
      onMoved?.(request);
      let undone = false;
      toast(move.say, {
        duration: 10_000,
        action: {
          label: 'Undo',
          onClick: () => {
            if (undone) return;
            undone = true;
            void move
              .undo()
              .then(() => {
                const back = move.undone ?? `${title} is back where it was.`;
                say(back);
                if (move.undone) toast(back);
              })
              .catch((error: Error) => {
                say(`Couldn’t put ${title} back: ${error.message}`);
                toast.error(`Couldn’t undo: ${error.message}`);
              });
          },
        },
      });
    } catch (error) {
      const message = (error as Error).message;
      say(`Couldn’t move ${title}: ${message}`);
      toast.error(`Couldn’t move ${title}: ${message}`);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return { run, busy };
};
