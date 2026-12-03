import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from './fixtures';
import type { SandboxOptions } from './sandbox';
import { dayPhrase } from '../src/renderer/src/components/talk/desk';
import { playDayOf } from '../src/shared/playDay';
import { makePng } from '../src/main/companion/__tests__/pngFixture';
import {
  KILN_FINISHED_DAYS,
  LANTERN_LAST_PLAYED_DAYS,
  OLD_OUTSIDE_TITLE,
  OLD_TALK_TITLE,
  OUTSIDE_TITLE,
  OUTSIDE_TURNS,
  HANDS_TURNS,
  RHYTHM_SCRIPTS,
  RICH_TURN,
  TALK_TURN,
  USED_TURN,
  WEB_TURN,
  daysAgo,
  talkOptions,
} from './talkFixture';
import { rhythmStats, startRhythm, stopRhythm, type RhythmSample } from './talkRhythm';

// EL COMPAÑERO TALK DE PUNTA A PUNTA (fase 3), con el motor CON GUION de e2e
// (`src/main/companion/engine/scriptedEngine.ts`): ningún modelo, ningún
// `claude`. El guion va en `talk-e2e.json`, en la carpeta de datos aislada.
// Juegos, notas y pronósticos inventados.

const test = base.extend<{ talkApp: (options: SandboxOptions) => Promise<LaunchedApp> }>({
  talkApp: async ({}, use) => {
    const launched: LaunchedApp[] = [];
    await use(async (options) => {
      const app = await launchAfterplay(options);
      launched.push(app);
      return app;
    });
    for (const app of launched) {
      await app.app.close().catch(() => {});
      app.sandbox.cleanup();
    }
  },
});

const go = async (page: Page, hash: string): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, hash);
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, hash);
};

/** Abre una compuerta del guion (`{ gate }`): el turno sigue desde ahí. */
const openGate = (sandbox: LaunchedApp['sandbox'], name: string): void => {
  const dir = join(sandbox.userDataDir, 'talk-e2e-gates');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), '');
};

const nav = (page: Page): Locator => page.getByRole('navigation', { name: 'Main' });

const say = async (page: Page, text: string): Promise<void> => {
  const box = page.getByRole('textbox', { name: 'Say something' });
  await box.fill(text);
  await box.press('Enter');
};

test.describe('Talk apagado', () => {
  test('no aparece en ningún sitio', async ({ talkApp }) => {
    const { window, sandbox } = await talkApp(talkOptions({ enabled: false, seedNotebook: true }));
    await expect(nav(window).getByRole('link', { name: 'Home', exact: true })).toBeVisible();
    await expect(nav(window).getByRole('link', { name: 'Talk', exact: true })).toHaveCount(0);

    // La ruta lleva a Home y la ficha de un juego no ofrece hablar de él.
    // Se pide /talk y la app vuelve a Home (puede ser al instante: no se espera a ver /talk).
    await window.evaluate(() => {
      globalThis.location.hash = '#/talk';
    });
    await window.waitForFunction(() => globalThis.location.hash === '#/home');
    await go(window, `/games/${sandbox.gameIds.get('Invented Lantern')}`);
    await expect(window.getByRole('heading', { name: 'Invented Lantern' }).first()).toBeVisible();
    await expect(window.getByRole('button', { name: 'Talk about this game' })).toHaveCount(0);

    // Y en Ajustes, el interruptor está apagado.
    await go(window, '/settings/talk');
    await expect(
      window.getByRole('switch', { name: 'Talk about games with Claude' }),
    ).not.toBeChecked();
  });

  test('encenderlo en Ajustes trae la pestaña', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ enabled: false }));
    await go(window, '/settings/talk');
    await window.getByRole('switch', { name: 'Talk about games with Claude' }).click();
    await expect(nav(window).getByRole('link', { name: 'Talk', exact: true })).toBeVisible();
    await expect(window.getByText('Which Claude does the talking')).toBeVisible();
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    // Primera vez: las cajas de la biblioteca invitan a empezar, sin contenido inventado.
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();
    // El cielo y el agua, vacíos: la pestaña lo dice y no hay línea de pronósticos.
    await expect(window.locator('[data-look-up]')).toContainText('No notes yet');
    await expect(window.locator('[data-calls-line]')).toHaveCount(0);
  });
});

