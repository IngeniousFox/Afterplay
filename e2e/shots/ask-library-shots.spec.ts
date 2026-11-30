import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Locator } from '@playwright/test';
import { askQuery, simulateAskLibrary } from '../askLibrary';
import { goTo, launchAfterplay, offlineCatalog } from '../fixtures';

// CAPTURAS DE «ASK YOUR LIBRARY» (paleta de Ctrl K) con respuestas simuladas:
// el IPC de la pregunta lo contesta el propio test (e2e/askLibrary.ts), así
// que no hay clave ni llamada a la API. Biblioteca de prueba desechable.
//
//   npm run build
//   $env:SHOTS_SET='ask'; npx playwright test -c playwright.shots.config.ts ask-library

const SET = process.env.SHOTS_SET ?? 'ask';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

test('ask your library: estados de la paleta', async () => {
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay({
    credentials: { anthropicApiKey: null },
  });
  try {
    // La paleta pregunta también al catálogo al escribir: aquí contesta vacío, sin red.
    await offlineCatalog(app);
    await goTo(window, '/home');
    const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });
    const input = palette.getByRole('combobox');
    const shot = async (name: string, target: Locator = palette): Promise<void> => {
      await window.waitForTimeout(250);
      await target.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const open = async (text: string): Promise<void> => {
      if (!(await palette.isVisible())) await window.keyboard.press('Control+k');
      await input.fill(text);
    };

    // 0. Sin clave: la pista hacia Integrations en el estado vacío.
    await open('cosy games I left half done');
    await shot('palette-ask-nokey');
    await window.keyboard.press('Escape');

    // 1. Con clave: la fila de preguntar (con un título que también casa).
    await simulateAskLibrary(app, {
      delayMs: 6000,
      result: {
        ok: true,
        cached: false,
        query: askQuery({
          genres: ['Role-playing (RPG)'],
          hltbMain: { atLeast: null, under: 30 },
          unsupported: 'platform',
        }),
      },
    });
    await open('short rpgs on pc');
    await shot('palette-ask-row');
    await input.fill('terraria but shorter');
    await shot('palette-ask-row-only');

    // 2. La espera y 3. los resultados agrupados (Library y Plan).
    await input.fill('short RPGs on PC');
    await input.press('Enter');
    // La espera, con movimiento (el haz barre el panel cada 1,4 s).
    for (const frame of [0, 1, 2]) {
      await window.waitForTimeout(120);
      await palette.screenshot({ path: join(OUT, `palette-ask-loading-${frame}.png`) });
    }
    await palette.getByRole('list', { name: 'Interpreted filters' }).waitFor({ timeout: 10_000 });
    await shot('palette-ask-results');
    await shot('palette-ask-results-window', window.locator('body'));

    // 4. Quitar un chip: Library ya puede expresarlo.
    await palette.getByRole('button', { name: 'Remove Under 30h to beat' }).click();
    await shot('palette-ask-chip-removed');

    // 5. Solo el Plan: «algo corto para el finde que tengo pendiente».
    await simulateAskLibrary(app, {
      result: {
        ok: true,
        cached: false,
        query: askQuery({
          scope: 'plan',
          hltbMain: { atLeast: null, under: 12 },
          sort: 'hltb-asc',
        }),
      },
    });
    await input.fill('something short for the weekend from my plan');
    await input.press('Enter');
    await palette.getByRole('list', { name: 'Interpreted filters' }).waitFor();
    await shot('palette-ask-plan');

    // 6. «El Plan, del más corto al más largo»: se puede abrir en el Plan.
    await simulateAskLibrary(app, {
      result: { ok: true, cached: false, query: askQuery({ scope: 'plan', sort: 'hltb-asc' }) },
    });
    await input.fill('my plan, shortest first');
    await input.press('Enter');
    await palette.getByRole('button', { name: 'Open in Plan' }).waitFor();
    await shot('palette-ask-open-plan');

    // 7. Un error.
    await simulateAskLibrary(app, { result: { ok: false, error: 'timeout' } });
    await input.fill('games that feel like autumn');
    await input.press('Enter');
    await palette.getByRole('alert').waitFor();
    await shot('palette-ask-error');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});
