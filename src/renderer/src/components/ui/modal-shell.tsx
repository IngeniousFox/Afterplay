import type { LucideIcon } from 'lucide-react';
import { RotateCcw, X } from 'lucide-react';
import { useEffect } from 'react';
import { wrapTabInModal } from '../../lib/focusWrap';
import { primaryButtonClass, secondaryButtonClass } from '../../lib/styles';
import { cn } from '../../lib/utils';
import { ghostButtonClass } from '../shell/controls';
import { Dialog, DialogContent } from './dialog';

type ModalShellProps = {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  // Icono + color de identidad del modal — mismo lenguaje que FormSection
  // (Add/Edit Game) y SettingsCard: un chip de color junto al título, más un
  // lavado sutil del mismo color de fondo de la cabecera. Opcionales: sin
  // ellos, cabecera neutra de siempre.
  icon?: LucideIcon;
  color?: string;
  // Ancho/alto máximo del modal — cada uno de los 6 modales trae el suyo
  // (w-160/w-135/w-130, max-h-[80vh]/[70vh]); maxHClass es opcional porque
  // Edit Notes no limita altura (su contenido no necesita scroll propio).
  widthClass: string;
  maxHClass?: string;
  // Contenido extra bajo el título, dentro de la misma cabecera — hoy es el
  // subtítulo de Add Game / Assign Session. Si llega, el título y este
  // contenido comparten el mismo div envolvente (igual que hoy); si no,
  // el título va suelto.
  headerExtra?: React.ReactNode;
  // A todo el ancho bajo el título, todavía en la cabecera (no se desplaza con
  // el cuerpo): la pregunta que manda sobre todo lo de abajo (el destino de
  // Add game).
  headerBelow?: React.ReactNode;
  // Clase del cuerpo — por defecto la de los modales con contenido
  // scrollable (Add Game/Edit Game/Change Cover). Los que se salen de ese
  // patrón (Edit Notes sin scroll, Settings con su propio flex-col,
  // Assign Session con su propio padding) pasan la suya exacta.
  bodyClassName?: string;
  footer?: React.ReactNode;
  // Mientras se guarda algo que no se puede deshacer a medias: la X se apaga
  // (Esc y pulsar fuera siguen llegando a onClose, que decide).
  closeDisabled?: boolean;
  // A dónde vuelve el foco al cerrar; sin él, lo que haga Base UI (el control
  // enfocado al abrir). Lo pasa «Add game» (TRA-H2, lib/returnFocus).
  finalFocus?: DialogContentProps['finalFocus'];
  children: React.ReactNode;
};

type DialogContentProps = React.ComponentProps<typeof DialogContent>;

// El cuerpo es lo que se desplaza bajo la cabecera fija del diálogo. Un campo
// que entra en vista (con Tab, o al ir a uno que no vale) se queda con margen
// por encima para que su rótulo, que va encima del campo, también se vea; y
// un poco por debajo, para su aviso.
const DEFAULT_BODY_CLASS = cn(
  'min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5.5 py-5',
  '[&_:is(input,textarea,select,button,[role=combobox],[contenteditable=true])]:scroll-mt-12',
  '[&_:is(input,textarea,select,button,[role=combobox],[contenteditable=true])]:scroll-mb-8',
);

