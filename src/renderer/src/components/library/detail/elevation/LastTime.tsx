import { NotebookPen } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../../shared/types';
import type { SessionId } from '../../../../../../shared/entityIds';
import { sessionClockSpan } from '../../../../../../shared/sessionClock';
import { formatTime } from '../../../../lib/format';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { SessionNote } from '../../../sessions/SessionNote';
import { textLinkClass } from '../../../shell/controls';
import { RailCard } from './OverviewParts';
import type { RecentRow } from './recent';
import { agoWord, cap, dur, hrs, longDay, playDayOf } from './words';

// «LAST TIME», arriba a la derecha de la página (maqueta C): cuándo fue la
// última vez, en palabras grandes («Three days ago»), qué día y de cuándo a
// cuándo, cuánto duró, hasta dónde llevó su playthrough, sus logros y la nota
// que dejaste, que se escribe o corrige aquí mismo. «Open that day» lleva a
// su piso en «Its lights», más abajo.

export const LastTime = ({
  row,
  now,
  timeFormat,
  onOpenDay,
}: {
  row: RecentRow;
  now: number;
  timeFormat: TimeFormat;
  /** Ir a su día en las luces de la página (null si no tiene piso). */
  onOpenDay: (() => void) | null;
}): React.JSX.Element => {
  const [editing, setEditing] = useState(false);
  const ticking = row.live && row.elsewhere === null;
  const live = useLiveTimer(ticking ? new Date(row.start) : null);
  const seconds = ticking ? live : row.seconds;
  const span = row.timed
    ? row.live
      ? `since ${formatTime(new Date(row.start), timeFormat)}`
      : sessionClockSpan(new Date(row.start), new Date(row.start + row.seconds * 1000), timeFormat)
    : null;
  const facts = [
    row.live ? `${dur(Math.max(1, seconds))} so far` : dur(Math.max(1, seconds)),
    row.reached !== null ? `reached ${hrs(row.reached)}` : null,
    row.achievements > 0
      ? row.achievements === 1
        ? '1 achievement'
        : `${row.achievements} achievements`
      : null,
    ...row.marks.map((mark) => mark.text.toLowerCase()),
  ].filter(Boolean);

  return (
    <RailCard
      id="last-time"
      title="Last time"
      data-last-time=""
      link={
        onOpenDay ? (
          <button type="button" onClick={onOpenDay} className={textLinkClass}>
            Open that day
          </button>
        ) : undefined
      }
      className="flex flex-col"
    >
      <p className="font-display text-[30px] leading-none font-bold text-bone">
        {row.live ? 'Playing now' : cap(agoWord(row.day, playDayOf(now)))}
      </p>
      <p className="mt-1.5 text-small text-dust">
        {longDay(row.day, now)}
        {span ? `, ${span}` : ''}
      </p>
      <p className="text-small text-dust">{facts.join(', ')}</p>
      <div className="[&>*:first-child]:mt-2">
        <SessionNote
          sessionId={row.id as SessionId}
          note={row.note}
          editing={editing}
          onEditingChange={setEditing}
          hideAdd
        />
      </div>
      {!editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={cn(textLinkClass, 'mt-2 inline-flex min-h-8 items-center gap-1.5 self-start')}
        >
          <NotebookPen aria-hidden size={13} />
          {row.note ? 'Edit note' : 'Add a note'}
        </button>
      )}
    </RailCard>
  );
};
