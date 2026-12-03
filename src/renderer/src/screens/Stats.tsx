import { cn } from '../lib/utils';
import { BarChart3, GitCompareArrows, Route, UserRound } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { DevicePicker } from '../components/sessions/JournalFilterBar';
import { Journey } from '../components/stats/Journey';
import { StatsEmpty } from '../components/stats/StatsEmpty';
import { DrilldownProvider } from '../components/stats/kit';
import { CompareTab } from '../components/stats/tabs/CompareTab';
import { OverviewTab } from '../components/stats/tabs/OverviewTab';
import {
  paramsWithTab,
  STATS_TAB_LABELS,
  STATS_TABS,
  tabFromParams,
  type StatsTab,
} from '../components/stats/tabs/statsTabs';
import { YouTab } from '../components/stats/tabs/YouTab';
import type { Year } from '../components/stats/YearPicker';
import { YearTabs } from '../components/stats/YearPicker';
import { playCrt, SlidingIndicator } from '../components/fx';
import { useGames } from '../hooks/games';
import { useSessionStats, useStatsInsights } from '../hooks/stats';
import { useSpendEvents } from '../hooks/spend';
import { useStateEvents } from '../hooks/stateEvents';
import { useScrollMemory } from '../hooks/useScrollMemory';
import { useDayNow } from '../hooks/useDayNow';
import { latestStatsYear, statsYearsOf } from '../../../shared/domain/statsTotals';
import { EMPTY_SESSION_STATS } from '../../../shared/domain/sessionStats';
import { filterableDevicesOf } from '../../../shared/domain/statsInsights';
import { GameStats } from './GameStats';
import { parseEntityId, type GameId } from '../../../shared/entityIds';

// LA PANTALLA DE STATS: la cabecera fija (pestañas y filtros) y la pestaña
// elegida. El contenido vive en `components/stats/tabs/*` y cada capítulo en
// `components/stats/chapters/*`; las tarjetas nuevas se montan con el kit de
// `components/stats/kit/*` (léase su README).
//
//   Overview  el periodo: responde a Year y Device
//   You       rasgos de todo el historial: sin filtros
//   Compare   dos años frente a frente (esqueleto)
//   Journey   la línea temporal (components/stats/Journey.tsx)
//
// Filtrar a un juego concreto (?game=, desde Ctrl K) lleva a GameStats.tsx.

const TAB_ICONS: Record<StatsTab, typeof BarChart3> = {
  overview: BarChart3,
  you: UserRound,
  compare: GitCompareArrows,
  journey: Route,
};

const NARROW_QUERY = '(max-width: 1279px)';
// La clave del scroll de Stats (hooks/useScrollMemory).
const STATS_SCROLL_KEY = 'stats';

const viewButtonClass = (active: boolean): string =>
  cn(
    'afterplay-stats-view-button relative flex h-9 items-center gap-2 px-4 text-body font-semibold max-[1279px]:px-3',
    'transition-colors duration-150 outline-hidden',
    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
    active ? 'bg-raised text-bone' : 'text-dust hover:bg-raised/60 hover:text-bone',
  );

