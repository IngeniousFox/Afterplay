import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookNote, NotebookView } from '../../../../shared/companion';
import { textLinkClass } from '../shell/controls';
import { callOutcome } from './words';

// LOS PRONÓSTICOS, CONTRASTADOS (fases 3 y 4): cuántos acertó y falló, y la
// línea de cada uno con cómo acabó. Un fallo enlaza con la nota a la que llevó.
// En el carril de Talk van los dos últimos; en la página del cuaderno, todos.

const toneClass = {
  right: 'text-success',
  wrong: 'text-bone',
  open: 'text-dust',
} as const;

export const CallItem = ({
  call,
  now,
  notes,
}: {
  call: NotebookCall;
  now: Date;
  notes?: ReadonlyMap<string, NotebookNote>;
}): React.JSX.Element => {
  const outcome = callOutcome(call, now);
  const ledTo = call.rewrittenNoteId ? notes?.get(call.rewrittenNoteId) : undefined;
  return (
    <li
      data-call={call.id}
      data-resolution={call.notPlayedSince ? 'not_played' : call.resolution}
      className="flex flex-col gap-0.75 border-t border-line py-3"
    >
      <span className="font-semibold text-bone [overflow-wrap:anywhere]">
        {call.gameTitle}: {call.statement}
      </span>
      <span className={cn('text-body', toneClass[outcome.tone])}>{outcome.text}</span>
      {ledTo && (
        <span className="text-body text-soft">
          It led to a rewritten note:{' '}
          <Link to="/talk/notebook" className={cn(textLinkClass, 'text-body')}>
            “{ledTo.text}”
          </Link>
        </span>
      )}
    </li>
  );
};

export const CallCounts = ({
  counts,
  size,
}: {
  counts: NotebookView['counts'];
  size: 'md' | 'lg';
}): React.JSX.Element => {
  const asides = [
    counts.open > 0 ? `${counts.open} still open` : null,
    counts.notPlayedSince > 0 ? `${counts.notPlayedSince} not played since` : null,
  ].filter((text): text is string => text !== null);
  // Sin ninguno contrastado todavía, dos ceros enormes no dicen nada.
  if (counts.right + counts.wrong === 0) {
    return (
      <p data-call-counts className="m-0 text-body text-soft">
        {asides.length > 0 ? `${asides.join(', ')}. ` : ''}None checked yet.
      </p>
    );
  }
  const figure = cn(
    'font-display font-extrabold',
    size === 'lg' ? 'text-stat' : 'text-[44px] leading-[44px]',
  );
  return (
    <p data-call-counts className="m-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className={cn(figure, 'text-success')}>{counts.right}</span>
      <span className="text-soft">right</span>
      <span className={cn(figure, 'ml-3 text-bone')}>{counts.wrong}</span>
      <span className="text-soft">wrong</span>
      {asides.length > 0 && <span className="ml-auto text-dust">{asides.join(', ')}</span>}
    </p>
  );
};

export const CallList = ({
  calls,
  now,
  notes,
}: {
  calls: readonly NotebookCall[];
  now: Date;
  notes?: ReadonlyMap<string, NotebookNote>;
}): React.JSX.Element => (
  <ul className="m-0 flex list-none flex-col p-0">
    {calls.map((call) => (
      <CallItem key={call.id} call={call} now={now} notes={notes} />
    ))}
  </ul>
);
