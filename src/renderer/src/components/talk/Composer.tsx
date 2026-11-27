import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { TALK_MESSAGE_MAX } from '../../../../shared/companion';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { charsLeftLine } from './desk';

// DONDE SE ESCRIBE (fases 3 y 4), sobre la mesa y en la luz: con el foco, un
// halo suave de fósforo (no un cambio brusco de borde). Enter manda;
// Shift+Enter, salto de línea; ↑ con la caja vacía trae tu último mensaje de
// esta charla. Cerca del tope dice cuántas letras quedan. Lo escrito es de
// su charla (lo guarda Talk). Mientras llega una respuesta se puede seguir
// escribiendo, pero el botón es «Stop» y no se manda nada hasta que acabe.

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
    },
    ref,
  ) => {
    const send = (): void => {
      if (running) return;
      const message = value.trim();
      if (!message) return;
      if (onSend(message)) onChange('');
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
            'flex items-end gap-2.5 rounded-[14px] border border-line-strong bg-[rgb(12_16_18/0.84)] py-2 pr-2 pl-3 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.9)]',
            'transition-[border-color,box-shadow] duration-220 ease-out motion-reduce:transition-none',
            'focus-within:border-phosphor/60 focus-within:shadow-[0_0_0_4px_rgb(255_179_71/0.09),0_0_44px_rgb(255_150_60/0.14),0_18px_40px_-18px_rgb(0_0_0/0.9)]',
          )}
        >
          <textarea
            ref={ref}
            id="talk-composer"
            rows={1}
            value={value}
            maxLength={TALK_MESSAGE_MAX}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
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
              disabled={value.trim() === ''}
              className={cn(primaryButtonClass, buttonSize.md, 'h-11 rounded-[9px] px-5')}
            >
              Send
            </button>
          )}
        </div>
        <p className="m-0 flex flex-wrap justify-between gap-x-4 px-0.5 text-micro text-dust">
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
