import { app, BrowserWindow, dialog } from 'electron';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { handle } from './contractHandlers';
import { appCtx } from '../db/v2/appDb';
import {
  getDeviceSessionStats,
  getJourneyEntries,
  getJourneyTimeline,
  getSessionStats,
  getStatsInsights,
} from '../db/v2/queries/stats';
import { isE2E } from '../lib/e2e';

// Estadísticas agregadas en el main (AFTERPLAY-2.0.md §15.6, F-41): el
// renderer deja de recorrer todas las sesiones y recibe el resumen ya hecho.
export const registerStatsHandlers = (): void => {
  handle('stats:getSessionStats', async () => {
    return getSessionStats(appCtx());
  });

  // El mismo resumen con las sesiones de un dispositivo (filtro Device).
  handle('stats:getDeviceSessionStats', async (_event, deviceId: string) => {
    return getDeviceSessionStats(appCtx(), deviceId);
  });

  handle('stats:getJourney', async () => {
    return getJourneyEntries(appCtx());
  });

  handle('stats:getJourneyTimeline', async () => {
    return getJourneyTimeline(appCtx());
  });

  // J9, compartir un mes o un año: la tarjeta ya está pintada en la ventana,
  // así que se captura TAL CUAL la ve el usuario (capturePage). Reconstruir el
  // nodo en un canvas a mano perdería las portadas del protocolo propio de
  // imágenes y las fuentes locales, y no añade nada. La tarjeta no lleva
  // notas ni nada privado: solo portadas, titular y cifras.
  //
  // En e2e no hay diálogo nativo que pulsar: se guarda en <userData>/exports.
  handle('journey:exportPng', async (event, rect) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return null;
    const image = await window.webContents.capturePage({
      x: Math.max(0, Math.round(rect.x)),
      y: Math.max(0, Math.round(rect.y)),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
    const png = image.toPNG();
    const fileName = `${rect.name.replace(/[^\w\- ]+/g, '').trim() || 'afterplay'}.png`;
    if (isE2E()) {
      const dir = join(app.getPath('userData'), 'exports');
      mkdirSync(dir, { recursive: true });
      const target = join(dir, fileName);
      writeFileSync(target, png);
      return target;
    }
    const result = await dialog.showSaveDialog(window, {
      title: 'Save image',
      defaultPath: join(app.getPath('pictures'), fileName),
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    });
    if (result.canceled || !result.filePath) return null;
    writeFileSync(result.filePath, png);
    return result.filePath;
  });

  // Los hechos compartidos de las tarjetas de Stats (solo lectura).
  handle('stats:getInsights', async () => {
    return getStatsInsights(appCtx());
  });
};
