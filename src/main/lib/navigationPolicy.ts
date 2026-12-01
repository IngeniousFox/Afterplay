// QUÉ HACER CUANDO UNA PÁGINA DE LA APP INTENTA IR A OTRA URL, sin Electron
// dentro para poder probarlo.
//
// Afterplay tiene ventanas sin barra de direcciones (la principal, el modo TV,
// el overlay, el splash y el aviso de logros): si un enlace navega una de
// ellas, la persona se queda en una web sin forma de volver (BIB-H16, un
// enlace de las notas). Por eso:
//   - 'allow'    la propia app (su index.html o el servidor de Vite en
//                desarrollo), que es lo único que puede cargarse dentro;
//   - 'external' una página web (http/https sin credenciales, ver
//                externalUrl.ts): al navegador del sistema;
//   - 'block'    todo lo demás (file:, javascript:, data:, esquemas de
//                protocolo…): ni dentro ni fuera.

import { isOpenableExternally } from './externalUrl';

export type NavigationDecision = 'allow' | 'external' | 'block';

// Compara sin hash ni query: la SPA enruta por hash (#/overlay, #/game/…), y
// recargar la misma página con otra ruta sigue siendo la app.
const withoutHashOrQuery = (url: URL): string => `${url.protocol}//${url.host}${url.pathname}`;

const isAppUrl = (target: URL, appUrls: readonly string[]): boolean =>
  appUrls.some((raw) => {
    let app: URL;
    try {
      app = new URL(raw);
    } catch {
      return false;
    }
    // En desarrollo la app es un servidor (http://localhost:5173): cualquier
    // ruta de ese origen es suya. Instalada es un fichero: solo ESE fichero.
    if (app.protocol === 'http:' || app.protocol === 'https:') {
      return target.origin === app.origin;
    }
    if (app.protocol === 'file:') {
      return (
        target.protocol === 'file:' &&
        withoutHashOrQuery(target).toLowerCase() === withoutHashOrQuery(app).toLowerCase()
      );
    }
    return false;
  });

export const decideNavigation = (
  targetUrl: string,
  appUrls: readonly string[],
): NavigationDecision => {
  let target: URL;
  try {
    target = new URL(targetUrl);
  } catch {
    return 'block';
  }
  if (isAppUrl(target, appUrls)) return 'allow';
  return isOpenableExternally(targetUrl) ? 'external' : 'block';
};
