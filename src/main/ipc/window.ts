import { app, BrowserWindow, systemPreferences } from 'electron';
import { handle, on } from './contractHandlers';
import { systemWantsReducedMotion } from '../lib/reducedMotion';

export const registerWindowHandlers = (): void => {
  // La versión instalada, para el pie de Ajustes — app.getVersion() lee
  // package.json (o el manifest del build empaquetado), así que nunca hay que
  // acordarse de mantener este número sincronizado a mano en ningún otro
  // sitio: sube solo con cada release (ver scripts/release.ts).
  handle('window:get-version', () => app.getVersion());

  // Si el sistema pide reducir movimiento (OVL-H6): lo que sabe Electron, no
  // solo lo que decida Chromium para la consulta de medios.
  handle('window:reduced-motion', () => {
    try {
      return systemWantsReducedMotion(systemPreferences.getAnimationSettings());
    } catch {
      return false;
    }
  });

  on('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  on('window:maximize', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    if (window.isMaximized()) {
      window.unmaximize();
    } else {
      window.maximize();
    }
  });

  on('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  // Estado de visibilidad REAL a demanda, para el arranque del renderer. Los
  // avisos de window:visible-change solo salen cuando algo CAMBIA — si la app
  // arranca directa a la bandeja (login item), la ventana nace oculta sin
  // pasar por ningún evento y el renderer se quedaría con su valor por
  // defecto ("visible") para siempre. Aquí no hay carrera de eventos: se
  // consulta en frío, con el estado ya asentado.
  handle('window:is-visible', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    return window !== null && window.isVisible() && !window.isMinimized();
  });
};
