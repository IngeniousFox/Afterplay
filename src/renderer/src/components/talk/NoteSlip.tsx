import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { NOTE_TEXT_MAX, type NotebookNote } from '../../../../shared/companion';
import { isRefusal, useConfirmNote, useRemoveNote, useRewriteNote } from '../../hooks/talk';
import { paperClass, tiltFor } from './paper';
import type { SlipKind } from './refs';
import { longDay, noteBefore, noteOrigin } from './words';

// UNA NOTA DEL CUADERNO, EN PAPEL (fase 3). La misma en la página del cuaderno,
// en la respuesta que la usó o la escribió, y en el carril lateral. Las
// acciones son de la persona: «Still true» la confirma; «Not anymore» y «Tear
// out» preguntan una vez, aquí mismo, antes de arrancarla; «Rewrite» la
// corrige en su sitio guardando lo que decía (con origen «tú»).

const paperButton =
  'inline-flex h-11 items-center rounded-sm border border-wood-edge bg-transparent px-3 text-small font-semibold text-ink outline-hidden hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50';
const paperQuietButton =
  'inline-flex h-11 items-center rounded-sm border-0 bg-transparent px-3 text-small font-semibold text-[#5b4a2c] outline-hidden hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50';

export const NoteSlip = ({
  note,
  variant,
  kind,
  now = new Date(),
}: {
  note: NotebookNote;
  /** `notebook`: todas las acciones. `thread`: la de esa respuesta. `rail`: solo leer. */
  variant: 'notebook' | 'thread' | 'rail';
  /** Qué hizo la respuesta con ella (solo `thread`). */
  kind?: SlipKind;
  now?: Date;
}): React.JSX.Element => {
  const [mode, setMode] = useState<'idle' | 'rewrite' | 'remove'>('idle');
  const [draft, setDraft] = useState(note.text);
  const confirm = useConfirmNote();
  const remove = useRemoveNote();
  const rewrite = useRewriteNote();
  const editorId = useId();
  const before = noteBefore(note, now);
  // Lleva más de un mes sin cambiar ni confirmarse: se pregunta si sigue valiendo.
  const stale =
    now.getTime() - (note.confirmedAt ?? note.updatedAt).getTime() > 30 * 24 * 60 * 60 * 1000;
  const confirmedToday =
    note.confirmedAt !== null && longDay(note.confirmedAt, now) === longDay(now, now);
  const failed =
    (confirm.data && isRefusal(confirm.data)) ||
    (remove.data && isRefusal(remove.data)) ||
    (rewrite.data && isRefusal(rewrite.data)) ||
    confirm.isError ||
    remove.isError ||
    rewrite.isError;

  const saveRewrite = (event: React.FormEvent): void => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || text === note.text) {
      setMode('idle');
      return;
    }
    rewrite.mutate({ id: note.id, text }, { onSuccess: () => setMode('idle') });
  };

  const big = variant !== 'rail';
  // En el carril solo se lee, salvo las notas que usó la respuesta: siguen
  // pudiéndose confirmar o retirar desde ahí.
  const acts = variant !== 'rail' || kind === 'used';
  return (
    <article
      data-note-slip={note.id}
      aria-label={`Note: ${note.text}`}
      className={cn(
        paperClass,
        tiltFor(note.id),
        'flex min-w-0 flex-col gap-2 px-4 py-3.5',
        variant === 'rail' &&
          'bg-[#f4efe2] px-3.5 py-3 shadow-[0_6px_10px_-4px_rgb(60_40_10/0.45)]',
      )}
    >
      {variant === 'thread' && kind === 'added' && (
        <p className="text-micro font-semibold text-[#5b4a2c]">New in the notebook</p>
      )}
      {variant === 'thread' && kind === 'rewritten' && (
        <p className="text-micro font-semibold text-[#5b4a2c]">Rewritten in the notebook</p>
      )}
      {mode === 'rewrite' ? (
        <form onSubmit={saveRewrite} className="flex flex-col gap-2">
          <label htmlFor={editorId} className="text-micro font-semibold text-[#5b4a2c]">
            Rewrite this note
          </label>
          <textarea
            id={editorId}
            value={draft}
            maxLength={NOTE_TEXT_MAX}
            rows={3}
            onChange={(event) => setDraft(event.target.value)}
            className="min-w-0 resize-y rounded-[2px] border border-wood-edge/60 bg-paper p-2 text-lead text-ink italic outline-hidden focus-visible:border-ink"
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={rewrite.isPending} className={paperButton}>
              Save
            </button>
            <button
              type="button"
              className={paperQuietButton}
              onClick={() => {
                setDraft(note.text);
                setMode('idle');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p
          className={cn(
            'm-0 italic [overflow-wrap:anywhere]',
            big ? 'text-lead' : 'text-[15px] leading-[21px]',
          )}
        >
          {note.text}
        </p>
      )}
      <p className="m-0 text-micro text-[#5b4a2c]">{noteOrigin(note, now)}</p>
      {before && note.previousText && variant !== 'rail' && (
        <p className="m-0 border-t border-dashed border-wood-edge pt-2 text-small text-[#5b4a2c]">
          {before} <s>“{note.previousText}”</s>
        </p>
      )}
      {confirmedToday && variant !== 'rail' && (
        <p className="m-0 text-micro font-semibold text-[#5b4a2c]">Confirmed today.</p>
      )}

      {acts && mode === 'remove' && (
        <div
          role="group"
          aria-label="Tear this note out?"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-small font-semibold">Tear it out of the notebook?</span>
          <button
            type="button"
            disabled={remove.isPending}
            className={paperButton}
            onClick={() => remove.mutate(note.id)}
          >
            Tear it out
          </button>
          <button type="button" className={paperQuietButton} onClick={() => setMode('idle')}>
            Keep it
          </button>
        </div>
      )}

      {acts && mode === 'idle' && (
        <div className="mt-1 flex flex-wrap gap-2">
          {(kind === 'used' || (variant === 'notebook' && stale)) && !confirmedToday && (
            <button
              type="button"
              className={paperButton}
              disabled={confirm.isPending}
              onClick={() => confirm.mutate(note.id)}
            >
              Still true
            </button>
          )}
          {(kind === 'used' || (variant === 'notebook' && stale)) && (
            <button type="button" className={paperButton} onClick={() => setMode('remove')}>
              Not anymore
            </button>
          )}
          {(variant === 'notebook' || kind !== 'used') && (
            <button
              type="button"
              className={paperButton}
              onClick={() => {
                setDraft(note.text);
                setMode('rewrite');
              }}
            >
              Rewrite
            </button>
          )}
          {variant === 'notebook' && (
            <button type="button" className={paperQuietButton} onClick={() => setMode('remove')}>
              Tear out
            </button>
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="m-0 text-small font-semibold text-[#8a2a24]">
          That didn&apos;t save. Try again.
        </p>
      )}
    </article>
  );
};
