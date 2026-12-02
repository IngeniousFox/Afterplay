import { Gamepad2, NotebookPen, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../../shared/types';
import type { SessionId } from '../../../../../../shared/entityIds';
import { useDeviceContext } from '../../../../hooks/devices';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { useNow } from '../../../../hooks/useNow';
import { remoteOpenWords } from '../../../sessions/tower/towerWords';
import { formatTime } from '../../../../lib/format';
import { sessionClockSpan } from '../../../../../../shared/sessionClock';
import { useHeldSessionDeletes } from '../../../../lib/heldSessionDeletes';
import { DeleteSessionDialog } from '../../../sessions/DeleteSessionDialog';
import { Figure } from '../../../sessions/Figure';
import { SessionNote } from '../../../sessions/SessionNote';
import { focusRing, textLinkClass } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import type { RecentRow } from './recent';
import { dur, hrs, longDay, shortDay } from './words';

// SUS ÚLTIMAS SESIONES, COMO TABLA (centro del Overview): día y de cuándo a
// cuándo, cuánto duró en cifra, hasta qué hora llevó su playthrough
// («Reached»), lo que pasó (su nota, en su sitio y editable, y sus logros) y,
// a la derecha y siempre a la vista, escribir la nota y borrarla. Una fila
// bajo el puntero o con el foco enciende su sesión en el edificio y en el
// calendario.

const actionClass = cn(
  'inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-sm border border-line text-dust transition-colors duration-150',
  'hover:border-line-strong hover:bg-bone/[0.06] hover:text-bone focus-visible:text-bone',
  focusRing,
);

const Row = ({
  row,
  timeFormat,
  now,
  hot,
  onHot,
  onDelete,
}: {
  row: RecentRow;
  timeFormat: TimeFormat;
  now: number;
  hot: boolean;
  onHot: (id: string | null) => void;
  onDelete: (row: RecentRow) => void;
}): React.JSX.Element => {
  // La de otro dispositivo no corre con este reloj (P3-H2): su tiempo es hasta su última señal.
  const ticking = row.live && row.elsewhere === null;
  const { nameOf } = useDeviceContext();
  const clock = useNow(row.live && row.elsewhere !== null, 60_000);
  const live = useLiveTimer(ticking ? new Date(row.start) : null);
  const seconds = ticking ? live : row.seconds;
  const [editing, setEditing] = useState(false);
  const cell = cn(
    'border-t border-line py-0.5 pr-3 align-middle',
    hot && 'bg-[rgb(255_210_122/0.07)]',
  );

  return (
    <tr
      data-recent-session={row.id}
      data-hot={hot || undefined}
      onPointerEnter={() => onHot(row.id)}
      onPointerLeave={() => onHot(null)}
      onFocus={() => onHot(row.id)}
      onBlur={() => onHot(null)}
    >
      <td
        className={cn(
          cell,
          'pl-2.5',
          hot
            ? 'shadow-[inset_3px_0_0_#ffd27a]'
            : row.live && 'shadow-[inset_3px_0_0_var(--color-live)]',
        )}
      >
        <span className="mr-2 inline-block text-[14px] font-semibold whitespace-nowrap text-bone">
          {shortDay(row.day, now)}
        </span>
        {row.timed && (
          <span
            className={cn(
              'inline-block text-small text-dust tabular-nums',
              row.elsewhere === null && 'whitespace-nowrap',
            )}
          >
            {row.live && row.elsewhere !== null
              ? remoteOpenWords(
                  nameOf(row.elsewhere),
                  row.start,
                  row.start + row.seconds * 1000,
                  clock,
                  timeFormat,
                )
              : row.live
                ? `since ${formatTime(new Date(row.start), timeFormat)}`
                : sessionClockSpan(
                    new Date(row.start),
                    new Date(row.start + row.seconds * 1000),
                    timeFormat,
                  )}
          </span>
        )}
      </td>
      <td className={cn(cell, 'whitespace-nowrap')}>
        <Figure
          value={
            // The house duration as is (EMU-H4): 54 s is «under 1m», as in the
            // closed-session notice, not a rounded-up «1m».
            dur(Math.max(1, seconds))
          }
          className={cn('text-[21px]', row.live ? 'text-live' : 'text-bone')}
        />
      </td>
      <td data-reached className={cn(cell, 'text-small whitespace-nowrap text-dust tabular-nums')}>
        {row.reached !== null ? hrs(row.reached) : ''}
      </td>
      <td className={cn(cell, 'min-w-0')}>
        <div className="flex flex-wrap items-center gap-1.5">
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
            <span className="inline-flex items-center gap-1 rounded-sm border border-phosphor/40 bg-phosphor-tint px-1.5 py-px text-micro font-semibold whitespace-nowrap text-phosphor">
              <Trophy aria-hidden size={12} />
              {row.achievements === 1 ? '1 achievement' : `${row.achievements} achievements`}
            </span>
          )}
        </div>
        <div className="[&>*:first-child]:mt-0 [&_button]:italic">
          <SessionNote
            sessionId={row.id as SessionId}
            note={row.note}
            editing={editing}
            onEditingChange={setEditing}
            hideAdd
          />
        </div>
      </td>
      <td className={cn(cell, 'w-[84px] pr-0 text-right whitespace-nowrap')}>
        <span className="inline-flex gap-1.5">
          <Tip label={row.note ? 'Edit note' : 'Add a note'}>
            <button
              type="button"
              aria-label={row.note ? 'Edit note' : 'Add a note'}
              onClick={() => setEditing(true)}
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
                  'hover:text-live disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-dust',
                )}
              >
                <Trash2 aria-hidden size={15} />
              </button>
            </span>
          </Tip>
        </span>
      </td>
    </tr>
  );
};

