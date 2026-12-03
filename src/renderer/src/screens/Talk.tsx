import {
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, Footprints, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  TALK_LIST_PAGE,
  foldGameTitle,
  type NotebookNote,
  type NotebookView,
  type TalkConversationSummary,
  type TalkErrorReason,
  type TalkImageView,
  type TalkMessageView,
  type TalkShownGame,
} from '../../../shared/companion';
import type { GameId } from '../../../shared/entityIds';
import { formatHours, formatTime } from '../../../shared/format';
import type { GameListItem, PlannedGameListItem } from '../../../shared/types';
import { Answer, TurnErrorLine, UserBubble } from '../components/talk/Answer';
import { ShownGames, type ShownFigure, type ShownPlace } from '../components/talk/ShownGames';
import { TalkActions } from '../components/talk/TalkActions';
import { actionsOf, type ActionEntry } from '../components/talk/actions';
import { CatalogSheet } from '../components/talk/shore/CatalogSheet';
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
  retriesSaved,
  unansweredQuestions,
  userMessageCount,
  type PendingMessage,
} from '../components/talk/pending';
import { notesOf } from '../components/talk/refs';
import {
  sandGames,
  sandDone,
  sandKept,
  igdbIdOf,
  sandOutsideGames,
  type OutsideGame,
  sandPages,
  SAND_WIDE,
  sandShown,
  sandSteps,
  type SandLive,
} from '../components/talk/sand';
import { layoutCamp, SHORE_WIDE, type CampPlace } from '../components/talk/shore/campLayout';
import { Camp } from '../components/talk/shore/Camp';
import { openingWords } from '../components/talk/shore/opening';
import { Panorama, WATER_PX } from '../components/talk/shore/Panorama';
import { SandRail, type SandGameRow, type SandKeptRow } from '../components/talk/shore/SandRail';
import { ShoreGround } from '../components/talk/shore/ShoreGround';
import { createShoreFx, ShoreFxContext } from '../components/talk/shore/shoreFx';
import { sinceLastLines, type SinceLine } from '../components/talk/sinceLast';
import { Star } from '../components/talk/shore/Star';
import { notesCount } from '../components/talk/shore/stars';
import { lanternStateOf } from '../components/talk/shore/water';
import { TalkHeader } from '../components/talk/TalkHeader';
import { TalkList } from '../components/talk/TalkList';
import { runningTalk, useLiveTurns, type LiveRef } from '../components/talk/useLiveTurns';
import {
  activityPhrase,
  engineLine,
  lastPlayedShort,
  picturesBlockedLine,
} from '../components/talk/words';
import { ImageViewer } from '../components/talk/TalkImages';
import { isTalkImageFile, NOT_A_PICTURE, prepareImage } from '../components/talk/prepareImage';
import { prefersReducedMotion, useReducedMotion } from '../components/fx/motion';
import {
  buttonSize,
  focusRing,
  secondaryButtonClass,
  textLinkClass,
} from '../components/shell/controls';
import { getGameStatusMeta } from '../lib/gameStatus';
import { useQueryClient } from '@tanstack/react-query';
import { useDeleteGame, useGame, useGames, usePlannedGames } from '../hooks/games';
import { useSessionsInRange } from '../hooks/sessions';
import { useStateEvents } from '../hooks/stateEvents';
import { useDayNow } from '../hooks/useDayNow';
import { useTalkSettings, useTimeFormat } from '../hooks/settings';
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
  useTalkStatus,
} from '../hooks/talk';

// LA PESTAÑA TALK: «LA ORILLA». Home es la ventana a la ciudad de lo que
// terminaste; Talk es la orilla de enfrente, de noche, donde te sientas con
// alguien que ha visto todo lo que has jugado. Una sola escena en cuatro
// profundidades, de arriba abajo: cielo, ciudad, agua y orilla. Arriba, el
// panorama (Panorama: sus notas como estrellas, sus pronósticos como
// farolillos, la misma ciudad que Home); abajo, la arena oscura con su grano y
// el frío que baja del cielo, y tres zonas sin caja: «Other nights» a la
// izquierda y, en el sitio que queda, la charla y a su lado «On the sand»
// (SandRail: lo que la charla ha traído: el juego que no tienes, los que miró,
// las páginas, lo que guardó y tus preguntas), centradas como un solo grupo.
// Una charla que aún no ha traído nada va sola en medio. Lo tuyo es luz de
// luna; lo suyo, luz de farol. Por debajo de 1100 px, una columna: las charlas
// y la arena se abren encima, como cajones. La apertura de una charla vacía
// pone un arco de cajas bajo la caja de escribir (Camp); el primer envío lo
// lleva todo a su sitio en un solo movimiento.

const EMPTY_VIEW: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

/** La columna de lectura del hilo (880 px; 960 en ventanas de 2000 px o más). */
const threadColumn = 'mx-auto flex w-full max-w-[880px] flex-col min-[2000px]:max-w-[960px]';

/** Lo que mide «On the sand» junto a la charla (y un poco más en ventanas muy anchas). */
const sandWidth = 'w-[clamp(340px,24vw,380px)] min-[2000px]:w-[clamp(380px,19vw,440px)]';

const AddGameModal = lazy(() =>
  import('../components/library/AddGameModal').then((module) => ({
    default: module.AddGameModal,
  })),
);

/** La línea de un juego de la biblioteca: su estado, el tiempo jugado y cuándo, en cifras. */
const libraryLine = (game: GameListItem, now: Date): string => {
  const hours = game.totalHours > 0 ? formatHours(game.totalHours) : null;
  const first =
    game.currentState === null && !hours
      ? 'In your library, not played yet.'
      : `${[getGameStatusMeta(game.currentState).label, hours].filter(Boolean).join(', ')}.`;
  return game.lastPlayedAt
    ? `${first} Last played ${lastPlayedShort(game.lastPlayedAt, now)}.`
    : first;
};

/** La línea de un juego del Plan: que está, si va en Up next y lo que dura si se sabe. */
const planLine = (game: PlannedGameListItem): string => {
  const first = game.planPinnedAt ? 'On your Plan, in Up next.' : 'On your Plan.';
  return game.hltbMain && game.hltbMain > 0
    ? `${first} About ${formatHours(game.hltbMain)} for the main story.`
    : first;
};

/** Lo que deja a la derecha «Since last time» en la apertura (px; su ancho y su margen: `pr-[334px]`). */
const SINCE_ROOM = 334;

