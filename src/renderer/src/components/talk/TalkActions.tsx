import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, Flag, NotebookPen, Pin, PinOff, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TalkAction } from '../../../../shared/companion';
import { actionLine, type ActionEntry } from './actions';
import type { GameId } from '../../../../shared/entityIds';
import { useSettleTalkProposal, useUndoTalkAction, type TalkActionTarget } from '../../hooks/talk';
import { useCreateIteration } from '../../hooks/iterations';
import { useAddStateEvent } from '../../hooks/stateEvents';
import { applyStatusChange, statedDay } from '../../lib/statusChange';
import { formatDayMonthYear } from '../../../../shared/format';
import { isStatusAllowed, STATUS_META } from '../../lib/gameStatus';
import { buttonSize, focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';

// LO QUE HIZO TALK EN UNA RESPUESTA (sus «manos», decisión «directo con
// deshacer»): una línea por cosa hecha bajo el texto, con «Undo» SIEMPRE a la
// vista; lo deshecho se queda, apagado, diciendo que se deshizo. Si ya no se
// puede deshacer (el juego se tocó después), el botón se apaga y dice por qué.
// Un cambio de estado nunca lo hace él: sale como una propuesta con su botón,
// el mismo cambio que el botón de estado de la ficha, y «Not now».

const ICONS = {
  add_to_plan: Plus,
  pin: Pin,
  unpin: PinOff,
  order: ArrowDownUp,
  note: NotebookPen,
  status: Flag,
} as const;

/** El título del juego, que lleva a su ficha si sigue en Afterplay. */
const GameName = ({
  action,
  hrefOf,
}: {
  action: TalkAction;
  hrefOf: (gameId: string) => string | null;
}): React.JSX.Element => {
  const href = hrefOf(action.gameId);
  if (!href) return <>{action.title}</>;
  return (
    <Link
      to={href}
      className={cn(
        'text-inherit underline decoration-line-strong underline-offset-2 hover:decoration-bone',
        focusRing,
      )}
    >
      {action.title}
    </Link>
  );
};

const smallButton = cn(secondaryButtonClass, 'h-[30px] px-3 text-small');

const DoneLine = ({
  action,
  busy,
  canUndo,
  onUndo,
  hrefOf,
}: {
  action: TalkAction;
  busy: boolean;
  /** Ya guardada la respuesta (en vivo aún no se puede pedir). */
  canUndo: boolean;
  onUndo: () => void;
  hrefOf: (gameId: string) => string | null;
}): React.JSX.Element => {
  const Icon = ICONS[action.kind];
  const undone = action.state === 'undone';
  const blocked = !undone && action.undoBlocked ? action.undoBlocked : null;
  return (
    <li
      data-talk-action={action.kind}
      data-action-state={action.state}
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5"
    >
      <span
        className={cn(
          'flex min-w-0 flex-[1_1_260px] items-start gap-2.5 text-body',
          undone ? 'text-dust line-through decoration-dust/60' : 'font-semibold text-[#ffcf8a]',
        )}
      >
        <Icon
          aria-hidden
          size={15}
          className={cn('mt-[3px] flex-none', undone ? 'text-dust' : 'text-[#ffcf8a]')}
        />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {action.kind === 'order' ? (
            actionLine(action)
          ) : (
            <>
              {actionLine(action).split(action.title)[0]}
              <GameName action={action} hrefOf={hrefOf} />
              {actionLine(action).split(action.title).slice(1).join(action.title)}
            </>
          )}
          {action.kind === 'note' && action.detail && (
            <span className="mt-0.5 block text-small font-normal text-soft no-underline">
              “{action.detail}”
            </span>
          )}
        </span>
      </span>
      {undone ? (
        <span data-action-undone className="text-small text-dust">
          Undone
        </span>
      ) : (
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {blocked && (
            <span data-undo-blocked className="text-small text-dust">
              {blocked}
            </span>
          )}
          <button
            type="button"
            data-undo-action
            disabled={busy || !canUndo || blocked !== null}
            onClick={onUndo}
            className={cn(smallButton, 'disabled:cursor-default disabled:opacity-50')}
          >
            {busy ? 'Undoing…' : 'Undo'}
          </button>
        </span>
      )}
    </li>
  );
};

const ProposalCard = ({
  action,
  busy,
  canAnswer,
  onAccept,
  onDecline,
  onUndo,
  hrefOf,
}: {
  action: TalkAction;
  busy: boolean;
  canAnswer: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onUndo: () => void;
  hrefOf: (gameId: string) => string | null;
}): React.JSX.Element => {
  const label = action.detail ?? 'that';
  const note = action.proposed?.note ?? null;
  // El día que dijo la persona, a la vista antes de pulsar (TLK-H18).
  const day = statedDay(action.proposed?.on);
  const onDay = day ? ` on ${formatDayMonthYear(day)}` : '';
  return (
    <li
      data-talk-proposal={action.proposed?.status ?? 'status'}
      data-action-state={action.state}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3"
    >
      <span className="flex min-w-0 flex-[1_1_260px] items-start gap-2.5 text-body text-bone">
        <Flag aria-hidden size={15} className="mt-[3px] flex-none text-[#ffcf8a]" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {action.state === 'proposed' && (
            <>
              Mark <GameName action={action} hrefOf={hrefOf} /> as {label}
              {onDay}?
            </>
          )}
          {action.state === 'accepted' && `Marked ${action.title} as ${label}${onDay}`}
          {action.state === 'declined' && (
            <span className="text-dust">Left {action.title} as it was</span>
          )}
          {action.state === 'undone' && (
            <span className="text-dust line-through decoration-dust/60">
              Marked {action.title} as {label}
              {onDay}
            </span>
          )}
          {note && action.state !== 'declined' && (
            <span className="mt-0.5 block text-small text-soft">“{note}”</span>
          )}
        </span>
      </span>
      {action.state === 'proposed' && (
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-accept-proposal
            disabled={busy || !canAnswer}
            onClick={onAccept}
            className={cn(primaryButtonClass, buttonSize.sm, 'disabled:opacity-50')}
          >
            {`Mark as ${label}`}
          </button>
          <button
            type="button"
            data-decline-proposal
            disabled={busy || !canAnswer}
            onClick={onDecline}
            className={cn(smallButton, 'disabled:opacity-50')}
          >
            Not now
          </button>
        </span>
      )}
      {action.state === 'accepted' && (
        <button
          type="button"
          data-undo-action
          disabled={busy}
          onClick={onUndo}
          className={cn(smallButton, 'disabled:opacity-50')}
        >
          {busy ? 'Undoing…' : 'Undo'}
        </button>
      )}
      {action.state === 'undone' && (
        <span data-action-undone className="text-small text-dust">
          Undone
        </span>
      )}
    </li>
  );
};

/**
 * Lo hecho y lo propuesto en una respuesta. Sin `messageId` (aún llegando) se
 * ve igual pero los botones esperan a que se guarde.
 */
export const TalkActions = ({
  entries,
  conversationId,
  messageId,
  hrefOf,
}: {
  entries: readonly ActionEntry[];
  /** Dónde está hoy cada juego (null: ya no está en Afterplay). */
  hrefOf: (gameId: string) => string | null;
  conversationId: string | null;
  messageId: string | null;
}): React.JSX.Element | null => {
  const undo = useUndoTalkAction();
  const settle = useSettleTalkProposal();
  const addIteration = useCreateIteration();
  const addStateEvent = useAddStateEvent();
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (entries.length === 0) return null;
  const ready = conversationId !== null && messageId !== null;

  const run = async (
    index: number,
    work: () => Promise<{ ok: boolean; message?: string }>,
  ): Promise<void> => {
    setBusy(index);
    setProblem(null);
    try {
      const result = await work();
      if (!result.ok) setProblem(result.message ?? 'That could not be done.');
    } catch {
      setProblem('That could not be done.');
    } finally {
      setBusy(null);
    }
  };

  const target = (index: number): TalkActionTarget => ({
    conversationId: conversationId ?? '',
    messageId: messageId ?? '',
    index,
  });

  const accept = (index: number, action: TalkAction): void =>
    void run(index, async () => {
      const status = action.proposed?.status;
      const game = await window.api.games.getById(action.gameId as GameId);
      if (!status || !game) return { ok: false, message: 'That game is no longer in Afterplay.' };
      // La propuesta se hizo con el juego como estaba; si desde entonces ha
      // pasado a (o dejado de ser) endless, el estado puede no valerle ya.
      if (!isStatusAllowed(status, game.endless)) {
        return {
          ok: false,
          message: game.endless
            ? `${game.title} has no ending now, so it can't be ${STATUS_META[status].label}.`
            : `${game.title} has an ending now, so it can't be ${STATUS_META[status].label}.`,
        };
      }
      // El mismo cambio que el botón de estado de la ficha.
      const created = await applyStatusChange(
        game,
        status,
        action.proposed?.note ?? null,
        { addIteration, addStateEvent },
        statedDay(action.proposed?.on),
      );
      return settle.mutateAsync({
        ...target(index),
        outcome: 'accepted',
        created: {
          eventIds: created.eventIds.map(String),
          iterationId:
            created.createdIterationId === null ? null : String(created.createdIterationId),
        },
      });
    });

  return (
    <div data-talk-actions className="flex flex-col gap-1">
      <ul
        aria-label="What it did in Afterplay"
        // Recibos de lo hecho: filetes cálidos, Undo a la derecha de cada uno.
        className="m-0 flex list-none flex-col divide-y divide-[rgb(255_207_138/0.16)] border-t border-[rgb(255_207_138/0.26)] p-0"
      >
        {entries.map(({ index, action }) =>
          action.kind === 'status' ? (
            <ProposalCard
              key={index}
              action={action}
              busy={busy === index}
              canAnswer={ready}
              onAccept={() => accept(index, action)}
              onDecline={() =>
                void run(index, () => settle.mutateAsync({ ...target(index), outcome: 'declined' }))
              }
              onUndo={() => void run(index, () => undo.mutateAsync(target(index)))}
              hrefOf={hrefOf}
            />
          ) : (
            <DoneLine
              key={index}
              action={action}
              busy={busy === index}
              canUndo={ready}
              onUndo={() => void run(index, () => undo.mutateAsync(target(index)))}
              hrefOf={hrefOf}
            />
          ),
        )}
      </ul>
      {problem && (
        <p role="alert" data-action-problem className="m-0 text-small text-phosphor">
          {problem}
        </p>
      )}
    </div>
  );
};
