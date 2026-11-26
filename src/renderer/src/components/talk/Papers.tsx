import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookNote, NotebookView } from '../../../../shared/companion';
import { textLinkClass } from '../shell/controls';
import { CallCounts, CallList } from './Calls';
import { NoteSlip } from './NoteSlip';

// SUS PAPELES, A LA DERECHA, EN EL BORDE DE LA LUZ (fase 4). El cuaderno como
// objeto: un bloc con su lomo, y metidas en él las notas que usó esta
// respuesta (las que ya existían; las que escribió van bajo el texto, no aquí).
// Debajo, sus pronósticos como resguardos, los más nuevos primero, con el
// marcador encima. Las frases que explican, solo mientras está vacío.

const entries = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

/** El bloc: lomo de tela arriba, hojas debajo asomando y papel pautado. */
const Pad = ({
  count,
  children,
}: {
  count: number;
  children?: React.ReactNode;
}): React.JSX.Element => (
  <div data-notebook-pad className="relative">
    {/* Las hojas de debajo, un poco movidas. */}
    <span
      aria-hidden
      className="absolute inset-x-1.5 top-3 -bottom-1.5 rotate-[1.2deg] rounded-[3px] bg-[#d9d1bc] shadow-[0_14px_22px_-10px_rgb(3_6_7/0.9)]"
    />
    <span
      aria-hidden
      className="absolute inset-x-0.5 top-2 -bottom-0.5 -rotate-[0.6deg] rounded-[3px] bg-[#e1dac6]"
    />
    <div
      className={cn(
        'relative flex flex-col overflow-hidden rounded-[3px] bg-paper text-ink shadow-[0_18px_28px_-14px_rgb(3_6_7/0.95)]',
        // Papel pautado.
        'bg-[repeating-linear-gradient(180deg,transparent_0_25px,rgb(27_19_5/0.1)_25px_26px)] [background-position:0_10px]',
      )}
    >
      {/* El lomo: tela oscura con su costura. */}
      <div className="relative h-5 flex-none bg-[linear-gradient(180deg,#3b2d1f,#241a11)] shadow-[0_2px_3px_rgb(0_0_0/0.35)]">
        <span className="absolute inset-x-3 top-1/2 border-t border-dashed border-[#a8896a]/55" />
      </div>
      <div className="flex flex-col gap-3 px-5 pt-4 pb-4.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="m-0 font-display text-[30px] leading-[30px] font-extrabold text-ink">
            Its notebook
          </h2>
          {count > 0 && (
            <span className="text-small font-semibold text-ink-soft">{entries(count)}</span>
          )}
        </div>
        {children}
        <Link
          to="/talk/notebook"
          className="self-start rounded-[2px] text-body font-semibold text-ink underline decoration-ink/35 underline-offset-[5px] outline-hidden hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {count === 0 ? 'Open the notebook' : `Open the notebook, ${entries(count)}`}
        </Link>
      </div>
    </div>
  </div>
);

export const Papers = ({
  view,
  usedNoteIds,
  now,
  fade,
}: {
  view: NotebookView;
  /** Las notas que ya existían y usó la respuesta (nunca las que escribió en ella). */
  usedNoteIds: readonly string[];
  now: Date;
  /** Lo usado cambió por una respuesta en vivo: entra fundiéndose. */
  fade: boolean;
}): React.JSX.Element => {
  const byId = new Map(view.notes.map((note) => [note.id, note]));
  const used = usedNoteIds
    .map((id) => byId.get(id))
    .filter((note): note is NotebookNote => note !== undefined);
  const shown: NotebookCall[] = view.calls.slice(0, 3);
  const enter =
    fade &&
    'transition-[opacity,translate] duration-220 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none';
  return (
    <aside
      aria-label="Notebook and calls"
      className="flex flex-col gap-10 md:grid md:grid-cols-2 md:items-start md:gap-12 xl:flex xl:items-stretch"
    >
      <Pad count={view.notes.length}>
        {view.notes.length === 0 ? (
          <p className="m-0 text-body text-ink-soft">
            Nothing in it yet. It writes here when it learns something about you that lasts.
          </p>
        ) : used.length > 0 ? (
          <div
            key={used.map((note) => note.id).join(' ')}
            data-used-notes
            className={cn('flex flex-col gap-2.5', enter)}
          >
            <p className="m-0 text-small font-semibold text-ink-soft">Used in this answer</p>
            {used.map((note) => (
              <NoteSlip key={note.id} note={note} variant="rail" kind="used" now={now} />
            ))}
          </div>
        ) : (
          <p className="m-0 text-body text-ink-soft">What it has learned about you.</p>
        )}
      </Pad>

      <section aria-label="Its calls" className="flex flex-col gap-4">
        <h2 className="m-0 font-display text-title font-bold text-bone">Its calls</h2>
        {view.calls.length === 0 ? (
          <>
            <p className="m-0 text-body text-dust">
              Every time it says you would or wouldn&apos;t like something, it signs a stub. What
              you then play stamps it right or wrong.
            </p>
            <p className="m-0 text-body text-soft">No calls yet.</p>
          </>
        ) : (
          <div
            key={view.calls.map((call) => call.id).join(' ')}
            className={cn('flex flex-col gap-5', enter)}
          >
            <CallCounts counts={view.counts} size="md" />
            <CallList calls={shown} now={now} notes={byId} />
            {view.calls.length > shown.length && (
              <Link to="/talk/notebook" className={cn(textLinkClass, 'self-start text-body')}>
                All {view.calls.length} calls
              </Link>
            )}
          </div>
        )}
      </section>
    </aside>
  );
};
