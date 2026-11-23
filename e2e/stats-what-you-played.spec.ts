import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';
import { whatYouPlayedAfterSeed, whatYouPlayedLibrary } from './whatYouPlayedFixture';

// OVERVIEW › «WHAT YOU PLAYED»: B1 (huella de etiquetas) y las ideas F2, D3 y
// G1, más H4 en los titulares del hero. Con datos sembrados de sobra, cada
// tarjeta sale entera (`ready`); con una biblioteca mínima, una línea
// (`insufficient`), nunca un cero ni una gráfica vacía. Datos inventados.

const card = (id: string): string => `[data-insight="what-you-played.${id}"]`;

test('las tarjetas de What you played se llenan con datos y responden al año', async () => {
  const launched = await launchAfterplay({
    games: whatYouPlayedLibrary(),
    afterSeed: whatYouPlayedAfterSeed,
  });
  try {
    const { window } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/stats');

    // El radar de géneros ya no está: lo sustituye B1.
    await expect(window.locator('.afterplay-genre-card')).toHaveCount(0);

    const fingerprint = window.locator(card('tag-fingerprint'));
    // Mientras llegan los hechos la tarjeta es una línea: se espera a la entera.
    await expect(fingerprint).toHaveAttribute('data-insight-state', 'ready');
    await fingerprint.scrollIntoViewIfNeeded();
    await expect(fingerprint.locator('.afterplay-insight-conclusion')).toContainText(
      'What defines you is',
    );
    await expect(fingerprint.getByRole('list', { name: 'Tags you play most' })).toBeVisible();
    await expect(
      fingerprint.getByRole('list', { name: 'Tags you buy and leave unplayed' }),
    ).toContainText('Open World');

    // El desglose de una etiqueta enseña sus juegos.
    await fingerprint.locator('.afterplay-insight-drilldown').click();
    const panel = window.getByRole('dialog');
    await expect(panel).toBeVisible();
    await expect(panel.locator('a[href*="/games/"]').first()).toBeVisible();
    await window.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);

    for (const id of ['platforms', 'in-game-spend', 'devices']) {
      const locator = window.locator(card(id));
      await expect(locator, id).toHaveAttribute('data-insight-state', 'ready');
      await locator.scrollIntoViewIfNeeded();
    }
    await expect(window.locator(card('devices')).locator('.afterplay-wyp-device')).toHaveCount(2);

    // F2: la lista de emuladores con sus horas medidas.
    const emulators = window
      .locator(card('platforms'))
      .getByRole('list', { name: 'Measured hours by emulator' });
    await expect(emulators).toContainText('Dolphin');
    await expect(emulators).toContainText('RetroArch');

    // Con un año: B1 y F2 miran lo empezado ese año; H4 entra en los titulares.
    await window.getByRole('button', { name: '2026', exact: true }).first().click();
    await expect(fingerprint).toHaveAttribute('data-insight-state', 'ready');
    await expect(fingerprint).toContainText('Started in 2026');
    await expect(window.locator(card('platforms'))).toContainText('you started in 2026');
    const headlines = window.getByRole('region', { name: 'Period headlines' });
    await expect(
      headlines.locator('[data-headline^="what-you-played.year-phrase."]'),
    ).not.toHaveCount(0);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

test('sin muestra suficiente, cada tarjeta es una línea', async () => {
  const games: SeedGame[] = Array.from({ length: 3 }, (_, index) => ({
    title: `Tiny Run ${index + 1}`,
    genres: ['Indie'],
    playthroughs: [
      {
        platform: 'Steam',
        events: [{ type: 'started', at: new Date(2026, 7, 1 + index), precision: 'day' }],
        sessions: [
          { at: new Date(2026, 7, 2 + index, 20), hours: 1 },
          { at: new Date(2026, 7, 9 + index, 20), hours: 1.5 },
        ],
      },
    ],
  }));
  const launched = await launchAfterplay({ games });
  try {
    const { window } = launched;
    await goTo(window, '/stats');
    for (const [id, text] of [
      ['tag-fingerprint', 'Needs 7 more played games with tags to show this.'],
      ['platforms', 'Needs 2 more playthroughs with a start date to show this.'],
      ['devices', 'Needs 4 more measured sessions on a 2.0 PC to show this.'],
    ]) {
      const locator = window.locator(card(id));
      await expect(locator, id).toContainText(text);
      await expect(locator, id).toHaveAttribute('data-insight-state', 'insufficient');
    }
    // Sin ningún gasto, D3 no se pinta: ya lo dice la línea del gasto.
    await expect(window.locator(card('in-game-spend'))).toHaveCount(0);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});
