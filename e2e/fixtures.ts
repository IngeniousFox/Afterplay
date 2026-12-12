import { join } from 'node:path';
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test';
import { createSandbox, DISPLAY_ARGS, type Sandbox, type SandboxOptions } from './sandbox';
import type { GameId } from '../src/shared/entityIds';

// EL ARRANQUE DE LA APP PARA UN TEST E2E.
//
// Playwright lanza el binario de Electron con el main COMPILADO (out/main,
// lo que deja `npm run build`), no el de desarrollo: así se prueba lo mismo
// que se instala, sin depender de que haya un servidor de Vite levantado.
//
// La variable AFTERPLAY_E2E_USER_DATA es la llave de todo (ver
// src/main/lib/e2e.ts): trae la carpeta desechable Y enciende el modo test en
// la misma palanca, de modo que no existe forma de arrancar un test sin
// sandbox. Las credenciales que la app usará son las que el sandbox le dejó
// escritas en su credentials.json, salidas de .env.test y de ningún otro
// sitio (ver e2e/credentials.ts).
//
// Las dos de Turso se vacían ADEMÁS en el entorno del proceso hijo, por si la
// terminal que lanza los tests las tuviera puestas: la app las ignoraría
// igual (lee su credentials.json, no el entorno heredado), pero cuanto menos
// cerca esté una credencial de producción de un proceso que va a pulsar
// botones solo, mejor.
//
// El SPLASH obliga a buscar la ventana buena: la app abre primero una ventana
// de splash (una data: URL) y la de verdad (file://…/index.html) nace oculta
// y no se muestra hasta que hay contenido pintable — los tres relojes del
// arranque. Por eso no vale firstWindow(): hay que esperar a la que tiene la
// app dentro.

const MAIN_ENTRY = join(process.cwd(), 'out', 'main', 'index.js');
const WINDOW_TIMEOUT_MS = 60_000;

export type LaunchedApp = {
  app: ElectronApplication;
  window: Page;
  sandbox: Sandbox;
};

const isAppWindow = (page: Page): boolean => page.url().includes('index.html');

const waitForAppWindow = async (app: ElectronApplication): Promise<Page> => {
  const existing = app.windows().find(isAppWindow);
  if (existing) return existing;

  const deadline = Date.now() + WINDOW_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const page = await app.waitForEvent('window', { timeout: deadline - Date.now() });
    if (isAppWindow(page)) return page;
  }
  throw new Error('la ventana de la app no apareció (¿se quedó en el splash?)');
};

export const launchAfterplay = async (options: SandboxOptions = {}): Promise<LaunchedApp> => {
  const sandbox = await createSandbox(options);

  const app = await _electron.launch({
    args: [MAIN_ENTRY, ...DISPLAY_ARGS],
    cwd: process.cwd(),
    env: {
      ...process.env,
      AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
      DATABASE_URL: '',
      DATABASE_AUTH_TOKEN: '',
    },
  });

  const window = await waitForAppWindow(app);
  // La ventana nace oculta y se revela con el tercer reloj (el contenido
  // pintable). Esperar a que el shell exista es lo que evita que un test
  // empiece a buscar botones sobre un documento vacío.
  await window.waitForLoadState('domcontentloaded');
  // Sin pantalla (AFTERPLAY_E2E_OZONE=headless, ver DISPLAY_ARGS) nace diminuta.
  if (process.env.AFTERPLAY_E2E_OZONE === 'headless') {
    await window.setViewportSize({ width: 1440, height: 900 });
  }
  // Desde Fósforo la app arranca en Home (#/home), bajo la barra superior. Sin
  // claves de IGDB (un sandbox que las vacía a propósito) la primera vez va
  // sola a Settings › Integrations, a veces antes de que esto mire: también vale.
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
  await window.waitForFunction(
    () =>
      globalThis.location.hash === '#/home' ||
      globalThis.location.hash === '#/settings/integrations',
  );
  return { app, window, sandbox };
};

// NAVEGAR SIN ENCADENAR CLICS.
//
// La app usa createHashRouter (router.tsx), así que la ruta vive en
// location.hash y se puede poner directamente. Es MUCHO más robusto que
// pinchar las pestañas: un test de Stats no debería ponerse rojo porque
// alguien cambió la pestaña de Library, y llegar a la ficha de un juego a base de
// clics obliga a que la card esté visible (o sea, a pelearse con el
// content-visibility de la parrilla).
//
// Los clics de las pestañas SÍ hay que probarlos — pero en UN test que pruebe
// la barra, no en los treinta que solo quieren estar en otra pantalla.
export type Route =
  | '/home'
  | '/games'
  | '/plan'
  | '/plan?tab=upcoming'
  | '/sessions'
  | '/stats'
  | '/stats?tab=you'
  | '/stats?tab=compare'
  | '/stats?tab=journey'
  | `/stats?game=${GameId}`
  | `/games/${GameId}`
  | `/plan/${GameId}`;

export { gameIdOf } from './sandbox';

export const goTo = async (page: Page, route: Route): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, route);
  // El hash cambia sincrono pero React pinta después: esperar a que el
  // documento se asiente evita que el siguiente locator busque en la pantalla
  // anterior. waitForFunction y no un sleep: se espera al HECHO, no a un
  // número de milisegundos inventado.
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, route);
};

// EL CATÁLOGO SIN RED. La paleta de Ctrl K pregunta al catálogo (IGDB) en
// cuanto hay tres letras escritas y claves puestas, y el sandbox siempre lleva
// claves (las de .env.test o unas de mentira). Un test que escribe en la
// paleta sin probar el catálogo lo deja contestando vacío: nada sale a la red.
export const offlineCatalog = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('igdb:search');
    ipcMain.handle('igdb:search', () => []);
  });
};

// El test con la app ya arrancada y limpiada al terminar. Cada test estrena
// carpeta y base: nada de estado compartido entre ellos.
export const test = base.extend<{ afterplay: LaunchedApp }>({
  afterplay: async ({}, use) => {
    const launched = await launchAfterplay();
    try {
      await use(launched);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  },
});

export { expect } from '@playwright/test';