test.describe('una conversación', () => {
  test('la respuesta llega, dice qué miró y trae la nota y el veredicto', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ seedNotebook: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Will I finish Invented Lantern?');

    await expect(window.getByText('Will I finish Invented Lantern?').first()).toBeVisible();
    const answer = window.locator('[data-answer]').last();
    // Lo mirado antes del texto; lo de después (el pronóstico, la nota) se
    // suma cuando el texto acaba de escribirse.
    await expect(answer.locator('[data-looked-at]')).toHaveText(
      'Searched the library and the Plan for "lantern", read its notes, recorded a call on Invented Lantern and wrote a note.',
    );
    // El veredicto: el juego en pequeño, un titular corto y la frase debajo.
    const verdict = answer.locator('[data-verdict]');
    await expect(verdict.getByRole('heading', { name: "You'll like this one." })).toBeVisible();
    await expect(verdict).toContainText('Invented Lantern');
    await expect(verdict.locator('[data-verdict-statement]')).toHaveText(
      'You will finish this one.',
    );
    await expect(
      answer.getByText('I wrote down that short evenings keep you coming back.'),
    ).toBeVisible();
    const slip = answer.locator('[data-note-slip]');
    await expect(slip).toContainText('Comes back to short evenings.');
    await expect(slip).toContainText('New in the sky');
    // Ni nombres de herramientas ni JSON a la vista.
    await expect(answer).not.toContainText('search_library');
    await expect(answer).not.toContainText('{');

    // La conversación queda en la lista de este PC, con su título.
    await expect(
      window.getByRole('navigation', { name: 'Talks on this PC' }).getByRole('link', {
        name: /Will I finish Invented Lantern\?/,
      }),
    ).toBeVisible();
    // Y el cielo ya tiene tres notas (dos sembradas y la nueva).
    await expect(window.locator('[data-look-up]')).toContainText('3 notes');
  });

  test('el hilo y la caja de escribir son una columna, a 2000 y a 1000 px', async ({ talkApp }) => {
    const { app, window } = await talkApp(talkOptions({ seedNotebook: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Will I finish Invented Lantern?');
    await expect(window.locator('[data-verdict]')).toBeVisible();
    for (const width of [2000, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows())
          if (w.isVisible()) w.setContentSize(size, 900);
      }, width);
      await window.waitForFunction((w) => globalThis.innerWidth === w, width);
      const bubble = (await window.locator('[data-user-bubble]').first().boundingBox())!;
      const answer = (await window.locator('[data-answer]').last().boundingBox())!;
      const composer = (await window.locator('form:has(#talk-composer)').boundingBox())!;
      // La misma columna: el mensaje se alinea a su borde derecho, la
      // respuesta al izquierdo, y la columna no pasa de una medida cómoda
      // (880 px; 960 en ventanas de 2000 px o más).
      expect(Math.abs(answer.x - composer.x)).toBeLessThan(2);
      expect(Math.abs(answer.width - composer.width)).toBeLessThan(2);
      expect(Math.abs(bubble.x + bubble.width - (composer.x + composer.width))).toBeLessThan(24);
      expect(composer.width).toBeLessThanOrEqual(width >= 2000 ? 960 : 880);
    }
    // La caja crece con lo escrito y luego se desplaza.
    const box = window.getByRole('textbox', { name: 'Say something' });
    const one = (await box.boundingBox())!.height;
    await box.fill('one\ntwo\nthree');
    const three = (await box.boundingBox())!.height;
    expect(three).toBeGreaterThan(one + 30);
    await box.fill(Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n'));
    expect((await box.boundingBox())!.height).toBeLessThanOrEqual(160);
  });

  test('lo mandado se ve al instante, en charla nueva y en una ya abierta, y una sola vez', async ({
    talkApp,
  }) => {
    // Cada respuesta tarda: lo mandado tiene que verse antes de que llegue.
    const slow = (answer: string): ({ wait: number } | { text: string })[] => [
      { wait: 2500 },
      { text: answer },
    ];
    const { window } = await talkApp(
      talkOptions({
        script: {
          turns: [
            slow('First answer here.'),
            slow('Second answer here.'),
            slow('Third answer here.'),
          ],
        },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const bubbles = window.locator('[data-user-bubble]');
    const answers = window.locator('[data-answer]');

    // Charla nueva: el mensaje está antes que la respuesta, y el saludo se va.
    await say(window, 'Opening question?');
    await expect(bubbles.filter({ hasText: 'Opening question?' })).toHaveCount(1);
    await expect(window.getByRole('heading', { name: 'Talk about games' })).toHaveCount(0);
    await expect(window.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(answers.getByText('First answer here.')).toHaveCount(0);
    await expect(answers.getByText('First answer here.')).toBeVisible();
    await expect(window.getByRole('button', { name: 'Send' })).toBeVisible();
    await expect(bubbles.filter({ hasText: 'Opening question?' })).toHaveCount(1);

    // Ya abierta, y el mismo texto dos veces: cada uno se ve al mandarlo y queda una vez.
    for (const [index, answer] of ['Second answer here.', 'Third answer here.'].entries()) {
      await say(window, 'ok');
      await expect(bubbles.filter({ hasText: /^You said: ok$/ })).toHaveCount(index + 1);
      await expect(window.getByRole('button', { name: 'Stop' })).toBeVisible();
      await expect(answers.getByText(answer)).toHaveCount(0);
      await expect(answers.getByText(answer)).toBeVisible();
      await expect(window.getByRole('button', { name: 'Send' })).toBeVisible();
      await expect(bubbles.filter({ hasText: /^You said: ok$/ })).toHaveCount(index + 1);
    }
    await expect(bubbles).toHaveCount(3);
    await expect(answers).toHaveCount(3);
  });

  test('Stop corta la respuesta y deja lo dicho con la marca', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({
        script: { turns: [[{ text: 'Let me think about that one, ' }, { hang: true }]] },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Something short?');
    await expect(window.getByText('Let me think about that one,')).toBeVisible();
    await window.getByRole('button', { name: 'Stop' }).click();
    await expect(window.locator('[data-ended="stopped"]')).toHaveText('Stopped');
    await expect(window.getByRole('button', { name: 'Send' })).toBeVisible();
  });

  // TLK-H6: Stop antes de que llegue nada dejaba la pregunta sola y sin marca.
  test('una pregunta parada antes de contestar lo dice', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ script: { turns: [[{ hang: true }]] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Something long?');
    await window.getByRole('button', { name: 'Stop' }).click();
    await expect(window.getByRole('button', { name: 'Send' })).toBeVisible();
    await expect(window.locator('[data-unanswered]')).toHaveText('No answer to this one.');
  });

  // TLK-H6 y TLK-H11: la red se corta; «Try again» contesta la MISMA pregunta,
  // sin guardarla dos veces.
  test('«Try again» tras un corte de red no duplica la pregunta', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({ script: { turns: [[{ error: 'network' }], [{ text: 'Hi there.' }]] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello');
    await expect(window.getByText("Couldn't reach Anthropic. Check the connection.")).toBeVisible();
    await expect(window.locator('[data-unanswered]')).toHaveText('No answer to this one.');
    await window.getByRole('button', { name: 'Try again' }).click();
    await answered(window);
    await expect(window.locator('[data-answer] [data-answer-text]').last()).toContainText(
      'Hi there.',
    );
    await expect(window.locator('[data-user-bubble]')).toHaveCount(1);
    await expect(window.locator('[data-unanswered]')).toHaveCount(0);
  });

  // TLK-H20: ir a otra pantalla a mitad de respuesta y volver: el texto que
  // iba llegando y «Stop», no solo la pregunta y «Send».
  test('volver a Talk a mitad de respuesta: lo que va llegando y Stop', async ({ talkApp }) => {
    const slow = [
      { text: 'A first long line that keeps on going for a while. '.repeat(8), every: 120 },
    ];
    const { window } = await talkApp(talkOptions({ script: { turns: [slow] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Tell me something long?');
    const text = window.locator('[data-answer] [data-answer-text]');
    await expect(text).toContainText('keeps on going');
    const talkHash = await window.evaluate(() => globalThis.location.hash.slice(1));
    await go(window, '/home');
    await window.waitForTimeout(600);
    await go(window, talkHash);
    await expect(window.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(text).toContainText('keeps on going');
    await window.getByRole('button', { name: 'Stop' }).click();
    await expect(window.locator('[data-ended="stopped"]')).toHaveText('Stopped');
  });

  // V13-2: volver con `#/talk` a secas (o el botón Talk de la barra) abre la
  // charla que está contestando, no la apertura vacía. «New talk» sigue
  // abriendo una nueva.
  test('entrar en Talk con una respuesta en marcha abre esa charla', async ({ talkApp }) => {
    const slow = [
      { text: 'A first long line that keeps on going for a while. '.repeat(8), every: 120 },
    ];
    const { window } = await talkApp(talkOptions({ script: { turns: [slow] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Tell me something long?');
    const text = window.locator('[data-answer] [data-answer-text]');
    await expect(text).toContainText('keeps on going');
    const talkHash = await window.evaluate(() => globalThis.location.hash.slice(1));
    expect(talkHash).toMatch(/^\/talk\/.+/);
    await go(window, '/plan');
    await window.waitForTimeout(600);
    // Sin `go`: la dirección no se queda en `#/talk`, pasa a la de la charla.
    await window.evaluate(() => {
      globalThis.location.hash = '#/talk';
    });
    await expect
      .poll(() => window.evaluate(() => globalThis.location.hash.slice(1)))
      .toBe(talkHash);
    await expect(window.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(text).toContainText('keeps on going');
    await expect(window.getByText('What shall we talk about?')).toHaveCount(0);
    // El botón Talk de la barra, desde fuera, también.
    await go(window, '/home');
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect
      .poll(() => window.evaluate(() => globalThis.location.hash.slice(1)))
      .toBe(talkHash);
    await window.getByRole('button', { name: 'Stop' }).click();
    await expect(window.locator('[data-ended="stopped"]')).toHaveText('Stopped');
  });

  // TLK-H16: «Other nights» se quedaba en las 50 más recientes.
  test('«Other nights» llega a todas las charlas', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ manyTalks: 56 }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const list = window.getByRole('navigation', { name: 'Talks on this PC' });
    await expect(list.locator('[data-talk-row]')).toHaveCount(50);
    await list.getByRole('button', { name: 'Show older talks' }).click();
    await expect(list.locator('[data-talk-row]')).toHaveCount(56);
    await expect(list.getByRole('link', { name: /Invented night 56/ })).toBeVisible();
    await expect(list.getByRole('button', { name: 'Show older talks' })).toHaveCount(0);
  });

  // TLK-H13: una tabla se lee como tabla, y un enlace con paréntesis no deja un «)».
  test('las tablas y los enlaces de una respuesta', async ({ talkApp }) => {
    const table = [
      {
        burst:
          'See [Invented Lantern (video game)](https://example.invalid/wiki/Invented_Lantern_(video_game)).\n\n| Game | Released |\n|---|---|\n| Invented Lantern | 2024 |\n| Invented Kiln | 2021 |',
      },
    ];
    const { window } = await talkApp(talkOptions({ script: { turns: [table] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Compare them');
    await answered(window);
    const answer = window.locator('[data-answer]').last();
    await expect(answer.locator('[data-answer-table] th')).toHaveText(['Game', 'Released']);
    await expect(answer.locator('[data-answer-table] tbody tr')).toHaveCount(2);
    await expect(answer).toContainText('See Invented Lantern (video game).');
    await expect(answer).not.toContainText('))');
    await expect(answer).not.toContainText('|---|');
  });

  // TLK-H13 (v13): con el modelo de verdad la tabla llega a trozos y la
  // respuesta en vivo se queda con las marcas de sus tramos calientes, que
  // rompían la línea separadora. Sin línea en blanco antes y alineada.
  test('una tabla que llega a trozos se queda en tabla', async ({ talkApp }) => {
    const table = [
      {
        text: 'Your three most played:\n| Game | Hours |\n|:-----|------:|\n| **Invented Lantern** | 9h 12m |\n| Invented Kiln | 4h 5m |\n| Invented Harbor | 2h 1m |\n\nWant more?',
        chunk: 6,
        every: 40,
      },
    ];
    const { window } = await talkApp(talkOptions({ script: { turns: [table] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Show my three most played games as a table');
    await answered(window);
    const answer = window.locator('[data-answer]').last();
    await expect(answer.locator('[data-answer-table] th')).toHaveText(['Game', 'Hours']);
    await expect(answer.locator('[data-answer-table] tbody tr')).toHaveCount(3);
    await expect(answer.locator('[data-answer-table] tbody tr').first()).toHaveText(
      /Invented Lantern\s*9h 12m/,
    );
    await expect(answer).not.toContainText('|');
  });
});

// ── El ritmo de un turno ────────────────────────────────────────────────────
//
// Con cadencias como las de los motores de verdad, medido fotograma a
// fotograma dentro de la página: el texto se escribe a un paso continuo, lo
// del cuaderno no se adelanta al texto y la respuesta en vivo es el mismo
// elemento que la guardada.

/** Lo más que puede crecer el texto en un fotograma (60 por fotograma al acabar, más una palabra). */
const MAX_STEP = 100;
/** Lo más que puede pararse mientras aún no está entero. */
const MAX_PAUSE_MS = 450;

const rhythmTurn = async (
  talkApp: (options: SandboxOptions) => Promise<LaunchedApp>,
  script: readonly unknown[],
  engine: 'api-key' | 'local-claude' = 'api-key',
): Promise<{ window: Page; samples: RhythmSample[] }> => {
  const { app, window } = await talkApp(
    talkOptions({ seedNotebook: true, engine, script: { turns: [script] } }),
  );
  await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
  await expect(window.getByRole('textbox', { name: 'Say something' })).toBeVisible();
  // Se mide con requestAnimationFrame: la ventana, delante y sin que Chromium
  // frene sus fotogramas si otra la tapa (una vez, con la suite entera, la
  // medida se quedó en las primeras letras: `finalLen` 3).
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isVisible()) continue;
      w.webContents.setBackgroundThrottling(false);
      w.focus();
    }
  });
  await startRhythm(window);
  await say(window, 'How will Invented Lantern go for me?');
  await expect(window.locator('[data-answer][data-phase="settled"]')).toBeVisible({
    timeout: 30_000,
  });
  // Lo que entra al final tiene su momento: los farolillos bajan al agua y las
  // notas suben como chispas (la orilla); su línea sale cuando llegan.
  await expect(window.locator('[data-answer][data-landed]')).toBeVisible({ timeout: 15_000 });
  await window.waitForTimeout(300);
  return { window, samples: await stopRhythm(window) };
};

/** Lo que vale para cualquier cadencia. */
const expectChoreography = (samples: readonly RhythmSample[]): void => {
  const stats = rhythmStats(samples);
  console.log('[ritmo]', JSON.stringify(stats));
  // Si la página dejó de estar a la vista, no hay medida: que lo diga así.
  expect(samples.filter((s) => !s.visible)).toHaveLength(0);
  expect(stats.finalLen).toBeGreaterThan(400);
  // La burbuja y la respuesta (con su actividad) están desde el primer momento.
  const bubbleAt = samples.findIndex((s) => s.bubbles > 0);
  const answerAt = samples.findIndex((s) => s.answers > 0);
  expect(bubbleAt).toBeGreaterThanOrEqual(0);
  expect(samples[answerAt]!.t - samples[bubbleAt]!.t).toBeLessThan(100);
  expect(samples[answerAt]!.activity).toBe(true);
  // Una sola respuesta, el mismo elemento de principio a fin (vivo → guardado).
  expect(samples.filter((s) => s.answers > 1)).toHaveLength(0);
  expect(samples.every((s) => s.same)).toBe(true);
  expect(samples.at(-1)!.bubbles).toBe(1);
  // Mientras espera, ni veredicto ni notas.
  const firstText = samples.findIndex((s) => s.len > 0);
  for (const s of samples.slice(0, firstText)) {
    expect(s.verdicts).toBe(0);
    expect(s.slips).toBe(0);
  }
  // Las notas, solo con el texto entero.
  const firstSlip = samples.find((s) => s.slips > 0);
  if (firstSlip) expect(firstSlip.len).toBe(stats.finalLen);
  // Un paso continuo: sin bloques de golpe ni paradas.
  expect(stats.maxStep).toBeLessThanOrEqual(MAX_STEP);
  expect(stats.maxPauseMs).toBeLessThanOrEqual(MAX_PAUSE_MS);
};

test.describe('la web', () => {
  // Las capturas para revisar a mano (fuera del repo), solo si se piden.
  const shotsDir = process.env.TALK_WEB_SHOTS_DIR;
  const resize = async (app: LaunchedApp['app'], window: Page, width: number): Promise<void> => {
    await app.evaluate(({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows()) if (w.isVisible()) w.setContentSize(size, 900);
    }, width);
    await window.waitForFunction((w) => globalThis.innerWidth === w, width);
  };

  test('busca y abre una página: lo dice mientras, lo resume y deja las fuentes', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(talkOptions({ script: { turns: [WEB_TURN] } }));
    await resize(app, window, 1440);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    // La letra pequeña lo dice antes de empezar.
    await expect(
      window.getByText(/It reads your library and its notes, and can search the web\./),
    ).toBeVisible();
    await say(window, 'How long is Invented Harbor with its DLC?');

    const answer = window.locator('[data-answer]').last();
    // Mientras busca y mientras lee, en presente.
    await expect(answer.locator('[data-activity-phrase]')).toHaveText(
      'Searching the web for "Invented Harbor length with DLC"…',
    );
    await expect(answer.locator('[data-activity-phrase]')).toHaveText('Reading example.org…');
    // Luego, en la línea callada, lo que hizo.
    await expect(answer.locator('[data-looked-at]')).toHaveText(
      'Searched the library and the Plan for "harbor", searched the web for "Invented Harbor length with DLC" and read example.org.',
    );
    await expect(answer.getByText(/Both are fan sites/)).toBeVisible();

    // Bajo la respuesta, un chip callado; las páginas, en la arena, como
    // enlaces que se abren fuera (el sitio delante y el título).
    const chip = answer.locator('[data-pages-chip]');
    await expect(chip).toHaveText('2 pages read, listed on the sand');
    const rows = window.locator('[data-sand-group="pages"] a[data-sand-page]');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveText(/^example\.com\s*Invented Harbor: how long to beat$/);
    await expect(rows.nth(0)).toHaveAttribute('href', 'https://www.example.com/invented-harbor');
    await expect(rows.nth(0)).toHaveAttribute('target', '_blank');
    await expect(rows.nth(1)).toHaveAttribute('href', 'https://example.org/harbor-expansion');
    await expect(window.locator('[data-sand-group="pages"]')).toContainText('Pages it read2');
    // El chip las trae a la vista y marca un momento las de esta respuesta.
    await chip.click();
    await expect(rows.and(window.locator('[data-marked]'))).toHaveCount(2);
    await expect(rows.first()).toBeInViewport();
    await expect(window.locator('a[data-sand-page][data-marked]')).toHaveCount(0, {
      timeout: 4_000,
    });
    // Ni nombres de herramientas ni nada crudo.
    await expect(answer).not.toContainText('web_search');
    await expect(answer).not.toContainText('{');

    // Guardada: al volver a la charla sigue igual.
    await window.reload();
    const saved = window.locator('[data-answer]').last();
    await expect(saved.locator('[data-pages-chip]')).toHaveText('2 pages read, listed on the sand');
    await expect(window.locator('a[data-sand-page]')).toHaveCount(2);
    await expect(saved.locator('[data-looked-at]')).toContainText('read example.org');
    if (shotsDir) {
      await saved.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shotsDir}/talk-web-answer-1440.png` });
    }
  });

  test('apagarla en Ajustes: el interruptor, la letra pequeña y nada de web en el turno', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(talkOptions({ script: { turns: [WEB_TURN] } }));
    await resize(app, window, 1440);
    await go(window, '/settings/talk');
    const toggle = window.getByRole('switch', { name: 'Let it look things up on the web' });
    await expect(toggle).toBeChecked();
    const card = window.locator('[data-testid="talk-settings"]');
    await expect(card).toContainText('It can search the web and open the pages it finds');
    // Con la clave de API, lo que cobra Anthropic aparte.
    await expect(card.locator('[data-web-billing]')).toContainText(
      'Anthropic bills each web search on top of the tokens',
    );
    if (shotsDir) {
      await toggle.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shotsDir}/talk-web-setting-1440.png` });
    }
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect((await window.evaluate(() => globalThis.api.settings.getTalk())).webSearch).toBe(false);
    // TLK-H10: sin web, nada que cobrar por buscar.
    await expect(card.locator('[data-web-billing]')).toHaveCount(0);
    // TLK-H19: el motor elegido puede contestar (la clave está): «In use».
    await expect(card.locator('[data-engine="api-key"] [data-engine-state]')).toHaveText('In use');

    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(
      window.getByText(/It reads your library and its notes, nothing else\./),
    ).toBeVisible();
    await say(window, 'How long is Invented Harbor with its DLC?');
    const answer = window.locator('[data-answer]').last();
    await expect(answer.getByText(/Both are fan sites/)).toBeVisible();
    await expect(answer.locator('[data-looked-at]')).toHaveText(
      'Searched the library and the Plan for "harbor".',
    );
    await expect(answer.locator('[data-pages-chip]')).toHaveCount(0);
    await expect(window.locator('[data-sand-group="pages"]')).toHaveCount(0);
  });
});

test.describe('el ritmo de un turno', () => {
  test('todo de golpe al final: se escribe y acaba en menos de un segundo', async ({ talkApp }) => {
    const { samples } = await rhythmTurn(talkApp, RHYTHM_SCRIPTS.burst);
    expectChoreography(samples);
    const stats = rhythmStats(samples);
    // Ni de golpe (varios fotogramas) ni más allá del tope del final.
    expect(stats.writeMs).toBeGreaterThan(300);
    expect(stats.writeMs).toBeLessThanOrEqual(1200);
  });

  test('a golpes con pausas: un paso continuo, sin tirones', async ({ talkApp }) => {
    const { samples } = await rhythmTurn(talkApp, RHYTHM_SCRIPTS.batches);
    expectChoreography(samples);
  });

  test('arranque lento: lo dice y no se queda en blanco', async ({ talkApp }) => {
    const { window, samples } = await rhythmTurn(talkApp, RHYTHM_SCRIPTS.slowStart, 'local-claude');
    expectChoreography(samples);
    // Varios segundos sin nada: la actividad estuvo ahí todo el rato.
    const firstText = samples.findIndex((s) => s.len > 0);
    const waiting = samples.slice(
      samples.findIndex((s) => s.answers > 0),
      firstText,
    );
    expect(waiting.length).toBeGreaterThan(60);
    expect(waiting.every((s) => s.activity)).toBe(true);
    await expect(window.locator('[data-answer]')).toHaveCount(1);
  });

  test('herramientas y luego texto: el veredicto es el titular, las notas al final', async ({
    talkApp,
  }) => {
    const { window, samples } = await rhythmTurn(talkApp, RHYTHM_SCRIPTS.toolsThenText);
    expectChoreography(samples);
    const firstText = samples.find((s) => s.len > 0)!;
    expect(firstText.verdicts).toBe(1);
    expect(samples.at(-1)!.slips).toBe(1);
    await expect(window.locator('[data-answer] [data-note-slip]')).toContainText(
      'Comes back to short evenings.',
    );
  });

  test('cambiar de charla mientras contesta: nada se cuela ni se repite', async ({ talkApp }) => {
    const slow = [
      { text: 'A first long line that keeps on going for a while. '.repeat(6), every: 120 },
    ];
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [slow] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Tell me something long?');
    const text = window.locator('[data-answer] [data-answer-text]');
    await expect(text).toContainText('keeps on going');
    // A una charla nueva: vacía, sin la burbuja ni la respuesta de la otra.
    await window.getByRole('button', { name: 'New talk' }).first().click();
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();
    await expect(window.locator('[data-answer]')).toHaveCount(0);
    await expect(window.locator('[data-user-bubble]')).toHaveCount(0);
    // De vuelta: lo ya llegado está, sin volver a escribirse desde cero.
    await window
      .getByRole('navigation', { name: 'Talks on this PC' })
      .getByRole('link', { name: /Tell me something long/ })
      .click();
    await startRhythm(window);
    await expect(window.locator('[data-answer]')).toHaveCount(1);
    await window.waitForTimeout(100);
    const samples = await stopRhythm(window);
    const firstSeen = samples.find((s) => s.answers > 0);
    expect(firstSeen?.len ?? 0).toBeGreaterThan(20);
    await expect(window.locator('[data-user-bubble]')).toHaveCount(1);
  });

  test('con menos movimiento no hay efecto de escritura', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [RHYTHM_SCRIPTS.burst] } }),
    );
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await startRhythm(window);
    await say(window, 'How will Invented Lantern go for me?');
    await expect(window.locator('[data-answer][data-phase="settled"]')).toBeVisible();
    const stats = rhythmStats(await stopRhythm(window));
    // El texto sale según llega: de golpe, sin escribirse.
    expect(stats.writeMs).toBeLessThan(100);
  });

  test('un pronóstico que llega con el texto empezado espera a que acabe', async ({ talkApp }) => {
    const { samples } = await rhythmTurn(talkApp, RHYTHM_SCRIPTS.lateCall);
    expectChoreography(samples);
    const firstVerdict = samples.find((s) => s.verdicts > 0)!;
    expect(firstVerdict.len).toBe(rhythmStats(samples).finalLen);
  });
});

test.describe('fallos según el motor', () => {
  test('Claude Code sin sesión: la frase, el comando y «Try again»', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({
        engine: 'local-claude',
        // Sin clave: con ella, Talk contestaría con la clave (REC-H12).
        script: {
          apiKeyPresent: false,
          localClaude: { state: 'signed_out', version: '2.1.300' },
          turns: [TALK_TURN],
        },
      }),
    );
    await go(window, '/settings/talk');
    await expect(window.locator('[data-local-claude="signed_out"]')).toContainText('signed out');
    await expect(window.locator('[data-local-claude="signed_out"] code')).toHaveText('claude');
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello?');
    const alert = window.locator('[data-talk-error="claude_signed_out"]');
    await expect(alert).toContainText('signed out');
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('Claude Code que no está: lleva a Ajustes de Talk', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({
        engine: 'local-claude',
        script: { apiKeyPresent: false, localClaude: { state: 'missing' }, turns: [TALK_TURN] },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello?');
    const alert = window.locator('[data-talk-error="claude_missing"]');
    await expect(alert).toContainText("Claude Code isn't installed");
    await alert.getByRole('link', { name: 'Open Talk settings' }).click();
    await expect(window.locator('[data-local-claude="missing"]')).toContainText('not found');
    // TLK-H19: elegido pero sin poder contestar no es «In use».
    await expect(window.locator('[data-engine="local-claude"] [data-engine-state]')).toHaveText(
      'Chosen, not ready yet',
    );
  });

  test('REC-H12: Claude Code no está y la clave sí: contesta con la clave y Ajustes lo dice', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({
        engine: 'local-claude',
        script: { localClaude: { state: 'missing' }, turns: [TALK_TURN] },
      }),
    );
    await go(window, '/settings/talk');
    await expect(window.locator('[data-engine="api-key"] [data-engine-state]')).toHaveText(
      'In use',
    );
    await expect(window.locator('[data-engine-fallback]')).toContainText(
      'Claude Code isn’t ready on this PC, so Talk uses your API key',
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(window.getByText(/with your Anthropic API key/)).toBeVisible();
    await say(window, 'Hello?');
    await answered(window);
    await expect(window.locator('[data-talk-error]')).toHaveCount(0);
  });

  test('un modelo que la cuenta no tiene: lo dice y lleva a Ajustes de Talk', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({
        engine: 'local-claude',
        script: { turns: [[{ error: 'claude_model_rejected' }]] },
      }),
    );
    await go(window, '/settings/talk');
    const local = window.locator('[data-engine="local-claude"]');
    await local.getByRole('radio', { name: 'Opus 5.5' }).click();
    await expect(local.locator('[data-local-model-note]')).toContainText(
      'depends on your Claude plan',
    );
    // El control mide lo que su contenido, no lo ancho de la tarjeta.
    const group = local.getByRole('radiogroup', { name: 'Model for Claude Code' });
    const [groupBox, cardBox] = [await group.boundingBox(), await local.boundingBox()];
    expect(groupBox!.width).toBeLessThan(cardBox!.width - 40);

    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(
      window.getByText('Claude Opus 5.5, through the Claude Code on this PC'),
    ).toBeVisible();
    await say(window, 'Hello?');
    const alert = window.locator('[data-talk-error="claude_model_rejected"]');
    await expect(alert).toContainText("couldn't use the model chosen in Talk settings");
    await alert.getByRole('link', { name: 'Open Talk settings' }).click();
    await expect(window.getByRole('radiogroup', { name: 'Model for Claude Code' })).toBeVisible();
  });

  test('sin clave de API: lleva a Integrations', async ({ talkApp }) => {
    const { window } = await talkApp(
      talkOptions({
        engine: 'api-key',
        script: { apiKeyPresent: false, localClaude: { state: 'missing' }, turns: [TALK_TURN] },
      }),
    );
    await go(window, '/settings/talk');
    await expect(window.locator('[data-api-key="missing"]')).toContainText('No API key yet.');
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello?');
    const alert = window.locator('[data-talk-error="no_key"]');
    await expect(alert).toContainText('no Anthropic API key');
    await expect(alert.getByRole('link', { name: 'Open Settings → Integrations' })).toBeVisible();
  });
});

test.describe('el cielo', () => {
  const skyNote = (window: Page, text: string): Locator =>
    window.locator('[data-sky-note]', { hasText: text });

  test('mirar arriba y volver: la misma escena, inclinada', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ seedNotebook: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const stage = window.locator('[data-talk-stage]');
    await expect(stage).toHaveAttribute('data-talk-stage', 'shore');
    await window.locator('[data-look-up]').click();
    await expect(stage).toHaveAttribute('data-talk-stage', 'sky');
    await expect(window.getByRole('heading', { name: 'What it knows about you' })).toBeVisible();
    // Las tres constelaciones, con sus estrellas, y la leyenda.
    await expect(window.locator('[data-constellation]')).toHaveCount(3);
    await expect(window.locator('[data-sky-star]')).toHaveCount(2);
    await expect(window.getByText('Written by you')).toBeVisible();
    await expect(window.getByText('Nothing here yet.')).toHaveCount(1);
    // Volver deja la orilla como estaba (la charla sigue montada debajo).
    await window.getByRole('link', { name: 'Back to the shore' }).first().click();
    await expect(stage).toHaveAttribute('data-talk-stage', 'shore');
    await expect(window.getByRole('textbox', { name: 'Say something' })).toBeVisible();
  });

  test('escribir, reescribir, confirmar y apagar una nota', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ sky: true }));
    await go(window, '/talk/notebook');
    await expect(window.getByRole('heading', { name: 'What it knows about you' })).toBeVisible();
    await expect(window.getByText(/^6 notes, written in its own words\./)).toBeVisible();

    // Escribir una a mano.
    await window.getByRole('button', { name: 'Write a note yourself' }).click();
    await window.getByLabel('Your note, in your own words').fill('Plays co-op on Sundays.');
    await window.getByLabel('Which constellation').selectOption('where_you_are');
    await window.getByRole('button', { name: 'Put it in the sky' }).click();
    const mine = skyNote(window, 'Plays co-op on Sundays.');
    await expect(mine).toContainText('You wrote this one yourself');
    await expect(
      window.locator('[data-constellation="where_you_are"] [data-sky-note]', {
        hasText: 'Plays co-op on Sundays.',
      }),
    ).toHaveCount(1);

    // Lo que decía antes una nota reescrita.
    await expect(skyNote(window, 'Plays late on weekdays')).toContainText(
      /Before .+ it said: “Plays late, after everyone is asleep\.”/,
    );

    // Reescribir: Rewrite sale en la nota elegida (un clic en lo que dice).
    const slowId = await skyNote(window, 'Slow openings lose you.').getAttribute('data-sky-note');
    const slow = window.locator(`[data-sky-note="${slowId}"]`);
    await slow.getByText('Slow openings lose you.', { exact: true }).click();
    await slow.getByRole('button', { name: 'Rewrite' }).click();
    await slow
      .getByLabel('Rewrite this note')
      .fill('Slow openings lose you, unless the music is good.');
    await slow.getByRole('button', { name: 'Save' }).click();
    const rewritten = skyNote(window, 'Slow openings lose you, unless the music is good.');
    await expect(rewritten).toContainText('it said: “Slow openings lose you.”');

    // La nota que lleva tiempo sin mirarse pregunta; «Still true» la confirma.
    const stale = skyNote(window, 'Puts a game down when the map gets too big.');
    await expect(stale).toHaveAttribute('data-brightness', 'dim');
    await expect(stale).toContainText(/Not checked since .+\. Still true\?/);
    await stale.getByRole('button', { name: 'Still true' }).click();
    await expect(stale).toContainText('Checked today');
    await expect(stale).not.toContainText('Still true?');

    // Apagar, con una sola confirmación.
    const small = skyNote(window, 'Likes small places');
    await small.locator('[data-sky-star]').click();
    await small.getByRole('button', { name: 'Put it out' }).click();
    await expect(
      small.getByText('Put this star out? It stops using it from the next message.'),
    ).toBeVisible();
    await small.getByRole('button', { name: 'Put it out' }).click();
    await expect(skyNote(window, 'Likes small places')).toHaveCount(0);
  });

  test('un enlace a una nota la elige y la trae a la vista', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ sky: true }));
    await go(window, '/talk/notebook');
    const target = skyNote(window, 'Wants one quiet game going at a time.');
    const id = await target.getAttribute('data-sky-note');
    await go(window, '/talk');
    await go(window, `/talk/notebook#note-${id}`);
    await expect(target).toHaveAttribute('data-selected', 'true');
    await expect(target).toBeInViewport();
    await expect(target.getByRole('button', { name: 'Rewrite' })).toBeVisible();
  });

  test('el agua: el marcador, darlos por buenos o malos y «Tell it why»', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ sky: true, wrongCall: true }));
    await go(window, '/talk/notebook');
    // La pestaña de abajo baja al agua; ya en el agua, se va.
    const tab = window.getByRole('button', { name: 'Its calls are down on the water' });
    await expect(tab).toBeVisible();
    await tab.click();
    const water = window.locator('#water');
    await expect(water.getByRole('heading', { name: 'Its calls' })).toBeInViewport();
    await expect(tab).toBeHidden();

    const score = (label: string): Locator =>
      window.locator(`[data-call-score] [data-score="${label}"] dd`);
    await expect(score('reached the city')).toHaveText('1');
    await expect(score('went out')).toHaveText('1');
    await expect(score('still on the water')).toHaveText('2');
    await expect(window.locator('[data-water-zone]')).toHaveCount(3);

    // Darlo por bueno a mano: sube a la ciudad y lo dice.
    const tide = window.locator('[data-sky-call]', { hasText: 'Invented Tideglass' });
    await expect(tide).toHaveAttribute('data-zone', 'water');
    await expect(tide).toContainText(/Set on the water on /);
    await tide.getByRole('button', { name: 'It was right' }).click();
    const settled = window.locator('[data-sky-call]', { hasText: 'Invented Tideglass' });
    await expect(settled).toHaveAttribute('data-zone', 'city');
    await expect(settled.locator('[data-call-last]')).toHaveText(/^Right\. You said so on .+\.$/);
    await expect(score('reached the city')).toHaveText('2');
    await expect(score('still on the water')).toHaveText('1');
    // Las cajas abiertas no tienen nada que retirar.
    await expect(
      window.locator('[data-sky-call][data-zone="water"]').getByRole('button', {
        name: 'Take it back',
      }),
    ).toHaveCount(0);

    // La persona tiene la última palabra: cambia su veredicto al contrario…
    await settled.getByRole('button', { name: 'It was wrong' }).click();
    await expect(settled).toHaveAttribute('data-zone', 'out');
    await expect(settled.locator('[data-call-last]')).toHaveText(/^Wrong\. You said so on .+\.$/);
    await expect(score('reached the city')).toHaveText('1');
    await expect(score('went out')).toHaveText('2');
    await expect(score('still on the water')).toHaveText('1');
    // …y lo retira: vuelve al agua, abierto, como uno cualquiera.
    await settled.getByRole('button', { name: 'Take it back' }).click();
    await expect(settled).toHaveAttribute('data-zone', 'water');
    await expect(settled).toContainText(/Set on the water on /);
    await expect(settled.getByRole('button', { name: 'It was right' })).toBeVisible();
    await expect(settled.getByRole('button', { name: 'Take it back' })).toHaveCount(0);
    await expect(score('reached the city')).toHaveText('1');
    await expect(score('went out')).toHaveText('1');
    await expect(score('still on the water')).toHaveText('2');

    // Un fallo de la regla del que no se habló: «Tell it why» lleva a Talk
    // con su caja elegida y la frase empezada, sin enviar nada.
    const ember = window.locator('[data-sky-call]', { hasText: 'Invented Ember' });
    await expect(ember).toHaveAttribute('data-zone', 'out');
    // Lo que decidió la regla se puede cambiar, pero no retirar: no es suyo.
    await expect(ember.getByRole('button', { name: 'It was right' })).toBeVisible();
    await expect(ember.getByRole('button', { name: 'Take it back' })).toHaveCount(0);
    await ember.getByRole('button', { name: 'Tell it why' }).click();
    await expect(window.locator('[data-talk-stage]')).toHaveAttribute('data-talk-stage', 'shore');
    const composer = window.getByRole('textbox', { name: 'Say something' });
    await expect(composer).toHaveValue('You were wrong about Invented Ember. ');
    await expect(composer).toBeFocused();
    await expect(window.locator('[data-follow-up]')).toHaveAttribute('aria-pressed', 'true');
    await expect(window.locator('[data-answer]')).toHaveCount(0);
  });

  test('#water baja al agua; sin notas ni pronósticos, el cielo lo dice', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ library: 'empty' }));
    await go(window, '/talk/notebook#water');
    await expect(
      window.locator('#water').getByRole('heading', { name: 'Its calls' }),
    ).toBeInViewport();
    await expect(window.getByText('No calls yet.')).toBeVisible();
    await expect(window.getByText(/^Nothing yet\. It writes short notes here/)).toHaveCount(1);
    await expect(window.getByText('Nothing here yet.')).toHaveCount(3);
    await expect(
      window.getByText(
        'The notes and its calls sync to your other PCs; your talks stay on this one.',
        { exact: false },
      ),
    ).toBeVisible();
  });
});

