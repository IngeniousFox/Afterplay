import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  Bookmark,
  CalendarClock,
  CornerDownLeft,
  Fingerprint,
  GitCompareArrows,
  History,
  House,
  KeyRound,
  LayoutGrid,
  Library,
  MessageCircle,
  MessageCirclePlus,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tv,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  askTextTooLong,
  type AskLibraryErrorKind,
  type LibraryQuery,
} from '../../../../shared/askLibrary';
import type { GameListItem, IgdbSearchResult } from '../../../../shared/types';
import { useAskLibraryStatus } from '../../hooks/askLibrary';
import { requestEnterBigPicture } from '../../hooks/useBigPicture';
import { useCatalogSearch } from '../../hooks/igdb';
import { isIgdbKeysRejected } from '../../../../shared/igdbErrors';
import { catalogRetry } from '../../lib/catalogKeys';
import { useCredentials, useTalkSettings } from '../../hooks/settings';
import { useGames, usePlannedGames } from '../../hooks/games';
import { queryKeys } from '../../hooks/queryKeys';
import {
  applyLibraryQuery,
  askRejectionKind,
  describeQuery,
  looksLikePhrase,
  needsPlanExtras,
  toLibraryView,
  toPlanLens,
} from '../../lib/askLibrary';
import { CATALOG_UNREACHABLE, selectedFromIgdb } from '../../lib/addGame';
import { paletteEmptyText } from '../../lib/paletteEmpty';
import { formatHours } from '../../lib/format';
import {
  activeIndexFor,
  catalogBeforeAsk,
  paletteTailOrder,
  shouldOfferAddRow,
  shouldSearchCatalog,
  splitCatalog,
  type PaletteSelection,
  type PaletteTailGroup,
} from '../../lib/paletteCatalog';
import {
  paletteCommands,
  restingCommands,
  searchCommands,
  sectionOrder,
  type PaletteCommand,
} from '../../lib/paletteCommands';
import { normalizeForSearch } from '../../lib/search';
import { paletteTitleHits } from '../../lib/searchNear';
import { SETTINGS_SECTIONS } from '../layout/SettingsSections';
import { GameCover } from '../GameCover';
import { availableGenres, statusKeyOf as gameStatusKey } from '../../lib/gameFilters';
import { STATUS_META } from '../../lib/gameStatus';
import { StatusLed } from '../library/statusLed';
import { useStagger } from '../fx/useStagger';
import {
  AskError,
  AskKeyHint,
  AskLoading,
  AskResultsHeader,
  AskRow,
  KeyHint,
} from './AskLibraryParts';
import { buttonSize, kbdClass, secondaryButtonClass } from './controls';
import { useShell } from './shellContext';

// LA PALETA DE CTRL K (concepto: sistema-controles-botones.png y
// estados-vacios.png, "Search with no results").
//
// Saltar a un juego, a un sitio o a una acción desde cualquier pantalla. Los
// juegos se filtran con filterByTitle, el mismo colador que usaban las
// columnas de navegación (acentos y puntuación plegados), sobre la biblioteca
// y el Plan. Los sitios («Go to») y las acciones («Actions») salen de
// lib/paletteCommands.ts, con sus palabras clave: escribir «plan» ofrece
// «Plan a game» antes que los juegos que se llaman así. Sin escribir: lo
// último jugado, las acciones y los sitios que no tienen pestaña arriba.
//
// En Stats y en Sessions hace además lo que hacía su columna: elegir un juego
// FILTRA esa pantalla (?game=), con una fila "All games" para volver al
// conjunto. Ctrl+Enter abre la ficha también ahí. Los sitios y las acciones
// salen debajo de los juegos.
//
// «Ask your library» (lib/askLibrary.ts, main/askLibrary): si el texto parece
// una frase y hay clave de Anthropic, aparece una fila más que lo pregunta con
// Enter o Tab (nunca por tecla). El modelo traduce la frase a un filtro, la
// paleta lo aplica en local y enseña los chips del filtro (quitables uno a
// uno) y los resultados agrupados en Library y Plan. La búsqueda por título
// sigue igual de instantánea: escribir otra cosa vuelve a ella.
//
// «Not in Afterplay yet» (lib/paletteCatalog.ts): con 3 letras o más y las
// claves de IGDB, cuando dejas de escribir, la paleta pregunta al catálogo (el
// mismo buscador que «Add game», con su espera y su caché) y añade al final
// los juegos que todavía no tienes (y, en «Already in Afterplay», los tuyos
// que encontró por otro nombre: «Games» no cambia al contestar). Enter abre el alta con ese juego elegido;
// Ctrl+Enter o su botón lo apunta en el Plan directamente (el armazón lo hace,
// con su Undo). La fila activa es la primera mientras no la muevas; movida, se
// sigue por su clave, así que lo que llega tarde no cambia lo que hará Enter.
//
// Entrada: el encendido de tubo en su versión rápida (150 ms) y los
// resultados escalonados SOLO al abrir; escribir no vuelve a animarlos. Es
// algo que el teclado abre una y otra vez (README-sistema, principio 8), así
// que se queda por debajo de lo que se nota como espera. Cerrar es inmediato.

const RECENT_COUNT = 6;

