import { expect, goTo, launchAfterplay, test } from './fixtures';

// «Tu ADN de jugador» SIN clave de Anthropic: la sección final de Stats enseña
// su estado (con el enlace a Ajustes > Integrations), no llama a nadie, y el
// resto de Stats sigue igual. La sección es el cierre de la pestaña You.
//
// La clave se vacía a propósito aunque .env.test trajera una.
test('sin clave, la sección del ADN lo dice y Stats sigue igual', async () => {
  const { app, window, sandbox } = await launchAfterplay({
    credentials: { anthropicApiKey: null },
  });
  try {
    await goTo(window, '/stats?tab=you');

    const section = window.getByRole('region', { name: 'Your player DNA' });
    await section.scrollIntoViewIfNeeded();
    await expect(section).toHaveAttribute('data-state', 'no-key');
    await expect(window.getByRole('heading', { name: 'Your player DNA' })).toBeVisible();
    await expect(section.getByText('Add your Anthropic key in Integrations')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Read my player DNA' })).toHaveCount(0);

    // Stats no cambia: los cuatro capítulos de You con tarjetas y el hero de
    // Overview.
    await expect(window.locator('.afterplay-stats-chapter-heading')).toHaveCount(4);
    await window.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(window.locator('.afterplay-stats-hero')).toBeVisible();
    await window.getByRole('button', { name: 'You', exact: true }).click();

    await section.getByRole('button', { name: 'Open Integrations' }).click();
    await window.waitForFunction(() => globalThis.location.hash === '#/settings/integrations');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});
