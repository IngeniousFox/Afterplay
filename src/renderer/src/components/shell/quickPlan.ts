import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { GameId } from '../../../../shared/entityIds';
import { planAddUndoBlocked } from '../../../../shared/planUndo';
import type { GameListItem, IgdbSearchResult } from '../../../../shared/types';
import type { useCreatePlannedGame, useDeleteGame } from '../../hooks/games';
import { queryKeys } from '../../hooks/queryKeys';
import { selectedFromIgdb, type AddDestination } from '../../lib/addGame';
import { savePlannedGameAsIs } from '../library/add-game/handleSave';

// «ADD TO PLAN» DIRECTO DESDE CTRL K: el juego del catálogo, apuntado en el
// Plan sin pasar por el diálogo.
//
// EL ALTA es la del diálogo en modo Plan sin tocar nada: la misma selección
// (selectedFromIgdb) y el mismo envío (savePlannedGameAsIs, al lado del
// guardado del diálogo). El main resuelve lo demás igual por los dos caminos.
//
// EL AVISO dice que está en el Plan, con «Undo». Si el alta tarda, el aviso
// sale antes diciendo que lo está apuntando y luego cambia. Si ya estaba, o
// si falla, lo dice con su porqué.
//
// EL UNDO quita solo ese juego, con el mismo camino que el Plan para quitar un
// juego (games:delete, el de «Delete game») y la misma cautela que el Undo de
// Talk (planAddUndoBlocked): si entre medias ya no es un planeado tal cual,
// no lo borra y dice por qué.

type Deps = {
  queryClient: QueryClient;
  createPlanned: ReturnType<typeof useCreatePlannedGame>;
  deleteGame: ReturnType<typeof useDeleteGame>;
  openGame: (id: GameId, where: AddDestination) => void;
};

// Un alta corta no enseña el «apuntando»: solo si tarda más que esto.
const SLOW_MS = 400;
const UNDO_MS = 10_000;

type Owned = { id: GameId; where: AddDestination };

const ownedIn = (
  igdbId: number,
  library: readonly GameListItem[] | undefined,
  planned: readonly GameListItem[] | undefined,
): Owned | null => {
  const inPlan = planned?.find((game) => game.igdbId === igdbId);
  if (inPlan) return { id: inPlan.id, where: 'plan' };
  const inLibrary = library?.find((game) => game.igdbId === igdbId);
  return inLibrary ? { id: inLibrary.id, where: 'library' } : null;
};

const sayOwned = (title: string, owned: Owned, deps: Deps, id?: string | number): void => {
  toast(
    owned.where === 'plan'
      ? `${title} is already on your Plan.`
      : `${title} is already in your library.`,
    {
      id,
      duration: UNDO_MS,
      action: { label: 'Open', onClick: () => deps.openGame(owned.id, owned.where) },
    },
  );
};

export const planFromCatalog = async (result: IgdbSearchResult, deps: Deps): Promise<void> => {
  const { queryClient } = deps;
  const title = result.title;

  const known = ownedIn(
    result.igdbId,
    queryClient.getQueryData<GameListItem[]>(queryKeys.games.all),
    queryClient.getQueryData<GameListItem[]>(queryKeys.games.planned),
  );
  if (known) {
    sayOwned(title, known, deps);
    return;
  }

  const toastId = `quick-plan-${result.igdbId}-${Date.now()}`;
  const slow = setTimeout(() => {
    toast(`Adding ${title} to your Plan…`, { id: toastId, duration: Infinity });
  }, SLOW_MS);

  let gameId: GameId;
  try {
    const planned = await savePlannedGameAsIs(selectedFromIgdb(result), deps.createPlanned);
    gameId = planned.id;
  } catch (error) {
    clearTimeout(slow);
    console.error('[quick-plan] fallo apuntando en el Plan:', error);
    // ¿Ya estaba? (otro PC, otra ventana o el móvil lo apuntó entre medias.)
    const [library, planned] = await Promise.all([
      queryClient
        .fetchQuery({
          queryKey: queryKeys.games.all,
          queryFn: () => window.api.games.getAll(),
          staleTime: 0,
        })
        .catch(() => undefined),
      queryClient
        .fetchQuery({
          queryKey: queryKeys.games.planned,
          queryFn: () => window.api.games.getPlanned(),
          staleTime: 0,
        })
        .catch(() => undefined),
    ]);
    const owned = ownedIn(result.igdbId, library, planned);
    if (owned) {
      sayOwned(title, owned, deps, toastId);
      return;
    }
    toast.error(`Couldn’t add ${title} to your Plan.`, {
      id: toastId,
      duration: UNDO_MS,
      description: 'Its details couldn’t be fetched from the catalog. Try again in a moment.',
    });
    return;
  }
  clearTimeout(slow);
  offerPlanUndo(gameId, title, deps, toastId);
};

/**
 * El aviso «X is on your Plan» con «Undo» para un juego recién apuntado. Lo usa
 * también Talk: su «Add to Plan» abre el diálogo de alta y el juego entraba
 * sin vuelta atrás (REC-H5), a diferencia del `add_to_plan` que hace Talk solo.
 */
type UndoDeps = Pick<Deps, 'queryClient' | 'deleteGame'> & {
  /** El aviso; sonner salvo en las pruebas. */
  notify?: Pick<typeof toast, 'error'> & ((...args: Parameters<typeof toast>) => unknown);
};

export const offerPlanUndo = (
  gameId: GameId,
  title: string,
  deps: UndoDeps,
  toastId: string = `plan-undo-${gameId}`,
): void => {
  let undone = false;
  const notify = deps.notify ?? toast;
  notify(`${title} is on your Plan`, {
    id: toastId,
    duration: UNDO_MS,
    action: {
      label: 'Undo',
      onClick: () => {
        if (undone) return;
        undone = true;
        void undoPlanned(gameId, title, deps);
      },
    },
  });
};

const undoPlanned = async (gameId: GameId, title: string, deps: UndoDeps): Promise<void> => {
  const notify = deps.notify ?? toast;
  try {
    const game = await deps.queryClient.fetchQuery({
      queryKey: queryKeys.games.detail(gameId),
      queryFn: () => window.api.games.getById(gameId),
      staleTime: 0,
    });
    const blocked = planAddUndoBlocked(game);
    if (blocked) {
      notify.error(`${title} stays on your Plan.`, { description: blocked });
      return;
    }
    await deps.deleteGame.mutateAsync(gameId);
    notify(`${title} is off your Plan again.`);
  } catch (error) {
    notify.error(`Couldn’t undo: ${(error as Error).message}`);
  }
};
