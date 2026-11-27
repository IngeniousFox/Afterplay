import type { Locator, Page } from '@playwright/test';
import { expect, launchAfterplay, type LaunchedApp, test } from './fixtures';
import {
  BARE,
  DROPPED,
  ENDLESS,
  FINISHED,
  giveOverviewArt,
  overviewExtras,
  overviewLibrary,
  PLANNED,
  PLAYING,
  REPLAYED,
  SHORT,
  UNPLAYED,
  UNRELEASED,
  UNTIMED,
} from './overviewFixture';

// EL OVERVIEW DE UN JUEGO (B): el edificio en alzado por estado (grúa,
// tejado, solo esperas), las líneas de cuánto tarda la gente y «a tu ritmo»,
// los rótulos sin pisarse ni pisar la calle, el tooltip de una franja, el
// titular por estado, el solar de un juego del Plan con y sin tiempos, y que
// las acciones de la cabecera siguen funcionando. Y la costura (C): sus luces
// bajo el pliegue, las frases que nombran un día llevan a su piso en la
// pestaña Sessions, y una sola estimación por página. Biblioteca inventada
// (e2e/overviewFixture.ts).

let launched: LaunchedApp;

test.beforeAll(async () => {
  launched = await launchAfterplay({ games: overviewLibrary(), afterSeed: overviewExtras });
  await launched.window.emulateMedia({ reducedMotion: 'reduce' });
  await giveOverviewArt(launched.app, launched.window, launched.sandbox);
});

test.afterAll(async () => {
  await launched.app.close().catch(() => {});
  launched.sandbox.cleanup();
});

const open = async (title: string, planned = false): Promise<Page> => {
  const { window, sandbox } = launched;
  const id = sandbox.gameIds.get(title) as string;
  // Por Home, para que la ficha se monte de nuevo en Overview aunque sea la misma.
  await window.evaluate(() => {
    globalThis.location.hash = '#/home';
  });
  await window.waitForFunction(() => globalThis.location.hash === '#/home');
  await window.evaluate(
    (hash) => {
      globalThis.location.hash = hash;
    },
    `#/${planned ? 'plan' : 'games'}/${id}`,
  );
  await expect(window.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(window.locator('[data-elevation-says]')).toBeVisible();
  return window;
};

const box = async (locator: Locator): Promise<{ top: number; bottom: number }> => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('not visible');
  return { top: rect.y, bottom: rect.y + rect.height };
};

test('playing: a building with a crane, its notes apart from each other and the street', async () => {
  const page = await open(PLAYING);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'crane');
  await expect(page.locator('[data-detail-kicker]')).toContainText('Playing since');
  await expect(page.locator('[data-elevation-headline]')).toHaveText(/^17h \d+m in\.$/);
  await expect(page.locator('[data-elevation-second]')).toContainText('past the usual ending.');
  await expect(page.locator('[data-elevation-mark="main"]')).toContainText('Usual ending, 12h');
  await expect(page.locator('[data-elevation-above]')).toContainText('Further up');
  await expect(page.locator('[data-figure="sessions"]')).toContainText(
    'over 12 days, in two spells',
  );
  await expect(page.locator('[data-elevation-light]')).toHaveCount(41);

  const notes = page.locator('[data-elevation-note]');
  const count = await notes.count();
  expect(count).toBeGreaterThanOrEqual(5);
  expect(count).toBeLessThanOrEqual(7);
  await expect(page.locator('[data-elevation-note="last"]')).toContainText('Last sat down on');
  await expect(page.locator('[data-elevation-note="rarest"]')).toContainText('Far Pass');
  await expect(page.locator('[data-elevation-note="burst"]')).toContainText(
    '9 achievements in one sitting',
  );

  const street = await box(page.locator('[data-elevation] [data-elevation-band]').first());
  const boxes = await Promise.all(Array.from({ length: count }, (_, i) => box(notes.nth(i))));
  const sorted = [...boxes].sort((a, b) => a.top - b.top);
  for (let i = 1; i < sorted.length; i++)
    expect(sorted[i]!.top, 'two notes overlap').toBeGreaterThanOrEqual(sorted[i - 1]!.bottom - 0.5);
  // La calle está bajo la primera franja (la sentada más vieja, abajo del todo).
  for (const note of boxes) expect(note.bottom).toBeLessThanOrEqual(street.bottom + 1);
});

