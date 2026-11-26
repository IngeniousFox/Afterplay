import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from './fixtures';
import type { SandboxOptions } from './sandbox';
import { RHYTHM_SCRIPTS, TALK_TURN, talkOptions } from './talkFixture';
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
    // Primera vez: invita a escribir, sin contenido inventado.
    await expect(window.getByRole('heading', { name: 'Talk about games' })).toBeVisible();
    await expect(window.getByText('Nothing in it yet.')).toBeVisible();
    await expect(window.getByText('No calls yet.')).toBeVisible();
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
      'Searched the library for "lantern", read the notebook, recorded a call on Invented Lantern and wrote a note.',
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
    await expect(slip).toContainText('New in the notebook');
    // Ni nombres de herramientas ni JSON a la vista.
    await expect(answer).not.toContainText('search_library');
    await expect(answer).not.toContainText('{');

    // La conversación queda en la lista de este PC, con su título.
    await expect(
      window.getByRole('navigation', { name: 'Talks on this PC' }).getByRole('link', {
        name: /Will I finish Invented Lantern\?/,
      }),
    ).toBeVisible();
    // Y el cuaderno ya tiene tres entradas (dos sembradas y la nueva).
    await expect(
      window.getByRole('link', { name: 'Open the whole notebook, 3 entries' }),
    ).toBeVisible();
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
      // respuesta al izquierdo, y la columna no pasa de una medida cómoda.
      expect(Math.abs(answer.x - composer.x)).toBeLessThan(2);
      expect(Math.abs(answer.width - composer.width)).toBeLessThan(2);
      expect(Math.abs(bubble.x + bubble.width - (composer.x + composer.width))).toBeLessThan(24);
      expect(composer.width).toBeLessThanOrEqual(800);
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
  const { window } = await talkApp(
    talkOptions({ seedNotebook: true, engine, script: { turns: [script] } }),
  );
  await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
  await expect(window.getByRole('heading', { name: 'Talk about games' })).toBeVisible();
  await startRhythm(window);
  await say(window, 'How will Invented Lantern go for me?');
  await expect(window.locator('[data-answer][data-phase="settled"]')).toBeVisible({
    timeout: 30_000,
  });
  // Lo que entra al final (las notas, una detrás de otra) tiene su momento.
  await window.waitForTimeout(700);
  return { window, samples: await stopRhythm(window) };
};

/** Lo que vale para cualquier cadencia. */
const expectChoreography = (samples: readonly RhythmSample[]): void => {
  const stats = rhythmStats(samples);
  console.log('[ritmo]', JSON.stringify(stats));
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
    await expect(window.getByRole('heading', { name: 'Talk about games' })).toBeVisible();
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
        script: { localClaude: { state: 'signed_out', version: '2.1.300' }, turns: [TALK_TURN] },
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
        script: { localClaude: { state: 'missing' }, turns: [TALK_TURN] },
      }),
    );
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();
    await say(window, 'Hello?');
    const alert = window.locator('[data-talk-error="claude_missing"]');
    await expect(alert).toContainText("Claude Code isn't installed");
    await alert.getByRole('link', { name: 'Open Talk settings' }).click();
    await expect(window.locator('[data-local-claude="missing"]')).toContainText('not found');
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
      talkOptions({ engine: 'api-key', script: { apiKeyPresent: false, turns: [TALK_TURN] } }),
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

test.describe('el cuaderno', () => {
  test('escribir, reescribir y arrancar una nota', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ seedNotebook: true }));
    await go(window, '/talk/notebook');
    await expect(window.getByRole('heading', { name: 'What it knows about you' })).toBeVisible();
    await expect(window.getByText('Short and kind: you will see it through.')).toBeVisible();

    await window.getByRole('button', { name: 'Write a note yourself' }).click();
    await window.getByLabel('Your note, in your own words').fill('Plays co-op on Sundays.');
    await window.getByLabel('Goes under').selectOption('where_you_are');
    await window.getByRole('button', { name: 'Put it in the notebook' }).click();
    const mine = window.locator('[data-note-slip]', { hasText: 'Plays co-op on Sundays.' });
    await expect(mine).toContainText('You wrote this one yourself');

    const slowId = await window
      .locator('[data-note-slip]', { hasText: 'Slow openings lose you.' })
      .getAttribute('data-note-slip');
    const slow = window.locator(`[data-note-slip="${slowId}"]`);
    await slow.getByRole('button', { name: 'Rewrite' }).click();
    await slow
      .getByLabel('Rewrite this note')
      .fill('Slow openings lose you, unless the music is good.');
    await slow.getByRole('button', { name: 'Save' }).click();
    const rewritten = window.locator('[data-note-slip]', {
      hasText: 'Slow openings lose you, unless the music is good.',
    });
    await expect(rewritten).toContainText('this said');
    await expect(rewritten.locator('s')).toHaveText('“Slow openings lose you.”');

    const small = window.locator('[data-note-slip]', { hasText: 'Likes small places' });
    await small.getByRole('button', { name: 'Tear out' }).click();
    await expect(small.getByText('Tear it out of the notebook?')).toBeVisible();
    await small.getByRole('button', { name: 'Tear it out' }).click();
    await expect(window.locator('[data-note-slip]', { hasText: 'Likes small places' })).toHaveCount(
      0,
    );
  });
});

test.describe('los pronósticos contra lo jugado', () => {
  test('al abrir Talk, un fallo se ve, se cuenta y propone hablarlo', async ({ talkApp }) => {
    const { window } = await talkApp(talkOptions({ wrongCall: true }));
    await nav(window).getByRole('link', { name: 'Talk', exact: true }).click();

    // La regla lo resolvió al abrir: fallado, con la frase de lo jugado.
    const call = window.locator('[data-resolution="wrong"]', {
      hasText: 'You will sink weeks into it.',
    });
    await expect(call).toContainText('You dropped it after 2 h.');
    await expect(window.locator('[data-call-counts]').first()).toContainText(/1\s*wrong/);

    // La línea discreta, y «Tell it why?» abre una charla del juego sin enviar nada.
    const line = window.locator('[data-follow-up]');
    await expect(line).toHaveText('It was wrong about Invented Ember. Tell it why?');
    await line.getByRole('button', { name: 'Tell it why?' }).click();
    await expect(window.getByRole('heading', { name: 'Talk about Invented Ember' })).toBeVisible();
    await expect(window.getByRole('textbox', { name: 'Say something' })).toBeFocused();
    await expect(window.locator('[data-answer]')).toHaveCount(0);

    // Tras un turno, ya se ha hablado: la línea no vuelve.
    await say(window, 'I got bored of the maps.');
    await expect(window.locator('[data-answer]').last()).toContainText('short evenings');
    await go(window, '/talk');
    await expect(window.getByRole('heading', { name: 'Talk about games' })).toBeVisible();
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
