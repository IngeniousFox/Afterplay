import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test, type Page } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { buildSplashHtml, SPLASH_SIZE } from '../../src/main/splash/splashHtml';
import {
  buildOverlayHtml,
  OVERLAY_HEIGHT,
  OVERLAY_WIDTH,
} from '../../src/main/steam/notifications/overlayHtml';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import {
  seedEmulator,
  seedSession,
  seedUnlock,
} from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { gameIdOf, goTo, launchAfterplay, offlineCatalog, type Route } from '../fixtures';
import { createSandbox, type SeedGame } from '../sandbox';

// CAPTURAS DEL REDISEÑO 2.0 (antes/después).
//
// No es un test: recorre las pantallas de escritorio sobre la biblioteca de
// prueba desechable (e2e/seed.ts) y guarda una imagen por pantalla en
// docs/redesign/screens/<SHOTS_SET>/. Nunca toca datos personales.
//
//   npm run build
//   $env:SHOTS_SET='after'; npx playwright test -c playwright.shots.config.ts

const SET = process.env.SHOTS_SET ?? 'before';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);
const MOTION_DIR = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');

// Fotogramas de movimiento sobre una página cualquiera (el overlay, el modo
// ambiente): las WAAPI nuevas nacen en pausa (`holdNew`), `freezeAt` lleva
// las de un solo disparo que siguen vivas a un instante (las ya acabadas no
// se rebobinan; los bucles se quedan donde estén) y `release` lo suelta todo.
const motionTools = (
  page: Page,
): {
  holdNew: () => Promise<void>;
  release: () => Promise<void>;
  frames: (
    name: string,
    times: number[],
    clip?: { x: number; y: number; width: number; height: number },
  ) => Promise<void>;
} => {
  const holdNew = (): Promise<void> =>
    page.evaluate(() => {
      const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
      proto.heldAnimate ??= proto.animate;
      const original = proto.heldAnimate;
      proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
        const animation = original.apply(this, args);
        animation.pause();
        return animation;
      };
    });
  const release = (): Promise<void> =>
    page.evaluate(() => {
      const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
      if (proto.heldAnimate) proto.animate = proto.heldAnimate;
      for (const animation of document.getAnimations()) animation.play();
    });
  const frames = async (
    name: string,
    times: number[],
    clip?: { x: number; y: number; width: number; height: number },
  ): Promise<void> => {
    mkdirSync(MOTION_DIR, { recursive: true });
    for (const time of times) {
      await page.evaluate((at) => {
        for (const animation of document.getAnimations()) {
          if (animation.playState === 'finished') continue;
          animation.pause();
          const timing = animation.effect?.getComputedTiming();
          if (timing && timing.iterations !== Infinity) animation.currentTime = at;
        }
      }, time);
      await page.waitForTimeout(80);
      await page.screenshot({
        path: join(MOTION_DIR, `${name}-${String(time).padStart(4, '0')}ms.png`),
        clip,
      });
    }
  };
  return { holdNew, release, frames };
};

