import type { GameId, IterationId, StateEventId } from '../../../../../shared/entityIds';
import type { GameDetail, PromotePlannedGameInput } from '../../../../../shared/types';
import { setDownStatus, type PastStatusKey } from '../../../lib/gameStatus';
import {
  applyStatusChange,
  defaultPlatformOf,
  type StatusChangeResult,
} from '../../../lib/statusChange';
import { celebrate } from '../../fx/sparks';
import { idOfPiece } from './piece';
import type { MoveContext, MoveRequest } from './useShelfMoves';
import { ordinal, setDownSay } from './words';

// LOS MOVIMIENTOS DE LA ESTANTERÍA, uno por verbo, con su deshacer. Las
// mutaciones llegan de `useShelfMoves` (las mismas de la ficha y del Plan);
// esto se carga la primera vez que se mueve algo, no con Home.

export type Move = {
  say: string;
  undo: () => Promise<void>;
  /** Lo que se dice al deshacer, si no es «está donde estaba» (porque no lo está del todo). */
  undone?: string;
};

export const promoteInputOf = (detail: GameDetail): PromotePlannedGameInput => {
  // Los mismos valores con los que el modal de promoción del Plan abre
  // prellenado (AddGameModal, modo promote) y nada más: sin horas previas,
  // sin estado inicial (el `started` se escribe después, como en la ficha),
  // sin gasto y sin arte nuevo (null = conservar el que se eligió al planear).
  const iteration = detail.iterations[0];
  return {
    gameId: detail.id,
    endless: detail.endless,
    isEmulated: detail.isEmulated,
    iteration: {
      // Sin playthrough previo, la regla de «Save status» de la ficha (primera
      // plataforma oficial o 'PC'), no 'Steam' para todos (HOM-H8).
      playedPlatform: iteration?.playedPlatform ?? defaultPlatformOf(detail),
      origin: iteration?.origin ?? 'Purchased',
      format: iteration?.format ?? 'digital',
    },
    hoursPlayed: null,
    started: null,
    finished: null,
    initialStatus: null,
    note: null,
    gameNotes: null,
    moneySpent: null,
    moneySpentDate: null,
    executablePath: detail.isEmulated ? null : (detail.executablePath ?? null),
    installDirectory: detail.installDirectory ?? null,
    installSizeBytes: detail.installDirectory ? (detail.installSizeBytes ?? null) : null,
    coverUrl: null,
    heroUrl: null,
    steamGridDbId: null,
    steamAppIdOverride: null,
  };
};

