import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  NotebookNote,
  NotebookView,
  TalkConversationSummary,
  TalkErrorReason,
  TalkMessageView,
} from '../../../shared/companion';
import type { GameId } from '../../../shared/entityIds';
import { Answer, TurnErrorLine, UserBubble } from '../components/talk/Answer';
import { Composer } from '../components/talk/Composer';
import {
  dayMark,
  lookedGames,
  newDay,
  openingBoxes,
  type OpeningBox,
} from '../components/talk/desk';
import {
  NEW_TALK,
  pendingShown,
  userMessageCount,
  type PendingMessage,
} from '../components/talk/pending';
import { notesOf } from '../components/talk/refs';
import { layoutCamp, SHORE_WIDE } from '../components/talk/shore/campLayout';
import { Camp } from '../components/talk/shore/Camp';
import { openingWords } from '../components/talk/shore/opening';
import { Panorama, WATER_PX } from '../components/talk/shore/Panorama';
import { createShoreFx, ShoreFxContext } from '../components/talk/shore/shoreFx';
import { Star } from '../components/talk/shore/Star';
import { notesCount } from '../components/talk/shore/stars';
import { TalkHeader } from '../components/talk/TalkHeader';
import { TalkList } from '../components/talk/TalkList';
import { useLiveTurns, type LiveRef } from '../components/talk/useLiveTurns';
import { activityPhrase, modelName } from '../components/talk/words';
import { prefersReducedMotion, useReducedMotion } from '../components/fx/motion';
import { focusRing, textLinkClass } from '../components/shell/controls';
import { useGame } from '../hooks/games';
import { useTalkSettings } from '../hooks/settings';
import {
  isRefusal,
  useCallChecks,
  useCancelTalkTurn,
  useDeleteTalk,
  useNotebook,
  useRenameTalk,
  useStartTalkTurn,
  useTalkConversation,
  useTalkConversations,
  useTalkStarters,
} from '../hooks/talk';

// LA PESTAÑA TALK: «LA ORILLA». Home es la ventana a la ciudad de lo que
// terminaste; Talk es la orilla de enfrente, de noche, donde te sientas con
// alguien que ha visto todo lo que has jugado. Una sola escena en cuatro
// profundidades, de arriba abajo: cielo, ciudad, agua y orilla. Arriba, el
// panorama (Panorama: sus notas como estrellas, sus pronósticos como
// farolillos, la misma ciudad que Home); abajo, la arena oscura con su grano y
// el frío que baja del cielo, y tres zonas sin caja: «Other nights» a la
// izquierda, la charla en medio y, a la derecha, las cajas en la arena (Camp:
// la del juego de la charla y las que miró). Lo tuyo es luz de luna; lo suyo,
// luz de farol. Por debajo de 1100 px, una columna: las charlas se abren
// encima y las cajas se esconden al hablar. La apertura de una charla vacía
// pone un arco de cajas bajo la caja de escribir; el primer envío lo lleva
// todo a su sitio en un solo movimiento.

const EMPTY_VIEW: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

/** La columna de lectura del hilo y de la caja de escribir. */
const threadColumn = 'mx-auto flex w-full max-w-[760px] flex-col';

/** El primer envío: la caja de escribir viaja al pie (ms). */
const TRAVEL_MS = 680;
const TRAVEL_EASE = 'cubic-bezier(.3,.7,.2,1)';

const clamp = (min: number, value: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** El alto del panorama con una charla abierta y en la apertura (px), por el alto de la pantalla. */
const panoramaHeights = (height: number): { talk: number; opening: number } => ({
  talk: Math.round(clamp(190, height * 0.25, 320)),
  opening: Math.round(clamp(200, height * 0.3, 380)),
});

const refsOf = (message: TalkMessageView): LiveRef[] =>
  (message.toolsUsed ?? []).flatMap((tool) => (tool.ref ? [tool.ref] : []));

/** El título que tendrá una charla nueva (lo deriva el main del primer mensaje). */
const provisionalTitle = (text: string): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= 60 ? clean : `${clean.slice(0, 59).trimEnd()}…`;
};

/** Las notas que usó una respuesta (ya existían): nunca las que escribió o reescribió en ella. */
const usedOf = (refs: readonly LiveRef[], fallback: readonly string[] | null): string[] => {
  const all = notesOf(refs);
  const written = new Set(all.filter((note) => note.kind !== 'used').map((note) => note.id));
  const used = all.filter((note) => note.kind === 'used').map((note) => note.id);
  return [...new Set([...used, ...(fallback ?? [])])].filter((id) => !written.has(id));
};

/** Un separador de día, callado, cuando una charla sigue otro día. */
const DayMark = ({ date, now }: { date: Date; now: Date }): React.JSX.Element => (
  <p
    data-day-mark
    className="m-0 flex items-center gap-4 py-1 text-small font-medium text-dust before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line"
  >
    {dayMark(date, now)}
  </p>
);

/** Lo de la apertura que se va con el primer envío: una copia quieta que se funde. */
type Ghost = { top: number; left: number; width: number; heading: string; line: string | null };

/** La pastilla de las notas (y, en estrecho, las preguntas del corro). */
const chipClass = cn(
  'flex min-h-[38px] items-center gap-2.5 rounded-full border border-[rgb(200_215_255/0.18)] bg-[rgb(120_150_220/0.06)] px-3.5 py-1.5 text-body text-moon transition-colors duration-150',
  'hover:border-[rgb(200_215_255/0.5)] hover:text-white aria-pressed:border-[rgb(200_215_255/0.5)] aria-pressed:text-white',
  focusRing,
);

const nightsButtonClass = cn(
  'inline-flex h-9 flex-none items-center gap-2 rounded-[8px] border border-line-strong bg-[rgb(12_16_18/0.6)] px-3 text-small font-medium text-bone hover:border-line-hover min-[1100px]:hidden',
  focusRing,
);