// Arte de prueba: la biblioteca desechable no trae imágenes. Se pinta en un
// canvas del renderer (un degradado con anillos y, si se pide, un rótulo) y
// se deja en la caché de imágenes del sandbox con el nombre que el main
// espera para su URL (sha256 de la URL), así que nunca se descarga nada: la
// URL es de un dominio .invalid.
const paintArt = async (
  page: Page,
  title: string,
  width: number,
  height: number,
  colors: [string, string],
): Promise<Buffer> => {
  const base64 = await page.evaluate(
    async ({ title, width, height, colors }) => {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d')!;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, colors[0]);
      gradient.addColorStop(1, colors[1]);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      for (let r = 20; r < width; r += 18) {
        ctx.beginPath();
        ctx.arc(width / 2, height * 0.4, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,240,220,.92)';
      ctx.font = `bold ${Math.round(width / 9)}px Georgia, serif`;
      ctx.fillText(title, Math.round(width * 0.08), Math.round(height * 0.88));
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    },
    { title, width, height, colors },
  );
  return Buffer.from(base64, 'base64');
};

const seedArtFile = (
  userDataDir: string,
  kind: 'covers' | 'heroes',
  slug: string,
  image: Buffer,
): string => {
  const url = `https://images.example.invalid/shots/${kind}/${slug}.png`;
  const dir = join(userDataDir, kind);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${createHash('sha256').update(url).digest('hex')}.png`), image);
  return url;
};

test('capturas de escritorio', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) {
          w.setContentSize(1600, 1000);
          w.center();
        }
      }
    });
    const settle = async (): Promise<void> => {
      await window.waitForLoadState('domcontentloaded');
      await window.waitForTimeout(1500);
    };
    const shot = async (name: string): Promise<void> => {
      await settle();
      await window.screenshot({ path: join(OUT, `${name}.png`) });
    };

    const detailId = gameIdOf(sandbox, 'Strange Horticulture');
    const routes: [string, Route][] = [
      ['home', '/home'],
      ['library', '/games'],
      ['detail', `/games/${detailId}` as Route],
      ['plan', '/plan'],
      ['sessions', '/sessions'],
      ['stats', '/stats'],
      ['stats-game', `/stats?game=${detailId}` as Route],
    ];
    for (const [name, route] of routes) {
      await goTo(window, route);
      await shot(name);
    }

    // Diálogos: el alert dialog de borrar (components/ui/alert-dialog) y el
    // modal de editar notas (ModalShell), para ver Overlay, botones y foco.
    await goTo(window, `/games/${detailId}` as Route);
    const del = window.getByRole('button', { name: 'Delete game', exact: true });
    if (await del.isVisible().catch(() => false)) {
      await del.click();
      await shot('dialog-delete');
      await window.keyboard.press('Escape');
    }
    const cover = window.getByRole('button', { name: 'Change cover / hero', exact: true });
    if (await cover.isVisible().catch(() => false)) {
      await cover.click();
      await shot('dialog-modal');
      await window.keyboard.press('Escape');
    }

    // La paleta de Ctrl K, con resultados y sin ellos. Escribir también
    // pregunta al catálogo: aquí contesta vacío, sin red.
    await offlineCatalog(app);
    await goTo(window, '/home');
    await window.keyboard.press('Control+k');
    await shot('palette');
    await window.keyboard.type('zzqx');
    await shot('palette-empty');
    await window.keyboard.press('Escape');

    // Una sesión en marcha: Home, Library y la barra "Now playing" acoplada.
    const session = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      detailId,
    );
    await goTo(window, '/home');
    await shot('home-live');
    await goTo(window, '/games');
    await shot('library-live');
    if (session) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
    }

    // Ajustes: una página con sus nueve secciones (estados-ajustes-*.png). El
    // engranaje lleva a General; el resto, una captura por sección.
    await goTo(window, '/games');
    await window.getByRole('link', { name: 'Settings', exact: true }).click();
    await shot('settings');
    for (const section of [
      'general',
      'library',
      'emulators',
      'saves',
      'integrations',
      'sync',
      'achievements',
      'backups',
      'about',
    ]) {
      await goTo(window, `/settings/${section}` as Route);
      await shot(`settings-${section}`);
    }
    // Integrations con el aviso de bienvenida y IGDB abierto, como llega en el
    // primer arranque sin claves. La biblioteca de prueba sí tiene claves, así
    // que se simula la navegación del armazón: la misma ruta con el estado
    // { credentialsSpotlight } que pone RootLayout (formato del historial de
    // React Router: el estado propio va en `usr`).
    await goTo(window, '/home');
    await window.evaluate(() => {
      const state = { usr: { credentialsSpotlight: true }, key: 'shots', idx: 1 };
      globalThis.history.pushState(state, '', '#/settings/integrations');
      globalThis.dispatchEvent(new PopStateEvent('popstate', { state }));
    });
    await shot('settings-integrations-welcome');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// La ficha de juego (tanda 3): las cinco pestañas, la cabecera compacta al
// bajar, una sesión en marcha, la ficha del Plan y los modales (Add game en sus
// dos pasos, Edit game, Change cover y borrar), a 1600 x 1000 y a la ventana
// mínima.
test('capturas de la ficha y sus modales', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    const resize = async (width: number, height: number): Promise<void> => {
      await app.evaluate(
        ({ BrowserWindow }, size) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.setContentSize(size.width, size.height);
          }
        },
        { width, height },
      );
      await window.waitForFunction((w) => globalThis.innerWidth === w, width);
    };
    const shot = async (name: string): Promise<void> => {
      await window.waitForTimeout(1200);
      await window.screenshot({ path: join(OUT, `${name}.png`) });
    };
    // La ficha es una sola página: la franja de arriba salta a cada parte.
    const tab = async (name: string): Promise<void> => {
      await window.locator(`[data-detail-anchors] [data-anchor="${name.toLowerCase()}"]`).click();
    };
    // El contenedor que desplaza la ficha es el antepasado del h1 con scroll.
    const scrollDetail = async (top: number): Promise<void> => {
      await window.evaluate((y) => {
        let el = document.querySelector('h1')?.parentElement ?? null;
        while (el && getComputedStyle(el).overflowY !== 'auto') el = el.parentElement;
        el?.scrollTo({ top: y });
      }, top);
    };

    await resize(1600, 1000);
    const detailId = gameIdOf(sandbox, 'Strange Horticulture');
    await goTo(window, `/games/${detailId}` as Route);
    await shot('ficha-overview');
    await scrollDetail(520);
    await shot('ficha-overview-scroll');
    await scrollDetail(2000);
    await shot('ficha-overview-bottom');
    for (const name of ['Sessions', 'Achievements', 'Saves', 'Notes']) {
      await tab(name);
      await shot(`ficha-${name.toLowerCase()}`);
    }

    // Otro juego con dos playthroughs y sin carátula ni arte.
    await goTo(window, `/games/${gameIdOf(sandbox, "Assassin's Creed II")}` as Route);
    await shot('ficha-dos-playthroughs');
    await tab('Sessions');
    await shot('ficha-dos-playthroughs-sessions');

    // Una sesión en marcha: Stop en Live y el cronómetro.
    const session = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      detailId,
    );
    await goTo(window, `/games/${detailId}` as Route);
    await shot('ficha-live');
    await tab('Sessions');
    await shot('ficha-live-sessions');
    if (session) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
    }

    // La ficha del Plan.
    await goTo(window, `/plan/${gameIdOf(sandbox, 'Chrono Trigger')}` as Route);
    await shot('ficha-plan');
    await scrollDetail(520);
    await shot('ficha-plan-scroll');

    // Saves con el motor y la nube "listos": el estado lo inventa el main de
    // prueba (dos PCs que divergieron) para ver la pestaña y Restore save.
    await app.evaluate(({ ipcMain }, gameId) => {
      const now = Date.now();
      const at = (hours: number): Date => new Date(now - hours * 3_600_000);
      const tip = (
        id: string,
        deviceId: string,
        deviceName: string,
        isOwn: boolean,
        h: number,
      ): Record<string, unknown> => ({
        backupId: id,
        contentHash: `hash-${id}`,
        deviceId,
        deviceName,
        isOwn,
        createdAt: at(h),
      });
      const row = (
        id: string,
        h: number,
        machineName: string,
        differential: boolean,
      ): Record<string, unknown> => ({
        id,
        gameId,
        createdAt: at(h),
        backupName: `backup-${id}`,
        r2Key: `saves/${id}`,
        sizeBytes: 2_400_000 - Number(id.slice(1)) * 90_000,
        ludusaviName: 'Strange Horticulture',
        differential,
        parentBackupName: null,
        machineId: machineName,
        machineName,
        machineHome: '',
        locations: ['%LOCALAPPDATA%/Bad Viking/Strange Horticulture'],
        hasRegistry: false,
        contentHash: `hash-${id}`,
      });
      const living = tip('b1', 'device-living', 'Living room PC', false, 3);
      const desk = tip('b2', 'device-desk', 'Desk PC', true, 26);
      ipcMain.removeHandler('saves:getStatus');
      ipcMain.handle('saves:getStatus', () => ({
        binaryAvailable: true,
        r2Configured: true,
        ready: true,
      }));
      ipcMain.removeHandler('saves:getGameState');
      ipcMain.handle('saves:getGameState', () => ({
        ludusaviName: 'Strange Horticulture',
        detectionSource: 'auto',
        enabled: true,
        customPaths: ['D:/Backups/Horticulture extra'],
        local: {
          files: 3,
          bytes: 2_300_000,
          registryKeys: [],
          locations: ['%LOCALAPPDATA%/Bad Viking/Strange Horticulture'],
          steamIdInPath: true,
          change: 'different',
        },
        cloud: [
          row('b1', 3, 'Living room PC', false),
          row('b2', 26, 'Desk PC', true),
          row('b3', 50, 'Desk PC', false),
          row('b4', 98, 'Desk PC', true),
          row('b5', 190, 'Living room PC', false),
          row('b6', 240, 'Desk PC', false),
          row('b7', 300, 'Desk PC', false),
        ],
        restoreTarget: null,
        running: false,
        sync: {
          status: 'diverged',
          head: living,
          tips: [living, desk],
          localChanges: true,
          localVerified: true,
        },
      }));
      ipcMain.removeHandler('saves:restore');
      ipcMain.handle('saves:restore', () => ({
        files: [
          {
            target: '%LOCALAPPDATA%/Bad Viking/Strange Horticulture/save_0.dat',
            source: null,
            bytes: 1_200_000,
          },
          {
            target: '%LOCALAPPDATA%/Bad Viking/Strange Horticulture/save_1.dat',
            source: null,
            bytes: 900_000,
          },
          {
            target: '%LOCALAPPDATA%/Bad Viking/Strange Horticulture/settings.json',
            source: null,
            bytes: 4_000,
          },
        ],
        totalBytes: 2_104_000,
        warnings: [],
        removedFiles: [],
      }));
    }, detailId);
    // Recargar: el estado de Saves ya estaba en la caché del renderer.
    await window.reload();
    await window.waitForLoadState('domcontentloaded');
    await goTo(window, `/games/${detailId}` as Route);
    await tab('Saves');
    await shot('ficha-saves-estados');
    await window.getByRole('button', { name: 'Restore', exact: true }).first().click();
    await shot('modal-restaurar');
    await window.getByRole('button', { name: 'Show me what will happen' }).click();
    await shot('modal-restaurar-plan');
    await window.keyboard.press('Escape');

    // Modales de la ficha.
    await goTo(window, `/games/${detailId}` as Route);
    await window.getByRole('button', { name: 'Edit', exact: true }).click();
    await shot('modal-editar');
    await window.keyboard.press('Escape');
    await window.getByRole('button', { name: 'Change cover / hero' }).first().click();
    await shot('modal-caratula');
    await window.keyboard.press('Escape');
    await window.getByRole('button', { name: 'Delete game' }).first().click();
    await shot('modal-borrar');
    await window.keyboard.press('Escape');

    // Add game desde el armazón: buscar (con un resultado de prueba) y
    // escanear.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('igdb:search');
      ipcMain.handle('igdb:search', () => [
        {
          igdbId: 990001,
          title: 'Shots Candidate',
          coverUrl: null,
          releaseYear: 2025,
          platforms: ['PC (Microsoft Windows)', 'PlayStation 5'],
          genres: [],
          summary: null,
        },
        {
          igdbId: 990002,
          title: 'Shots Candidate II',
          coverUrl: null,
          releaseYear: 2027,
          platforms: ['PC (Microsoft Windows)'],
          genres: [],
          summary: null,
        },
      ]);
    });
    await window.getByRole('button', { name: 'Add game' }).first().click();
    await shot('modal-add');
    await window.getByPlaceholder(/Search a game/).fill('Shots');
    await shot('modal-add-buscar');
    const scan = window.getByRole('button', { name: /Scan/ }).first();
    if (await scan.isVisible().catch(() => false)) {
      await scan.click();
      await shot('modal-add-escanear');
    }
    await window.keyboard.press('Escape');

    // La ventana mínima.
    await resize(1000, 700);
    await goTo(window, `/games/${detailId}` as Route);
    await shot('ficha-min');
    await scrollDetail(420);
    await shot('ficha-min-scroll');
    await tab('Sessions');
    await shot('ficha-min-sessions');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// La biblioteca vacía del primer arranque (estados-vacio-biblioteca.png) y la
// ventana mínima de la app (1000 x 700, src/main/windows/mainWindow.ts).
test('capturas de biblioteca vacía y ventana mínima', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const empty = await launchAfterplay({ games: [] });
  try {
    await empty.app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await empty.window.waitForTimeout(1500);
    await empty.window.screenshot({ path: join(OUT, 'home-empty.png') });
    await goTo(empty.window, '/games');
    await empty.window.waitForTimeout(1500);
    await empty.window.screenshot({ path: join(OUT, 'library-empty.png') });
  } finally {
    await empty.app.close().catch(() => {});
    empty.sandbox.cleanup();
  }

  const small = await launchAfterplay();
  try {
    await small.app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1000, 700);
      }
    });
    for (const [name, route] of [
      ['home-min', '/home'],
      ['library-min', '/games'],
      ['settings-integrations-min', '/settings/integrations' as Route],
      ['settings-saves-min', '/settings/saves' as Route],
    ] as [string, Route][]) {
      await goTo(small.window, route);
      await small.window.waitForTimeout(1500);
      await small.window.screenshot({ path: join(OUT, `${name}.png`) });
    }
  } finally {
    await small.app.close().catch(() => {});
    small.sandbox.cleanup();
  }
});

// Tanda 4 (Plan y Sessions): la cola con Next up, Up next reordenable, las
// lentes y el horizonte; el historial por días con una sesión en marcha, el
// aviso de sesión cerrada sobre la barra Now playing y las dos pantallas en la
// ventana mínima. Biblioteca propia y desechable: planeados fijados y sin
// fijar, uno sin salir, y sesiones de los últimos días.
test('capturas de Plan y Sessions', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const daysAgo = (days: number, hour: number, minute = 0): Date => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(hour, minute, 0, 0);
    return date;
  };
  const planned = (
    title: string,
    hltbMain: number,
    addedDaysAgo: number,
    extra: Partial<SeedGame> = {},
  ): SeedGame => ({
    title,
    planned: true,
    releaseYear: 2019,
    hltb: { main: hltbMain },
    addedAt: daysAgo(addedDaysAgo, 12),
    playthroughs: [
      { events: [{ type: 'plan_to_play', at: daysAgo(addedDaysAgo, 12), precision: 'day' }] },
    ],
    ...extra,
  });
  const games: SeedGame[] = [
    planned('Shot Plan Metaphor', 70, 25, { pinnedAt: daysAgo(20, 10) }),
    planned('Shot Plan Pentiment', 20, 23, { pinnedAt: daysAgo(19, 10) }),
    planned('Shot Plan Animal Well', 6, 19, { pinnedAt: daysAgo(18, 10) }),
    planned('Shot Plan Lies of P', 30, 300),
    planned('Shot Plan Octopath Traveler II', 55, 120),
    planned('Shot Plan Sea of Stars', 18, 40),
    planned('Shot Plan Sequel', 25, 10, { releaseYear: 2027 }),
    {
      title: 'Shot Hollow Knight',
      releaseYear: 2017,
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(30, 20), precision: 'datetime' }],
          sessions: [
            { at: daysAgo(0, 13, 5), hours: 0.75 },
            { at: daysAgo(1, 15), hours: 1.4 },
            { at: daysAgo(6, 21, 15), hours: 1.55 },
            { at: daysAgo(20, 20), hours: 2 },
          ],
        },
      ],
    },
    {
      title: 'Shot Clair Obscur',
      releaseYear: 2025,
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(40, 20), precision: 'datetime' }],
          sessions: [
            { at: daysAgo(1, 21), hours: 2.15 },
            { at: daysAgo(1, 10, 30), hours: 1.85 },
            { at: daysAgo(2, 20), hours: 2.2 },
            { at: daysAgo(4, 21), hours: 2.5 },
            { at: daysAgo(5, 12), hours: 3, manual: true },
            { at: daysAgo(45, 19), hours: 1.2 },
          ],
        },
      ],
    },
  ];
  const { app, window, sandbox } = await launchAfterplay({ games });
  const resize = async (width: number, height: number): Promise<void> => {
    await app.evaluate(
      ({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(size.width, size.height);
        }
      },
      { width, height },
    );
    await window.waitForFunction((size) => globalThis.innerWidth === size, width);
  };
  const shot = async (name: string): Promise<void> => {
    await window.waitForTimeout(1200);
    await window.screenshot({ path: join(OUT, `${name}.png`) });
  };
  try {
    await resize(1600, 1000);
    await goTo(window, '/plan');
    await shot('t4-plan');
    await window.getByRole('button', { name: /Not out yet/ }).click();
    await window.mouse.wheel(0, 900);
    await shot('t4-plan-queue');

    // Reordenar con el teclado: foco en el asa del segundo y flecha arriba.
    await window.mouse.wheel(0, -3000);
    await window.getByRole('button', { name: /Reorder Shot Plan Pentiment/ }).focus();
    await window.keyboard.press('ArrowUp');
    await shot('t4-plan-keyboard');

    await goTo(window, '/sessions');
    await shot('t4-sessions');

    // Una sesión en marcha (fila en directo y barra Now playing) y, encima,
    // el aviso de una sesión que acaba de cerrarse.
    const liveId = gameIdOf(sandbox, 'Shot Hollow Knight');
    const closedId = gameIdOf(sandbox, 'Shot Clair Obscur');
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      liveId,
    );
    const ended = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      closedId,
    );
    if (ended) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), ended.id);
    }
    await goTo(window, '/sessions');
    await shot('t4-sessions-live');
    if (ended) {
      await app.evaluate(
        ({ BrowserWindow }, payload) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.webContents.send('sessions:closed', payload);
          }
        },
        {
          sessionId: ended.id,
          gameId: closedId,
          iterationId: ended.iterationId,
          endless: false,
          gameTitle: 'Shot Clair Obscur',
          coverUrl: null,
          heroUrl: null,
          durationSec: 2 * 3600 + 10 * 60,
          totalHours: 40.3,
          isLongest: true,
        },
      );
      await window.mouse.move(800, 300);
      await shot('t4-toast');
      await window.getByRole('button', { name: 'Add note', exact: true }).click();
      await window.keyboard.type('Past the flooded cliffs');
      await shot('t4-toast-note');
      await window.keyboard.press('Escape');
    }
    if (live) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), live.id);
    }

    await resize(1000, 700);
    await goTo(window, '/plan');
    await shot('t4-plan-min');
    await goTo(window, '/sessions');
    await shot('t4-sessions-min');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// La bandeja de sesiones pendientes y el modal de asignar (estados-pendientes
// y estados-asignar): se siembran un emulador y tres sesiones sin asignar
// (una en marcha) en la base desechable ANTES de arrancar la app, con los
// mismos `seed*` que usa el sandbox.
test('capturas de sesiones pendientes', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const sandbox = await createSandbox({
    games: [
      { title: 'Shot Super Metroid', isEmulated: true, steamAppId: null, releaseYear: 1994 },
      { title: 'Shot Metroid Dread', isEmulated: true, steamAppId: null, releaseYear: 2021 },
    ],
  });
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
    const retroArch = seedEmulator(ctx, { name: 'RetroArch' });
    const dolphin = seedEmulator(ctx, { name: 'Dolphin' });
    const ago = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);
    seedSession(ctx, { emulatorId: retroArch, startedAt: ago(21), endedAt: null });
    seedSession(ctx, { emulatorId: dolphin, startedAt: ago(26 * 60), endedAt: ago(26 * 60 - 65) });
    seedSession(ctx, {
      emulatorId: retroArch,
      startedAt: ago(48 * 60),
      endedAt: ago(48 * 60 - 38),
    });
  } finally {
    local.close();
  }

  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js')],
    cwd: process.cwd(),
    env: {
      ...process.env,
      AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
      DATABASE_URL: '',
      DATABASE_AUTH_TOKEN: '',
    },
  });
  try {
    let window = app.windows().find((page) => page.url().includes('index.html'));
    while (!window) {
      const page = await app.waitForEvent('window', { timeout: 60_000 });
      if (page.url().includes('index.html')) window = page;
    }
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await goTo(window, '/sessions');
    await window.waitForTimeout(1500);
    await window.screenshot({ path: join(OUT, 't4-pending.png') });

    // La bandeja de pendientes, arriba: cada una con su Assign y su Delete.
    const tray = window.getByRole('region', { name: 'Pending sessions' });
    await tray.getByRole('button', { name: 'Assign' }).nth(1).click();
    await window.keyboard.type('met');
    await window.keyboard.press('ArrowDown');
    await window.waitForTimeout(800);
    await window.screenshot({ path: join(OUT, 't4-assign.png') });
    await window.keyboard.press('Escape');

    // La que sigue en marcha no se borra: la siguiente, si.
    await tray.getByRole('button', { name: 'Delete pending session' }).nth(1).click();
    await window.waitForTimeout(800);
    await window.screenshot({ path: join(OUT, 't4-delete.png') });
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Stats (tanda 5): la página global entera por tramos de scroll, un año
// concreto, la ficha de un juego por tramos y el Journey.
test('capturas de Stats', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await window.emulateMedia({ reducedMotion: 'reduce' });
    const scrollShots = async (prefix: string, selector: string): Promise<void> => {
      const scroller = window.locator(selector).first();
      await scroller.waitFor();
      await window.waitForTimeout(1200);
      const { height, client } = await scroller.evaluate((el) => ({
        height: el.scrollHeight,
        client: el.clientHeight,
      }));
      const steps = Math.min(9, Math.ceil(height / (client * 0.85)));
      for (let index = 0; index < steps; index++) {
        await scroller.evaluate(
          (el, top) => el.scrollTo({ top, behavior: 'instant' as ScrollBehavior }),
          Math.round(index * client * 0.85),
        );
        await window.waitForTimeout(400);
        await window.screenshot({ path: join(OUT, `${prefix}-${index + 1}.png`) });
      }
    };

    await goTo(window, '/stats');
    await scrollShots('stats-all', '.afterplay-stats-screen');

    const year = window.getByRole('button', { name: '2026', exact: true }).first();
    if (await year.isVisible().catch(() => false)) {
      await year.click();
      await scrollShots('stats-year', '.afterplay-stats-screen');
    }

    for (const [prefix, title] of [
      ['stats-game', '007 First Light'],
      ['stats-game-runs', "Assassin's Creed II"],
    ]) {
      await goTo(window, `/stats?game=${gameIdOf(sandbox, title)}` as Route);
      await scrollShots(prefix, '.afterplay-game-stats-screen');
    }

    await goTo(window, '/stats');
    await window.getByRole('button', { name: 'Journey', exact: true }).click();
    await scrollShots('stats-journey', '.afterplay-stats-screen');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// La tarjeta Completed de Stats con una biblioteca de muchos juegos acabados
// (24 Beaten, con carátula y uno con banner): tiene que llenar el alto de su
// fila, la de la donut de edades, sin hueco debajo. A 1600 y a 1000 de ancho
// (la ventana mínima), más la segunda página y la fila de You vs HLTB, que
// con tantos juegos también se empareja con una vecina de otro alto.
test('capturas de Completed con muchos juegos', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const titles = [
    'Ember Tide',
    'The Long Quiet Between Stars and Other Stories',
    'Ashfall',
    'Lanternfish',
    'Kingdom of the Hollow Crown: Definitive Edition',
    'Rust Belt Racer',
    'Moonwell',
    'Paper Lighthouse',
    'Signal Lost',
    'A Short Walk Through the Neon Archive',
    'Glasswing',
    'Tidebreaker',
    'Copper Saints',
    'Northbound',
    'Velvet Engine',
    'Orchard of Clocks',
    'Saltmarsh',
    'Dust Choir Remastered',
    'Starling',
    'Vault Seven',
    'Hollow Harbor',
    'Cinder Path',
    'The Quiet Mechanic',
    'Brightwater',
  ];
  const day = 24 * 60 * 60 * 1000;
  const games: SeedGame[] = titles.map((title, index) => {
    const completedAt = new Date(Date.UTC(2026, 9, 28) - index * 23 * day);
    const startedAt = new Date(completedAt.getTime() - 12 * day);
    return {
      title,
      releaseYear: 1996 + ((index * 7) % 30),
      genres: [['Action', 'RPG', 'Adventure', 'Puzzle'][index % 4]],
      hltb: { main: 6 + ((index * 5) % 30) },
      playthroughs: [
        {
          events: [
            { type: 'started', at: startedAt, precision: 'day' },
            { type: 'completed', at: completedAt, precision: 'day' },
          ],
          sessions: [
            { at: new Date(startedAt.getTime() + day), hours: 3 + (index % 5) },
            { at: new Date(completedAt.getTime() - day), hours: 2 + ((index * 3) % 7) },
          ],
        },
      ],
    };
  });
  const { app, window, sandbox } = await launchAfterplay({ games });
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    const palette: [string, string][] = [
      ['#1d2a3a', '#0b0f16'],
      ['#3a1a1a', '#120708'],
      ['#1f3a22', '#0a140c'],
      ['#2a2f3a', '#090b10'],
      ['#3a2f1a', '#141008'],
      ['#2a1a3a', '#0d0714'],
    ];
    for (const [index, title] of titles.entries()) {
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const colors = palette[index % palette.length];
      const label = title.split(/[\s:]+/)[0];
      const patch: { coverUrl: string; heroUrl?: string } = {
        coverUrl: seedArtFile(
          sandbox.userDataDir,
          'covers',
          slug,
          await paintArt(window, label, 264, 374, colors),
        ),
      };
      if (index === 0) {
        patch.heroUrl = seedArtFile(
          sandbox.userDataDir,
          'heroes',
          slug,
          await paintArt(window, '', 960, 310, colors),
        );
      }
      await window.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
        id: gameIdOf(sandbox, title),
        patch,
      });
    }

    const shoot = async (width: number, height: number): Promise<void> => {
      await app.evaluate(
        ({ BrowserWindow }, size) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.setContentSize(size.width, size.height);
          }
        },
        { width, height },
      );
      await goTo(window, '/stats');
      const card = window.locator('.afterplay-completed-card');
      await card.waitFor();
      await window.waitForTimeout(800);
      await card.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `stats-completed-many-${width}.png`) });
      await window.getByRole('button', { name: 'Older completions' }).click();
      await window.mouse.move(4, 4);
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `stats-completed-many-${width}-page2.png`) });
      await window.getByRole('button', { name: 'Newer completions' }).click();
      await window.mouse.move(4, 4);
      await goTo(window, '/stats?tab=you');
      const pace = window.locator('.afterplay-hltb-card');
      await pace.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `stats-pace-many-${width}.png`) });
    };
    await shoot(1600, 1000);
    await shoot(1000, 700);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Tanda 9: el overlay in-game, el modo ambiente y la pantalla de migración
// (estados-overlay, estados-ambient y estados-migracion-*).
//   · Overlay: su ventana real solo existe con un juego vivo detectado por el
//     watcher, así que se abre una ventana de prueba con la MISMA SPA en
//     #/overlay y el mismo preload, con un degradado de fondo que hace de
//     juego, y se le manda 'overlay:state' como haría el main.
//   · Ambiente: se acorta la espera de Ajustes a 3 s sustituyendo su handler.
//   · Migración: el gancho e2e del main (cutoverE2eHook), como en
//     migration-screen.spec.ts.
test('capturas de overlay, ambiente y migración', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });

    // Carátulas y un hero de prueba: la biblioteca desechable no trae imágenes
    // y el modo ambiente solo enseña juegos con carátula. Se pintan en un
    // canvas del renderer y se dejan en la caché de imágenes del sandbox con
    // el nombre que el main espera para su URL (sha256 de la URL), así que
    // nunca se descarga nada: la URL es de un dominio .invalid.
    const art = (
      title: string,
      width: number,
      height: number,
      colors: [string, string],
    ): Promise<Buffer> => paintArt(window, title, width, height, colors);
    const seedArt = async (
      kind: 'covers' | 'heroes',
      slug: string,
      image: Buffer,
    ): Promise<string> => seedArtFile(sandbox.userDataDir, kind, slug, image);
    for (const [title, colors] of [
      ['007 First Light', ['#1d2a3a', '#0b0f16']],
      ['Halls of Torment', ['#3a1a1a', '#120708']],
      ['Terraria', ['#1f3a22', '#0a140c']],
      ['Alan Wake', ['#2a2f3a', '#090b10']],
    ] as [string, [string, string]][]) {
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const coverUrl = await seedArt('covers', slug, await art(title, 264, 374, colors));
      const patch: { coverUrl: string; heroUrl?: string } = { coverUrl };
      if (title === '007 First Light') {
        patch.heroUrl = await seedArt('heroes', slug, await art('', 960, 310, colors));
      }
      await window.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
        id: gameIdOf(sandbox, title),
        patch,
      });
    }

    // Modo ambiente: sin sesión en marcha y sin tocar el ratón.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('settings:getAmbientIdleMinutes');
      ipcMain.handle('settings:getAmbientIdleMinutes', () => 0.05);
    });
    await window.reload();
    await window.waitForLoadState('domcontentloaded');
    await goTo(window, '/games');
    await window.locator('[data-afterplay-ambient]').waitFor({ timeout: 30_000 });
    await window.waitForTimeout(5500);
    await window.screenshot({ path: join(OUT, 't9-ambient.png') });
    await window.waitForTimeout(4000);
    await window.screenshot({ path: join(OUT, 't9-ambient-later.png') });
    // El «cambio de canal» de la siguiente diapositiva (cada 26 s): estática,
    // glitch y el panel encendiéndose como un tubo, fotograma a fotograma.
    {
      const motion = motionTools(window);
      await window.waitForTimeout(14_500);
      await motion.holdNew();
      await window.waitForFunction(
        () => document.getAnimations().some((animation) => animation.playState === 'paused'),
        undefined,
        { timeout: 15_000 },
      );
      await motion.frames('ambient-channel', [0, 70, 140, 220, 320, 480, 760]);
      await motion.release();
    }
    await window.mouse.move(400, 400);
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('settings:getAmbientIdleMinutes');
      ipcMain.handle('settings:getAmbientIdleMinutes', () => 0);
    });
    await window.reload();
    await window.waitForLoadState('domcontentloaded');

    // Overlay: una sesión viva de un juego con logros, HLTB e historial.
    const liveId = gameIdOf(sandbox, '007 First Light');
    const session = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      liveId,
    );
    const hudUrl = `${window.url().split('#')[0]}#/overlay`;
    const opened = app.waitForEvent('window');
    const hudWindowId = await app.evaluate(
      ({ BrowserWindow }, { url, preload }) => {
        const hud = new BrowserWindow({
          width: 1600,
          height: 1000,
          frame: false,
          backgroundColor: '#1d1418',
          webPreferences: { preload, sandbox: false },
        });
        hud.setContentSize(1600, 1000);
        void hud.loadURL(url);
        return hud.id;
      },
      { url: hudUrl, preload: join(process.cwd(), 'out', 'preload', 'index.js') },
    );
    const hud = await opened;
    hud.on('console', (message) => {
      if (message.type() === 'error') console.log('[overlay]', message.text());
    });
    await hud.waitForLoadState('domcontentloaded');
    // La entrada del panel se fotografía: sus animaciones nacen en pausa.
    const hudMotion = motionTools(hud);
    await hudMotion.holdNew();
    // El "juego" de detrás: un degradado de escena oscura.
    await hud.evaluate(() => {
      document.documentElement.style.background =
        'radial-gradient(circle at 28% 30%, #6b3a46 0 6%, transparent 7%), linear-gradient(180deg, #2a1622 0%, #4a1f2c 45%, #12090d 72%, #070405 100%)';
    });
    const showHud = (): Promise<void> =>
      app.evaluate(({ BrowserWindow }, id) => {
        BrowserWindow.fromId(id)?.webContents.send('overlay:state', true);
      }, hudWindowId);
    // El aviso puede llegar antes de que React monte (el main real espera al
    // 'overlay:ready'): se repite hasta que el HUD aparece.
    const sessionTab = hud.getByRole('tab', { name: /^Session/ });
    for (let attempt = 0; attempt < 30 && !(await sessionTab.isVisible()); attempt++) {
      await showHud();
      await hud.waitForTimeout(500);
    }
    await sessionTab.waitFor();
    // El panel entrando: tubo que se abre desde la derecha con su destello.
    await hudMotion.frames('overlay-panel-in', [0, 60, 120, 200, 280, 420], {
      x: 1080,
      y: 20,
      width: 520,
      height: 960,
    });
    await hudMotion.release();
    await hud.waitForTimeout(1500);
    await hud.screenshot({ path: join(OUT, 't9-overlay.png') });
    await hud.keyboard.type('Past the second bridge. Find the keycard before the next boss');
    await hud.screenshot({ path: join(OUT, 't9-overlay-note.png') });
    await hud.getByRole('tab', { name: /^History/ }).click();
    await hud.waitForTimeout(1200);
    await hud.screenshot({ path: join(OUT, 't9-overlay-history.png') });
    await hud.getByRole('tab', { name: /^History/ }).focus();
    await hud.waitForTimeout(300);
    await hud.screenshot({ path: join(OUT, 't9-overlay-history-focus.png') });
    // Una pantalla pequeña (1280 x 720): el panel tiene que caber.
    await app.evaluate(({ BrowserWindow }, id) => {
      BrowserWindow.fromId(id)?.setContentSize(1280, 720);
    }, hudWindowId);
    await hud.waitForFunction(() => globalThis.innerWidth === 1280);
    await hud.getByRole('tab', { name: /^Session/ }).click();
    await hud.waitForTimeout(800);
    await hud.screenshot({ path: join(OUT, 't9-overlay-720.png') });
    await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.destroy(), hudWindowId);
    if (session) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
    }

    // Lo que pinta el main: el splash de arranque y el aviso de logro de Steam,
    // con su HTML de producción en una ventana de prueba.
    const iconPng = readFileSync(join(process.cwd(), 'resources', 'icon.png')).toString('base64');
    const mainPages: [string, string, { width: number; height: number }, string | null][] = [
      ['t9-splash', buildSplashHtml(`data:image/png;base64,${iconPng}`), SPLASH_SIZE, null],
      [
        't9-steam-toast',
        buildOverlayHtml(),
        { width: OVERLAY_WIDTH, height: OVERLAY_HEIGHT },
        `window.showAchievement(${JSON.stringify({
          token: 'shots',
          title: 'Licence to Kill',
          subtitle: 'Achievement unlocked',
          gameTitle: '007 First Light',
          iconDataUri: null,
          heroDataUri: null,
          accent: '#ffc266',
          rarity: 'Only 4.1% of players have this',
          durationMs: 20_000,
          rare: false,
        })})`,
      ],
    ];
    for (const [name, html, size, script] of mainPages) {
      const opened = app.waitForEvent('window');
      const pageId = await app.evaluate(
        ({ BrowserWindow }, { html, size }) => {
          const preview = new BrowserWindow({
            ...size,
            frame: false,
            backgroundColor: '#2a1622',
            webPreferences: { sandbox: true, backgroundThrottling: false },
          });
          preview.setContentSize(size.width, size.height);
          void preview.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
          return preview.id;
        },
        { html, size },
      );
      const page = await opened;
      await page.waitForLoadState('load');
      if (script) await page.evaluate(script);
      await page.waitForTimeout(1400);
      await page.screenshot({ path: join(OUT, `${name}.png`) });
      await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.destroy(), pageId);
    }

    // Migración: los pasos y las decisiones.
    type Hook = { force(state: unknown): void };
    const force = (state: unknown): Promise<void> =>
      app.evaluate((_electron, next) => {
        (globalThis as unknown as { __afterplayE2ECutover: Hook }).__afterplayE2ECutover.force(
          next,
        );
      }, state);
    const migrationShot = async (name: string, state: unknown): Promise<void> => {
      await force(state);
      await window.waitForTimeout(900);
      await window.screenshot({ path: join(OUT, `t9-migration-${name}.png`) });
    };
    await force({ kind: 'importing', phase: 'importing' });
    await window.reload();
    await window.getByTestId('migration-screen').waitFor();
    await migrationShot('copy', { kind: 'importing', phase: 'importing' });
    await migrationShot('pairing', {
      kind: 'needs-pairing',
      reason: 'first-pc',
      hubUrl: 'https://sync.example.org',
      error: null,
      canRetrySecret: true,
    });
    await window.getByLabel('One-time code').fill('7KQF 92MX');
    await window.waitForTimeout(300);
    await window.screenshot({ path: join(OUT, 't9-migration-pairing-filled.png') });
    await migrationShot('upload', {
      kind: 'seeding',
      rowsLeft: 229_000,
      rowsTotal: 641_000,
      problem: 'Connection dropped for a moment.',
    });
    await migrationShot('lagging', {
      kind: 'question-lagging',
      rechecking: false,
      devices: [
        {
          deviceId: 'd-living',
          deviceName: 'Living room PC',
          reason: 'stale',
          self: false,
          lastReportAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
          pendingChanges: 0,
        },
        {
          deviceId: 'd-self',
          deviceName: 'Study PC',
          reason: 'pending-changes',
          self: true,
          lastReportAt: Date.now(),
          pendingChanges: 12,
        },
      ],
    });
    await migrationShot('waiting-other', {
      kind: 'waiting-other',
      deviceName: 'Desk PC',
      since: Date.now() - 4 * 60_000,
    });
    await migrationShot('error', {
      kind: 'error',
      code: 'import-failed',
      message: "Couldn't copy your library.",
    });
    await migrationShot('finishing', { kind: 'finishing' });
    await force(null);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// El modo TV (tanda 8) a 1920 x 1080: Home, Library con el foco en una