test('a band says its day, times and length in the app tooltip', async () => {
  const page = await open(PLAYING);
  await page.locator('[data-elevation-band]').nth(3).hover();
  const tip = page.locator('[data-slot=tooltip-content]');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(/\d\d:\d\d to \d\d:\d\d/);
  await expect(tip).toContainText(/\d+h|\d+m/);
});

test('short and still going: a small house, at your pace and the outline of what is left', async () => {
  const page = await open(SHORT);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'crane');
  await expect(page.locator('[data-elevation-mark="pace"]')).toContainText('At your pace, about');
  await expect(page.locator('[data-elevation-ghost]')).toBeVisible();
  await expect(page.locator('[data-elevation-second]')).toContainText(
    'from the usual ending, at your pace.',
  );
  await expect(
    page.locator('[data-elevation-note]').filter({ hasText: 'Just a quick look at the map' }),
  ).toBeVisible();
});

test('finished: a roof and a flag, the note of that day and the stars', async () => {
  const page = await open(FINISHED);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'roof');
  await expect(page.locator('[data-elevation-headline]')).toHaveText('Finished in 19h 45m.');
  await expect(page.locator('[data-elevation-second]')).toHaveText(
    '3h 45m more than most people take.',
  );
  const finished = page.locator('[data-elevation-note]').filter({ hasText: 'Finished on' });
  await expect(finished).toContainText('You gave it 3 of 5.');
  await expect(finished).toContainText('“The last stretch dragged a little”');
});

test('no ending and hours written by hand: rebar only, a hatched base, no marks', async () => {
  const page = await open(ENDLESS);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'rebar');
  await expect(page.locator('[data-elevation-headline]')).toContainText(', and no roof.');
  await expect(page.locator('[data-elevation-mark]')).toHaveCount(0);
  await expect(page.locator('[data-elevation-base]')).toHaveCount(1);
  await expect(page.locator('[data-elevation-note="hand"]')).toHaveText(
    /386h written down by hand/,
  );
  await expect(page.locator('[data-elevation-note="resting"]')).toContainText('Resting since');
  await expect(page.locator('figcaption').first()).toContainText('One floor is 25 hours of play');
});

test('put down: rebar and the note of that moment', async () => {
  const page = await open(DROPPED);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'rebar');
  await expect(page.locator('[data-elevation-headline]')).toContainText('in, then put down.');
  await expect(
    page.locator('[data-elevation-note]').filter({ hasText: 'Put down on' }),
  ).toContainText('Lost the thread after the flood level');
});

test('a game you have not played yet: its plot, no building', async () => {
  const page = await open(UNPLAYED);
  await expect(page.locator('[data-elevation]')).toHaveCount(0);
  await expect(page.locator('[data-plot="outline"]')).toBeVisible();
  await expect(page.locator('[data-elevation-headline]')).toHaveText('Not started yet.');
});

test('a Plan game with times: the outline at your pace and buildings of yours for scale', async () => {
  const page = await open(PLANNED, true);
  await expect(page.locator('[data-detail-kicker]')).toContainText('On your Plan since');
  await expect(page.locator('[data-plot="outline"]')).toBeVisible();
  await expect(page.locator('[data-elevation-headline]')).toHaveText('60h for most people.');
  await expect(page.locator('[data-elevation-mark="pace"]')).toContainText('At your pace, about');
  await expect(page.locator('[data-plot-neighbour]').first()).toBeVisible({ timeout: 15_000 });
  expect(await page.locator('[data-plot-neighbour]').count()).toBeLessThanOrEqual(4);
  await expect(page.locator('[data-figure="waiting"]')).toContainText('since');
  await expect(page.locator('[data-figure="achievements"]')).toContainText('88');
  await expect(page.locator('[data-fact="aside"]')).toContainText('finished games');
});