export const perform = async (request: MoveRequest, context: MoveContext): Promise<Move | null> => {
  const {
    shelf,
    bringToFront,
    fetchDetail,
    setPinned,
    reorder,
    promote,
    moveToPlan,
    addIteration,
    deleteIteration,
    addStateEvent,
    deleteStateEvent,
  } = context;
  const { verb, piece, at, origin } = request;

  const detailOf = async (id: string): Promise<GameDetail> => {
    const detail = await fetchDetail(id as GameId);
    if (!detail) throw new Error('This game is no longer in your library.');
    return detail;
  };

  const undoStatus = async (created: {
    eventIds: StateEventId[];
    createdIterationId: IterationId | null;
  }): Promise<void> => {
    for (const eventId of [...created.eventIds].reverse()) {
      await deleteStateEvent.mutateAsync(eventId);
    }
    if (created.createdIterationId) await deleteIteration.mutateAsync(created.createdIterationId);
  };

  const changeStatus = async (id: string, pending: PastStatusKey): Promise<StatusChangeResult> => {
    const detail = await detailOf(id);
    return applyStatusChange(detail, pending, null, { addIteration, addStateEvent });
  };

  const pileIds = shelf.pile.slabs.map((slab) => slab.id);
  const withAt = (ids: readonly string[], id: string, at: number | undefined): string[] => {
    const rest = ids.filter((other) => other !== id);
    rest.splice(Math.max(0, Math.min(at ?? rest.length, rest.length)), 0, id);
    return rest;
  };
  const restoreOrder = async (order: readonly string[]): Promise<void> => {
    if (order.length > 0) await reorder.mutateAsync(order as GameId[]);
  };

  const id = idOfPiece(piece);
  const title = piece.item.title;
  const before = [...pileIds];
  // Terminar o dejar un juego que se juega en ESTE PC cierra su sesión con el
  // tiempo que lleva (shared/playthroughState.ts, closesOpenSession). Deshacer
  // devuelve el estado, no esa sesión: no se reabre con tiempo inventado. Se
  // dice exactamente eso (HOM-H10).
  const liveHere = piece.place === 'hands' && piece.item.live !== null && !piece.item.live.remote;
  const sessionStaysEnded = liveHere
    ? `${title} is back in your hands. Its session stays ended, with the time it had; play it again to start a new one.`
    : undefined;
  switch (verb) {
    case 'start': {
      const wasPinned = piece.place === 'pile';
      const planned = await detailOf(id);
      await promote.mutateAsync(promoteInputOf(planned));
      const created = await changeStatus(id, 'playing');
      bringToFront(id);
      return {
        say:
          piece.place === 'door' || piece.place === 'order'
            ? `${title} went straight from the door into your hands.`
            : `${title} is in your hands. The pile closed up behind it.`,
        undo: async () => {
          await undoStatus(created);
          await moveToPlan.mutateAsync(id as GameId);
          if (wasPinned) {
            await setPinned.mutateAsync({ id: id as GameId, pinned: true });
            await restoreOrder(before);
          }
          bringToFront(null);
        },
        // Deshacer devuelve el juego al Plan, pero con una entrada nueva: la
        // fecha de entrada (y la de fijado) no se pueden restaurar sin tocar
        // lo que se sincroniza. Se dice.
        undone: wasPinned
          ? `${title} is back on the pile. Its days in your Plan start counting again today.`
          : `${title} is back in your Plan. Its days there start counting again today.`,
      };
    }
    case 'pin': {
      await setPinned.mutateAsync({ id: id as GameId, pinned: true });
      const order = withAt(pileIds, id, at);
      await restoreOrder(order);
      return {
        say: `${title} is on the pile, ${ordinal(order.indexOf(id) + 1)} from the top.`,
        undo: async () => {
          await setPinned.mutateAsync({ id: id as GameId, pinned: false });
        },
      };
    }
    case 'reorder':
    case 'top': {
      const order = withAt(pileIds, id, verb === 'top' ? 0 : at);
      if (order.join() === before.join()) return null;
      await restoreOrder(order);
      return {
        say:
          order[0] === id
            ? `${title} is on top of the pile.`
            : `${title} is ${ordinal(order.indexOf(id) + 1)} on the pile.`,
        undo: () => restoreOrder(before),
      };
    }
    case 'unpin': {
      await setPinned.mutateAsync({ id: id as GameId, pinned: false });
      return {
        say: `${title} is off the pile. It stays in your Plan.`,
        undo: async () => {
          await setPinned.mutateAsync({ id: id as GameId, pinned: true });
          await restoreOrder(before);
        },
        // El orden vuelve; la fecha de fijado no (volver a fijar estrena una).
        undone: `${title} is back on the pile, in its place. The pile now counts one pin as made today.`,
      };
    }
    case 'finish': {
      const created = await changeStatus(id, 'beaten');
      celebrate('beaten', { origin: origin ?? null });
      const count = shelf.finished.spines.length + 1;
      return {
        say: `${title} is on the shelf, and its building has its roof: ${count} finished this year.`,
        undo: () => undoStatus(created),
        undone: sessionStaysEnded,
      };
    }
    case 'rest': {
      // Dejarlo sin terminar no es lo mismo para todos (shared/gameStatus.ts):
      // un juego con final se queda On Hold; solo un endless descansa.
      const detail = await detailOf(id);
      const status = setDownStatus(detail.endless);
      const created = await applyStatusChange(detail, status, null, {
        addIteration,
        addStateEvent,
      });
      return {
        say: setDownSay(title, status),
        undo: () => undoStatus(created),
        undone: sessionStaysEnded,
      };
    }
    case 'continue':
    case 'hero':
      return null;
  }
};
