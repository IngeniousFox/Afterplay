import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, goTo } from '../fixtures';

// CAPTURAS DE «TU ADN DE JUGADOR» (Stats > Overview), un PNG por estado.
//
// Sin red de verdad: la API de mensajes se sustituye por un servidor local
// (ANTHROPIC_BASE_URL, que el SDK lee del entorno) con una clave falsa en el
// sandbox. El servidor contesta un perfil de prueba construido con los ids
// del resumen que la app le manda, así que la validación real de la app
// (hechos citados, números) se ejerce de punta a punta.
//
//   npm run build
//   $env:SHOTS_SET='dna'; npx playwright test -c playwright.shots.config.ts player-dna

const SET = process.env.SHOTS_SET ?? 'before';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

type Mode = { kind: 'ok' | 'error'; delayMs: number };

const PREFERRED = [
  'time.peak_hour',
  'genre.',
  'drop.median_hltb_share',
  'finish.hltb_ratio',
  'week.top_day_share',
  'streak.longest',
  'sessions.median_minutes',
  'focus.top1_share',
  'library.finish_rate',
];

const TEXTS: Record<string, { title: string; body: string; icon: string }> = {
  time: {
    title: 'Night shift',
    body: 'Your real gaming day starts when everyone else logs off.',
    icon: 'moon',
  },
  genre: {
    title: 'Party leader',
    body: 'Stats sheets, skill trees and long quests own your evenings.',
    icon: 'compass',
  },
  drop: {
    title: 'Quick verdicts',
    body: 'You know early when a game is not for you, and you walk away clean.',
    icon: 'skull',
  },
  finish: {
    title: 'Metronome',
    body: 'Your finishes land right around the HowLongToBeat line.',
    icon: 'hourglass',
  },
  week: {
    title: 'Weekend warrior',
    body: 'One day of the week carries the cabinet.',
    icon: 'calendar',
  },
  streak: {
    title: 'On a roll',
    body: 'When a game clicks, you show up day after day.',
    icon: 'flame',
  },
  sessions: {
    title: 'Long sitter',
    body: 'Short sessions are not your thing: you settle in.',
    icon: 'clock',
  },
  focus: {
    title: 'One true love',
    body: 'A single game holds a big slice of your hours.',
    icon: 'target',
  },
  library: {
    title: 'Closer',
    body: 'You see a fair share of your games through to the credits.',
    icon: 'trophy',
  },
};

// El perfil de prueba a partir de las líneas "[id] cifra etiqueta" del prompt.
// La ficha de personaje (prompt v2): flavor por atributo, rótulos del top 3,
// némesis, alma gemela y la siguiente misión (la primera clave del Plan).
const FLAVOR: Record<string, string> = {
  focus: 'A few games get all of your attention, and they earn it.',
  finisher: 'Credits are a habit, not an accident.',
  night_owl: 'The cabinet hums loudest after dark.',
  explorer: 'Your map has a few unexplored corners left.',
  patience: 'You walk the main road at an honest pace.',
  loyalty: 'When a game clicks, you keep coming back.',
};

let calls = 0;