// Shell compartido por los 6 modales de la app (auditoría del refactor de
// UI): mismo Dialog + DialogContent con la clase canónica que todos
// repetían, misma cabecera (título + botón X) y mismo footer opcional —
// cada modal solo aporta lo que le es propio (ancho/alto, contenido,
// footer).
export const ModalShell = ({
  open,
  onClose,
  title,
  icon: Icon,
  color,
  widthClass,
  maxHClass,
  headerExtra,
  headerBelow,
  bodyClassName,
  footer,
  closeDisabled = false,
  finalFocus,
  children,
}: ModalShellProps): React.JSX.Element => {
  const containerClass = [
    'flex',
    maxHClass,
    widthClass,
    // Fósforo: Overlay + Line strong + radio 8; shadow-modal ya trae el filo
    // superior de luz.
    'max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-md border border-line-strong bg-overlay p-0 shadow-modal sm:max-w-[calc(100%-2rem)]',
  ]
    .filter(Boolean)
    .join(' ');

  // Tab da la vuelta dentro del modal en el mismo keydown (lib/focusWrap.ts):
  // la vuelta de Base UI espera a un fotograma y, entre medias, el foco podía
  // salir a la barra de título (ARM-H3, una de tres pasadas por «Add game»).
  useEffect(() => {
    if (!open) return;
    // Una función por modal: con dos abiertos, cerrar uno no quita la del otro.
    const onKeyDown = (event: KeyboardEvent): void => wrapTabInModal(event);
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const titleRow = (
    <div className="flex items-center gap-2.5">
      {Icon && color && (
        <div
          className="flex h-8 w-8 flex-none items-center justify-center rounded-sm"
          style={{ background: `${color}20` }}
        >
          <Icon size={16} style={{ color }} />
        </div>
      )}
      <div className="font-display text-title font-bold text-bone">{title}</div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-modal-shell
        className={containerClass}
        finalFocus={finalFocus}
      >
        {/* flex-none obligatorio: el overflow-hidden (para recortar el
            degradado) anula el min-height:auto de la cabecera, así que sin
            esto flexbox la encoge en modales altos (max-h-[80vh] con mucho
            contenido) y el overflow-hidden recorta el título. */}
        {/* Sin lavado de color: en Fósforo el brillo es solo de las zonas
            héroe; la identidad del modal la lleva el chip del icono. */}
        <div className="relative flex-none border-b border-line">
          <div className="relative flex items-center justify-between gap-3 px-5.5 py-4.5">
            {headerExtra ? (
              // min-w-0: un subtítulo largo baja de línea dentro del diálogo
              // en vez de empujar la X y salirse por el borde (V13-3).
              <div className="min-w-0">
                {titleRow}
                {headerExtra}
              </div>
            ) : (
              titleRow
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={closeDisabled}
              aria-label="Close"
              className="flex h-8.5 w-8.5 flex-none items-center justify-center rounded-sm text-dust outline-hidden transition-[background-color,color,transform,scale] duration-150 hover:bg-bone/6 hover:text-bone focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor active:scale-[.97] active:bg-bone/11 disabled:pointer-events-none disabled:opacity-40"
            >
              <X size={18} />
            </button>
          </div>
          {headerBelow && <div className="relative -mt-1 px-5.5 pb-4">{headerBelow}</div>}
        </div>

        <div className={bodyClassName ?? DEFAULT_BODY_CLASS}>{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-line px-5.5 py-4">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

type ModalFooterProps = {
  onCancel: () => void;
  onSubmit: () => void;
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  icon?: React.ReactNode;
  // Algo del formulario no vale (y lo dice junto al campo): no se puede guardar.
  submitDisabled?: boolean;
  // Hay un borrador o cambios sin guardar que tirar: «Start over», a la
  // izquierda del pie (como en Edit game).
  onStartOver?: () => void;
  // El diálogo se abrió con un borrador de la vez anterior (StartOverButton).
  draftKept?: boolean;
};

/**
 * «Start over» (tira el borrador): un control de verdad, del mismo alto que
 * Cancel y con su icono, pero callado — sin relleno y con borde discontinuo,
 * para no competir con la acción principal. El mismo en Add game, Edit game y
 * Edit notes. Antes era texto gris sin caja, más apagado que Cancel, y se
 * leía como una etiqueta.
 */
export const StartOverButton = ({
  onClick,
  disabled,
  className,
  draftKept = false,
  draftDetail = null,
  wrapperClassName,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  /**
   * El diálogo se abrió con lo que quedó de la vez anterior (TRA-H4): al lado
   * del botón, «Draft kept», para que no parezca que lo escrito se guardó ni
   * que el diálogo se abrió solo así. Cerrar sin guardar lo conserva a
   * propósito; esto lo dice, y «Start over» lo tira.
   */
  draftKept?: boolean;
  /**
   * Lo que el borrador cambiaría y no conviene guardar sin darse cuenta (Edit
   * game: otro estado): «Draft kept: status Beaten, finished 2 Dec 2026».
   */
  draftDetail?: string | null;
  /** Clases del grupo botón + «Draft kept» (solo con `draftKept`). */
  wrapperClassName?: string;
}): React.JSX.Element => {
  const button = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-start-over
      className={cn(
        ghostButtonClass,
        'border border-dashed border-line-strong px-3.5 py-2.5 text-[13.5px] text-bone/85',
        'hover:border-line-hover',
        !draftKept && 'mr-auto',
        className,
      )}
    >
      <RotateCcw aria-hidden size={14} className="text-dust" />
      Start over
    </button>
  );
  if (!draftKept) return button;
  return (
    <div className={cn('mr-auto flex min-w-0 items-center gap-2.5', wrapperClassName)}>
      {button}
      {draftDetail ? (
        // Un cambio de estado pendiente: en el color del aviso de la sesión en
        // marcha, que no se pase por alto. Entero, bajando de línea.
        <span
          data-draft-kept
          data-draft-detail
          className="min-w-0 text-small font-semibold [overflow-wrap:anywhere] text-live"
        >
          Draft kept: {draftDetail}
        </span>
      ) : (
        <span data-draft-kept className="text-small text-dust">
          Draft kept
        </span>
      )}
    </div>
  );
};

// Par Cancel + botón primario que hoy repiten los footers de los modales de
// edición (Edit Game, Change Cover, Edit Notes). Add Game no lo usa: su botón
// de guardar tiene un estilo adicional (gris) cuando aún no hay juego
// elegido, distinto del resto — se queda con su footer propio.
export const ModalFooter = ({
  onCancel,
  onSubmit,
  submitting,
  submitLabel,
  submittingLabel,
  icon,
  submitDisabled = false,
  onStartOver,
  draftKept = false,
}: ModalFooterProps): React.JSX.Element => (
  <>
    {onStartOver && (
      <StartOverButton onClick={onStartOver} disabled={submitting} draftKept={draftKept} />
    )}
    <button type="button" onClick={onCancel} disabled={submitting} className={secondaryButtonClass}>
      Cancel
    </button>
    <button
      type="button"
      onClick={onSubmit}
      disabled={submitting || submitDisabled}
      className={primaryButtonClass}
      aria-busy={submitting || undefined}
    >
      {icon}
      <span>{submitting ? submittingLabel : submitLabel}</span>
    </button>
  </>
);
