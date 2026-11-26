import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  NotebookView,
  TalkConversationSummary,
  TalkErrorReason,
  TalkMessageView,
} from '../../../shared/companion';
import type { GameId } from '../../../shared/entityIds';
import { Answer, TurnErrorLine, UserBubble } from '../components/talk/Answer';
import { Composer } from '../components/talk/Composer';
import { dayMark, newDay, openingBoxes, type OpeningBox } from '../components/talk/desk';
import { Lamp, type LampState } from '../components/talk/Lamp';
import { OpeningBoxes, OpeningHead } from '../components/talk/Opening';
import { Papers } from '../components/talk/Papers';
import {
  NEW_TALK,
  pendingShown,
  userMessageCount,
  type PendingMessage,
} from '../components/talk/pending';
import { notesOf } from '../components/talk/refs';
import { TalkHeader } from '../components/talk/TalkHeader';
import { TalkList } from '../components/talk/TalkList';
import { useLiveTurns, type LiveRef } from '../components/talk/useLiveTurns';
import { activityPhrase, modelName } from '../components/talk/words';
import { prefersReducedMotion, useReducedMotion } from '../components/fx/motion';
import {
  buttonSize,
  focusRing,
  secondaryButtonClass,
  textLinkClass,
} from '../components/shell/controls';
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

// LA PESTAÑA TALK (fase 4): «el escritorio bajo la lámpara». Una escena y no
// tres cajas con borde: en el centro, en la luz, la conversación; a la
// izquierda, fuera de la luz, las charlas; a la derecha, en el borde de la
// luz, sus papeles (el cuaderno y los resguardos de sus pronósticos). Lo que
// dice es luz; a lo que se compromete, papel; los juegos son cajas sobre la
// mesa; y la lámpara es su presencia. En ventanas estrechas cae a una
// columna: hilo, papeles y charlas.

const EMPTY_VIEW: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

// La columna de lectura que comparten el hilo y la caja de escribir: crece con
// la ventana hasta una medida cómoda y se centra.
const threadColumn = 'mx-auto flex w-full max-w-[800px] flex-col gap-5.5';

/** El viaje de la caja de escribir y de la caja elegida (ms). */
const TRAVEL_MS = 300;
const TRAVEL_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

const refsOf = (message: TalkMessageView): LiveRef[] =>
  (message.toolsUsed ?? []).flatMap((tool) => (tool.ref ? [tool.ref] : []));

/** El título que tendrá una charla nueva (lo deriva el main del primer mensaje). */
const provisionalTitle = (text: string): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= 60 ? clean : `${clean.slice(0, 59).trimEnd()}…`;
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

type Ghost = {
  head: { top: number; left: number; width: number } | null;
  boxes: { top: number; left: number; width: number } | null;
  mode: 'boxes' | 'empty' | 'game';
  list: readonly OpeningBox[];
  pickedKey: string | null;
  gameTitle: string | null;
  gameId: string | null;
  subject: { gameId: string; title: string } | null;
};

