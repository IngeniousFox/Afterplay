import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type {
  NotebookCall,
  NotebookNote,
  NotebookView,
  TalkConversationSummary,
  TalkErrorReason,
  TalkMessageView,
} from '../../../shared/companion';
import type { GameId } from '../../../shared/entityIds';
import { Answer, TurnErrorLine, UserBubble } from '../components/talk/Answer';
import { CallCounts, CallList } from '../components/talk/Calls';
import { Composer } from '../components/talk/Composer';
import { NoteSlip } from '../components/talk/NoteSlip';
import {
  NEW_TALK,
  pendingShown,
  userMessageCount,
  type PendingMessage,
} from '../components/talk/pending';
import { useLiveTurns, type LiveRef } from '../components/talk/useLiveTurns';
import { modelName, relativeDay } from '../components/talk/words';
import {
  buttonSize,
  focusRingInset,
  secondaryButtonClass,
  textLinkClass,
} from '../components/shell/controls';
import { useGame } from '../hooks/games';
import { useTalkSettings } from '../hooks/settings';
import {
  isRefusal,
  useCallChecks,
  useCancelTalkTurn,
  useNotebook,
  useStartTalkTurn,
  useTalkConversation,
  useTalkConversations,
} from '../hooks/talk';

// LA PESTAÑA TALK (fase 3, maqueta «Main»): a la izquierda las conversaciones
// de este PC y «New talk»; en medio el hilo y donde se escribe; a la derecha
// las notas que usó la última respuesta, el enlace al cuaderno y sus
// pronósticos. En ventanas estrechas cae a una columna: hilo, carril y lista.

const EMPTY_VIEW: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

// La columna de lectura que comparten el hilo y la caja de escribir: crece con
// la ventana hasta una medida cómoda y se centra.
const threadColumn = 'mx-auto flex w-full max-w-[800px] flex-col gap-5.5';

const refsOf = (message: TalkMessageView): LiveRef[] =>
  (message.toolsUsed ?? []).flatMap((tool) => (tool.ref ? [tool.ref] : []));

const ConversationList = ({
  conversations,
  onNew,
}: {
  conversations: readonly TalkConversationSummary[];
  onNew: () => void;
}): React.JSX.Element => (
  <nav aria-label="Talks on this PC" className="flex flex-col gap-4.5">
    <button
      type="button"
      onClick={onNew}
      className={cn(secondaryButtonClass, buttonSize.md, 'h-11 w-full')}
    >
      New talk
    </button>
    <div className="flex flex-col gap-1">
      <h2 className="m-0 mb-1 text-small font-semibold text-dust">Earlier</h2>
      {conversations.length === 0 ? (
        <p className="m-0 text-small text-dust">
          Your talks will be listed here. They stay on this PC.
        </p>
      ) : (
        conversations.map((conversation) => (
          <NavLink
            key={conversation.id}
            to={`/talk/${conversation.id}`}
            className={cn(
              'flex flex-col gap-0.5 rounded-sm px-3 py-2.5 text-bone hover:bg-bone/5',
              'aria-[current=page]:bg-selected',
              focusRingInset,
            )}
          >
            <span className="font-semibold [overflow-wrap:anywhere]">{conversation.title}</span>
            <span className="text-micro text-dust">
              {relativeDay(conversation.lastActivityAt)}
              {conversation.running ? ' · answering' : ''}
            </span>
          </NavLink>
        ))
      )}
    </div>
  </nav>
);

const SideRail = ({
  view,
  usedNoteIds,
  now,
}: {
  view: NotebookView;
  usedNoteIds: readonly string[];
  now: Date;
}): React.JSX.Element => {
  const byId = new Map(view.notes.map((note) => [note.id, note]));
  const used = usedNoteIds
    .map((id) => byId.get(id))
    .filter((note): note is NotebookNote => note !== undefined);
  const resolved = view.calls.filter((call) => call.resolution !== 'open').slice(0, 2);
  const shown: NotebookCall[] = resolved.length > 0 ? resolved : view.calls.slice(0, 2);
  return (
    <aside aria-label="Notebook and calls" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-title font-bold text-bone">Notebook</h2>
        <p className="m-0 text-body text-dust">
          {view.notes.length === 0
            ? 'Nothing in it yet. It writes here when it learns something about you that lasts.'
            : used.length > 0
              ? 'What it has learned about you. Used in this answer:'
              : 'What it has learned about you.'}
        </p>
      </div>
      {used.length > 0 && (
        <div className="flex flex-col gap-3">
          {used.map((note) => (
            <NoteSlip key={note.id} note={note} variant="rail" now={now} />
          ))}
        </div>
      )}
      <Link to="/talk/notebook" className={cn(secondaryButtonClass, buttonSize.md, 'h-11 w-full')}>
        {view.notes.length === 0
          ? 'Open the notebook'
          : `Open the whole notebook, ${view.notes.length} ${view.notes.length === 1 ? 'entry' : 'entries'}`}
      </Link>

      <div className="flex flex-col gap-2.5 border-t border-line pt-4.5">
        <h2 className="m-0 font-display text-title font-bold text-bone">Its calls</h2>
        <p className="m-0 text-body text-dust">
          Every time it says you would or wouldn&apos;t like something, checked against what you
          then play.
        </p>
        {view.calls.length === 0 ? (
          <p className="m-0 text-body text-soft">No calls yet.</p>
        ) : (
          <>
            <CallCounts counts={view.counts} size="md" />
            <CallList calls={shown} now={now} notes={byId} />
          </>
        )}
      </div>
    </aside>
  );
};

