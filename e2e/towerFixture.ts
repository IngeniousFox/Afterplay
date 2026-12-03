import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import { openLocalDatabase } from '../src/main/db/v2/connection';
import { createQueryContext } from '../src/main/db/v2/queries/common/context';
import {
  seedCatalog,
  seedEmulator,
  seedSession,
  seedStateEvent,
  seedUnlock,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import { createSandbox, DISPLAY_ARGS, gameIdOf, type Sandbox, type SeedGame } from './sandbox';

// LA BIBLIOTECA DEL EDIFICIO DE SESIONES (e2e y capturas): juegos inventados,
// meses de sesiones de tarde y de noche relativas a hoy, una noche que pasa de
// medianoche, notas, logros con su minuto, un juego terminado, el recap de un
// mes, lo apuntado a mano (con día y con solo el mes), dos sesiones de
// emulador sin asignar y un juego jugado a temporadas durante años. Todo
// determinista: una semilla fija, nunca Math.random.

export const TOWER_GAMES = [
  'Night Ferry',
  'Paper Moons',
  'Lantern Quarry',
  'Saltmarsh Radio',
  'Copper Orchard',
  'Hollow Signal',
  'Tidewater Club',
  'Glass Harbour',
  'Ember Atlas',
  'Quiet Meridian',
  'Velvet Circuit',
  'Moth Parade',
] as const;
/** El juego de años: temporadas separadas por meses a oscuras. */
export const YEARS_GAME = 'Long Haul Express';
/** Un juego de una sola temporada corta, sin carátula. */
export const ONE_SPELL_GAME = 'Small Lighthouse';
/** Un juego con dos playthroughs. */
export const TWICE_GAME = 'Twice Told Tale';
/** Un juego sin una sola sesión. */
export const UNTOUCHED_GAME = 'Unopened Parcel';

/** El juego con horas apuntadas en Edit, cuántas y hace cuántos días acabó. */
export const HAND_GAME = 'Copper Orchard';
export const HAND_HOURS = 5;
export const HAND_DAYS_AGO = 10;

export type TowerLibrary = {
  sandbox: Sandbox;
  /** Las sesiones sembradas, para que los tests sepan dónde mirar. */
  midnight: { title: string; startedAt: Date; endedAt: Date };
};

const at = (now: Date, daysAgo: number, hour: number, minute = 0): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute, 0);