test('a Plan game not out yet, and one nobody timed: just the plot and a sign', async () => {
  let page = await open(UNRELEASED, true);
  await expect(page.locator('[data-detail-kicker]')).toContainText('On your Plan, not out yet.');
  await expect(page.locator('[data-plot-sign]')).toHaveText(/^Out on \d+ \w+ \d{4}$/);
  await expect(page.locator('[data-elevation-second]')).toHaveText(/days to go\.$/);
  page = await open(UNTIMED, true);
  await expect(page.locator('[data-plot-sign]')).toHaveText('Not timed yet');
  await expect(page.locator('[data-elevation-headline]')).toHaveText('On your Plan.');
});

test('every action of the header still works', async () => {
  const page = await open(PLAYING);
  // «Change status» de la cabecera lleva al formulario del panel, ya a la vista.
  await page.getByRole('button', { name: 'Change status' }).first().click();
  await expect(page.locator('#status-form')).toBeInViewport();
  await expect(page.locator('#status-form [data-status-form] button').first()).toBeFocused();

  await page.getByRole('button', { name: 'Add spend' }).first().click();
  await expect(page.getByLabel('Note', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  for (const name of [
    'Change cover / hero',
    'Open install folder',
    'Refresh everything for this game',
    'Delete game',
  ])
    await expect(page.getByRole('button', { name }).first()).toBeAttached();
  await expect(page.getByRole('button', { name: 'Play' }).first()).toBeVisible();
  for (const name of ['Overview', 'Sessions', 'Achievements', 'Saves', 'Notes'])
    await expect(page.getByRole('tab', { name: new RegExp(`^${name}`) })).toBeVisible();

  // Lo que era de las tarjetas sigue a mano bajo el pliegue.
  await expect(page.getByRole('button', { name: 'Edit Steam App ID' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Refresh times' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Refresh ratings' })).toBeAttached();
  await expect(page.getByText('Playthrough', { exact: true })).toBeAttached();
  await expect(page.getByRole('button', { name: 'See in Journey' })).toBeAttached();

  const plan = await open(PLANNED, true);
  await expect(plan.getByRole('button', { name: 'Add to library' }).first()).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Up next' }).first()).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Notes' }).first()).toBeVisible();
});

