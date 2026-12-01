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
  {
    title: 'Usability Harbour',
    planned: true,
    steamAppId: 9_100_002,
    // El catálogo de la paleta lo conoce por otro nombre (PALETTE_CATALOG).
    igdbId: 991_330,
    releaseYear: 2023,
  },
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

/** Un descubrimiento del radar, aún sin salir: vive en «Not out yet». */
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

/** Lo que devuelve el buscador del catálogo: un juego inventado que nadie tiene. */
export const CATALOG_TITLE = 'Usability Candidate';

export const answerCatalog = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }, title) => {
    ipcMain.removeHandler('igdb:search');
    ipcMain.handle('igdb:search', () => [
      {
        igdbId: 991_050,
        title,
        coverUrl: null,
        releaseYear: 2025,
        platforms: ['PC (Microsoft Windows)'],
        genres: ['Adventure'],
        summary: 'A made-up game for the usability tests.',
      },
    ]);
    ipcMain.removeHandler('igdb:getById');
    ipcMain.handle('igdb:getById', () => null);
  }, CATALOG_TITLE);
};

/**
 * Apuntar un juego en el Plan, sin red: el alta de verdad pide sus datos a
 * IGDB y a Steam antes de guardar. Aquí el main apunta lo que el diálogo pidió
 * (la fuente) y contesta con un planeado ya sembrado, `standIn`, para que la
 * app siga su camino (cerrar y abrir la página del Plan).
 */
export const stubPlanCreation = async (
  app: ElectronApplication,
  standIn: string,
): Promise<void> => {
  await app.evaluate(({ ipcMain }, title) => {
    const handlers = (
      ipcMain as typeof ipcMain & {
        _invokeHandlers: Map<string, Parameters<typeof ipcMain.handle>[1]>;
      }
    )._invokeHandlers;
    const getPlanned = handlers.get('games:getPlanned');
    if (!getPlanned) throw new Error('Missing games:getPlanned handler.');
    const asked: unknown[] = [];
    const inputs: unknown[] = [];
    (globalThis as { usabilityPlanAsked?: unknown[] }).usabilityPlanAsked = asked;
    (globalThis as { usabilityPlanInputs?: unknown[] }).usabilityPlanInputs = inputs;
    ipcMain.removeHandler('games:createPlanned');
    ipcMain.handle('games:createPlanned', async (event, input: { source: unknown }) => {
      asked.push(input.source);
      inputs.push(input);
      const planned = (await getPlanned(event)) as { id: string; title: string }[];
      return planned.find((game) => game.title === title);
    });
  }, standIn);
};

/** Las fuentes que el alta pidió apuntar en el Plan (ver stubPlanCreation). */
export const planAsked = (app: ElectronApplication): Promise<unknown[]> =>
  app.evaluate(() => (globalThis as { usabilityPlanAsked?: unknown[] }).usabilityPlanAsked ?? []);

/** Lo que el alta pidió apuntar en el Plan, entero (ver stubPlanCreation). */
export const planInputs = (
  app: ElectronApplication,
): Promise<{ gameNotes: string | null; steamGridDbId: number | null }[]> =>
  app.evaluate(
    () =>
      ((globalThis as { usabilityPlanInputs?: unknown[] }).usabilityPlanInputs ?? []) as {
        gameNotes: string | null;
        steamGridDbId: number | null;
      }[],
  );

/** El capítulo de la saga que no tienes. */
export const SAGA_NEXT_TITLE = 'Usability Lantern II';

/**
 * Pone a un juego de la biblioteca en una saga de dos: él y un capítulo que no
 * tienes. Envuelve el handler real de la ficha (Electron no da otro acceso)
 * para añadirle su colección; el resto de la ficha sale de la base de verdad.
 */
export const giveSaga = async (app: ElectronApplication, gameId: string): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, { id, next }) => {
      const handlers = (
        ipcMain as typeof ipcMain & {
          _invokeHandlers: Map<string, Parameters<typeof ipcMain.handle>[1]>;
        }
      )._invokeHandlers;
      const original = handlers.get('games:getById');
      if (!original) throw new Error('Missing games:getById handler.');
      ipcMain.removeHandler('games:getById');
      ipcMain.handle('games:getById', async (event, ...args) => {
        const game = await original(event, ...args);
        if (!game || game.id !== id) return game;
        return { ...game, igdbId: 991_100, igdbCollections: [{ id: 77, name: 'Usability' }] };
      });
      ipcMain.removeHandler('igdb:collectionGames');
      ipcMain.handle('igdb:collectionGames', () => [
        {
          igdbId: 991_100,
          title: 'Usability Lantern',
          coverUrl: null,
          releaseYear: 2024,
          releaseDate: new Date(2024, 2, 1),
          releaseDatePrecision: 'day',
          collectionIds: [77],
          editions: [],
        },
        {
          igdbId: 991_101,
          title: next,
          coverUrl: null,
          releaseYear: 2026,
          releaseDate: new Date(2026, 4, 1),
          releaseDatePrecision: 'day',
          collectionIds: [77],
          editions: [],
        },
      ]);
    },
    { id: gameId, next: SAGA_NEXT_TITLE },
  );
};