test.describe('los pronósticos contra lo jugado', () => {
  test('al abrir Talk, un fallo se ve, se cuenta y propone hablarlo', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ wrongCall: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();

    // La regla lo resolvió al abrir: la línea de sus pronósticos lo cuenta. En
    // el agua de la ciudad no flota ningún juego (están en el agua del cuaderno).
    await expect(window.locator('[data-calls-line]')).toHaveText('Its calls: 1 went out');
    await expect(window.locator('[data-water-lantern]')).toHaveCount(0);

    // La primera caja del corro, con su farolillo apagado colgado: cogerla la
    // adelanta y la hace el juego de la charla, sin enviar nada.
    const box = window.locator('[data-follow-up]');
    await expect(window.locator('[data-camp] [data-starter]').first()).toHaveAttribute(
      'data-follow-up',
    );
    await expect(box).toContainText('It was wrong about Invented Ember. Tell it why?');
    await expect(window.locator(`[data-camp-box] [data-lantern="out"]`).first()).toBeVisible();
    await box.click();
    await expect(box).toHaveAttribute('aria-pressed', 'true');
    await expect(box).toContainText('Picked. Press again to put it back');
    const composer = window.getByRole('textbox', { name: 'Say something' });
    await expect(composer).toBeFocused();
    await expect(composer).toHaveValue('You were wrong about Invented Ember. ');
    await expect(window.locator('[data-answer]')).toHaveCount(0);

    // Tras un turno, ya se ha hablado: la caja no vuelve.
    await say(window, 'I got bored of the maps.');
    await expect(window.locator('[data-answer]').last()).toContainText('short evenings');
    await go(window, '/talk');
    await expect(window.locator('[data-starter]').first()).toBeVisible();
    await expect(window.locator('[data-follow-up]')).toHaveCount(0);
  });
});