const pickedFloorInView = async (page: Page, key: string): Promise<void> => {
  await expect(page.getByRole('tab', { name: /^Sessions/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const floor = page.locator(`[data-game-lights] [data-floor="${key}"]`);
  await expect(floor).toHaveAttribute('data-selected', 'true');
  await expect(floor).toBeInViewport();
};

test('when you played it: its latest spell as floors, and a floor goes to its day', async () => {
  const page = await open(PLAYING);
  const lights = page.locator('[data-overview-lights]');
  await expect(page.getByText('Recent sessions', { exact: true })).toHaveCount(0);
  await expect(lights.locator('[data-floor]')).toHaveCount(8);
  await expect(lights.locator('[data-overview-spell]')).toContainText(/\d+ days, \d+h( \d+m)?/);
  await expect(lights.locator('[data-light]').first()).toBeAttached();
  await expect(
    page.locator('[data-recent-sessions]').getByRole('button', { name: 'See all 12 sessions' }),
  ).toBeVisible();

  const key = (await lights.locator('[data-floor]').nth(1).getAttribute('data-floor')) as string;
  await lights.locator(`[data-floor-button="${key}"]`).click();
  await pickedFloorInView(page, key);
});

test('a sentence that names a day goes to its floor, and a far spell comes near', async () => {
  let page = await open(PLAYING);
  const last = page.locator('[data-working-panel] button[data-figure="last"]');
  await expect(last).toBeVisible();
  await last.click();
  const lastKey = (await page
    .locator('[data-game-lights] [data-floor][data-selected]')
    .getAttribute('data-floor')) as string;
  await pickedFloorInView(page, lastKey);

  // «Started on…» habla de la primera temporada, que en la pestaña está lejos.
  page = await open(PLAYING);
  const started = page.locator('[data-elevation-note="started"]');
  const key = (await started.getAttribute('data-goes-to')) as string;
  expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await started.click();
  await pickedFloorInView(page, key);
  await expect(page.locator(`[data-spell="near"] [data-floor="${key}"]`)).toBeVisible();
});

test('one estimate per page: For you does not repeat the headline at your pace', async () => {
  let page = await open(SHORT);
  await expect(page.locator('[data-elevation-second]')).toContainText('at your pace');
  await expect(page.locator('[data-for-you-line="estimate"]')).toHaveCount(0);
  page = await open(PLANNED, true);
  await expect(page.locator('[data-elevation-second]')).toHaveText(/^About \d+h for you\.$/);
  await expect(page.locator('[data-for-you-line="estimate"]')).toHaveCount(0);
});

test('the building takes the light of its game', async () => {
  const page = await open(PLAYING);
  await expect(page.locator('[data-elevation-light-color]')).toHaveAttribute(
    'data-elevation-light-color',
    /^#[0-9a-f]{6}$/,
  );
});

const resizeTo = async (width: number, height: number): Promise<void> => {
  await launched.app.evaluate(
    ({ BrowserWindow }, next) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(next.width, next.height);
    },
    { width, height },
  );
  await launched.window.waitForFunction((w) => globalThis.innerWidth === w, width);
};

const pageScroller = (page: Page): Promise<number> =>
  page.evaluate(
    () => (document.querySelector('[role="tabpanel"]')?.parentElement as HTMLElement).scrollTop,
  );

test("a game's Sessions tab keeps its building in view while its list scrolls on its own", async () => {
  const before = await launched.window.evaluate(() => ({
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
  }));
  await resizeTo(1440, 900);
  try {
    let page = await open(PLAYING);
    await page.getByRole('tab', { name: /^Sessions/ }).click();
    const side = page.locator('[data-game-side]');
    await expect(side).toBeVisible();
    // La lista es más alta que su panel: se desplaza dentro.
    const panel = await side.evaluate((el) => ({
      scroll: el.scrollHeight,
      client: el.clientHeight,
    }));
    expect(panel.scroll).toBeGreaterThan(panel.client + 100);

    // Al final de la página, el edificio sigue a la vista.
    const pageEnd = await page.evaluate(() => {
      const scroller = document.querySelector('[role="tabpanel"]')?.parentElement as HTMLElement;
      scroller.scrollTo({ top: scroller.scrollHeight });
      return scroller.scrollTop;
    });
    await page.waitForTimeout(300);
    const floors = page.locator('[data-game-lights] [data-floor]');
    let seen = 0;
    for (let i = 0; i < (await floors.count()); i++) {
      const box = await floors.nth(i).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= 900) seen += 1;
    }
    expect(seen).toBeGreaterThan(0);

    // El panel se desplaza solo, sin mover la página.
    const moved = await side.evaluate((el) => {
      el.scrollTo({ top: 300 });
      return el.scrollTop;
    });
    expect(moved).toBeGreaterThan(0);
    expect(await pageScroller(page)).toBe(pageEnd);

    // Llegar a un día desde el Overview: el piso y su día en el panel, a la vista.
    page = await open(PLAYING);
    const started = page.locator('[data-elevation-note="started"]');
    const key = (await started.getAttribute('data-goes-to')) as string;
    await started.click();
    await expect(page.locator(`[data-game-lights] [data-floor="${key}"]`)).toBeInViewport();
    await expect(page.locator(`[data-game-side] [data-game-day="${key}"]`)).toBeInViewport();
  } finally {
    await resizeTo(before.width, before.height);
  }
});

// ── Segunda pasada: el panel de trabajo ──

test('the working panel gives its figures, and the ones that lead somewhere go there', async () => {
  const page = await open(PLAYING);
  const panel = page.locator('[data-working-panel]');
  for (const key of ['average', 'sessions', 'achievements', 'spent', 'perHour', 'last'])
    await expect(panel.locator(`[data-figure="${key}"]`)).toBeVisible();
  // Ninguna cifra repite el titular (el tiempo jugado ya lo dice él).
  await expect(panel.locator('[data-figure="played"]')).toHaveCount(0);
  await expect(panel.locator('[data-figure="average"] [data-value]')).toHaveAttribute(
    'data-value',
    /^\d+h( \d+m)?$|^\d+m$/,
  );
  // Lo que decían las frases va bajo su cifra.
  await expect(panel.locator('[data-figure="achievements"]')).toContainText('rarest: Far Pass');
  await expect(panel.locator('[data-figure="last"]')).toContainText('for 1h 33m');
  await expect(panel.locator('[data-figure="sessions"] [data-value]')).toHaveAttribute(
    'data-value',
    '12',
  );
  await expect(panel.locator('[data-figure="achievements"] [data-value]')).toHaveAttribute(
    'data-value',
    '41 of 62',
  );
  await expect(panel.locator('[data-figure="perHour"]')).toContainText('€0.76');
  await panel.locator('[data-figure="sessions"]').click();
  await expect(page.getByRole('tab', { name: /^Sessions/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('status changes with a note right in the panel, and the stars rate the playthrough', async () => {
  const page = await open(REPLAYED);
  const block = page.locator('#status-form');
  await expect(block).toBeVisible();
  await expect(block.getByText('Playthrough', { exact: true })).toBeVisible();
  // Cerrado: el estado y su desplegable; ni nota ni Save hasta elegir otro.
  await expect(block.getByRole('button', { name: 'Save status' })).toHaveCount(0);
  await block.getByRole('button', { name: 'Mark as Playing', exact: true }).click();
  await page.getByText('Put on Hold', { exact: true }).click();
  await expect(block.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await block.getByPlaceholder('Add a note (e.g. Chapter 3)…').fill('Waiting for a patch');
  await block.getByRole('button', { name: 'Save status' }).click();
  await expect(page.locator('[data-detail-kicker]')).toContainText('Resting since');
  const history = await page.evaluate(
    (id) => globalThis.api.games.getById(id as never).then((game) => game?.stateHistory ?? []),
    launched.sandbox.gameIds.get(REPLAYED) as string,
  );
  expect(history.at(-1)?.note).toBe('Waiting for a patch');

  await block.getByRole('button', { name: 'Rate 4 out of 5' }).click();
  await expect
    .poll(() =>
      page.evaluate(
        (id) =>
          globalThis.api.games.getById(id as never).then((game) => game?.iterations.at(-1)?.rating),
        launched.sandbox.gameIds.get(REPLAYED) as string,
      ),
    )
    .toBe(4);
});

test('notes are in sight in the panel and editable', async () => {
  const page = await open(PLAYING);
  const panel = page.locator('[data-working-panel]');
  await expect(
    panel.getByRole('button', { name: 'Add notes about this game — markdown supported.' }),
  ).toBeVisible();
  await expect(panel.getByText('Stuck in the river again')).toBeVisible();
});

test('the last sessions are rows with their note and delete buttons in sight', async () => {
  const page = await open(BARE);
  const rows = page.locator('[data-recent-sessions] [data-recent-session]');
  await expect(rows).toHaveCount(5);
  const first = rows.first();
  const id = (await first.getAttribute('data-recent-session')) as string;
  await expect(first.getByRole('button', { name: 'Add a note' })).toBeVisible();
  const trash = first.getByRole('button', { name: 'Delete session' });
  await expect(trash).toBeVisible();
  const box = await trash.boundingBox();
  expect(box && box.width >= 36 && box.height >= 36).toBe(true);
  await trash.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(page.locator(`[data-recent-session="${id}"]`)).toHaveCount(0);
  await expect(
    page.locator('[data-working-panel] [data-figure="sessions"] [data-value]'),
  ).toHaveAttribute('data-value', '5');
});

test('a Plan game: its own figures, notes in sight and no repeated actions', async () => {
  const page = await open(PLANNED, true);
  const panel = page.locator('[data-working-panel]');
  for (const key of ['waiting', 'achievements', 'spent', 'place'])
    await expect(panel.locator(`[data-figure="${key}"]`)).toBeVisible();
  // Ni «to beat» ni «a tu ritmo»: los dice el titular.
  await expect(panel.locator('[data-figure="toBeat"], [data-figure="pace"]')).toHaveCount(0);
  await expect(panel.locator('[data-figure="place"]')).toContainText('#1');
  // Las acciones, solo en la cabecera: ningún botón repetido en el panel.
  await expect(panel.getByRole('button', { name: 'Add to library' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add to library' })).toHaveCount(1);
  await expect(
    panel.getByRole('button', { name: 'Add notes about this game — markdown supported.' }),
  ).toBeVisible();
});
