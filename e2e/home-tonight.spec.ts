import type { Locator } from '@playwright/test';
import type { SeedGame } from './sandbox';
import { expect, launchAfterplay, test, type LaunchedApp } from './fixtures';

// HOME, EL TELEVISOR: el tubo abre en el canal 1 con el juego que toca, `2` y
// un clic en la guía cambian de canal, la guía tiene una fila por canal, a
// 1600 × 1000 la pantalla cabe sin scroll y con movimiento reducido no hay
// nieve. Biblioteca sintética: dos juegos en Playing (el más reciente manda),
// uno infinito y dos fijados en Up next.

const daysAgo = (days: number, hour = 20): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 0, 0);
};

const tonightLibrary = (): SeedGame[] => [
  {
    title: 'Neva Lights',
    hltb: { main: 4 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(30), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(12), hours: 0.8 },
          { at: daysAgo(10), hours: 0.9 },
          { at: daysAgo(3), hours: 0.7 },
        ],
      },
    ],
  },
  {
    title: 'Over the Hill',
    hltb: { main: 12 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(60), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(40), hours: 6 },
          { at: daysAgo(20), hours: 8 },
        ],
      },
    ],
  },
  {
    title: 'Moon Sweepers',
    endless: true,
    playthroughs: [
      {
        events: [{ type: 'resting', at: daysAgo(6), precision: 'day' }],
        sessions: [{ at: daysAgo(6), hours: 1.2 }],
      },
    ],
  },
  {
    title: 'Behind the Frame',
    planned: true,
    pinnedAt: daysAgo(50),
    hltb: { main: 1 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(80), precision: 'datetime' }] }],
  },
  {
    title: 'Long Voyage',
    planned: true,
    pinnedAt: daysAgo(40),
    hltb: { main: 60 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(80), precision: 'datetime' }] }],
  },
];

const tube = (launched: LaunchedApp): Locator => launched.window.locator('[data-tube]');

const withApp = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const launched = await launchAfterplay({ games: tonightLibrary() });
  try {
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

test.describe('Home › the TV set', () => {
  test('opens on channel 1 and changes channel with keys and the guide', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await expect(tube(launched)).toHaveAttribute('data-channel', '1');
      await expect(tube(launched).getByRole('heading', { name: 'Neva Lights' })).toBeVisible();

      // Una fila por canal, numeradas sin huecos y en el orden de las reglas.
      const rows = window.locator('[data-guide-row]');
      const count = await rows.count();
      expect(count).toBeGreaterThanOrEqual(5);
      for (let index = 0; index < count; index++) {
        await expect(rows.nth(index)).toHaveAttribute('data-guide-row', String(index + 1));
      }
      await expect(rows.nth(0)).toContainText('Continue');
      await expect(rows.nth(1)).toContainText('Still going');
      await expect(rows.nth(1)).toContainText('Over the Hill');
      await expect(rows.nth(2)).toContainText('Always on');
      await expect(rows.nth(3)).toContainText('Short feature');
      await expect(rows.nth(3)).toContainText('Behind the Frame');
      await expect(rows.nth(count - 1)).toContainText('Lucky dip');
      await expect(rows.nth(0)).toHaveAttribute('aria-pressed', 'true');

      await window.keyboard.press('2');
      await expect(tube(launched)).toHaveAttribute('data-channel', '2');
      await expect(tube(launched).getByRole('heading', { name: 'Over the Hill' })).toBeVisible();
      await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true');

      await rows.nth(2).click();
      await expect(tube(launched)).toHaveAttribute('data-channel', '3');
      await expect(tube(launched).getByRole('heading', { name: 'Moon Sweepers' })).toBeVisible();

      // Cíclico hacia atrás desde el 1.
      await window.keyboard.press('1');
      await expect(tube(launched)).toHaveAttribute('data-channel', '1');
      await window.keyboard.press('ArrowLeft');
      await expect(tube(launched)).toHaveAttribute('data-channel', String(count));
    });
  });

  test('fits 1600 × 1000 without scrolling', async () => {
    await withApp(async (launched) => {
      const { app, window } = launched;
      await app.evaluate(({ BrowserWindow }) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(1600, 1000);
        }
      });
      await expect(tube(launched)).toHaveAttribute('data-channel', '1');
      await window.waitForFunction(() => globalThis.innerWidth === 1600);
      const overflow = await window.evaluate(() => {
        const scroller = document.querySelector('[data-tube]')?.parentElement;
        const root = document.scrollingElement;
        return {
          vertical: scroller ? scroller.scrollHeight - scroller.clientHeight : -1,
          horizontal: scroller ? scroller.scrollWidth - scroller.clientWidth : -1,
          page: root
            ? root.scrollWidth - root.clientWidth + (root.scrollHeight - root.clientHeight)
            : 0,
        };
      });
      expect(overflow).toEqual({ vertical: 0, horizontal: 0, page: 0 });
    });
  });

  test('changes channel instantly and without snow under reduced motion', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await expect(tube(launched)).toHaveAttribute('data-channel', '1');
      // La nieve se marca en el canvas mientras dura; aquí no debe aparecer nunca.
      await window.evaluate(() => {
        const canvas = document.querySelector('[data-tube] canvas');
        const seen = { snow: false };
        (globalThis as unknown as { __snow: typeof seen }).__snow = seen;
        if (!canvas) return;
        new MutationObserver(() => {
          if (canvas.hasAttribute('data-snow')) seen.snow = true;
        }).observe(canvas, { attributes: true });
      });
      await window.keyboard.press('2');
      await expect(tube(launched)).toHaveAttribute('data-channel', '2');
      await window.keyboard.press('ArrowRight');
      await expect(tube(launched)).toHaveAttribute('data-channel', '3');
      const snowed = await window.evaluate(
        () => (globalThis as unknown as { __snow: { snow: boolean } }).__snow.snow,
      );
      expect(snowed).toBe(false);
    });
  });
});
