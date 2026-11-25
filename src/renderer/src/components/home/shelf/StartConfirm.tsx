import { Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../../ui/alert-dialog';

// EMPEZAR UN JUEGO ARRASTRÁNDOLO pide confirmación: lo saca del Plan, y su
// deshacer no le devuelve la fecha de entrada (vuelve con una nueva). Desde
// el botón «Start it» de la caja no se pregunta: ya es un gesto deliberado.
// Mismo diálogo de confirmación que el resto de la app (ui/alert-dialog).
// Se carga con el primer arrastre que lo necesita.

const StartConfirm = ({
  title,
  open,
  onConfirm,
  onCancel,
}: {
  title: string;
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element => (
  <AlertDialog
    open={open}
    onOpenChange={(next) => {
      if (!next) onCancel();
    }}
  >
    <AlertDialogContent
      data-start-confirm
      className="w-full max-w-[440px] gap-0 overflow-hidden rounded-md border border-line-strong bg-overlay p-0 shadow-modal"
    >
      <div className="flex items-center gap-3 border-b border-line px-5.5 py-4.5">
        <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-phosphor/12">
          <Play aria-hidden size={17} className="text-phosphor" />
        </span>
        <AlertDialogTitle className="font-display text-title font-bold text-bone">
          Start {title}?
        </AlertDialogTitle>
      </div>
      <p className="px-5.5 py-5 text-body text-bone">
        It leaves your Plan and goes into your library as Playing.{' '}
        <span className="text-dust">
          You can undo it, but its days in your Plan would start counting again.
        </span>
      </p>
      <AlertDialogFooter className="!mx-0 !mb-0 flex-row justify-end gap-2.5 !border-t border-line !bg-transparent px-5.5 py-4">
        <button
          type="button"
          onClick={onCancel}
          className={cn(secondaryButtonClass, buttonSize.md)}
        >
          Not now
        </button>
        <button type="button" onClick={onConfirm} className={cn(primaryButtonClass, buttonSize.md)}>
          Start it
        </button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export default StartConfirm;