export const seedTowerLibrary = async (
  options: { history?: boolean } = {},
): Promise<TowerLibrary> => {
  const history = options.history ?? true;
  const now = new Date();
  const games: SeedGame[] = [...TOWER_GAMES, YEARS_GAME, ONE_SPELL_GAME, UNTOUCHED_GAME].map(
    (title) => ({
      title,
      releaseYear: 2021,
      playthroughs: [{ events: [{ type: 'started', at: at(now, 1200, 12), precision: 'day' }] }],
    }),
  );
  games.push({ title: 'Cartridge Shelf', isEmulated: true, steamAppId: null });
  // Un juego con dos playthroughs, cada uno con sus sesiones.
  games.push({
    title: TWICE_GAME,
    releaseYear: 2019,
    playthroughs: [
      {
        label: 'Playthrough 1',
        events: [
          { type: 'started', at: at(now, 300, 12), precision: 'day' },
          { type: 'completed', at: at(now, 280, 12), precision: 'day' },
        ],
        sessions: [300, 298, 297, 290, 284, 281].map((daysAgo, index) => ({
          at: at(now, daysAgo, 19 + (index % 3)),
          hours: 1 + (index % 4) * 0.5,
        })),
      },
      {
        label: 'Playthrough 2',
        events: [{ type: 'started', at: at(now, 20, 12), precision: 'day' }],
        sessions: [20, 19, 17, 8, 7].map((daysAgo, index) => ({
          at: at(now, daysAgo, 20 + (index % 2)),
          hours: 0.75 + index * 0.4,
        })),
      },
    ],
  });
  const sandbox = await createSandbox({ games });
  const midnight = {
    title: 'Night Ferry',
    startedAt: at(now, 2, 23, 10),
    endedAt: at(now, 1, 1, 40),
  };
  if (!history) return { sandbox, midnight };

  const { machineId } = JSON.parse(
    readFileSync(join(sandbox.userDataDir, 'machine-saves.json'), 'utf-8'),
  ) as { machineId: string };
  const local = openLocalDatabase({
    path: sandbox.dbPath,
    deviceId: machineId,
    migrationsFolder: join(process.cwd(), 'drizzle-v2'),
  });
  try {
    const ctx = createQueryContext(local);
    const sqlite = ctx.db.$client;
    const playthroughOf = (title: string): string =>
      (
        sqlite
          .prepare('SELECT id FROM playthroughs WHERE gameId = ? LIMIT 1')
          .get(gameIdOf(sandbox, title)) as { id: string }
      ).id;

    let state = 11;
    const rand = (): number => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    const sessions: { id: string; title: string; start: Date; minutes: number }[] = [];
    const add = (title: string, start: Date, minutes: number, extra: object = {}): string => {
      const id = seedSession(ctx, {
        playthroughId: playthroughOf(title),
        startedAt: start,
        endedAt: new Date(start.getTime() + minutes * 60_000),
        ...extra,
      });
      sessions.push({ id, title, start, minutes });
      return id;
    };

    // Cuatro meses y medio de tardes: un juego de la semana que manda y otros
    // que asoman; los fines de semana también por la mañana.
    for (let daysAgo = 135; daysAgo >= 3; daysAgo--) {
      if (rand() < 0.22) continue;
      const day = at(now, daysAgo, 12);
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      const focus = Math.floor(daysAgo / 16) % TOWER_GAMES.length;
      let hour = weekend ? 10 + rand() * 3 : 17 + rand() * 2.5;
      const count = 1 + Math.floor(rand() * (weekend ? 3.4 : 2.4));
      for (let index = 0; index < count && hour < 23.5; index++) {
        const pick =
          rand() < 0.62
            ? focus
            : Math.floor(rand() * Math.min(TOWER_GAMES.length, 6 + Math.floor(rand() * 6)));
        const title = TOWER_GAMES[pick] as string;
        const minutes = rand() < 0.08 ? 1 : 25 + Math.floor(rand() * (weekend ? 190 : 140));
        add(title, at(now, daysAgo, Math.floor(hour), Math.floor((hour % 1) * 60)), minutes);
        hour += minutes / 60 + 0.4 + rand() * 2.2;
      }
    }

    // Una noche que pasa de medianoche (se queda en el piso del día en que empezó).
    add(
      midnight.title,
      midnight.startedAt,
      (midnight.endedAt.getTime() - midnight.startedAt.getTime()) / 60_000,
    );
    // Hoy, una sentada corta por la tarde y un arranque de un minuto.
    add('Paper Moons', at(now, 0, 9, 10), 1);

    // Notas en algunas sesiones recientes (texto inventado).
    const notes = [
      'Left the ferry at the second pier. Need the brass key next.',
      'Finally mapped the quarry tunnels. Lamps upgraded.',
      'Radio tower fixed. Next: the marsh signal at night.',
      'Orchard harvest done in one sitting.',
    ];
    for (const [index, note] of notes.entries()) {
      const target = sessions.at(-3 - index * 3);
      if (target) sqlite.prepare('UPDATE sessions SET note = ? WHERE id = ?').run(note, target.id);
    }

    // Logros con su minuto, colgados de cuatro sesiones recientes.
    const catalogued = new Set<string>();
    for (const [index, target] of sessions.slice(-14, -6).entries()) {
      if (index % 2 === 1 || target.minutes < 30) continue;
      const gameId = gameIdOf(sandbox, target.title);
      if (!catalogued.has(gameId)) {
        seedCatalog(ctx, {
          gameId,
          items: [
            { apiName: 'TOWER_1', displayName: 'First lamp lit', globalPercent: 41 },
            { apiName: 'TOWER_2', displayName: 'Night shift', globalPercent: 7.5 },
            { apiName: 'TOWER_3', displayName: 'All the way down', globalPercent: 2.1 },
          ],
        });
        catalogued.add(gameId);
      }
      for (const [step, apiName] of ['TOWER_1', 'TOWER_2', 'TOWER_3'].entries()) {
        if (step > index / 2) break;
        seedUnlock(ctx, {
          gameId,
          apiName,
          sessionId: target.id,
          playthroughId: playthroughOf(target.title),
          unlockedAt: new Date(target.start.getTime() + (12 + step * 9) * 60_000),
        });
      }
    }

    // Un juego terminado hace unos días.
    const finishedTitle = 'Saltmarsh Radio';
    const last = sessions.findLast((entry) => entry.title === finishedTitle);
    if (last) {
      seedStateEvent(ctx, {
        playthroughId: playthroughOf(finishedTitle),
        type: 'completed',
        occurredAt: new Date(last.start.getFullYear(), last.start.getMonth(), last.start.getDate()),
        datePrecision: 'day',
      });
    }

    // Horas apuntadas en Edit («Hours played · outside the app»): viven en el
    // playthrough (`manualHours`), no son sesiones. Con un fin de día salen
    // como marca rayada en ese piso (SES-H12).
    sqlite
      .prepare('UPDATE playthroughs SET manualHours = ? WHERE id = ?')
      .run(HAND_HOURS, playthroughOf(HAND_GAME));
    seedStateEvent(ctx, {
      playthroughId: playthroughOf(HAND_GAME),
      type: 'completed',
      occurredAt: at(now, HAND_DAYS_AGO, 0),
      datePrecision: 'day',
    });

    // Lo apuntado a mano: un día sin hora y un mes entero en dos juegos.
    seedSession(ctx, {
      playthroughId: playthroughOf('Ember Atlas'),
      startedAt: at(now, 48, 0),
      endedAt: new Date(at(now, 48, 0).getTime() + 2.5 * 3600_000),
      datePrecision: 'day',
      source: 'legacy_manual',
    });
    const monthStart = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    for (const [title, hours] of [
      ['Quiet Meridian', 9],
      ['Velvet Circuit', 4],
    ] as const) {
      seedSession(ctx, {
        playthroughId: playthroughOf(title),
        startedAt: monthStart,
        endedAt: new Date(monthStart.getTime() + hours * 3600_000),
        datePrecision: 'month',
        source: 'legacy_manual',
      });
    }

    // El juego de años: temporadas de varios días separadas por meses a oscuras,
    // una de ellas más larga que un mes, y la última hace dos semanas.
    for (const [startDaysAgo, length] of [
      [1010, 12],
      [880, 16],
      [760, 42],
      [610, 11],
      [470, 20],
      [330, 9],
      [190, 13],
      [24, 12],
    ] as const) {
      for (let offset = 0; offset < length; offset++) {
        const daysAgo = startDaysAgo - offset;
        const day = at(now, daysAgo, 12);
        const weekend = day.getDay() === 0 || day.getDay() === 6;
        if (offset > 0 && offset < length - 1 && rand() < (weekend ? 0.08 : 0.3)) continue;
        let hour = weekend ? 11 + rand() * 2 : 18 + rand() * 2;
        const count = 1 + (rand() < 0.4 ? 1 : 0);
        for (let index = 0; index < count && hour < 23.5; index++) {
          const minutes = 35 + Math.floor(rand() * (weekend ? 160 : 110));
          add(YEARS_GAME, at(now, daysAgo, Math.floor(hour), Math.floor((hour % 1) * 60)), minutes);
          hour += minutes / 60 + 0.5 + rand() * 1.5;
        }
      }
    }

    // Una sola temporada corta, de un juego sin carátula.
    for (const daysAgo of [12, 11, 9]) {
      add(ONE_SPELL_GAME, at(now, daysAgo, 20, 15), 70 + daysAgo * 3);
    }

    // El recap del mes pasado: «Your <month> story is ready».
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const scopeKey = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;
    ctx.store.create('generated_memories', {
      id: `month:${scopeKey}`,
      scopeType: 'month',
      scopeKey,
      payload: {
        headline: 'Short evenings on the water and one long weekend in the quarry',
        narrative: 'Sample recap for the tower.',
        highlights: [],
        closingLine: 'Sample closing line.',
      },
      sourceHash: 'tower',
      model: 'tower',
      promptVersion: 1,
      createdAt: now,
    });

    // Dos sesiones de emulador sin asignar.
    const emulator = seedEmulator(ctx, { name: 'RetroArch' });
    const ago = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);
    seedSession(ctx, { emulatorId: emulator, startedAt: ago(26 * 60), endedAt: ago(26 * 60 - 65) });
    seedSession(ctx, { emulatorId: emulator, startedAt: ago(74 * 60), endedAt: ago(74 * 60 - 38) });
  } finally {
    local.close();
  }
  return { sandbox, midnight };
};

