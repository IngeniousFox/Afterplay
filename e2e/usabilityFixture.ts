import type { ElectronApplication } from '@playwright/test';
import type { SeedGame } from './sandbox';

// LA BIBLIOTECA DEL REPASO DE USABILIDAD (e2e/usability.spec.ts y sus
// capturas): títulos inventados, un juego con sesiones recientes (para abrirlo
// desde Sessions), planeados en la cola y dos fijados en Up next. El radar y
// el buscador del catálogo se contestan desde el main, sin red.

const hoursAgo = (hours: number): Date => new Date(Date.now() - hours * 3_600_000);

export const USABILITY_SEED: SeedGame[] = [
  {
    title: 'Usability Lantern',
    steamAppId: 9_100_001,
    releaseYear: 2024,
    playthroughs: [
      {
        label: 'Playthrough 1',
        platform: 'PC',
        origin: 'Purchased',
        format: 'digital',
        events: [{ type: 'started', at: hoursAgo(50), precision: 'datetime' }],
        sessions: [
          { at: hoursAgo(50), hours: 1.5 },
          { at: hoursAgo(26), hours: 2 },
        ],
      },
    ],
  },
  { title: 'Usability Harbour', planned: true, steamAppId: 9_100_002, releaseYear: 2023 },
  { title: 'Usability Orchard', planned: true, steamAppId: 9_100_003, releaseYear: 2022 },
  {
    title: 'Usability First Pick',
    planned: true,
    pinnedAt: hoursAgo(10),
    steamAppId: 9_100_004,
    releaseYear: 2021,
  },
  {
    title: 'Usability Second Pick',
    planned: true,
    pinnedAt: hoursAgo(5),
    steamAppId: 9_100_005,
    releaseYear: 2020,
  },
];

/** Un descubrimiento del radar, aún sin salir: vive en «On the horizon». */
export const RADAR_TITLE = 'Usability Sequel';

export const answerRadar = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }) => {
    const found = {
      id: 'radar-usability-1',
      igdbId: 991_001,
      title: 'Usability Sequel',
      coverUrl: null,
      collectionName: 'Usability',
      releaseDate: new Date(Date.now() + 40 * 86_400_000),
      releaseDatePrecision: 'day',
      releaseYear: new Date(Date.now() + 40 * 86_400_000).getFullYear(),
      discoveredAt: new Date(),
      dismissedAt: null,
    };
    ipcMain.removeHandler('radar:list');
    ipcMain.handle('radar:list', () => [found]);
    ipcMain.removeHandler('radar:dismiss');
    ipcMain.handle('radar:dismiss', () => undefined);
  });
};
