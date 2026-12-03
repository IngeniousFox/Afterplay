import { RefreshCw, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { GameId } from '../../../shared/entityIds';
import { isLiveElsewhere } from '../../../shared/liveSession';
import type { GameListItem } from '../../../shared/types';
import { CoverSizeSlider } from '../components/library/CoverSizeSlider';
import { useCoverSize } from '../components/library/useCoverSize';
import { GameGrid } from '../components/library/GameGrid';
import { LibrarySkyline } from '../components/library/LibrarySkyline';
import { useCoverGlow, useWeeklyPlay } from '../components/library/useLibraryLook';
import { prefersReducedMotion } from '../components/fx/motion';
import { useDeviceContext } from '../hooks/devices';
import { formatInteger } from '../lib/format';
import { LazyLibraryOnboarding } from '../components/library/LazyLibraryOnboarding';
import { GameFilterPanel } from '../components/layout/GameFilterPanel';
import { ScanBeam } from '../components/fx/Backdrop';
import { GlowText } from '../components/fx/GlowText';
import { Ticker } from '../components/fx/Ticker';
import {
  buttonSize,
  focusRing,
  iconButtonClass,
  secondaryButtonClass,
  textLinkClass,
} from '../components/shell/controls';
import { useShell } from '../components/shell/shellContext';
import { useGames } from '../hooks/games';
import { useScrollMemory } from '../hooks/useScrollMemory';
import {
  applyFilters,
  availableGenres,
  countActiveFilters,
  statusKeyOf,
  type FilterGroup,
  type FlagKey,
  type SortKey,
} from '../lib/gameFilters';
import type { StatusKey } from '../lib/gameStatus';
import { filterByTitle, useNearTitles } from '../lib/search';
import { Tip } from '../components/ui/tip';

// LIBRARY A PANTALLA COMPLETA (Fósforo, library.png).
//
// Filtros a la izquierda, la cifra grande de juegos arriba y la rejilla de
// portadas. Hace todo lo que hacía la antigua columna de juegos: buscar por
// título, filtrar, contar, dejar seleccionado el último juego abierto y
// navegar a su ficha. La vista (búsqueda, filtros, selección) vive en el
// armazón para sobrevivir a la ficha (ver shellContext).
//
// Movimiento (components/fx): la cifra grande cuenta hasta su valor (desde
// la anterior al filtrar), la rejilla entra escalonada al cargar y al cambiar
// de filtro, las portadas se inclinan con el ratón y la biblioteca vacía está
// en modo «attract», como una recreativa esperando moneda.
//
// «Con más vida» (maqueta elegida): fondo de noche con luz, la cabecera
// teñida con la carátula del juego en marcha (o del último jugado), y bajo
// ella la fila de torres, una por juego, que lleva a su portada. Las doce
// semanas de cada portada salen de UNA consulta de sesiones (useWeeklyPlay).

const GROUPS: FilterGroup[] = ['status', 'flags', 'playtime', 'era', 'genre'];
const FLAGS: FlagKey[] = ['endless', 'emulated'];
const SORTS: SortKey[] = [
  'last-played',
  'title',
  'hours-desc',
  'hours-asc',
  'added-desc',
  'release-desc',
];
const NO_COUNTS: Record<StatusKey, number> = {
  playing: 0,
  beaten: 0,
  dropped: 0,
  on_hold: 0,
  resting: 0,
  unplayed: 0,
  plan: 0,
};

export const Library = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { library, updateLibrary } = useShell();
  const { data: games = [], isLoading, isError, refetch } = useGames();
  const [coverSize, setCoverSize] = useCoverSize();
  const { attachRef, onScroll } = useScrollMemory<HTMLDivElement>('library');
  const { search, filters } = library;

  // REC-H6: con una errata, lo cercano, dicho como «Did you mean». La red se
  // carga solo cuando lo escrito tal cual no encuentra nada (fuera del arranque).
  const exact = filterByTitle(games, search);
  const nearHits = useNearTitles(
    games,
    search,
    games.length > 0 && exact.length === 0 && search.trim() !== '',
  );
  const near = nearHits !== null && nearHits.length > 0;
  const searched = near ? nearHits : exact;
  const visible = applyFilters(searched, filters);
  // Recuento por estado con todo lo demás aplicado (búsqueda y el resto de
  // grupos): lo que saldría al marcar ese estado.
  const statusCounts = { ...NO_COUNTS };
  for (const game of applyFilters(searched, { ...filters, statuses: [] })) {
    statusCounts[statusKeyOf(game)] += 1;
  }
  const empty = !isLoading && !isError && games.length === 0;
  const narrowed = search.trim() !== '' || countActiveFilters(filters) > 0;
  const showSkyline = !isLoading && !isError && visible.length > 0;

  const weeks = useWeeklyPlay();
  const playedHours = visible.reduce((sum, game) => sum + game.totalHours, 0);
  const beaten = visible.filter((game) => statusKeyOf(game) === 'beaten').length;

  const openGame = (id: GameId): void => {
    updateLibrary({ lastOpenedId: id });
    navigate(`/games/${id}`);
  };
  // Desde la fila de torres: a su portada, centrada y con el foco (y una marca
  // un momento, que el foco puesto con el ratón no se ve).
  const jumpTo = (id: GameId): void => {
    const card = document.querySelector<HTMLElement>(
      `[data-testid="library-grid"] [data-game-card="${id}"]`,
    );
    if (!card) return;
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    card.setAttribute('data-jumped', '');
    window.setTimeout(() => card.removeAttribute('data-jumped'), 1_600);
  };
  const clearAll = (): void =>
    updateLibrary({
      search: '',
      filters: { ...filters, statuses: [], genres: [], playtime: [], eras: [], flags: [] },
    });

  return (
    // De noche y con luz: un resplandor cálido arriba y azul de noche a la derecha.
    <div className="flex h-full bg-[radial-gradient(800px_420px_at_62%_0,rgb(246_168_33/0.08),transparent_70%),radial-gradient(700px_500px_at_100%_30%,#14264a,transparent_70%),#0a111e]">
      <GameFilterPanel
        filters={filters}
        onChange={(next) => updateLibrary({ filters: next })}
        groups={GROUPS}
        flags={FLAGS}
        sorts={SORTS}
        genres={availableGenres(games)}
        statusCounts={statusCounts}
        shown={visible.length}
        total={games.length}
        disabled={empty}
      />

      <div ref={attachRef} onScroll={onScroll} className="min-w-0 flex-1 overflow-y-auto">
        <div className="relative isolate px-7 pt-5 pb-12">
          {!empty && <HeaderGlow games={games} />}
          <h1 className="sr-only">Library</h1>
          <header
            className={cn(
              'flex flex-wrap items-end justify-between gap-x-6 gap-y-3',
              showSkyline ? 'mb-3.5' : 'mb-5',
            )}
          >
            <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
              <p className="flex items-baseline gap-3" aria-live="polite">
                {isLoading ? (
                  <span className="font-display text-stat font-bold text-bone tabular-nums">–</span>
                ) : (
                  <Ticker
                    value={visible.length}
                    from="previous"
                    duration={520}
                    className={cn(
                      'font-display text-stat font-bold tabular-nums',
                      empty ? 'text-phosphor' : 'text-bone',
                    )}
                  />
                )}
                <span className="font-display text-title font-semibold text-dust">
                  {narrowed && !empty
                    ? `of ${games.length} ${games.length === 1 ? 'game' : 'games'}`
                    : visible.length === 1
                      ? 'game'
                      : 'games'}
                </span>
                {/* El filtro de título se recuerda mientras la app está abierta,
                  como el resto del estado de Library y la lente del Plan
                  (useShell). Al volver, se dice a la vista por qué la lista es
                  corta y se quita de un clic (AJU-H4). */}
                {search.trim() !== '' && !empty && (
                  <span
                    data-library-title-filter
                    className="flex flex-wrap items-baseline gap-x-2 text-body text-dust"
                  >
                    {near ? (
                      <span data-library-near>
                        Did you mean these? Nothing matches{' '}
                        <b className="font-semibold text-phosphor">“{search.trim()}”</b> exactly.
                      </span>
                    ) : (
                      <>
                        matching <b className="font-semibold text-phosphor">“{search.trim()}”</b>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => updateLibrary({ search: '' })}
                      className={textLinkClass}
                    >
                      Show all
                    </button>
                  </span>
                )}
              </p>
              {showSkyline && (
                <p data-library-summary className="pb-1.5 text-small text-dust">
                  <b className="font-semibold text-bone">{formatInteger(playedHours)}h</b> played ·{' '}
                  <b className="font-semibold text-bone">{beaten}</b> beaten
                  <span
                    aria-hidden
                    className="mr-1 ml-3 inline-flex h-3 items-end gap-0.5 align-[-1px]"
                  >
                    {[4, 9, 12, 6].map((height, index) => (
                      <i
                        key={index}
                        className="block w-0.75 rounded-[1px] bg-phosphor"
                        style={{ height }}
                      />
                    ))}
                  </span>
                  on a cover: your last 12 weeks with it
                </p>
              )}
            </div>

            {!empty && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <CoverSizeSlider value={coverSize} onChange={setCoverSize} />
                <div className="relative w-72 max-w-full">
                  <Search
                    aria-hidden
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dust"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => updateLibrary({ search: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && search !== '') {
                        event.preventDefault();
                        updateLibrary({ search: '' });
                      }
                    }}
                    aria-label="Filter the library by title"
                    placeholder="Filter by title…"
                    className={cn(
                      'h-8.5 w-full rounded-sm border bg-inset pr-9 pl-9 text-body text-bone outline-hidden placeholder:text-dust focus:border-phosphor focus:shadow-focus-field [&::-webkit-search-cancel-button]:hidden',
                      search !== '' ? 'border-phosphor/60' : 'border-edge',
                    )}
                  />
                  {search !== '' && (
                    <Tip label="Clear search">
                      <button
                        type="button"
                        onClick={() => updateLibrary({ search: '' })}
                        aria-label="Clear search"
                        className={cn(iconButtonClass, 'absolute top-0 right-0 size-8.5')}
                      >
                        <X aria-hidden size={14} />
                      </button>
                    </Tip>
                  )}
                </div>
              </div>
            )}
          </header>

          {showSkyline && <LibrarySkyline games={visible} whole={!narrowed} onJump={jumpTo} />}

          {isLoading ? (
            <p className="text-body text-dust">Loading your library…</p>
          ) : isError ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-body text-live">
                Something went wrong loading your library. Try again in a moment.
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className={cn(secondaryButtonClass, buttonSize.md)}
              >
                <RefreshCw aria-hidden size={14} />
                Try again
              </button>
            </div>
          ) : empty ? (
            <EmptyLibrary />
          ) : visible.length === 0 ? (
            <div className="rounded-md border border-line bg-panel px-6 py-8">
              <p className="text-body font-semibold text-bone">
                {search.trim() !== ''
                  ? `No games match “${search.trim()}”${countActiveFilters(filters) > 0 ? ' with these filters' : ''}.`
                  : 'No games match these filters.'}
              </p>
              <p className="mt-1 text-small text-dust">
                Check the spelling, or{' '}
                <button type="button" onClick={clearAll} className={textLinkClass}>
                  clear the search and filters
                </button>
                .
              </p>
            </div>
          ) : (
            <GameGrid
              games={visible}
              onSelectGame={openGame}
              selectedId={library.lastOpenedId}
              // Un filtro u orden nuevo reparte la entrada otra vez; escribir
              // en el buscador, no.
              dealKey={JSON.stringify(filters)}
              coverSize={coverSize}
              weeks={weeks}
            />
          )}
        </div>
      </div>
    </div>
  );
};