/** Arranca la app sobre una biblioteca ya sembrada y espera a la ventana de verdad. */
export const launchTower = async (
  sandbox: Sandbox,
): Promise<{ app: ElectronApplication; window: Page }> => {
  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js'), ...DISPLAY_ARGS],
    cwd: process.cwd(),
    env: {
      ...process.env,
      AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
      DATABASE_URL: '',
      DATABASE_AUTH_TOKEN: '',
    },
  });
  let window = app.windows().find((page) => page.url().includes('index.html'));
  while (!window) {
    const page = await app.waitForEvent('window', { timeout: 60_000 });
    if (page.url().includes('index.html')) window = page;
  }
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible())),
    )
    .toBe(true);
  return { app, window };
};

/** Cambia el tamaño de la ventana (con reintentos: recién revelada, ignora el primero). */
export const resizeTower = async (
  app: ElectronApplication,
  window: Page,
  width: number,
  height: number,
): Promise<void> => {
  for (let attempt = 0; attempt < 5; attempt++) {
    await app.evaluate(
      ({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (!w.isVisible()) continue;
          if (w.isMaximized()) w.unmaximize();
          w.setContentSize(size.width, size.height);
        }
      },
      { width, height },
    );
    const done = await window
      .waitForFunction((w) => globalThis.innerWidth === w, width, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (done) return;
  }
  throw new Error(`The window never reached ${width}px`);
};