test.describe('desde un juego', () => {
  test('la ficha y la caja ofrecen hablar de él, con lo que dijo', async ({ talkApp }) => {
    const { window, sandbox } = await talkApp(talkOptions({ seedNotebook: true }));
    const gameId = sandbox.gameIds.get('Invented Lantern');
    await go(window, `/games/${gameId}`);
    const entry = window.locator('[data-talk-entry]');
    await expect(entry).toContainText('What it told you');
    await expect(entry).toContainText('Short and kind: you will see it through.');
    await entry.getByRole('button', { name: 'Talk about this game' }).click();
    await expect(
      window.getByRole('heading', { name: 'Talk about Invented Lantern' }),
    ).toBeVisible();
    await say(window, 'Should I keep going?');
    await expect(window.locator('[data-verdict-statement]').last()).toHaveText(
      'You will finish this one.',
    );

    // La caja, en Home.
    await go(window, '/home');
    await window.getByRole('button', { name: 'Turn the box over', exact: true }).click();
    const box = window.locator('[data-box]');
    await expect(box.locator('[data-talk-entry]')).toContainText('What it told you');
    await box.getByRole('button', { name: 'Talk about this game' }).click();
    await expect(
      window.getByRole('heading', { name: 'Talk about Invented Lantern' }),
    ).toBeVisible();
  });
});

// ── El escritorio bajo la lámpara (fase 4) ──────────────────────────────────
//
// Buscar, renombrar y borrar charlas; la apertura con cajas; lo que miró, a la
// vista; el veredicto como resguardo; y lo pequeño: borrador por charla, punto
// sin leer, copiar, saltar al final, ↑ y lo que queda de caja.

const list = (page: Page): Locator => page.getByRole('navigation', { name: 'Talks on this PC' });
const searchBox = (page: Page): Locator =>
  page.getByRole('searchbox', { name: 'Search your talks' });
const composer = (page: Page): Locator => page.getByRole('textbox', { name: 'Say something' });
const answered = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-answer][data-phase="settled"]').last()).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
};
const newTalk = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New talk' }).first().click();
  await expect(page.locator('[data-opening-head]')).toBeVisible();
};
const rowOf = (page: Page, title: string | RegExp): Locator =>
  page.locator('[data-talk-row]').filter({ hasText: title });
/** Abre «Más» de una fila; la devuelve por su id (al renombrar o preguntar, el título no está). */
const openRowMenu = async (page: Page, title: string | RegExp): Promise<Locator> => {
  const id = await rowOf(page, title).getAttribute('data-talk-row');
  const row = page.locator(`[data-talk-row="${id}"]`);
  await row.hover();
  await row.getByRole('button', { name: /^More for/ }).click();
  return row;
};
const resizeTo = async (
  app: LaunchedApp['app'],
  page: Page,
  width: number,
  height: number,
): Promise<void> => {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await page.waitForFunction((w) => globalThis.innerWidth === w, width);
};

