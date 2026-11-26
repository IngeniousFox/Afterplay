import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TALK_TITLE_MAX } from '../../../../shared/companion';
import { buttonSize, focusRing, liveButtonClass, secondaryButtonClass } from '../shell/controls';
import { GameBox } from './GameBox';
import { RenameField, TalkMenu } from './TalkMenu';

// LA CABECERA DEL HILO (fase 4), pegada arriba con un fundido suave debajo y
// sin borde: la caja del juego del que se habla (si lo hay), de pie y un poco
// inclinada, que lleva a su ficha; y el título de la charla en la letra de los
// titulares, que se renombra en su sitio (clic, o el lápiz). «Más»: Rename y
// Delete, que aquí también pregunta antes.

export const SUBJECT_BOX = 'w-16';

export const TalkHeader = ({
  title,
  subject,
  onRename,
  onDelete,
  subjectRef,
}: {
  /** Null: una charla nueva que aún no tiene título (solo el juego). */
  title: string | null;
  subject: { gameId: string; title: string } | null;
  onRename: ((title: string) => void) | null;
  onDelete: (() => void) | null;
  /** La caja del juego, para el viaje de la caja de la apertura a su sitio. */
  subjectRef?: React.Ref<HTMLSpanElement>;
}): React.JSX.Element | null => {
  const [mode, setMode] = useState<'idle' | 'rename' | 'ask'>('idle');
  const keepRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (mode === 'ask') keepRef.current?.focus();
  }, [mode]);
  if (!title && !subject) return null;
  const heading = title ?? `Talking about ${subject!.title}`;
  return (
    <header data-talk-header className="flex flex-col gap-3">
      <div className="flex items-center gap-4.5">
        {subject && (
          <Link
            to={`/games/${subject.gameId}`}
            aria-label={`Open ${subject.title}`}
            className={cn('flex-none rounded-[3px]', focusRing)}
          >
            <span ref={subjectRef} data-subject-box={subject.gameId} className="block">
              <GameBox
                gameId={subject.gameId}
                title={subject.title}
                print="xs"
                className={cn(
                  SUBJECT_BOX,
                  '-rotate-[2deg] shadow-[0_10px_14px_-6px_rgb(3_6_7/0.85)]',
                )}
              />
            </span>
          </Link>
        )}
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
                  'm-0 min-w-0 font-display text-[23px] leading-[28px] font-bold text-balance text-soft [overflow-wrap:anywhere] transition-colors duration-150 ease-out group-focus-within/title:text-bone group-hover/title:text-bone',
                  onRename && 'cursor-text',
                )}
                onClick={onRename ? () => setMode('rename') : undefined}
              >
                {heading}
              </h1>
              {onRename && (
                <button
                  type="button"
                  aria-label="Rename this talk"
                  onClick={() => setMode('rename')}
                  className={cn(
                    'inline-flex size-9 flex-none items-center justify-center rounded-sm text-dust opacity-0 transition-opacity duration-150 ease-out group-hover/title:opacity-100 hover:text-bone focus-visible:opacity-100',
                    focusRing,
                  )}
                >
                  <Pencil size={16} aria-hidden />
                </button>
              )}
            </>
          )}
        </div>
        {onRename && onDelete && mode !== 'rename' && (
          <TalkMenu
            title={heading}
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
            notebook.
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