// La luz de la cabecera: el color del juego que se está jugando (en este PC
// antes que en otro); si no hay ninguno, el del último jugado; sin color
// conocido, un brillo neutro.
const NEUTRAL_TINT = 'rgb(233 228 216 / 0.5)';

const HeaderGlow = ({ games }: { games: GameListItem[] }): React.JSX.Element => {
  const { thisDeviceId } = useDeviceContext();
  const lead =
    games.find((game) => game.isLive && !isLiveElsewhere(game, thisDeviceId)) ??
    games.find((game) => game.isLive) ??
    games.reduce<GameListItem | null>(
      (latest, game) =>
        game.lastPlayedAt !== null &&
        (latest?.lastPlayedAt == null ||
          new Date(game.lastPlayedAt).getTime() > new Date(latest.lastPlayedAt).getTime())
          ? game
          : latest,
      null,
    );
  const tint = useCoverGlow(lead?.id ?? '', lead?.coverUrl ?? null) ?? NEUTRAL_TINT;
  return (
    <div
      aria-hidden
      data-library-glow
      style={{ '--tint': tint } as React.CSSProperties}
      className="pointer-events-none absolute inset-x-0 top-0 -z-1 h-[230px] bg-[radial-gradient(520px_200px_at_22%_20%,color-mix(in_srgb,var(--tint)_30%,transparent),transparent_70%),radial-gradient(520px_220px_at_60%_0,color-mix(in_srgb,var(--tint)_20%,transparent),transparent_70%),radial-gradient(420px_200px_at_92%_10%,rgb(74_58_108/0.45),transparent_70%)]"
    />
  );
};

