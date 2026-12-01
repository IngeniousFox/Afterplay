import { Flag, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../../ui/alert-dialog';

// LOS ARRASTRES QUE PREGUNTAN ANTES. Mismo diálogo de confirmación que el
// resto de la app (ui/alert-dialog). Se carga con el primer arrastre que lo
// necesita.
//
//   · Empezar un juego arrastrándolo: lo saca del Plan, y su deshacer no le
//     devuelve la fecha de entrada (vuelve con una nueva). Desde el botón
//     «Start it» de la caja no se pregunta: ya es un gesto deliberado.
//   · Terminar arrastrando a la balda un juego que se está jugando ahora
//     (HOM-H10): marcarlo cierra la sesión de este PC con el tiempo que lleva,
//     y Deshacer devuelve el estado pero no reabre esa sesión (no se inventa
//     tiempo). Se dice antes.

export type ConfirmKind =
  { kind: 'start' } | { kind: 'finish'; remote: boolean; deviceName: string | null };

const StartConfirm = ({
  title,
  what,
  open,
  onConfirm,
  onCancel,
}: {
  title: string;
  what: ConfirmKind;
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element => {
  const finish = what.kind === 'finish';
  const Icon = finish ? Flag : Play;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialogContent
        data-start-confirm={finish ? undefined : ''}
        data-finish-confirm={finish ? '' : undefined}
        className="w-full max-w-[440px] gap-0 overflow-hidden rounded-md border border-line-strong bg-overlay p-0 shadow-modal"
      >
        <div className="flex items-center gap-3 border-b border-line px-5.5 py-4.5">
          <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-phosphor/12">
            <Icon aria-hidden size={17} className="text-phosphor" />
          </span>
          <AlertDialogTitle className="font-display text-title font-bold text-bone">
            {finish ? `Finish ${title}?` : `Start ${title}?`}
          </AlertDialogTitle>
        </div>
        <p className="px-5.5 py-5 text-body text-bone">
          {what.kind === 'start' ? (
            <>
              It leaves your Plan and goes into your library as Playing.{' '}
              <span className="text-dust">
                You can undo it, but its days in your Plan would start counting again.
              </span>
            </>
          ) : what.remote ? (
            <>
              It is being played on {what.deviceName ?? 'another device'} right now. It goes on the
              shelf as finished.{' '}
              <span className="text-dust">That device keeps its session going.</span>
            </>
          ) : (
            <>
              It is being played right now. Marking it finished ends this session here, with the
              time so far.{' '}
              <span className="text-dust">
                You can undo the finish, but the session stays ended.
              </span>
            </>
          )}
        </p>
        <AlertDialogFooter className="!mx-0 !mb-0 flex-row justify-end gap-2.5 !border-t border-line !bg-transparent px-5.5 py-4">
          <button
            type="button"
            onClick={onCancel}
            className={cn(secondaryButtonClass, buttonSize.md)}
          >
            Not now
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(primaryButtonClass, buttonSize.md)}
          >
            {finish ? 'Finished it' : 'Start it'}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default StartConfirm;
