import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  NotebookCall,
  NotebookNote,
  TalkErrorReason,
  TalkMessageEnding,
} from '../../../../shared/companion';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { AssistantText, PlainInline } from './assistantText';
import { NoteSlip } from './NoteSlip';
import { callsOf, notesOf, type SlipKind } from './refs';
import type { LiveRef } from './useLiveTurns';
import { ERROR_ACTION_LABELS, VERDICT_HEADLINES, errorCopy, lookedAtLine } from './words';

// UNA RESPUESTA DEL COMPAÑERO (fase 3), guardada o llegando: primero, en una
// línea callada, lo que miró; si dijo que te gustará o no un juego, el
// veredicto en grande; el texto; y las notas del cuaderno que usó, escribió o
// reescribió, en papel. Si no terminó, una marca discreta.

export const UserBubble = ({ text }: { text: string }): React.JSX.Element => (
  <div className="max-w-[520px] self-end rounded-[8px_8px_2px_8px] bg-raised px-4 py-3 text-lead whitespace-pre-wrap text-bone [overflow-wrap:anywhere]">
    <span className="sr-only">You said: </span>
    {text}
  </div>
);

export const LookedAt = ({
  summaries,
}: {
  summaries: readonly string[];
}): React.JSX.Element | null => {
  const line = lookedAtLine(summaries);
  if (!line) return null;
  return (
    <p data-looked-at className="m-0 flex items-start gap-2 text-small text-dust">
      <Search aria-hidden size={14} className="mt-0.5 flex-none" />
      <span>{line}</span>
    </p>
  );
};

export const Verdict = ({ call }: { call: NotebookCall }): React.JSX.Element => (
  <div data-verdict={call.id} className="flex flex-col gap-1">
    <p className="m-0 text-small font-semibold [overflow-wrap:anywhere] text-phosphor">
      {call.gameTitle}
    </p>
    <h3 className="m-0 font-display text-page font-extrabold whitespace-nowrap text-bone">
      {VERDICT_HEADLINES[call.stance]}
    </h3>
    <p data-verdict-statement className="m-0 text-lead [overflow-wrap:anywhere] text-bone">
      {call.statement}
    </p>
  </div>
);

export const Answer = ({
  text,
  summaries,
  refs,
  notes,
  calls,
  endedAs,
  streaming,
  now,
}: {
  text: string;
  summaries: readonly string[];
  refs: readonly LiveRef[];
  notes: ReadonlyMap<string, NotebookNote>;
  calls: ReadonlyMap<string, NotebookCall>;
  endedAs: TalkMessageEnding | null;
  streaming: boolean;
  now: Date;
}): React.JSX.Element => {
  const verdicts = callsOf(refs)
    .map((id) => calls.get(id))
    .filter((call): call is NotebookCall => call !== undefined);
  const slips = notesOf(refs)
    .map(({ id, kind }) => ({ note: notes.get(id), kind }))
    .filter((slip): slip is { note: NotebookNote; kind: SlipKind } => slip.note !== undefined);
  return (
    <section data-answer aria-label="Answer" className="flex max-w-[720px] flex-col gap-4">
      <LookedAt summaries={summaries} />
      {verdicts.map((call) => (
        <Verdict key={call.id} call={call} />
      ))}
      <div aria-live={streaming ? 'polite' : undefined} aria-busy={streaming || undefined}>
        {text.trim() !== '' ? (
          <AssistantText text={text} />
        ) : streaming ? (
          <p className="m-0 text-body text-dust motion-safe:animate-pulse">Thinking…</p>
        ) : null}
      </div>
      {endedAs && (
        <p data-ended={endedAs} className="m-0 text-small text-dust">
          {endedAs === 'stopped' ? 'Stopped' : "Didn't finish"}
        </p>
      )}
      {slips.length > 0 && (
        <div className="flex max-w-[540px] flex-col gap-3">
          {slips.map(({ note, kind }) => (
            <NoteSlip key={note.id} note={note} variant="thread" kind={kind} now={now} />
          ))}
        </div>
      )}
    </section>
  );
};

/** Un fallo, en una frase, con la única acción que lo arregla. */
export const TurnErrorLine = ({
  reason,
  onRetry,
  onNewTalk,
}: {
  reason: TalkErrorReason;
  onRetry: (() => void) | null;
  onNewTalk: () => void;
}): React.JSX.Element => {
  const copy = errorCopy(reason);
  const action = copy.action;
  return (
    <div
      role="alert"
      data-talk-error={reason}
      className="flex max-w-[720px] flex-wrap items-center gap-x-4 gap-y-2 rounded-sm border border-live/40 bg-live/8 px-4 py-3"
    >
      <p className="m-0 min-w-0 flex-[1_1_260px] text-body text-bone">
        <PlainInline text={copy.text} />
      </p>
      {action === 'settings_talk' && (
        <Link to="/settings/talk" className={cn(secondaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.settings_talk}
        </Link>
      )}
      {action === 'settings_keys' && (
        <Link to="/settings/integrations" className={cn(secondaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.settings_keys}
        </Link>
      )}
      {action === 'retry' && onRetry && (
        <button type="button" onClick={onRetry} className={cn(primaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.retry}
        </button>
      )}
      {action === 'new_talk' && (
        <button
          type="button"
          onClick={onNewTalk}
          className={cn(secondaryButtonClass, buttonSize.md)}
        >
          {ERROR_ACTION_LABELS.new_talk}
        </button>
      )}
    </div>
  );
};