// El perfil de prueba a partir de las líneas "[id] cifra etiqueta" del prompt.
const fakeProfile = (prompt: string): string => {
  calls += 1;
  const ids = [...prompt.matchAll(/^\[([^\]]+)\]/gm)]
    .map((match) => match[1])
    .filter((id) => !id.startsWith('attr.') && !id.startsWith('plan.'));
  const planIds = [...prompt.matchAll(/^\[(plan\.\d+)\]/gm)].map((match) => match[1]);
  const picked: string[] = [];
  for (const prefix of PREFERRED) {
    const id = ids.find(
      (candidate) =>
        candidate.startsWith(prefix) &&
        // De los géneros, la cuota de horas (genre.distinct también empieza así).
        (prefix !== 'genre.' || candidate.endsWith('.share')) &&
        !picked.includes(candidate),
    );
    if (id) picked.push(id);
    if (picked.length === 6) break;
  }
  const extra = ids.find((id) => id.startsWith('top.1')) ?? ids.find((id) => !picked.includes(id));
  return JSON.stringify({
    // La segunda lectura cambia de clase, para ver el «since last reading».
    archetype: calls % 2 === 1 ? 'The Midnight Completionist' : 'The Sunday Systems Tinkerer',
    tagline: 'You start late, you go deep, and you rarely leave a story unfinished.',
    traits: picked.map((factId) => ({ ...TEXTS[factId.split('.')[0]], factId })),
    closingLine: 'Insert coin to continue.',
    didYouKnow: extra
      ? {
          text: 'Your favourite game holds more of your time than you probably think.',
          factId: extra,
        }
      : null,
    attributes: FLAVOR,
    signatureGames: [
      { factId: 'top.1', caption: 'The one you always come back to.' },
      { factId: 'top.2', caption: 'Your second home on the shelf.' },
      { factId: 'top.3', caption: 'Third on the podium, first in your heart.' },
    ],
    nemesis: {
      title: 'The one that got away',
      text: 'You keep circling back to it, and it keeps winning.',
    },
    soulmate: {
      title: 'Party for life',
      text: 'This is where your evenings go, and where your stories end well.',
    },
    nextQuest: planIds[0]
      ? {
          planId: planIds[0],
          text: 'It sits right in your favourite lane, and it fits a long weekend.',
        }
      : null,
  });
};

const startFakeApi = async (mode: Mode): Promise<Server> => {
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const payload = JSON.parse(body || '{}') as {
        system?: string;
        messages?: { content: string }[];
      };
      const isDna = (payload.system ?? '').includes('player DNA');
      const reply = (): void => {
        if (!isDna || mode.kind === 'error') {
          response.writeHead(400, { 'content-type': 'application/json' });
          response.end(
            JSON.stringify({
              type: 'error',
              error: { type: 'invalid_request_error', message: 'Fake API: request refused.' },
            }),
          );
          return;
        }
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            id: 'msg_fake',
            type: 'message',
            role: 'assistant',
            model: 'claude-sonnet-5-5',
            content: [{ type: 'text', text: fakeProfile(payload.messages?.[0]?.content ?? '') }],
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage: { input_tokens: 1, output_tokens: 1 },
          }),
        );
      };
      setTimeout(reply, isDna ? mode.delayMs : 0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
};

const sizeWindow = async (
  app: Awaited<ReturnType<typeof launchAfterplay>>['app'],
): Promise<void> => {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (w.isVisible()) w.setContentSize(1600, 1000);
    }
  });
};

const shotSection = async (page: Page, name: string, state: string): Promise<void> => {
  const section = page.locator('section.afterplay-player-dna');
  await section.waitFor();
  await page.waitForFunction(
    (expected) =>
      document.querySelector('section.afterplay-player-dna')?.getAttribute('data-state') ===
      expected,
    state,
    { timeout: 30_000 },
  );
  await page
    .locator('#stats-dna')
    .evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

// La ficha entera, por tramos: Electron solo pinta lo que cabe en la
// ventana, así que se baja por la sección y se captura cada tramo
// (<name>-1.png, <name>-2.png…).
const shotPanel = async (page: Page, name: string): Promise<void> => {
  const box = await page.locator('section.afterplay-player-dna').evaluate((element) => {
    element.scrollIntoView({ block: 'start', behavior: 'instant' });
    return element.getBoundingClientRect().height;
  });
  const viewport = await page.evaluate(() => window.innerHeight);
  const step = Math.max(300, viewport - 120);
  for (let offset = 0, part = 1; offset < box; offset += step, part += 1) {
    await page.locator('section.afterplay-player-dna').evaluate((element, y) => {
      element.scrollIntoView({ block: 'start', behavior: 'instant' });
      let scroller: HTMLElement | null = element.parentElement;
      while (scroller && scroller.scrollHeight <= scroller.clientHeight) {
        scroller = scroller.parentElement;
      }
      (scroller ?? document.scrollingElement)?.scrollBy({ top: y, behavior: 'instant' });
    }, offset);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `${name}-${part}.png`) });
  }
};

