import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TALK_IMAGE_MISSING, type TalkImageView } from '../../../../shared/companion';
import { focusRing } from '../shell/controls';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

// LAS IMÁGENES DE UNA CHARLA (entrega 3): miniaturas sobre el texto de un
// mensaje tuyo y en la caja de escribir (las pendientes, cada una con su botón
// de quitar a la vista), y la imagen en grande en un diálogo que se cierra con
// Esc y pasa de una a otra con las flechas.

const thumbClass =
  'block overflow-hidden rounded-[8px] border border-[rgb(190_210_255/0.16)] bg-[rgb(10_14_18/0.7)] transition-[border-color,box-shadow] duration-150 ease-out hover:border-[rgb(190_210_255/0.42)]';

const describe = (_image: TalkImageView, index: number, count: number): string =>
  count > 1 ? `Picture ${index + 1} of ${count}` : 'Picture';

/** Las miniaturas de un mensaje mandado; pulsar una la abre en grande. */
export const MessageImages = ({
  images,
  onOpen,
  className,
}: {
  images: readonly TalkImageView[];
  onOpen: (index: number) => void;
  className?: string;
}): React.JSX.Element | null => {
  if (images.length === 0) return null;
  return (
    <ul
      data-message-images={images.length}
      aria-label="Pictures you sent"
      className={cn('m-0 flex list-none flex-wrap justify-end gap-2 p-0', className)}
    >
      {images.map((image, index) =>
        image.missing ? (
          // El fichero ya no está en este PC: una frase, no una imagen rota (TLK-H12).
          <li
            key={image.id}
            data-message-image-missing={image.id}
            className="flex h-[96px] max-w-[200px] items-center rounded-[8px] border border-dashed border-[rgb(190_210_255/0.16)] px-3 text-small text-dust"
          >
            {TALK_IMAGE_MISSING}
          </li>
        ) : (
          <li key={image.id}>
            <button
              type="button"
              data-message-image={image.id}
              onClick={() => onOpen(index)}
              aria-label={`Open ${describe(image, index, images.length).toLowerCase()} larger`}
              className={cn(thumbClass, focusRing)}
            >
              <img
                src={image.src}
                alt=""
                width={image.width}
                height={image.height}
                className="block h-[96px] w-auto max-w-[200px] object-cover"
                draggable={false}
              />
            </button>
          </li>
        ),
      )}
    </ul>
  );
};

/** Las pendientes, dentro de la caja de escribir: miniatura y «quitar» a la vista. */
export const PendingImages = ({
  images,
  onOpen,
  onRemove,
}: {
  images: readonly TalkImageView[];
  onOpen: (index: number) => void;
  onRemove: (id: string) => void;
}): React.JSX.Element | null => {
  if (images.length === 0) return null;
  return (
    <ul
      data-pending-images={images.length}
      aria-label="Pictures to send"
      className="m-0 flex list-none flex-wrap gap-2 px-1 pt-1 pb-0.5"
    >
      {images.map((image, index) => (
        <li key={image.id} data-pending-image={image.id} className="relative">
          <button
            type="button"
            onClick={() => onOpen(index)}
            aria-label={`Open ${describe(image, index, images.length).toLowerCase()} larger`}
            className={cn(thumbClass, focusRing)}
          >
            <img
              src={image.src}
              alt=""
              className="block h-16 w-auto max-w-[128px] object-cover"
              draggable={false}
            />
          </button>
          <button
            type="button"
            data-remove-image
            onClick={() => onRemove(image.id)}
            aria-label={`Remove ${describe(image, index, images.length).toLowerCase()}`}
            className={cn(
              'absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border border-line-strong bg-overlay text-soft transition-colors duration-150 ease-out hover:text-bone',
              focusRing,
            )}
          >
            <X size={13} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
};

/** Una imagen en grande; con varias, las flechas pasan de una a otra. */
export const ImageViewer = ({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: readonly TalkImageView[];
  /** La que se ve; null = cerrado. */
  index: number | null;
  onIndex: (index: number) => void;
  onClose: () => void;
}): React.JSX.Element => {
  const open = index !== null && images[index] !== undefined;
  const current = open ? images[index] : null;
  const count = images.length;
  const step = (delta: number): void => {
    if (index === null || count < 2) return;
    onIndex((index + delta + count) % count);
  };
  const arrow = cn(
    'grid size-10 flex-none place-items-center rounded-full border border-line-strong bg-overlay/90 text-soft transition-colors duration-150 ease-out hover:text-bone',
    focusRing,
  );
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        data-image-viewer
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') step(1);
          else if (event.key === 'ArrowLeft') step(-1);
        }}
        className="flex max-h-[calc(100vh-4rem)] w-auto max-w-[calc(100vw-4rem)] flex-col items-center gap-3 bg-[rgb(8_10_12/0.96)] p-4 sm:max-w-[calc(100vw-4rem)]"
      >
        <DialogTitle className="sr-only">
          {current ? describe(current, index ?? 0, count) : 'Picture'}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Press Escape to close{count > 1 ? ', and the arrow keys for the other pictures' : ''}.
        </DialogDescription>
        {current && (
          <div className="flex min-h-0 items-center gap-3">
            {count > 1 && (
              <button
                type="button"
                data-viewer-previous
                aria-label="Previous picture"
                onClick={() => step(-1)}
                className={arrow}
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
            )}
            {current.missing ? (
              <p className="m-0 px-6 py-10 text-body text-dust">{TALK_IMAGE_MISSING}</p>
            ) : (
              <img
                src={current.src}
                alt={describe(current, index ?? 0, count)}
                className="block max-h-[calc(100vh-9rem)] max-w-[calc(100vw-12rem)] rounded-[6px] object-contain"
              />
            )}
            {count > 1 && (
              <button
                type="button"
                data-viewer-next
                aria-label="Next picture"
                onClick={() => step(1)}
                className={arrow}
              >
                <ChevronRight size={18} aria-hidden />
              </button>
            )}
          </div>
        )}
        {current && (
          <p data-viewer-caption className="m-0 text-small text-dust tabular-nums">
            {count > 1 ? `${(index ?? 0) + 1} of ${count} · ` : ''}
            {current.width}×{current.height}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};