test.describe('el escritorio: las charlas', () => {
  test('buscar: título, mensaje, tildes, sin resultados, Esc, teclado y abrir en el mensaje', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({
        script: {
          turns: [
            [{ text: 'Short answer about the lighthouse.' }],
            [{ text: 'The kiln answer mentions a quiet harbour at the end of the road.' }],
            [{ text: 'Noted about the music.' }],
          ],
        },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Tell me about Invented Lantern');
    await answered(window);
    await newTalk(window);
    await say(window, 'A café crème question about Invented Kiln');
    await answered(window);
    await say(window, 'Also the soundtrack, is it good?');
    await answered(window);
    const results = window.locator('[data-search-result]');

    // En el título, con lo que casó marcado.
    await searchBox(window).fill('lantern');
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText('Tell me about Invented Lantern');
    await expect(results.first().locator('mark')).toHaveText(['Lantern']);

    // En un mensaje suyo: el trozo, marcado, sin «You:».
    await searchBox(window).fill('harbour');
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText('quiet harbour');
    await expect(results.first()).not.toContainText('You:');
    await expect(results.first().locator('mark').last()).toHaveText('harbour');

    // En un mensaje tuyo: «You:».
    await searchBox(window).fill('soundtrack');
    await expect(results.first()).toContainText('You: Also the soundtrack, is it good?');

    // Sin tildes ni mayúsculas.
    await searchBox(window).fill('CAFE CREME');
    await expect(results).toHaveCount(1);
    await expect(results.first().locator('mark')).toHaveText(['café', 'crème']);

    // Nada: una frase.
    await searchBox(window).fill('zeppelin');
    await expect(window.getByText('No talk mentions that.')).toBeVisible();

    // Esc borra y vuelve la lista por tiempo.
    await searchBox(window).press('Escape');
    await expect(searchBox(window)).toHaveValue('');
    await expect(list(window).getByRole('heading', { name: 'Today' })).toBeVisible();

    // Teclado: ↓ entra en los resultados y abrir lleva al mensaje, encendido.
    await searchBox(window).fill('harbour');
    await expect(results).toHaveCount(1);
    await searchBox(window).press('ArrowDown');
    await expect(results.first()).toBeFocused();
    await results.first().press('Enter');
    const lit = window.locator('[data-lit]');
    await expect(lit).toContainText('quiet harbour');
    await expect(lit).toBeInViewport();
    await expect(window.locator('[data-lit]')).toHaveCount(0, { timeout: 3_000 });

    // Enter en el buscador abre el primero.
    await newTalk(window);
    await searchBox(window).fill('lighthouse');
    await searchBox(window).press('Enter');
    await expect(
      window.getByRole('heading', { name: 'Tell me about Invented Lantern', level: 1 }),
    ).toBeVisible();
  });

  test('renombrar en la fila y en la cabecera', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ script: { turns: [[{ text: 'Fine.' }]] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'How was my week?');
    await answered(window);

    // En la fila: Enter guarda.
    const row = await openRowMenu(window, 'How was my week?');
    await window.getByRole('button', { name: 'Rename', exact: true }).click();
    const field = row.getByRole('textbox', { name: 'Talk title' });
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('maxlength', '60');
    await field.fill('My quiet week');
    await field.press('Enter');
    await expect(list(window).getByRole('link', { name: 'My quiet week' })).toBeVisible();
    await expect(window.getByRole('heading', { name: 'My quiet week', level: 1 })).toBeVisible();

    // En la cabecera: Esc deja lo que había; Enter guarda.
    await window.getByRole('button', { name: 'Rename this talk' }).click();
    const header = window.locator('[data-talk-header]');
    await header.getByRole('textbox', { name: 'Talk title' }).fill('Never mind');
    await header.getByRole('textbox', { name: 'Talk title' }).press('Escape');
    await expect(window.getByRole('heading', { name: 'My quiet week', level: 1 })).toBeVisible();
    await window.getByRole('heading', { name: 'My quiet week', level: 1 }).click();
    await header.getByRole('textbox', { name: 'Talk title' }).fill('Sunday evenings');
    await header.getByRole('textbox', { name: 'Talk title' }).press('Enter');
    await expect(window.getByRole('heading', { name: 'Sunday evenings', level: 1 })).toBeVisible();
    await expect(list(window).getByRole('link', { name: 'Sunday evenings' })).toBeVisible();
  });

  test('borrar: la fila pregunta, Keep, Delete, la abierta y la que contesta', async ({
    talkApp,
  }) => {
    const slow = [{ text: 'A long answer that keeps on going. '.repeat(30), every: 150 }];
    const { window } = await talkApp(
      talkOptions({
        seedNotebook: true,
        script: { turns: [[{ text: 'One.' }], [{ text: 'Two.' }], slow, [{ text: 'Four.' }]] },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'First talk');
    await answered(window);
    await newTalk(window);
    await say(window, 'Second talk');
    await answered(window);

    // Pregunta en la propia fila, con el foco en «Keep».
    let row = await openRowMenu(window, 'First talk');
    await window.getByRole('button', { name: 'Delete', exact: true }).click();
    const ask = row.getByRole('group', { name: 'Delete this talk?' });
    await expect(ask).toContainText('What it learned stays in the sky.');
    await expect(ask.getByRole('button', { name: 'Keep' })).toBeFocused();
    await ask.getByRole('button', { name: 'Keep' }).click();
    await expect(rowOf(window, 'First talk').getByRole('link')).toBeVisible();

    // Delete: la fila se recoge y se va.
    row = await openRowMenu(window, 'First talk');
    await window.getByRole('button', { name: 'Delete', exact: true }).click();
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(row).toHaveCount(0);
    await expect(rowOf(window, 'First talk')).toHaveCount(0);
    await expect(rowOf(window, 'Second talk')).toHaveCount(1);
    await expect(window.locator('[data-look-up]')).toContainText('2 notes');

    // La que está abierta, desde la cabecera: a una charla nueva.
    await window
      .locator('[data-talk-header]')
      .getByRole('button', { name: /^More for/ })
      .click();
    await window.getByRole('button', { name: 'Delete', exact: true }).click();
    await window
      .locator('[data-talk-header]')
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();
    await expect(window.locator('[data-talk-row]')).toHaveCount(0);

    // La que está contestando: se para, sin respuesta fantasma ni error.
    await say(window, 'Third talk');
    await expect(window.locator('[data-answer] [data-answer-text]')).toContainText('keeps on');
    await expect(rowOf(window, 'Third talk').locator('[data-talk-answering]')).toBeVisible();
    const third = await openRowMenu(window, 'Third talk');
    await window.getByRole('button', { name: 'Delete', exact: true }).click();
    await third.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(third).toHaveCount(0);
    await expect(rowOf(window, 'Third talk')).toHaveCount(0);
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();
    await window.waitForTimeout(1_200);
    await expect(window.locator('[data-talk-error]')).toHaveCount(0);
    await expect(window.locator('[data-answer]')).toHaveCount(0);
    await expect(window.locator('[data-talk-row]')).toHaveCount(0);
    // Y se puede seguir: lo siguiente funciona.
    await say(window, 'Fourth talk');
    await expect(window.locator('[data-answer]').last()).toContainText('Four.');
  });
});

test.describe('el escritorio: la apertura', () => {
  test('todo lo que se le puede pedir; coger una caja no manda y pasa a ser el juego de la charla', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(talkOptions({ seedNotebook: true }));
    // La arena va junto a la charla desde 1360 px (más estrecho, es un cajón).
    await resizeTo(app, window, 1440, 900);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    // Las cajas de pie (con un juego tuyo detrás) y las preguntas sin juego,
    // cada una con la etiqueta callada de su tipo.
    const boxes = window.locator('[data-camp] [data-starter]');
    await expect(boxes).toHaveCount(2);
    await expect(boxes.nth(0)).toContainText('Stuck in Invented Lantern? Tell me where.');
    await expect(boxes.nth(0)).toContainText('Help with a game');
    // La frase sale de la misma cuenta que pinta la app («Played yesterday»):
    // por días de juego (de 06:00 a 06:00), así que de madrugada «hoy» aún es
    // el día anterior.
    await expect(boxes.nth(0)).toContainText(
      `Played ${dayPhrase(playDayOf(daysAgo(LANTERN_LAST_PLAYED_DAYS)), playDayOf(new Date()))}`,
    );
    await expect(boxes.nth(1)).toContainText('What should I play after Invented Kiln?');
    await expect(boxes.nth(1)).toContainText(`Finished ${dayPhrase(daysAgo(KILN_FINISHED_DAYS))}`);
    const plan = window.locator('[data-starter="plan"]');
    await expect(plan).toContainText('Which one from my Plan should go next?');
    await expect(plan).toContainText('Your Plan');
    await expect(window.locator('[data-starter="discover"]')).toContainText(
      "Find me something I don't have.",
    );
    await expect(window.locator('[data-starter="month"]')).toContainText(/How was my \w+\?/);
    await expect(composer(window)).toHaveAttribute(
      'placeholder',
      'Ask me anything about games, yours or not',
    );

    // Coger una: la pregunta en la caja de escribir, con el foco; nada se manda.
    await boxes.nth(1).click();
    await expect(composer(window)).toHaveValue('What should I play after Invented Kiln?');
    await expect(composer(window)).toBeFocused();
    await expect(boxes.nth(1)).toHaveAttribute('aria-pressed', 'true');
    // La caja da un paso adelante y su dato lo dice.
    await expect(boxes.nth(1)).toContainText('Picked. Press again to put it back');
    await window.waitForTimeout(400);
    await expect(window.locator('[data-answer]')).toHaveCount(0);
    await expect(window.locator('[data-user-bubble]')).toHaveCount(0);
    await expect(window.locator('[data-talk-row]')).toHaveCount(0);

    // Pulsarla otra vez la devuelve y quita su pregunta (no tocada).
    await boxes.nth(1).click();
    await expect(boxes.nth(1)).toHaveAttribute('aria-pressed', 'false');
    await expect(composer(window)).toHaveValue('');
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();

    // Una pregunta sin juego también se coge (y no es el juego de la charla).
    await plan.click();
    await expect(composer(window)).toHaveValue('Which one from my Plan should go next?');
    // Coger una caja lleva el foco a la caja de escribir en el fotograma
    // siguiente: se espera a que llegue, o ese foco tardío le quita el suyo a
    // la caja de abajo y el Enter manda la pregunta en vez de cogerla.
    await expect(composer(window)).toBeFocused();
    // Otra la cambia; con Enter también se coge.
    await boxes.nth(1).focus();
    await window.keyboard.press('Enter');
    await expect(composer(window)).toHaveValue('What should I play after Invented Kiln?');
    await expect(plan).toHaveAttribute('aria-pressed', 'false');

    // Al mandar, la charla es de ese juego: la primera fila de la arena, a la
    // derecha, marcada como el juego de la charla; las cajas del corro se van.
    await composer(window).press('Enter');
    await answered(window);
    const kiln = window.locator('[data-sand]').getByRole('link', { name: 'Open Invented Kiln' });
    await expect(kiln).toBeVisible();
    await expect(kiln).toHaveAttribute('href', /#\/games\//);
    const first = window.locator('[data-sand-game]').first();
    await expect(first).toContainText('What this talk is about');
    await expect(first.locator('[data-sand-line]')).toHaveText(/^Beaten, 12h\. Last played /);
    await expect(window.locator('[data-starter]')).toHaveCount(0);
    await expect(window.locator('[data-camp-box]')).toHaveCount(0);
    const form = (await window.locator('form:has(#talk-composer)').boundingBox())!;
    const kilnBox = (await kiln.boundingBox())!;
    expect(kilnBox.x).toBeGreaterThan(form.x + form.width);
  });

  test('sin biblioteca: sin cajas, el titular de siempre y algo que no tengas', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(talkOptions({ library: 'empty' }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(window.getByRole('heading', { name: 'Talk about games' })).toBeVisible();
    await expect(window.getByText('I keep notes on what I learn about you')).toBeVisible();
    await expect(window.locator('[data-camp] [data-starter]')).toHaveCount(0);
    await expect(window.locator('[data-starter]')).toHaveCount(1);
    await expect(window.locator('[data-starter="discover"]')).toBeVisible();
  });
});

test.describe('el escritorio: una respuesta', () => {
  test('lo que miró sale de la estantería y se queda; el resguardo con carátula', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ seedNotebook: true, library: 'wide', script: { turns: [RICH_TURN] } }),
    );
    // La arena va junto a la charla desde 1360 px (más estrecho, es un cajón).
    await resizeTo(app, window, 1440, 900);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await startRhythm(window);
    await say(window, 'Will I finish Invented Lantern this time?');
    const answer = window.locator('[data-answer]').last();
    // Mientras trabaja, antes del texto, ya hay carátulas.
    await expect(answer.locator('[data-looked-game]').first()).toBeVisible();
    await expect(answer.locator('[data-answer-text]')).toHaveCount(0);
    await answered(window);
    const samples = await stopRhythm(window);
    expect(samples.filter((s) => s.answers > 1)).toHaveLength(0);
    // Seis como mucho, luego «+N»; cada una lleva a su juego.
    await expect(answer.locator('[data-looked-game]')).toHaveCount(6);
    await expect(answer.locator('[data-looked-covers]')).toContainText(/\+\d/);
    await expect(answer.locator('[data-looked-game] a').first()).toHaveAttribute(
      'href',
      /#\/games\//,
    );
    // El farolillo: la caja del juego con su luz, el titular, la frase y su estado.
    const stub = answer.locator('[data-verdict]');
    await expect(stub.locator('[data-lantern-game]')).toHaveCount(1);
    await expect(stub.locator('[data-lantern="lit"]')).toHaveCount(1);
    await expect(stub.getByRole('heading', { name: "You'll like this one." })).toBeVisible();
    await expect(stub.locator('[data-lantern-state="open"]')).toHaveText(
      'On the water since tonight. It reaches the city if it was right.',
    );

    // En la arena, a la derecha: las que miró, una fila cada una (seis a la
    // vista y un botón con el resto), con su estado en cifras.
    const rows = window.locator('[data-sand-game]');
    await expect(rows).toHaveCount(6);
    const showAll = window.locator('[data-sand-group="games"]').getByRole('button', {
      name: /^Show all \d+$/,
    });
    await expect(showAll).toBeVisible();
    const total = Number((await showAll.textContent())!.replace(/\D/g, ''));
    expect(total).toBeGreaterThan(6);
    await showAll.click();
    await expect(rows).toHaveCount(total);
    await expect(
      window
        .locator('[data-sand-game]')
        .filter({ hasText: 'Invented Kiln' })
        .locator('[data-sand-line]'),
    ).toHaveText(/^Beaten, 12h\./);

    // Guardada: la misma fila, quieta.
    await newTalk(window);
    await list(window)
      .getByRole('link', { name: /Will I finish/ })
      .click();
    const saved = window.locator('[data-answer]').last();
    await expect(saved.locator('[data-looked-game]')).toHaveCount(6);
    await expect(saved.locator('[data-verdict] [data-lantern-game]')).toHaveCount(1);
    await expect(window.locator('[data-sand-game]')).toHaveCount(6);
  });

  test('un farolillo sin juego sigue compuesto; la nota nueva sube al cielo al acabar', async ({
    talkApp,
  }) => {
    const nowhere = [
      {
        tool: 'record_call',
        input: { title: 'Invented Nowhere', stance: 'wont_like', statement: 'Too long for you.' },
      },
      {
        tool: 'add_note',
        input: { section: 'wears_you_out', text: 'Long maps tire you.', origin: 'talk' },
      },
      { text: 'Probably not this one.' },
    ];
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [nowhere] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'What about Invented Nowhere?');
    await answered(window);
    const stub = window.locator('[data-answer] [data-verdict]');
    await expect(stub).toContainText('Its call on Invented Nowhere');
    await expect(stub.getByRole('heading', { name: 'Probably not for you.' })).toBeVisible();
    // Sin juego en la biblioteca: un farolillo de papel con el título escrito.
    await expect(stub.locator('[data-lantern-game]')).toHaveCount(0);
    await expect(stub.locator('[data-lantern]')).toContainText('Invented Nowhere');
    // La nota nueva sale bajo el texto cuando su chispa llega al cielo.
    const line = window.locator('[data-answer] [data-note-slip]', {
      hasText: 'Long maps tire you.',
    });
    await expect(line).toBeVisible();
    await expect(line).toContainText('New in the sky');
    const id = await line.getAttribute('data-note-slip');
    await expect(line.getByRole('link', { name: 'See it in the sky' })).toHaveAttribute(
      'href',
      `#/talk/notebook#note-${id}`,
    );
    await expect(window.locator(`[data-star="${id}"]`)).toBeVisible();
  });
});

