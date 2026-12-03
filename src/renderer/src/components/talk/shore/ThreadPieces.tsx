import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookNote } from '../../../../../shared/companion';
import { focusRing } from '../../shell/controls';
import type { SlipKind } from '../refs';
import { VERDICT_HEADLINES } from '../words';
import { Lantern } from './Lantern';
import { Star } from './Star';
import { lanternStateLine, lanternStateOf } from './water';

// LO QUE QUEDA EN EL HILO DE UNA RESPUESTA (Talk «la orilla»):
// su pronóstico como un farolillo encendido junto al titular; las notas que
// recordó, calladas; y la línea de cada nota que escribió o reescribió, que
// sale cuando su chispa ya ha llegado al cielo.

/** Lo que tarda en encenderse un farolillo recién puesto (ms). */
export const LANTERN_LIGHT_MS = 420;

const linkClass = cn(
  'rounded-[2px] text-small text-dust underline decoration-dust/50 underline-offset-[3px] transition-colors duration-150 hover:text-bone hover:decoration-bone',
  focusRing,
);

/**
 * El veredicto de una respuesta: el farolillo (la carátula del juego con una
 * luz dentro) y a su lado el juego, el titular, la frase y su estado. Puesto
 * al empezar a escribir (`settle`), sale apagado y se enciende enseguida.
 */
export const LanternCard = ({
  call,
  settle = false,
  now,
}: {
  call: NotebookCall;
  settle?: boolean;
  now: Date;
}): React.JSX.Element => {
  const [dark, setDark] = useState(settle);
  useEffect(() => {
    if (!dark) return undefined;
    const timer = setTimeout(() => setDark(false), LANTERN_LIGHT_MS);
    return () => clearTimeout(timer);
  }, [dark]);
  const state = lanternStateOf(call) ?? 'open';
  return (
    <div
      data-verdict={call.id}
      className={cn(
        'flex items-center gap-5.5 pt-2 pb-1',
        settle &&
          'transition-[opacity,translate] duration-320 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none',
      )}
    >
      <span
        data-lantern-card={call.id}
        className="relative mt-[18px] mr-2 mb-3.5 ml-2.5 block flex-none"
      >
        {/* Su luz en la arena: blanda, se apaga antes de cualquier borde. */}
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(closest-side,rgb(255_180_90/0.24),rgb(255_160_70/0.08)_60%,transparent)] transition-opacity duration-700',
            dark || state === 'out' ? 'opacity-0' : 'opacity-100',
          )}
        />
        <Lantern
          gameId={call.gameId}
          externalId={call.externalId}
          title={call.gameTitle}
          width={76}
          light={dark ? 'unlit' : state === 'out' ? 'out' : 'lit'}
        />
      </span>
      <div className="flex min-w-0 flex-col">
        {call.gameId ? (
          <Link
            to={`/games/${call.gameId}`}
            className={cn('self-start text-small text-dust hover:text-bone', focusRing)}
          >
            {call.gameTitle}
          </Link>
        ) : (
          <p className="m-0 text-small text-dust">Its call on {call.gameTitle}</p>
        )}
        <h3 className="m-0 mt-0.5 mb-1.5 font-display text-[34px] leading-[34px] font-bold text-balance text-phosphor-hi">
          {VERDICT_HEADLINES[call.stance]}
        </h3>
        <p
          data-verdict-statement
          className="m-0 text-[16px] leading-[23px] text-bone [overflow-wrap:anywhere]"
        >
          {call.statement}
        </p>
        <p data-lantern-state={state} className="m-0 mt-1.5 text-small text-dust">
          {lanternStateLine(call, now)}
        </p>
      </div>
    </div>
  );
};

/** Las notas que ya tenía y usó para esta respuesta. */
export const Remembered = ({
  notes,
}: {
  notes: readonly NotebookNote[];
}): React.JSX.Element | null =>
  notes.length === 0 ? null : (
    <div data-remembered className="flex flex-col gap-1 text-[14px] leading-[21px]">
      <p className="m-0 text-dust">It remembered</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {notes.map((note) => (
          <li
            key={note.id}
            data-remembered-note={note.id}
            className="flex items-baseline gap-2.5 text-moon/85 italic"
          >
            <Star
              origin={note.originKind}
              brightness="steady"
              size={8}
              className="translate-y-[1px]"
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">{note.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );

/**
 * Una nota que escribió o reescribió en esta respuesta, cuando su chispa ya
 * está en el cielo: qué pasó, la nota, lo que decía antes y el camino a ella.
 */
export const NoteLine = ({
  note,
  kind,
  enter,
}: {
  note: NotebookNote;
  kind: Exclude<SlipKind, 'used'>;
  /** Entra (la respuesta en vivo): un fundido corto. */
  enter: boolean;
}): React.JSX.Element => (
  <div
    data-note-slip={note.id}
    data-note-line={kind}
    className={cn(
      'flex max-w-[600px] items-start gap-3.5 rounded-[12px] border border-[rgb(255_190_110/0.2)] bg-[linear-gradient(90deg,rgb(255_179_71/0.085),transparent_72%)] px-4 py-3',
      enter &&
        'transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none',
    )}
  >
    <span className="mt-1.5 grid size-4 flex-none place-items-center">
      <Star origin={note.originKind} brightness="bright" />
    </span>
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="m-0 text-small text-phosphor-hi">
        {kind === 'added' ? 'New in the sky' : 'It rewrote a star'}
      </p>
      <p className="m-0 text-[16px] leading-[24px] text-bone italic [overflow-wrap:anywhere]">
        {note.text}
      </p>
      {kind === 'rewritten' && note.previousText && (
        <p className="m-0 text-small text-dust [overflow-wrap:anywhere]">
          It used to say: “{note.previousText}”
        </p>
      )}
      <Link to={`/talk/notebook#note-${note.id}`} className={cn(linkClass, 'mt-1 self-start')}>
        See it in the sky
      </Link>
    </div>
  </div>
);