const ALL_GAMES_WORDS = ['all games', 'every game', 'show every game', 'clear filter', 'no filter'];
/** ¿Lo escrito busca la fila «All games» de Stats y Sessions? */
const matchesAllGames = (text: string): boolean => {
  const lower = text.trim().toLowerCase().replace(/\s+/g, ' ');
  return lower.length >= 2 && ALL_GAMES_WORDS.some((word) => word.startsWith(lower));
};
const RESULT_LIMIT = 40;
// En los resultados de una pregunta, cada grupo enseña hasta esto (el
// recuento de la cabecera dice el total).
const ASK_GROUP_LIMIT = 30;

type Scope = 'stats' | 'sessions' | null;

type PlanGame = GameListItem & { planPinnedAt?: Date | null };

type Item =
  | { kind: 'all'; key: string }
  | { kind: 'game'; key: string; game: GameListItem }
  | { kind: 'plan'; key: string; game: PlanGame }
  | { kind: 'command'; key: string; command: PaletteCommand }
  | { kind: 'ask'; key: string }
  | { kind: 'catalog'; key: string; result: IgdbSearchResult }
  | { kind: 'more'; key: string }
  // «Add game» con lo escrito: la puerta de alta cuando nada tuyo casa (ARM-H15).
  | { kind: 'add'; key: string };

// Un grupo de la lista: su título (para la vista y el lector de pantalla) y sus filas.
type Section = { id: string; label: string | null; items: Item[] };

type AskState =
  | { phase: 'idle' }
  | { phase: 'loading'; text: string }
  | { phase: 'done'; text: string; query: LibraryQuery }
  | { phase: 'error'; text: string; error: AskLibraryErrorKind };

const SCOPE_LABEL: Record<Exclude<Scope, null>, string> = {
  stats: 'Stats',
  sessions: 'Sessions',
};

const byLastPlayed = (a: GameListItem, b: GameListItem): number =>
  (b.lastPlayedAt?.getTime() ?? -Infinity) - (a.lastPlayedAt?.getTime() ?? -Infinity);

export const CommandPalette = ({
  open,
  onOpenChange,
  onAddGame,
  initialQuery = '',
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Abre «Add game», con lo escrito ya en su buscador si lo hay.
  onAddGame: (initialQuery?: string) => void;
  // Lo tecleado antes de que la paleta llegara (RootLayout): se abre con ello.
  initialQuery?: string;
  // A dónde vuelve el foco al cerrar (RootLayout, lib/returnFocus): al botón
  // o al campo desde el que se abrió, no al body (TRA-H2).
  finalFocus?: DialogPrimitive.Popup.Props['finalFocus'];
}): React.JSX.Element => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-scrim" />
        <DialogPrimitive.Popup
          initialFocus={inputRef}
          finalFocus={finalFocus}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(640px,calc(100vw-48px))] -translate-x-1/2 animate-crt-in-fast flex-col overflow-hidden rounded-md border border-line bg-overlay text-bone shadow-modal outline-hidden motion-reduce:animate-fade-in"
        >
          <DialogPrimitive.Title className="sr-only">
            Search games, screens and actions
          </DialogPrimitive.Title>
          <PaletteBody
            inputRef={inputRef}
            initialQuery={initialQuery}
            onClose={() => onOpenChange(false)}
            onAddGame={(text) => {
              onOpenChange(false);
              onAddGame(text);
            }}
          />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

