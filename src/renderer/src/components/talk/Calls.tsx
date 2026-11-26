import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookView } from '../../../../shared/companion';
import { callOutcome } from './words';

// LOS PRONÓSTICOS, CONTRASTADOS (fase 3): cuántos acertó y falló, y la línea de
// cada uno con cómo acabó. En el carril de Talk van los dos últimos; en la
// página del cuaderno, todos los que llegan.

const toneClass = {
  right: 'text-success',
  wrong: 'text-bone',
  open: 'text-dust',
} as const;

export const CallItem = ({ call, now }: { call: NotebookCall; now: Date }): React.JSX.Element => {
  const outcome = callOutcome(call, now);
  return (
    <li data-call={call.id} className="flex flex-col gap-0.75 border-t border-line py-3">
      <span className="font-semibold text-bone [overflow-wrap:anywhere]">
        {call.gameTitle}: {call.statement}
      </span>
      <span className={cn('text-body', toneClass[outcome.tone])}>{outcome.text}</span>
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
  // Sin ninguno contrastado todavía, dos ceros enormes no dicen nada.
  if (counts.right + counts.wrong === 0) {
    return (
      <p className="m-0 text-body text-soft">
        {counts.open} {counts.open === 1 ? 'call' : 'calls'} still open. None checked yet.
      </p>
    );
  }
  const figure = cn(
    'font-display font-extrabold',
    size === 'lg' ? 'text-stat' : 'text-[44px] leading-[44px]',
  );
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className={cn(figure, 'text-success')}>{counts.right}</span>
      <span className="text-soft">right</span>
      <span className={cn(figure, 'ml-3 text-bone')}>{counts.wrong}</span>
      <span className="text-soft">wrong</span>
      {counts.open > 0 && <span className="ml-auto text-dust">{counts.open} still open</span>}
    </p>
  );
};

export const CallList = ({
  calls,
  now,
}: {
  calls: readonly NotebookCall[];
  now: Date;
}): React.JSX.Element => (
  <ul className="m-0 flex list-none flex-col p-0">
    {calls.map((call) => (
      <CallItem key={call.id} call={call} now={now} />
    ))}
  </ul>
);