/**
 * El catálogo de la paleta de Ctrl K, inventado. Contesta según lo escrito:
 * los juegos cuyo título lleva alguna de las palabras de tres letras o más.
 * «The Harbour Keeper» es, con otro nombre, el «Usability Harbour» del Plan.
 */
export const PALETTE_CATALOG: { igdbId: number; title: string; year: number; genres: string[] }[] =
  [
    {
      igdbId: 991_301,
      title: 'Quillmoor Odyssey',
      year: 2025,
      genres: ['Adventure', 'Puzzle', 'Strategy'],
    },
    {
      igdbId: 991_302,
      title: 'Quillmoor Odyssey: The Tidewater Chapters of the Long Night Archive',
      year: 2026,
      genres: ['Adventure'],
    },
    { igdbId: 991_303, title: 'Quillmoor Tactics', year: 2023, genres: ['Strategy'] },
    { igdbId: 991_304, title: 'Quillmoor Racing', year: 2021, genres: ['Racing', 'Sport'] },
    { igdbId: 991_305, title: 'Quillmoor Gardens', year: 2020, genres: ['Simulator'] },
    { igdbId: 991_306, title: 'Quillmoor Pocket', year: 2019, genres: ['Puzzle'] },
    { igdbId: 991_307, title: 'Quillmoor Remastered', year: 2027, genres: ['Adventure'] },
    { igdbId: 991_330, title: 'The Harbour Keeper', year: 2023, genres: ['Simulator'] },
    { igdbId: 991_331, title: 'Harbourlight', year: 2024, genres: ['Puzzle'] },
    { igdbId: 991_340, title: 'Beatbox Parade', year: 2022, genres: ['Music'] },
    { igdbId: 991_350, title: 'Usability Tales', year: 2025, genres: ['Adventure'] },
  ];

/**
 * Sustituye `igdb:search` por PALETTE_CATALOG, contestando según lo escrito,
 * y apunta cada pregunta (ver catalogCalls). `down`: el catálogo no contesta.
 * `delayMs`: tarda en contestar (para probar lo que llega tarde).
 */
export const answerPaletteCatalog = async (
  app: ElectronApplication,
  { down = false, delayMs = 0 }: { down?: boolean; delayMs?: number } = {},
): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, { entries, down: isDown, delayMs: delay }) => {
      const calls: string[] = [];
      (globalThis as { paletteCatalogCalls?: string[] }).paletteCatalogCalls = calls;
      ipcMain.removeHandler('igdb:search');
      ipcMain.handle('igdb:search', async (_event, query: string) => {
        calls.push(query);
        if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
        if (isDown) throw new Error('The made-up catalog is down.');
        const words = query
          .toLowerCase()
          .split(/\s+/)
          .filter((word) => word.length >= 3);
        return entries
          .filter((entry) => words.some((word) => entry.title.toLowerCase().includes(word)))
          .map((entry) => ({
            igdbId: entry.igdbId,
            title: entry.title,
            coverUrl: null,
            releaseYear: entry.year,
            platforms: ['PC (Microsoft Windows)'],
            genres: entry.genres,
            summary: null,
          }));
      });
      ipcMain.removeHandler('igdb:getById');
      ipcMain.handle('igdb:getById', () => null);
    },
    { entries: PALETTE_CATALOG, down, delayMs },
  );
};

/** Lo que la paleta preguntó al catálogo (ver answerPaletteCatalog). */
export const catalogCalls = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => (globalThis as { paletteCatalogCalls?: string[] }).paletteCatalogCalls ?? []);

/** La carpeta inventada del escaneo (capítulo 12, ALT-11 y ALT-18). */
export const SCANNED_FOLDER = 'C:\\Usability Games\\Saltmarsh Tales';
export const SCANNED_EXE = 'C:\\Usability Games\\Saltmarsh Tales\\Saltmarsh.exe';
/** El juego del catálogo con el que el escaneo empareja esa carpeta. */
export const SCANNED_MATCH_TITLE = 'Usability Saltmarsh';

/**
 * El escaneo de carpetas, sin disco: una carpeta vigilada y una subcarpeta ya
 * escaneada, emparejada con un juego inventado. `withExecutable: false` es la
 * carpeta en la que no se encontró ningún .exe.
 */