export const Stats = (): React.JSX.Element => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const gameParam = searchParams.get('game');
  const selectedGameId = gameParam ? parseEntityId(gameParam) : null;

  const [selectedYear, setSelectedYear] = useState<Year>('all');
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [tab, setTab] = useState<StatsTab>(() => tabFromParams(searchParams) ?? 'overview');
  const viewSwitchRef = useRef<HTMLDivElement | null>(null);

  // Cuatro pestañas, el dispositivo y los años no caben en la ventana mínima
  // (1000 px): por debajo de 1280 px las pestañas pierden el icono (CSS) y se
  // enseñan menos años sueltos (el resto, en «More years»).
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(NARROW_QUERY);
    const update = (): void => setNarrow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // La URL EMPUJA la pestaña al cambiar (patrón «ajustar estado durante el
  // render», como el reset de página de Sessions). Cuando el Journey consume
  // y borra `?view=journey&month=…`, la pestaña se queda donde estaba; volver
  // a `/stats` a secas desde la barra superior (sin `tab`) devuelve a Overview.
  const tabParam = searchParams.get('tab');
  const viewParam = searchParams.get('view');
  const requestKey = `${tabParam ?? ''}|${viewParam ?? ''}`;
  const [seenRequest, setSeenRequest] = useState(requestKey);
  if (requestKey !== seenRequest) {
    const previousTab = seenRequest.split('|')[0];
    setSeenRequest(requestKey);
    const requested = tabFromParams(searchParams);
    if (requested) setTab(requested);
    else if (previousTab !== '' && tabParam === null && viewParam === null) setTab('overview');
  }

  const selectTab = (next: StatsTab): void => {
    setTab(next);
    const params = paramsWithTab(searchParams, next);
    const nextKey = `${params.get('tab') ?? ''}|${params.get('view') ?? ''}`;
    setSeenRequest(nextKey);
    setSearchParams(params, { replace: true });
  };

  // Cambiar de año no remonta Overview: las cifras ruedan desde lo que se veía
  // (Ticker from="previous") y el contenido se «re-sintoniza» con un CRT sutil
  // (solo brillo y opacidad, sin geometría: nada que mida cajas lo nota).
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tunedFilter = useRef(`${selectedYear}|${selectedDevice}`);
  useLayoutEffect(() => {
    const key = `${selectedYear}|${selectedDevice}`;
    if (tunedFilter.current === key) return undefined;
    tunedFilter.current = key;
    const element = contentRef.current;
    if (!element || tab !== 'overview') return undefined;
    const animation = playCrt(element, 'screen');
    return () => animation?.cancel();
  }, [selectedYear, selectedDevice, tab]);

  // Volver con «atrás» (desde la ficha de un juego) deja Stats donde estaba
  // (TRA-H3), como Library, el Plan y Sessions. Solo al volver: entrar por la
  // barra superior abre arriba. Una clave para todas las pestañas: la URL
  // guarda la pestaña, así que al volver se vuelve a la misma.
  const navigationType = useNavigationType();
  const [returning] = useState(() => navigationType === 'POP');
  // Desestructurado: pasar `scrollMemory.attachRef` a un ref= hace que el
  // compilador de React tome el objeto entero por una ref.
  const { attachRef: attachScroller, onScroll: rememberScroll } = useScrollMemory<HTMLDivElement>(
    STATS_SCROLL_KEY,
    { restore: returning },
  );

  // UN CAPÍTULO PEDIDO POR ENLACE (`?chapter=when-you-played`, desde la frase
  // de Sessions): Overview se abre en él en cuanto el capítulo está pintado.
  // Se busca unos fotogramas (los datos llegan después del primer pintado).
  const chapterParam = searchParams.get('chapter');
  useEffect(() => {
    if (!chapterParam || returning || !/^[a-z-]+$/.test(chapterParam)) return undefined;
    if (tab !== 'overview') return undefined;
    let frame = 0;
    let tries = 0;
    const seek = (): void => {
      const target = document.getElementById(`stats-${chapterParam}`);
      if (target) {
        target.scrollIntoView({ block: 'start' });
        return;
      }
      tries += 1;
      if (tries < 180) frame = requestAnimationFrame(seek);
    };
    frame = requestAnimationFrame(seek);
    return () => cancelAnimationFrame(frame);
  }, [chapterParam, returning, tab]);

  // Hueco de la cabecera fija donde el Journey pinta sus tres cifras.
  const [journeySlot, setJourneySlot] = useState<HTMLDivElement | null>(null);

  const { data: games = [], isSuccess: gamesLoaded } = useGames();
  // VAC-H5: sin un juego en la biblioteca, un vacío por pestaña con su primer paso.
  const nothingYet = gamesLoaded && games.length === 0;
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStats();
  const { data: spendEvents = [] } = useSpendEvents();
  const { data: stateEvents = [] } = useStateEvents();
  const { insights } = useStatsInsights();

  // El selector de año ofrece cualquier año con ACTIVIDAD de cualquier tipo:
  // sesiones, gastos, cambios de estado (un Beaten de 2019 registrado a mano
  // debe hacer aparecer 2019 aunque no haya sesiones medidas) y los años de
  // atribución de horas manuales (ver manualIterations en getGames.ts). Nunca
  // después del año de juego en curso (P3-H12: un Beaten tecleado en 2030 abría
  // la pestaña 2030 y el par de Compare), ni por una fecha que nadie dijo.
  const dayNow = useDayNow('play');
  const currentYear = latestStatsYear(new Date(dayNow));
  const years = useMemo(
    () =>
      statsYearsOf(
        { sessionYears: sessionStats.years, spendEvents, stateEvents, games },
        new Date(currentYear, 6, 1, 12),
      ),
    [sessionStats, spendEvents, stateEvents, games, currentYear],
  );
  // The pair chosen in Compare outlives a visit to another tab (P3-H12).
  const [comparePair, setComparePair] = useState<{ a: number; b: number } | null>(null);

  // El filtro Device solo existe con más de un dispositivo no `legacy` con
  // sesiones (lo importado de la 1.x vive en un dispositivo `legacy`).
  const filterableDevices = useMemo(
    () =>
      filterableDevicesOf(insights).map((device) => ({
        id: device.id,
        name: device.name,
        os: '',
        isThisDevice: device.isThisDevice,
      })),
    [insights],
  );
  const showDeviceFilter = filterableDevices.length > 1;
  const deviceId =
    showDeviceFilter && filterableDevices.some((device) => device.id === selectedDevice)
      ? selectedDevice
      : null;
  const deviceName = filterableDevices.find((device) => device.id === deviceId)?.name ?? null;

  if (selectedGameId !== null) {
    return (
      <GameStats
        gameId={selectedGameId}
        onOpenGame={() => navigate(`/games/${selectedGameId}`)}
        onClearFilter={() => navigate('/stats')}
        onSelectGame={(gameId) => navigate(`/stats?game=${gameId}`)}
      />
    );
  }

  const openGame = (gameId: GameId): void => {
    void navigate(`/games/${gameId}`);
  };

  return (
    <DrilldownProvider>
      <div
        ref={attachScroller}
        onScroll={rememberScroll}
        className={cn(
          'afterplay-stats-screen relative isolate h-full overflow-x-hidden overflow-y-auto bg-cabinet',
          'scroll-smooth scroll-pt-21 motion-reduce:scroll-auto',
        )}
      >
        {/* Cabecera fija (68 px): qué pestaña y qué filtros se están leyendo
            siguen a la vista al hacer scroll. */}
        <header
          className={cn(
            'afterplay-stats-topbar sticky top-0 z-20 flex h-17 items-center gap-6 border-b border-line max-[1279px]:gap-4',
            'bg-cabinet/92 px-8 backdrop-blur-md',
          )}
        >
          <h1 className="font-display text-[44px] leading-none font-bold text-bone">Stats</h1>
          <div
            ref={viewSwitchRef}
            role="group"
            aria-label="Stats views"
            className="afterplay-stats-view-switch relative flex flex-none overflow-hidden rounded-sm border border-line-strong"
          >
            {STATS_TABS.map((key, index) => {
              const Icon = TAB_ICONS[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  data-stats-tab={key}
                  onClick={() => selectTab(key)}
                  className={cn(
                    viewButtonClass(tab === key),
                    index > 0 && 'border-l border-line-strong',
                  )}
                >
                  <Icon size={15} aria-hidden className="max-[1279px]:hidden" />
                  {STATS_TAB_LABELS[key]}
                </button>
              );
            })}
            <SlidingIndicator
              containerRef={viewSwitchRef}
              activeKey={tab}
              selector='[aria-pressed="true"]'
              className="bottom-0 h-0.5 bg-phosphor shadow-glow-bar"
            />
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            {tab === 'overview' && (
              <>
                {showDeviceFilter && (
                  <DevicePicker
                    devices={filterableDevices}
                    selected={deviceId}
                    onChange={setSelectedDevice}
                  />
                )}
                <YearTabs
                  years={years}
                  value={selectedYear}
                  onChange={setSelectedYear}
                  maxTabs={narrow ? (showDeviceFilter ? 2 : 3) : showDeviceFilter ? 4 : 6}
                />
              </>
            )}
            {tab === 'you' && (
              <span className="afterplay-stats-scope text-small text-dust">Your whole history</span>
            )}
            {tab === 'journey' && (
              <div ref={setJourneySlot} className="flex items-baseline gap-7" />
            )}
          </div>
        </header>

        {/* key por pestaña: cambiar de pestaña remonta el árbol. El año NO
            forma parte de la clave (ver contentRef arriba). */}
        <div
          key={tab}
          ref={contentRef}
          data-stats-tab-panel={tab}
          className="relative mx-auto max-w-[1600px] px-8 pt-5 pb-16"
        >
          {nothingYet && <StatsEmpty tab={tab} />}
          {!nothingYet && tab === 'overview' && (
            <OverviewTab
              year={selectedYear}
              deviceId={deviceId}
              deviceName={deviceName}
              years={years}
              onOpenGame={openGame}
            />
          )}
          {!nothingYet && tab === 'you' && <YouTab onOpenGame={openGame} />}
          {!nothingYet && tab === 'compare' && (
            <CompareTab years={years} chosen={comparePair} onChoose={setComparePair} />
          )}
          {!nothingYet && tab === 'journey' && (
            <Journey onOpenGame={openGame} headerSlot={journeySlot} />
          )}
        </div>
      </div>
    </DrilldownProvider>
  );
};
