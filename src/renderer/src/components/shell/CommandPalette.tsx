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
  LayoutGrid,
  Library,
  MessageCircle,
  MessageCirclePlus,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tv,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AskLibraryErrorKind, LibraryQuery } from '../../../../shared/askLibrary';
import type { GameListItem } from '../../../../shared/types';
import { useAskLibraryStatus } from '../../hooks/askLibrary';
import { requestEnterBigPicture } from '../../hooks/useBigPicture';
import { useTalkSettings } from '../../hooks/settings';
import { useGames, usePlannedGames } from '../../hooks/games';
import { queryKeys } from '../../hooks/queryKeys';
import {
  applyLibraryQuery,
  describeQuery,
  looksLikePhrase,
  needsPlanExtras,
  toLibraryView,
  toPlanLens,
} from '../../lib/askLibrary';
import { formatHours } from '../../lib/format';
import {
  paletteCommands,
  restingCommands,
  searchCommands,
  sectionOrder,
  type PaletteCommand,
} from '../../lib/paletteCommands';
import { filterByTitle } from '../../lib/search';
import { SETTINGS_SECTIONS } from '../layout/SettingsSections';
import { GameCover } from '../GameCover';
import { availableGenres, statusKeyOf as gameStatusKey } from '../../lib/gameFilters';
import { STATUS_META } from '../../lib/gameStatus';
import { StatusLed } from '../library/statusLed';
import { useStagger } from '../fx/useStagger';
import { AskError, AskKeyHint, AskLoading, AskResultsHeader, AskRow } from './AskLibraryParts';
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
// Entrada: el encendido de tubo en su versión rápida (150 ms) y los
// resultados escalonados SOLO al abrir; escribir no vuelve a animarlos. Es
// algo que el teclado abre una y otra vez (README-sistema, principio 8), así
// que se queda por debajo de lo que se nota como espera. Cerrar es inmediato.