// portada, el teclado en pantalla, la ficha y sus secciones, Journey, el menú
// Start y el panel de fin de sesión. Se entra como en e2e/stats-tv.spec.ts
// (por IPC, pantalla completa de verdad) y se fija el viewport a 1080p para
// que la escala 10-foot sea la de una tele, sea cual sea el monitor.
test('capturas del modo TV', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await window.getByText("Assassin's Creed II").first().waitFor({ state: 'visible' });
    await window.evaluate(() => globalThis.api.window.bigPicture.enter());
    await window.waitForFunction(() => globalThis.location.hash === '#/tv', undefined, {
      timeout: 20_000,
    });
    await window.setViewportSize({ width: 1920, height: 1080 });
    const tvGo = async (hash: string): Promise<void> => {
      await window.evaluate((target) => {
        globalThis.location.hash = target;
      }, hash);
      await window.waitForFunction((target) => globalThis.location.hash === target, hash);
    };
    const shot = async (name: string, wait = 1800): Promise<void> => {
      await window.waitForTimeout(wait);
      await window.screenshot({ path: join(OUT, `tv-${name}.png`) });
    };
    const press = async (key: string, times = 1): Promise<void> => {
      for (let index = 0; index < times; index++) {
        await window.keyboard.press(key);
        await window.waitForTimeout(140);
      }
    };

    // La cortina de entrada dura 1,65 s.
    await shot('home', 3200);
    await press('ArrowDown', 2);
    await press('ArrowRight');
    await shot('home-shelf');

    await tvGo('#/tv/library');
    await window.waitForTimeout(1000);
    await press('ArrowRight');
    await shot('library');
    await press('ArrowDown');
    await shot('library-row2');
    // En Library el teclado físico escribe en la búsqueda; el teclado en
    // pantalla se abre desde el chip de búsqueda, arriba a la derecha.
    await window.getByRole('button', { name: /^Search/ }).click();
    await shot('keyboard-empty', 900);
    await window.keyboard.type('al', { delay: 120 });
    await press('ArrowDown');
    await press('ArrowRight', 3);
    await shot('keyboard');
    await press('Escape');
    await press('Escape');

    const detailId = gameIdOf(sandbox, 'Strange Horticulture');
    await tvGo(`#/tv/game/${detailId}`);
    await shot('detail');
    for (const section of ['achievements', 'sessions', 'history', 'notes', 'saves']) {
      await press('e');
      await shot(`detail-${section}`, 1200);
    }
    // Una sección con el foco en una fila: Sessions, bajando desde arriba.
    await press('e', 3);
    await press('ArrowDown', 3);
    await shot('detail-sessions-focus', 900);

    await tvGo('#/tv/journey');
    await shot('journey', 2200);
    await press('e');
    await shot('journey-year', 1200);
    await press('e');
    await shot('journey-month', 1200);
    await press('ArrowRight');
    await shot('journey-month-focus', 900);

    await tvGo('#/tv');
    await window.waitForTimeout(1200);
    await press('m');
    await shot('menu', 900);
    await press('Escape');

    // El panel de fin de sesión, con el mismo evento que manda el main.
    await app.evaluate(
      ({ BrowserWindow }, payload) => {
        const main = BrowserWindow.getAllWindows().find((candidate) =>
          candidate.webContents.getURL().includes('index.html'),
        );
        main?.webContents.send('sessions:closed', payload);
      },
      {
        sessionId: 'shot-session',
        gameId: detailId,
        iterationId: 'shot-iteration',
        endless: false,
        gameTitle: 'Strange Horticulture',
        coverUrl: null,
        heroUrl: null,
        durationSec: 2 * 3600 + 40 * 60,
        totalHours: 40.8,
        isLongest: true,
      },
    );
    await shot('session-ended', 1200);
    await press('Escape');

    await window.emulateMedia({ reducedMotion: 'reduce' });
    await tvGo('#/tv/library');
    await window.waitForTimeout(1000);
    await press('ArrowRight');
    await shot('library-reduced-motion');
  } finally {
    await window.evaluate(() => globalThis.api.window.bigPicture.exit()).catch(() => {});
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// MOVIMIENTO DEL MODO TV («rock and roll», fase B): el power-on de la
// cortina al entrar, el foco saltando de fila con su estela de fósforo y el
// pase de página del Journey como cambio de canal. Fotogramas congelados a
// 1920 x 1080 en docs/redesign/screens/motion/ (no dependen de SHOTS_SET).
test('capturas de movimiento del modo TV', async () => {
  test.setTimeout(240_000);
  const MOTION = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');
  mkdirSync(MOTION, { recursive: true });
  const { window, sandbox, app } = await launchAfterplay();
  // Lleva a `ms` las animaciones de `selector` (o, sin él, las que nacieron
  // después de `mark`: lo que ya estaba asentado no se rebobina).
  const mark = (): Promise<void> =>
    window.evaluate(() => {
      (globalThis as { settledAnimations?: Set<Animation> }).settledAnimations = new Set(
        document.getAnimations(),
      );
    });
  const freezeAt = (ms: number, selector?: string): Promise<void> =>
    window.evaluate(
      ({ time, root }) => {
        const host = root ? document.querySelector(root) : null;
        const settled =
          (globalThis as { settledAnimations?: Set<Animation> }).settledAnimations ?? new Set();
        const list = host
          ? host.getAnimations({ subtree: true })
          : document.getAnimations().filter((animation) => !settled.has(animation));
        for (const animation of list) {
          animation.pause();
          animation.currentTime = time;
        }
      },
      { time: ms, root: selector ?? null },
    );
  const release = (): Promise<void> =>
    window.evaluate(() => {
      const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
      if (proto.heldAnimate) proto.animate = proto.heldAnimate;
      for (const animation of document.getAnimations()) animation.play();
    });
  // Las WAAPI nuevas (la estela) nacen en pausa hasta `release`.
  const holdNew = (): Promise<void> =>
    window.evaluate(() => {
      const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
      proto.heldAnimate ??= proto.animate;
      const original = proto.heldAnimate;
      proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
        const animation = original.apply(this, args);
        animation.pause();
        return animation;
      };
    });
  const shoot = async (name: string, ms: number, selector?: string): Promise<void> => {
    await freezeAt(ms, selector);
    await window.waitForTimeout(60);
    // JPEG: el grano de fósforo de toda la pantalla hace que un PNG de
    // 1080p pese ~1 MB; a calidad 85 se ve igual y pesa una cuarta parte.
    await window.screenshot({
      path: join(MOTION, `${name}-${String(ms).padStart(4, '0')}ms.jpg`),
      type: 'jpeg',
      quality: 85,
    });
  };
  const press = async (key: string): Promise<void> => {
    await window.keyboard.press(key);
    await window.waitForTimeout(140);
  };
  try {
    await window.getByText("Assassin's Creed II").first().waitFor({ state: 'visible' });

    // 1. El power-on al entrar: la cortina se congela en cuanto aparece (se
    //    retira al acabar su animación, así que espera quieta).
    await window.evaluate(() => globalThis.api.window.bigPicture.enter());
    await window.waitForFunction(
      () => {
        const curtain = document.querySelector('[data-tv-curtain="enter"]');
        if (!curtain) return false;
        for (const animation of curtain.getAnimations({ subtree: true })) animation.pause();
        return true;
      },
      undefined,
      { polling: 'raf', timeout: 20_000 },
    );
    await window.setViewportSize({ width: 1920, height: 1080 });
    for (const ms of [90, 200, 470, 760, 1100]) {
      await shoot('tv-power-on', ms, '[data-tv-curtain="enter"]');
    }
    await release();
    await window.locator('[data-tv-curtain]').waitFor({ state: 'detached', timeout: 10_000 });
    await window.waitForTimeout(1800);

    // 2. El foco baja del héroe a la primera estantería: muelle, halo y la
    //    estela de fósforo (el fantasma que se queda y el que viaja).
    await mark();
    await holdNew();
    await window.keyboard.press('ArrowDown');
    await window.waitForTimeout(120);
    for (const ms of [30, 90, 240]) await shoot('tv-focus-move', ms);
    await release();
    await window.waitForTimeout(1500);
    // Y la portada enfocada con su reflejo cruzándola.
    await mark();
    await press('ArrowRight');
    await window.waitForTimeout(400);
    await shoot('tv-focus-sheen', 650 + 4200 * 0.12);
    await release();

    // 3. Journey: pasar página es cambiar de canal.
    await window.evaluate(() => {
      globalThis.location.hash = '#/tv/journey';
    });
    await window.waitForTimeout(2400);
    await mark();
    await window.keyboard.press('e');
    await window.waitForFunction(() => document.querySelector('[data-tv-channel]') !== null);
    for (const ms of [0, 110, 260]) await shoot('tv-journey-channel', ms);
    await release();
  } finally {
    await window.evaluate(() => globalThis.api.window.bigPicture.exit()).catch(() => {});
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// MOVIMIENTO («rock and roll», components/fx). Las capturas son estáticas, así
// que aquí se congelan las animaciones a mitad de camino y se fotografían
// fotograma a fotograma: la paleta encendiéndose, el power-on de Now playing,
// la rejilla de Library entrando y una portada inclinada bajo el ratón. Van a
// docs/redesign/screens/motion/ (no dependen de SHOTS_SET).
test('capturas de movimiento', async () => {
  test.setTimeout(240_000);
  const MOTION = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');
  mkdirSync(MOTION, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await window.waitForTimeout(1500);

    // Las animaciones WAAPI nuevas (Stagger, CrtReveal) nacen en pausa, para
    // poder llevarlas al instante que se quiera; las CSS se pausan al
    // congelar. `release` las suelta todas.
    const holdNew = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        proto.heldAnimate ??= proto.animate;
        const original = proto.heldAnimate;
        proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
          const animation = original.apply(this, args);
          animation.pause();
          return animation;
        };
      });
    const freezeAt = (ms: number): Promise<void> =>
      window.evaluate((time) => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
      }, ms);
    const release = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        if (proto.heldAnimate) proto.animate = proto.heldAnimate;
        for (const animation of document.getAnimations()) animation.play();
      });
    const frames = async (
      name: string,
      times: number[],
      clip: { x: number; y: number; width: number; height: number },
    ): Promise<void> => {
      for (const time of times) {
        await freezeAt(time);
        await window.waitForTimeout(80);
        await window.screenshot({
          path: join(MOTION, `${name}-${String(time).padStart(4, '0')}ms.png`),
          clip,
        });
      }
      await release();
    };

    // 1. La paleta de Ctrl K: encendido de tubo (150 ms) y filas escalonadas.
    await goTo(window, '/home');
    await window.waitForTimeout(1200);
    await holdNew();
    await window.keyboard.press('Control+k');
    const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });
    await palette.waitFor();
    await frames('palette-open', [20, 60, 110, 180, 260, 420], {
      x: 440,
      y: 90,
      width: 720,
      height: 640,
    });
    await window.keyboard.press('Escape');
    await palette.waitFor({ state: 'detached' });
    await window.waitForTimeout(400);

    // 2. Now playing al arrancar una sesión: power-on (760 ms).
    const detailId = gameIdOf(sandbox, 'Strange Horticulture');
    const session = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      detailId,
    );
    await window.getByTestId('now-playing').waitFor();
    await frames('now-playing-power-on', [40, 150, 260, 420, 520, 640, 900], {
      x: 0,
      y: 880,
      width: 1600,
      height: 120,
    });
    // El héroe de Home con la sesión en marcha (haz, Ken Burns, cronómetro).
    await window.waitForTimeout(1200);
    await window.screenshot({ path: join(MOTION, 'home-hero-live.png') });

    // 3. Library: la rejilla entra con un pop escalonado.
    await holdNew();
    await goTo(window, '/games');
    await window.getByTestId('library-grid').waitFor();
    await frames('library-stagger', [60, 160, 280, 420], {
      x: 0,
      y: 56,
      width: 1600,
      height: 640,
    });

    // 4. Una portada inclinada bajo el ratón (arriba a la izquierda y luego
    // abajo a la derecha), con su reflejo.
    await window.waitForTimeout(600);
    const card = window.locator('[data-game-card] [data-tilt]').nth(2);
    const box = await card.boundingBox();
    if (box) {
      const clip = {
        x: Math.max(0, box.x - 40),
        y: Math.max(0, box.y - 40),
        width: box.width + 80,
        height: box.height + 80,
      };
      await window.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await window.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2, { steps: 6 });
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(MOTION, 'tilt-top-left.png'), clip });
      await window.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.85, {
        steps: 8,
      });
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(MOTION, 'tilt-bottom-right.png'), clip });
      await window.mouse.move(10, 500);
    }

    if (session) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// MOVIMIENTO DE LA FICHA («rock and roll», fase B): la cabecera al entrar (el
