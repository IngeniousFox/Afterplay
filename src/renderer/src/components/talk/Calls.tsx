import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookNote, NotebookView } from '../../../../shared/companion';
import { CallStub } from './Stub';

// LOS PRONÓSTICOS, CONTRASTADOS (fases 3 y 4): el marcador (aciertos, fallos y
// abiertos, en la letra de los titulares) y cada pronóstico como un resguardo
// con su sello. En el carril de Talk van los últimos; en la página del
// cuaderno, todos. Los dos sitios comparten esto, así que dicen lo mismo.

export const CallItem = CallStub;

const Figure = ({
  value,
  label,
  tone,
  size,
}: {
  value: number;
  label: string;
  tone: string;
  size: 'md' | 'lg';
}): React.JSX.Element => (
  <span className="flex flex-col">
    <span
      className={cn(
        'font-display font-extrabold tabular-nums',
        size === 'lg' ? 'text-stat' : 'text-[46px] leading-[44px]',
        tone,
      )}
    >
      {value}
    </span>
    <span className="text-small text-dust">{label}</span>
  </span>
);

export const CallCounts = ({
  counts,
  size,
}: {
  counts: NotebookView['counts'];
  size: 'md' | 'lg';
}): React.JSX.Element => {
  const aside =
    counts.notPlayedSince > 0 ? `${counts.notPlayedSince} not played since, left out.` : null;
  // Sin ninguno contrastado todavía, dos ceros enormes no dicen nada.
  if (counts.right + counts.wrong === 0) {
    return (
      <p data-call-counts className="m-0 text-body text-soft">
        {counts.open > 0 ? `${counts.open} still open. ` : ''}None checked yet.
        {aside ? ` ${aside}` : ''}
      </p>
    );
  }
  return (
    <div data-call-counts className="flex flex-col gap-1.5">
      <p className="m-0 flex flex-wrap items-end gap-x-7 gap-y-2">
        <Figure value={counts.right} label="right" tone="text-success" size={size} />
        <Figure value={counts.wrong} label="wrong" tone="text-bone" size={size} />
        <Figure value={counts.open} label="still open" tone="text-dust" size={size} />
      </p>
      {aside && <p className="m-0 text-small text-dust">{aside}</p>}
    </div>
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
  <ul className="m-0 flex flex-col gap-3.5 p-0">
    {calls.map((call) => (
      <CallStub key={call.id} call={call} now={now} notes={notes} />
    ))}
  </ul>
);
