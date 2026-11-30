import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TALK_TITLE_MAX } from '../../../../shared/companion';
import { buttonSize, focusRing, liveButtonClass, secondaryButtonClass } from '../shell/controls';
import { RenameField, TalkMenu } from './TalkMenu';

// LA CABECERA DE UNA CHARLA (la orilla): el título en la letra de los
// titulares, callado, que se renombra en su sitio (clic, o el lápiz). «Más»:
// Rename y Delete, que aquí también pregunta antes. En una columna, delante,
// el botón de «Other nights» y, a la derecha, el de «On the sand». El juego de
// la charla está en la arena.

export const TalkHeader = ({
  title,
  subjectTitle,
  onRename,
  onDelete,
  nightsButton,
  sandButton,
}: {
  /** Null: una charla nueva que aún no tiene título (solo el juego). */
  title: string | null;
  /** El juego de la charla, para el título provisional. */
  subjectTitle: string | null;
  onRename: ((title: string) => void) | null;
  onDelete: (() => void) | null;
  /** «Other nights», en una columna. */
  nightsButton?: React.ReactNode;
  /** «On the sand, N», en una columna (junto al título, a la derecha). */
  sandButton?: React.ReactNode;
}): React.JSX.Element | null => {
  const [mode, setMode] = useState<'idle' | 'rename' | 'ask'>('idle');
  const keepRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (mode === 'ask') keepRef.current?.focus();
  }, [mode]);
  const heading = title ?? (subjectTitle ? `Talking about ${subjectTitle}` : null);
  return (
    <header data-talk-header className="flex min-h-[50px] flex-col justify-center gap-3 pt-2">
      <div className="flex items-center gap-3">
        {nightsButton}
        <div className="group/title flex min-w-0 flex-1 items-center gap-1.5">
          {mode === 'rename' && onRename ? (
            <RenameField
              initial={title ?? ''}
              max={TALK_TITLE_MAX}
              label="Talk title"
              onSave={(next) => {
                onRename(next);
                setMode('idle');
              }}
              onCancel={() => setMode('idle')}
              className="h-10 w-full max-w-[560px] font-display text-[22px] font-bold"
            />
          ) : (
            <>
              <h1
                className={cn(
                  // Callado: suele repetir el primer mensaje, que va justo debajo. Se
                  // aclara al pasar o con el foco en el lápiz (se puede renombrar).
                  'm-0 min-w-0 font-display text-[23px] leading-[28px] font-bold text-balance text-bone/80 [overflow-wrap:anywhere] transition-colors duration-150 ease-out group-focus-within/title:text-bone group-hover/title:text-bone',
                  onRename && 'cursor-text',
                )}
                onClick={onRename ? () => setMode('rename') : undefined}
              >
                {heading ?? ''}
              </h1>
              {onRename && (
                <button
                  type="button"
                  aria-label="Rename this talk"
                  onClick={() => setMode('rename')}
                  className={cn(
                    // Siempre a la vista: callado en reposo, claro al señalarlo.
                    'inline-flex size-9 flex-none items-center justify-center rounded-sm text-dust/55 transition-colors duration-150 ease-out group-hover/title:text-dust hover:text-bone focus-visible:text-bone motion-reduce:transition-none',
                    focusRing,
                  )}
                >
                  <Pencil size={16} aria-hidden />
                </button>
              )}
            </>
          )}
        </div>
        {sandButton}
        {onRename && onDelete && mode !== 'rename' && (
          <TalkMenu
            title={heading ?? 'this talk'}
            onRename={() => setMode('rename')}
            onDelete={() => setMode('ask')}
          />
        )}
      </div>
      {mode === 'ask' && onDelete && (
        <div
          role="group"
          aria-label="Delete this talk?"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-live/30 bg-[rgb(40_18_16/0.85)] px-4 py-3"
        >
          <p className="m-0 min-w-0 flex-[1_1_260px] text-body text-bone">
            <span className="font-semibold">Delete this talk?</span> What it learned stays in the
            sky.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onDelete}
              className={cn(liveButtonClass, buttonSize.md, 'h-9')}
            >
              Delete
            </button>
            <button
              ref={keepRef}
              type="button"
              onClick={() => setMode('idle')}
              className={cn(secondaryButtonClass, buttonSize.md, 'h-9')}
            >
              Keep
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