export const Talk = (): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const { conversationId = null } = useParams();
  const [search, setSearch] = useSearchParams();
  const gameParam = conversationId ? null : search.get('game');
  const atParam = conversationId ? search.get('at') : null;
  const navigate = useNavigate();
  const enabled = settings?.enabled === true;
  const reduced = useReducedMotion();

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
  // Las notas usadas del carril se funden al cambiar por una respuesta en vivo.
  const [railLive, setRailLive] = useState(false);
  // El carril, tal como estaba al mandar, mientras la respuesta no ha acabado:
  // un pronóstico o una nota nuevos no se adelantan al texto.
  const [railSnapshot, setRailSnapshot] = useState<NotebookView | null>(null);
  // «Stop» pulsado en esta conversación: el botón lo dice al momento.
  const [stopAsked, setStopAsked] = useState<string | null>(null);
  // Lo escrito y sin mandar, por charla.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // La caja elegida en la apertura (el juego de la charla nueva).
  const [picked, setPicked] = useState<OpeningBox | null>(null);
  // El juego y el título de una charla recién mandada, mientras el main no los trae.
  const [sentAs, setSentAs] = useState<
    Record<string, { subject: { gameId: string; title: string } | null; title: string }>
  >({});
  // Respuestas que acabaron mientras mirabas otra charla, y charlas que se van.
  const [unread, setUnread] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  // La apertura que se va tras el primer envío (copia quieta que cae y se funde).
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // El mensaje al que llevó una búsqueda, encendido un momento.
  const [lit, setLit] = useState<{ id: string; fading: boolean } | null>(null);
  // Arriba leyendo con algo nuevo debajo.
  const [away, setAway] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  const stopOnStart = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastAnswerRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const boxesRef = useRef<HTMLDivElement | null>(null);
  const subjectRef = useRef<HTMLSpanElement | null>(null);
  const dockFrom = useRef<number | null>(null);
  const boxFrom = useRef<DOMRect | null>(null);
  const returnFrom = useRef<{ key: string; rect: DOMRect } | null>(null);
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
  // Las cajas de la apertura (desde un juego, solo ese: sin fila de cajas).
  const boxes = gameParam ? [] : openingBoxes(starters, followUps, now);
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
  // Las notas que usó lo anterior, mientras lo nuevo no ha acabado de escribirse.
  const writingLive = unsettled === `${threadKey}:${liveKey}`;
  let previousAssistant: TalkMessageView | undefined;
  let ordinal = 0;
  for (const message of messages) {
    if (message.role === 'user') ordinal++;
    else if (ordinal < liveOrdinal) previousAssistant = message;
  }
  // Las que usó (ya existían): nunca las que escribió o reescribió en ella.
  const usedOf = (refs: readonly LiveRef[], fallback: readonly string[] | null): string[] => {
    const written = new Set(
      notesOf(refs)
        .filter((note) => note.kind !== 'used')
        .map((note) => note.id),
    );
    const used =
      refs.length > 0
        ? notesOf(refs)
            .filter((n) => n.kind === 'used')
            .map((n) => n.id)
        : [];
    return [...new Set([...used, ...(fallback ?? [])])].filter((id) => !written.has(id));
  };
  const usedNoteIds = writingLive
    ? previousAssistant
      ? usedOf(refsOf(previousAssistant), previousAssistant.notesUsed)
      : []
    : liveShown && turn
      ? usedOf(turn.refs, null)
      : lastAssistant
        ? usedOf(refsOf(lastAssistant), lastAssistant.notesUsed)
        : [];
  const errorReason =
    startError ?? (turn?.status === 'error' ? (turn.error?.reason ?? null) : null);
  const gameTitle = game?.title ?? null;
  const opening = messages.length === 0 && !liveShown && !pending && !conversationId;
  const openingMode: Ghost['mode'] =
    gameParam && gameTitle ? 'game' : boxes.length > 0 ? 'boxes' : 'empty';

  // El juego de la charla: el de la conversación guardada, el que se eligió en
  // la apertura o el de la ficha desde la que se llegó.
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

  // Lo que hace la lámpara.
  const lamp: LampState = running
    ? (turn?.text ?? '') !== ''
      ? 'writing'
      : 'working'
    : writingLive
      ? 'writing'
      : 'idle';

  // Las charlas que contestan ahora y las que acabaron mientras mirabas otra.
  const answeringIds = useMemo(() => {
    const ids = new Set(conversations.filter((talk) => talk.running).map((talk) => talk.id));
    for (const [id, entry] of Object.entries(live)) {
      if (entry.status === 'running' && !gone.has(id)) ids.add(id);
      else if (entry.status !== 'running') ids.delete(id);
    }
    return ids;
  }, [conversations, live, gone]);
  // Una respuesta que acaba en otra charla deja su punto hasta que la abres.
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

  // Al cambiar de charla: la caja elegida y el aviso de «nuevo debajo» se
  // van, y la que se abre deja de tener una respuesta sin leer.
  const routeKey = `${conversationId ?? ''}|${gameParam ?? ''}`;
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (seenRoute !== routeKey) {
    setSeenRoute(routeKey);
    setPicked(null);
    setAway(false);
    setNewBelow(false);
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

  // El hilo baja solo con lo nuevo, salvo que la persona haya subido a leer.
  // Por debajo de 1280 px desplaza la página entera y no el hilo: se mira el
  // elemento que se desplazó, sea cual sea.
  //
  // Sigue a lo PINTADO: cada vez que la columna del hilo cambia de alto (una
  // palabra más, una nota que entra creciendo) se baja al final. Al mandar,
  // un deslizamiento suave; mientras dura, sus propios eventos de scroll no
  // cuentan como «la persona subió a leer».
  const stickToEnd = useRef(!atParam);
  const glideUntil = useRef(0);
  const columnRef = useRef<HTMLDivElement | null>(null);
  const setStuck = (stuck: boolean): void => {
    stickToEnd.current = stuck;
    setAway(!stuck);
    if (stuck) setNewBelow(false);
  };
  const onThreadScroll = (event: React.UIEvent<HTMLElement>): void => {
    const el = event.target as HTMLElement;
    // Solo cuenta el hilo (desde 1280 px) o la página entera (por debajo).
    if (!('threadScroll' in el.dataset) && el !== event.currentTarget) return;
    if (performance.now() < glideUntil.current) return;
    if ('threadScroll' in el.dataset) {
      setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 96);
      return;
    }
    // La página entera: debajo del hilo van el carril y la lista, así que
    // «al final» es el final del hilo (sobre la caja pegada), no el de la página.
    const end = threadEndRef.current;
    if (!end) return;
    const margin = Number.parseFloat(getComputedStyle(end).scrollMarginBottom) || 0;
    const offset =
      end.getBoundingClientRect().bottom - (el.getBoundingClientRect().bottom - margin);
    setStuck(offset < 96 && (offset > -96 || el.scrollTop < 8));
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
    return () => observer.disconnect();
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
  // Ya apagándose: fuera cuando acaba su transición (1,2 s).
  const litFading = lit?.fading === true;
  useEffect(() => {
    if (!litFading) return undefined;
    const timer = setTimeout(() => setLit(null), 1300);
    return () => clearTimeout(timer);
  }, [litFading]);

  // El viaje de la caja de escribir: de bajo el titular al pie de la mesa.
  useLayoutEffect(() => {
    const from = dockFrom.current;
    const el = dockRef.current;
    if (from === null || opening || !el) return;
    dockFrom.current = null;
    if (prefersReducedMotion()) return;
    const dy = from - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 2) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
      duration: TRAVEL_MS,
      easing: TRAVEL_EASE,
    });
  }, [opening]);

  // El viaje de la caja elegida: de la mesa a su sitio en la cabecera.
  const pickedKey = picked?.key ?? null;
  useLayoutEffect(() => {
    // De vuelta: de junto al titular a su huella en la mesa.
    const back = returnFrom.current;
    returnFrom.current = null;
    if (back && !prefersReducedMotion()) {
      const art = document.querySelector<HTMLElement>(
        `[data-starter="${CSS.escape(back.key)}"] [data-box-art]`,
      );
      const rect = art?.getBoundingClientRect();
      if (art && rect && rect.width > 0) {
        art.animate(
          [
            {
              transformOrigin: 'top left',
              transform: `translate(${back.rect.left - rect.left}px, ${back.rect.top - rect.top}px) scale(${back.rect.width / rect.width})`,
            },
            { transformOrigin: 'top left', transform: 'none' },
          ],
          { duration: TRAVEL_MS + 40, easing: TRAVEL_EASE },
        );
      }
    }
    const from = boxFrom.current;
    const to = subjectRef.current;
    boxFrom.current = null;
    if (!from || !to || prefersReducedMotion()) return;
    const rect = to.getBoundingClientRect();
    if (rect.width === 0) return;
    const scale = from.width / rect.width;
    to.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${from.left - rect.left}px, ${from.top - rect.top}px) scale(${scale})`,
        },
        { transformOrigin: 'top left', transform: 'none' },
      ],
      { duration: TRAVEL_MS + 40, easing: TRAVEL_EASE },
    );
  }, [pickedKey]);

  // La apertura que se va: se quita sola cuando ha caído.
  useEffect(() => {
    if (!ghost) return undefined;
    const timer = setTimeout(() => setGhost(null), 520);
    return () => clearTimeout(timer);
  }, [ghost]);

  if (settings && !enabled) return <Navigate to="/home" replace />;

  const setDraft = (text: string): void =>
    setDrafts((current) => ({ ...current, [draftKey]: text }));

  // Una respuesta acabó de escribirse: si era la que estaba en vivo, el carril
  // y el aviso para el lector de pantalla ya pueden cambiar.
  const settle = (key: string): void => {
    if (unsettled !== key) return;
    setUnsettled(null);
    setRailLive(true);
  };

  const relativeTo = (el: HTMLElement | null): Ghost['head'] => {
    const main = mainRef.current;
    if (!el || !main) return null;
    const a = el.getBoundingClientRect();
    const b = main.getBoundingClientRect();
    return { top: a.top - b.top, left: a.left - b.left, width: a.width };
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
    // Desde la apertura: la caja de escribir viaja y lo demás se va.
    if (opening) {
      dockFrom.current = dockRef.current?.getBoundingClientRect().top ?? null;
      if (!prefersReducedMotion()) {
        setGhost({
          head: relativeTo(headRef.current),
          boxes: relativeTo(boxesRef.current),
          mode: openingMode,
          list: boxes,
          pickedKey,
          gameTitle,
          gameId: gameParam,
          subject: picked?.kind === 'game' ? subject : null,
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
    setUnsettled(`${thread}:reply-${savedUserCount + 1}-0`);
    setRailSnapshot(view);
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
          setStartError('engine_failed');
        },
      },
    );
    return true;
  };

  const pick = (box: OpeningBox, cover: HTMLElement | null): void => {
    // Pulsar la huella de la elegida la devuelve a la mesa; su pregunta sale
    // de la caja de escribir si nadie la tocó.
    if (box.key === pickedKey) {
      const subjectBox = subjectRef.current;
      returnFrom.current =
        subjectBox && box.kind === 'game'
          ? { key: box.key, rect: subjectBox.getBoundingClientRect() }
          : null;
      setPicked(null);
      if (draft === box.question) setDraft('');
      return;
    }
    // Elegir no manda: la caja pasa a ser el juego de la charla y su pregunta
    // cae en la caja de escribir, con el cursor al final.
    boxFrom.current = box.kind === 'game' && cover ? cover.getBoundingClientRect() : null;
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
  const engineNote =
    settings?.engine === 'local-claude'
      ? `${who ? `${who}through` : 'Runs on'} the Claude Code on this PC. It reads your library and its notebook, nothing else.`
      : `${who ? `${who}with` : 'Runs with'} your Anthropic API key. It reads your library and its notebook, nothing else.`;
  const lastUserText = [...messages].reverse().find((m) => m.role === 'user')?.text ?? null;
  // Lo que encendió una búsqueda: un halo de fósforo que se apaga despacio.
  // 	int: también el fondo (una respuesta); una burbuja conserva el suyo.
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
          refs={refsOf(message)}
          notes={notes}
          calls={calls}
          endedAs={message.endedAs}
          hurry={index < lastUserIndex || pending !== null}
          onSettled={() => settle(`${threadKey}:${key}`)}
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
          now={now}
        />,
        null,
      );
    }
    return items;
  };

  return (
    <div
      data-testid="talk-page"
      onScrollCapture={onThreadScroll}
      className="isolate grid h-full min-h-0 auto-rows-max grid-cols-1 content-start overflow-x-hidden overflow-y-auto lg:grid-cols-[minmax(200px,240px)_minmax(0,1fr)] xl:auto-rows-auto xl:grid-cols-[minmax(220px,264px)_minmax(0,1fr)_minmax(320px,380px)] xl:content-stretch xl:overflow-hidden 2xl:grid-cols-[minmax(260px,300px)_minmax(0,1fr)_minmax(370px,430px)]"
    >
      {/* Las charlas, fuera de la luz: más oscuro, sin línea que separe. */}
      <div
        id="talk-earlier"
        tabIndex={-1}
        className="order-3 border-t border-line px-4 py-6 outline-hidden lg:order-none lg:row-span-2 lg:border-t-0 lg:bg-[linear-gradient(90deg,rgb(5_8_9/0.62),rgb(5_8_9/0.38)_72%,rgb(5_8_9/0))] xl:row-span-1 xl:overflow-y-auto xl:px-5 xl:pt-7"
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
      </div>

      <main
        ref={mainRef}
        className={cn(
          'relative order-1 flex min-h-[560px] min-w-0 flex-col lg:order-none xl:min-h-0',
          // La apertura, un poco por encima del centro.
          opening && 'xl:justify-center',
          opening && (openingMode === 'boxes' ? 'xl:pb-[6vh]' : 'xl:pb-[18vh]'),
        )}
      >
        <Lamp state={lamp} />
        {/* Arriba, fuera del desplazamiento: la cabecera (y, en una columna,
            «New talk»). Lo que sube por detrás se funde antes de llegar. */}
        <div
          className={cn(
            // 54 px: los 40 del hilo más el hueco de su barra de desplazamiento.
            'z-10 flex-none px-6 pt-6 lg:px-10 xl:px-[54px] xl:pt-7',
            !opening &&
              'sticky top-0 bg-[linear-gradient(180deg,rgb(16_20_22/0.97)_72%,rgb(16_20_22/0))] pb-5 xl:static xl:bg-none xl:pb-0',
          )}
        >
          <div className={threadColumn}>
            {/* En una columna la lista queda abajo: «New talk» y el salto a la
            lista, arriba del hilo. */}
            <div className="flex flex-wrap items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={newTalk}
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
            {!opening && (
              <TalkHeader
                key={threadKey}
                title={headerTitle}
                subject={subject}
                onRename={
                  conversationId && detail
                    ? (title) => rename.mutate({ id: conversationId, title })
                    : null
                }
                onDelete={conversationId && detail ? () => deleteTalk(detail.conversation) : null}
              />
            )}
          </div>
        </div>
        <div
          data-thread-scroll
          className={cn(
            'flex flex-col px-6 lg:px-10',
            opening
              ? 'flex-none pt-2 pb-8 xl:px-[54px]'
              : 'flex-auto pt-5 pb-4 xl:min-h-0 xl:pt-6 xl:flex-1 xl:overflow-y-auto xl:pb-8 xl:[mask-image:linear-gradient(180deg,transparent,#000_16px,#000_calc(100%-16px),transparent)] xl:[scrollbar-gutter:stable_both-edges]',
          )}
        >
          <div ref={columnRef} className={threadColumn}>
            {opening && (
              <div ref={headRef}>
                <OpeningHead
                  mode={openingMode}
                  gameTitle={gameTitle}
                  gameId={gameParam}
                  subject={picked?.kind === 'game' ? subject : null}
                  subjectRef={subjectRef}
                />
              </div>
            )}
            <Fragment key={threadKey}>{thread()}</Fragment>
            {errorReason && (
              <TurnErrorLine
                reason={errorReason}
                onRetry={lastSent ? () => send(lastSent) : null}
                onNewTalk={newTalk}
              />
            )}
            {/* Por debajo de 1280 px la caja de escribir va pegada abajo y tapa
                el final: bajar al final deja ese hueco libre. */}
            <div ref={threadEndRef} className="scroll-mb-[136px] xl:scroll-mb-0" />
          </div>
        </div>
        {/* Por debajo de 1280 px se desplaza la página entera: la caja se queda
            pegada abajo mientras el hilo esté a la vista. */}
        <div
          ref={dockRef}
          className={cn(
            'relative z-10 flex-none px-6 pt-2 lg:px-10 xl:px-[54px]',
            opening ? 'pb-2' : 'sticky bottom-0 bg-background pb-6 xl:static xl:bg-transparent',
          )}
        >
          <div className={cn(threadColumn, 'relative')}>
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
        </div>
        {opening && openingMode === 'boxes' && (
          <div className="@container px-6 pt-12 pb-10 lg:px-10">
            <OpeningBoxes ref={boxesRef} boxes={boxes} pickedKey={pickedKey} onPick={pick} />
          </div>
        )}
        {/* Lo de la apertura que se va tras el primer envío: el titular se
            funde y las cajas caen, una detrás de otra. */}
        {/* (Si la apertura vuelve, la copia que se iba ya no pinta.) */}
        {ghost && !opening && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {ghost.head && (
              <div
                className="absolute animate-out fill-mode-forwards fade-out-0 duration-200 ease-out"
                style={{ top: ghost.head.top, left: ghost.head.left, width: ghost.head.width }}
              >
                <OpeningHead
                  mode={ghost.mode}
                  gameTitle={ghost.gameTitle}
                  gameId={ghost.gameId}
                  subject={ghost.subject}
                />
              </div>
            )}
            {ghost.boxes && (
              <div
                className="@container absolute"
                style={{ top: ghost.boxes.top, left: ghost.boxes.left, width: ghost.boxes.width }}
              >
                <OpeningBoxes
                  boxes={ghost.list}
                  pickedKey={ghost.pickedKey}
                  onPick={() => {}}
                  leaving
                />
              </div>
            )}
          </div>
        )}
        {/* La respuesta entera, una vez, para quien usa un lector de pantalla,
            cuando acaba de escribirse: el texto que se va pintando no se anuncia. */}
        <div aria-live="polite" className="sr-only">
          {turn?.status === 'done' && !writingLive ? turn.text : ''}
        </div>
      </main>

      {/* Sus papeles, en el borde de la luz. */}
      <div className="order-2 flex flex-col border-t border-line px-6 py-8 lg:order-none lg:col-start-2 xl:col-start-auto xl:overflow-y-auto xl:border-t-0 xl:bg-[linear-gradient(270deg,rgb(5_8_9/0.4),rgb(5_8_9/0))] xl:px-7 xl:pt-9">
        <Papers
          view={writingLive && railSnapshot ? railSnapshot : view}
          usedNoteIds={usedNoteIds}
          now={now}
          fade={railLive}
        />
        <p className="mt-10 text-micro text-dust">
          Talks stay on this PC. The notebook and its calls sync to your other PCs.{' '}
          <Link to="/settings/talk" className={textLinkClass}>
            Talk settings
          </Link>
        </p>
      </div>
    </div>
  );
};
