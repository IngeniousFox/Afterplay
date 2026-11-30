import { askCalls, askQuery, simulateAskLibrary } from './askLibrary';
import { expect, launchAfterplay, offlineCatalog, test, type LaunchedApp } from './fixtures';

// «ASK YOUR LIBRARY» EN LA PALETA DE CTRL K, SIN LLAMAR A LA API.
//
// 1. Sin clave de Anthropic la paleta sigue como siempre: ninguna fila de
//    preguntar, Tab no hace nada especial, la búsqueda por título igual, y en
//    el estado vacío solo una pista hacia Ajustes → Integrations.
// 2. Con el IPC simulado (e2e/askLibrary.ts): una frase se pregunta con
//    Enter, solo viajan la frase y los géneros, los resultados salen
//    agrupados en Library y Plan con sus chips, quitar un chip vuelve a
//    filtrar en local, un juego del Plan abre su ficha del Plan y «Open in
//    Library» lleva a Library con los filtros puestos.

const withApp = async (
  options: Parameters<typeof launchAfterplay>[0],
  body: (launched: LaunchedApp) => Promise<void>,
): Promise<void> => {
  const launched = await launchAfterplay(options);
  try {
    // La paleta pregunta también al catálogo al escribir: aquí contesta vacío, sin red.
    await offlineCatalog(launched.app);
    await body(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

test.describe('Ask your library', () => {
  test('sin clave, la paleta sigue igual que siempre', async () => {
    await withApp({ credentials: { anthropicApiKey: null } }, async ({ window: page }) => {
      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
      await expect(palette).toBeVisible();
      const input = palette.getByRole('combobox');
      await expect(input).toHaveAttribute(
        'placeholder',
        'Find a game, yours or new, a screen or an action…',
      );

      await page.keyboard.type('cosy games I left half done');
      await expect(
        palette.getByText('Nothing matches “cosy games I left half done”.'),
      ).toBeVisible();
      await expect(palette.getByRole('option', { name: /Ask your library/ })).toHaveCount(0);
      await expect(palette.getByRole('button', { name: 'Settings → Integrations' })).toBeVisible();
      // Tab no lanza ninguna pregunta: no aparece la espera.
      await input.press('Tab');
      await expect(palette.getByRole('status')).toHaveCount(0);

      await input.fill('terra');
      await expect(palette.getByRole('option', { name: /Terraria/ })).toBeVisible();
      await expect(palette.getByRole('option', { name: /Ask your library/ })).toHaveCount(0);
      await input.press('Enter');
      await expect(page.getByRole('heading', { level: 1, name: 'Terraria' })).toBeVisible();
    });
  });

  test('con el IPC simulado: pregunta, chips, grupos y Open in Library', async () => {
    await withApp({ credentials: { anthropicApiKey: null } }, async ({ app, window: page }) => {
      await simulateAskLibrary(app, {
        result: {
          ok: true,
          cached: false,
          query: askQuery({
            scope: 'all',
            genres: ['Role-playing (RPG)'],
            hltbMain: { atLeast: null, under: 30 },
            unsupported: 'platform',
          }),
        },
      });

      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
      const input = palette.getByRole('combobox');
      await expect(input).toHaveAttribute(
        'placeholder',
        'Find a game, yours or new, a screen or an action, or ask…',
      );
      await page.keyboard.type('short RPGs on PC');
      const askRow = palette.getByRole('option', { name: /Ask your library: “short RPGs on PC”/ });
      await expect(askRow).toBeVisible();
      await input.press('Enter');

      // Solo la frase y los géneros que existen, nada de la biblioteca.
      await expect.poll(async () => (await askCalls(app)).length).toBe(1);
      const [call] = await askCalls(app);
      expect(Object.keys(call).sort()).toEqual(['genres', 'text']);
      expect(call.text).toBe('short RPGs on PC');
      expect(call.genres).toContain('Role-playing (RPG)');

      const chips = palette.getByRole('list', { name: 'Interpreted filters' });
      await expect(chips.getByRole('listitem')).toHaveText([
        'Role-playing (RPG)',
        'Under 30h to beat',
      ]);
      await expect(palette.getByText('Not filtered: platform')).toBeVisible();

      const results = palette.getByRole('listbox', { name: 'Games matching your request' });
      await expect(results.getByText('Library · 2')).toBeVisible();
      await expect(results.getByText('Plan · 1')).toBeVisible();
      await expect(results.getByRole('option')).toHaveCount(3);
      await expect(results.getByRole('option', { name: /Chrono Trigger/ })).toContainText(
        'Up next',
      );
      await expect(results.getByRole('option', { name: /Octopath Traveler/ })).toHaveCount(0);
      // HLTB no es un filtro de Library: no se ofrece abrirlo allí todavía.
      await expect(palette.getByRole('button', { name: 'Open in Library' })).toHaveCount(0);

      // Quitar el chip de HLTB vuelve a filtrar en local, sin otra llamada.
      await palette.getByRole('button', { name: 'Remove Under 30h to beat' }).click();
      await expect(results.getByRole('option', { name: /Octopath Traveler/ })).toBeVisible();
      await expect(results.getByRole('option', { name: /Terraria/ })).toBeVisible();
      expect(await askCalls(app)).toHaveLength(1);

      // Un juego del Plan abre su ficha del Plan.
      await results.getByRole('option', { name: /Chrono Trigger/ }).click();
      await expect(page).toHaveURL(/#\/plan\/[^/]+$/);

      // La misma frase otra vez: Open in Library deja Library filtrada.
      await page.keyboard.press('Control+k');
      await page.keyboard.type('short RPGs on PC');
      await page.keyboard.press('Tab');
      await palette.getByRole('button', { name: 'Remove Under 30h to beat' }).click();
      await palette.getByRole('button', { name: 'Open in Library' }).click();
      await expect(page).toHaveURL(/#\/games$/);
      const grid = page.getByTestId('library-grid');
      await expect(grid.getByText('Terraria', { exact: true })).toBeVisible();
      await expect(grid.getByText('Alan Wake', { exact: true })).toHaveCount(0);
    });
  });

  test('un error se explica y no bloquea la búsqueda por título', async () => {
    await withApp({ credentials: { anthropicApiKey: null } }, async ({ app, window: page }) => {
      await simulateAskLibrary(app, { result: { ok: false, error: 'network' } });
      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
      const input = palette.getByRole('combobox');
      await page.keyboard.type('long games from the nineties');
      await input.press('Enter');
      await expect(palette.getByRole('alert')).toContainText('Couldn’t reach Anthropic.');
      await input.fill('alan');
      await expect(palette.getByRole('option', { name: /Alan Wake/ })).toBeVisible();
    });
  });
});
