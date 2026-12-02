import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { GameId } from '../../../../shared/entityIds';
import { useCredentials } from '../../hooks/settings';
import { defaultDestination, gamePagePath, type AddDestination } from '../../lib/addGame';
import { recordNavigation, type Trail, type TrailLocation } from '../../lib/backLink';
import { createReturnFocus } from '../../lib/returnFocus';
import { isModalOpen, mayOpenPalette } from '../../lib/shellGate';
import { useMemoryArrivalToast } from '../../hooks/useMemoryArrivalToast';
import { useSessionClosedToast } from '../../hooks/useSessionClosedToast';
import { CrtReveal } from '../fx/CrtReveal';
import { useTiltRegion } from '../fx/tilt';
import {
  INITIAL_LIBRARY_VIEW,
  ShellContext,
  type AddGameOptions,
  type LibraryView,
  type ShellActions,
} from '../shell/shellContext';
import { TopBar } from '../shell/TopBar';
import { useQuickPlan } from '../shell/useQuickPlan';
import { NowPlayingCard } from './NowPlayingCard';
import { SkipToContent } from './SkipToContent';
import { settingsPath, type SettingsLocationState } from './SettingsSections';

// El alta de juegos pesa (buscador, escaneo, formulario) y solo se usa al
// pulsar Add game: se carga entonces, fuera del presupuesto de arranque.
const AddGameModal = lazy(() =>
  import('../library/AddGameModal').then((module) => ({ default: module.AddGameModal })),
);

// La paleta de Ctrl K, también aparte del arranque: su código se pide en
// cuanto se monta el armazón (un fichero local, llega al momento) y la paleta
// se pinta la primera vez que se abre. Si alguien pulsa Ctrl K y escribe antes
// de que llegue, lo tecleado se guarda y la paleta abre con ello escrito.
const loadPalette = (): Promise<typeof import('../shell/CommandPalette')> =>
  import('../shell/CommandPalette');
type PaletteComponent = (typeof import('../shell/CommandPalette'))['CommandPalette'];

// La visita única a Integrations sin claves (ver más abajo): una vez por carga
// de la página, no por montaje del armazón.
let keysCheckDone = false;