const PaletteBody = ({
  inputRef,
  initialQuery,
  onClose,
  onAddGame,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  initialQuery: string;
  onClose: () => void;
  onAddGame: (initialQuery?: string) => void;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const shell = useShell();
  const scope: Scope =
    pathname === '/stats' ? 'stats' : pathname === '/sessions' ? 'sessions' : null;
  // Elegir un juego (o «All games») cambia SOLO el juego de la pantalla: el
  // periodo, el día y lo demás que haya en la URL se quedan (SES-H7).
  const scopedUrl = (gameId: string | null): string => {
    const params = new URLSearchParams(search);
    if (gameId === null) params.delete('game');
    else params.set('game', gameId);
    const query = params.toString();
    return `/${scope}${query ? `?${query}` : ''}`;
  };
  const { data: games = [] } = useGames();
  const { data: planned = [] } = usePlannedGames();
  const { data: askStatus } = useAskLibraryStatus();
  // VAC-H2: con la biblioteca y el Plan vacíos no hay nada que preguntar; la
  // primera fila era «Ask your library» y el aviso de biblioteca vacía (con
  // «Add game») no salía nunca.
  const canAsk = askStatus?.available === true && games.length + planned.length > 0;
  const [query, setQuery] = useState(initialQuery);
  // Con texto ya escrito (lo tecleado mientras la paleta llegaba), el cursor
  // va al final para seguir escribiendo.
  useEffect(() => {
    const input = inputRef.current;
    if (input && initialQuery !== '')
      input.setSelectionRange(input.value.length, input.value.length);
    // Solo al abrir: lo de después lo escribe la persona.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // La fila elegida a mano; null mientras no se mueva (ver activeIndexFor).
  const [selection, setSelection] = useState<PaletteSelection>(null);
  const [ask, setAsk] = useState<AskState>({ phase: 'idle' });
  // Cada pregunta lleva su número: una respuesta que llega cuando el texto ya
  // ha cambiado (u otra pregunta la ha adelantado) se descarta.
  const askSeq = useRef(0);
  // Los resultados entran escalonados una vez, al abrir (la clave no cambia).
  const listRef = useStagger<HTMLDivElement>({ step: 28, max: 8, duration: 200 });

  const askQuery = ask.phase === 'done' ? ask.query : null;
  // La fecha de salida exacta y las notas del Plan viajan en el canal pesado
  // (hooks/games.ts): solo se piden si el filtro las usa.
  const { data: planExtras } = useQuery({
    queryKey: queryKeys.games.plannedExtras,
    queryFn: () => window.api.games.getPlannedExtras(),
    staleTime: Infinity,
    enabled: askQuery !== null && needsPlanExtras(askQuery),
  });
  const extrasById = useMemo(
    () => (planExtras ? new Map(planExtras.map((extra) => [extra.id as string, extra])) : null),
    [planExtras],
  );
  // En Stats y Sessions la paleta no ofrece el Plan, tampoco al preguntar.
  const askResults = useMemo(
    () =>
      askQuery === null
        ? null
        : applyLibraryQuery(askQuery, {
            games,
            planned: scope ? [] : planned,
            planExtras: extrasById,
          }),
    [askQuery, scope, games, planned, extrasById],
  );

  const { data: talkSettings } = useTalkSettings();
  const talkOn = talkSettings?.enabled === true;
  const commands = useMemo(
    () => paletteCommands({ talk: talkOn, settingsSections: SETTINGS_SECTIONS }),
    [talkOn],
  );
  const commandItems = (list: readonly PaletteCommand[]): Item[] =>
    list.map((command) => ({ kind: 'command', key: `c${command.id}`, command }));

  const trimmed = query.trim();

  // El catálogo: lo que contesta a lo escrito AHORA (no a lo de hace una tecla).
  const { data: credentials } = useCredentials();
  const igdbReady = Boolean(credentials?.twitchClientId && credentials?.twitchClientSecret);
  const catalogOn = shouldSearchCatalog({
    text: trimmed,
    igdbReady,
    asking: ask.phase !== 'idle',
  });
  const { asked, result: catalog } = useCatalogSearch(trimmed, {
    enabled: catalogOn,
    retry: catalogRetry(1),
  });
  const catalogCurrent = catalogOn && asked === trimmed;
  const catalogPending = catalogOn && (!catalogCurrent || catalog.isPending);
  const catalogFailed = catalogCurrent && catalog.isError;
  const catalogKeysRejected = catalogFailed && isIgdbKeysRejected(catalog.error);
  const catalogResults = catalogCurrent ? catalog.data : undefined;
  // El vacío, con las claves primero si faltan (SCK-H3).
  const emptyText = paletteEmptyText({
    query: trimmed,
    libraryEmpty: games.length === 0 && planned.length === 0,
    keysMissing: credentials !== undefined && !igdbReady,
  });
  // Lo tuyo, por igdbId, con la fila que sería en la lista. Los planeados en
  // Stats y Sessions no se ofrecen: casan (no salen como nuevos) pero no suben.
  const owned = useMemo(() => {
    const map = new Map<number, { id: string; item: Item } | null>();
    for (const game of planned) {
      if (game.igdbId === null) continue;
      map.set(
        game.igdbId,
        scope ? null : { id: `p${game.id}`, item: { kind: 'plan', key: `p${game.id}`, game } },
      );
    }
    for (const game of games) {
      if (game.igdbId === null) continue;
      map.set(game.igdbId, { id: `g${game.id}`, item: { kind: 'game', key: `g${game.id}`, game } });
    }
    return map;
  }, [games, planned, scope]);

  const sections: Section[] = [];
  let showAsk = false;
  let catalogSection: Section | null = null;
  let ownedSection: Section | null = null;
  let catalogFirst = false;
  // ¿Algo TUYO (juego, planeado, sitio o acción) casa con lo escrito?
  let matchedYours = false;
  if (askResults) {
    const library = askResults.library.slice(0, ASK_GROUP_LIMIT);
    const plan = askResults.plan.slice(0, ASK_GROUP_LIMIT);
    sections.push(
      {
        id: 'library',
        label: `Library · ${askResults.library.length}${
          askResults.library.length > ASK_GROUP_LIMIT ? `, first ${ASK_GROUP_LIMIT}` : ''
        }`,
        items: library.map((game) => ({ kind: 'game', key: `g${game.id}`, game })),
      },
      {
        id: 'plan',
        label: `Plan · ${askResults.plan.length}${
          askResults.plan.length > ASK_GROUP_LIMIT ? `, first ${ASK_GROUP_LIMIT}` : ''
        }`,
        items: plan.map((game) => ({ kind: 'plan', key: `p${game.id}`, game })),
      },
    );
  } else if (ask.phase === 'idle') {
    const gameItems: Item[] = [];
    if (trimmed === '') {
      if (scope) gameItems.push({ kind: 'all', key: 'all' });
      for (const game of [...games].sort(byLastPlayed).slice(0, RECENT_COUNT)) {
        gameItems.push({ kind: 'game', key: `g${game.id}`, game });
      }
      const resting = restingCommands(commands);
      sections.push(
        { id: 'games', label: 'Recently played', items: gameItems },
        { id: 'actions', label: 'Actions', items: commandItems(resting.actions) },
        { id: 'places', label: 'Go to', items: commandItems(resting.places) },
      );
    } else {
      // «All games» también se encuentra escribiendo (SES-H7): «all», «every
      // game», «clear»… Antes solo salía con la paleta vacía.
      if (scope && matchesAllGames(trimmed)) gameItems.push({ kind: 'all', key: 'all' });
      // Los planeados no tienen sesiones ni estadísticas: en Stats y Sessions
      // la paleta no los ofrece, igual que no los ofrecía su columna.
      // REC-H6: si tal cual no casa ninguno, los cercanos (con una errata),
      // bajo «Did you mean».
      const hits = paletteTitleHits(games, scope ? [] : planned, trimmed);
      for (const game of hits.library) {
        gameItems.push({ kind: 'game', key: `g${game.id}`, game });
      }
      for (const game of hits.plan) {
        gameItems.push({ kind: 'plan', key: `p${game.id}`, game });
      }
      const found = searchCommands(commands, trimmed);
      const listed = gameItems.slice(0, RESULT_LIMIT);
      if (catalogResults) {
        const split = splitCatalog({
          results: catalogResults,
          owned,
          shownIds: new Set(listed.map((item) => item.key)),
        });
        // Tuyos que el catálogo encontró por otro nombre: su propio grupo.
        // «Games» no cambia nunca al contestar la red.
        ownedSection = {
          id: 'owned',
          label: 'Already in Afterplay',
          items: split.promoted.map((entry) => entry.item),
        };
        catalogSection = {
          id: 'catalog',
          label: 'Not in Afterplay yet',
          items: [
            ...split.fresh.map((result): Item => ({
              kind: 'catalog',
              key: `n${result.igdbId}`,
              result,
            })),
            ...(split.more ? [{ kind: 'more', key: 'more' } satisfies Item] : []),
          ],
        };
        catalogFirst = catalogBeforeAsk({
          firstFreshTitle: split.fresh[0]?.title ?? null,
          text: trimmed,
          scoped: scope !== null,
        });
      }
      const byId = {
        games: { id: 'games', label: hits.near ? 'Did you mean' : 'Games', items: listed },
        actions: { id: 'actions', label: 'Actions', items: commandItems(found.actions) },
        places: { id: 'places', label: 'Go to', items: commandItems(found.places) },
      } satisfies Record<string, Section>;
      for (const id of sectionOrder(found, scope !== null)) sections.push(byId[id]);
      matchedYours =
        listed.length > 0 ||
        found.actions.length > 0 ||
        found.places.length > 0 ||
        (ownedSection?.items.length ?? 0) > 0;
      // Solo signos («!!!») no es una pregunta: no se ofrece preguntar (ARM-H13).
      showAsk =
        canAsk && normalizeForSearch(trimmed) !== '' && looksLikePhrase(trimmed, gameItems.length);
    }
  }
  // La fila de preguntar va tras los grupos de siempre: Enter sigue abriendo
  // lo primero que casa, y Tab pregunta desde cualquier sitio. Sin nada más,
  // es la única. Lo que trae el catálogo va en la cola con ella, en el orden de
  // paletteTailOrder: lo nuevo antes si lo escrito era un título, después si
  // parece una frase; lo tuyo encontrado por otro nombre, siempre en medio.
  const tail: Record<PaletteTailGroup, Section | null> = {
    ask: showAsk ? { id: 'ask', label: null, items: [{ kind: 'ask', key: 'ask' }] } : null,
    owned: ownedSection,
    fresh: catalogSection,
  };
  for (const id of paletteTailOrder(catalogFirst)) {
    const section = tail[id];
    if (section) sections.push(section);
  }
  // UNA PUERTA (ARM-H15): si nada tuyo casa pero la lista no está vacía (la
  // fila de preguntar, o lo del catálogo), «Add game» con lo escrito tiene que
  // seguir ahí, como en el vacío de «Nothing matches». Si el catálogo ya trae
  // «See all results», esa fila es la misma puerta y no se repite.
  if (
    shouldOfferAddRow({
      text: trimmed,
      asking: ask.phase !== 'idle',
      waiting: catalogPending,
      matchedYours,
      otherRows: sections.reduce((count, section) => count + section.items.length, 0),
      hasMoreRow: catalogSection?.items.some((item) => item.kind === 'more') ?? false,
    })
  ) {
    sections.push({ id: 'add', label: null, items: [{ kind: 'add', key: 'add' }] });
  }
  const visibleSections = sections.filter((section) => section.items.length > 0);
  const shown = visibleSections.flatMap((section) => section.items);
  const indexOf = new Map(shown.map((item, index) => [item.key, index]));
  const activeIndex = activeIndexFor(
    shown.map((item) => item.key),
    selection,
  );
  const activeItem = shown[activeIndex];
  const pick = (index: number): void => {
    const item = shown[index];
    if (item) setSelection({ key: item.key, index });
  };

  const runAsk = (text: string): void => {
    const seq = ++askSeq.current;
    setSelection(null);
    // ARM-H14: lo que pasa del tope ni se envía (la puerta del IPC lo
    // rechazaría y se leía como un fallo de red); se dice por qué.
    if (askTextTooLong(text)) {
      setAsk({ phase: 'error', text, error: 'too-long' });
      return;
    }
    setAsk({ phase: 'loading', text });
    const request = { text, genres: availableGenres([...games, ...planned]) };
    window.api.askLibrary.interpret(request).then(
      (result) => {
        if (askSeq.current !== seq) return;
        setAsk(
          result.ok
            ? { phase: 'done', text, query: result.query }
            : { phase: 'error', text, error: result.error },
        );
        setSelection(null);
      },
      (error: unknown) => {
        if (askSeq.current !== seq) return;
        setAsk({ phase: 'error', text, error: askRejectionKind(error, text) });
      },
    );
  };

  const openSettings = (): void => {
    onClose();
    shell.openSettings({ section: 'integrations' });
  };

  const runCommand = (command: PaletteCommand): void => {
    const { target } = command;
    if (target.kind === 'go') navigate(target.to);
    // Home a esa distancia: el estado viaja con la navegación (Home lo lee
    // también si ya estaba abierto).
    else if (target.kind === 'home') navigate('/home', { state: { distance: target.distance } });
    else if (target.kind === 'add') shell.openAddGame({ mode: target.mode });
    else if (target.kind === 'new-talk') navigate('/talk');
    else requestEnterBigPicture();
  };

  const choose = (item: Item, openPage: boolean): void => {
    if (item.kind === 'ask') {
      runAsk(trimmed);
      return;
    }
    onClose();
    if (item.kind === 'catalog') {
      // Ctrl+Enter: al Plan sin diálogo. Enter: el alta con el juego elegido.
      if (openPage) shell.addToPlan(item.result);
      else shell.openAddGame({ preselected: selectedFromIgdb(item.result) });
    } else if (item.kind === 'more' || item.kind === 'add') {
      shell.openAddGame({ initialQuery: trimmed });
    } else if (item.kind === 'command') {
      runCommand(item.command);
    } else if (item.kind === 'plan') {
      navigate(`/plan/${item.game.id}`);
    } else if (item.kind === 'all') {
      if (scope) navigate(scopedUrl(null));
    } else if (scope && !openPage) {
      navigate(scopedUrl(item.game.id));
    } else {
      navigate(`/games/${item.game.id}`);
    }
  };

  const move = (delta: 1 | -1): void => {
    if (shown.length === 0) return;
    const next = (activeIndex + delta + shown.length) % shown.length;
    pick(next);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${next}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  };

  const optionId = (index: number): string => `palette-option-${index}`;

  // «Open in…»: solo cuando la pantalla de destino puede enseñar lo mismo.
  const libraryView = askQuery && !scope ? toLibraryView(askQuery) : null;
  const planLens = askQuery && !scope ? toPlanLens(askQuery) : null;
  const openLibrary =
    libraryView && askResults && askResults.library.length > 0
      ? () => {
          shell.updateLibrary({ search: libraryView.search, filters: libraryView.filters });
          onClose();
          navigate('/games');
        }
      : null;
  const openPlan =
    planLens && askResults && askResults.plan.length > 0
      ? () => {
          onClose();
          navigate('/plan', { state: { lens: planLens } });
        }
      : null;

  const listLabel = askResults ? 'Games matching your request' : 'Games, screens and actions';

  return (
    <>
      <div className="flex flex-none items-center gap-3 border-b border-line px-4.5">
        <Search aria-hidden size={18} className="flex-none text-phosphor" />
        <input
          ref={inputRef}
          // Focus on mount too: base-ui moves initial focus a frame later, and
          // letters typed right after Ctrl K would otherwise land on the page.
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelection(null);
            // Escribir otra cosa vuelve a la búsqueda por título (y descarta
            // la respuesta que esté en camino).
            if (ask.phase !== 'idle') {
              askSeq.current += 1;
              setAsk({ phase: 'idle' });
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              move(event.key === 'ArrowDown' ? 1 : -1);
            } else if (event.key === 'Tab' && !event.shiftKey && showAsk) {
              event.preventDefault();
              runAsk(trimmed);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              if (ask.phase === 'loading') return;
              if (ask.phase === 'error') {
                if (ask.error !== 'no-key' && ask.error !== 'auth') runAsk(ask.text);
                return;
              }
              if (activeItem) choose(activeItem, event.ctrlKey || event.metaKey);
            }
          }}
          role="combobox"
          aria-expanded
          aria-controls="palette-results"
          aria-activedescendant={shown.length > 0 ? optionId(activeIndex) : undefined}
          aria-autocomplete="list"
          aria-label="Search"
          placeholder={
            scope
              ? `Filter ${SCOPE_LABEL[scope]} by game, or jump to a screen…`
              : canAsk
                ? 'Find a game, yours or new, a screen or an action, or ask…'
                : 'Find a game, yours or new, a screen or an action…'
          }
          className="h-14 min-w-0 flex-1 bg-transparent text-lead text-bone outline-hidden placeholder:text-dust"
        />
        <kbd className={kbdClass}>Esc</kbd>
      </div>

      {ask.phase === 'done' && askResults && (
        <AskResultsHeader
          text={ask.text}
          chips={describeQuery(ask.query)}
          note={ask.query.unsupported}
          libraryCount={askResults.library.length}
          planCount={askResults.plan.length}
          onRemoveChip={(chip) => {
            setAsk({ ...ask, query: chip.remove(ask.query) });
            setSelection(null);
          }}
          onOpenLibrary={openLibrary}
          onOpenPlan={openPlan}
        />
      )}

      {ask.phase === 'loading' ? (
        <AskLoading text={ask.text} />
      ) : ask.phase === 'error' ? (
        <AskError error={ask.error} onOpenSettings={openSettings} />
      ) : shown.length === 0 ? (
        askResults ? (
          <div className="px-5.5 py-5">
            <p className="text-body font-semibold text-bone">No games match these filters.</p>
            <p className="mt-1 text-small text-dust">
              Remove a filter above, or ask in other words.
            </p>
          </div>
        ) : catalogPending ? (
          // Nada tuyo casa, pero el catálogo aún puede contestar: no se dice
          // «Nothing matches» antes de tiempo.
          <div role="status" className="px-5.5 py-5">
            <p className="text-body font-semibold text-bone">Looking in the catalog…</p>
            <p className="mt-1 text-small text-dust">
              {`Nothing of yours matches “${trimmed}”. Games you don’t have yet will show here.`}
            </p>
          </div>
        ) : (
          <div className="px-5.5 py-5">
            <p className="text-body font-semibold text-bone">{emptyText.title}</p>
            <p className="mt-1 text-small text-dust">{emptyText.detail}</p>
            {emptyText.keysFirst && (
              <KeyHint icon={KeyRound} onOpenSettings={openSettings}>
                Add your IGDB keys in
              </KeyHint>
            )}
            {catalogFailed && (
              <CatalogUnreachable
                keysRejected={catalogKeysRejected}
                onOpenSettings={openSettings}
              />
            )}
            {askStatus?.available === false && !scope && looksLikePhrase(trimmed, 0) && (
              <AskKeyHint onOpenSettings={openSettings} />
            )}
            {emptyText.offerAddGame && (
              <button
                type="button"
                onClick={() => onAddGame(trimmed)}
                className={cn(secondaryButtonClass, buttonSize.md, 'mt-4')}
              >
                <Plus aria-hidden size={15} />
                Add game
              </button>
            )}
          </div>
        )
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          <div ref={listRef} id="palette-results" role="listbox" aria-label={listLabel}>
            {visibleSections.map((section) => (
              <div
                key={section.id}
                role="group"
                aria-labelledby={section.label ? `palette-group-${section.id}` : undefined}
                aria-label={section.label ? undefined : 'Ask your library'}
                className={cn(
                  '[&+&]:mt-1',
                  // Lo que llega tarde entra con un fundido corto, sin moverse.
                  (section.id === 'catalog' || section.id === 'owned') &&
                    'motion-safe:animate-fade-in',
                )}
              >
                {section.label && (
                  <GroupLabel id={`palette-group-${section.id}`}>{section.label}</GroupLabel>
                )}
                {section.items.map((item) => {
                  const index = indexOf.get(item.key) ?? 0;
                  return item.kind === 'ask' ? (
                    <AskRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      text={trimmed}
                      active={index === activeIndex}
                      onHover={() => pick(index)}
                      onChoose={() => choose(item, false)}
                    />
                  ) : item.kind === 'catalog' ? (
                    <CatalogRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      result={item.result}
                      active={index === activeIndex}
                      onHover={() => pick(index)}
                      onChoose={(toPlan) => choose(item, toPlan)}
                    />
                  ) : item.kind === 'add' ? (
                    <AddGameRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      text={trimmed}
                      active={index === activeIndex}
                      onHover={() => pick(index)}
                      onChoose={() => choose(item, false)}
                    />
                  ) : item.kind === 'more' ? (
                    <MoreRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      text={trimmed}
                      active={index === activeIndex}
                      onHover={() => pick(index)}
                      onChoose={() => choose(item, false)}
                    />
                  ) : item.kind === 'command' ? (
                    <CommandRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      command={item.command}
                      active={index === activeIndex}
                      onHover={() => pick(index)}
                      onChoose={() => choose(item, false)}
                    />
                  ) : (
                    <PaletteRow
                      key={item.key}
                      id={optionId(index)}
                      index={index}
                      item={item}
                      active={index === activeIndex}
                      scope={scope}
                      onHover={() => pick(index)}
                      onChoose={(openPage) => choose(item, openPage)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          {catalogFailed && (
            <div className="px-3 pb-1.5">
              <CatalogUnreachable
                keysRejected={catalogKeysRejected}
                onOpenSettings={openSettings}
              />
            </div>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4.5 py-2.5 text-micro text-dust">
          <span>
            <kbd className={kbdClass}>↑</kbd> <kbd className={kbdClass}>↓</kbd> to move
          </span>
          <span>
            <kbd className={kbdClass}>Enter</kbd>{' '}
            {activeItem?.kind === 'ask'
              ? 'to ask'
              : activeItem?.kind === 'catalog'
                ? 'to open it in Add game'
                : activeItem?.kind === 'more'
                  ? 'to see them all'
                  : activeItem?.kind === 'command'
                    ? activeItem.command.group === 'place'
                      ? 'to go there'
                      : 'to do it'
                    : scope
                      ? `to show in ${SCOPE_LABEL[scope]}`
                      : 'to open'}
          </span>
          {activeItem?.kind === 'catalog' ? (
            <span>
              <kbd className={kbdClass}>Ctrl Enter</kbd> to add it to your Plan
            </span>
          ) : (
            scope &&
            (activeItem?.kind === 'game' || activeItem?.kind === 'all') && (
              <span>
                <kbd className={kbdClass}>Ctrl Enter</kbd> to open the game page
              </span>
            )
          )}
          {showAsk && (
            <span>
              <kbd className={kbdClass}>Tab</kbd> to ask your library
            </span>
          )}
          {catalogPending && (
            <span role="status" className="ml-auto">
              Looking in the catalog…
            </span>
          )}
        </div>
      )}
    </>
  );
};

const GroupLabel = ({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div id={id} className="px-3 pt-1.5 pb-1 text-micro font-semibold text-dust">
    {children}
  </div>
);

// El icono de cada sitio y acción. Las secciones de Ajustes traen el suyo.
const COMMAND_ICONS: Record<string, LucideIcon> = {
  'add-game': Plus,
  'plan-game': Bookmark,
  'new-talk': MessageCirclePlus,
  home: House,
  'home-shelves': ZoomOut,
  'home-towers': ZoomOut,
  'home-tonight': ZoomIn,
  library: Library,
  plan: Bookmark,
  upcoming: CalendarClock,
  sessions: History,
  stats: BarChart3,
  'stats-you': Fingerprint,
  'stats-compare': GitCompareArrows,
  journey: BookOpen,
  talk: MessageCircle,
  notebook: Sparkles,
  settings: Settings,
  'big-picture': Tv,
  ...Object.fromEntries(
    SETTINGS_SECTIONS.map((section) => [`settings-${section.id}`, section.icon]),
  ),
};

// Una fila de sitio o de acción: su icono donde los juegos llevan la carátula,
// el rótulo y, a la derecha y callado, a dónde lleva. Su nombre accesible lo
// dice entero («Go to Plan › Upcoming», «Plan a game, to your Plan»).
const CommandRow = ({
  id,
  index,
  command,
  active,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  command: PaletteCommand;
  active: boolean;
  onHover: () => void;
  onChoose: () => void;
}): React.JSX.Element => {
  const Icon = COMMAND_ICONS[command.id] ?? Settings;
  const action = command.group === 'action';
  // Las paradas de Home comparten camino: su nombre lleva el rótulo también.
  const named = action || command.target.kind === 'home';
  return (
    <div
      id={id}
      data-index={index}
      data-command={command.id}
      role="option"
      aria-selected={active}
      aria-label={named ? `${command.label}, ${command.path}` : `Go to ${command.path}`}
      onMouseMove={active ? undefined : onHover}
      onClick={onChoose}
      className={cn(
        'relative flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-3 py-1.5',
        active &&
          'bg-phosphor-tint before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-phosphor',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex h-8 w-7.5 flex-none items-center justify-center rounded-xs',
          action ? 'bg-phosphor/12 text-phosphor' : 'bg-raised text-dust',
          active && !action && 'text-bone',
        )}
      >
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1 text-body font-semibold text-bone">{command.label}</span>
      {/* «Plan» no repite «Plan»: el camino solo si dice algo más. */}
      {command.path !== command.label && (
        <span aria-hidden className="min-w-0 text-right text-small text-dust">
          {command.path}
        </span>
      )}
      <CornerDownLeft
        aria-hidden
        size={14}
        className={cn('flex-none text-dust', !active && 'invisible')}
      />
    </div>
  );
};

const PaletteRow = ({
  id,
  index,
  item,
  active,
  scope,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  item: Extract<Item, { kind: 'all' | 'game' | 'plan' }>;
  active: boolean;
  scope: Scope;
  onHover: () => void;
  onChoose: (openPage: boolean) => void;
}): React.JSX.Element => (
  <div
    id={id}
    data-index={index}
    role="option"
    aria-selected={active}
    onMouseMove={active ? undefined : onHover}
    onClick={(event) => onChoose(event.ctrlKey || event.metaKey)}
    className={cn(
      'relative flex min-h-12 cursor-pointer items-center gap-3 rounded-sm px-3 py-1.5',
      active &&
        'bg-phosphor-tint before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-phosphor',
    )}
  >
    {item.kind === 'all' ? (
      <>
        <span className="flex h-10 w-7.5 flex-none items-center justify-center rounded-xs bg-raised">
          <LayoutGrid aria-hidden size={15} className="text-dust" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-bone">All games</span>
          <span className="block text-micro text-dust">
            Clear the game filter in {scope ? SCOPE_LABEL[scope] : 'this screen'}
          </span>
        </span>
      </>
    ) : (
      <>
        <GameCover
          url={item.game.coverUrl}
          title={item.game.title}
          className="h-10 w-7.5 flex-none overflow-hidden rounded-xs bg-raised"
          iconSize={12}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-bone">{item.game.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-micro text-dust">
            {item.kind === 'plan' ? (
              <>
                <StatusLed status="plan" />
                {item.game.planPinnedAt ? 'Up next' : 'On your Plan'}
                {item.game.hltbMain !== null && item.game.hltbMain > 0 && (
                  <span>· {formatHours(item.game.hltbMain)} to beat</span>
                )}
              </>
            ) : (
              <>
                <StatusLed status={gameStatusKey(item.game)} />
                {STATUS_META[gameStatusKey(item.game)].label}
                {item.game.totalHours > 0 && <span>· {formatHours(item.game.totalHours)}</span>}
              </>
            )}
          </span>
        </span>
      </>
    )}
    {active && <CornerDownLeft aria-hidden size={14} className="flex-none text-dust" />}
  </div>
);

// CLV-H2: when Twitch turned the keys down the palette says so, with the
// door to Integrations, instead of blaming the connection.
const CatalogUnreachable = ({
  keysRejected,
  onOpenSettings,
}: {
  keysRejected: boolean;
  onOpenSettings: () => void;
}): React.JSX.Element =>
  keysRejected ? (
    <div role="status">
      <KeyHint icon={KeyRound} onOpenSettings={onOpenSettings}>
        Twitch didn’t accept your IGDB keys — check them in
      </KeyHint>
    </div>
  ) : (
    <p role="status" className="mt-3 text-small text-dust">
      {CATALOG_UNREACHABLE}
    </p>
  );

const optionClass = (active: boolean): string =>
  cn(
    'relative flex min-h-12 cursor-pointer items-center gap-3 rounded-sm px-3 py-1.5',
    active &&
      'bg-phosphor-tint before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-phosphor',
  );

// Un juego del catálogo que todavía no tienes: su carátula (como las filas de
// tus juegos), el título entero, debajo y callados el año y hasta dos géneros,
// y a la derecha lo que hace Enter («Add game», en la fila activa) y,
// siempre a la vista, el botón «Add to Plan» (lo de Ctrl+Enter).
//
// Accesibilidad: la lista es un listbox y el foco se queda en la caja, como en
// todo combobox; los hijos de una opción no son navegables, así que el botón es
// para el ratón (fuera del orden de tabulación) y con teclado se hace con
// Ctrl+Enter. La opción lo dice en su descripción (aria-describedby).
const CatalogRow = ({
  id,
  index,
  result,
  active,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  result: IgdbSearchResult;
  active: boolean;
  onHover: () => void;
  onChoose: (toPlan: boolean) => void;
}): React.JSX.Element => {
  const facts = [
    ...(result.releaseYear !== null ? [String(result.releaseYear)] : []),
    ...result.genres.slice(0, 2),
  ].join(' · ');
  return (
    <div
      id={id}
      data-index={index}
      data-catalog={result.igdbId}
      role="option"
      aria-selected={active}
      aria-label={result.title}
      aria-describedby={`${id}-about`}
      onMouseMove={active ? undefined : onHover}
      onClick={(event) => onChoose(event.ctrlKey || event.metaKey)}
      className={optionClass(active)}
    >
      <GameCover
        url={result.coverUrl}
        className="h-10 w-7.5 flex-none overflow-hidden rounded-xs bg-raised"
        iconSize={12}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-bone">{result.title}</span>
        {facts !== '' && <span className="mt-0.5 block text-micro text-dust">{facts}</span>}
      </span>
      <span id={`${id}-about`} className="sr-only">
        {`${facts === '' ? '' : `${facts}. `}Not in Afterplay yet. Enter opens it in Add game; Control Enter adds it to your Plan.`}
      </span>
      {/* Lo que hace Enter, con su nombre y ANTES del botón (ALT-4): el
          símbolo suelto, pegado a «Add to Plan», se leía como si Enter
          apuntara en el Plan, cuando abre «Add game», la única puerta para
          añadir un juego. El botón hace lo de Ctrl+Enter. */}
      <span
        aria-hidden
        className={cn(
          'flex flex-none items-center gap-1 text-micro text-dust',
          !active && 'invisible',
        )}
      >
        Add game
        <CornerDownLeft size={14} />
      </span>
      <button
        type="button"
        tabIndex={-1}
        // El foco se queda en la caja de búsqueda.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          onChoose(true);
        }}
        className={cn(secondaryButtonClass, buttonSize.sm)}
      >
        <Bookmark aria-hidden size={13} />
        Add to Plan
      </button>
    </div>
  );
};

// La puerta de alta cuando nada tuyo casa (ARM-H15): dice que no hay nada
// tuyo con ese nombre y abre Add game con lo escrito.
const AddGameRow = ({
  id,
  index,
  text,
  active,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  text: string;
  active: boolean;
  onHover: () => void;
  onChoose: () => void;
}): React.JSX.Element => (
  <div
    id={id}
    data-index={index}
    data-testid="palette-add-game"
    role="option"
    aria-selected={active}
    onMouseMove={active ? undefined : onHover}
    onClick={onChoose}
    className={cn(optionClass(active), 'min-h-10')}
  >
    <span aria-hidden className="flex w-7.5 flex-none items-center justify-center">
      <Plus size={14} className="text-dust" />
    </span>
    <span className="min-w-0 flex-1 text-small">
      <span className="text-bone">Add game</span>
      <span className="text-dust">{` · nothing of yours matches “${text}”`}</span>
    </span>
    <CornerDownLeft
      aria-hidden
      size={14}
      className={cn('flex-none text-dust', !active && 'invisible')}
    />
  </div>
);

// La última fila del catálogo cuando trae más de los que caben: abre «Add
// game» en su buscador con lo escrito (la lista entera, el respaldo de Steam
// y el escaneo de carpetas están ahí).
const MoreRow = ({
  id,
  index,
  text,
  active,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  text: string;
  active: boolean;
  onHover: () => void;
  onChoose: () => void;
}): React.JSX.Element => (
  <div
    id={id}
    data-index={index}
    role="option"
    aria-selected={active}
    onMouseMove={active ? undefined : onHover}
    onClick={onChoose}
    className={cn(optionClass(active), 'min-h-10')}
  >
    <span aria-hidden className="flex w-7.5 flex-none items-center justify-center">
      <Search size={14} className="text-dust" />
    </span>
    <span className="min-w-0 flex-1 text-small text-dust">{`See all results for “${text}”`}</span>
    <CornerDownLeft
      aria-hidden
      size={14}
      className={cn('flex-none text-dust', !active && 'invisible')}
    />
  </div>
);