export const Talk = ({
  routeConversationId,
}: {
  /**
   * La charla que se ve, si la decide quien monta Talk (TalkStage: mientras se
   * mira el cielo, Talk sigue montado con la charla de antes).
   */
  routeConversationId?: string | null;
} = {}): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const { conversationId: paramId = null } = useParams();
  const conversationId = routeConversationId !== undefined ? routeConversationId : paramId;
  const [search, setSearch] = useSearchParams();
  const gameParam = conversationId ? null : search.get('game');
  const atParam = conversationId ? search.get('at') : null;
  const navigate = useNavigate();
  const enabled = settings?.enabled === true;
  const reduced = useReducedMotion();
  const [fx] = useState(createShoreFx);

  const { data: listData } = useTalkConversations();
  const { data: detailData } = useTalkConversation(conversationId);
  const { data: viewData } = useNotebook(enabled);
  useCallChecks(enabled);
  const { data: startersData } = useTalkStarters(enabled && !conversationId);
  const { data: game } = useGame((gameParam as GameId | null) ?? null);
  const start = useStartTalkTurn();
  const cancel = useCancelTalkTurn();
  const rename = useRenameTalk();
  const remove = useDeleteTalk();
  const { live, clear } = useLiveTurns();
  const [startError, setStartError] = useState<TalkErrorReason | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  // Lo recién mandado, por conversación (NEW_TALK si aún no tiene id). Una vez
  // guardado deja de pintarse solo (la cuenta solo crece) y el siguiente envío
  // a esa conversación lo reemplaza: no hace falta borrarlo.
  const [pendingBy, setPendingBy] = useState<Record<string, PendingMessage>>({});
  // Una charla nueva conserva su hilo (y lo que se está escribiendo) al pasar
  // de /talk a /talk/<id>: el id nuevo apunta a la clave del hilo de entonces.
  const [threadAliases, setThreadAliases] = useState<Record<string, string>>({});
  const [newTalkSeq, setNewTalkSeq] = useState(0);
  // La respuesta en vivo que aún no ha acabado de escribirse (`hilo:clave`).
  const [unsettled, setUnsettled] = useState<string | null>(null);
  // La respuesta en vivo cuyos farolillos y chispas aún no han llegado (`hilo:clave`),
  // y lo que ya llegó: hasta entonces, no está ni en el agua ni en el cielo.
  const [flying, setFlying] = useState<string | null>(null);
  const [landed, setLanded] = useState<ReadonlySet<string>>(new Set());
  // «Stop» pulsado en esta conversación: el botón lo dice al momento.
  const [stopAsked, setStopAsked] = useState<string | null>(null);
  // Lo escrito y sin mandar, por charla.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // La caja elegida en el corro (el juego de la charla nueva).
  const [picked, setPicked] = useState<OpeningBox | null>(null);
  // El juego y el título de una charla recién mandada, mientras el main no los trae.
  const [sentAs, setSentAs] = useState<
    Record<string, { subject: { gameId: string; title: string } | null; title: string }>
  >({});
  // Respuestas que acabaron mientras mirabas otra charla, y charlas que se van.
  const [unread, setUnread] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // El mensaje al que llevó una búsqueda, encendido un momento.
  const [lit, setLit] = useState<{ id: string; fading: boolean } | null>(null);
  // Arriba leyendo con algo nuevo debajo.
  const [away, setAway] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  // En una columna: «Other nights» abierto encima de la orilla.
  const [nightsOpen, setNightsOpen] = useState(false);
  // Lo que mide la escena.
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [shore, setShore] = useState({ width: 0, height: 0, top: 0 });
  // La ciudad del panorama llega cuando el renderer está ocioso.
  const [cityOn, setCityOn] = useState(false);
  const stopOnStart = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastAnswerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shoreRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const openingEndRef = useRef<HTMLDivElement | null>(null);
  const dockFrom = useRef<DOMRect | null>(null);
  const [now] = useState(() => new Date());

  const conversations = useMemo(
    () =>
      (listData && !isRefusal(listData) ? listData : []).filter(
        (talk) => !gone.has(talk.id) || leaving.has(talk.id),
      ),
    [listData, leaving, gone],
  );
  const detail = detailData && !isRefusal(detailData) ? detailData : null;
  const view = viewData && !isRefusal(viewData) ? viewData : EMPTY_VIEW;
  const notes = useMemo(() => new Map(view.notes.map((n) => [n.id, n])), [view.notes]);
  const calls = useMemo(() => new Map(view.calls.map((c) => [c.id, c])), [view.calls]);
  // Fallos que lo jugado destapó y de los que aún no se habló (§15.10.4).
  const followUps = view.calls.filter(
    (call) => call.resolution === 'wrong' && call.resolvedBy === 'rule' && !call.followedUpAt,
  );
  const starters = startersData && !isRefusal(startersData) ? startersData : [];
  // Las cajas de la apertura (desde un juego, solo ese).
  const boxes = gameParam ? [] : openingBoxes(starters, followUps, now);
  const ringBoxes = boxes.filter(
    (box): box is Extract<OpeningBox, { kind: 'game' }> => box.kind === 'game',
  );
  const notebookBox = boxes.find((box) => box.kind === 'notebook') ?? null;
  const messages = detail?.messages ?? [];
  const pendingKey = conversationId ?? NEW_TALK;
  const savedUserCount = userMessageCount(messages);
  const pendingEntry = pendingBy[pendingKey];
  const pending = pendingShown(pendingEntry, savedUserCount) ? pendingEntry : null;
  // El turno en vivo de esta conversación. Con un mensaje pendiente, el turno
  // que ya había (el anterior) no cuenta: el nuevo aún no ha empezado.
  const anyTurn = conversationId ? live[conversationId] : undefined;
  const turn = anyTurn && (!pending || anyTurn.turnId !== pending.turnBefore) ? anyTurn : undefined;
  // Mandado y aún sin turno: ya se ve como en marcha (Stop, la actividad).
  const awaiting = pending !== null && !turn;
  // Lo vivo se pinta mientras no esté guardado.
  const liveShown =
    awaiting ||
    (turn !== undefined &&
      (turn.status === 'running' ||
        (turn.messageId !== null && !messages.some((m) => m.id === turn.messageId)) ||
        (turn.status === 'error' &&
          turn.text.trim() !== '' &&
          messages.at(-1)?.role !== 'assistant')));
  const running = awaiting || turn?.status === 'running';
  // El hilo, con claves que no cambian cuando lo vivo pasa a guardado: cada
  // mensaje de la persona es `user-N` y lo que le contesta, `reply-N-k`. Así la
  // burbuja pendiente y la respuesta en vivo son el mismo elemento que luego
  // trae lo guardado: nada se vuelve a montar ni a animar.
  const liveOrdinal = pending ? pending.savedUserCount + 1 : savedUserCount;
  const liveKey = `reply-${liveOrdinal}-0`;
  const threadKey = conversationId
    ? (threadAliases[conversationId] ?? conversationId)
    : `new-${newTalkSeq}`;
  const draftKey = conversationId ?? `new:${gameParam ?? ''}`;
  const draft = drafts[draftKey] ?? '';
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const writingLive = unsettled === `${threadKey}:${liveKey}`;
  const errorReason =
    startError ?? (turn?.status === 'error' ? (turn.error?.reason ?? null) : null);
  const gameTitle = game?.title ?? null;
  const opening = messages.length === 0 && !liveShown && !pending && !conversationId;
  const openingMode: 'boxes' | 'empty' | 'game' =
    gameParam && gameTitle ? 'game' : ringBoxes.length > 0 ? 'boxes' : 'empty';
  const words = openingWords({ mode: openingMode, gameTitle });

  // El juego de la charla: el de la conversación guardada, el que se eligió en
  // el corro o el de la ficha desde la que se llegó.
  const conversationGame = detail?.conversation.gameId ?? null;
  const { data: conversationGameData } = useGame((conversationGame as GameId | null) ?? null);
  const sent = sentAs[threadKey];
  const subject: { gameId: string; title: string } | null = conversationGame
    ? { gameId: conversationGame, title: conversationGameData?.title ?? sent?.subject?.title ?? '' }
    : (sent?.subject ??
      (picked?.kind === 'game'
        ? { gameId: picked.gameId, title: picked.gameTitle }
        : gameParam && gameTitle
          ? { gameId: gameParam, title: gameTitle }
          : null));
  const headerTitle = detail?.conversation.title ?? sent?.title ?? null;

  // Las charlas que contestan ahora y las que acabaron mientras mirabas otra.
  const answeringIds = useMemo(() => {
    const ids = new Set(conversations.filter((talk) => talk.running).map((talk) => talk.id));
    for (const [id, entry] of Object.entries(live)) {
      if (entry.status === 'running' && !gone.has(id)) ids.add(id);
      else if (entry.status !== 'running') ids.delete(id);
    }
    return ids;
  }, [conversations, live, gone]);
  // Una respuesta que acaba en otra charla deja su brasa encendida hasta que la abres.
  const [seenLive, setSeenLive] = useState(live);
  if (seenLive !== live) {
    setSeenLive(live);
    const added = Object.entries(live)
      .filter(
        ([id, entry]) =>
          seenLive[id]?.status === 'running' &&
          entry.status === 'done' &&
          id !== conversationId &&
          !gone.has(id),
      )
      .map(([id]) => id);
    if (added.length > 0) setUnread((current) => new Set([...current, ...added]));
  }

  // Al cambiar de charla: la caja elegida, el aviso de «nuevo debajo» y lo que
  // volaba se van, y la que se abre deja de tener una respuesta sin leer.
  const routeKey = `${conversationId ?? ''}|${gameParam ?? ''}`;
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (seenRoute !== routeKey) {
    const fromNew = seenRoute.startsWith('|') && conversationId !== null;
    setSeenRoute(routeKey);
    setPicked(null);
    setAway(false);
    setNewBelow(false);
    setNightsOpen(false);
    // Una charla nueva que recibe su id sigue siendo la misma escena.
    if (!fromNew || !flying) setFlying(null);
    if (conversationId && unread.has(conversationId)) {
      setUnread((current) => {
        const next = new Set(current);
        next.delete(conversationId);
        return next;
      });
    }
  }

  // Al terminar una respuesta, el foco va a ella... salvo que estés escribiendo.
  const finished = turn && turn.status !== 'running' ? turn.turnId : null;
  useEffect(() => {
    if (!finished) return;
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) return;
    lastAnswerRef.current?.focus({ preventScroll: true });
  }, [finished, messages.length]);

  // ── Lo que mide la escena ───────────────────────────────────────────────
  const hasNotebookChip = notebookBox !== null;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const shoreEl = shoreRef.current;
    if (!root || !shoreEl) return undefined;
    const measure = (): void => {
      const a = root.getBoundingClientRect();
      const b = shoreEl.getBoundingClientRect();
      const end = openingEndRef.current?.getBoundingClientRect();
      setSize((current) =>
        current.width === a.width && current.height === a.height
          ? current
          : { width: a.width, height: a.height },
      );
      // Lo de arriba de la apertura acaba ahí (desde arriba de la orilla).
      const top = end ? Math.max(0, end.bottom - b.top) : 0;
      setShore((current) =>
        current.width === b.width && current.height === b.height && current.top === top
          ? current
          : { width: b.width, height: b.height, top },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(shoreEl);
    if (openingEndRef.current) observer.observe(openingEndRef.current);
    // Lo de arriba puede crecer sin que cambie nada de lo anterior (el titular
    // de un juego y su línea llegan después): también cuenta.
    if (headRef.current) observer.observe(headRef.current);
    if (dockRef.current) observer.observe(dockRef.current);
    return () => observer.disconnect();
  }, [opening, ringBoxes.length, hasNotebookChip]);

  // La ciudad: cuando el renderer está ocioso (como en Home); no cuenta al pintar Talk.
  useEffect(() => {
    if (cityOn) return undefined;
    let idle = 0;
    const timer = setTimeout(() => {
      const go = (): void => setCityOn(true);
      if (typeof window.requestIdleCallback === 'function') {
        idle = window.requestIdleCallback(go, { timeout: 1_000 });
      } else {
        go();
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [cityOn]);

  const heights = panoramaHeights(size.height);
  const wide = shore.width >= SHORE_WIDE;
  const place = layoutCamp({
    mode: opening ? 'opening' : 'talk',
    width: shore.width,
    height: shore.height,
    nights: wide ? 272 : 0,
    column: Math.max(250, shore.width * 0.3),
    top: shore.top,
    ring: openingMode === 'game' ? 1 : ringBoxes.length,
  });

  // ── El hilo baja solo con lo nuevo ──────────────────────────────────────
  // Sigue a lo PINTADO: cada vez que la columna del hilo cambia de alto (una
  // palabra más, una nota que entra) se baja al final, salvo que la persona
  // haya subido a leer. Al mandar, un deslizamiento suave; mientras dura, sus
  // propios eventos de scroll no cuentan como «la persona subió a leer».
  const stickToEnd = useRef(!atParam);
  const glideUntil = useRef(0);
  const columnRef = useRef<HTMLDivElement | null>(null);
  const threadScrollRef = useRef<HTMLDivElement | null>(null);
  const setStuck = (stuck: boolean): void => {
    stickToEnd.current = stuck;
    setAway(!stuck);
    if (stuck) setNewBelow(false);
  };
  const onThreadScroll = (event: React.UIEvent<HTMLElement>): void => {
    const el = event.currentTarget;
    if (performance.now() < glideUntil.current) return;
    setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 96);
  };
  useEffect(() => {
    const column = columnRef.current;
    if (!column) return undefined;
    const observer = new ResizeObserver(() => {
      if (!stickToEnd.current) {
        setNewBelow(true);
        return;
      }
      const glide = performance.now() < glideUntil.current && !prefersReducedMotion();
      threadEndRef.current?.scrollIntoView({ block: 'end', behavior: glide ? 'smooth' : 'auto' });
    });
    observer.observe(column);
    // Si lo que se achica es el hueco del hilo (la caja de escribir crece con
    // varias líneas), el final sigue a la vista si estaba al final.
    const scroller = threadScrollRef.current;
    const room = new ResizeObserver(() => {
      if (stickToEnd.current) threadEndRef.current?.scrollIntoView({ block: 'end' });
    });
    if (scroller) room.observe(scroller);
    return () => {
      observer.disconnect();
      room.disconnect();
    };
  }, []);
  const jumpToLatest = (): void => {
    setStuck(true);
    glideUntil.current = performance.now() + 450;
    threadEndRef.current?.scrollIntoView({
      block: 'end',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  // Llegar desde una búsqueda: al mensaje que casó, encendido un momento.
  if (atParam && detail && lit?.id !== atParam) setLit({ id: atParam, fading: false });
  useEffect(() => {
    if (!atParam || !detail) return undefined;
    const target = document.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(atParam)}"]`,
    );
    stickToEnd.current = false;
    target?.scrollIntoView({ block: 'center' });
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('at');
        return next;
      },
      { replace: true },
    );
    return undefined;
  }, [atParam, detail, setSearch]);
  useEffect(() => {
    if (!lit || lit.fading) return undefined;
    if (reduced) {
      // Sin movimiento: un contorno quieto hasta lo siguiente que hagas.
      const off = (): void => setLit(null);
      window.addEventListener('pointerdown', off, { once: true });
      window.addEventListener('keydown', off, { once: true });
      return () => {
        window.removeEventListener('pointerdown', off);
        window.removeEventListener('keydown', off);
      };
    }
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => setLit((current) => current && { ...current, fading: true })),
    );
    return () => cancelAnimationFrame(frame);
  }, [lit, reduced]);
  const litFading = lit?.fading === true;
  useEffect(() => {
    if (!litFading) return undefined;
    const timer = setTimeout(() => setLit(null), 1300);
    return () => clearTimeout(timer);
  }, [litFading]);

  // El primer envío: la caja de escribir viaja del corro al pie de la charla.
  useLayoutEffect(() => {
    const from = dockFrom.current;
    const el = dockRef.current;
    if (!from || opening || !el) return;
    dockFrom.current = null;
    if (prefersReducedMotion()) return;
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)`, width: `${from.width}px` },
        { transform: 'none', width: `${to.width}px` },
      ],
      { duration: TRAVEL_MS, easing: TRAVEL_EASE },
    );
  }, [opening]);

  // Lo de la apertura que se va: se quita solo cuando se ha fundido.
  useEffect(() => {
    if (!ghost) return undefined;
    const timer = setTimeout(() => setGhost(null), 320);
    return () => clearTimeout(timer);
  }, [ghost]);

  // Lo que la respuesta en vivo trae al cielo y al agua: hasta que llega
  // volando, no está (ni cuenta).
  const liveRefs = turn?.refs ?? null;
  const failedEmpty = turn?.status === 'error' && turn.text.trim() === '';
  const held = useMemo(() => {
    if (!liveRefs || flying !== `${threadKey}:${liveKey}` || failedEmpty) {
      return new Set<string>();
    }
    const ids = [
      ...liveRefs
        .filter((ref) => ref.kind === 'call' && ref.action === 'recorded')
        .map((r) => r.id),
      ...notesOf(liveRefs)
        .filter((note) => note.kind === 'added')
        .map((note) => note.id),
    ];
    return new Set(ids.filter((id) => !landed.has(id)));
  }, [liveRefs, flying, threadKey, liveKey, failedEmpty, landed]);
  // Las notas que está leyendo, encendidas hasta que acaba la respuesta.
  const litKey =
    liveShown && liveRefs && (running || writingLive)
      ? notesOf(liveRefs)
          .filter((note) => note.kind === 'used')
          .map((note) => note.id)
          .join(' ')
      : '';
  const litNotes = new Set(litKey === '' ? [] : litKey.split(' '));
  // Los juegos que mira: entran a la luz y sus edificios se encienden.
  const liveGames = liveShown && turn ? lookedGames(turn.tools) : [];
  const seen = liveGames.map((item) => item.id);
  const campLooked = (
    liveShown && turn
      ? liveGames
      : lastAssistant
        ? lookedGames((lastAssistant.toolsUsed ?? []).map((tool) => ({ games: tool.games })))
        : []
  ).filter((item) => item.id !== subject?.gameId);

  const onLanded = useCallback(
    (id: string) => setLanded((current) => new Set([...current, id])),
    [],
  );

  // Llegar desde el cielo con «Tell it why» (`?pick=<caja>`): esa caja, elegida.
  const pickParam = conversationId ? null : search.get('pick');
  const pickBox = pickParam ? (boxes.find((box) => box.key === pickParam) ?? null) : null;
  const [pickTaken, setPickTaken] = useState<string | null>(null);
  if (pickBox && pickTaken !== pickBox.key) {
    setPickTaken(pickBox.key);
    setPicked(pickBox);
    setDrafts((current) => ({ ...current, [draftKey]: pickBox.question }));
  } else if (!pickParam && pickTaken !== null) {
    setPickTaken(null);
  }
  // Ya elegida (la caja puede dejar la lista al cogerla): fuera el parámetro y
  // el foco al compositor.
  useEffect(() => {
    if (!pickTaken) return;
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('pick');
        return next;
      },
      { replace: true },
    );
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [pickTaken, setSearch]);

  if (settings && !enabled) return <Navigate to="/home" replace />;

  const setDraft = (text: string): void =>
    setDrafts((current) => ({ ...current, [draftKey]: text }));

  // Una respuesta acabó de escribirse: si era la que estaba en vivo, el aviso para el lector de pantalla ya pueden cambiar.
  const settle = (key: string): void => {
    if (unsettled !== key) return;
    setUnsettled(null);
  };

  const send = (text: string): boolean => {
    setStartError(null);
    stickToEnd.current = true;
    setAway(false);
    setNewBelow(false);
    glideUntil.current = performance.now() + 450;
    setLastSent(text);
    setStopAsked(null);
    stopOnStart.current = false;
    const key = pendingKey;
    const thread = threadKey;
    // Desde la apertura: la caja de escribir viaja y lo de arriba se funde.
    if (opening) {
      dockFrom.current = dockRef.current?.getBoundingClientRect() ?? null;
      const head = headRef.current?.getBoundingClientRect();
      const root = rootRef.current?.getBoundingClientRect();
      if (head && root && !prefersReducedMotion()) {
        setGhost({
          top: head.top - root.top,
          left: head.left - root.left,
          width: head.width,
          heading: words.heading,
          line: words.line,
        });
      }
      const chosen =
        picked?.kind === 'game'
          ? { gameId: picked.gameId, title: picked.gameTitle }
          : gameParam && gameTitle
            ? { gameId: gameParam, title: gameTitle }
            : null;
      setSentAs((current) => ({
        ...current,
        [thread]: { subject: chosen, title: provisionalTitle(text) },
      }));
    }
    // Se ve ya, antes de que el main conteste: la burbuja, Stop y la actividad.
    setPendingBy((current) => ({
      ...current,
      [key]: { text, savedUserCount, turnBefore: anyTurn?.turnId ?? null },
    }));
    const flight = `${thread}:reply-${savedUserCount + 1}-0`;
    setUnsettled(flight);
    setFlying(flight);
    setLanded(new Set());
    // Si no llegó a empezar, no queda como mandado: el fallo y «Try again» lo cuentan.
    const drop = (): void =>
      setPendingBy((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    const gameId = conversationId
      ? null
      : picked?.kind === 'game'
        ? picked.gameId
        : (gameParam ?? null);
    start.mutate(
      { conversationId, text, gameId },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            drop();
            setUnsettled(null);
            setFlying(null);
            setStartError(result.reason);
            return;
          }
          // «Stop» antes de que hubiera conversación: se para ahora.
          if (stopOnStart.current) cancel.mutate(result.conversationId);
          if (result.conversationId !== conversationId) {
            // La charla nueva ya tiene id: lo pendiente y su hilo pasan a ella.
            setPendingBy((current) => {
              const moved = current[key];
              const next = { ...current };
              delete next[key];
              if (moved)
                next[result.conversationId] = { ...moved, savedUserCount: 0, turnBefore: null };
              return next;
            });
            setThreadAliases((current) => ({ ...current, [result.conversationId]: thread }));
            setNewTalkSeq((seq) => seq + 1);
            // En el mismo pintado que lo de arriba (sin transición): si no,
            // habría un fotograma con la ruta vieja y el hilo vacío.
            void navigate(`/talk/${result.conversationId}`, { flushSync: true });
          }
        },
        onError: () => {
          drop();
          setUnsettled(null);
          setFlying(null);
          setStartError('engine_failed');
        },
      },
    );
    return true;
  };

  // Coger una caja NO manda: da un paso adelante, pasa a ser el juego de
  // la charla y su pregunta cae en la caja de escribir. Otra vez, vuelve.
  const pick = (box: OpeningBox): void => {
    if (box.key === picked?.key) {
      setPicked(null);
      if (draft === box.question) setDraft('');
      return;
    }
    setPicked(box);
    setDraft(box.question);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  const newTalk = (): void => {
    setStartError(null);
    setPicked(null);
    setNightsOpen(false);
    void navigate('/talk');
    composerRef.current?.focus();
  };

  const deleteTalk = (talk: TalkConversationSummary): void => {
    setGone((current) => new Set([...current, talk.id]));
    setLeaving((current) => new Set([...current, talk.id]));
    const wasOpen = talk.id === conversationId;
    // La fila se recoge y luego se borra (el main para antes lo que estuviera
    // contestando); lo vivo de esa charla se tira sin aviso ni error.
    setTimeout(
      () => {
        remove.mutate(talk.id, {
          onSettled: () => {
            clear(talk.id);
            setLeaving((current) => {
              const next = new Set(current);
              next.delete(talk.id);
              return next;
            });
          },
        });
        clear(talk.id);
        setPendingBy((current) => {
          if (!(talk.id in current)) return current;
          const next = { ...current };
          delete next[talk.id];
          return next;
        });
        setUnread((current) => {
          if (!current.has(talk.id)) return current;
          const next = new Set(current);
          next.delete(talk.id);
          return next;
        });
        if (wasOpen) {
          setUnsettled(null);
          setFlying(null);
          setStartError(null);
          void navigate('/talk');
        }
      },
      reduced ? 0 : 200,
    );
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
  // Lo que lee, según el ajuste de la web (de serie, encendido).
  const reads =
    settings?.webSearch === false
      ? 'It reads your library and its notes, nothing else.'
      : 'It reads your library and its notes, and can search the web.';
  const engineNote =
    settings?.engine === 'local-claude'
      ? `${who ? `${who}through` : 'Runs on'} the Claude Code on this PC. ${reads}`
      : `${who ? `${who}with` : 'Runs with'} your Anthropic API key. ${reads}`;
  const lastUserText = [...messages].reverse().find((m) => m.role === 'user')?.text ?? null;
  // Lo que encendió una búsqueda: un halo de fósforo que se apaga despacio.
  // `tint`: también el fondo (una respuesta); una burbuja conserva el suyo.
  const litClass = (id: string, tint: boolean): string | false =>
    lit?.id === id &&
    cn(
      'transition-[background-color,box-shadow,outline-color] duration-1200 ease-out',
      tint && 'rounded-md',
      lit.fading
        ? cn(
            'shadow-[0_0_0_12px_transparent] outline-1 outline-offset-[12px] outline-transparent',
            tint && 'bg-transparent',
          )
        : cn(
            'shadow-[0_0_0_12px_rgb(255_179_71/0.1)] outline-1 outline-offset-[12px] outline-phosphor/50',
            tint && 'bg-phosphor/10',
          ),
    );
  const notesFor = (ids: readonly string[]): NotebookNote[] =>
    ids.map((id) => notes.get(id)).filter((note): note is NotebookNote => note !== undefined);

  const thread = (): React.JSX.Element[] => {
    const items: React.JSX.Element[] = [];
    const lastUserIndex = messages.map((m) => m.role).lastIndexOf('user');
    let users = 0;
    let replies = 0;
    let previousAt: Date | null = null;
    const answerItem = (
      key: string,
      isLast: boolean,
      answer: React.JSX.Element,
      messageId: string | null,
    ): void => {
      items.push(
        <div
          key={key}
          ref={isLast ? lastAnswerRef : undefined}
          tabIndex={isLast ? -1 : undefined}
          data-message-id={messageId ?? undefined}
          data-lit={(messageId !== null && lit?.id === messageId) || undefined}
          className={cn('outline-hidden', messageId && litClass(messageId, true))}
        >
          {answer}
        </div>,
      );
    };
    messages.forEach((message, index) => {
      if (newDay(previousAt, message.at)) {
        items.push(<DayMark key={`day-${message.id}`} date={message.at} now={now} />);
      }
      previousAt = message.at;
      if (message.role === 'user') {
        users++;
        replies = 0;
        items.push(
          <UserBubble
            key={`user-${users}`}
            text={message.text}
            messageId={message.id}
            lit={lit?.id === message.id}
            className={litClass(message.id, false) || undefined}
          />,
        );
        return;
      }
      const key = `reply-${users}-${replies++}`;
      answerItem(
        key,
        message.id === lastAssistant?.id && !liveShown,
        <Answer
          text={message.text}
          summaries={(message.toolsUsed ?? []).map((tool) => tool.summary)}
          toolGames={(message.toolsUsed ?? []).map((tool) => tool.games)}
          sources={(message.toolsUsed ?? []).flatMap((tool) => tool.sources ?? [])}
          refs={refsOf(message)}
          notes={notes}
          calls={calls}
          usedNotes={notesFor(usedOf(refsOf(message), message.notesUsed))}
          endedAs={message.endedAs}
          hurry={index < lastUserIndex || pending !== null}
          onSettled={() => settle(`${threadKey}:${key}`)}
          onLanded={onLanded}
          onLandedAll={() =>
            setFlying((current) => (current === `${threadKey}:${key}` ? null : current))
          }
          now={now}
        />,
        message.id,
      );
    });
    if (pending) {
      items.push(<UserBubble key={`user-${liveOrdinal}`} text={pending.text} enter />);
    }
    if (liveShown && !items.some((item) => item.key === liveKey)) {
      answerItem(
        liveKey,
        true,
        <Answer
          text={turn?.text ?? ''}
          summaries={(turn?.tools ?? []).map((tool) => tool.summary + (tool.ok ? '' : ' (failed)'))}
          toolGames={(turn?.tools ?? []).map((tool) => tool.games)}
          refs={turn?.refs ?? []}
          notes={notes}
          calls={calls}
          usedNotes={notesFor(usedOf(turn?.refs ?? [], null))}
          endedAs={
            turn?.status === 'cancelled'
              ? 'stopped'
              : turn?.status === 'error' && turn.text.trim() !== ''
                ? 'failed'
                : null
          }
          live
          running={running}
          phrase={activityPhrase({
            engine: turn?.engine ?? settings?.engine ?? null,
            modelKnown: Boolean(turn?.model),
            lastTool: turn?.tools.at(-1)?.summary ?? null,
          })}
          refsBeforeText={turn?.refsBeforeText ?? null}
          onSettled={() => settle(`${threadKey}:${liveKey}`)}
          onLanded={onLanded}
          onLandedAll={() =>
            setFlying((current) => (current === `${threadKey}:${liveKey}` ? null : current))
          }
          now={now}
        />,
        null,
      );
    }
    return items;
  };

  const nightsButton = (
    <button
      type="button"
      aria-expanded={nightsOpen}
      aria-controls="talk-earlier"
      onClick={() => setNightsOpen((open) => !open)}
      className={nightsButtonClass}
    >
      <Moon size={14} aria-hidden className="text-moon" />
      Other nights
    </button>
  );

  return (
    <ShoreFxContext.Provider value={fx}>
      <div
        ref={rootRef}
        data-testid="talk-page"
        data-mode={opening ? 'opening' : 'talk'}
        className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-[#0d0f10]"
      >
        <Panorama
          view={view}
          held={held}
          born={landed}
          lit={litNotes}
          seen={seen}
          opening={opening}
          width={size.width}
          sky={heights.talk - WATER_PX}
          room={heights.opening - WATER_PX}
          cityOn={cityOn}
          now={now}
        />

        <div
          ref={shoreRef}
          data-shore
          className="relative grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] min-[1100px]:grid-cols-[minmax(210px,272px)_minmax(0,1fr)_minmax(250px,30%)]"
        >
          {/* La arena: grano fino y, arriba, el frío que baja del cielo. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(110_140_215/0.11),rgb(110_140_215/0.04)_34px,transparent_30%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-(image:--grain) bg-size-[180px] opacity-[0.07] mix-blend-screen"
          />

          {/* Otras noches: las charlas de antes. */}
          {nightsOpen && (
            <button
              type="button"
              aria-label="Close other nights"
              tabIndex={-1}
              onClick={() => setNightsOpen(false)}
              className="absolute inset-0 z-39 bg-black/40 min-[1100px]:hidden"
            />
          )}
          <aside
            id="talk-earlier"
            aria-label="Other nights"
            className={cn(
              'relative z-2 flex min-h-0 flex-col overflow-y-auto pt-5.5 pr-3 pb-4 pl-4',
              '[&::-webkit-scrollbar-thumb]:bg-bone/5 hover:[&::-webkit-scrollbar-thumb]:bg-bone/16 [&::-webkit-scrollbar-thumb:hover]:bg-bone/26',
              'max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:left-0 max-[1099px]:z-40 max-[1099px]:w-[min(300px,86%)] max-[1099px]:border-r max-[1099px]:border-line max-[1099px]:bg-[#0b0d0e]',
              !nightsOpen && 'max-[1099px]:hidden',
            )}
          >
            <TalkList
              talks={conversations}
              answeringIds={answeringIds}
              unreadIds={unread}
              leavingIds={leaving}
              now={now}
              onNew={newTalk}
              onRename={(id, title) => rename.mutate({ id, title })}
              onDelete={deleteTalk}
            />
            <p data-talks-notice className="m-0 mt-auto px-1 pt-8 text-micro text-dust">
              Talks stay on this PC.{' '}
              <Link to="/settings/talk" className={cn(textLinkClass, 'text-micro')}>
                Talk settings
              </Link>
            </p>
          </aside>

          {/* La charla. */}
          <main
            className={cn(
              'relative z-2 flex min-h-0 min-w-0 flex-col px-[clamp(14px,2.4vw,36px)] pb-3.5',
              opening && 'items-center pt-[clamp(12px,4%,40px)] min-[1100px]:col-span-2',
              // Sin cajas debajo, lo de la apertura va en medio de la arena.
              opening && openingMode === 'empty' && 'justify-center pb-[10vh]',
            )}
          >
            {opening ? (
              <>
                <div className="absolute top-3 left-4 z-3">{nightsButton}</div>
                <div
                  ref={headRef}
                  data-opening-head
                  className="mb-4.5 w-full max-w-[760px] text-center"
                >
                  <h1 className="m-0 font-display text-[clamp(34px,3.9vw,56px)] leading-none font-extrabold tracking-[0.3px] text-balance text-bone">
                    {words.heading}
                  </h1>
                  {words.line && (
                    <p className="m-0 mx-auto mt-2.5 max-w-[620px] text-[15px] leading-[22px] text-dust">
                      {words.line}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="mx-auto w-full max-w-[788px] flex-none px-3.5">
                <TalkHeader
                  key={threadKey}
                  title={headerTitle}
                  subjectTitle={subject?.title ?? null}
                  nightsButton={nightsButton}
                  onRename={
                    conversationId && detail
                      ? (title) => rename.mutate({ id: conversationId, title })
                      : null
                  }
                  onDelete={conversationId && detail ? () => deleteTalk(detail.conversation) : null}
                />
              </div>
            )}
            <div
              ref={threadScrollRef}
              data-thread-scroll
              onScroll={onThreadScroll}
              className={cn(
                // El hueco de la barra, a los dos lados: la columna queda centrada como la caja de escribir.
                'min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges] [mask-image:linear-gradient(transparent_0,#000_26px)]',
                // Una barra callada: casi invisible quieta, algo más al pasar por el hilo.
                '[&::-webkit-scrollbar-thumb]:bg-bone/5 hover:[&::-webkit-scrollbar-thumb]:bg-bone/16 [&::-webkit-scrollbar-thumb:hover]:bg-bone/26',
                opening && 'hidden',
              )}
            >
              <div
                ref={columnRef}
                className={cn(threadColumn, 'min-h-full justify-end gap-5 pt-4 pb-5')}
              >
                <Fragment key={threadKey}>{thread()}</Fragment>
                {errorReason && (
                  <TurnErrorLine
                    reason={errorReason}
                    onRetry={lastSent ? () => send(lastSent) : null}
                    onNewTalk={newTalk}
                  />
                )}
                <div ref={threadEndRef} />
              </div>
            </div>
            <div
              ref={dockRef}
              className={cn(
                'relative z-10 w-full flex-none',
                // Los 14 px de cada lado: el hueco de la barra del hilo.
                opening ? 'max-w-[640px]' : 'mx-auto max-w-[788px] px-3.5',
              )}
            >
              {/* Leyendo arriba con algo nuevo debajo: un atajo al final. */}
              {away && newBelow && !opening && (
                <button
                  type="button"
                  data-jump-latest
                  onClick={jumpToLatest}
                  className={cn(
                    'absolute -top-12 left-1/2 inline-flex h-9 -translate-x-1/2 items-center gap-2 rounded-full border border-line-strong bg-overlay/95 px-4 text-small font-semibold text-bone shadow-float',
                    'transition-[opacity,translate] duration-180 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none hover:border-line-hover',
                    focusRing,
                  )}
                >
                  <ArrowDown size={14} aria-hidden className="text-phosphor" />
                  {running ? 'Answering below' : 'New below'}
                </button>
              )}
              <Composer
                ref={composerRef}
                value={draft}
                onChange={setDraft}
                running={running}
                stopping={running && stopAsked === pendingKey}
                placeholder={
                  subject && !conversationId
                    ? `Ask about ${subject.title}`
                    : 'Ask about a game, or tell me how the last one went'
                }
                engineNote={engineNote}
                lastMessage={lastUserText}
                onSend={send}
                onStop={() => {
                  setStopAsked(pendingKey);
                  // Sin conversación aún (charla nueva recién mandada): al empezar.
                  if (conversationId) cancel.mutate(conversationId);
                  else stopOnStart.current = true;
                }}
              />
            </div>
            {opening && (
              <div
                ref={openingEndRef}
                className="mt-3 flex max-w-[640px] flex-wrap justify-center gap-2"
              >
                {notebookBox && (
                  <button
                    type="button"
                    data-starter={notebookBox.key}
                    aria-pressed={picked?.key === notebookBox.key}
                    onClick={() => pick(notebookBox)}
                    className={chipClass}
                  >
                    <Star origin="talk" brightness="bright" size={10} />
                    {notebookBox.question}
                    {notebookBox.kind === 'notebook' && notebookBox.noteCount > 0 && (
                      <span className="text-small text-moon/65">
                        {notesCount(notebookBox.noteCount)} in the sky
                      </span>
                    )}
                  </button>
                )}
                {/* En estrecho, el corro pasa a ser preguntas. */}
                {ringBoxes.map((box) => (
                  <button
                    key={box.key}
                    type="button"
                    data-starter-chip={box.key}
                    aria-pressed={picked?.key === box.key}
                    onClick={() => pick(box)}
                    className={cn(chipClass, 'min-[760px]:hidden')}
                  >
                    {box.wrongCall ? box.fact : box.question}
                  </button>
                ))}
              </div>
            )}
          </main>
          {/* La columna de las cajas en una charla (en la apertura, la charla
              ocupa las dos: un hueco de más abriría otra fila y «Other nights»
              no llegaría al pie). */}
          {!opening && <div aria-hidden className="max-[1099px]:hidden" />}

          <Camp
            place={place}
            mode={opening ? 'opening' : 'talk'}
            ring={openingMode === 'game' ? [] : ringBoxes}
            pickedKey={picked?.key ?? null}
            onPick={pick}
            subject={subject}
            looked={campLooked}
            animateLooked={liveShown}
          />
        </div>

        {/* Lo de la apertura que se va tras el primer envío: el titular se funde. */}
        {ghost && !opening && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-50 text-center animate-out fill-mode-forwards fade-out-0 duration-200 ease-out"
            style={{ top: ghost.top, left: ghost.left, width: ghost.width }}
          >
            <p className="m-0 font-display text-[clamp(34px,3.9vw,56px)] leading-none font-extrabold tracking-[0.3px] text-balance text-bone">
              {ghost.heading}
            </p>
            {ghost.line && (
              <p className="m-0 mx-auto mt-2.5 max-w-[620px] text-[15px] leading-[22px] text-dust">
                {ghost.line}
              </p>
            )}
          </div>
        )}

        {/* Lo que vuela: farolillos al agua y chispas al cielo. */}
        <div
          ref={(element) => fx.setLayer(element)}
          aria-hidden
          className="pointer-events-none absolute inset-0 z-60 overflow-hidden"
        />

        {/* La respuesta entera, una vez, para quien usa un lector de pantalla,
            cuando acaba de escribirse: el texto que se va pintando no se anuncia. */}
        <div aria-live="polite" className="sr-only">
          {turn?.status === 'done' && !writingLive ? turn.text : ''}
        </div>
      </div>
    </ShoreFxContext.Provider>
  );
};
