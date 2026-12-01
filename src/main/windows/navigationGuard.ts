import { is } from '@electron-toolkit/utils';
import { app, shell, type WebContents } from 'electron';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { schemeOf } from '../lib/externalUrl';
import { decideNavigation } from '../lib/navigationPolicy';

// NINGUNA VENTANA DE LA APP NAVEGA FUERA DE LA APP (BIB-H16).
//
// Se engancha a 'web-contents-created' y no ventana por ventana: así cubre la
// principal (también en modo TV, que es la misma), el overlay, el splash y el
// aviso de logros, y cualquier ventana que se añada mañana sin acordarse de
// esto. La decisión está en lib/navigationPolicy.ts.

// Lo único que puede cargarse dentro: el index.html del renderer (instalada y
// en los E2E, que lanzan out/) o el servidor de Vite (desarrollo).
const appUrls = (): string[] => {
  const urls = [pathToFileURL(join(__dirname, '../renderer/index.html')).href];
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (is.dev && devUrl) urls.push(devUrl);
  return urls;
};

const openOutside = (url: string, origin: string): void => {
  const decision = decideNavigation(url, []);
  if (decision === 'external') {
    void shell.openExternal(url);
    return;
  }
  console.warn(`[${origin}] enlace rechazado (${schemeOf(url)})`);
};

const guard = (contents: WebContents): void => {
  // Un enlace normal (o location.href) sobre la propia ventana.
  contents.on('will-navigate', (event, url) => {
    if (decideNavigation(url, appUrls()) === 'allow') return;
    event.preventDefault();
    openOutside(url, 'will-navigate');
  });

  // target="_blank" / window.open: nunca otra ventana de Electron; las
  // páginas web van al navegador del sistema.
  contents.setWindowOpenHandler((details) => {
    openOutside(details.url, 'window-open');
    return { action: 'deny' };
  });
};

export const installNavigationGuard = (): void => {
  app.on('web-contents-created', (_event, contents) => guard(contents));
};