test.describe('la arena: lo que trae la charla', () => {
  /** El catálogo del alta, sin red: el test contesta. */
  const offlineCatalog = async (app: LaunchedApp['app']): Promise<void> => {
    await app.evaluate(({ ipcMain }) => {
      for (const channel of ['igdb:search', 'igdb:searchSteam', 'igdb:getById']) {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, () => (channel === 'igdb:getById' ? null : []));
      }
    });
  };

  /** Los tres turnos de la charla sobre un juego que no tienes. */
  const outsideTalk = async (page: Page): Promise<void> => {
    await nav(page).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(page, 'Is Invented Meridian worth a try?');
    await answered(page);
    await say(page, 'Is it like anything I finished?');
    await answered(page);
    await say(page, 'And with the expansions?');
    await answered(page);
  };

  test('juegos de fuera: tarjetas bajo la respuesta, todos en la arena, su ficha y Add to Plan ya elegido', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: OUTSIDE_TURNS } }),
    );
    await resizeTo(app, window, 1680, 1000);
    await offlineCatalog(app);
    await outsideTalk(window);
    const sand = window.locator('[data-sand]');
    await expect(sand.getByRole('heading', { name: 'On the sand' })).toBeVisible();

    // Bajo la segunda respuesta, los cuatro que puso delante, en su orden: uno
    // tuyo, uno del Plan y dos de fuera (uno sin portada), cada uno con su
    // razón, dónde está y su acción a la vista.
    const cards = window.locator('[data-answer]').nth(1).locator('[data-shown-game]');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toHaveAttribute('data-shown-game', 'library');
    await expect(cards.nth(0)).toContainText('Invented Kiln');
    await expect(cards.nth(0)).toContainText('You finished it in four evenings: the same rhythm.');
    await expect(cards.nth(0)).toContainText('In your library');
    await expect(cards.nth(0).getByRole('link', { name: 'Open Invented Kiln' })).toHaveAttribute(
      'href',
      /#\/games\//,
    );
    await expect(cards.nth(1)).toHaveAttribute('data-shown-game', 'plan');
    await expect(cards.nth(1)).toContainText('On your Plan');
    await expect(cards.nth(1).getByRole('link', { name: 'Open Invented Harbor' })).toHaveAttribute(
      'href',
      /#\/plan\//,
    );
    await expect(cards.nth(2)).toHaveAttribute('data-shown-game', 'outside');
    await expect(cards.nth(2)).toContainText('Invented Quayside');
    await expect(cards.nth(2)).toContainText('2023 · Adventure');
    await expect(cards.nth(2)).toContainText('Not in Afterplay');
    await expect(cards.nth(2).getByRole('button', { name: 'Add to Plan' })).toBeVisible();
    await expect(cards.nth(3)).toContainText('Invented Lowtide');
    await expect(cards.nth(3).locator('[data-sand-cover]')).toHaveAttribute(
      'data-sand-cover',
      'outline',
    );
    await expect(window.locator('[data-answer]').nth(0).locator('[data-shown-game]')).toHaveCount(
      1,
    );

    // La fila de la charla, a la izquierda, lleva la carátula del juego del
    // que trata (el primero que puso delante, aquí uno de fuera), no una losa.
    const row = rowOf(window, 'Is Invented Meridian worth a try?');
    await expect(row.locator('[data-talk-cover="outside"]')).toHaveCount(1);
    await expect(row.locator('[data-talk-cover="none"]')).toHaveCount(0);

    // En la arena, TODOS los de fuera que trajo la charla, lo más nuevo primero.
    const outside = sand.locator('[data-sand-outside]');
    await expect(outside).toHaveCount(3);
    await expect(outside.nth(0)).toContainText('Invented Quayside');
    await expect(outside.nth(1)).toContainText('Invented Lowtide');
    await expect(outside.nth(2)).toContainText(OUTSIDE_TITLE);
    // Lo suyo, con cifras: lo que miró y lo que puso delante.
    await expect(sand.locator('[data-sand-game]')).toHaveCount(2);
    await expect(sand.locator('[data-sand-game]').nth(0).locator('[data-sand-line]')).toHaveText(
      /^Beaten, 12h\. Last played /,
    );
    // Las páginas: una por dirección (una se leyó dos veces), lo más nuevo
    // primero, el sitio delante y el camino si el título solo dice el sitio.
    const pages = sand.locator('a[data-sand-page]');
    await expect(pages).toHaveCount(5);
    await expect(pages.nth(0)).toHaveText(/^forum\.example\.net/);
    await expect(pages.nth(4)).toHaveText(/^pressroom\.example\s*\/meridian\/launch-notes$/);
    // Lo que guardó: la nota y el pronóstico, cada uno a su sitio.
    const kept = sand.locator('[data-sand-group="kept"]');
    await expect(kept.locator('[data-sand-kept="note"]')).toHaveAttribute(
      'href',
      /#\/talk\/notebook#note-/,
    );
    await expect(kept.locator('[data-sand-kept="call"]')).toHaveAttribute(
      'href',
      '#/talk/notebook#water',
    );
    // Tus pasos: saltar a una pregunta la trae y la enciende un momento.
    const steps = sand.locator('[data-sand-step]');
    await expect(steps).toHaveCount(3);
    await steps.nth(0).click();
    const question = window.locator('[data-user-bubble]').first();
    await expect(question).toBeInViewport();
    await expect(question).toHaveAttribute('data-lit', 'true');
    // El chip de la segunda respuesta marca las suyas.
    await window.locator('[data-answer]').nth(1).locator('[data-pages-chip]').click();
    await expect(sand.locator('a[data-sand-page][data-marked]')).toHaveCount(3);

    // Su ficha corta, sin salir de la charla: lo que dice el catálogo.
    await outside.nth(2).getByRole('button', { name: OUTSIDE_TITLE }).click();
    const sheet = window.locator('[data-catalog-sheet]');
    await expect(sheet.getByRole('heading', { name: OUTSIDE_TITLE })).toBeVisible();
    await expect(sheet).toContainText('18h 30m main story · 26h with extras · 41h for everything');
    await expect(sheet).toContainText('Critics 82/100 · Players 77/100');
    await expect(sheet).toContainText('14 Mar 2025');
    await expect(sheet).toContainText('A lighthouse keeper maps a coast');
    // «Add to Plan» abre el alta del Plan con el juego YA elegido (sin buscar).
    await sheet.getByRole('button', { name: 'Add to Plan' }).click();
    await expect(sheet).toHaveCount(0);
    const dialog = window.getByRole('dialog');
    await expect(dialog).toContainText(OUTSIDE_TITLE);
    await expect(dialog.getByRole('textbox', { name: 'Search a game' })).toHaveCount(0);
    await window.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // Y desde una tarjeta, igual.
    await cards.nth(3).getByRole('button', { name: 'Add to Plan' }).click();
    await expect(window.getByRole('dialog')).toContainText('Invented Lowtide');
    await expect(
      window.getByRole('dialog').getByRole('textbox', { name: 'Search a game' }),
    ).toHaveCount(0);
    await window.keyboard.press('Escape');
    await expect(window.getByRole('dialog')).toHaveCount(0);
    await expect(window.getByRole('button', { name: 'On the sand, 12' })).toBeHidden();
  });

  test('una charla de antes: el de fuera que ya está en el Plan es una fila; el otro se busca por su título', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(talkOptions({ oldTalk: true }));
    await resizeTo(app, window, 1440, 900);
    await offlineCatalog(app);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await list(window).getByRole('link', { name: OLD_TALK_TITLE }).click();
    const sand = window.locator('[data-sand]');
    await expect(sand.locator('[data-sand-game]')).toHaveCount(1);
    await expect(sand.locator('[data-sand-game]')).toContainText('Invented Harbor');
    await expect(sand.locator('[data-sand-line]')).toHaveText(
      'On your Plan. About 11h for the main story.',
    );
    const outside = sand.locator('[data-sand-outside]');
    await expect(outside).toHaveCount(1);
    await expect(outside).toContainText(OLD_OUTSIDE_TITLE);
    // Sin id de catálogo no hay ficha que abrir: el título es texto.
    await expect(outside.locator('[data-sand-outside-open]')).toHaveCount(0);
    await outside.getByRole('button', { name: 'Add to Plan' }).click();
    await expect(
      window.getByRole('dialog').getByRole('textbox', { name: 'Search a game' }),
    ).toHaveValue(OLD_OUTSIDE_TITLE);
    await window.keyboard.press('Escape');
    await expect(sand.locator('[data-sand-step]')).toHaveCount(2);
  });

  test('sin nada traído, la charla va sola en medio; con tres preguntas salen los pasos', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ script: { turns: [[{ text: 'Just talking.' }]] } }),
    );
    await resizeTo(app, window, 1440, 900);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello there');
    await answered(window);
    await say(window, 'Still here?');
    await answered(window);
    await expect(window.locator('[data-sand]')).toHaveCount(0);
    // En medio del sitio a la derecha de la lista.
    const main = (await window.locator('[data-talk-column]').locator('..').boundingBox())!;
    const column = (await window.locator('[data-talk-column]').boundingBox())!;
    const left = column.x - main.x;
    const right = main.x + main.width - (column.x + column.width);
    expect(Math.abs(left - right)).toBeLessThan(4);
    // La tercera pregunta trae la arena (solo los pasos), y ya se queda.
    await say(window, 'One more thing');
    await answered(window);
    const sand = window.locator('[data-sand]');
    await expect(sand.locator('[data-sand-step]')).toHaveCount(3);
    await expect(sand.locator('[data-sand-group="pages"]')).toHaveCount(0);
  });

  test('el grupo va centrado a 2560 px; por debajo de 1100, la arena es un cajón', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: OUTSIDE_TURNS } }),
    );
    await resizeTo(app, window, 1680, 1000);
    await outsideTalk(window);
    await resizeTo(app, window, 2560, 1300);
    // An X11 desktop does not let a window be wider than its screen (Windows
    // does): on a 1920 px test machine the window never gets there, and what
    // follows would measure another layout.
    test.skip(
      (await window.evaluate(() => innerWidth)) < 2400,
      'this desktop keeps windows inside a screen narrower than 2560 px',
    );
    const main = (await window.locator('[data-talk-column]').locator('..').boundingBox())!;
    const column = (await window.locator('[data-talk-column]').boundingBox())!;
    const sandBox = (await window.locator('[data-sand]').boundingBox())!;
    const left = column.x - main.x;
    const right = main.x + main.width - (sandBox.x + sandBox.width);
    expect(Math.abs(left - right)).toBeLessThan(4);
    expect(sandBox.x).toBeGreaterThan(column.x + column.width);
    expect(sandBox.width).toBeLessThanOrEqual(440);

    // Ventanas medianas: desde 1360, la arena junto al hilo; de 1100 a 1359, un
    // cajón, con «Other nights» aún en columna y el hilo con sitio.
    const threadWidth = async (): Promise<number> =>
      (await window.locator('[data-thread-scroll] > div').first().boundingBox())!.width;
    await resizeTo(app, window, 1360, 900);
    await expect(window.locator('[data-sand]')).toBeVisible();
    await expect(window.locator('[data-sand-button]')).toBeHidden();
    console.log(`[arena] hilo a 1360: ${await threadWidth()} px`);
    await resizeTo(app, window, 1300, 900);
    await expect(window.locator('[data-sand]')).toBeHidden();
    await expect(window.getByRole('button', { name: 'On the sand, 12' })).toBeVisible();
    await expect(window.locator('#talk-earlier')).toBeVisible();
    await expect(window.getByRole('button', { name: 'Other nights' })).toBeHidden();
    const width1300 = await threadWidth();
    console.log(`[arena] hilo a 1300: ${width1300} px`);
    expect(width1300).toBeGreaterThanOrEqual(600);

    await resizeTo(app, window, 1040, 800);
    const sand = window.locator('[data-sand]');
    await expect(sand).toBeHidden();
    const button = window.getByRole('button', { name: 'On the sand, 12' });
    await button.click();
    await expect(sand).toBeVisible();
    await expect(sand.getByRole('heading', { name: 'On the sand' })).toBeFocused();
    await window.keyboard.press('Escape');
    await expect(sand).toBeHidden();
    await expect(button).toBeFocused();
    // El chip abre el cajón en las páginas.
    await window.locator('[data-answer]').nth(1).locator('[data-pages-chip]').click();
    await expect(sand).toBeVisible();
    await expect(sand.locator('a[data-sand-page]').first()).toBeInViewport();
  });
});

