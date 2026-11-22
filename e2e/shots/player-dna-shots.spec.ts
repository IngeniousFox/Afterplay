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
const fakeProfile = (prompt: string): string => {
  const ids = [...prompt.matchAll(/^\[([^\]]+)\]/gm)].map((match) => match[1]);
  const picked: string[] = [];
  for (const prefix of PREFERRED) {
    const id = ids.find((candidate) => candidate.startsWith(prefix) && !picked.includes(candidate));
    if (id) picked.push(id);
    if (picked.length === 6) break;
  }
  const extra = ids.find((id) => id.startsWith('top.1')) ?? ids.find((id) => !picked.includes(id));
  return JSON.stringify({
    archetype: 'The Midnight Completionist',
    tagline: 'You start late, you go deep, and you rarely leave a story unfinished.',
    traits: picked.map((factId) => ({ ...TEXTS[factId.split('.')[0]], factId })),
    closingLine: 'Insert coin to continue.',
    didYouKnow: extra
      ? {
          text: 'Your favourite game holds more of your time than you probably think.',
          factId: extra,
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
      await goTo(window, '/stats');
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
    await goTo(window, '/stats');
    await shotSection(window, 'stats-dna-empty', 'empty');

    // Generando (el servidor tarda 6 s) y el resultado.
    await window.getByRole('button', { name: 'Read my player DNA' }).click();
    await shotSection(window, 'stats-dna-generating', 'generating');
    await shotSection(window, 'stats-dna-ready', 'ready');
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await window.reload();
    await goTo(window, '/stats');
    await shotSection(window, 'stats-dna-ready-settled', 'ready');
    const section = window.locator('section.afterplay-player-dna');
    await section.screenshot({ path: join(OUT, 'stats-dna-ready-panel.png') });

    // Desactualizado: el perfil guardado "ve" 20 sesiones menos de las que hay.
    const saved = JSON.parse(readFileSync(cacheFile, 'utf-8')) as {
      fingerprint: { sessionCount: number };
    };
    saved.fingerprint.sessionCount -= 20;
    writeFileSync(cacheFile, JSON.stringify(saved));
    await window.reload();
    await goTo(window, '/stats');
    await shotSection(window, 'stats-dna-stale', 'stale');

    // Error sin perfil: se borra la caché y la API falla.
    if (existsSync(cacheFile)) rmSync(cacheFile);
    mode.kind = 'error';
    mode.delayMs = 300;
    await window.reload();
    await goTo(window, '/stats');
    await shotSection(window, 'stats-dna-empty-again', 'empty');
    await window.getByRole('button', { name: 'Read my player DNA' }).click();
    await shotSection(window, 'stats-dna-error', 'error');

    // Estrecho: la ficha en una ventana pequeña.
    mode.kind = 'ok';
    await window.getByRole('button', { name: 'Try again' }).click();
    await shotSection(window, 'stats-dna-ready-again', 'ready');
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(1100, 900);
      }
    });
    await shotSection(window, 'stats-dna-ready-narrow', 'ready');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
    server.close();
    if (previousBase === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = previousBase;
  }
});
