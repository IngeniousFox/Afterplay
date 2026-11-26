import { forwardRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { TALK_MESSAGE_MAX } from '../../../../shared/companion';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../shell/controls';

// DONDE SE ESCRIBE (fase 3). Enter manda; Shift+Enter, salto de línea.
// Mientras llega una respuesta se puede seguir escribiendo, pero el botón es
// «Stop» y no se manda nada hasta que acabe.

export const Composer = forwardRef<
  HTMLTextAreaElement,
  {
    running: boolean;
    /** «Stop» ya pulsado: lo dice hasta que el turno para. */
    stopping?: boolean;
    placeholder: string;
    engineNote: string;
    onSend: (text: string) => boolean;
    onStop: () => void;
  }
>(({ running, stopping = false, placeholder, engineNote, onSend, onStop }, ref) => {
  const [text, setText] = useState('');
  const send = (): void => {
    if (running) return;
    const message = text.trim();
    if (!message) return;
    if (onSend(message)) setText('');
  };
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
      <div className="flex items-end gap-2.5 rounded-md border border-line-strong bg-inset p-2.5 focus-within:border-line-hover">
        <textarea
          ref={ref}
          id="talk-composer"
          rows={1}
          value={text}
          maxLength={TALK_MESSAGE_MAX}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          className="field-sizing-content max-h-[156px] min-h-[42px] min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent py-[10px] text-[15px] leading-[21px] text-bone outline-hidden placeholder:text-dust"
        />
        {running ? (
          <button
            type="button"
            onClick={onStop}
            disabled={stopping}
            className={cn(secondaryButtonClass, buttonSize.md, 'h-11 px-4.5')}
          >
            {stopping ? 'Stopping…' : 'Stop'}
          </button>
        ) : (
          <button
            type="submit"
            disabled={text.trim() === ''}
            className={cn(primaryButtonClass, buttonSize.md, 'h-11 px-4.5')}
          >
            Send
          </button>
        )}
      </div>
      <p className="m-0 text-micro text-dust">{engineNote}</p>
    </form>
  );
});
Composer.displayName = 'Composer';