/** Las cifras de un juego de la biblioteca en su ficha dentro de una respuesta. */
const libraryFigures = (game: GameListItem, now: Date): ShownFigure[] => [
  { label: 'State', value: getGameStatusMeta(game.currentState).label },
  { label: 'Played', value: game.totalHours > 0 ? formatHours(game.totalHours) : 'Not yet' },
  ...(game.lastPlayedAt
    ? [{ label: 'Last played', value: lastPlayedShort(game.lastPlayedAt, now) }]
    : []),
];

/** Las de un juego del Plan: si va en Up next y lo que dura la historia principal. */
const planFigures = (game: PlannedGameListItem): ShownFigure[] => [
  { label: 'Plan', value: game.planPinnedAt ? 'In Up next' : 'Waiting in the Plan' },
  ...(game.hltbMain && game.hltbMain > 0
    ? [{ label: 'Main story', value: `About ${formatHours(game.hltbMain)}` }]
    : []),
];

/** El primer envío: la caja de escribir viaja al pie (ms). */
const TRAVEL_MS = 680;
const TRAVEL_EASE = 'cubic-bezier(.3,.7,.2,1)';

const clamp = (min: number, value: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** El alto del panorama con una charla abierta y en la apertura (px), por el alto de la pantalla. */
const panoramaHeights = (height: number): { talk: number; opening: number } => ({
  // En una charla, una franja más baja: la arena (y la charla) se lleva casi toda la escena.
  talk: Math.round(clamp(160, height * 0.2, 260)),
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
    className="m-0 flex items-center gap-4 py-1 text-small font-medium text-soft before:h-px before:flex-1 before:bg-[rgb(217_199_160/0.25)] after:h-px after:flex-1 after:bg-[rgb(217_199_160/0.25)]"
  >
    <span className="rounded-full bg-[rgb(9_15_26/0.7)] px-3 py-0.5">{dayMark(date, now)}</span>
  </p>
);

/** Las sugerencias de la siguiente pregunta bajo la última respuesta: con los juegos que puso delante. */
const followUpsOf = (shown: readonly TalkShownGame[]): string[] => {
  const titles = [...new Set(shown.map((game) => game.title))].slice(0, 2);
  const out = titles.map((title) => `Tell me more about ${title}`);
  if (titles.length === 2) out.push(`Compare ${titles[0]} and ${titles[1]}`);
  return out;
};

/** Lo que cae en la caja de escribir con «Talk about it» de «Since last time». */
const sinceQuestion = (lines: readonly SinceLine[]): string =>
  `Since we last talked: ${lines
    .map((line) => line.parts.map((part) => part.text).join(''))
    .join('; ')}. What do you make of it?`;

/** «Since last time»: lo que ha pasado desde la última charla, y «Talk about it». */
const SinceLastCard = ({
  lines,
  onTalk,
  className,
}: {
  lines: readonly SinceLine[];
  onTalk: () => void;
  className?: string;
}): React.JSX.Element => (
  <section
    data-since-last
    aria-labelledby="talk-since-title"
    className={cn(
      'rounded-[10px] border border-[rgb(255_207_138/0.35)] bg-[rgb(9_15_26/0.82)] px-4 py-3.5 text-left shadow-[0_0_30px_rgb(255_180_90/0.12)] backdrop-blur-[3px]',
      className,
    )}
  >
    <h2
      id="talk-since-title"
      className="m-0 mb-1.5 font-display text-[20px] leading-[22px] font-bold text-[#ffcf8a]"
    >
      Since last time
    </h2>
    <ul className="m-0 mb-3 flex list-disc flex-col gap-1 pl-4 text-body text-bone marker:text-[#ffcf8a]/70">
      {lines.map((line) => (
        <li key={line.key} data-since-line={line.key} className="[overflow-wrap:anywhere]">
          {line.parts.map((part, index) =>
            part.strong ? (
              <b key={index} className="font-semibold text-white">
                {part.text}
              </b>
            ) : (
              <Fragment key={index}>{part.text}</Fragment>
            ),
          )}
        </li>
      ))}
    </ul>
    <button
      type="button"
      data-since-talk
      onClick={onTalk}
      className={cn(secondaryButtonClass, buttonSize.sm)}
    >
      Talk about it
    </button>
  </section>
);

/** Lo de la apertura que se va con el primer envío: una copia quieta que se funde. */
type Ghost = { top: number; left: number; width: number; heading: string; line: string | null };

/** La pastilla de las notas (y, en estrecho, las preguntas del corro). */
const chipClass = cn(
  // De cristal de noche sobre la arena: se leen sobre el paisaje.
  // (Peso medio: en negrita, las preguntas de la apertura pasaban a dos filas y quitaban el sitio del arco.)
  'flex min-h-[38px] items-center gap-2.5 rounded-full border border-[#2e3f5e] bg-[rgb(9_15_26/0.82)] px-3.5 py-1.5 text-body font-medium text-bone transition-colors duration-150',
  'hover:border-[rgb(200_215_255/0.5)] hover:text-white aria-pressed:border-phosphor/70 aria-pressed:text-white',
  focusRing,
);

/** Las preguntas de la apertura, más bajas: caben más sin quitarle sitio al arco. */
const compactChip = 'min-h-[34px] gap-2 px-3 py-1 text-small';

const nightsButtonClass = cn(
  'inline-flex h-9 flex-none items-center gap-2 rounded-[8px] border border-[#2e3f5e] bg-[rgb(9_15_26/0.82)] px-3 text-small font-medium text-bone hover:border-line-hover min-[1100px]:hidden',
  focusRing,
);

// «On the sand», en un cajón (botón junto al título) por debajo de SAND_WIDE.
const sandButtonClass = cn(
  'inline-flex h-9 flex-none items-center gap-2 rounded-[8px] border border-[#2e3f5e] bg-[rgb(9_15_26/0.82)] px-3 text-small font-medium text-bone hover:border-line-hover min-[1360px]:hidden',
  focusRing,
);
const samePlace = (a: CampPlace, b: CampPlace): boolean =>
  a.x === b.x && a.y === b.y && a.scale === b.scale && a.hidden === b.hidden;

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

  // «Other nights» de 50 en 50: se pide una más para saber si hay más (TLK-H16).
  const [listLimit, setListLimit] = useState(TALK_LIST_PAGE);
  const { data: listData } = useTalkConversations(listLimit + 1);
  const { data: detailData } = useTalkConversation(conversationId);
  const { data: viewData } = useNotebook(enabled);
  useCallChecks(enabled);
  const { data: startersData } = useTalkStarters(enabled && !conversationId);
  const { data: game } = useGame((gameParam as GameId | null) ?? null);
  // Las listas que la app ya tiene en caché: las filas de la arena salen de ahí.
  const { data: libraryGames } = useGames();
  const { data: plannedGames } = usePlannedGames();
  const { data: timeFormat = '24h' } = useTimeFormat();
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
  // Las imágenes pendientes de cada charla (como el borrador), lo que hay que
  // decir de ellas, las que se están preparando y la que se ve en grande.
  const [imagesBy, setImagesBy] = useState<Record<string, TalkImageView[]>>({});
  const [imageNote, setImageNote] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(0);
  const [viewer, setViewer] = useState<{
    images: readonly TalkImageView[];
    index: number;
  } | null>(null);
  const [dropping, setDropping] = useState(false);
  const { data: talkStatus } = useTalkStatus();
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
  // En una columna: «On the sand» abierto encima de la orilla, por la derecha.
  const [sandOpen, setSandOpen] = useState(false);
  // Las charlas (por su hilo) donde la arena ya salió: una vez fuera, se queda.
  const [sandSeen, setSandSeen] = useState<ReadonlySet<string>>(new Set());
  // Las páginas de una respuesta, marcadas un momento (su chip se pulsó).
  const [markedFrom, setMarkedFrom] = useState<{ id: string; seq: number } | null>(null);
  // «Add to Plan» de un juego de fuera: el alta del Plan con el juego ya
  // elegido (con su id de catálogo) o buscándolo por su título (sin él).
  const [addFor, setAddFor] = useState<OutsideGame | null>(null);
  const queryClient = useQueryClient();
  const deleteGame = useDeleteGame();
  // La ficha corta de un juego de fuera, abierta sin salir de la charla.
  const [sheetFor, setSheetFor] = useState<OutsideGame | null>(null);
  const sandButtonRef = useRef<HTMLButtonElement | null>(null);
  const sandHeadingRef = useRef<HTMLHeadingElement | null>(null);
  // Lo que mide la escena.
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [shore, setShore] = useState({ width: 0, height: 0, top: 0, water: 0 });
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
  // «Today» / «Yesterday» de las charlas: día de juego, cambia a las 06:00 con Talk abierta.
  const dayNow = useDayNow('play');
  const now = useMemo(() => new Date(dayNow), [dayNow]);

  const listed = listData && !isRefusal(listData) ? listData : [];
  const moreTalks = listed.length > listLimit;
  const conversations = useMemo(
    () =>
      (listData && !isRefusal(listData) ? listData : [])
        .slice(0, listLimit)
        .filter((talk) => !gone.has(talk.id) || leaving.has(talk.id)),
    [listData, leaving, gone, listLimit],
  );
  // «Since last time» (la apertura): lo que ha pasado en tus juegos desde la
  // última charla, con lo que la app ya tiene (sin llamar al modelo).
  const lastTalkMs = useMemo(
    () =>
      conversations.reduce<number | null>(
        (latest, talk) =>
          talk.running ? latest : Math.max(latest ?? 0, talk.lastActivityAt.getTime()),
        null,
      ),
    [conversations],
  );
  const sinceWanted = conversationId === null && !gameParam && lastTalkMs !== null;
  // Al minuto: la consulta no cambia de clave por segundos.
  const sinceFrom = lastTalkMs === null ? 0 : Math.floor(lastTalkMs / 60_000) * 60_000;
  const { data: sinceSessions } = useSessionsInRange(
    sinceWanted
      ? {
          from: new Date(sinceFrom),
          to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6),
        }
      : null,
  );
  const { data: stateEvents } = useStateEvents();
  const sinceLines = useMemo(() => {
    if (!sinceWanted) return [];
    const titles = new Map((libraryGames ?? []).map((item) => [item.id as string, item.title]));
    return sinceLastLines({
      since: new Date(sinceFrom),
      sessions: (sinceSessions ?? []).map((session) => ({
        gameId: session.gameId as string,
        gameTitle: session.gameTitle,
        startedAt: session.startedAt,
        durationSec: session.endedAt === null ? null : session.durationSec,
      })),
      finished: (stateEvents ?? []).flatMap((event) => {
        const title = event.type === 'completed' ? titles.get(event.gameId as string) : undefined;
        return title ? [{ gameId: event.gameId as string, title, at: event.occurredAt }] : [];
      }),
      planned: (plannedGames ?? []).map((item) => ({
        id: item.id as string,
        title: item.title,
        addedAt: item.addedAt,
      })),
    });
  }, [sinceWanted, sinceFrom, sinceSessions, stateEvents, libraryGames, plannedGames]);

  // Entrar en Talk (`/talk` a secas, desde fuera) con una respuesta en marcha
  // abre esa charla, con lo que va llegando y su «Stop», no la apertura vacía
  // (V13-2). Solo al entrar: «New talk» dentro de Talk sigue abriendo una nueva.
  const reopenOnEnter = useRef(paramId === null && conversationId === null && search.size === 0);
  useEffect(() => {
    if (!reopenOnEnter.current) return;
    if (conversationId !== null || search.size > 0 || pendingBy[NEW_TALK]) {
      reopenOnEnter.current = false;
      return;
    }
    const id = runningTalk(live, listData && !isRefusal(listData) ? listData : null);
    if (id === undefined) return;
    reopenOnEnter.current = false;
    if (id) void navigate(`/talk/${encodeURIComponent(id)}`, { replace: true });
  }, [conversationId, search, pendingBy, live, listData, navigate]);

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
  // Lo que se pide sin un juego de la biblioteca detrás (el Plan, tu mes, algo nuevo…).
  const askBoxes = boxes.filter(
    (box): box is Extract<OpeningBox, { kind: 'ask' }> => box.kind === 'ask',
  );
  const messages = detail?.messages ?? [];
  const pendingKey = conversationId ?? NEW_TALK;
  const savedUserCount = userMessageCount(messages);
  const pendingEntry = pendingBy[pendingKey];
  // El turno en vivo de esta conversación. Con un mensaje pendiente, el turno
  // que ya había (el anterior) no cuenta: el nuevo aún no ha empezado.
  const anyTurn = conversationId ? live[conversationId] : undefined;
  // Un «Try again» deja de estar pendiente en cuanto su turno empieza.
  const retryStarted =
    pendingEntry?.retry === true &&
    anyTurn !== undefined &&
    anyTurn.turnId !== pendingEntry.turnBefore;
  const pending = pendingShown(pendingEntry, savedUserCount) && !retryStarted ? pendingEntry : null;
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
  // Sin nada vivo (la ventana se recargó a mitad de turno), el main sabe que
  // contesta: también es «en marcha», con su Stop (TLK-H20).
  const running =
    awaiting ||
    turn?.status === 'running' ||
    (turn === undefined && !pending && detail?.conversation.running === true);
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
  const pendingImages = imagesBy[draftKey] ?? [];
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
    setSandOpen(false);
    setMarkedFrom(null);
    // Lo que se dijo de una imagen era de la charla de antes (TLK-H12).
    setImageNote(null);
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
  const hasNotebookChip = notebookBox !== null || askBoxes.length > 0;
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
      // En la apertura, el agua sigue bajo el titular y la caja de escribir:
      // la orilla va justo debajo de la caja (y de su línea).
      const dock = dockRef.current?.getBoundingClientRect();
      // (Las preguntas empiezan 24 px por debajo, ya en la arena: `mt-6`; la
      // orilla, de 22 px, pasa entre las dos sin pisarlas.)
      const water = opening && dock ? Math.max(0, Math.round(dock.bottom - b.top + 11)) : 0;
      setShore((current) =>
        current.width === b.width &&
        current.height === b.height &&
        current.top === top &&
        current.water === water
          ? current
          : { width: b.width, height: b.height, top, water },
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
  // «Since last time», a la derecha en la arena desde SAND_WIDE: lo de la
  // apertura se centra en el sitio que le deja (`SINCE_ROOM`); más estrecho,
  // va bajo las preguntas.
  const sinceShown = opening && sinceLines.length > 0;
  const sinceAside = sinceShown && shore.width >= SAND_WIDE;
  const openingPlace = layoutCamp({
    width: shore.width - (sinceAside ? SINCE_ROOM : 0),
    height: shore.height,
    nights: wide ? 272 : 0,
    top: shore.top,
    ring: openingMode === 'game' ? 1 : ringBoxes.length,
  });
  // Al empezar la charla, las cajas se van desde donde estaban (no viajan).
  const [campPlace, setCampPlace] = useState(openingPlace);
  if (opening && !samePlace(campPlace, openingPlace)) setCampPlace(openingPlace);
  const place = opening ? openingPlace : campPlace;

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
  // Los pronósticos que ya había antes de este turno: uno que la respuesta
  // solo cambia (un juego tiene un pronóstico abierto) ya contaba y sigue contando.
  const turnLive = turn !== undefined;
  const [settledCalls, setSettledCalls] = useState(view.calls);
  if (!turnLive && settledCalls !== view.calls) setSettledCalls(view.calls);
  const callsBefore = useMemo(() => new Set(settledCalls.map((call) => call.id)), [settledCalls]);
  const held = useMemo(() => {
    if (!liveRefs || flying !== `${threadKey}:${liveKey}` || failedEmpty) {
      return new Set<string>();
    }
    const ids = [
      ...liveRefs
        .filter(
          (ref) => ref.kind === 'call' && ref.action === 'recorded' && !callsBefore.has(ref.id),
        )
        .map((r) => r.id),
      ...notesOf(liveRefs)
        .filter((note) => note.kind === 'added')
        .map((note) => note.id),
    ];
    return new Set(ids.filter((id) => !landed.has(id)));
  }, [liveRefs, flying, threadKey, liveKey, failedEmpty, landed, callsBefore]);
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

  // ── «On the sand»: lo que ha traído TODA la charla ──────────────────────
  const sandLive: SandLive | null =
    liveShown && turn ? { tools: turn.tools, refs: turn.refs } : null;
  const libraryById = useMemo(
    () => new Map((libraryGames ?? []).map((item) => [item.id as string, item])),
    [libraryGames],
  );
  const planById = useMemo(
    () => new Map((plannedGames ?? []).map((item) => [item.id as string, item])),
    [plannedGames],
  );
  // Los juegos de fuera: uno que ya está en Afterplay (se añadió después, por
  // su id de catálogo o por su título) es una fila más, no una caja que ofrecer.
  const ownedByIgdb = useMemo(() => {
    const out = new Map<number, string>();
    for (const item of [...planById.values(), ...libraryById.values()]) {
      if (item.igdbId !== null) out.set(item.igdbId, item.id);
    }
    return out;
  }, [libraryById, planById]);
  const ownedByTitle = useMemo(
    () =>
      new Map(
        [...planById.values(), ...libraryById.values()].map((item) => [
          foldGameTitle(item.title),
          item.id as string,
        ]),
      ),
    [libraryById, planById],
  );
  const ownedIdOf = (game: { igdbId: number | null; title: string }): string | null =>
    (game.igdbId !== null ? ownedByIgdb.get(game.igdbId) : undefined) ??
    ownedByTitle.get(foldGameTitle(game.title)) ??
    null;
  const outsideAll = sandOutsideGames(messages, sandLive);
  const outsideNow = outsideAll.filter((game) => ownedIdOf(game) === null);
  const outsideOwnedIds = outsideAll
    .map((game) => ownedIdOf(game))
    .filter((id): id is string => id !== null);
  const subjectGame = subject ? { id: subject.gameId, title: subject.title } : null;
  const lookedIds = sandGames(messages, sandLive, subjectGame).map((item) => item.id);
  for (const id of outsideOwnedIds) {
    if (!lookedIds.includes(id)) lookedIds.splice(subjectGame ? 1 : 0, 0, id);
  }
  /** Dónde está HOY un juego puesto delante (`show_games`). */
  const placeOf = (game: TalkShownGame): ShownPlace => {
    const id =
      game.where === 'outside'
        ? ownedIdOf({ igdbId: igdbIdOf(game.externalId), title: game.title })
        : game.gameId;
    if (id) {
      const owned = libraryById.get(id);
      if (owned) {
        return {
          where: 'library',
          href: `/games/${id}`,
          coverUrl: owned.coverUrl,
          figures: libraryFigures(owned, now),
        };
      }
      const planned = planById.get(id);
      if (planned) {
        return {
          where: 'plan',
          href: `/plan/${id}`,
          coverUrl: planned.coverUrl,
          figures: planFigures(planned),
        };
      }
      if (game.where !== 'outside') {
        // Las listas aún no han llegado: lo que se vio al ponerlo.
        return {
          where: game.where,
          href: game.where === 'plan' ? `/plan/${id}` : `/games/${id}`,
          coverUrl: null,
        };
      }
    }
    const igdbId = igdbIdOf(game.externalId);
    return {
      where: 'outside',
      game: {
        key: igdbId === null ? `title:${foldGameTitle(game.title)}` : `igdb:${igdbId}`,
        title: game.title,
        igdbId,
        year: game.year,
        genres: game.genres,
        coverUrl: game.coverUrl,
      },
    };
  };
  const gameRows: SandGameRow[] = lookedIds.flatMap((id): SandGameRow[] => {
    const owned = libraryById.get(id);
    if (owned) {
      return [
        {
          id,
          title: owned.title,
          coverUrl: owned.coverUrl,
          line: libraryLine(owned, now),
          href: `/games/${id}`,
          subject: id === subject?.gameId,
        },
      ];
    }
    const planned = planById.get(id);
    if (planned) {
      return [
        {
          id,
          title: planned.title,
          coverUrl: planned.coverUrl,
          line: planLine(planned),
          href: `/plan/${id}`,
          subject: id === subject?.gameId,
        },
      ];
    }
    // Ya no está en Afterplay (o las listas aún no han llegado): fuera.
    return [];
  });
  const pages = sandPages(messages);
  const keptRows: SandKeptRow[] = sandKept(messages, sandLive).flatMap((item): SandKeptRow[] => {
    if (item.kind === 'note') {
      const note = notes.get(item.id);
      return note
        ? [
            {
              kind: 'note',
              id: item.id,
              text: note.text,
              label: item.action === 'added' ? 'New in the sky' : 'Rewritten in the sky',
              origin: note.originKind,
            },
          ]
        : [];
    }
    const call = calls.get(item.id);
    if (!call) return [];
    const state = lanternStateOf(call);
    return [
      {
        kind: 'call',
        id: item.id,
        text: call.statement,
        label:
          state === 'home'
            ? 'Its call, in the city'
            : state === 'out'
              ? 'Its call, gone out'
              : 'Its call, on the water',
        light: state === 'out' ? 'out' : 'lit',
      },
    ];
  });
  const steps = sandSteps(messages);
  const doneRows = sandDone(messages);
  const sandCount =
    outsideNow.length + gameRows.length + pages.length + keptRows.length + doneRows.length;
  const questions = savedUserCount + (pending ? 1 : 0);
  const sandWanted = !opening && sandShown(sandCount, questions);
  if (sandWanted && !sandSeen.has(threadKey)) {
    setSandSeen((current) => new Set([...current, threadKey]));
  }
  const sandOn = !opening && (sandWanted || sandSeen.has(threadKey));
  // Junto a la charla solo desde SAND_WIDE (las clases `min-[1360px]` / `max-[1359px]`).
  const sandBeside = shore.width >= SAND_WIDE;
  const sandDrawer = sandOn && !sandBeside;
  const drawerOpen = sandDrawer && sandOpen;

  // Las filas marcadas por un chip se apagan solas.
  useEffect(() => {
    if (!markedFrom) return undefined;
    const timer = setTimeout(() => setMarkedFrom(null), 1800);
    return () => clearTimeout(timer);
  }, [markedFrom]);

  // El cajón de la arena: el foco entra en él, Escape lo cierra y el foco
  // vuelve al botón que lo abrió.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    sandHeadingRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setSandOpen(false);
      sandButtonRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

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

  /**
   * Ficheros que entran (pegados, soltados o elegidos): cada imagen se prepara
   * (`prepareImage`), el main la guarda y sale en la caja. Lo que no es una
   * imagen no entra y se dice en una línea.
   */
  const addFiles = (files: readonly File[]): void => {
    const key = draftKey;
    const blocked = picturesBlockedLine(
      talkStatus?.engineInUse ?? settings?.engine ?? null,
      talkStatus?.localClaude ?? null,
    );
    if (blocked) {
      setImageNote(blocked);
      return;
    }
    const pictures = files.filter(isTalkImageFile);
    setImageNote(pictures.length < files.length ? NOT_A_PICTURE : null);
    for (const file of pictures) {
      setPreparing((count) => count + 1);
      void (async () => {
        try {
          const prepared = await prepareImage(file);
          if ('error' in prepared) {
            setImageNote(prepared.error);
            return;
          }
          const saved = await window.api.talk.addImage(prepared.bytes);
          if (!saved.ok) {
            setImageNote(saved.message);
            return;
          }
          if (prepared.note) setImageNote(prepared.note);
          setImagesBy((current) => ({
            ...current,
            [key]: [...(current[key] ?? []), saved.image],
          }));
        } catch {
          setImageNote('That picture could not be added.');
        } finally {
          setPreparing((count) => count - 1);
        }
      })();
    }
  };

  const removeImage = (id: string): void => {
    setImagesBy((current) => ({
      ...current,
      [draftKey]: (current[draftKey] ?? []).filter((image) => image.id !== id),
    }));
    setImageNote(null);
    void window.api.talk.discardImage(id);
  };

  const send = (text: string, retry = false): boolean => {
    setStartError(null);
    setImageNote(null);
    stickToEnd.current = true;
    setAway(false);
    setNewBelow(false);
    glideUntil.current = performance.now() + 450;
    setLastSent(text);
    setStopAsked(null);
    stopOnStart.current = false;
    const key = pendingKey;
    const thread = threadKey;
    // Las pendientes van con el mensaje; si no llega a empezar, vuelven a la caja.
    const images = imagesBy[draftKey] ?? [];
    const imagesKey = draftKey;
    setImagesBy((current) => ({ ...current, [imagesKey]: [] }));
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
    // «Try again» de la última pregunta guardada y sin respuesta: se vuelve a
    // contestar esa, sin otra burbuja ni otra fila (TLK-H6).
    const isRetry =
      retry &&
      conversationId !== null &&
      (imagesBy[draftKey] ?? []).length === 0 &&
      retriesSaved(messages, text);
    const before = isRetry ? savedUserCount - 1 : savedUserCount;
    // Se ve ya, antes de que el main conteste: la burbuja, Stop y la actividad.
    setPendingBy((current) => ({
      ...current,
      [key]: {
        text,
        images,
        savedUserCount: before,
        turnBefore: anyTurn?.turnId ?? null,
        ...(isRetry ? { retry: true } : {}),
      },
    }));
    const flight = `${thread}:reply-${before + 1}-0`;
    setUnsettled(flight);
    setFlying(flight);
    setLanded(new Set());
    // Si no llegó a empezar, no queda como mandado: el fallo y «Try again» lo cuentan.
    const drop = (): void => {
      setPendingBy((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      if (images.length > 0) setImagesBy((current) => ({ ...current, [imagesKey]: images }));
    };
    const gameId = conversationId
      ? null
      : picked?.kind === 'game'
        ? picked.gameId
        : (gameParam ?? null);
    start.mutate(
      {
        conversationId,
        text,
        gameId,
        imageIds: images.map((image) => image.id),
        ...(isRetry ? { retry: true } : {}),
      },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            drop();
            setUnsettled(null);
            setFlying(null);
            setStartError(result.reason);
            return;
          }
          // El reintento ya tiene su turno en marcha (lo vivo lo cuenta).
          if (isRetry) drop();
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

  /** Una pregunta que cae en la caja de escribir (no manda), con el foco al final. */
  const ask = (question: string): void => {
    setDraft(question);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  /** «Talk about it» de «Since last time»: lo que pasó, en la caja de escribir. */
  const talkAboutSince = (): void => {
    setPicked(null);
    ask(sinceQuestion(sinceLines));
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
  // lo lee de su línea init) o, si aún no habló, lo que se sabe del ajuste;
  // nunca el modelo de otro motor (TLK-H19).
  const engineNote = engineLine({
    // El que contesta de verdad (REC-H12), que puede no ser el elegido.
    engine: talkStatus?.engineInUse ?? settings?.engine ?? 'api-key',
    apiModel: settings?.apiModel ?? 'claude-opus-5-5',
    localModel: settings?.localModel ?? 'default',
    webSearch: settings?.webSearch !== false,
    turn: turn ? { engine: turn.engine, model: turn.model } : null,
    conversation: detail
      ? { engine: detail.conversation.engine, model: detail.conversation.model }
      : null,
  });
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

  /** «Add to Plan» de un juego de fuera (desde su tarjeta, la arena o su ficha). */
  const addToPlan = (game: OutsideGame): void => {
    setSheetFor(null);
    setAddFor(game);
  };

  /** Los juegos que puso delante una respuesta, como tarjetas bajo su texto. */
  const shownCards = (games: readonly TalkShownGame[], enter: boolean): React.JSX.Element | null =>
    games.length === 0 ? null : (
      <ShownGames
        games={games}
        placeOf={placeOf}
        onAddToPlan={addToPlan}
        onOpenOutside={setSheetFor}
        enter={enter}
      />
    );

  /** Dónde está hoy un juego que tocó Talk (null: ya no está en Afterplay). */
  const hrefOfGame = (id: string): string | null =>
    libraryById.has(id) ? `/games/${id}` : planById.has(id) ? `/plan/${id}` : null;

  /** Lo que hizo o propuso en Afterplay una respuesta, con su Deshacer. */
  const actionCards = (
    entries: readonly ActionEntry[],
    messageId: string | null,
  ): React.JSX.Element | null =>
    entries.length === 0 ? null : (
      <TalkActions
        entries={entries}
        conversationId={conversationId}
        messageId={messageId}
        hrefOf={hrefOfGame}
      />
    );

  /** El chip de una respuesta: la lista de páginas a la vista y las suyas marcadas. */
  const showPages = (messageId: string): void => {
    setMarkedFrom((current) => ({ id: messageId, seq: (current?.seq ?? 0) + 1 }));
    if (!sandBeside) setSandOpen(true);
    // En el cajón, la lista existe al abrirlo: un par de fotogramas después.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.querySelector('[data-sand-group="pages"]')?.scrollIntoView({
          block: 'nearest',
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        }),
      ),
    );
  };

  /** Un paso de la arena: el hilo va a esa pregunta y la enciende un momento. */
  const jumpToStep = (messageId: string): void => {
    const target = document.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(messageId)}"]`,
    );
    if (!target) return;
    if (sandOpen) setSandOpen(false);
    setStuck(false);
    glideUntil.current = performance.now() + 450;
    target.scrollIntoView({
      block: 'center',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    setLit({ id: messageId, fading: false });
  };

  const thread = (): React.JSX.Element[] => {
    const items: React.JSX.Element[] = [];
    const lastUserIndex = messages.map((m) => m.role).lastIndexOf('user');
    const unanswered = unansweredQuestions(messages, liveShown || running || pending !== null);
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
            images={message.attachments ?? []}
            onOpenImage={(index) => setViewer({ images: message.attachments ?? [], index })}
            messageId={message.id}
            lit={lit?.id === message.id}
            className={litClass(message.id, false) || undefined}
          />,
        );
        // Una pregunta que se quedó sin respuesta lo dice (TLK-H6).
        if (unanswered.has(message.id)) {
          items.push(
            <p
              key={`unanswered-${users}`}
              data-unanswered
              className="m-0 self-end rounded-full bg-[rgb(9_15_26/0.7)] px-3 py-0.5 text-small text-soft"
            >
              No answer to this one.
            </p>,
          );
        }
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
          shownGames={shownCards(
            (message.toolsUsed ?? []).flatMap((tool) => tool.shown ?? []),
            false,
          )}
          actions={actionCards(actionsOf(message.toolsUsed), message.id)}
          onShowPages={() => showPages(message.id)}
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
      // Bajo la última respuesta, ya quieta: la siguiente pregunta, con los
      // juegos que puso delante. Pulsar una la deja en la caja (no manda).
      const followUps =
        index === messages.length - 1 && !liveShown && !running && pending === null
          ? followUpsOf((message.toolsUsed ?? []).flatMap((tool) => tool.shown ?? []))
          : [];
      if (followUps.length > 0) {
        items.push(
          <div
            key={`follow-${key}`}
            data-follow-ups
            role="group"
            aria-label="Ask next"
            className="-mt-2 flex flex-wrap gap-2"
          >
            {followUps.map((question) => (
              <button
                key={question}
                type="button"
                data-follow-up-chip
                onClick={() => ask(question)}
                className={cn(chipClass, compactChip)}
              >
                {question}
              </button>
            ))}
          </div>,
        );
      }
    });
    if (pending && !pending.retry) {
      items.push(
        <UserBubble
          key={`user-${liveOrdinal}`}
          text={pending.text}
          images={pending.images ?? []}
          onOpenImage={(index) => setViewer({ images: pending.images ?? [], index })}
          enter
        />,
      );
    }
    if (liveShown && !items.some((item) => item.key === liveKey)) {
      answerItem(
        liveKey,
        true,
        <Answer
          text={turn?.text ?? ''}
          summaries={(turn?.tools ?? []).map((tool) => tool.summary)}
          toolGames={(turn?.tools ?? []).map((tool) => tool.games)}
          refs={turn?.refs ?? []}
          shownGames={shownCards(
            (turn?.tools ?? []).flatMap((tool) => tool.shown ?? []),
            true,
          )}
          actions={actionCards(
            (turn?.tools ?? []).flatMap((tool, index) =>
              tool.action ? [{ index, action: tool.action }] : [],
            ),
            null,
          )}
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
        className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-[#090f1a]"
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
          className="relative grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] min-[1100px]:grid-cols-[minmax(210px,272px)_minmax(0,1fr)]"
        >
          {/* El suelo de la escena: en la apertura, el agua hasta bajo la caja de
              escribir; luego la arena, con sus ondas y su grano. */}
          <ShoreGround water={shore.water} />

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
              'relative z-2 flex min-h-0 flex-col overflow-y-auto pt-4 pr-3 pb-4 pl-3.5',
              // Un panel de cristal sobre la escena (el paisaje se ve detrás).
              'min-[1100px]:my-3 min-[1100px]:ml-3 min-[1100px]:rounded-[12px] min-[1100px]:border min-[1100px]:border-[#223049] min-[1100px]:bg-[rgb(9_15_26/0.66)] min-[1100px]:backdrop-blur-[4px]',
              '[&::-webkit-scrollbar-thumb]:bg-bone/5 hover:[&::-webkit-scrollbar-thumb]:bg-bone/16 [&::-webkit-scrollbar-thumb:hover]:bg-bone/26',
              // En una columna, un cajón de cristal de noche, casi opaco.
              'max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:left-0 max-[1099px]:z-40 max-[1099px]:w-[min(300px,86%)] max-[1099px]:border-r max-[1099px]:border-[#223049] max-[1099px]:bg-[rgb(10_16_28/0.97)] max-[1099px]:shadow-[0_0_40px_rgb(0_0_0/0.6)]',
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
              onShowMore={moreTalks ? () => setListLimit((limit) => limit + TALK_LIST_PAGE) : null}
            />
            <p data-talks-notice className="m-0 mt-auto px-1 pt-8 text-micro text-dust">
              Talks stay on this PC.{' '}
              <Link to="/settings/talk" className={cn(textLinkClass, 'text-micro')}>
                Talk settings
              </Link>
            </p>
          </aside>

          {/* La charla y, a su lado, la arena: un solo grupo, centrado. */}
          <main
            className={cn(
              'relative z-2 flex min-h-0 min-w-0 justify-center gap-[clamp(20px,2.4vw,44px)] px-[clamp(14px,2.4vw,36px)]',
              // «Since last time» a la derecha: lo de la apertura se centra en lo que queda.
              sinceAside && 'pr-[334px]',
            )}
          >
            <div
              data-talk-column
              data-dropping={dropping || undefined}
              // Soltar imágenes sobre la charla las adjunta.
              onDragEnter={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                setDropping(true);
              }}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
              }}
              onDragLeave={(event) => {
                const next = event.relatedTarget;
                if (next instanceof Node && event.currentTarget.contains(next)) return;
                setDropping(false);
              }}
              onDrop={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                setDropping(false);
                addFiles([...event.dataTransfer.files]);
                composerRef.current?.focus();
              }}
              className={cn(
                'relative flex min-h-0 min-w-0 flex-1 flex-col pb-3.5',
                opening
                  ? // Lo de arriba de la apertura, justo: el arco de cajas tiene que
                    // caber debajo también en ventanas bajas (1280×768).
                    'items-center pt-[clamp(12px,2.5%,32px)]'
                  : // La columna del hilo (880) y los 14 px de cada lado del hueco de su barra.
                    'max-w-[908px] min-[2000px]:max-w-[988px]',
                // Sin cajas debajo, lo de la apertura va en medio de la arena.
                opening && openingMode === 'empty' && 'justify-center pb-[10vh]',
              )}
            >
              {dropping && (
                <div
                  data-drop-zone
                  aria-hidden
                  className="pointer-events-none absolute inset-x-3.5 top-2 bottom-3.5 z-20 grid place-items-center rounded-[16px] border border-dashed border-phosphor/55 bg-[rgb(12_16_18/0.62)]"
                >
                  <p className="m-0 rounded-full border border-line-strong bg-overlay/90 px-4 py-2 text-body text-bone">
                    Drop it to show it to Talk
                  </p>
                </div>
              )}
              {opening ? (
                <>
                  <div className="absolute top-3 left-4 z-3">{nightsButton}</div>
                  <div
                    ref={headRef}
                    data-opening-head
                    className="mb-4.5 w-full max-w-[760px] text-center"
                  >
                    {/* El titular, grande sobre el agua. */}
                    <h1 className="m-0 font-display text-[clamp(36px,3.9vw,68px)] leading-[0.95] font-extrabold tracking-[0.3px] text-balance text-bone [text-shadow:0_2px_24px_rgb(9_15_26/0.9)]">
                      {words.heading}
                    </h1>
                    {words.line && (
                      <p className="m-0 mx-auto mt-3 max-w-[620px] text-[15px] leading-[22px] text-soft [text-shadow:0_1px_8px_#000,0_0_14px_#000]">
                        {words.line}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="w-full flex-none px-3.5">
                  <TalkHeader
                    key={threadKey}
                    title={headerTitle}
                    subjectTitle={subject?.title ?? null}
                    nightsButton={nightsButton}
                    sandButton={
                      sandOn ? (
                        <button
                          ref={sandButtonRef}
                          type="button"
                          data-sand-button
                          aria-expanded={sandOpen}
                          aria-controls="talk-sand"
                          onClick={() => setSandOpen((open) => !open)}
                          className={sandButtonClass}
                        >
                          <Footprints size={14} aria-hidden className="text-phosphor" />
                          {sandCount > 0 ? `On the sand, ${sandCount}` : 'On the sand'}
                        </button>
                      ) : null
                    }
                    onRename={
                      conversationId && detail
                        ? (title) => rename.mutate({ id: conversationId, title })
                        : null
                    }
                    onDelete={
                      conversationId && detail ? () => deleteTalk(detail.conversation) : null
                    }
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
                      onRetry={lastSent ? () => send(lastSent, true) : null}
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
                  opening ? 'max-w-[640px]' : 'px-3.5',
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
                      : 'Ask me anything about games, yours or not'
                  }
                  engineNote={engineNote}
                  lastMessage={lastUserText}
                  onSend={send}
                  images={pendingImages}
                  onAddFiles={addFiles}
                  onRemoveImage={removeImage}
                  onOpenImage={(index) => setViewer({ images: pendingImages, index })}
                  imageNote={imageNote}
                  preparing={preparing > 0}
                  onStop={() => {
                    setStopAsked(pendingKey);
                    // Sin conversación aún (charla nueva recién mandada): al empezar.
                    if (conversationId) cancel.mutate(conversationId);
                    else stopOnStart.current = true;
                  }}
                />
                <ImageViewer
                  images={viewer?.images ?? []}
                  index={viewer?.index ?? null}
                  onIndex={(index) =>
                    setViewer((current) => (current ? { ...current, index } : null))
                  }
                  onClose={() => setViewer(null)}
                />
              </div>
              {opening && (
                <div
                  ref={openingEndRef}
                  // Ya en la arena: la orilla pasa por encima (ShoreGround, `water`).
                  className="mt-6 flex max-w-[880px] flex-wrap justify-center gap-1.5"
                >
                  {askBoxes.map((box) => (
                    <button
                      key={box.key}
                      type="button"
                      data-starter={box.key}
                      aria-pressed={picked?.key === box.key}
                      onClick={() => pick(box)}
                      className={cn(chipClass, compactChip)}
                    >
                      <span data-starter-tag className="text-micro font-normal text-dust">
                        {box.tag}
                      </span>
                      {box.question}
                    </button>
                  ))}
                  {notebookBox && (
                    <button
                      type="button"
                      data-starter={notebookBox.key}
                      aria-pressed={picked?.key === notebookBox.key}
                      onClick={() => pick(notebookBox)}
                      className={cn(chipClass, compactChip)}
                    >
                      <Star origin="talk" brightness="bright" size={10} />
                      {notebookBox.question}
                      {notebookBox.kind === 'notebook' && notebookBox.noteCount > 0 && (
                        <span className="text-small font-normal text-moon/80">
                          {notesCount(notebookBox.noteCount)} in the sky
                        </span>
                      )}
                    </button>
                  )}
                  {/* Sin sitio a la derecha, «Since last time» va bajo las preguntas. */}
                  {sinceShown && !sinceAside && (
                    <div className="mt-2.5 flex basis-full justify-center">
                      <SinceLastCard
                        lines={sinceLines}
                        onTalk={talkAboutSince}
                        className="w-full max-w-[460px]"
                      />
                    </div>
                  )}
                </div>
              )}
              {/* Sin sitio para el arco (estrecho o bajo), el corro pasa a
                  preguntas. Fuera de lo que se mide como «lo de arriba»: si
                  contaran, el arco nunca volvería a caber. */}
              {opening && openingPlace.hidden && ringBoxes.length > 0 && (
                <div className="mt-2 flex max-w-[640px] flex-wrap justify-center gap-2">
                  {ringBoxes.map((box) => (
                    <button
                      key={box.key}
                      type="button"
                      data-starter-chip={box.key}
                      aria-pressed={picked?.key === box.key}
                      onClick={() => pick(box)}
                      className={chipClass}
                    >
                      <span className="text-small font-normal text-dust">{box.tag}</span>
                      {box.wrongCall ? box.fact : box.question}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* «On the sand»: a la derecha de la charla; en una columna, un cajón. */}
            {sandOn && sandOpen && (
              <button
                type="button"
                aria-label="Close on the sand"
                tabIndex={-1}
                onClick={() => setSandOpen(false)}
                className="absolute inset-0 z-39 bg-black/40 min-[1360px]:hidden"
              />
            )}
            {sandOn && (
              <SandRail
                key={threadKey}
                id="talk-sand"
                headingRef={sandHeadingRef}
                outside={outsideNow}
                games={gameRows}
                pages={pages}
                kept={keptRows}
                done={doneRows}
                steps={steps}
                markedFrom={markedFrom?.id ?? null}
                enterGames={liveShown}
                timeOf={(date) => formatTime(date, timeFormat)}
                onAddToPlan={addToPlan}
                onOpenOutside={setSheetFor}
                onStep={jumpToStep}
                onNavigate={() => setSandOpen(false)}
                className={cn(
                  'relative flex-none transition-opacity duration-300 ease-out starting:opacity-0 motion-reduce:transition-none',
                  sandWidth,
                  'max-[1359px]:absolute max-[1359px]:inset-y-0 max-[1359px]:right-0 max-[1359px]:z-40 max-[1359px]:my-0 max-[1359px]:w-[min(380px,88%)] max-[1359px]:rounded-none max-[1359px]:border-l max-[1359px]:border-[#223049] max-[1359px]:bg-[rgb(10_16_28/0.97)] max-[1359px]:bg-none max-[1359px]:pr-4 max-[1359px]:pl-5 max-[1359px]:shadow-[0_0_40px_rgb(0_0_0/0.6)]',
                  !sandOpen && 'max-[1359px]:hidden',
                )}
              />
            )}
          </main>

          {/* «Since last time», en la arena a la derecha de la apertura. */}
          {sinceAside && (
            <SinceLastCard
              lines={sinceLines}
              onTalk={talkAboutSince}
              className="absolute right-6 bottom-6 z-3 w-[290px]"
            />
          )}

          <Camp
            place={place}
            mode={opening ? 'opening' : 'talk'}
            ring={openingMode === 'game' ? [] : ringBoxes}
            pickedKey={picked?.key ?? null}
            onPick={pick}
            subject={subject}
          />
        </div>

        {/* Lo de la apertura que se va tras el primer envío: el titular se funde. */}
        {ghost && !opening && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-50 text-center animate-out fill-mode-forwards fade-out-0 duration-200 ease-out"
            style={{ top: ghost.top, left: ghost.left, width: ghost.width }}
          >
            <p className="m-0 font-display text-[clamp(36px,3.9vw,68px)] leading-[0.95] font-extrabold tracking-[0.3px] text-balance text-bone [text-shadow:0_2px_24px_rgb(9_15_26/0.9)]">
              {ghost.heading}
            </p>
            {ghost.line && (
              <p className="m-0 mx-auto mt-3 max-w-[620px] text-[15px] leading-[22px] text-soft">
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

        {/* «Add to Plan» del juego que no tienes: el alta del Plan, ya buscándolo.
            Al añadirlo se sigue en la charla y su caja pasa a ser una fila más. */}
        <CatalogSheet game={sheetFor} onClose={() => setSheetFor(null)} onAddToPlan={addToPlan} />
        {addFor !== null && (
          <Suspense fallback={null}>
            <AddGameModal
              open
              mode="plan"
              {...(addFor.igdbId !== null
                ? {
                    preselected: {
                      source: { igdbId: addFor.igdbId },
                      title: addFor.title,
                      coverUrl: addFor.coverUrl,
                      releaseYear: addFor.year,
                      platforms: [],
                      genres: addFor.genres,
                      summary: null,
                    },
                  }
                : { initialQuery: addFor.title })}
              onOpenChange={(open) => {
                if (!open) setAddFor(null);
              }}
              onCreated={(gameId, where) => {
                const title = addFor.title;
                setAddFor(null);
                // REC-H5: la tarjeta abre el alta en vez de usar las «manos» de
                // Talk (que sí llevan Undo), y lo apuntado así se quedaba sin
                // vuelta atrás. El mismo aviso con Undo que Ctrl K.
                if (where !== 'plan') return;
                void import('../components/shell/quickPlan').then(({ offerPlanUndo }) =>
                  offerPlanUndo(gameId, title, { queryClient, deleteGame }),
                );
              }}
            />
          </Suspense>
        )}
      </div>
    </ShoreFxContext.Provider>
  );
};
