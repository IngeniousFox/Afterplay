import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  TALK_SEARCH_QUERY_MAX,
  TALK_TITLE_MAX,
  type TalkConversationSummary,
  type TalkSearchResult,
} from '../../../../shared/companion';
import { useReducedMotion } from '../fx/motion';
import {
  buttonSize,
  focusRing,
  focusRingInset,
  liveButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../shell/controls';
import { isRefusal, useTalkSearch } from '../../hooks/talk';
import { groupTalks, markRanges, repeatedTitles, startedLineOf, type MarkedPiece } from './desk';
import { useTimeFormat } from '../../hooks/settings';
import { GameBox } from './GameBox';
import { rowLightOf, type RowLight } from './shore/rowLight';
import { SandCover } from './shore/SandCover';
import { RenameField, TalkMenu } from './TalkMenu';

// OTRAS NOCHES (Talk «la orilla»): las charlas, a la izquierda, en la arena.
// Arriba «New talk» y el buscador; debajo, las charlas por tiempo (Today,
// Yesterday, This week y los meses). Cada fila lleva una luz pequeña que se
// apaga con el tiempo (rowLight.ts): la que contesta late; la que acabó
// mientras mirabas otra se queda brillante hasta que la abres. Una charla de
// un juego lleva su carátula diminuta. Cada fila se renombra en su sitio y, al
// borrarla, la propia fila pregunta y luego se recoge.

const LIGHT_CLASS: Record<RowLight, string> = {
  pulse:
    'bg-[#ffe2a8] shadow-[0_0_12px_4px_rgb(255_179_71/0.9)] motion-safe:animate-[pulse-soft_1.3s_var(--ease-in-out)_infinite]',
  bright: 'bg-phosphor shadow-[0_0_10px_3px_rgb(255_179_71/0.7)]',
  orange: 'bg-[#ff8a3a] shadow-[0_0_8px_2px_rgb(255_130_50/0.65)]',
  dull: 'bg-[#a8452a] shadow-[0_0_5px_1px_rgb(200_80_40/0.5)]',
  grey: 'bg-[#4a4f50]',
};

/** La misma luz, como resplandor de la carátula de la fila (más cerca, más luz). */
const COVER_GLOW: Record<RowLight, string> = {
  pulse: 'shadow-[0_0_12px_rgb(255_190_100/0.85)]',
  bright: 'shadow-[0_0_11px_rgb(255_190_100/0.7)]',
  orange: 'shadow-[0_0_9px_rgb(255_170_90/0.42)]',
  dull: 'shadow-[0_0_7px_rgb(220_120_70/0.24)]',
  grey: 'shadow-[0_1px_3px_rgb(0_0_0/0.6)] opacity-75',
};

/** La luz de una charla: lo cerca que está. */
const RowLightDot = ({
  light,
  answering,
  unread,
}: {
  light: RowLight;
  answering: boolean;
  unread: boolean;
}): React.JSX.Element => (
  <span
    data-row-light={light}
    data-talk-answering={answering || undefined}
    data-talk-unread={(!answering && unread) || undefined}
    className={cn('block size-[9px] flex-none rounded-full', LIGHT_CLASS[light])}
  >
    {answering && <span className="sr-only">Answering</span>}
    {!answering && unread && <span className="sr-only">New answer</span>}
  </span>
);

const Marked = ({ pieces }: { pieces: MarkedPiece[] }): React.JSX.Element => (
  <>
    {pieces.map((piece, index) =>
      piece.hit ? (
        <mark
          key={index}
          className="bg-phosphor/14 text-phosphor-hi underline decoration-phosphor/60 underline-offset-[3px]"
        >
          {piece.text}
        </mark>
      ) : (
        <span key={index}>{piece.text}</span>
      ),
    )}
  </>
);

const SearchResults = ({
  results,
  onLeaveTop,
}: {
  results: readonly TalkSearchResult[];
  onLeaveTop: () => void;
}): React.JSX.Element => {
  const listRef = useRef<HTMLUListElement | null>(null);
  const { conversationId = null } = useParams();
  const move = (event: React.KeyboardEvent, step: number): void => {
    const links = [
      ...(listRef.current?.querySelectorAll<HTMLElement>('[data-search-result]') ?? []),
    ];
    const at = links.indexOf(document.activeElement as HTMLElement);
    const next = at + step;
    event.preventDefault();
    if (next < 0) onLeaveTop();
    else links[Math.min(next, links.length - 1)]?.focus();
  };
  if (results.length === 0) {
    return <p className="m-0 px-3 text-body text-dust">No talk mentions that.</p>;
  }
  return (
    <ul
      ref={listRef}
      aria-label="Talks found"
      className="m-0 flex list-none flex-col gap-0.5 p-0"
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') move(event, 1);
        else if (event.key === 'ArrowUp') move(event, -1);
      }}
    >
      {results.map((result) => {
        const { conversation } = result;
        const to = result.messageId
          ? `/talk/${conversation.id}?at=${encodeURIComponent(result.messageId)}`
          : `/talk/${conversation.id}`;
        return (
          <li key={conversation.id}>
            <Link
              to={to}
              data-search-result={conversation.id}
              aria-current={conversation.id === conversationId ? 'page' : undefined}
              className={cn(
                // Como las filas: encima se aclara; la charla abierta, en la luz.
                'flex flex-col gap-1 rounded-md px-3 py-2.5 transition-colors duration-150 ease-out hover:bg-bone/7',
                'aria-[current=page]:bg-phosphor/8',
                focusRingInset,
              )}
            >
              <span className="text-body font-semibold text-bone [overflow-wrap:anywhere]">
                <Marked pieces={markRanges(conversation.title, result.titleRanges)} />
              </span>
              {/* El primer mensaje suele ser el título: no se repite. */}
              {result.snippet !== '' && result.snippet !== conversation.title && (
                <span className="text-small text-soft [overflow-wrap:anywhere]">
                  {result.matchIn === 'user' && <span className="text-dust">You: </span>}
                  <Marked pieces={markRanges(result.snippet, result.snippetRanges)} />
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

const Row = ({
  talk,
  answering,
  unread,
  leaving,
  now,
  onRename,
  onDelete,
  startedLine = null,
}: {
  talk: TalkConversationSummary;
  answering: boolean;
  unread: boolean;
  leaving: boolean;
  now: Date;
  onRename: (title: string) => void;
  onDelete: () => void;
  /** Solo si otra charla se llama igual: cuándo empezó esta. */
  startedLine?: string | null;
}): React.JSX.Element => {
  const [mode, setMode] = useState<'idle' | 'rename' | 'ask'>('idle');
  const keepRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (mode === 'ask') keepRef.current?.focus();
  }, [mode]);
  const light = rowLightOf({ lastActivityAt: talk.lastActivityAt, now, answering, unread });
  return (
    <li
      data-talk-row={talk.id}
      data-leaving={leaving || undefined}
      className={cn(
        'grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
        leaving && 'grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        {mode === 'ask' ? (
          <div
            role="group"
            aria-label="Delete this talk?"
            className="flex flex-col gap-2.5 rounded-md border border-live/30 bg-live/6 px-3 py-3"
          >
            <p className="m-0 text-body text-bone">
              <span className="font-semibold">Delete this talk?</span> What it learned stays in the
              sky.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onDelete}
                className={cn(liveButtonClass, buttonSize.md, 'h-9')}
              >
                Delete
              </button>
              <button
                ref={keepRef}
                type="button"
                onClick={() => setMode('idle')}
                className={cn(secondaryButtonClass, buttonSize.md, 'h-9')}
              >
                Keep
              </button>
            </div>
          </div>
        ) : mode === 'rename' ? (
          <div className="flex items-center gap-2.5 px-3 py-1.5">
            <RenameField
              initial={talk.title}
              max={TALK_TITLE_MAX}
              label="Talk title"
              onSave={(title) => {
                onRename(title);
                setMode('idle');
              }}
              onCancel={() => setMode('idle')}
              className="h-9 w-full text-body font-semibold"
            />
          </div>
        ) : (
          <div className="group/row relative">
            <NavLink
              to={`/talk/${talk.id}`}
              className={cn(
                'flex items-center gap-2.5 rounded-[8px] py-2 pr-11 pl-2 text-[14.5px] leading-[20px] font-medium text-bone/90 transition-colors duration-150 ease-out hover:bg-bone/6 hover:text-bone',
                'aria-[current=page]:bg-[rgb(246_168_33/0.14)] aria-[current=page]:text-bone aria-[current=page]:outline-1 aria-[current=page]:outline-[rgb(246_168_33/0.4)]',
                focusRingInset,
              )}
            >
              <RowLightDot light={light} answering={answering} unread={unread} />
              {/* Su carátula: la del juego del que trata la charla (el suyo, o el
                  primero que el compañero puso delante), de Afterplay o de fuera;
                  si no ha tocado ninguno, una losa de noche. Con la luz de la fila. */}
              {talk.cover?.gameId ? (
                <GameBox
                  gameId={talk.cover.gameId}
                  title={talk.cover.title}
                  print="xs"
                  className={cn('w-[26px] rounded-[3px]', COVER_GLOW[light])}
                />
              ) : talk.cover ? (
                <span
                  data-talk-cover="outside"
                  className={cn('block flex-none rounded-[3px]', COVER_GLOW[light])}
                >
                  <SandCover
                    coverUrl={talk.cover.coverUrl}
                    title={talk.cover.title.slice(0, 1)}
                    className="w-[26px] rotate-0 shadow-none"
                  />
                </span>
              ) : (
                <span
                  aria-hidden
                  data-talk-cover="none"
                  className={cn(
                    'block aspect-[3/4] w-[26px] flex-none rounded-[3px] border border-[rgb(200_215_255/0.16)] bg-[linear-gradient(160deg,#2a3558,#0d1430)]',
                    COVER_GLOW[light],
                  )}
                />
              )}
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {talk.title}
                {/* Varias charlas con el mismo título: la hora a la que empezó cada una (TLK-H17). */}
                {startedLine && (
                  <span data-talk-started className="block text-small text-dust">
                    {startedLine}
                  </span>
                )}
              </span>
            </NavLink>
            <TalkMenu
              title={talk.title}
              onRename={() => setMode('rename')}
              onDelete={() => setMode('ask')}
              // Siempre a la vista: callado en reposo, claro al señalarlo.
              className="absolute top-1/2 right-1 -translate-y-1/2 text-dust/70 group-hover/row:text-dust hover:text-bone focus-visible:text-bone data-open:text-bone"
            />
          </div>
        )}
      </div>
    </li>
  );
};

export const TalkList = ({
  talks,
  answeringIds,
  unreadIds,
  leavingIds,
  now,
  onNew,
  onRename,
  onDelete,
  onShowMore = null,
}: {
  talks: readonly TalkConversationSummary[];
  /** Hay charlas más viejas que las de la lista: las trae (TLK-H16). */
  onShowMore?: (() => void) | null;
  answeringIds: ReadonlySet<string>;
  unreadIds: ReadonlySet<string>;
  leavingIds: ReadonlySet<string>;
  now: Date;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (talk: TalkConversationSummary) => void;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 120);
    return () => clearTimeout(timer);
  }, [query]);
  const { data } = useTalkSearch(debounced);
  const searching = query.trim() !== '';
  const results = data && !isRefusal(data) && debounced !== '' ? data : null;

  const groups = groupTalks(talks, now);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const repeated = repeatedTitles(talks);
  return (
    <nav aria-label="Talks on this PC" className="flex flex-col gap-4">
      <button
        type="button"
        onClick={onNew}
        className={cn(primaryButtonClass, buttonSize.md, 'h-11 w-full gap-2 px-4')}
      >
        <Plus size={17} aria-hidden />
        New talk
      </button>

      <div className="relative">
        <Search
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-dust"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          maxLength={TALK_SEARCH_QUERY_MAX}
          placeholder="Search your talks"
          aria-label="Search your talks"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              if (query !== '') {
                event.preventDefault();
                setQuery('');
                setDebounced('');
              }
            } else if (event.key === 'ArrowDown') {
              const first = resultsRef.current?.querySelector<HTMLElement>('[data-search-result]');
              if (first) {
                event.preventDefault();
                first.focus();
              }
            } else if (event.key === 'Enter') {
              // El primero de ESTA búsqueda (no el de la anterior, que se ve
              // mientras llega la nueva): se pregunta ya, sin esperar la pausa.
              const asked = query.trim();
              if (asked === '') return;
              event.preventDefault();
              void window.api.talk.searchConversations(asked).then((found) => {
                const first = !isRefusal(found) ? found[0] : undefined;
                if (!first) return;
                void navigate(
                  first.messageId
                    ? `/talk/${first.conversation.id}?at=${encodeURIComponent(first.messageId)}`
                    : `/talk/${first.conversation.id}`,
                );
              });
            }
          }}
          className={cn(
            'h-10.5 w-full rounded-md border border-[#2e3f5e] bg-[rgb(19_31_51/0.72)] pr-9 pl-10 text-body text-bone placeholder:text-dust [&::-webkit-search-cancel-button]:hidden',
            'transition-[border-color,box-shadow] duration-150 ease-out focus-visible:border-phosphor/45 focus-visible:shadow-focus-field',
            'outline-hidden',
          )}
        />
        {query !== '' && (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => {
              setQuery('');
              setDebounced('');
              inputRef.current?.focus();
            }}
            className={cn(
              'absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-dust hover:text-bone',
              focusRing,
            )}
          >
            <X size={15} aria-hidden />
          </button>
        )}
      </div>

      {searching ? (
        <div ref={resultsRef} data-talk-search-results>
          {results !== null && (
            <SearchResults results={results} onLeaveTop={() => inputRef.current?.focus()} />
          )}
        </div>
      ) : talks.length === 0 ? (
        <p className="m-0 px-1 text-small text-dust">
          Your talks will be listed here. They stay on this PC.
        </p>
      ) : (
        <div className="flex flex-col gap-4.5">
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label} className="flex flex-col gap-0.5">
              <h2 className="m-0 mb-1 px-3 text-small font-medium text-dust">{group.label}</h2>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {group.talks.map((talk) => (
                  <Row
                    key={talk.id}
                    talk={talk}
                    answering={answeringIds.has(talk.id)}
                    unread={unreadIds.has(talk.id)}
                    leaving={leavingIds.has(talk.id) && !reduced}
                    now={now}
                    onRename={(title) => onRename(talk.id, title)}
                    onDelete={() => onDelete(talk)}
                    startedLine={
                      repeated.has(talk.title)
                        ? startedLineOf(talk.createdAt, now, timeFormat)
                        : null
                    }
                  />
                ))}
              </ul>
            </section>
          ))}
          {/* Lo que dice la luz de cada fila, a la vista y no solo al pasar el ratón (TLK-H17). */}
          <p data-talks-light-legend className="m-0 px-3 text-micro text-dust">
            The light by each talk fades as it gets older. It pulses while Claude answers, and stays
            bright on an answer you haven&apos;t opened yet.
          </p>
          {onShowMore && (
            <button
              type="button"
              data-talks-more
              onClick={onShowMore}
              className={cn(secondaryButtonClass, buttonSize.md, 'self-start')}
            >
              Show older talks
            </button>
          )}
        </div>
      )}
    </nav>
  );
};
