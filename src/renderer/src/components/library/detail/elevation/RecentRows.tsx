import { Gamepad2, NotebookPen, Trash2, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Session, TimeFormat } from '../../../../../../shared/types';
import type { SessionId } from '../../../../../../shared/entityIds';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { formatTime } from '../../../../lib/format';
import { DeleteSessionDialog } from '../../../sessions/DeleteSessionDialog';
import { Figure } from '../../../sessions/Figure';
import { SessionNote } from '../../../sessions/SessionNote';
import { focusRing, textLinkClass } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import { recentRows, type RecentRow } from './recent';
import { dur, longDay } from './words';

// LAS ÚLTIMAS SESIONES COMO FILAS (segunda pasada): junto a las luces, las
// cinco más nuevas, cada una con su día, de cuándo a cuándo, cuánto duró (en
// cifra), sus marcas, su nota en su sitio y, a la derecha y siempre a la
// vista, sus dos acciones: escribir la nota y borrarla. Los botones de icono
// van apagados en reposo y se encienden al pasar o al enfocar, con el tooltip
// de la app y 36 px de blanco.

const actionClass = cn(
  'inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-sm text-dust/75 transition-colors duration-150',
  'hover:bg-bone/[0.06] hover:text-bone focus-visible:text-bone',
  focusRing,
);

const Row = ({
  row,
  timeFormat,
  now,
  onDelete,
}: {
  row: RecentRow;
  timeFormat: TimeFormat;
  now: number;
  onDelete: (row: RecentRow) => void;
}): React.JSX.Element => {
  const live = useLiveTimer(row.live ? new Date(row.start) : null);
  const seconds = row.live ? live : row.seconds;
  const [noteOpen, setNoteOpen] = useState(false);
  const noteRef = useRef<HTMLDivElement>(null);
  // Abrir el editor de la nota desde el botón de la derecha: SessionNote
  // guarda su propio estado, así que se pulsa su botón (o se enfoca su campo).
  const [openTick, setOpenTick] = useState(0);
  useEffect(() => {
    if (openTick === 0) return;
    const slot = noteRef.current;
    const input = slot?.querySelector('input');
    if (input) input.focus();
    else slot?.querySelector<HTMLButtonElement>('button')?.click();
  }, [openTick]);

  return (
    <li
      data-recent-session={row.id}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line py-2.5 last:border-b-0',
        row.live && 'border-l-2 border-l-live pl-2',
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-[14px] font-semibold text-bone">{longDay(row.start, now)}</span>
          {row.timed && (
            <span className="text-small text-dust tabular-nums">
              {row.live
                ? `since ${formatTime(new Date(row.start), timeFormat)}`
                : `${formatTime(new Date(row.start), timeFormat)} to ${formatTime(new Date(row.start + row.seconds * 1000), timeFormat)}`}
            </span>
          )}
          <Figure
            value={row.live ? `${Math.floor(seconds / 60)} min` : dur(seconds)}
            className={cn('ml-auto text-[22px]', row.live ? 'text-live' : 'text-bone')}
          />
        </div>
        {(row.marks.length > 0 || row.achievements > 0) && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {row.marks.map((mark) => (
              <span
                key={mark.key}
                className="inline-flex items-center gap-1 rounded-sm border border-line-strong px-1.5 py-px text-micro text-dust"
              >
                {mark.key === 'controller' && <Gamepad2 aria-hidden size={12} />}
                {mark.text}
              </span>
            ))}
            {row.achievements > 0 && (
              <span className="inline-flex items-center gap-1 rounded-sm border border-phosphor/40 bg-phosphor-tint px-1.5 py-px text-micro font-semibold text-phosphor">
                <Trophy aria-hidden size={12} />
                {row.achievements === 1 ? 'Achievement' : `${row.achievements} achievements`}
              </span>
            )}
          </div>
        )}
        <div ref={noteRef} data-note-slot>
          {(row.note || noteOpen) && (
            <SessionNote sessionId={row.id as SessionId} note={row.note} />
          )}
        </div>
      </div>
      <div className="flex items-center gap-0.5">
        <Tip label={row.note ? 'Edit note' : 'Add a note'}>
          <button
            type="button"
            aria-label={row.note ? 'Edit note' : 'Add a note'}
            onClick={() => {
              setNoteOpen(true);
              setOpenTick((tick) => tick + 1);
            }}
            className={actionClass}
          >
            <NotebookPen aria-hidden size={15} />
          </button>
        </Tip>
        <Tip label={row.live ? 'A session in progress cannot be deleted' : 'Delete session'}>
          <span className="inline-flex">
            <button
              type="button"
              aria-label="Delete session"
              disabled={row.live}
              onClick={() => onDelete(row)}
              className={cn(
                actionClass,
                'hover:text-live disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-dust/75',
              )}
            >
              <Trash2 aria-hidden size={15} />
            </button>
          </span>
        </Tip>
      </div>
    </li>
  );
};

export const RecentRows = ({
  sessions,
  unlockedBySession,
  title,
  timeFormat,
  now,
  onSeeAll,
}: {
  /** Todas las sesiones del juego (cualquier orden). */
  sessions: readonly Session[];
  unlockedBySession: ReadonlyMap<string, number>;
  title: string;
  timeFormat: TimeFormat;
  now: number;
  onSeeAll: () => void;
}): React.JSX.Element | null => {
  const [pendingDelete, setPendingDelete] = useState<RecentRow | null>(null);
  const rows = recentRows(sessions, unlockedBySession);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="recent-sessions" data-recent-sessions className="min-w-0">
      <h3 id="recent-sessions" className="mb-1 text-small font-semibold text-dust">
        {rows.length === 1 ? 'Its session' : `Its last ${rows.length} sessions`}
      </h3>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <Row
            key={row.id}
            row={row}
            timeFormat={timeFormat}
            now={now}
            onDelete={setPendingDelete}
          />
        ))}
      </ul>
      <button
        type="button"
        onClick={onSeeAll}
        className={cn(textLinkClass, 'mt-2 inline-flex min-h-9 items-center')}
      >
        {sessions.length > 1 ? `See all ${sessions.length} sessions` : 'See its session'}
      </button>
      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id as SessionId,
                label: `${title}, ${longDay(pendingDelete.start, now)}, ${dur(pendingDelete.seconds)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </section>
  );
};