export const RecentRows = ({
  rows,
  total,
  title,
  timeFormat,
  now,
  hot,
  onHot,
  onSeeAll,
  after,
}: {
  rows: readonly RecentRow[];
  /** Cuántas sesiones tiene el juego («See all N»). */
  total: number;
  title: string;
  timeFormat: TimeFormat;
  now: number;
  hot: string | null;
  onHot: (id: string | null) => void;
  onSeeAll: () => void;
  /** Una línea bajo la tabla (los playthroughs anteriores). */
  after?: React.ReactNode;
}): React.JSX.Element | null => {
  const [pendingDelete, setPendingDelete] = useState<RecentRow | null>(null);
  // Las sesiones cuyo borrado espera a que caduque su «Undo» (REC-H5).
  const held = useHeldSessionDeletes();
  // Un playthrough nuevo sin sesiones todavía, con las de los anteriores
  // debajo (BIB-H7): la tabla dice que este va vacío y la línea de debajo
  // cuenta dónde están las otras. Antes desaparecía todo y «Sessions: 3»
  // quedaba junto a «No hours in it yet.» sin explicación.
  if (rows.length === 0 && !after) return null;
  return (
    <section aria-labelledby="recent-sessions" data-recent-sessions className="min-w-0">
      <div className="-mt-1.5 mb-0.5 flex items-center justify-between gap-3">
        <h3 id="recent-sessions" className="text-[13.5px] font-semibold text-bone">
          {rows.length === 0
            ? 'This playthrough'
            : rows.length === 1
              ? 'Its session'
              : 'Its last sessions'}
        </h3>
        <button
          type="button"
          onClick={onSeeAll}
          className={cn(textLinkClass, 'inline-flex min-h-9 items-center')}
        >
          {total > 1 ? `See all ${total}` : 'See it in Sessions'}
        </button>
      </div>
      {rows.length === 0 ? (
        <p data-recent-empty className="text-body text-dust">
          No sessions in this playthrough yet.
        </p>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="text-micro text-dust">
              <th scope="col" className="pb-1 pl-2.5 font-medium">
                Day
              </th>
              <th scope="col" className="pr-3 pb-1 font-medium">
                Length
              </th>
              <th scope="col" className="pr-3 pb-1 font-medium">
                Reached
              </th>
              <th scope="col" className="pr-3 pb-1 font-medium">
                What happened
              </th>
              <th scope="col" className="pb-1 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((row) => !held.has(row.id as SessionId))
              .map((row) => (
                <Row
                  key={row.id}
                  row={row}
                  timeFormat={timeFormat}
                  now={now}
                  hot={hot === row.id}
                  onHot={onHot}
                  onDelete={setPendingDelete}
                />
              ))}
          </tbody>
        </table>
      )}
      {after}
      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id as SessionId,
                label: `${title}, ${longDay(pendingDelete.day, now)}, ${dur(pendingDelete.seconds)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </section>
  );
};
