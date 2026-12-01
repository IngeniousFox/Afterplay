import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import { createHashRouter, Navigate } from 'react-router-dom';
import { RootLayout } from './components/layout/RootLayout';
import { Home } from './screens/Home';
import { Library } from './screens/Library';
import { loadStatsRoute } from './lib/statsRoute';
import { ModeBridge } from './tv/ModeBridge';
import { NotFound, RouteError, ShellError } from './screens/RouteFallbacks';
import { BigPictureLayout, TvGameDetail, TvHome, TvJourney, TvLibrary } from './tv/LazyScreens';

// Todo el árbol de TV (BIG-PICTURE.md §3) en imports dinámicos, y no en el
// bundle principal: gamepad, sonido generativo, el sistema de foco a mando,
// el canvas de luciérnagas... ninguna de las miles de líneas de ese árbol
// sirve de nada mientras se usa la app en escritorio (el caso normal), y
// hasta ahora se descargaban y parseaban en CADA arranque igual. Con
// React.lazy, ese peso solo se paga la primera vez que se entra de verdad
// en el modo (F11 o el mando) — el Suspense de más abajo, con un fondo del
// mismo negro que BigPictureLayout, cubre el hueco mientras carga.
// Las definiciones viven en tv/LazyScreens para que Fast Refresh las trate
// como componentes, sin mezclarlas con el objeto router exportado aquí.

// AQUÍ NO HAY NADA DEL OVERLAY, y es a propósito. La ventana del HUD in-game
// (OVERLAY.md §8.1) carga esta misma SPA con #/overlay, pero NO pasa por este
// router: main.tsx mira el hash al evaluar el módulo y monta OverlayHud
// directamente, para no arrastrar a esa ventana el árbol de escritorio entero
// que este fichero importa de forma estática (RootLayout, Library, Stats...).
// Había aquí una ruta '/overlay' que era exactamente eso, y era INALCANZABLE:
// la rama de main.tsx corre antes que nada y no existe ni un navigate ni un
// Link que apunte a ella. Lo peligroso no era el peso muerto, era que las dos
// definiciones se habían separado —los arreglos de transparencia y de padding
// del shell solo viven en la de main.tsx—, así que quien viniera a "arreglar el
// overlay" tocando este fichero no cambiaría nada en la app.

// Un solo Suspense en la raíz del árbol de TV: aunque BigPictureLayout y la
// pantalla hija (TvHome, TvLibrary...) sean chunks distintos, React Router
// los resuelve en el mismo commit a través de sus Outlet anidados, y una
// suspensión en cualquiera de los dos burbujea hasta este límite — no hace
// falta un Suspense por pantalla. Inline y no un componente aparte: este
// fichero solo exporta `router` (no un componente), y react-refresh exige
// que un componente propio viva en su propio fichero para no perder el HMR.
// Una sola llamada a import() para las tres rutas del compañero (§15.10): en
// el arranque cuesta una lista de dependencias, no tres.
const talkScreens = (): Promise<typeof import('./screens/talkScreens')> =>
  import('./screens/talkScreens');

const tvFallback = (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070908]">
    <Loader2
      className="animate-spin motion-reduce:animate-none text-muted-foreground/60"
      size={28}
    />
  </div>
);

// HashRouter y no BrowserRouter: la app no se sirve por HTTP sino desde
// file://, y ahí un router de rutas normales pide al disco un fichero que no
// existe en cuanto navegas o recargas.
//
// Dos árboles hermanos bajo un puente común (ModeBridge, BIG-PICTURE.md §3):
//
//   · El de ESCRITORIO cuelga de RootLayout, que pinta la barra superior y
//     la barra "Now playing" acoplada abajo; navegar cambia lo de en medio.
//   · El de TV (/tv) cuelga de BigPictureLayout: pantalla completa, escala
//     10-foot, mando. RootLayout ni se monta ahí — fuera todo el chrome.
//
// ModeBridge es lo único montado SIEMPRE: escucha el estado de Big Picture
// del main y mueve el router de un árbol al otro (recordando la ruta de
// escritorio para la vuelta). La raíz redirige a /home ("Tonight"), la
// pantalla de entrada desde Fósforo. Library sigue en /games (la ficha cuelga
// de ahí, y los e2e la usan).
export const router = createHashRouter([
  {
    element: <ModeBridge />,
    // Si se rompe el armazón entero no queda barra que conservar (ARM-H2).
    errorElement: <ShellError />,
    children: [
      {
        path: '/',
        element: <RootLayout />,
        children: [
          {
            // Una ruta sin camino que envuelve todas las pantallas: un error de
            // pintado o una ruta inventada se pintan DENTRO del armazón, con la
            // barra superior y una salida (ARM-H2).
            errorElement: <RouteError />,
            children: [
              { index: true, element: <Navigate to="/home" replace /> },
              { path: 'home', element: <Home /> },
              {
                path: 'games',
                children: [
                  { index: true, element: <Library /> },
                  {
                    path: ':id',
                    lazy: () =>
                      import('./screens/GameDetailRoute').then((m) => ({
                        Component: m.GameDetailRoute,
                      })),
                  },
                ],
              },
              {
                path: 'plan',
                children: [
                  {
                    index: true,
                    lazy: () =>
                      import('./screens/PlanToPlay').then((m) => ({ Component: m.PlanToPlay })),
                  },
                  {
                    path: ':id',
                    lazy: () =>
                      import('./screens/PlanGameDetailRoute').then((m) => ({
                        Component: m.PlanGameDetailRoute,
                      })),
                  },
                ],
              },
              {
                path: 'sessions',
                lazy: () => import('./screens/Sessions').then((m) => ({ Component: m.Sessions })),
              },
              {
                path: 'stats',
                // The separate module is warmed after startup and reused on navigation.
                lazy: loadStatsRoute,
              },
              {
                // El compañero Talk (§15.10). Las pantallas se cargan aparte y
                // cada una vuelve a Home si Talk está apagado.
                path: 'talk',
                children: [
                  {
                    // Una sola ruta para /talk, /talk/<id> y el cielo (/talk/notebook):
                    // al mandar el primer mensaje de una charla nueva la pantalla no
                    // se vuelve a montar, y mirar el cielo es inclinar la cámara sobre
                    // la misma escena (TalkStage), sin desmontar la charla.
                    path: ':conversationId?',
                    lazy: () => talkScreens().then((m) => ({ Component: m.TalkStage })),
                  },
                ],
              },
              {
                // Ajustes es una página (Fósforo): /settings/<sección>. Sin
                // sección, General.
                path: 'settings',
                children: [
                  { index: true, element: <Navigate to="/settings/general" replace /> },
                  {
                    path: ':section',
                    lazy: () =>
                      import('./screens/Settings').then((m) => ({ Component: m.Settings })),
                  },
                ],
              },
              { path: '*', element: <NotFound /> },
            ],
          },
        ],
      },
      {
        path: '/tv',
        element: (
          <Suspense fallback={tvFallback}>
            <BigPictureLayout />
          </Suspense>
        ),
        children: [
          { index: true, element: <TvHome /> },
          { path: 'library', element: <TvLibrary /> },
          { path: 'game/:id', element: <TvGameDetail /> },
          { path: 'journey', element: <TvJourney /> },
        ],
      },
    ],
  },
]);