test.describe('la orilla: el teclado', () => {
  test('las estrellas se alcanzan con Tab y su tooltip se abre con el foco', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(talkOptions({ seedNotebook: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(window.locator('[data-star]')).toHaveCount(2);
    // El orden: la pestaña de «Look up», las estrellas (por constelación) y
    // la línea de sus pronósticos.
    await window.locator('[data-look-up]').focus();
    await window.keyboard.press('Tab');
    const first = window.locator('[data-star]').first();
    await expect(first).toBeFocused();
    await expect(window.getByText('Likes small places you can learn by heart.')).toBeVisible();
    await window.keyboard.press('Tab');
    await expect(window.locator('[data-star]').nth(1)).toBeFocused();
    await expect(window.getByText('Slow openings lose you.')).toBeVisible();
    await window.keyboard.press('Tab');
    await expect(window.locator('[data-calls-line]')).toBeFocused();
    // Enter en una estrella lleva al cielo, a esa nota.
    await window.keyboard.press('Shift+Tab');
    await expect(window.locator('[data-star]').nth(1)).toBeFocused();
    const id = await window.locator('[data-star]').nth(1).getAttribute('data-star');
    await window.keyboard.press('Enter');
    await window.waitForFunction((note) => globalThis.location.hash.endsWith(`#note-${note}`), id);
  });
});

test.describe('la orilla: una respuesta en la escena', () => {
  test('las notas que usó: sus estrellas se encienden y quedan, calladas, bajo la respuesta', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [USED_TURN] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Would I enjoy going back to Invented Kiln?');
    await expect(window.locator('[data-star][data-star-state="lit"]').first()).toBeVisible();
    await answered(window);
    const remembered = window.locator('[data-answer] [data-remembered]');
    await expect(remembered).toContainText('It remembered');
    await expect(remembered.locator('[data-remembered-note]')).toHaveCount(2);
    await expect(window.locator('[data-answer] [data-note-slip]')).toHaveCount(0);
    await expect(window.locator('[data-look-up]')).toContainText('2 notes');
  });

  test('el pronóstico y la estrella nuevos, solo al acabar, y en ese orden', async ({
    talkApp,
  }) => {
    const turn = [
      { wait: 900 },
      { tool: 'search_library', input: { query: 'lantern' } },
      { wait: 600 },
      // Un pronóstico de OTRO juego que el que ya tiene uno abierto (Invented
      // Lantern, sembrado): del mismo no nacería otro, cambiaría el que hay.
      ...TALK_TURN.filter((step) => !('text' in step)).map((step) =>
        step.tool === 'record_call'
          ? { ...step, input: { ...step.input, title: 'Invented Nowhere' } }
          : step,
      ),
      {
        text: 'You played it three evenings running and came back each time. '.repeat(3),
        every: 40,
      },
    ];
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [turn] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await expect(window.locator('[data-calls-line]')).toHaveText('Its calls: 1 on the water');

    // Lo que se ve en cada fotograma: la fase, y si el pronóstico y la estrella nuevos ya cuentan.
    await window.evaluate(() => {
      const store = globalThis as unknown as { __shore?: { samples: unknown[]; stop: boolean } };
      const sampler = { samples: [] as unknown[], stop: false };
      store.__shore = sampler;
      const tick = (): void => {
        const answer = [...document.querySelectorAll('[data-answer]')].at(-1);
        sampler.samples.push({
          phase: answer?.getAttribute('data-phase') ?? null,
          stars: document.querySelectorAll('[data-star]:not([data-star-state="held"])').length,
          line: document.querySelector('[data-calls-line]')?.textContent ?? '',
          notes: document.querySelector('[data-notes-count]')?.textContent ?? '',
          slips: answer?.querySelectorAll('[data-note-slip]').length ?? 0,
        });
        if (!sampler.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await say(window, 'Will I finish Invented Lantern?');
    await expect(window.locator('[data-answer][data-landed]')).toBeVisible({ timeout: 20_000 });
    const samples = (await window.evaluate(() => {
      const sampler = (globalThis as unknown as { __shore?: { samples: unknown[]; stop: boolean } })
        .__shore!;
      sampler.stop = true;
      return sampler.samples;
    })) as {
      phase: string | null;
      stars: number;
      line: string;
      notes: string;
      slips: number;
    }[];

    // Mientras escribe, ni el pronóstico nuevo en la cuenta ni la estrella nueva en el cielo.
    for (const s of samples.filter((x) => x.phase === 'waiting' || x.phase === 'writing')) {
      expect(s.stars).toBe(2);
      expect(s.line).toBe('Its calls: 1 on the water');
      expect(s.notes).toBe('2 notes');
    }
    // Al acabar: primero el pronóstico; luego la línea de la nota, y de ella la
    // chispa a su estrella. Las cuentas cambian a la vez que llegan.
    const lanternAt = samples.findIndex((s) => s.line === 'Its calls: 2 on the water');
    const starAt = samples.findIndex((s) => s.stars === 3);
    expect(lanternAt).toBeGreaterThan(0);
    expect(starAt).toBeGreaterThan(lanternAt);
    expect(samples[starAt]!.notes).toBe('3 notes');
    expect(samples[starAt - 1]!.notes).toBe('2 notes');
    // La línea de la nota salió antes de que su estrella naciera.
    expect(samples[starAt - 1]!.slips).toBe(1);
    expect(samples.findIndex((s) => s.slips > 0)).toBeGreaterThanOrEqual(lanternAt);
    // Y la charla, en «Other nights», con su luz de hoy.
    await expect(
      rowOf(window, 'Will I finish Invented Lantern?').locator('[data-row-light]'),
    ).toHaveAttribute('data-row-light', 'bright');
  });

  test('otro pronóstico del mismo juego no suma: cambia el que había, y la cuenta no se mueve', async ({
    talkApp,
  }) => {
    // El cuaderno sembrado ya tiene uno abierto de Invented Lantern.
    const { window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [TALK_TURN] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const line = window.locator('[data-calls-line]');
    await expect(line).toHaveText('Its calls: 1 on the water');
    await window.evaluate(() => {
      const store = globalThis as unknown as { __lines?: Set<string>; __stop?: boolean };
      const lines = new Set<string>();
      store.__lines = lines;
      const tick = (): void => {
        lines.add(document.querySelector('[data-calls-line]')?.textContent ?? '');
        if (!store.__stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await say(window, 'Will I finish Invented Lantern?');
    await expect(window.locator('[data-answer][data-landed]')).toBeVisible({ timeout: 20_000 });
    const seen = await window.evaluate(() => {
      const store = globalThis as unknown as { __lines?: Set<string>; __stop?: boolean };
      store.__stop = true;
      return [...(store.__lines ?? [])];
    });
    expect(seen).toEqual(['Its calls: 1 on the water']);
    // En el agua del cuaderno, uno solo de ese juego, con lo que dijo ahora.
    await go(window, '/talk/notebook#water');
    const water = window.locator('#water');
    await expect(water.getByText('You will finish this one.')).toHaveCount(1);
    await expect(water.getByText('Short and kind: you will see it through.')).toHaveCount(0);
  });

  test('la luz de una charla late mientras contesta y queda brillante hoy', async ({ talkApp }) => {
    const slow = [{ text: 'Slowly, word by word. '.repeat(12), every: 80 }];
    const { window } = await talkApp(talkOptions({ script: { turns: [slow] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Take your time');
    const light = rowOf(window, 'Take your time').locator('[data-row-light]');
    await expect(light).toHaveAttribute('data-row-light', 'pulse');
    await answered(window);
    await expect(light).toHaveAttribute('data-row-light', 'bright');
    // La apertura ya no lleva línea callada bajo el titular.
    await newTalk(window);
    await expect(window.locator('[data-opening-head] p')).toHaveCount(0);
  });
});

test.describe('el escritorio: lo pequeño', () => {
  test('borrador por charla, ↑ trae lo último, y cuánto queda cerca del tope', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(talkOptions({ script: { turns: [[{ text: 'Sure.' }]] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Remember this line');
    await answered(window);
    // ↑ con la caja vacía: tu último mensaje.
    await composer(window).focus();
    await composer(window).press('ArrowUp');
    await expect(composer(window)).toHaveValue('Remember this line');
    // El cursor va al final en el fotograma siguiente.
    await window.waitForTimeout(100);
    // Un borrador es de su charla.
    await composer(window).fill('half a thought');
    await newTalk(window);
    await expect(composer(window)).toHaveValue('');
    await composer(window).fill('a new beginning');
    await list(window).getByRole('link', { name: 'Remember this line' }).click();
    await expect(composer(window)).toHaveValue('half a thought');
    await newTalk(window);
    await expect(composer(window)).toHaveValue('a new beginning');
    // Cerca del tope, cuántas quedan.
    await expect(window.locator('[data-chars-left]')).toHaveCount(0);
    await composer(window).fill('x'.repeat(7_700));
    await expect(window.locator('[data-chars-left]')).toHaveText('300 characters left.');
  });

  test('una respuesta que acaba en otra charla deja su punto hasta abrirla', async ({
    talkApp,
  }) => {
    // La respuesta espera a que el test abra la compuerta: no puede acabar
    // antes de que se compruebe que sigue contestando.
    const slow = [
      { text: 'Thinking it through slowly. ', every: 20 },
      { gate: 'finish' },
      { text: 'And done.', every: 20 },
    ];
    const { window, sandbox } = await talkApp(talkOptions({ script: { turns: [slow] } }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Take your time');
    await expect(window.locator('[data-answer] [data-answer-text]')).toContainText('Thinking');
    await newTalk(window);
    const row = rowOf(window, 'Take your time');
    await expect(row.locator('[data-talk-answering]')).toBeVisible();
    openGate(sandbox, 'finish');
    await expect(row.locator('[data-talk-unread]')).toBeVisible({ timeout: 15_000 });
    await expect(row.locator('[data-talk-answering]')).toHaveCount(0);
    await row.getByRole('link').click();
    await expect(window.locator('[data-answer]')).toContainText('slowly');
    await expect(row.locator('[data-talk-unread]')).toHaveCount(0);
  });

  test('copiar una respuesta', async ({ talkApp }) => {
    const { app, window } = await talkApp(
      talkOptions({ script: { turns: [[{ text: 'Copy me, word for word.' }]] } }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Say something to copy');
    await answered(window);
    const answer = window.locator('[data-answer]').last();
    const copy = answer.locator('[data-copy-answer]');
    // A la vista sin pasar el ratón (nada solo al pasar por encima).
    await window.mouse.move(0, 0);
    await expect(copy).toBeVisible();
    await expect(copy).toHaveCSS('opacity', '1');
    await answer.hover();
    await copy.click();
    await expect(copy).toHaveText('Copied');
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(
      'Copy me, word for word.',
    );
    await expect(copy).toHaveText('Copy', { timeout: 3_000 });
  });

  test('una respuesta con titular lo lleva en la letra de los titulares; sin él, no se inventa', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({
        script: {
          turns: [
            [{ text: '# Go with Invented Kiln.\n\nIt fits the evenings you have had this month.' }],
            [{ text: 'Just a plain answer.' }],
          ],
        },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Which one next?');
    await answered(window);
    const first = window.locator('[data-answer]').last();
    await expect(first.locator('[data-answer-headline]')).toHaveText('Go with Invented Kiln.');
    await expect(first.locator('[data-answer-text]')).toContainText('It fits the evenings');
    // Lo tuyo, azul de luna, a la derecha; lo suyo, a todo lo ancho de la columna.
    await expect(window.locator('[data-user-bubble]').first()).toBeVisible();
    await say(window, 'And without a headline?');
    await answered(window);
    await expect(
      window.locator('[data-answer]').last().locator('[data-answer-headline]'),
    ).toHaveCount(0);
  });

  test('saltar al final cuando hay algo nuevo debajo', async ({ talkApp }) => {
    const long = (n: number): { text: string; every?: number }[] => [
      { text: `Answer ${n}. ` + 'A paragraph that takes room on the page. '.repeat(14) },
    ];
    const slow = [{ text: 'The last answer arrives slowly. '.repeat(40), every: 80 }];
    const { app, window } = await talkApp(
      talkOptions({ script: { turns: [long(1), long(2), long(3), slow] } }),
    );
    await resizeTo(app, window, 1440, 820);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    for (const text of ['One?', 'Two?', 'Three?']) {
      await say(window, text);
      await answered(window);
    }
    await say(window, 'Four?');
    await expect(window.locator('[data-answer] [data-answer-text]').last()).toContainText(
      'arrives slowly',
    );
    // Sube a leer: nada lo baja, y aparece el atajo.
    const thread = window.locator('[data-thread-scroll]');
    await thread.hover();
    await window.mouse.wheel(0, -3_000);
    const pill = window.locator('[data-jump-latest]');
    await expect(pill).toHaveText('Answering below');
    const top = await thread.evaluate((el) => el.scrollTop);
    await window.waitForTimeout(400);
    expect(await thread.evaluate((el) => el.scrollTop)).toBe(top);
    // El atajo baja al final y se va.
    await pill.click();
    await expect(pill).toHaveCount(0);
    await expect
      .poll(() => thread.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
      .toBeLessThan(96);
  });
});

test.describe('las manos: hace cosas en Afterplay, y todo se deshace', () => {
  const shots = process.env.TALK_ARENA_SHOTS_DIR;

  /** Lo que tiene el Plan ahora (títulos), y Up next en su orden. */
  const plan = async (page: Page): Promise<{ titles: string[]; upNext: string[] }> =>
    page.evaluate(async () => {
      const planned = await globalThis.api.games.getPlanned();
      const pinned = planned
        .filter((game) => game.planPinnedAt !== null)
        .sort((a, b) => Number(a.planPinnedAt) - Number(b.planPinnedAt));
      return {
        titles: planned.map((game) => game.title),
        upNext: pinned.map((game) => game.title),
      };
    });
  const lanternOf = async (page: Page): Promise<{ notes: string | null; states: string[] }> =>
    page.evaluate(async () => {
      const all = await globalThis.api.games.getAll();
      const id = all.find((game) => game.title === 'Invented Lantern')?.id;
      const game = id ? await globalThis.api.games.getById(id) : null;
      return {
        notes: game?.notes ?? null,
        states: (game?.stateHistory ?? []).map((event) => event.type),
      };
    });

  test('apunta, fija y anota; Undo deshace cada cosa y sigue deshecho al volver; una propuesta se acepta y otra no', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: HANDS_TURNS } }),
    );
    await resizeTo(app, window, 1680, 1000);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(
      window,
      'Add Invented Quayside to my Plan, pin Harbor and note where I am in Lantern',
    );
    await answered(window);

    // Lo hecho, bajo la respuesta: una línea por cosa, con Undo a la vista.
    const answer = window.locator('[data-answer]').last();
    const lines = answer.locator('[data-talk-action]');
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(0)).toContainText('Added Invented Quayside to your Plan');
    await expect(lines.nth(1)).toContainText('Pinned Invented Harbor to Up next');
    await expect(lines.nth(2)).toContainText('Added to your notes on Invented Lantern');
    await expect(lines.nth(2)).toContainText('Stopped at the third lighthouse');
    for (let i = 0; i < 3; i++) {
      await expect(lines.nth(i).getByRole('button', { name: 'Undo' })).toBeEnabled();
    }
    await expect(lines.nth(0).getByRole('link', { name: 'Invented Quayside' })).toHaveAttribute(
      'href',
      /#\/plan\//,
    );
    // Y de verdad, en Afterplay.
    expect((await plan(window)).titles).toContain('Invented Quayside');
    expect((await plan(window)).upNext).toEqual(['Invented Harbor']);
    expect((await lanternOf(window)).notes).toMatch(
      /^\*Talk, .+:\* Stopped at the third lighthouse, with the cellar key still unused\.$/,
    );
    // En la arena, «Done in this talk».
    const done = window.locator('[data-sand-group="done"]');
    await expect(done.locator('[data-sand-done]')).toHaveCount(3);
    if (shots) {
      await answer.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shots}/manos-hechas-1680.png` });
    }

    // Deshacer cada una: la línea se queda, apagada, diciendo que se deshizo.
    for (let i = 0; i < 3; i++) {
      await lines.nth(i).getByRole('button', { name: 'Undo' }).click();
      await expect(lines.nth(i)).toHaveAttribute('data-action-state', 'undone');
      await expect(lines.nth(i).locator('[data-action-undone]')).toHaveText('Undone');
    }
    expect((await plan(window)).titles).not.toContain('Invented Quayside');
    expect((await plan(window)).upNext).toEqual([]);
    expect((await lanternOf(window)).notes).toBeNull();
    await expect(done.locator('[data-sand-done][data-action-state="undone"]')).toHaveCount(3);
    if (shots) await window.screenshot({ path: `${shots}/manos-deshechas-1680.png` });

    // Al volver a la charla, sigue deshecho (va guardado con la respuesta).
    const talkHash = await window.evaluate(() => globalThis.location.hash.slice(1));
    await go(window, '/plan');
    await go(window, talkHash);
    await expect(window.locator('[data-talk-action][data-action-state="undone"]')).toHaveCount(3);
    await expect(window.locator('[data-talk-action] [data-undo-action]')).toHaveCount(0);

    // Una propuesta: no cambia nada hasta pulsarla; pulsada, el mismo cambio que la ficha.
    await say(window, 'I finally finished Invented Lantern');
    await answered(window);
    const proposal = window.locator('[data-answer]').last().locator('[data-talk-proposal]');
    await expect(proposal).toContainText('Mark Invented Lantern as Beaten?');
    await expect(proposal).toContainText('The last tower, at last.');
    expect((await lanternOf(window)).states).toEqual(['started']);
    if (shots) {
      await proposal.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shots}/manos-propuesta-1680.png` });
    }
    await proposal.getByRole('button', { name: 'Mark as Beaten' }).click();
    await expect(proposal).toHaveAttribute('data-action-state', 'accepted');
    await expect(proposal).toContainText('Marked Invented Lantern as Beaten');
    expect((await lanternOf(window)).states).toEqual(['started', 'completed']);
    await expect(done.locator('[data-sand-done="status"]')).toHaveCount(1);
    // Y se deshace quitando esa entrada.
    await proposal.getByRole('button', { name: 'Undo' }).click();
    await expect(proposal).toHaveAttribute('data-action-state', 'undone');
    expect((await lanternOf(window)).states).toEqual(['started']);

    // «Not now»: nada cambia y lo dice.
    await say(window, 'Not sure I want to go on');
    await answered(window);
    const second = window.locator('[data-answer]').last().locator('[data-talk-proposal]');
    await expect(second).toContainText('Mark Invented Lantern as On Hold?');
    await second.getByRole('button', { name: 'Not now' }).click();
    await expect(second).toHaveAttribute('data-action-state', 'declined');
    await expect(second).toContainText('Left Invented Lantern as it was');
    expect((await lanternOf(window)).states).toEqual(['started']);
    if (shots) await window.screenshot({ path: `${shots}/manos-no-ahora-1680.png` });
  });

  // TLK-H7: Stop después de que Talk hiciera algo dejaba el cambio sin tarjeta
  // ni Undo. TLK-H2: deshacer su pin no quita el que la persona puso a mano.
  test('Stop después de fijar: la tarjeta con Undo se queda, y Undo solo quita su pin', async ({
    talkApp,
  }) => {
    const { window } = await talkApp(
      talkOptions({
        seedNotebook: true,
        script: {
          turns: [
            [
              { tool: 'pin_up_next', input: { gameId: '{{game:Invented Harbor}}', pinned: true } },
              { hang: true },
            ],
          ],
        },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Pin Harbor, then write me a long explanation');
    await expect.poll(async () => (await plan(window)).upNext).toEqual(['Invented Harbor']);
    await window.getByRole('button', { name: 'Stop' }).click();
    await expect(window.getByRole('button', { name: 'Send' })).toBeVisible();
    const line = window.locator('[data-talk-action="pin"]');
    await expect(line).toContainText('Pinned Invented Harbor to Up next');
    await expect(line.getByRole('button', { name: 'Undo' })).toBeEnabled();
    await line.getByRole('button', { name: 'Undo' }).click();
    await expect(line).toHaveAttribute('data-action-state', 'undone');
    expect((await plan(window)).upNext).toEqual([]);
  });

  test('apagarlo en Ajustes: el interruptor con su frase, y la respuesta no hace nada', async ({
    talkApp,
  }) => {
    const { app, window } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: HANDS_TURNS } }),
    );
    await resizeTo(app, window, 1440, 900);
    await go(window, '/settings/talk');
    const toggle = window.getByRole('switch', { name: 'Let it do things in Afterplay' });
    await expect(toggle).toBeChecked();
    await expect(window.locator('[data-testid="talk-settings"]')).toContainText(
      'It can add games to your Plan, pin them and add to your notes. Everything it does can be undone.',
    );
    if (shots) {
      await toggle.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shots}/manos-ajuste-1440.png` });
    }
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect((await window.evaluate(() => globalThis.api.settings.getTalk())).actions).toBe(false);

    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(
      window,
      'Add Invented Quayside to my Plan, pin Harbor and note where I am in Lantern',
    );
    await answered(window);
    await expect(window.locator('[data-talk-action]')).toHaveCount(0);
    await expect(window.locator('[data-sand-group="done"]')).toHaveCount(0);
    expect((await plan(window)).titles).not.toContain('Invented Quayside');
    expect((await plan(window)).upNext).toEqual([]);
    expect((await lanternOf(window)).notes).toBeNull();
  });
});

test.describe('imágenes: pegar, soltar, adjuntar y verlas en grande', () => {
  const shots = process.env.TALK_ARENA_SHOTS_DIR;
  /** Una imagen dibujada aquí (colores lisos), nunca descargada. */
  const picture = (width: number, height: number, rgb: [number, number, number]): Buffer =>
    Buffer.from(makePng(width, height, () => rgb));

  /** Suelta ficheros sobre la charla como lo haría el sistema (dragenter, dragover, drop). */
  const dropFiles = async (
    page: Page,
    files: { name: string; type: string; base64: string }[],
    { release = true }: { release?: boolean } = {},
  ): Promise<void> => {
    await page.evaluate(
      ({ files: list, release: doDrop }) => {
        const target = document.querySelector('[data-talk-column]');
        if (!target) throw new Error('no column');
        const transfer = new DataTransfer();
        for (const file of list) {
          const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0));
          transfer.items.add(new File([bytes], file.name, { type: file.type }));
        }
        const fire = (type: string): void => {
          target.dispatchEvent(
            new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }),
          );
        };
        fire('dragenter');
        fire('dragover');
        if (doDrop) fire('drop');
      },
      { files, release },
    );
  };

  const imagesDir = (sandbox: LaunchedApp['sandbox']): string =>
    join(sandbox.userDataDir, 'talk-images');

  test('pegar, soltar y adjuntar; quitar una; mandar sin texto y con texto; reabrir; en grande; borrar la charla borra los ficheros', async ({
    talkApp,
  }) => {
    const describeTurn = [{ describeImages: true }];
    const { app, window, sandbox } = await talkApp(
      talkOptions({ seedNotebook: true, script: { turns: [describeTurn, describeTurn] } }),
    );
    await resizeTo(app, window, 1680, 1000);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const box = composer(window);
    await expect(box).toBeVisible();

    // Adjuntar: el botón a la vista, con su Tip, abre el selector.
    const attach = window.getByRole('button', { name: 'Attach a picture' });
    await expect(attach).toBeVisible();
    await attach.hover();
    await expect(
      window.getByText('Attach a picture. It is sent to Claude with your message.'),
    ).toBeVisible();
    const pickerFile = join(sandbox.userDataDir, 'picked.png');
    writeFileSync(pickerFile, picture(320, 200, [30, 90, 220]));
    await window.locator('[data-image-picker]').setInputFiles(pickerFile);
    const pending = window.locator('[data-pending-image]');
    await expect(pending).toHaveCount(1);

    // Pegar: una imagen en el portapapeles de Electron y Ctrl+V en la caja.
    await app.evaluate(
      async (electron, base64) => {
        // El portapapeles del main de esta versión de Electron sigue la API
        // asíncrona de la web: `write([new ClipboardItem({ tipo: Blob })])`.
        const { clipboard, ClipboardItem } = electron as unknown as {
          clipboard: { write: (items: unknown[]) => Promise<void> };
          ClipboardItem: new (data: Record<string, Blob>) => unknown;
        };
        const png = new Blob([Buffer.from(base64, 'base64')], { type: 'image/png' });
        await clipboard.write([new ClipboardItem({ 'image/png': png })]);
      },
      picture(200, 120, [240, 140, 30]).toString('base64'),
    );
    await box.focus();
    await window.keyboard.press('Control+V');
    await expect(pending).toHaveCount(2);
    await expect(box).toHaveValue('', { timeout: 1000 });

    // Soltar: la zona callada sale al arrastrar y, al soltar, se adjunta.
    await dropFiles(
      window,
      [
        {
          name: 'dropped.png',
          type: 'image/png',
          base64: picture(90, 90, [40, 200, 90]).toString('base64'),
        },
      ],
      { release: false },
    );
    await expect(window.locator('[data-drop-zone]')).toContainText('Drop it to show it to Talk');
    if (shots) await window.screenshot({ path: `${shots}/imagenes-soltar-1680.png` });
    await dropFiles(window, [
      {
        name: 'dropped.png',
        type: 'image/png',
        base64: picture(90, 90, [40, 200, 90]).toString('base64'),
      },
    ]);
    await expect(window.locator('[data-drop-zone]')).toHaveCount(0);
    await expect(pending).toHaveCount(3);
    // Lo que no es imagen no entra y se dice en una línea.
    await dropFiles(window, [
      { name: 'notes.txt', type: 'text/plain', base64: Buffer.from('hello').toString('base64') },
    ]);
    await expect(window.locator('[data-image-note]')).toHaveText(
      'Only pictures can be shown to Talk (PNG, JPEG, WebP or GIF).',
    );
    await expect(pending).toHaveCount(3);
    if (shots) {
      await box.scrollIntoViewIfNeeded();
      await window.screenshot({ path: `${shots}/imagenes-pendientes-1680.png` });
    }

    // Quitar una pendiente: su botón a la vista; el fichero se va.
    await expect.poll(() => readdirSync(imagesDir(sandbox)).length).toBe(3);
    await pending.nth(2).locator('[data-remove-image]').click();
    await expect(pending).toHaveCount(2);
    await expect.poll(() => readdirSync(imagesDir(sandbox)).length).toBe(2);

    // Mandar sin texto: Send vale con imágenes solas.
    await expect(window.getByRole('button', { name: 'Send' })).toBeEnabled();
    await window.getByRole('button', { name: 'Send' }).click();
    await answered(window);
    const bubble = window.locator('[data-user-bubble]').first();
    await expect(bubble.locator('[data-message-image]')).toHaveCount(2);
    await expect(window.locator('[data-answer]').last()).toContainText(
      'I can see 2 pictures (320×200, 200×120), 2 readable.',
    );
    await expect(pending).toHaveCount(0);

    // Y con texto: la imagen sobre el texto.
    await window.locator('[data-image-picker]').setInputFiles(pickerFile);
    await expect(pending).toHaveCount(1);
    await say(window, 'And this one?');
    await answered(window);
    const second = window.locator('[data-user-bubble]').last();
    await expect(second.locator('[data-message-image]')).toHaveCount(1);
    await expect(second).toContainText('And this one?');
    await expect(window.locator('[data-answer]').last()).toContainText(
      'I can see 1 picture (320×200)',
    );
    if (shots) await window.screenshot({ path: `${shots}/imagenes-charla-1680.png` });

    // En grande: Esc cierra; las flechas pasan de una a otra.
    await window
      .locator('[data-user-bubble]')
      .first()
      .locator('[data-message-image]')
      .first()
      .click();
    const viewer = window.locator('[data-image-viewer]');
    await expect(viewer.locator('[data-viewer-caption]')).toHaveText('1 of 2 · 320×200');
    if (shots) await window.screenshot({ path: `${shots}/imagenes-grande-1680.png` });
    await window.keyboard.press('ArrowRight');
    await expect(viewer.locator('[data-viewer-caption]')).toHaveText('2 of 2 · 200×120');
    await window.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);

    // Al reabrir la charla, siguen ahí (y se cargan de disco).
    const talkHash = await window.evaluate(() => globalThis.location.hash.slice(1));
    await go(window, '/plan');
    await go(window, talkHash);
    const reopened = window.locator('[data-user-bubble] [data-message-image] img');
    await expect(reopened).toHaveCount(3);
    await expect
      .poll(() => reopened.first().evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(320);

    // Borrar la charla borra sus imágenes del disco.
    await window
      .locator('[data-talk-header]')
      .getByRole('button', { name: /^More for/ })
      .click();
    await window.getByRole('button', { name: 'Delete', exact: true }).click();
    await window
      .locator('[data-talk-header]')
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(window.getByRole('heading', { name: 'What shall we talk about?' })).toBeVisible();
    await expect.poll(() => readdirSync(imagesDir(sandbox)).length).toBe(0);
  });

  test('con un Claude Code sin imágenes comprobadas, lo dice al adjuntar y no añade nada', async ({
    talkApp,
  }) => {
    const { app, window, sandbox } = await talkApp(
      talkOptions({ seedNotebook: true, engine: 'local-claude' }),
    );
    await resizeTo(app, window, 1440, 900);
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    const file = join(sandbox.userDataDir, 'picked.png');
    writeFileSync(file, picture(64, 64, [200, 40, 40]));
    await expect(window.getByRole('button', { name: 'Attach a picture' })).toBeVisible();
    await window.locator('[data-image-picker]').setInputFiles(file);
    await expect(window.locator('[data-image-note]')).toContainText(
      "This Claude Code version can't take pictures. Pictures need Claude Code 2.1.322 or later (this PC has 2.1.300)",
    );
    await expect(window.locator('[data-pending-image]')).toHaveCount(0);
    if (shots) await window.screenshot({ path: `${shots}/imagenes-claude-code-viejo-1440.png` });
  });
});