// título que se enciende la primera vez, el panel, Ken Burns), el cambio de
// pestaña (la raya que se desliza y el contenido que se enciende) y el
// medidor de HowLongToBeat rellenándose con su marcador cayendo. Misma
// técnica que el test de arriba: las animaciones nuevas nacen en pausa y se
// fotografían fotograma a fotograma. Las cifras que cuentan van por rAF y no
// se congelan: en estos fotogramas salen ya avanzadas.
test('capturas de movimiento de la ficha', async () => {
  test.setTimeout(240_000);
  const MOTION = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');
  mkdirSync(MOTION, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await window.waitForTimeout(1500);

    const holdNew = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        proto.heldAnimate ??= proto.animate;
        const original = proto.heldAnimate;
        proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
          const animation = original.apply(this, args);
          animation.pause();
          return animation;
        };
      });
    const freezeAt = (ms: number): Promise<void> =>
      window.evaluate((time) => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
      }, ms);
    const release = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        if (proto.heldAnimate) proto.animate = proto.heldAnimate;
        for (const animation of document.getAnimations()) animation.play();
      });
    const frames = async (
      name: string,
      times: number[],
      clip: { x: number; y: number; width: number; height: number },
    ): Promise<void> => {
      for (const time of times) {
        await freezeAt(time);
        await window.waitForTimeout(80);
        await window.screenshot({
          path: join(MOTION, `${name}-${String(time).padStart(4, '0')}ms.png`),
          clip,
        });
      }
      await release();
    };

    const detailId = gameIdOf(sandbox, 'Strange Horticulture');
    await goTo(window, '/home');
    await window.waitForTimeout(1200);

    // 1. La cabecera al abrir la ficha por primera vez en la sesión.
    await holdNew();
    await goTo(window, `/games/${detailId}` as Route);
    await window.locator('h1').first().waitFor();
    await frames('ficha-cabecera', [40, 160, 320, 520, 760, 1000], {
      x: 0,
      y: 56,
      width: 1600,
      height: 600,
    });
    await window.waitForTimeout(1500);

    // 2. El salto a una parte de la página (ya no hay pestañas).
    await holdNew();
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
    await frames('ficha-pestana', [30, 90, 160, 260, 420], {
      x: 0,
      y: 56,
      width: 1600,
      height: 620,
    });
    await window.waitForTimeout(800);

    // 3. HowLongToBeat: al volver arriba el medidor se rellena tramo a
    // tramo y el marcador cae con rebote.
    await holdNew();
    await window.evaluate(() =>
      document.querySelector('[data-detail-scroller]')?.scrollTo({ top: 0 }),
    );
    const hltb = window.getByText('How long to beat', { exact: true });
    await hltb.waitFor();
    await window.waitForTimeout(150);
    const card = hltb.locator('xpath=ancestor::div[contains(@class,"rounded-md")][1]');
    const box = await card.boundingBox();
    if (box) {
      await frames('ficha-hltb', [0, 180, 360, 560, 760, 900, 1040, 1240], {
        x: Math.max(0, box.x - 12),
        y: Math.max(0, box.y - 12),
        width: box.width + 24,
        height: box.height + 24,
      });
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// RENDIMIENTO con una biblioteca del tamaño de la real (331 juegos): cuántas
// animaciones siguen corriendo tras la entrada y cómo van los frames al hacer
// scroll por Library con el ratón encima de las portadas (tilt). No guarda
// imágenes: escribe las cifras en la salida del test.
test('rendimiento de Library con 331 juegos', async () => {
  test.setTimeout(240_000);
  const games: SeedGame[] = Array.from({ length: 331 }, (_, index) => ({
    title: `Benchmark Game ${String(index + 1).padStart(3, '0')}`,
  }));
  const { app, window, sandbox } = await launchAfterplay({ games });
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await goTo(window, '/games');
    await window.getByTestId('library-grid').waitFor();
    const entering = await window.evaluate(() => document.getAnimations().length);
    await window.waitForTimeout(1500);
    const settled = await window.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    );

    // Ratón encima de la rejilla mientras se desplaza: el tilt delegado entra
    // y sale de portadas en cada frame.
    await window.mouse.move(800, 500);
    const frames = await window.evaluate(async () => {
      const grid = document.querySelector('[data-testid="library-grid"]')!;
      let scroller = grid.parentElement;
      while (scroller && getComputedStyle(scroller).overflowY !== 'auto') {
        scroller = scroller.parentElement;
      }
      const deltas: number[] = [];
      let last = performance.now();
      const end = last + 3000;
      await new Promise<void>((resolve) => {
        const step = (now: number): void => {
          deltas.push(now - last);
          last = now;
          scroller!.scrollTop += 40;
          if (scroller!.scrollTop + scroller!.clientHeight >= scroller!.scrollHeight - 1) {
            scroller!.scrollTop = 0;
          }
          if (now < end) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      return deltas.slice(1);
    });
    const sorted = [...frames].sort((a, b) => a - b);
    const p = (q: number): number => sorted[Math.floor((sorted.length - 1) * q)];
    console.log(
      JSON.stringify({
        cards: games.length,
        animationsWhileEntering: entering,
        animationsRunningAfterEntry: settled,
        frames: frames.length,
        medianMs: p(0.5).toFixed(1),
        p95Ms: p(0.95).toFixed(1),
        over34ms: frames.filter((d) => d > 34).length,
      }),
    );
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// MOVIMIENTO de la fase B («rock and roll» en Plan, Sessions y Ajustes): el
// aviso de sesión cerrada encendiéndose (con récord), una fila de Up next
// cambiando de puesto con su estela y su destello, y el cambio de sección de
// Ajustes con la píldora deslizándose. Misma técnica que la prueba de arriba:
// las animaciones nuevas nacen en pausa y se fotografían a mitad de camino.
// Van a docs/redesign/screens/motion/.
test('capturas de movimiento de Plan, Sessions y Ajustes', async () => {
  test.setTimeout(240_000);
  const MOTION = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');
  mkdirSync(MOTION, { recursive: true });
  const daysAgo = (days: number, hour: number): Date => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const planned = (title: string, hltbMain: number, pinnedDaysAgo: number): SeedGame => ({
    title,
    planned: true,
    releaseYear: 2019,
    hltb: { main: hltbMain },
    addedAt: daysAgo(30, 12),
    pinnedAt: daysAgo(pinnedDaysAgo, 10),
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(30, 12), precision: 'day' }] }],
  });
  const { app, window, sandbox } = await launchAfterplay({
    games: [
      planned('Motion Plan Metaphor', 70, 20),
      planned('Motion Plan Pentiment', 20, 19),
      planned('Motion Plan Animal Well', 6, 18),
      planned('Motion Plan Sea of Stars', 18, 17),
      {
        title: 'Motion Clair Obscur',
        releaseYear: 2025,
        playthroughs: [
          {
            events: [{ type: 'started', at: daysAgo(40, 20), precision: 'datetime' }],
            sessions: [{ at: daysAgo(2, 20), hours: 1.5 }],
          },
        ],
      },
    ],
  });
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await window.waitForTimeout(1500);

    // Las animaciones WAAPI nuevas nacen en pausa; las CSS se pausan al
    // congelar. `freezeAt` lleva TODAS (WAAPI, CSS y transiciones) al mismo
    // instante, así que lo que arrancó un frame antes o después cuadra.
    const holdNew = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        proto.heldAnimate ??= proto.animate;
        const original = proto.heldAnimate;
        proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
          const animation = original.apply(this, args);
          animation.pause();
          return animation;
        };
      });
    const release = (): Promise<void> =>
      window.evaluate(() => {
        const proto = Element.prototype as Element & { heldAnimate?: Element['animate'] };
        if (proto.heldAnimate) proto.animate = proto.heldAnimate;
        for (const animation of document.getAnimations()) animation.play();
      });
    const frames = async (
      name: string,
      times: number[],
      clip: { x: number; y: number; width: number; height: number },
    ): Promise<void> => {
      for (const time of times) {
        await window.evaluate((at) => {
          for (const animation of document.getAnimations()) {
            animation.pause();
            animation.currentTime = at;
          }
        }, time);
        await window.waitForTimeout(80);
        await window.screenshot({
          path: join(MOTION, `${name}-${String(time).padStart(4, '0')}ms.png`),
          clip,
        });
      }
      await release();
    };

    // 1. Plan: el segundo de Up next sube al primer puesto con el teclado.
    await goTo(window, '/plan');
    await window.getByRole('region', { name: 'Up next', exact: true }).waitFor();
    await window.waitForTimeout(1500);
    const grip = window.getByRole('button', { name: /Reorder Motion Plan Pentiment/ });
    await grip.scrollIntoViewIfNeeded();
    const list = window.getByRole('region', { name: 'Up next', exact: true });
    const listBox = await list.boundingBox();
    await grip.focus();
    await holdNew();
    await window.keyboard.press('ArrowUp');
    await window.waitForTimeout(120);
    if (listBox) {
      await frames('plan-reorder', [0, 80, 160, 260, 380, 560, 800], {
        x: listBox.x - 20,
        y: Math.max(0, listBox.y - 20),
        width: listBox.width + 40,
        height: Math.min(listBox.height + 40, 1000 - Math.max(0, listBox.y - 20)),
      });
    }

    // 2. El aviso de sesión cerrada, con récord: power-on, la duración
    // contando y la banda del récord encendiéndose.
    const closedId = gameIdOf(sandbox, 'Motion Clair Obscur');
    const ended = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      closedId,
    );
    if (ended) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), ended.id);
      await goTo(window, '/sessions');
      await window.waitForTimeout(1200);
      await holdNew();
      await app.evaluate(
        ({ BrowserWindow }, payload) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.webContents.send('sessions:closed', payload);
          }
        },
        {
          sessionId: ended.id,
          gameId: closedId,
          iterationId: ended.iterationId,
          endless: false,
          gameTitle: 'Motion Clair Obscur',
          coverUrl: null,
          heroUrl: null,
          durationSec: 2 * 3600 + 10 * 60,
          totalHours: 40.3,
          isLongest: true,
        },
      );
      await window.locator('.afterplay-toast').waitFor();
      await window.mouse.move(400, 300);
      // El power-on (760 ms): punto, línea, pantalla, parpadeo y asiento; la
      // duración cuenta a la vez y el récord se enciende al final.
      await frames('toast-power-on', [0, 60, 140, 220, 320, 450, 600, 900], {
        x: 1000,
        y: 560,
        width: 600,
        height: 440,
      });
      await window.waitForTimeout(800);
      await window.screenshot({ path: join(MOTION, 'toast-settled.png') });
      await window.getByRole('button', { name: 'Dismiss', exact: true }).click();
    }

    // 3. Ajustes: de General a Sync, la píldora del índice se desliza y la
    // sección se enciende.
    await window.getByRole('link', { name: 'Settings', exact: true }).click();
    const settings = window.getByTestId('settings-page');
    await settings.getByRole('heading', { name: 'General' }).waitFor();
    await window.waitForTimeout(800);
    await holdNew();
    await settings.getByRole('link', { name: 'Sync', exact: true }).click();
    await settings.getByRole('heading', { name: 'Sync' }).waitFor();
    await window.waitForTimeout(60);
    await frames('settings-section', [0, 60, 120, 200, 300, 450], {
      x: 0,
      y: 40,
      width: 1200,
      height: 560,
    });
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// MOVIMIENTO DE STATS (fase B): el hero contando, una gráfica dibujándose y
// el heatmap encendiéndose, en docs/redesign/screens/motion/stats-*.
//   · El hero cuenta con requestAnimationFrame (Ticker), no con una animación
//     CSS: se fotografía en tiempo real, en ráfaga, mientras sube.
//   · Las gráficas son animaciones CSS en pausa hasta entrar en vista: se
//     llevan a la vista y se congelan fotograma a fotograma (el pause() de la
//     API manda sobre el animation-play-state del CSS).
test('capturas de movimiento de Stats', async () => {
  test.setTimeout(240_000);
  const MOTION = join(process.cwd(), 'docs', 'redesign', 'screens', 'motion');
  mkdirSync(MOTION, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1600, 1000);
      }
    });
    await window.waitForTimeout(1500);

    const freezeAt = (ms: number): Promise<void> =>
      window.evaluate((time) => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
      }, ms);
    const release = (): Promise<void> =>
      window.evaluate(() => {
        for (const animation of document.getAnimations()) animation.play();
      });
    const clipOf = async (
      selector: string,
      pad = 12,
    ): Promise<{ x: number; y: number; width: number; height: number }> => {
      const box = await window.locator(selector).first().boundingBox();
      if (!box) throw new Error(`sin caja para ${selector}`);
      return {
        x: Math.max(0, box.x - pad),
        y: Math.max(0, box.y - pad),
        width: Math.min(1600, box.width + pad * 2),
        height: box.height + pad * 2,
      };
    };
    // Lleva una tarjeta a la vista y congela sus animaciones en cada instante.
    const chartFrames = async (name: string, selector: string, times: number[]): Promise<void> => {
      await window
        .locator(selector)
        .first()
        .evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      // Un frame para que el IntersectionObserver marque data-inview.
      await window.waitForTimeout(60);
      await freezeAt(0);
      const clip = await clipOf(selector);
      for (const time of times) {
        await freezeAt(time);
        await window.waitForTimeout(80);
        await window.screenshot({
          path: join(MOTION, `${name}-${String(time).padStart(4, '0')}ms.png`),
          clip,
        });
      }
      await release();
    };

    // 1. El hero de Stats contando (ráfaga en tiempo real).
    await goTo(window, '/home');
    await window.waitForTimeout(600);
    await goTo(window, '/stats');
    await window.locator('.afterplay-stats-hero').waitFor();
    const heroClip = await clipOf('.afterplay-stats-hero', 0);
    for (let index = 1; index <= 5; index++) {
      await window.screenshot({
        path: join(MOTION, `stats-hero-count-${index}.png`),
        clip: heroClip,
      });
    }
    await window.waitForTimeout(1400);
    await window.screenshot({ path: join(MOTION, 'stats-hero-count-6-final.png'), clip: heroClip });

    // 2. Una gráfica dibujándose: las barras de horas por mes y el flujo del
    // backlog.
    await chartFrames(
      'stats-bars-grow',
      '.afterplay-session-length-card',
      [80, 220, 380, 560, 900],
    );
    await chartFrames('stats-age-spin', '.afterplay-age-card', [100, 300, 500, 700, 1000]);
    await chartFrames('stats-radar-expand', '.afterplay-genre-card', [120, 320, 520, 760, 1100]);

    // 3. El heatmap encendiéndose en diagonal con su barrido.
    const heatCard = '.afterplay-stat-card:has(.afterplay-heat-cell)';
    await chartFrames('stats-heatmap-on', heatCard, [60, 200, 340, 480, 640, 900]);

    // 4. La estantería por estados (sustituye al flujo del backlog), en You › Your history.
    await goTo(window, '/stats?tab=you');
    await chartFrames(
      'stats-flow-draw',
      '[data-insight="your-history.shelf"]',
      [120, 300, 520, 760, 1200],
    );
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Home, la estantería (Home 2.0): una biblioteca inventada que llena todos los
// sitios del mueble, sembrada en la base desechable ANTES de arrancar. Tres
// juegos en Playing (uno sin tocar hace meses, apagado), tres infinitos
// enchufados, una docena de partidas terminadas este año y unas cuarenta de
// años anteriores (la ciudad de la ventana), tres abandonados (que Home no
// enseña), una pila de ocho fijados (finos, gruesos, sin cronometrar y sin
// salir), paquetes en la puerta y dos encargados. El arte son SVG escritos en
// la caché de imágenes del sandbox con el nombre que el main espera para su URL
// (de un dominio .invalid): nada sale a la red. Capturas a 1600 x 1000 y a la
// mínima de 1000 x 700: Home, la ventana de cerca, la ficha de un edificio, una
// caja dada la vuelta y un arrastre a medias; a 2000 x 1090 (una ventana
// grande, con la ciudad crecida), Home y la ventana de cerca. La variante de
// pila alta fija seis juegos largos más (la pila sube por delante del
// alféizar y del agua) y trae unos 140 terminados (una ciudad llena): Home y
// la ventana de cerca a los tres tamaños. La variante de multitud trae unas
// 500 partidas terminadas repartidas a trompicones en trece años (uno vacío):
// Home y la ventana de cerca a los tres tamaños, y las cifras de la ciudad
// (nodos, consulta, pintado, tareas largas y fotogramas al recorrerla con el
// ratón) en la salida del test.
test('capturas de Home: la estantería', async () => {
  await shelfShots('normal');
});