test('capturas del ADN de jugador', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });

  // 1. Sin clave.
  {
    const { app, window, sandbox } = await launchAfterplay({
      credentials: { anthropicApiKey: null },
    });
    try {
      await sizeWindow(app);
      await goTo(window, '/stats?tab=you');
      await shotSection(window, 'stats-dna-no-key', 'no-key');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  }

  // 2. Con clave falsa y la API sustituida.
  const mode: Mode = { kind: 'ok', delayMs: 6000 };
  const server = await startFakeApi(mode);
  const previousBase = process.env.ANTHROPIC_BASE_URL;
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { app, window, sandbox } = await launchAfterplay({
    credentials: { anthropicApiKey: 'e2e-fake-anthropic-key' },
  });
  const cacheFile = join(sandbox.userDataDir, 'player-dna.json');
  try {
    await sizeWindow(app);
    await goTo(window, '/stats?tab=you');
    await shotSection(window, 'stats-dna-empty', 'empty');

    // Generando (el servidor tarda 6 s) y el resultado.
    await window.getByRole('button', { name: 'Read my player DNA' }).click();
    await shotSection(window, 'stats-dna-generating', 'generating');
    await shotSection(window, 'stats-dna-ready', 'ready');
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await window.reload();
    await goTo(window, '/stats?tab=you');
    await shotSection(window, 'stats-dna-ready-settled', 'ready');
    await shotPanel(window, 'stats-dna-ready-panel');

    // Desactualizado: el perfil guardado "ve" 20 sesiones menos de las que hay.
    const saved = JSON.parse(readFileSync(cacheFile, 'utf-8')) as {
      fingerprint: { sessionCount: number };
    };
    saved.fingerprint.sessionCount -= 20;
    writeFileSync(cacheFile, JSON.stringify(saved));
    await window.reload();
    await goTo(window, '/stats?tab=you');
    await shotSection(window, 'stats-dna-stale', 'stale');

    // Regenerar: la lectura anterior pasa a «since last reading». La API
    // falsa cambia de clase; las puntuaciones anteriores se tocan a mano para
    // ver flechas hacia arriba y hacia abajo.
    mode.delayMs = 300;
    await window.getByRole('button', { name: 'Regenerate' }).first().click();
    await shotSection(window, 'stats-dna-regenerated', 'ready');
    const regenerated = JSON.parse(readFileSync(cacheFile, 'utf-8')) as {
      previous: { attributes: { id: string; score: number | null }[] | null; level: number | null };
    };
    regenerated.previous.attributes = (regenerated.previous.attributes ?? []).map(
      (attribute, index) => ({
        ...attribute,
        score:
          attribute.score === null
            ? null
            : Math.max(0, Math.min(100, attribute.score + (index % 2 === 0 ? -7 : 5))),
      }),
    );
    if (regenerated.previous.level !== null) regenerated.previous.level -= 2;
    writeFileSync(cacheFile, JSON.stringify(regenerated));
    await window.reload();
    await goTo(window, '/stats?tab=you');
    await shotSection(window, 'stats-dna-evolution', 'ready');
    await shotPanel(window, 'stats-dna-evolution-panel');

    // Error sin perfil: se borra la caché y la API falla.
    if (existsSync(cacheFile)) rmSync(cacheFile);
    mode.kind = 'error';
    mode.delayMs = 300;
    await window.reload();
    await goTo(window, '/stats?tab=you');
    await shotSection(window, 'stats-dna-empty-again', 'empty');
    await window.getByRole('button', { name: 'Read my player DNA' }).click();
    await shotSection(window, 'stats-dna-error', 'error');

    // Estrecho: la ficha en una ventana pequeña.
    mode.kind = 'ok';
    await window.getByRole('button', { name: 'Try again' }).click();
    await shotSection(window, 'stats-dna-ready-again', 'ready');
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1000, 900);
      }
    });
    await shotSection(window, 'stats-dna-ready-narrow', 'ready');
    await shotPanel(window, 'stats-dna-ready-narrow-panel');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
    server.close();
    if (previousBase === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = previousBase;
  }
});