const EmptyThread = ({ gameTitle }: { gameTitle: string | null }): React.JSX.Element => (
  <div className="flex max-w-[620px] flex-col gap-3 pt-6">
    <h1 className="m-0 font-display text-page font-extrabold text-balance text-bone">
      {gameTitle ? `Talk about ${gameTitle}` : 'Talk about games'}
    </h1>
    <p className="m-0 text-lead text-soft">
      {gameTitle
        ? 'Ask whether it is for you, or tell me how it went. I will look at what you played before I answer.'
        : 'Ask about a game, or tell me how the last one went. I look things up in your library before I answer, and I keep a notebook of what I learn about you.'}
    </p>
  </div>
);

export const Talk = (): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const { conversationId = null } = useParams();
  const [search] = useSearchParams();
  const gameParam = conversationId ? null : search.get('game');
  const navigate = useNavigate();
  const enabled = settings?.enabled === true;

  const { data: listData } = useTalkConversations();
  const { data: detailData } = useTalkConversation(conversationId);
  const { data: viewData } = useNotebook(enabled);
  useCallChecks(enabled);
  const { data: game } = useGame((gameParam as GameId | null) ?? null);
  const start = useStartTalkTurn();
  const cancel = useCancelTalkTurn();
  const { live } = useLiveTurns();
  const [startError, setStartError] = useState<TalkErrorReason | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  // Lo recién mandado, por conversación (NEW_TALK si aún no tiene id). Una vez
  // guardado deja de pintarse solo (la cuenta solo crece) y el siguiente envío
  // a esa conversación lo reemplaza: no hace falta borrarlo.
  const [pendingBy, setPendingBy] = useState<Record<string, PendingMessage>>({});
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastAnswerRef = useRef<HTMLDivElement | null>(null);
  const [now] = useState(() => new Date());

  const conversations = listData && !isRefusal(listData) ? listData : [];
  const detail = detailData && !isRefusal(detailData) ? detailData : null;
  const view = viewData && !isRefusal(viewData) ? viewData : EMPTY_VIEW;
  const notes = useMemo(() => new Map(view.notes.map((n) => [n.id, n])), [view.notes]);
  const calls = useMemo(() => new Map(view.calls.map((c) => [c.id, c])), [view.calls]);
  // Fallos que lo jugado destapó y de los que aún no se habló (§15.10.4).
  const followUps = view.calls.filter(
    (call) => call.resolution === 'wrong' && call.resolvedBy === 'rule' && !call.followedUpAt,
  );
  const turn = conversationId ? live[conversationId] : undefined;
  const messages = detail?.messages ?? [];
  const pendingKey = conversationId ?? NEW_TALK;
  const savedUserCount = userMessageCount(messages);
  const pendingEntry = pendingBy[pendingKey];
  const pending = pendingShown(pendingEntry, savedUserCount) ? pendingEntry : null;
  // Lo vivo se pinta mientras no esté guardado.
  const liveShown =
    turn &&
    (turn.status === 'running' ||
      (turn.messageId !== null && !messages.some((m) => m.id === turn.messageId)) ||
      (turn.status === 'error' &&
        turn.text.trim() !== '' &&
        messages.at(-1)?.role !== 'assistant'));
  const running = turn?.status === 'running';
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const usedNoteIds =
    running || liveShown
      ? (turn?.refs ?? []).filter((r) => r.kind === 'note').map((r) => r.id)
      : (lastAssistant?.notesUsed ?? []);
  const errorReason =
    startError ?? (turn?.status === 'error' ? (turn.error?.reason ?? null) : null);
  const gameTitle = detail?.conversation.gameId ? null : (game?.title ?? null);

  // Al terminar una respuesta, el foco va a ella... salvo que estés escribiendo.
  const finished = turn && turn.status !== 'running' ? turn.turnId : null;
  useEffect(() => {
    if (!finished) return;
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) return;
    lastAnswerRef.current?.focus({ preventScroll: true });
  }, [finished, messages.length]);

  // El hilo baja solo con lo nuevo, salvo que la persona haya subido a leer.
  // Por debajo de 1280 px desplaza la página entera y no el hilo: se mira el
  // elemento que se desplazó, sea cual sea.
  const stickToEnd = useRef(true);
  const onThreadScroll = (event: React.UIEvent<HTMLElement>): void => {
    const el = event.target as HTMLElement;
    // Solo cuenta el hilo (desde 1280 px) o la página entera (por debajo).
    if (!('threadScroll' in el.dataset) && el !== event.currentTarget) return;
    stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };
  const streamed = turn?.text.length ?? 0;
  const activity = turn?.tools.length ?? 0;
  useEffect(() => {
    if (!stickToEnd.current) return;
    threadEndRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
  }, [messages.length, streamed, activity, pending]);
  if (settings && !enabled) return <Navigate to="/home" replace />;

  const send = (text: string): boolean => {
    setStartError(null);
    stickToEnd.current = true;
    setLastSent(text);
    // Se ve ya, antes de que el main conteste.
    const key = pendingKey;
    setPendingBy((current) => ({ ...current, [key]: { text, savedUserCount } }));
    // Si no llegó a empezar, no queda como mandado: el fallo y «Try again» lo cuentan.
    const drop = (): void =>
      setPendingBy((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    start.mutate(
      {
        conversationId,
        text,
        gameId: conversationId ? null : (gameParam ?? null),
      },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            drop();
            setStartError(result.reason);
            return;
          }
          if (result.conversationId !== conversationId) {
            // La charla nueva ya tiene id: lo pendiente pasa a ella.
            setPendingBy((current) => {
              const moved = current[key];
              const next = { ...current };
              delete next[key];
              if (moved) next[result.conversationId] = { ...moved, savedUserCount: 0 };
              return next;
            });
            void navigate(`/talk/${result.conversationId}`);
          }
        },
        onError: () => {
          drop();
          setStartError('engine_failed');
        },
      },
    );
    return true;
  };

  // Quién contesta: lo que dijo el motor en el último turno (el Claude Code
  // lo lee de su línea init) o, si aún no habló, lo que se sabe del ajuste.
  const answering =
    turn?.model ??
    detail?.conversation.model ??
    (settings?.engine === 'api-key'
      ? settings.apiModel
      : settings?.localModel && settings.localModel !== 'default'
        ? settings.localModel
        : null);
  const who = answering ? `${modelName(answering)}, ` : '';
  const engineNote =
    settings?.engine === 'local-claude'
      ? `${who ? `${who}through` : 'Runs on'} the Claude Code on this PC. It reads your library and its notebook, nothing else.`
      : `${who ? `${who}with` : 'Runs with'} your Anthropic API key. It reads your library and its notebook, nothing else.`;

  return (
    <div
      data-testid="talk-page"
      onScrollCapture={onThreadScroll}
      className="grid h-full min-h-0 auto-rows-max grid-cols-1 content-start overflow-y-auto xl:auto-rows-auto lg:grid-cols-[minmax(200px,240px)_minmax(0,1fr)] xl:grid-cols-[minmax(200px,250px)_minmax(0,1fr)_minmax(300px,360px)] 2xl:grid-cols-[minmax(240px,280px)_minmax(0,1fr)_minmax(340px,400px)] xl:content-stretch xl:overflow-hidden"
    >
      <div
        id="talk-earlier"
        tabIndex={-1}
        className="order-3 border-t border-line px-5 py-6 outline-hidden lg:order-none lg:row-span-2 lg:border-t-0 lg:border-r xl:row-span-1 xl:overflow-y-auto"
      >
        <ConversationList
          conversations={conversations}
          onNew={() => {
            setStartError(null);
            void navigate('/talk');
            composerRef.current?.focus();
          }}
        />
      </div>

      <main className="order-1 flex min-h-[560px] min-w-0 flex-col lg:order-none xl:min-h-0">
        <div
          data-thread-scroll
          className="flex flex-auto flex-col px-6 pt-7 pb-4 lg:px-10 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:[scrollbar-gutter:stable_both-edges]"
        >
          <div className={threadColumn}>
            {/* En una columna la lista queda abajo: «New talk» y el salto a la
              lista, arriba del hilo. */}
            <div className="flex flex-wrap items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => {
                  setStartError(null);
                  void navigate('/talk');
                  composerRef.current?.focus();
                }}
                className={cn(secondaryButtonClass, buttonSize.md, 'h-11')}
              >
                New talk
              </button>
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const list = document.getElementById('talk-earlier');
                    list?.scrollIntoView({ block: 'start' });
                    list?.focus({ preventScroll: true });
                  }}
                  className={cn(textLinkClass, 'text-body')}
                >
                  Earlier talks ({conversations.length})
                </button>
              )}
            </div>
            {messages.length === 0 && !liveShown && !pending && (
              <EmptyThread gameTitle={gameTitle} />
            )}
            {!conversationId && followUps.length > 0 && (
              <ul
                aria-label="Calls that turned out wrong"
                className="m-0 flex list-none flex-col gap-2 p-0"
              >
                {followUps.map((call) => (
                  <li key={call.id} data-follow-up={call.id} className="text-body text-soft">
                    It was wrong about {call.gameTitle}.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setStartError(null);
                        void navigate(
                          call.gameId ? `/talk?game=${encodeURIComponent(call.gameId)}` : '/talk',
                        );
                        setTimeout(() => composerRef.current?.focus(), 0);
                      }}
                      className={cn(textLinkClass, 'text-body')}
                    >
                      Tell it why?
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {messages.map((message, index) => {
              const isLastAnswer = message.id === lastAssistant?.id && !liveShown;
              return message.role === 'user' ? (
                <UserBubble key={message.id} text={message.text} />
              ) : (
                <div
                  key={message.id}
                  ref={isLastAnswer ? lastAnswerRef : undefined}
                  tabIndex={isLastAnswer ? -1 : undefined}
                  className="outline-hidden"
                  data-message-index={index}
                >
                  <Answer
                    text={message.text}
                    summaries={(message.toolsUsed ?? []).map((tool) => tool.summary)}
                    refs={refsOf(message)}
                    notes={notes}
                    calls={calls}
                    endedAs={message.endedAs}
                    streaming={false}
                    now={now}
                  />
                </div>
              );
            })}
            {pending && <UserBubble text={pending.text} />}
            {turn && liveShown && (
              <div ref={lastAnswerRef} tabIndex={-1} className="outline-hidden">
                <Answer
                  text={turn.text}
                  summaries={turn.tools.map((tool) => tool.summary + (tool.ok ? '' : ' (failed)'))}
                  refs={turn.refs}
                  notes={notes}
                  calls={calls}
                  endedAs={turn.status === 'cancelled' ? 'stopped' : null}
                  streaming={turn.status === 'running'}
                  now={now}
                />
              </div>
            )}
            {errorReason && (
              <TurnErrorLine
                reason={errorReason}
                onRetry={lastSent ? () => send(lastSent) : null}
                onNewTalk={() => {
                  setStartError(null);
                  void navigate('/talk');
                }}
              />
            )}
            <div ref={threadEndRef} />
          </div>
        </div>
        {/* Por debajo de 1280 px se desplaza la página entera: la caja se queda
            pegada abajo mientras el hilo esté a la vista. */}
        <div className="sticky bottom-0 z-10 flex-none bg-background px-6 pt-2 pb-6 lg:px-10 xl:static xl:bg-transparent">
          <div className={threadColumn}>
            <Composer
              ref={composerRef}
              running={running}
              placeholder={
                gameTitle
                  ? `Ask about ${gameTitle}`
                  : 'Ask about a game, or tell me how the last one went'
              }
              engineNote={engineNote}
              onSend={send}
              onStop={() => {
                if (conversationId) cancel.mutate(conversationId);
              }}
            />
          </div>
        </div>
        {/* La respuesta entera, una vez, para quien usa un lector de pantalla:
            el texto que se va descubriendo en pantalla no se anuncia. */}
        <div aria-live="polite" className="sr-only">
          {turn?.status === 'done' ? turn.text : ''}
        </div>
      </main>

      <div className="order-2 border-t border-line bg-inset px-5 py-6 lg:order-none lg:col-start-2 xl:col-start-auto xl:overflow-y-auto xl:border-t-0 xl:border-l">
        <SideRail view={view} usedNoteIds={usedNoteIds} now={now} />
        <p className="mt-6 text-micro text-dust">
          Talks stay on this PC. The notebook and its calls sync to your other PCs.{' '}
          <Link to="/settings/talk" className={textLinkClass}>
            Talk settings
          </Link>
        </p>
      </div>
    </div>
  );
};