test('capturas de Home: la estantería con la pila alta', async () => {
  await shelfShots('tall');
});

test('capturas de Home: la ciudad de 500 partidas', async () => {
  await shelfShots('crowd');
});

/** Las partidas terminadas por año, del anterior hacia atrás: la multitud (486 + 14 de este año). */
const CROWD_YEARS = [90, 60, 45, 70, 30, 5, 0, 40, 55, 25, 35, 20, 11];

const shelfShots = async (kind: 'normal' | 'tall' | 'crowd'): Promise<void> => {
  const tall = kind === 'tall';
  const crowd = kind === 'crowd';
  test.setTimeout(crowd ? 480_000 : 240_000);
  mkdirSync(OUT, { recursive: true });

  const now = new Date();
  const daysAgo = (days: number, hour = 20, minute = 0): Date =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, minute, 0);
  const yearStart = new Date(now.getFullYear(), 0, 1, 12).getTime();
  // El momento `i` de `n` repartidos entre el 1 de enero y ayer.
  const thisYear = (index: number, count: number): Date =>
    new Date(yearStart + ((now.getTime() - 86_400_000 - yearStart) * (index + 1)) / (count + 1));

  const finished: [string, number, number][] = [
    ['Glass Meridian', 16, 11],
    ['Pocket Comet', 3.5, 4],
    ['Rain Archive', 5.1, 6],
    ['Velvet Signal', 7.4, 8],
    ['Rain Archive II', 6.2, 5],
    ['Night Ferry', 10.5, 9],
    ['Iron Bloom Remastered', 48.3, 31],
    ['Small Hours', 4.6, 5],
    ['Cardboard Moon', 2.2, 3],
    ['Iron Bloom: Second Spring', 51, 33],
    ['North Relay', 18.7, 15],
    ['Echo Basin', 9.8, 10],
    ['Amber Static', 15.2, 12],
    ['Short Fuse', 0.9, 1],
  ];
  // Años anteriores, para la ciudad de la ventana: unos cuarenta terminados en
  // once años (los tres barrios), algunos emulados y otros con todos los logros.
  const Y = now.getFullYear();
  const firstWords = ['Old', 'Blue', 'Salt', 'Quiet', 'Long', 'Hollow', 'Paper', 'Ember', 'Glass'];
  const lastWords = ['Lighthouse', 'Quarry', 'Road', 'Engine', 'Summer', 'Garden', 'Orbit'];
  const earlier: [string, number, number, 'emu' | 'gold' | null][] = crowd
    ? // La multitud: año a año según CROWD_YEARS, con horas de verdad (muchas
      // de 1 a 15, unas cuantas de 40 a 90).
      CROWD_YEARS.flatMap((count, ago) =>
        Array.from({ length: count }, (_, nth) => {
          const index = CROWD_YEARS.slice(0, ago).reduce((sum, n) => sum + n, 0) + nth;
          const roll = (index * 7919) % 100;
          const hours =
            roll < 8
              ? 40 + ((index * 37) % 51)
              : roll < 20
                ? 16 + ((index * 13) % 22)
                : 1 + ((index * 29) % 145) / 10;
          return [
            `${firstWords[index % firstWords.length]} ${lastWords[(index * 5) % lastWords.length]} ${index + 1}`,
            Y - 1 - ago,
            Math.round(hours * 10) / 10,
            index % 6 === 2 ? 'emu' : index % 7 === 3 ? 'gold' : null,
          ] as [string, number, number, 'emu' | 'gold' | null];
        }),
      )
    : Array.from(
        // La variante alta trae además muchos más terminados (unos 140 en total).
        { length: tall ? 126 : 42 },
        (_, index) => {
          const title = `${firstWords[index % firstWords.length]} ${lastWords[(index * 5) % lastWords.length]}${['', ' II', ' III', ' IV', ' V', ' VI'][Math.floor(index / 21)] ?? ''}`;
          const year = Y - 1 - (index % 11);
          const hours = [3, 6, 9, 12, 2, 18, 26, 5, 40, 8, 14, 60, 4, 22][index % 14] as number;
          return [title, year, hours, index % 6 === 2 ? 'emu' : index % 7 === 3 ? 'gold' : null];
        },
      );
  const pinned: [string, number | null][] = [
    ['The Northern Line', 52],
    ['Clockwork Garden', 21],
    ['Two Winters', 3],
    ['A Small Frame', 1],
    ['Votive Lights', null],
    ['Nearer Shores', 7],
    ['Haunted Rooms', 12],
    ['Harbor Lamps Remastered', 9],
    // La pila alta: juegos largos fijados detrás.
    ...(tall
      ? ([
          ['Long Winter Road', 46],
          ['Atlas of Bells', 38],
          ['Moss Cathedral', 29],
          ['Lantern Keepers', 33],
          ['Paper Satellites', 24],
          ['Quiet Machines', 4],
        ] as [string, number | null][])
      : []),
  ];
  const door: [string, number, number | null][] = [
    ['Million Specks', 11, null],
    ['Lost Frequency', 19, 9],
    ['Hull Song', 24, null],
    ['Ghost Edge', 31, 17],
    ['Resonant Sky', 40, null],
  ];
  const onOrder: [string, number][] = [
    ['Rails to Nowhere', 30],
    ['Witchwood Fair', 58],
  ];

  const games: SeedGame[] = [
    {
      title: 'Lantern Bay',
      hltb: { main: 5 },
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(40), precision: 'datetime' }],
          sessions: [
            { at: daysAgo(30), hours: 0.6 },
            { at: daysAgo(16), hours: 0.9 },
          ],
        },
      ],
    },
    {
      title: 'Copper Canyon',
      hltb: { main: 12 },
      achievements: { total: 12, unlocked: 3 },
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(70), precision: 'datetime' }],
          sessions: [
            { at: daysAgo(60), hours: 5 },
            { at: daysAgo(30), hours: 6.5 },
            { at: daysAgo(13), hours: 5.5 },
          ],
        },
      ],
    },
    {
      title: 'Paper Kites',
      hltb: { main: 14 },
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(200), precision: 'datetime' }],
          manualHours: 4.75,
        },
      ],
    },
    ...[
      ['Orbit Orchard', 9, 3.4],
      ['Tide Market', 22, 11.6],
      ['Signal Farm', 33, 41.2],
    ].map(([title, days, hours]): SeedGame => ({
      title: title as string,
      endless: true,
      playthroughs: [
        {
          events: [{ type: 'resting', at: daysAgo(days as number), precision: 'day' }],
          sessions: [{ at: daysAgo(days as number), hours: hours as number }],
        },
      ],
    })),
    ...finished.map(([title, hours, hltb], index): SeedGame => ({
      title,
      hltb: { main: hltb },
      playthroughs: [
        {
          events: [
            {
              type: 'completed',
              at: thisYear(index, finished.length),
              precision: 'datetime',
            },
          ],
          manualHours: hours,
        },
      ],
    })),
    ...earlier.map(([title, year, hours, mark], index): SeedGame => ({
      title,
      hltb: { main: hours },
      ...(mark === 'gold' ? { achievements: { total: 10, unlocked: 10 } } : {}),
      playthroughs: [
        {
          platform: mark === 'emu' ? 'Emulated' : undefined,
          events: [{ type: 'completed', at: new Date(year, index % 12, 10), precision: 'day' }],
          manualHours: hours,
        },
      ],
    })),
    ...[
      ['Saltwater Choir', 30, 27.4, 38],
      ['Rust Belt Rider', 24, 21.9, 64],
      ['Kite Squadron', 18, 16.8, 101],
    ].map(([title, hltb, hours, days]): SeedGame => ({
      title: title as string,
      hltb: { main: hltb as number },
      playthroughs: [
        {
          events: [
            { type: 'started', at: daysAgo((days as number) + 60), precision: 'day' },
            { type: 'dropped', at: daysAgo(days as number), precision: 'datetime' },
          ],
          manualHours: hours as number,
        },
      ],
    })),
    ...pinned.map(([title, hltb], index): SeedGame => ({
      title,
      planned: true,
      pinnedAt: daysAgo(120 - index),
      hltb: { main: hltb },
      playthroughs: [
        { events: [{ type: 'plan_to_play', at: daysAgo(150), precision: 'datetime' }] },
      ],
    })),
    {
      title: 'Tiny Parcel',
      planned: true,
      pinnedAt: daysAgo(100),
      hltb: { main: 6 },
      releaseYear: now.getFullYear() + 1,
      playthroughs: [
        { events: [{ type: 'plan_to_play', at: daysAgo(150), precision: 'datetime' }] },
      ],
    },
    ...[...door, ...onOrder.map(([title, days]) => [title, -days, null] as const)].map(
      ([title, , hltb]): SeedGame => ({
        title,
        planned: true,
        hltb: { main: hltb },
        playthroughs: [
          { events: [{ type: 'plan_to_play', at: daysAgo(110), precision: 'datetime' }] },
        ],
      }),
    ),
  ];
  const sandbox = await createSandbox({
    games,
    afterSeed: (ctx, ids) => {
      // Las fechas de salida: la puerta (salió hace N días) y lo encargado (sale en N).
      for (const [title, days] of [
        ...door.map(([title, days]) => [title, days] as const),
        ...onOrder.map(([title, days]) => [title, -days] as const),
      ]) {
        const at = daysAgo(days, 12);
        ctx.store.patch('game_metadata', ids.get(title) as string, {
          releaseDate: at,
          releaseDatePrecision: 'day',
          releaseYear: at.getFullYear(),
        });
      }
    },
  });
  const { machineId } = JSON.parse(
    readFileSync(join(sandbox.userDataDir, 'machine-saves.json'), 'utf-8'),
  ) as { machineId: string };

  const svgArt = (title: string, width: number, height: number, hue: number): string =>
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 38%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 40% 12%)"/></linearGradient></defs>`,
      `<rect width="${width}" height="${height}" fill="url(#g)"/>`,
      ...Array.from(
        { length: 7 },
        (_, ring) =>
          `<circle cx="${width * 0.62}" cy="${height * 0.42}" r="${18 + ring * Math.min(width, height) * 0.08}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="2"/>`,
      ),
      `<path d="M${width * 0.18} ${height} L${width * 0.48} 0 L${width * 0.53} 0 L${width * 0.23} ${height} Z" fill="rgba(255,240,220,.35)"/>`,
      title
        ? `<text x="${width * 0.08}" y="${height * 0.18}" font-family="Impact, 'Arial Narrow', sans-serif" font-size="${Math.round(Math.min(width / 6, height / 5))}" fill="rgba(255,240,220,.92)">${title}</text>`
        : '',
      '</svg>',
    ].join('');
  const seedArt = (kind: 'covers' | 'heroes', slug: string, svg: string): string => {
    const url = `https://images.example.invalid/shots/${kind}/${slug}.svg`;
    const dir = join(sandbox.userDataDir, kind);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`), svg);
    return url;
  };
  const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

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

    // Sesiones medidas de los últimos meses: la tarde habitual y el ritmo por semana.
    for (let week = 2; week <= 13; week++) {
      const title = week % 2 === 0 ? 'Copper Canyon' : 'Tide Market';
      const startedAt = daysAgo(7 * week, 19, 30);
      seedSession(ctx, {
        playthroughId: playthroughOf(title),
        startedAt,
        endedAt: new Date(startedAt.getTime() + (90 + (week % 4) * 15) * 60_000),
      });
    }
    // La última tarde de Lantern Bay, con su nota.
    seedSession(ctx, {
      playthroughId: playthroughOf('Lantern Bay'),
      startedAt: daysAgo(12, 21),
      endedAt: daysAgo(12, 22, 33),
      note: 'Left off at the frozen lake. Next: the bell tower.',
    });

    // El último logro, con nombre.
    const ridgeId = gameIdOf(sandbox, 'Copper Canyon');
    const catalog = sqlite
      .prepare("SELECT id, items FROM achievement_catalogs WHERE gameId = ? AND source = 'steam'")
      .get(ridgeId) as { id: string; items: string };
    const items = (JSON.parse(catalog.items) as { apiName: string }[]).map((item) =>
      item.apiName === 'E2E_ACH_2' ? { ...item, displayName: 'Totaled' } : item,
    );
    sqlite
      .prepare('UPDATE achievement_catalogs SET items = ? WHERE id = ?')
      .run(JSON.stringify(items), catalog.id);
    seedUnlock(ctx, { gameId: ridgeId, apiName: 'E2E_ACH_2', unlockedAt: daysAgo(13, 22) });
  } finally {
    local.close();
  }

  // El arte: un tono distinto por juego.
  const titles = games.map((game) => game.title);
  const artUrls = titles.map((title, index) => {
    const slug = slugOf(title);
    const short = title.split(':')[0].split(' ').slice(0, 2).join(' ').toUpperCase();
    const hue = (index * 47) % 360;
    return {
      title,
      coverUrl: seedArt('covers', slug, svgArt(short, 264, 374, hue)),
      heroUrl: seedArt('heroes', slug, svgArt('', 1600, 700, hue)),
    };
  });

  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js')],
    cwd: process.cwd(),
    env: {
      ...process.env,
      AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
      DATABASE_URL: '',
      DATABASE_AUTH_TOKEN: '',
    },
  });
  try {
    let window = app.windows().find((page) => page.url().includes('index.html'));
    while (!window) {
      const page = await app.waitForEvent('window', { timeout: 60_000 });
      if (page.url().includes('index.html')) window = page;
    }
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    for (const { title, coverUrl, heroUrl } of artUrls) {
      await window.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
        id: gameIdOf(sandbox, title),
        patch: { coverUrl, heroUrl },
      });
    }
    // Las tareas largas desde el arranque en frío (la ciudad y sus carátulas
    // llegan por primera vez en esta carga) y cuándo se ve por primera vez la
    // ciudad.
    await window.addInitScript(() => {
      const w = globalThis as unknown as {
        __coldLT: number[];
        __liveAt: number | null;
      };
      w.__coldLT = [];
      w.__liveAt = null;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__coldLT.push(Math.round(entry.duration));
      }).observe({ type: 'longtask', buffered: true });
      const observer = new MutationObserver(() => {
        if (w.__liveAt === null && document.querySelector('[data-city] [data-building]')) {
          w.__liveAt = -1;
          requestAnimationFrame(() => (w.__liveAt = Math.round(performance.now())));
        }
      });
      document.addEventListener('DOMContentLoaded', () =>
        observer.observe(document.body, { childList: true, subtree: true }),
      );
    });
    type FirstSight = { liveAt: number | null; longTasks: number[] };
    const firstSight = async (): Promise<FirstSight> => {
      await window.locator('[data-city] [data-building]').first().waitFor({ state: 'attached' });
      await window.waitForTimeout(6000);
      return window.evaluate(() => {
        const w = globalThis as unknown as {
          __coldLT: number[];
          __liveAt: number | null;
        };
        return { liveAt: w.__liveAt, longTasks: w.__coldLT };
      });
    };
    await window.reload();
    await window.waitForLoadState('domcontentloaded');
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    // Sin la subida de la ciudad ni la estrella fugaz a medias en las capturas.
    await window.emulateMedia({ reducedMotion: 'reduce' });
    // En frío (la biblioteca es nueva).
    const cold = await firstSight();
    // Home con la ciudad ya en la ventana (llega aparte, con Home pintado).
    const home = async (): Promise<void> => {
      await goTo(window, '/games');
      await goTo(window, '/home');
      await window.locator('[data-shelf]').waitFor();
      await window.locator('[data-city]').waitFor();
      await window.waitForTimeout(1500);
    };

    const plan: [string, number, number][] = [
      ['2000', 2000, 1090],
      ['1600', 1600, 1000],
      ['1000', 1000, 700],
    ];
    const variant = tall ? '-tall' : crowd ? '-crowd' : '';

    // Las cifras de la ciudad, a 2000 x 1090: lo que tarda la consulta (IPC),
    // lo que tarda en pintarse al volver a Home (con la consulta en caché),
    // las tareas largas mientras, los nodos y, al recorrerla con el ratón por
    // encima del agua, los fotogramas y si la ficha se apaga entre edificios.
    {
      await app.evaluate(({ BrowserWindow }) => {
        for (const w of BrowserWindow.getAllWindows())
          if (w.isVisible()) w.setContentSize(2000, 1090);
      });
      await home();
      const query: number[] = [];
      for (let run = 0; run < 3; run++) {
        query.push(
          await window.evaluate(async () => {
            const t0 = performance.now();
            await globalThis.api.stats.getInsights();
            return Math.round(performance.now() - t0);
          }),
        );
      }
      const paints: { paint: number; full: number; longTasks: number[] }[] = [];
      for (let run = 0; run < 3; run++) {
        await goTo(window, '/games');
        await window.waitForTimeout(300);
        await window.evaluate(() => {
          const w = globalThis as unknown as {
            __lt: number[];
            __ltObserver?: PerformanceObserver;
            __cityAt: number | null;
            __fullAt: number | null;
            __t0: number;
          };
          w.__ltObserver?.disconnect();
          w.__lt = [];
          w.__cityAt = null;
          w.__fullAt = null;
          w.__ltObserver = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) w.__lt.push(Math.round(entry.duration));
          });
          w.__ltObserver.observe({ type: 'longtask' });
          // La primera pintura de la ciudad, y cuando ya están todos sus edificios.
          const observer = new MutationObserver(() => {
            const city = document.querySelector('[data-city]');
            if (!city) return;
            const at = (): number => Math.round(performance.now() - w.__t0);
            if (w.__cityAt === null) {
              w.__cityAt = -1;
              requestAnimationFrame(() => requestAnimationFrame(() => (w.__cityAt = at())));
            }
            const all = Number(city.getAttribute('data-buildings'));
            if (city.querySelectorAll('[data-building]').length >= all) {
              observer.disconnect();
              requestAnimationFrame(() => requestAnimationFrame(() => (w.__fullAt = at())));
            }
          });
          observer.observe(document.body, { childList: true, subtree: true });
          w.__t0 = performance.now();
        });
        await goTo(window, '/home');
        await window.waitForFunction(
          () => (globalThis as unknown as { __fullAt: number | null }).__fullAt !== null,
        );
        await window.waitForTimeout(1500);
        paints.push(
          await window.evaluate(() => {
            const w = globalThis as unknown as {
              __lt: number[];
              __cityAt: number;
              __fullAt: number;
            };
            return { paint: w.__cityAt, full: w.__fullAt, longTasks: w.__lt };
          }),
        );
      }
      const nodes = await window.evaluate(() => ({
        window: document.querySelectorAll('[data-window] *').length,
        city: document.querySelectorAll('[data-city] *').length,
        buildings: document.querySelectorAll('[data-city] [data-building]').length,
        rows: document.querySelector('[data-city]')?.getAttribute('data-rows') ?? null,
      }));
      // El recorrido: de izquierda a derecha, a media altura de los edificios bajos.
      const frame = await window.locator('[data-window]').boundingBox();
      let sweep: {
        frames: number;
        worst: number;
        slow: number;
        gaps: number;
        tips: number;
      } | null = null;
      if (frame) {
        const hz = await window.evaluate(() =>
          parseFloat(
            getComputedStyle(document.querySelector('[data-window]') as Element).getPropertyValue(
              '--hz',
            ),
          ),
        );
        const y = frame.y + frame.height - hz - 14;
        // Quieto un momento sobre la ciudad, para que se abra la ficha.
        await window.mouse.move(frame.x + frame.width * 0.3, y);
        await window.waitForTimeout(1200);
        await window.evaluate(() => {
          const w = globalThis as unknown as {
            __frames: number[];
            __tips: string[];
            __run: boolean;
          };
          w.__frames = [];
          w.__tips = [];
          w.__run = true;
          let last = performance.now();
          const tick = (now: number): void => {
            w.__frames.push(now - last);
            last = now;
            const tip = document.querySelector('[data-slot="tooltip-content"]');
            w.__tips.push(tip ? (tip.textContent ?? '') : '');
            if (w.__run) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        for (let step = 0; step <= 120; step++) {
          await window.mouse.move(frame.x + frame.width * (0.3 + (0.58 * step) / 120), y);
          await window.waitForTimeout(16);
        }
        sweep = await window.evaluate(() => {
          const w = globalThis as unknown as {
            __frames: number[];
            __tips: string[];
            __run: boolean;
          };
          w.__run = false;
          const frames = w.__frames.slice(2);
          // Un hueco: la ficha estaba, se apaga y vuelve (parpadeo).
          const shown = w.__tips.map((text) => text !== '');
          const first = shown.indexOf(true);
          let gaps = 0;
          for (let i = Math.max(1, first + 1); i < shown.length; i++) {
            if (!shown[i] && shown[i - 1] && shown.slice(i).includes(true)) gaps++;
          }
          return {
            frames: frames.length,
            worst: Math.round(Math.max(...frames)),
            slow: frames.filter((ms) => ms > 34).length,
            gaps,
            tips: new Set(w.__tips.filter(Boolean)).size,
          };
        });
        await window.mouse.move(2, 2);
      }
      // Una recarga en frío, con la ciudad ya vista una vez.
      await window.reload();
      await window.waitForLoadState('domcontentloaded');
      await window.emulateMedia({ reducedMotion: 'reduce' });
      const warm = await firstSight();
      console.log(`[city:${kind}] ${JSON.stringify({ query, paints, cold, warm, nodes, sweep })}`);
    }
    for (const [size, width, height] of plan) {
      await app.evaluate(
        ({ BrowserWindow }, target) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.setContentSize(target.width, target.height);
          }
        },
        { width, height },
      );
      await home();
      await window.screenshot({ path: join(OUT, `home-shelf-${size}${variant}.png`) });

      // La ventana sola, para ver la ciudad de cerca.
      const frame = await window.locator('[data-window]').boundingBox();
      if (frame) {
        await window.screenshot({
          path: join(OUT, `home-shelf-${size}${variant}-window.png`),
          clip: frame,
        });
      }
      // A 2000 y en la variante alta, solo Home y la ventana: lo demás es
      // igual que a 1600.
      if (size === '2000' || kind !== 'normal') continue;

      // Un edificio señalado: su ficha.
      const building = window.locator('[data-city] [data-building]').last();
      await building.hover({ force: true });
      await window.waitForTimeout(900);
      await window.screenshot({ path: join(OUT, `home-shelf-${size}-tip.png`) });
      await window.mouse.move(2, 2);

      if (size === '1000') {
        // La mínima tiene scroll vertical: el resto del mueble, más abajo.
        await window.evaluate(() => {
          const scroller = document.querySelector<HTMLElement>('[data-home-scroller]');
          if (scroller) scroller.scrollTop = scroller.scrollHeight;
        });
        await window.waitForTimeout(400);
        await window.screenshot({ path: join(OUT, `home-shelf-${size}-lower.png`) });
        await window.evaluate(() => {
          const scroller = document.querySelector<HTMLElement>('[data-home-scroller]');
          if (scroller) scroller.scrollTop = 0;
        });
      }

      // Una caja dada la vuelta: la primera de la pila.
      const top = window.locator('[data-pile] [data-slab]').first();
      await top.scrollIntoViewIfNeeded();
      await top.click();
      await window.getByRole('dialog').waitFor();
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `home-shelf-${size}-box.png`) });
      await window.keyboard.press('Escape');
      await window.waitForTimeout(400);

      // Un arrastre a medias: de la pila al cielo (a 1000, dentro de la pila).
      await home();
      const second = window.locator('[data-pile] [data-slab]').nth(1);
      if (size === '1000') {
        await window.evaluate(() => {
          const pile = document.querySelector('[data-pile-wrap]');
          pile?.scrollIntoView({ block: 'center' });
        });
        await window.waitForTimeout(300);
      }
      const from = await second.boundingBox();
      const to = await (
        size === '1000'
          ? window.locator('[data-pile] [data-slab]').nth(5)
          : window.locator('[data-window]')
      ).boundingBox();
      if (from && to) {
        await window.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await window.mouse.down();
        await window.waitForTimeout(200);
        const goal = {
          x: to.x + to.width * (size === '1000' ? 0.6 : 0.45),
          y: to.y + to.height * (size === '1000' ? 0.5 : 0.2),
        };
        for (let step = 1; step <= 14; step++) {
          await window.mouse.move(
            from.x + from.width / 2 + ((goal.x - (from.x + from.width / 2)) * step) / 14,
            from.y + from.height / 2 + ((goal.y - (from.y + from.height / 2)) * step) / 14,
          );
        }
        await window.waitForTimeout(300);
        await window.screenshot({ path: join(OUT, `home-shelf-${size}-drag.png`) });
        // Se devuelve a su sitio: Escape, y soltar fuera.
        await window.keyboard.press('Escape');
        await window.mouse.up();
      }
      await window.waitForTimeout(400);
    }

    if (kind !== 'normal') return;
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(1600, 1000);
    });

    // Lo que pasa de vez en cuando en la ventana, pedido ya y parado a media
    // pasada: el avión con lo encargado (sale en 30 días), el mismo el día que
    // sale (bajando tras la ciudad), la barca y la nube sobre la luna.
    await home();
    await window.emulateMedia({ reducedMotion: 'no-preference' });
    const skyShot = async (
      name: string,
      detail: { kind: string; course?: { kind: string }; seed?: number },
      at: number | 'shade',
    ): Promise<void> => {
      await window
        .locator('[data-window]')
        .evaluate(
          (el, d) => el.dispatchEvent(new CustomEvent('afterplay:sky', { detail: d })),
          detail,
        );
      await window.locator('[data-sky-moment]').first().waitFor({ state: 'attached' });
      await window.locator('[data-window]').evaluate((el, when) => {
        const shade = el.querySelector('[data-moon-shade]')?.getAnimations()[0];
        const timing = shade?.effect?.getComputedTiming();
        const ms =
          when === 'shade'
            ? Number(timing?.delay ?? 0) + Number(timing?.duration ?? 0) / 2
            : (when as number);
        for (const animation of el.getAnimations({ subtree: true })) {
          const target = (animation.effect as KeyframeEffect | null)?.target;
          if (!target?.closest('[data-sky-moment], [data-moon-shade]')) continue;
          animation.pause();
          animation.currentTime = ms;
        }
      }, at);
      await window.waitForTimeout(300);
      const frame = await window.locator('[data-window]').boundingBox();
      if (frame) {
        await window.screenshot({ path: join(OUT, `home-shelf-1600-${name}.png`), clip: frame });
      }
    };
    await skyShot('plane', { kind: 'plane', seed: 7 }, 21_000);
    await skyShot('plane-landing', { kind: 'plane', course: { kind: 'landing' }, seed: 7 }, 33_000);
    await skyShot('boat', { kind: 'boat', seed: 3 }, 62_000);
    await skyShot('cloud', { kind: 'cloud', seed: 5 }, 'shade');
    await window.emulateMedia({ reducedMotion: 'reduce' });

    // Una sesión en marcha en este PC: la caja de delante es la de ese juego.
    const session = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Copper Canyon'),
    );
    await home();
    await window.locator('[data-slip]').filter({ hasText: 'Playing now' }).waitFor();
    await window.screenshot({ path: join(OUT, 'home-shelf-1600-live.png') });
    // Con el juego en marcha, la grúa trabaja: su brazo, parado a media vuelta.
    await window.emulateMedia({ reducedMotion: 'no-preference' });
    const crane = window.locator('[data-crane="working"]');
    await crane.waitFor({ state: 'attached' });
    await crane.evaluate((el) => {
      for (const animation of el.getAnimations()) {
        animation.pause();
        animation.currentTime = 20_000;
      }
    });
    const craneBox = await crane.boundingBox();
    if (craneBox) {
      await window.screenshot({
        path: join(OUT, 'home-shelf-1600-crane.png'),
        clip: {
          x: Math.max(0, craneBox.x - 260),
          y: Math.max(0, craneBox.y - 60),
          width: 420,
          height: 260,
        },
      });
    }
    await window.emulateMedia({ reducedMotion: 'reduce' });
    if (session) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
};

// Home, el mueble entero («Step back»): una biblioteca inventada con unas
// cincuenta partidas terminadas en ocho años (uno vacío), varias emuladas,
// algunas con todos los logros y una terminada dos veces. Arte SVG en la caché
// de imágenes del sandbox, como en la estantería. Capturas a 1600 x 1000 y a
// 1000 x 700: las baldas, las torres, el Tip y una caja dada la vuelta.
test('capturas de Home: el mueble entero', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });

  const now = new Date();
  const Y = now.getFullYear();
  const first = [
    'Glass',
    'Pocket',
    'Rain',
    'Velvet',
    'Night',
    'Iron',
    'Small',
    'Cardboard',
    'North',
    'Echo',
    'Amber',
    'Salt',
    'Blue',
    'Quiet',
    'Long',
    'Paper',
    'Copper',
    'Moth',
    'Harbor',
    'Signal',
  ];
  const second = [
    'Meridian',
    'Comet',
    'Archive',
    'Ferry',
    'Bloom',
    'Hours',
    'Moon',
    'Relay',
    'Basin',
    'Static',
    'Road',
    'Quarry',
    'Engine',
    'Summer',
    'Kites',
    'Choir',
    'Lamps',
    'Garden',
    'Frame',
    'Shores',
  ];
  const HOURS = [2.5, 11, 6.4, 34, 4.2, 19, 8.8, 58, 1.2, 14, 27, 5.5, 9.5, 42, 3.3];
  // Cuántas por año, del más antiguo a este: el segundo, vacío.
  const perYear = [3, 0, 6, 9, 5, 8, 11, 7];
  const daysThisYear = Math.max(1, (now.getTime() - new Date(Y, 0, 1).getTime()) / 86_400_000 - 1);

  const games: SeedGame[] = [
    {
      title: 'Lantern Bay',
      hltb: { main: 6 },
      playthroughs: [
        {
          events: [{ type: 'started', at: new Date(Y, 0, 1, 12), precision: 'day' }],
          sessions: [{ at: new Date(now.getTime() - 2 * 86_400_000), hours: 1.2 }],
        },
      ],
    },
  ];
  let n = 0;
  perYear.forEach((count, offset) => {
    const year = Y - perYear.length + 1 + offset;
    for (let i = 0; i < count; i++, n++) {
      const hours = HOURS[n % HOURS.length];
      const at =
        year === Y
          ? new Date(Y, 0, 1 + Math.floor((daysThisYear * (i + 1)) / (count + 1)), 20)
          : new Date(year, Math.floor((12 * i) / count), 3 + (n % 25), 20);
      games.push({
        // Un nombre distinto para cada una: el segundo nombre se corre tres en cada vuelta.
        title: `${first[n % first.length]} ${second[(n * 7 + Math.floor(n / first.length) * 3) % second.length]}${n % 11 === 5 ? ' II' : ''}`,
        hltb: { main: Math.max(1, Math.round(hours * (0.8 + (n % 5) * 0.12))) },
        ...(n % 9 === 4 ? { achievements: { total: 24, unlocked: 24 } } : {}),
        playthroughs: [
          {
            platform: n % 7 === 3 ? 'Emulated' : undefined,
            manualHours: hours,
            events: [{ type: 'completed', at, precision: 'datetime' }],
          },
        ],
      });
    }
  });
  // Uno terminado dos veces, con años de por medio.
  games.push({
    title: 'Second Wind',
    hltb: { main: 16 },
    playthroughs: [
      {
        manualHours: 18,
        events: [{ type: 'completed', at: new Date(Y - 5, 4, 12, 20), precision: 'datetime' }],
      },
      {
        manualHours: 15,
        events: [{ type: 'completed', at: new Date(Y - 1, 9, 20, 20), precision: 'datetime' }],
      },
    ],
  });

  const sandbox = await createSandbox({ games });
  const svgArt = (title: string, hue: number): string =>
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="374" viewBox="0 0 264 374">',
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 40%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 40% 13%)"/></linearGradient></defs>`,
      '<rect width="264" height="374" fill="url(#g)"/>',
      ...Array.from(
        { length: 6 },
        (_, ring) =>
          `<circle cx="164" cy="157" r="${18 + ring * 22}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="2"/>`,
      ),
      `<text x="21" y="67" font-family="Impact, 'Arial Narrow', sans-serif" font-size="40" fill="rgba(255,240,220,.92)">${title}</text>`,
      '</svg>',
    ].join('');
  const artUrls = games.map((game, index) => {
    const slug = game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `https://images.example.invalid/shots/covers/bookcase-${slug}.svg`;
    const dir = join(sandbox.userDataDir, 'covers');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`),
      svgArt(game.title.split(' ')[0].toUpperCase(), (index * 47) % 360),
    );
    return { title: game.title, coverUrl: url };
  });

  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js')],
    cwd: process.cwd(),
    env: {
      ...process.env,
      AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
      DATABASE_URL: '',
      DATABASE_AUTH_TOKEN: '',
    },
  });
  try {
    let window = app.windows().find((page) => page.url().includes('index.html'));
    while (!window) {
      const page = await app.waitForEvent('window', { timeout: 60_000 });
      if (page.url().includes('index.html')) window = page;
    }
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    for (const { title, coverUrl } of artUrls) {
      await window.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
        id: gameIdOf(sandbox, title),
        patch: { coverUrl },
      });
    }
    await window.reload();
    await window.waitForLoadState('domcontentloaded');
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });

    const sizes: [string, number, number][] = [
      ['1600', 1600, 1000],
      ['1000', 1000, 700],
    ];
    const scrollTo = (where: 'top' | 'bottom'): Promise<void> =>
      window.evaluate((edge) => {
        const scroller = document.querySelector<HTMLElement>('[data-home-scroller]');
        if (scroller) scroller.scrollTop = edge === 'top' ? 0 : scroller.scrollHeight;
      }, where);
    for (const [size, width, height] of sizes) {
      await app.evaluate(
        ({ BrowserWindow }, target) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.setContentSize(target.width, target.height);
          }
        },
        { width, height },
      );
      await goTo(window, '/games');
      await goTo(window, '/home');
      await window.locator('[data-step-back]').click();
      await window.locator('[data-cases] [data-book]').first().waitFor();
      await window.waitForTimeout(2200);
      await window.screenshot({ path: join(OUT, `home-bookcase-${size}-shelves.png`) });
      if (size === '1000') {
        await scrollTo('bottom');
        await window.waitForTimeout(400);
        await window.screenshot({ path: join(OUT, `home-bookcase-${size}-shelves-lower.png`) });
      }

      // El Tip y la caja dada la vuelta: la segunda vez de «Second Wind».
      const twice = window.locator('[data-cases] [aria-label^="Second Wind, finished"]').nth(1);
      await twice.scrollIntoViewIfNeeded();
      await twice.hover();
      await window.waitForTimeout(900);
      await window.screenshot({ path: join(OUT, `home-bookcase-${size}-tip.png`) });
      await twice.click();
      await window.getByRole('dialog').waitFor();
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `home-bookcase-${size}-box.png`) });
      await window.keyboard.press('Escape');
      await window.waitForTimeout(400);

      await window.locator('[data-step-dial] [data-stop="towers"]').click();
      await scrollTo('top');
      await window.waitForTimeout(2200);
      await window.screenshot({ path: join(OUT, `home-bookcase-${size}-towers.png`) });
      await window.locator('[data-step-dial] [data-stop="shelves"]').click();
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});