export const answerScan = async (
  app: ElectronApplication,
  { withExecutable = true }: { withExecutable?: boolean } = {},
): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, { folder, exe, title, hasExe }) => {
      const report = {
        candidates: [
          {
            folderName: 'Saltmarsh Tales',
            path: folder,
            root: 'Usability Games',
            sizeBytes: 9_216,
            executablePath: hasExe ? exe : null,
            executableCandidates: hasExe ? [exe] : [],
            matches: [
              {
                igdbId: 991_401,
                title,
                coverUrl: null,
                releaseYear: 2024,
                platforms: ['PC (Microsoft Windows)'],
                genres: ['Adventure'],
                summary: null,
              },
            ],
            alreadyInLibrary: false,
            linkedOnThisPc: false,
            plannedGameId: null,
            pending: false,
          },
        ],
        linkedGameIds: [],
        linkedTitles: [],
        scannedAt: new Date().toISOString(),
        unreadableRoots: [],
      };
      ipcMain.removeHandler('scan:getFolders');
      ipcMain.handle('scan:getFolders', () => ['C:\\Usability Games']);
      ipcMain.removeHandler('scan:cached');
      ipcMain.handle('scan:cached', () => report);
      ipcMain.removeHandler('scan:run');
      ipcMain.handle('scan:run', () => report);
    },
    {
      folder: SCANNED_FOLDER,
      exe: SCANNED_EXE,
      title: SCANNED_MATCH_TITLE,
      hasExe: withExecutable,
    },
  );
};

/**
 * Dar de alta en la biblioteca, sin red: el alta de verdad pide los datos del
 * juego a IGDB y a Steam antes de guardar. Aquí el main apunta lo que el
 * diálogo pidió guardar, tarda `delayMs` (para que un segundo clic llegue con
 * el primero en curso) y contesta con un juego ya sembrado, `standIn`.
 */
export const stubLibraryCreation = async (
  app: ElectronApplication,
  standIn: string,
  { delayMs = 0 }: { delayMs?: number } = {},
): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, { title, delay }) => {
      const handlers = (
        ipcMain as typeof ipcMain & {
          _invokeHandlers: Map<string, Parameters<typeof ipcMain.handle>[1]>;
        }
      )._invokeHandlers;
      const getAll = handlers.get('games:getAll');
      if (!getAll) throw new Error('Missing games:getAll handler.');
      const asked: unknown[] = [];
      (globalThis as { usabilityLibraryAsked?: unknown[] }).usabilityLibraryAsked = asked;
      ipcMain.removeHandler('games:createWithDetails');
      ipcMain.handle('games:createWithDetails', async (event, input: unknown) => {
        asked.push(input);
        if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
        const games = (await getAll(event)) as { id: string; title: string }[];
        return games.find((game) => game.title === title);
      });
    },
    { title: standIn, delay: delayMs },
  );
};

/** Lo que el alta pidió guardar en la biblioteca (ver stubLibraryCreation). */
export type LibraryAsk = {
  source: unknown;
  executablePath: string | null;
  installDirectory: string | null;
  installSizeBytes: number | null;
  gameNotes: string | null;
  moneySpent: number | null;
  hoursPlayed: number | null;
  steamGridDbId: number | null;
};

export const libraryAsked = (app: ElectronApplication): Promise<LibraryAsk[]> =>
  app.evaluate(
    () =>
      ((globalThis as { usabilityLibraryAsked?: unknown[] }).usabilityLibraryAsked ??
        []) as LibraryAsk[],
  );

/**
 * El buscador del catálogo vacío y la tienda de Steam caída (ALT-23): el alta
 * pregunta a Steam cuando IGDB no tiene nada, y aquí Steam no contesta.
 */
export const steamStoreDown = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('igdb:search');
    ipcMain.handle('igdb:search', () => []);
    ipcMain.removeHandler('igdb:searchSteam');
    ipcMain.handle('igdb:searchSteam', () => {
      throw new Error('The made-up Steam store is down.');
    });
  });
};

/** El picker de carpeta, sin diálogo nativo: contesta con esta carpeta y su tamaño. */
export const answerPickDirectory = async (
  app: ElectronApplication,
  picked: { path: string; sizeBytes: number },
): Promise<void> => {
  await app.evaluate(({ ipcMain }, result) => {
    ipcMain.removeHandler('dialog:pickDirectory');
    ipcMain.handle('dialog:pickDirectory', () => result);
  }, picked);
};

/** Las candidatas de carátula y fondo del juego del catálogo, sin red (ALT-30). */
export const answerCatalogImages = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('igdb:getById');
    ipcMain.handle('igdb:getById', () => ({
      covers: ['https://images.invalid/cover-1.jpg', 'https://images.invalid/cover-2.jpg'],
      heroes: ['https://images.invalid/hero-1.jpg'],
      screenshots: [],
    }));
    ipcMain.removeHandler('sgdb:getImages');
    ipcMain.handle('sgdb:getImages', () => ({
      grids: [{ url: 'https://images.invalid/grid-1.jpg' }],
      heroes: [],
    }));
  });
};
