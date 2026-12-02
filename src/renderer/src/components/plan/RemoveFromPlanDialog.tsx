import { ListX } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GameDetail } from '../../../../shared/types';
import { planRemovalHold } from '../../lib/heldSessionDeletes';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../ui/alert-dialog';

// QUITAR UN JUEGO DEL PLAN (REC-H5). Lo apuntado por error solo se podía
// quitar con «Delete game», que avisa de sesiones, playthroughs e historial y
// pide escribir el nombre. Una entrada sin nada tuyo (planRemoveBlocked) se
// quita con esto: dice qué pasa y se confirma con un clic. Por dentro es el
// mismo borrado (el juego solo existía como entrada del Plan).
export const RemoveFromPlanDialog = ({
  game,
  open,
  onOpenChange,
  onRemoved,
}: {
  game: Pick<GameDetail, 'id' | 'title'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemoved: () => void;
}): React.JSX.Element => {
  const close = (next: boolean): void => onOpenChange(next);
  // V16-4: the removal is held for the toast's «Undo» (planRemovalHold): the
  // Plan stops showing the game at once, and only when the toast runs out is
  // it removed for real. Undo before that has written nothing, so the entry
  // comes back exactly (its note, its place, «On your Plan, since…»).
  const remove = (): void => {
    const { id, title } = game;
    planRemovalHold.hold({ id, label: title, run: () => window.api.games.delete(id) });
    onOpenChange(false);
    onRemoved();
  };
  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent className="w-full max-w-[440px] gap-0 overflow-hidden rounded-md border border-line-strong bg-overlay p-0 shadow-modal">
        <div className="flex items-center gap-3 border-b border-line px-5.5 py-4.5">
          <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-tube/12">
            <ListX aria-hidden size={17} className="text-tube" />
          </span>
          <AlertDialogTitle className="font-display text-title font-bold text-bone">
            Remove from Plan
          </AlertDialogTitle>
        </div>
        <div className="px-5.5 py-5">
          <p data-remove-from-plan-text className="text-body text-bone">
            <span className="font-semibold">{game.title}</span> leaves your Plan, with the note you
            wrote when you planned it. It has no sessions, hours, notes or spending, so nothing else
            is lost. You can undo it for 10 seconds.
          </p>
        </div>
        <AlertDialogFooter className="!mx-0 !mb-0 flex-row justify-end gap-2.5 !border-t border-line !bg-transparent px-5.5 py-4">
          <button
            type="button"
            onClick={() => close(false)}
            className={cn(secondaryButtonClass, buttonSize.md)}
          >
            Cancel
          </button>
          <button type="button" onClick={remove} className={cn(primaryButtonClass, buttonSize.md)}>
            <ListX aria-hidden size={15} />
            Remove from Plan
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