const RECENT_COUNT = 6;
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
  | { kind: 'ask'; key: string };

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddGame: () => void;
  // Lo tecleado antes de que la paleta llegara (RootLayout): se abre con ello.
  initialQuery?: string;
}): React.JSX.Element => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-scrim" />
        <DialogPrimitive.Popup
          initialFocus={inputRef}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(640px,calc(100vw-48px))] -translate-x-1/2 animate-crt-in-fast flex-col overflow-hidden rounded-md border border-line bg-overlay text-bone shadow-modal outline-hidden motion-reduce:animate-fade-in"
        >
          <DialogPrimitive.Title className="sr-only">
            Search games, screens and actions
          </DialogPrimitive.Title>
          <PaletteBody
            inputRef={inputRef}
            initialQuery={initialQuery}
            onClose={() => onOpenChange(false)}
            onAddGame={() => {
              onOpenChange(false);
              onAddGame();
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
  onAddGame: () => void;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const shell = useShell();
  const scope: Scope =
    pathname === '/stats' ? 'stats' : pathname === '/sessions' ? 'sessions' : null;
  const { data: games = [] } = useGames();
  const { data: planned = [] } = usePlannedGames();
  const { data: askStatus } = useAskLibraryStatus();
  const canAsk = askStatus?.available === true;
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
  const [active, setActive] = useState(0);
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
  const sections: Section[] = [];
  let showAsk = false;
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
      for (const game of filterByTitle(games, trimmed)) {
        gameItems.push({ kind: 'game', key: `g${game.id}`, game });
      }
      // Los planeados no tienen sesiones ni estadísticas: en Stats y Sessions
      // la paleta no los ofrece, igual que no los ofrecía su columna.
      if (!scope) {
        for (const game of filterByTitle(planned, trimmed)) {
          gameItems.push({ kind: 'plan', key: `p${game.id}`, game });
        }
      }
      const found = searchCommands(commands, trimmed);
      const byId = {
        games: { id: 'games', label: 'Games', items: gameItems.slice(0, RESULT_LIMIT) },
        actions: { id: 'actions', label: 'Actions', items: commandItems(found.actions) },
        places: { id: 'places', label: 'Go to', items: commandItems(found.places) },
      } satisfies Record<string, Section>;
      for (const id of sectionOrder(found, scope !== null)) sections.push(byId[id]);
      showAsk = canAsk && looksLikePhrase(trimmed, gameItems.length);
    }
  }
  // La fila de preguntar va la última: Enter sigue abriendo lo primero que
  // casa, y Tab pregunta desde cualquier sitio. Sin nada más, es la única.
  if (showAsk) sections.push({ id: 'ask', label: null, items: [{ kind: 'ask', key: 'ask' }] });
  const visibleSections = sections.filter((section) => section.items.length > 0);
  const shown = visibleSections.flatMap((section) => section.items);
  const indexOf = new Map(shown.map((item, index) => [item.key, index]));
  const activeIndex = Math.min(active, Math.max(0, shown.length - 1));
  const activeItem = shown[activeIndex];

  const runAsk = (text: string): void => {
    const seq = ++askSeq.current;
    setAsk({ phase: 'loading', text });
    setActive(0);
    const request = { text, genres: availableGenres([...games, ...planned]) };
    window.api.askLibrary.interpret(request).then(
      (result) => {
        if (askSeq.current !== seq) return;
        setAsk(
          result.ok
            ? { phase: 'done', text, query: result.query }
            : { phase: 'error', text, error: result.error },
        );
        setActive(0);
      },
      () => {
        if (askSeq.current !== seq) return;
        setAsk({ phase: 'error', text, error: 'network' });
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
    if (item.kind === 'command') {
      runCommand(item.command);
    } else if (item.kind === 'plan') {
      navigate(`/plan/${item.game.id}`);
    } else if (item.kind === 'all') {
      if (scope) navigate(`/${scope}`);
    } else if (scope && !openPage) {
      navigate(`/${scope}?game=${item.game.id}`);
    } else {
      navigate(`/games/${item.game.id}`);
    }
  };

  const move = (delta: 1 | -1): void => {
    if (shown.length === 0) return;
    const next = (activeIndex + delta + shown.length) % shown.length;
    setActive(next);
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
            setActive(0);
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
                ? 'Jump to a game, a screen or an action, or ask…'
                : 'Jump to a game, a screen or an action…'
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
            setActive(0);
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
        ) : (
          <div className="px-5.5 py-5">
            <p className="text-body font-semibold text-bone">{`Nothing matches “${trimmed}”.`}</p>
            <p className="mt-1 text-small text-dust">
              {games.length === 0 && planned.length === 0
                ? 'Your library is empty. Add a game, or try a screen such as Plan or Settings.'
                : 'No game, screen or action by that name. Check the spelling, or add the game.'}
            </p>
            {askStatus?.available === false && !scope && looksLikePhrase(trimmed, 0) && (
              <AskKeyHint onOpenSettings={openSettings} />
            )}
            <button
              type="button"
              onClick={onAddGame}
              className={cn(secondaryButtonClass, buttonSize.md, 'mt-4')}
            >
              <Plus aria-hidden size={15} />
              Add game
            </button>
          </div>
        )
      ) : (
        <div
          ref={listRef}
          id="palette-results"
          role="listbox"
          aria-label={listLabel}
          className="min-h-0 flex-1 overflow-y-auto p-1.5"
        >
          {visibleSections.map((section) => (
            <div
              key={section.id}
              role="group"
              aria-labelledby={section.label ? `palette-group-${section.id}` : undefined}
              aria-label={section.label ? undefined : 'Ask your library'}
              className="[&+&]:mt-1"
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
                    onHover={() => setActive(index)}
                    onChoose={() => choose(item, false)}
                  />
                ) : item.kind === 'command' ? (
                  <CommandRow
                    key={item.key}
                    id={optionId(index)}
                    index={index}
                    command={item.command}
                    active={index === activeIndex}
                    onHover={() => setActive(index)}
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
                    onHover={() => setActive(index)}
                    onChoose={(openPage) => choose(item, openPage)}
                  />
                );
              })}
            </div>
          ))}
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
              : activeItem?.kind === 'command'
                ? activeItem.command.group === 'place'
                  ? 'to go there'
                  : 'to do it'
                : scope
                  ? `to show in ${SCOPE_LABEL[scope]}`
                  : 'to open'}
          </span>
          {scope && activeItem?.kind !== 'command' && (
            <span>
              <kbd className={kbdClass}>Ctrl Enter</kbd> to open the game page
            </span>
          )}
          {showAsk && (
            <span>
              <kbd className={kbdClass}>Tab</kbd> to ask your library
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
  return (
    <div
      id={id}
      data-index={index}
      data-command={command.id}
      role="option"
      aria-selected={active}
      aria-label={action ? `${command.label}, ${command.path}` : `Go to ${command.path}`}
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
  item: Exclude<Item, { kind: 'ask' } | { kind: 'command' }>;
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
