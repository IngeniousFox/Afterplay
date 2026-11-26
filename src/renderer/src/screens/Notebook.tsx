import { useId, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  NOTEBOOK_SECTIONS,
  NOTE_TEXT_MAX,
  type NotebookSection,
  type NotebookView,
} from '../../../shared/companion';
import { CallCounts, CallList } from '../components/talk/Calls';
import { NoteSlip } from '../components/talk/NoteSlip';
import { paperClass } from '../components/talk/paper';
import { SECTION_TITLES } from '../components/talk/words';
import { buttonSize, secondaryButtonClass, textLinkClass } from '../components/shell/controls';
import { useTalkSettings } from '../hooks/settings';
import { isRefusal, useAddNote, useCallChecks, useNotebook } from '../hooks/talk';

// EL CUADERNO (fase 3, maqueta «Notebook»): lo que sabe de ti, en tres
// secciones de notas en papel, y a su lado sus pronósticos contrastados. Todo
// lo que se toca aquí lo hace la persona: escribir una nota, reescribirla
// (guardando lo que decía), confirmarla o arrancarla (preguntando una vez).

const EMPTY: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

const WriteNote = ({ onDone }: { onDone: () => void }): React.JSX.Element => {
  const add = useAddNote();
  const [text, setText] = useState('');
  const [section, setSection] = useState<NotebookSection>('pulls_you_in');
  const textId = useId();
  const sectionId = useId();
  const failed =
    add.isError || (add.data !== undefined && (add.data === null || isRefusal(add.data)));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        add.mutate(
          { section, text },
          {
            onSuccess: (result) => {
              if (result && !isRefusal(result)) {
                setText('');
                onDone();
              }
            },
          },
        );
      }}
      className={cn(paperClass, 'flex max-w-[620px] flex-col gap-3 px-4 py-4')}
    >
      <label htmlFor={textId} className="text-small font-semibold text-[#5b4a2c]">
        Your note, in your own words
      </label>
      <textarea
        id={textId}
        rows={3}
        value={text}
        maxLength={NOTE_TEXT_MAX}
        onChange={(event) => setText(event.target.value)}
        autoFocus
        className="min-w-0 resize-y rounded-[2px] border border-wood-edge/60 bg-paper p-2 text-lead text-ink italic outline-hidden focus-visible:border-ink"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={sectionId} className="text-small font-semibold text-[#5b4a2c]">
          Goes under
        </label>
        <select
          id={sectionId}
          value={section}
          onChange={(event) => setSection(event.target.value as NotebookSection)}
          className="h-11 rounded-sm border border-wood-edge bg-paper px-2 text-body text-ink outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {NOTEBOOK_SECTIONS.map((key) => (
            <option key={key} value={key}>
              {SECTION_TITLES[key]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={add.isPending || !text.trim()}
          className="inline-flex h-11 items-center rounded-sm border border-wood-edge bg-ink px-4 text-body font-semibold text-paper outline-hidden hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50"
        >
          Put it in the notebook
        </button>
        <button
          type="button"
          onClick={onDone}
          className="inline-flex h-11 items-center rounded-sm bg-transparent px-3 text-body font-semibold text-[#5b4a2c] outline-hidden hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Cancel
        </button>
      </div>
      {failed && (
        <p role="alert" className="m-0 text-small font-semibold text-[#8a2a24]">
          That didn&apos;t save. Try again.
        </p>
      )}
    </form>
  );
};

export const Notebook = (): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const enabled = settings?.enabled === true;
  const { data } = useNotebook(enabled);
  useCallChecks(enabled);
  const [writing, setWriting] = useState(false);
  const [now] = useState(() => new Date());
  if (settings && !enabled) return <Navigate to="/home" replace />;
  const view = data && !isRefusal(data) ? data : EMPTY;
  const count = view.notes.length;

  return (
    <div data-testid="notebook-page" className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-9 px-6 pt-9 pb-12 lg:px-10">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-2.5">
            <Link to="/talk" className={cn(textLinkClass, 'self-start text-body text-dust')}>
              Back to the talk
            </Link>
            <h1 className="m-0 font-display text-stat font-extrabold text-bone">
              What it knows about you
            </h1>
            <p className="m-0 max-w-[620px] text-lead text-soft">
              {count === 0
                ? 'Nothing yet. It writes short notes here, in its own words, when it learns something about you that lasts. You can write one yourself too.'
                : `${count} ${count === 1 ? 'thing' : 'things'}, written in its own words. It reads all of them before it answers. Rewrite one, or tear it out, and it talks to you differently from the next message.`}
            </p>
          </div>
          {!writing && (
            <button
              type="button"
              onClick={() => setWriting(true)}
              className={cn(secondaryButtonClass, buttonSize.md, 'h-11')}
            >
              Write a note yourself
            </button>
          )}
        </div>

        {writing && <WriteNote onDone={() => setWriting(false)} />}

        <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
          <section aria-label="Notes" className="flex min-w-0 flex-[999_1_560px] flex-col gap-7">
            {NOTEBOOK_SECTIONS.map((section) => {
              const notes = view.notes.filter((note) => note.section === section);
              return (
                <div key={section} className="flex flex-col gap-3.5">
                  <h2 className="m-0 font-display text-title font-bold text-bone">
                    {SECTION_TITLES[section]}
                  </h2>
                  {notes.length === 0 ? (
                    <p className="m-0 text-body text-dust">Nothing here yet.</p>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                      {notes.map((note) => (
                        <NoteSlip key={note.id} note={note} variant="notebook" now={now} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <aside
            aria-label="Its calls"
            className="flex min-w-0 max-w-[440px] flex-[1_1_360px] flex-col gap-4 rounded-md border border-line bg-panel px-5.5 pt-5.5 pb-6"
          >
            <h2 className="m-0 font-display text-title font-bold text-bone">Its calls, checked</h2>
            <p className="m-0 text-body text-soft">
              It keeps score against itself. Each time it says you will or won&apos;t like a game,
              the call is written here and checked against what you then play.
            </p>
            {view.calls.length === 0 ? (
              <p className="m-0 text-body text-dust">No calls yet.</p>
            ) : (
              <>
                <CallCounts counts={view.counts} size="lg" />
                <CallList
                  calls={view.calls}
                  now={now}
                  notes={new Map(view.notes.map((note) => [note.id, note]))}
                />
              </>
            )}
          </aside>
        </div>

        <p className="m-0 max-w-[760px] text-body text-dust">
          The notebook and its calls sync to your other PCs; your talks stay on this one. Each
          answer sends the notebook and the parts of your library it looked up to Claude.
        </p>
      </div>
    </div>
  );
};