// EL ARMAZÓN DE ESCRITORIO (Fósforo). De arriba abajo: la barra superior de
// 56 px, la pantalla de la ruta (cada una dueña de su propio scroll) y la
// barra "Now playing" acoplada, que solo existe mientras hay algo en marcha.
//
// Antes eran tres columnas: rail, lista fija de juegos y pantalla. Lo que
// hacía la lista vive ahora en Library (búsqueda, filtros, recuento) y en la
// paleta de Ctrl K (saltar a un juego y, en Stats y Sessions, filtrar por
// uno). La TitleBar nativa sigue encima, fuera de este árbol (Afterplay.tsx).
export const RootLayout = (): React.JSX.Element => {
  // Aviso de cierre de juego. Aquí y no en Afterplay.tsx porque necesita
  // navigate (llevarte a la ficha), y eso solo existe dentro del router.
  useSessionClosedToast();
  // Aviso de "tu mes ya está contado" (AFTERPLAY-LOOP.md §3.3): mismo motivo,
  // navega al Journey.
  useMemoryArrivalToast();
  const navigate = useNavigate();
  // Cambiar de pantalla «re-enciende» el tubo: un destello de brillo de 240 ms
  // (CrtReveal "screen": sin geometría, nada mide cajas a medio escalar). Las
  // secciones de Ajustes y el ?game= de Stats son la misma pantalla.
  const location = useLocation();
  const { pathname } = location;
  const navigationType = useNavigationType();
  // De dónde se llegó a cada entrada del historial, para el «volver» de la
  // página de un juego (lib/backLink.ts). Se apunta durante el render, como el
  // resto de ajustes de estado de la app: así la página que se monta en esta
  // misma navegación ya lo lee.
  const here: TrailLocation = { key: location.key, pathname, search: location.search };
  const [trail, setTrail] = useState<{ trail: Trail; last: TrailLocation }>(() => ({
    trail: new Map([[location.key, null]]),
    last: here,
  }));
  // Por clave Y sitio: las entradas que nadie creó con navigate (una URL puesta
  // a mano en la barra del hash) comparten la clave «default».
  if (
    trail.last.key !== here.key ||
    trail.last.pathname !== here.pathname ||
    trail.last.search !== here.search
  ) {
    setTrail({
      trail: recordNavigation(trail.trail, trail.last, here, navigationType),
      last: here,
    });
  }
  // Talk y su cielo son una sola escena: entre ellos se inclina la cámara (TalkStage).
  const screenKey = pathname.startsWith('/settings')
    ? '/settings'
    : pathname.startsWith('/talk')
      ? '/talk'
      : pathname;
  // Un solo listener de ratón para inclinar TODAS las portadas (fx/TiltCover).
  const tiltRegion = useTiltRegion();
  // El <main> también es el destino de «Skip to content» (TRA-H7).
  const mainRef = useRef<HTMLElement | null>(null);
  const attachMain = useCallback(
    (element: HTMLElement | null) => {
      mainRef.current = element;
      // La limpieza del listener de inclinación, tal cual (ref con retorno).
      return tiltRegion(element);
    },
    [tiltRegion],
  );

  // A DÓNDE VUELVE EL FOCO al cerrar la paleta o el alta (TRA-H2): al control
  // que la abrió, o a lo que tenía el foco si se abrió con Ctrl K. Base UI lo
  // haría solo, pero apunta lo enfocado DESPUÉS del autoFocus del buscador de
  // cada diálogo y, al cerrar, intenta volver a ese buscador ya desmontado: el
  // foco caía al body. Se apunta aquí antes de abrir (lib/returnFocus).
  const [returnFocus] = useState(() => createReturnFocus<HTMLElement>());
  const rememberFocus = (): void =>
    returnFocus.remember(document.activeElement as HTMLElement | null);
  // El alta, en una ref aparte de su estado: la paleta decide al terminar de
  // cerrarse (tras su animación) si el foco es suyo o del alta que abrió; y el
  // alta, al cambiar de cuerpo sin cerrarse (elegir un planeado), no lo mueve.
  const addGameShown = useRef(false);
  const focusOnClose = (): HTMLElement | boolean =>
    addGameShown.current ? false : returnFocus.target();

  // El alta abierta, con su destino de serie (null: cerrada).
  const [addGame, setAddGame] = useState<
    (Omit<AddGameOptions, 'mode'> & { mode: AddDestination }) | null
  >(null);
  const addGameOpen = addGame !== null;
  const openAddGame = (options?: AddGameOptions): void => {
    rememberFocus();
    addGameShown.current = true;
    setAddGame({
      mode: defaultDestination(pathname, options?.mode),
      preselected: options?.preselected,
      initialQuery: options?.initialQuery,
    });
  };
  const closeAddGame = (): void => {
    addGameShown.current = false;
    setAddGame(null);
  };
  const [paletteOpen, setPaletteOpenState] = useState(false);
  const setPaletteOpen = (next: boolean): void => {
    if (next) rememberFocus();
    setPaletteOpenState(next);
  };
  const [Palette, setPalette] = useState<PaletteComponent | null>(null);
  useEffect(() => {
    let alive = true;
    void loadPalette().then((module) => {
      if (alive) setPalette(() => module.CommandPalette);
    });
    return () => {
      alive = false;
    };
  }, []);
  // Lo tecleado entre Ctrl K y la llegada de la paleta (ver loadPalette).
  const [typeAhead, setTypeAhead] = useState('');
  if (!paletteOpen && typeAhead !== '') setTypeAhead('');
  useEffect(() => {
    if (!paletteOpen || Palette) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.length === 1) {
        event.preventDefault();
        setTypeAhead((text) => text + event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        setTypeAhead((text) => text.slice(0, -1));
      } else if (event.key === 'Escape') {
        setPaletteOpenState(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [paletteOpen, Palette]);
  const [library, setLibrary] = useState<LibraryView>(INITIAL_LIBRARY_VIEW);

  const openSettings: ShellActions['openSettings'] = (options) => {
    const state: SettingsLocationState = options?.credentials
      ? { credentialsSpotlight: true }
      : null;
    navigate(settingsPath(options?.credentials ? 'integrations' : options?.section), { state });
  };

  // Primer arranque sin credenciales de IGDB (instalación virgen, sin .env que
  // importar): se va UNA vez a Ajustes → Integrations, con el grupo de IGDB
  // desplegado y el aviso de bienvenida. Sin ellas no hay búsqueda de juegos
  // y el porqué no es obvio. Navegar es un efecto, así que va en useEffect;
  // la marca de "ya mirado" evita repetirlo en la misma sesión. Vive en el
  // MÓDULO y no en un ref (SCK-H2): el armazón se desmonta al entrar en el modo
  // TV y se vuelve a montar al salir, y con un ref cada F11 de vuelta te
  // mandaba otra vez a Integrations en vez de a donde estabas.
  const { data: credentials } = useCredentials();
  useEffect(() => {
    if (credentials === undefined || keysCheckDone) return;
    keysCheckDone = true;
    if (!credentials.twitchClientId || !credentials.twitchClientSecret) {
      navigate(settingsPath('integrations'), {
        state: { credentialsSpotlight: true } satisfies SettingsLocationState,
      });
    }
  }, [credentials, navigate]);

  // Ctrl K (Cmd K en macOS) desde cualquier pantalla, también escribiendo en
  // un campo. Con otro diálogo abierto no se apila encima: ni el de Add game
  // ni una confirmación como «Delete game» (ARM-H12). Lo decide lib/shellGate.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      if (event.altKey || event.shiftKey) return;
      if (!mayOpenPalette({ addGameOpen, modalOpen: isModalOpen() })) return;
      event.preventDefault();
      returnFocus.remember(document.activeElement as HTMLElement | null);
      setPaletteOpenState(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addGameOpen, returnFocus]);

  const openGame = (id: GameId, where: AddDestination = 'library'): void => {
    navigate(gamePagePath(id, where));
  };
  const addToPlan = useQuickPlan(openGame);

  const shell: ShellActions = {
    openSettings,
    openAddGame,
    addToPlan,
    openPalette: () => setPaletteOpen(true),
    library,
    cameFrom: trail.trail.get(location.key) ?? null,
    updateLibrary: (patch) => setLibrary((current) => ({ ...current, ...patch })),
  };

  return (
    <ShellContext.Provider value={shell}>
      <div className="flex h-full flex-col bg-cabinet text-bone" data-testid="desktop-layout">
        <SkipToContent target={mainRef} />
        <TopBar
          onOpenSyncSettings={() => openSettings({ section: 'sync' })}
          onOpenPalette={() => setPaletteOpen(true)}
          onAddGame={() => openAddGame()}
        />
        <main ref={attachMain} className="relative min-h-0 flex-1">
          <CrtReveal variant="screen" replayKey={screenKey} className="h-full">
            <Outlet />
          </CrtReveal>
        </main>
        <NowPlayingCard />
      </div>

      {/* onCreated: el juego recién añadido queda abierto en su ficha. Y uno
          que ya tenías y buscaste sin acordarte te lleva a la suya en vez de
          dejarte darlo de alta dos veces. */}
      {addGame && (
        <Suspense fallback={null}>
          <AddGameModal
            open
            mode={addGame.mode}
            preselected={addGame.preselected}
            initialQuery={addGame.initialQuery}
            onOpenChange={(next) => {
              if (!next) closeAddGame();
            }}
            onCreated={openGame}
            onOpenExisting={openGame}
            finalFocus={focusOnClose}
          />
        </Suspense>
      )}

      {Palette && (
        <Palette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          finalFocus={focusOnClose}
          initialQuery={typeAhead}
          onAddGame={(initialQuery) => openAddGame({ initialQuery })}
        />
      )}
    </ShellContext.Provider>
  );
};
