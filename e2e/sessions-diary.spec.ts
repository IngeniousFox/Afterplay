import { expect, gameIdOf, goTo, launchAfterplay, type Route } from './fixtures';
import { test } from '@playwright/test';

// EL DIARIO DE SESIONES (pestaña Sessions): filtros enlazables en la URL
// (periodo, juego y día), el diario por días con su regla de 24 h y el
// calendario del mes. Biblioteca propia y desechable, con sesiones relativas
// a hoy.

const at = (daysAgo: number, hour: number): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, 0, 0);
};

const dayParam = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

test('the Sessions diary groups by day and follows its filters', async () => {
  const launched = await launchAfterplay({
    games: [
      {
        title: 'Diary Alpha',
        playthroughs: [
          {
            sessions: [
              { at: at(1, 10), hours: 1 },
              { at: at(3, 20), hours: 2 },
            ],
          },
        ],
      },
      {
        title: 'Diary Beta',
        playthroughs: [
          {
            sessions: [
              { at: at(1, 15), hours: 0.5 },
              { at: at(40, 20), hours: 2 },
            ],
          },
        ],
      },
    ],
  });
  const { window, sandbox } = launched;
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/sessions');

    const days = window.locator('[data-journal-day]');
    // Tres días: ayer (dos sesiones, dos juegos), hace tres días y hace 40.
    await expect(days).toHaveCount(3);
    await expect(
      days.first().getByRole('img', { name: /Timeline of the day: 2 sessions/ }),
    ).toBeVisible();
    await expect(window.getByRole('region', { name: 'Period summary' })).toContainText('Sessions');

    // El periodo va a la URL y recorta el diario: hace 40 días nunca es esta semana.
    await window.getByRole('radio', { name: 'Week' }).click();
    await expect.poll(() => window.evaluate(() => location.hash)).toContain('period=week');
    await expect(days).not.toHaveCount(3);
    await window.getByRole('radio', { name: 'All time' }).click();
    await expect.poll(() => window.evaluate(() => location.hash)).not.toContain('period=');
    await expect(days).toHaveCount(3);

    // El juego, con buscador.
    await window
      .getByRole('toolbar', { name: 'Session filters' })
      .getByRole('button', { name: /All games/ })
      .click();
    await window.getByRole('textbox', { name: 'Find a game' }).fill('beta');
    await window.keyboard.press('Enter');
    const betaId = gameIdOf(sandbox, 'Diary Beta');
    await expect.poll(() => window.evaluate(() => location.hash)).toContain(`game=${betaId}`);
    await expect(days).toHaveCount(2);
    await expect(window.getByRole('heading', { level: 1 })).toHaveText('Diary Beta');

    // Un día enlazado: solo ese día, con su chip para soltarlo.
    const yesterday = at(1, 0);
    await goTo(window, `/sessions?day=${dayParam(yesterday)}` as Route);
    await expect(days).toHaveCount(1);
    await expect(days.first().getByText('Diary Alpha')).toBeVisible();
    await expect(days.first().getByText('Diary Beta')).toBeVisible();
    await window.getByRole('button', { name: 'Show every day' }).click();
    await expect(days).toHaveCount(3);

    // El calendario del mes en curso enciende los días jugados y deja elegir uno.
    const calendar = window.getByRole('region', { name: 'Activity calendar' }).first();
    const playedToday = calendar.getByRole('button', { name: /session/ }).first();
    if ((await playedToday.count()) > 0) {
      await playedToday.click();
      await expect.poll(() => window.evaluate(() => location.hash)).toContain('day=');
      await expect(days).toHaveCount(1);
    }
  } finally {
    await launched.app.close().catch(() => {});
    sandbox.cleanup();
  }
});
