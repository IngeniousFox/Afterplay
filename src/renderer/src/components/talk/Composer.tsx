import { forwardRef, useRef } from 'react';
import { ImagePlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  TALK_IMAGE_TYPES,
  TALK_MESSAGE_MAX,
  type TalkImageView,
} from '../../../../shared/companion';
import { buttonSize, focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { Tip } from '../ui/tip';
import { charsLeftLine } from './desk';
import { PendingImages } from './TalkImages';
import { insertPasted } from './pasteText';

// DONDE SE ESCRIBE (fases 3 y 4), sobre la mesa y en la luz: con el foco, un
// halo suave de fósforo (no un cambio brusco de borde). Enter manda;
// Shift+Enter, salto de línea; ↑ con la caja vacía trae tu último mensaje de
// esta charla. Cerca del tope dice cuántas letras quedan. Lo escrito es de
// su charla (lo guarda Talk). Mientras llega una respuesta se puede seguir
// escribiendo, pero el botón es «Stop» y no se manda nada hasta que acabe.
//
// Imágenes (entrega 3): Ctrl+V con una imagen en el portapapeles la adjunta
// (pegar texto sigue igual) y el botón de la imagen abre el selector. Las
// pendientes salen sobre el texto, cada una con su «quitar»; se puede mandar
// una imagen sin texto.

export const Composer = forwardRef<
  HTMLTextAreaElement,
  {
    value: string;
    onChange: (text: string) => void;
    running: boolean;
    /** «Stop» ya pulsado: lo dice hasta que el turno para. */
    stopping?: boolean;
    placeholder: string;
    engineNote: string;
    onSend: (text: string) => boolean;
    onStop: () => void;
    /** Tu último mensaje de esta charla, para ↑ con la caja vacía. */
    lastMessage?: string | null;
    /** Las imágenes pendientes, en su orden. */
    images?: readonly TalkImageView[];
    /** Ficheros que entran (pegados o elegidos): las imágenes se preparan y se añaden. */
    onAddFiles?: (files: File[]) => void;
    onRemoveImage?: (id: string) => void;
    onOpenImage?: (index: number) => void;
    /** Una línea sobre las imágenes (un GIF que va quieto, algo que no se pudo añadir). */
    imageNote?: string | null;
    /** Se están preparando imágenes: Send espera. */
    preparing?: boolean;
  }
>(
  (
    {
      value,
      onChange,
      running,
      stopping = false,
      placeholder,
      engineNote,
      onSend,
      onStop,
      lastMessage = null,
      images = [],
      onAddFiles,
      onRemoveImage,
      onOpenImage,
      imageNote = null,
      preparing = false,
    },
    ref,
  ) => {
    const picker = useRef<HTMLInputElement | null>(null);
    const canSend = (value.trim() !== '' || images.length > 0) && !preparing;
    const send = (): void => {
      if (running || !canSend) return;
      if (onSend(value.trim())) onChange('');
    };
    const left = charsLeftLine(value.length, TALK_MESSAGE_MAX);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="flex w-full flex-col gap-2"
      >
        <label htmlFor="talk-composer" className="sr-only">
          Say something
        </label>
        <div
          className={cn(
            // Encendida en ámbar sobre el agua o la arena; con el foco, más luz.
            'flex flex-col rounded-[12px] border-[1.5px] border-phosphor/70 bg-[rgb(9_15_26/0.9)] py-2 pr-2 pl-3 shadow-[0_0_34px_rgb(246_168_33/0.22),0_18px_40px_-18px_rgb(0_0_0/0.9)]',
            'transition-[border-color,box-shadow] duration-220 ease-out motion-reduce:transition-none',
            'focus-within:border-phosphor focus-within:shadow-[0_0_0_4px_rgb(255_179_71/0.16),0_0_48px_rgb(246_168_33/0.36),0_18px_40px_-18px_rgb(0_0_0/0.9)]',
          )}
        >
          <PendingImages
            images={images}
            onOpen={(index) => onOpenImage?.(index)}
            onRemove={(id) => onRemoveImage?.(id)}
          />
          <div className="flex items-end gap-2.5">
            <textarea
              ref={ref}
              id="talk-composer"
              rows={1}
              value={value}
              maxLength={TALK_MESSAGE_MAX}
              placeholder={placeholder}
              onChange={(event) => onChange(event.target.value)}
              onPaste={(event) => {
                // Una imagen del portapapeles se adjunta; el texto se pega como
                // siempre, también el que viene con la imagen (TLK-H9).
                const files = [...event.clipboardData.files].filter((file) =>
                  file.type.startsWith('image/'),
                );
                if (files.length === 0 || !onAddFiles) return;
                event.preventDefault();
                onAddFiles(files);
                const text = event.clipboardData.getData('text/plain');
                if (text === '') return;
                const box = event.currentTarget;
                const pasted = insertPasted(
                  value,
                  box.selectionStart,
                  box.selectionEnd,
                  text,
                  TALK_MESSAGE_MAX,
                );
                onChange(pasted.value);
                requestAnimationFrame(() => box.setSelectionRange(pasted.caret, pasted.caret));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  send();
                } else if (event.key === 'ArrowUp' && value === '' && lastMessage) {
                  event.preventDefault();
                  onChange(lastMessage);
                  const box = event.currentTarget;
                  requestAnimationFrame(() =>
                    box.setSelectionRange(box.value.length, box.value.length),
                  );
                }
              }}
              className="field-sizing-content max-h-[156px] min-h-[44px] min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-[10px] text-[16px] leading-[24px] text-bone outline-hidden placeholder:text-dust"
            />
            {onAddFiles && (
              <>
                <input
                  ref={picker}
                  type="file"
                  accept={TALK_IMAGE_TYPES.join(',')}
                  multiple
                  hidden
                  data-image-picker
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])];
                    event.target.value = '';
                    if (files.length > 0) onAddFiles(files);
                  }}
                />
                <Tip label="Attach a picture. It is sent to Claude with your message.">
                  <button
                    type="button"
                    data-attach-image
                    aria-label="Attach a picture"
                    onClick={() => picker.current?.click()}
                    className={cn(
                      'inline-flex h-11 flex-none items-center gap-2 rounded-[9px] border border-line-strong bg-[rgb(19_31_51/0.9)] px-3 text-small font-semibold text-bone transition-colors duration-150 ease-out hover:border-line-hover hover:bg-[rgb(28_44_70/0.95)]',
                      focusRing,
                    )}
                  >
                    <ImagePlus size={17} aria-hidden className="text-soft" />
                    Picture
                  </button>
                </Tip>
              </>
            )}
            {running ? (
              <button
                type="button"
                onClick={onStop}
                disabled={stopping}
                className={cn(secondaryButtonClass, buttonSize.md, 'h-11 rounded-[9px] px-4.5')}
              >
                {stopping ? 'Stopping…' : 'Stop'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                className={cn(primaryButtonClass, buttonSize.md, 'h-11 rounded-[9px] px-5')}
              >
                Send
              </button>
            )}
          </div>
        </div>
        {imageNote && (
          <p
            data-image-note
            role="status"
            className="m-0 px-0.5 text-small text-phosphor [text-shadow:0_1px_6px_#000]"
          >
            {imageNote}
          </p>
        )}
        <p className="m-0 flex flex-wrap justify-between gap-x-4 px-0.5 text-micro text-dust [text-shadow:0_1px_6px_#000,0_0_10px_#000]">
          <span>{engineNote}</span>
          {left && (
            <span data-chars-left aria-live="polite" className="text-soft">
              {left}
            </span>
          )}
        </p>
      </form>
    );
  },
);
Composer.displayName = 'Composer';