// Primer arranque, en modo «attract» de recreativa: la rejilla fantasma de
// borde punteado se desvanece hacia abajo y un testigo ámbar la recorre
// casilla a casilla UNA vez; la primera es el "+" que abre el alta, con un
// «Add game» que parpadea cuatro veces, y un haz barre el conjunto una vez.
// Luego, todo quieto (VAC-H3). Encima, los tres pasos.
// Reduced motion: todo quieto desde el principio (el "+" sigue resaltado).
const ATTRACT_TILES = 7;
const ATTRACT_STEP_MS = 2400 / (ATTRACT_TILES + 1);

const EmptyLibrary = (): React.JSX.Element => {
  const { openAddGame } = useShell();
  return (
    <div className="relative">
      <div className="relative grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 mask-b-from-0% mask-b-to-100% opacity-80">
        <Tip label="Add game">
          <button
            type="button"
            onClick={() => openAddGame()}
            aria-label="Add game"
            className={cn(
              'flex aspect-3/4 flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-phosphor/50 bg-phosphor/5 text-phosphor transition-colors duration-150 hover:bg-phosphor/10',
              focusRing,
            )}
          >
            <GlowText className="font-display text-title">+</GlowText>
            <span
              aria-hidden
              className="animate-blink text-small font-semibold motion-reduce:animate-none"
              // Cuatro parpadeos y se queda encendido: un texto que parpadea
              // sin fin pasa de molestia a barrera (WCAG 2.2.2).
              style={{ animationIterationCount: 4 }}
            >
              Add game
            </span>
          </button>
        </Tip>
        {Array.from({ length: ATTRACT_TILES }, (_, index) => (
          <span
            key={index}
            aria-hidden
            data-attract-tile
            className="aspect-3/4 animate-attract rounded-sm border border-dashed border-line-strong motion-reduce:animate-none"
            // VAC-H3: el testigo recorre las casillas una vez y se queda
            // quieto; antes pulsaban sin fin (WCAG 2.2.2).
            style={{
              animationDelay: `${(index + 1) * ATTRACT_STEP_MS}ms`,
              animationIterationCount: 1,
            }}
          />
        ))}
        <ScanBeam every={6} once className="rounded-sm" />
      </div>
      {/* VAC-H1: el texto de bienvenida sube sobre la rejilla fantasma, pero no
          le quita el ratón al «+»: solo sus botones y enlaces lo reciben. */}
      <div
        data-library-welcome
        className="pointer-events-none relative -mt-40 [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
      >
        <LazyLibraryOnboarding />
      </div>
    </div>
  );
};
