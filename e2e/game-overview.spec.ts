import type { Locator, Page } from '@playwright/test';
import { expect, launchAfterplay, type LaunchedApp, test } from './fixtures';
import {
  BARE,
  DROPPED,
  ENDLESS,
  FINISHED,
  giveOverviewArt,
  LONG_TITLE,
  NEW_RUN,
  NO_LENGTHS,
  overviewExtras,
  overviewLibrary,
  PLAN_TIMED,
  PLANNED,
  PLAYING,
  REPLAYED,
  SHORT,
  UNPLAYED,
  UNRELEASED,
  UNTIMED,
} from './overviewFixture';

// LA PÁGINA DE UN JUEGO, PARA ESCRITORIO (maqueta C, una sola página sin
// pestañas): la cabecera de una línea con el estado que se cambia ahí mismo y
// la franja que salta a cada parte; el carril con la calle de noche y su
// edificio por estado (grúa, tejado, solo esperas), las tres duraciones como
// líneas y sus botones, los vecinos de la Library y las tarjetas de la
// partida, los guardados y lo que costó; el titular, las cifras, la tabla de
// sus últimas sesiones con «Reached» y el calendario; una sesión encendida a
// la vez en las tres vistas; todas sus sesiones, lo que es y la historia con
// su cinta más abajo. Y la página del Plan, con la misma forma. Biblioteca
// inventada (e2e/overviewFixture.ts).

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

const headerStatus = (page: Page): Locator => page.locator('[data-status-control="header"]');

/** El botón de la franja de arriba que salta a la parte `key` de la página. */
const anchor = (page: Page, key: string): Locator =>
  page.locator(`[data-detail-anchors] [data-anchor="${key}"]`);

/** Una parte de la página (`PageSection`), por su clave. */
const section = (page: Page, key: string): Locator => page.locator(`#game-section-${key}`);

test('playing: a one-line header, a crane, the usual ending chosen and no fixed notes', async () => {
  const page = await open(PLAYING);
  await expect(page.locator('[data-detail-header="line"]')).toBeVisible();
  await expect(page.locator('[data-detail-kicker]')).toHaveCount(0);
  await expect(headerStatus(page)).toContainText('Playing');
  await expect(headerStatus(page)).toContainText(/since \d+ \w+/);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'crane');
  await expect(page.locator('[data-elevation-headline]')).toHaveText(/^17h \d+m in\.$/);
  await expect(page.locator('[data-elevation-second]')).toContainText('past the usual ending.');
  const main = page.locator('[data-elevation-mark="main"]');
  await expect(main).toContainText('Usual ending, 12h');
  await expect(main).toHaveAttribute('data-chosen', 'true');
  await expect(page.locator('[data-length="main"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-length="main"]')).toContainText(/passed \d+ \w+/);
  await expect(page.locator('[data-length="extras"]')).toContainText(/to go/);
  await expect(page.locator('[data-elevation-total]')).toHaveText(/^17h \d+m$/);
  await expect(page.locator('[data-figure="sessions"]')).toContainText(
    'over 12 days, in two spells',
  );
  await expect(page.locator('[data-elevation-light]')).toHaveCount(41);
  // Un vecino mucho más alto que el recuadro se corta y se desvanece hacia arriba.
  await expect(page.locator('[data-neighbour-capped]')).toHaveCount(1);
  await expect(page.locator('[data-elevation-note]')).toHaveCount(0);
  await expect(page.locator('[data-elevation-above]')).toHaveCount(0);
});

test('a band says its day, times, length and achievements in the app card', async () => {
  const page = await open(PLAYING);
  await page.locator('[data-elevation-band]').nth(3).hover();
  const card = page.locator('[data-band-card]');
  await expect(card).toBeVisible();
  await expect(card).toContainText(/\d\d:\d\d to \d\d:\d\d, \d+h|\d\d:\d\d to \d\d:\d\d, \d+m/);
  await expect(card).toContainText('achievement');
  // Con el teclado también: la franja se enfoca y enseña su tarjeta.
  await page.mouse.move(2, 2);
  await page.locator('[data-elevation-band]').nth(5).focus();
  await expect(page.locator('[data-band-card]')).toHaveCount(1);
  await expect(page.locator('[data-band-card]')).toBeVisible();
});

test('one session lights up together on the building, in the table and in the calendar', async () => {
  const page = await open(PLAYING);
  const row = page.locator('[data-recent-session]').first();
  const id = (await row.getAttribute('data-recent-session')) as string;
  await row.hover();
  await expect(row).toHaveAttribute('data-hot', 'true');
  await expect(page.locator(`[data-elevation-band="${id}"]`)).toHaveAttribute('data-hot', 'true');
  const day = page.locator('[data-overview-day][data-hot]');
  await expect(day).toHaveCount(1);
  await expect(day.locator(`[data-light="${id}"]`)).toBeAttached();
  // Saliendo se apaga.
  await page.mouse.move(2, 2);
  await expect(page.locator('[data-elevation-band][data-hot]')).toHaveCount(0);
  await expect(page.locator('[data-overview-day][data-hot]')).toHaveCount(0);
});

test('choosing a length draws its line solid and the second sentence follows it', async () => {
  const page = await open(PLAYING);
  await expect(page.locator('[data-elevation-mark="full"]')).toHaveCount(0);
  const usual = page.locator('[data-elevation-mark="main"] i');
  const scene = page.locator('[data-overview-scene]');
  // Respecto al recuadro: hacer clic desplaza la página hasta el botón.
  const lineTop = async (): Promise<number> =>
    (await usual.boundingBox())!.y - (await scene.boundingBox())!.y;
  const before = await lineTop();
  await page.locator('[data-length="full"]').click();
  await expect(page.locator('[data-length="full"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-elevation-mark="full"]')).toHaveAttribute('data-chosen', 'true');
  await expect(page.locator('[data-elevation-mark="full"]')).toContainText('Everything, 35h');
  await expect(page.locator('[data-elevation-mark="main"]')).not.toHaveAttribute(
    'data-chosen',
    'true',
  );
  await expect(page.locator('[data-elevation-second]')).toHaveText(/short of everything\.$/);
  // El eje se estira para que quepa: el edificio encoge y la línea habitual baja.
  expect(await lineTop()).toBeGreaterThan(before + 20);
});

test('the last sessions are a table with a Reached column', async () => {
  const page = await open(PLAYING);
  const table = page.locator('[data-recent-sessions] table');
  for (const name of ['Day', 'Length', 'Reached', 'What happened'])
    await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible();
  const total = (await page.locator('[data-elevation-headline]').textContent())!.replace(
    / in\.$/,
    '',
  );
  await expect(page.locator('[data-recent-session]').first().locator('[data-reached]')).toHaveText(
    total,
  );
  await expect(
    page.locator('[data-recent-sessions]').getByRole('button', { name: 'See all 12' }),
  ).toBeVisible();
});

test('a neighbour in the street is a link to that game', async () => {
  const page = await open(PLAYING);
  const next = page.locator('[data-street-neighbour]').first();
  await expect(next).toBeVisible();
  const title = (await next.getAttribute('data-neighbour-title')) as string;
  await expect(next).toHaveAttribute('aria-label', new RegExp(`in your library: ${title}, `));
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
});

test('short and still going: a small house and the way to the usual ending at your pace', async () => {
  const page = await open(SHORT);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'crane');
  await expect(page.locator('[data-elevation-second]')).toContainText(
    'from the usual ending, at your pace.',
  );
});

test('finished: a roof, its dates and stars in the rail, the note in History', async () => {
  const page = await open(FINISHED);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'roof');
  await expect(page.locator('[data-elevation-headline]')).toHaveText('Finished in 19h 45m.');
  await expect(page.locator('[data-elevation-second]')).toHaveText(
    '3h 45m more than most people take.',
  );
  await expect(headerStatus(page)).toContainText(/Beaten\s*on \d+ \w+/);
  const panel = page.locator('[data-working-panel]');
  // En el panel, el control solo dice el estado: «Finished» ya dice cuándo.
  await expect(panel.locator('[data-status-control="panel"]')).toHaveText('Beaten');
  // Lo que dice la gente, en una línea bajo el titular, con su refresco.
  const ratings = page.locator('[data-overview-centre] [data-panel-ratings]');
  await expect(ratings.locator('[data-rating-figure]')).toHaveCount(1);
  await expect(ratings.getByRole('button', { name: 'Refresh ratings' })).toBeVisible();
  await expect(panel.locator('[data-panel-ratings]')).toHaveCount(0);
  await expect(panel.getByText('Finished', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Rate 3 out of 5' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-history-section]')).toContainText(
    'The last stretch dragged a little',
  );
});

test('no ending and hours written by hand: rebar only, a hatched base, no lines or lengths', async () => {
  const page = await open(ENDLESS);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'rebar');
  await expect(page.locator('[data-elevation-headline]')).toContainText(', and no roof.');
  await expect(page.locator('[data-elevation-mark]')).toHaveCount(0);
  await expect(page.locator('[data-length]')).toHaveCount(0);
  await expect(page.locator('[data-elevation-base]')).toHaveCount(1);
  await expect(page.locator('[data-overview-legend]')).toContainText(
    'the hatched base is 386h written down by hand',
  );
  await expect(page.locator('[data-overview-legend]')).toContainText(
    'One floor is 25 hours of play',
  );
  await expect(page.locator('[data-working-panel]')).toContainText('Endless game');
});

// V19-4: the small box beside the title of a game with no cover was an empty
// brown rectangle; it carries the game's initials, as Home and Library do.
test('a game without a cover has its initials on the box beside its title', async () => {
  const page = await open(BARE);
  const header = page.locator('[data-detail-header="line"]');
  await expect(header.locator('[data-initials-plate]')).toHaveText('GS');
  const covered = await open(PLAYING);
  await expect(covered.locator('[data-detail-header="line"] [data-initials-plate]')).toHaveCount(0);
});

test('no lengths at all: no lines, and the action to look them up again', async () => {
  const page = await open(NO_LENGTHS);
  await expect(page.locator('[data-elevation-mark]')).toHaveCount(0);
  await expect(page.locator('[data-length]')).toHaveCount(0);
  await expect(page.locator('[data-lengths="none"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fetch times from HowLongToBeat' })).toBeVisible();
});

test('put down: rebar, and the note of that moment in History', async () => {
  const page = await open(DROPPED);
  await expect(page.locator('[data-elevation]')).toHaveAttribute('data-elevation', 'rebar');
  await expect(page.locator('[data-elevation-headline]')).toContainText('in, then put down.');
  const history = page.locator('[data-history-section]');
  await expect(
    history.locator('[data-history-entry="status"]').filter({ hasText: 'Dropped' }),
  ).toContainText('Lost the thread after the flood level');
});

test('History: a ribbon of its statuses and roomy rows with their actions in sight', async () => {
  const page = await open(DROPPED);
  const history = page.locator('[data-history-section]');
  await history.scrollIntoViewIfNeeded();
  await expect(history.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(history.getByRole('button', { name: 'See in Journey' })).toBeVisible();
  const ribbon = history.locator('[data-history-ribbon]');
  await expect(ribbon).toBeVisible();
  await expect(ribbon.locator('[data-ribbon-stretch="library"]')).toHaveCount(1);
  await expect(ribbon.locator('[data-ribbon-stretch="dropped"]')).toHaveCount(1);
  // Un tramo estrecho dice lo suyo en la tarjeta de la app; se puede enfocar.
  const narrow = ribbon.locator('[data-ribbon-stretch="on_hold"]');
  await expect(narrow).toHaveAttribute('tabindex', '0');
  await narrow.hover();
  await expect(page.locator('[data-slot=tooltip-content]')).toContainText('On Hold');
  // Con el teclado: del tramo de antes, Tab lleva a él y su tarjeta se abre.
  await page.mouse.move(2, 2);
  await expect(page.locator('[data-slot=tooltip-content]')).toHaveCount(0);
  await ribbon.locator('[data-ribbon-stretch]').nth(1).focus();
  await page.keyboard.press('Tab');
  await expect(narrow).toBeFocused();
  await expect(
    page.locator('[data-slot=tooltip-content]').filter({ hasText: 'On Hold' }),
  ).toBeVisible();
  const rows = history.locator('[data-history-entry]');
  await expect(rows).toHaveCount(5);
  await expect(rows.first().getByRole('button', { name: 'Edit entry' })).toBeVisible();
  await expect(rows.first().getByRole('button', { name: 'Delete status entry' })).toBeVisible();
  await expect(rows.first().locator('time')).toHaveText(/^\d{1,2} \w{3} \d{4}$/);
  await history.getByRole('button', { name: /^Show all \d+$/ }).click();
  expect(await rows.count()).toBeGreaterThan(5);
});

test('a game you have not played yet: its plot outlined to the chosen length', async () => {
  const page = await open(UNPLAYED);
  await expect(page.locator('[data-elevation]')).toHaveCount(0);
  await expect(page.locator('[data-plot="outline"]')).toBeVisible();
  // BIB-H26: the label is there whatever the height of the plot.
  await expect(page.locator('[data-plot-label]')).toContainText('Its plot');
  await expect(page.locator('[data-elevation-headline]')).toHaveText('Not started yet.');
  await expect(page.locator('[data-overview-empty]')).toContainText('No sessions yet');
  // Solo las cifras que dicen algo: sin gasto, ni «€0.00 Spent»; queda desde
  // cuándo lo tienes.
  const figures = page.locator('[data-overview-centre] [data-figure]');
  await expect(figures).toHaveCount(1);
  await expect(page.locator('[data-figure="spent"]')).toHaveCount(0);
  await expect(page.locator('[data-figure="since"]')).toContainText('In your library since');
  await expect(page.locator('[data-recent-sessions]')).toHaveCount(0);
  const before = (await page.locator('[data-plot="outline"]').boundingBox())!.height;
  await page.locator('[data-length="extras"]').click();
  await expect(page.locator('[data-elevation-second]')).toContainText('with the extras');
  expect((await page.locator('[data-plot="outline"]').boundingBox())!.height).toBeGreaterThan(
    before,
  );
});

test('a Plan game with times: its plot, the lengths and two finished games of yours beside it', async () => {
  const page = await open(PLAN_TIMED, true);
  await expect(page.locator('[data-plot="outline"]')).toBeVisible();
  await expect(page.locator('[data-elevation-headline]')).toHaveText('22h for most people.');
  await expect(page.locator('[data-elevation-mark="main"]')).toHaveAttribute('data-chosen', 'true');
  await expect(page.locator('[data-length="main"]')).toContainText(/about \d+h for you/);
  // Los vecinos son terminados tuyos de un tamaño parecido, y llevan a su ficha.
  const neighbours = page.locator('[data-street-neighbour]');
  await expect(neighbours.first()).toBeVisible({ timeout: 15_000 });
  expect(await neighbours.count()).toBeLessThanOrEqual(2);
  await expect(neighbours.first()).toHaveAttribute('aria-label', /^A game you finished/);
  await expect(page.locator('[data-overview-legend]')).toContainText('games you finished');
  await expect(page.locator('[data-figure="waiting"]')).not.toContainText('since');
  // Sin gasto no hay cifra de gastado; apuntar uno está en el panel.
  await expect(page.locator('[data-figure="spent"]')).toHaveCount(0);
  await page.locator('[data-panel-plan]').getByRole('button', { name: 'Add spend' }).click();
  await expect(page.getByLabel('Note', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-panel-release]')).toHaveText('Out since 2022');
  await expect(page.locator('[data-fact="aside"]')).toContainText('finished games');
  // Lo que es, en «About» más abajo y sin repetir lo que tarda la gente.
  const about = section(page, 'about');
  await expect(about.getByRole('heading', { name: 'About' })).toBeAttached();
  await expect(about.getByText('How long people take')).toHaveCount(0);
  await expect(page.locator('[data-history-section]')).toBeAttached();
  // Sin la tarjeta «How long to beat».
  await expect(page.getByText('Estimated times for this game')).toHaveCount(0);
  const title = (await neighbours.first().getAttribute('data-neighbour-title')) as string;
  await neighbours.first().click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
});

test('the Plan game page has the one-line header: where it is, Add to library, Up next', async () => {
  const page = await open(PLANNED, true);
  await expect(page.locator('[data-detail-header="line"]')).toBeVisible();
  await expect(page.locator('[data-detail-kicker]')).toHaveCount(0);
  const standing = page.locator('[data-plan-standing]');
  await expect(standing).toHaveText(/^On your Plan, since \d+ \w{3}$/);
  // Un texto, no un botón.
  expect(await standing.evaluate((el) => el.tagName)).toBe('SPAN');
  await expect(page.getByRole('button', { name: 'Add to library' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Up next', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // La cabecera de una línea no lleva un botón «Notes» propio: las notas se
  // escriben en «Your notes», y a esa parte salta la franja de abajo.
  await expect(
    page.locator('[data-detail-header="line"]').getByRole('button', { name: 'Notes', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notes', exact: true })).toHaveCount(1);
  await expect(anchor(page, 'notes')).toHaveText('Notes');
  for (const name of ['Change cover / hero', 'Refresh everything for this game', 'Delete game'])
    await expect(page.getByRole('button', { name })).toBeVisible();
  // Sin pestañas: la franja salta a cada parte de la página.
  await expect(page.getByRole('tab')).toHaveCount(0);
  for (const key of ['achievements', 'notes', 'about', 'history'])
    await expect(anchor(page, key)).toBeVisible();
  await expect(anchor(page, 'sessions')).toHaveCount(0);
  await expect(anchor(page, 'saves')).toHaveCount(0);
});

test('a Plan game not out yet, and one nobody timed: just the plot and a sign', async () => {
  let page = await open(UNRELEASED, true);
  await expect(page.locator('[data-plan-standing]')).toHaveText('On your Plan, not out yet');
  await expect(page.locator('[data-plot-sign]')).toHaveText(/^Out on \d+ \w+ \d{4}$/);
  await expect(page.locator('[data-elevation-second]')).toHaveText(/days to go\.$/);
  // La fecha la dicen el titular y el cartel: el panel no la repite.
  await expect(page.locator('[data-panel-release]')).toHaveCount(0);
  // Una sola explicación bajo la calle: el recuadro, que dice por qué.
  await expect(page.locator('[data-lengths="none"]')).toContainText('It is not out yet');
  await expect(page.locator('[data-overview-legend]')).toHaveCount(0);
  page = await open(UNTIMED, true);
  await expect(page.locator('[data-plot-sign]')).toHaveText('Not timed yet');
  await expect(page.locator('[data-elevation-headline]')).toHaveText('On your Plan.');
  await expect(page.getByRole('button', { name: 'Fetch times from HowLongToBeat' })).toBeVisible();
});

// BIB-H31: la ruta de la otra casa pintaba la página equivocada (el Plan
// ofrecía «Add to library» a un juego que ya lo estaba).
test('a game opened by the other kind of link goes to its own page', async () => {
  const { window, sandbox } = launched;
  const planned = sandbox.gameIds.get(PLANNED) as string;
  const owned = sandbox.gameIds.get(PLAYING) as string;
  await window.evaluate((hash) => {
    globalThis.location.hash = hash;
  }, `#/games/${planned}`);
  await expect
    .poll(() => window.evaluate(() => globalThis.location.hash))
    .toBe(`#/plan/${planned}`);
  await expect(window.getByRole('heading', { level: 1, name: PLANNED })).toBeVisible();
  await window.evaluate((hash) => {
    globalThis.location.hash = hash;
  }, `#/plan/${owned}`);
  await expect.poll(() => window.evaluate(() => globalThis.location.hash)).toBe(`#/games/${owned}`);
  await expect(window.getByRole('heading', { level: 1, name: PLAYING })).toBeVisible();
  await expect(window.getByRole('button', { name: 'Add to library' })).toHaveCount(0);
});

// BIB-H24: un juego sin jugar abría el control con «Mark as Beaten» elegido, y
// «Save status» sin tocar nada lo daba por terminado.
test('an unplayed game opens the status control with nothing picked', async () => {
  const page = await open(UNPLAYED);
  await headerStatus(page).click();
  const form = page.locator('[data-status-form]');
  await expect(form).toBeVisible();
  await expect(form.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(form.getByRole('button', { name: 'Save status' })).toBeDisabled();
  await expect(form.getByText('Pick the new status to save it.')).toBeVisible();
  await form.getByRole('radio', { name: /Mark as Playing/ }).click();
  await expect(form.getByRole('button', { name: 'Save status' })).toBeEnabled();
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toHaveCount(0);
});

test('every action of the header still works', async () => {
  const page = await open(PLAYING);
  // El estado se abre ahí mismo, con su formulario.
  await headerStatus(page).click();
  const form = page.locator('[data-status-form]');
  await expect(form).toBeVisible();
  await expect(form.getByRole('radio', { name: /Mark as Playing/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(form.getByRole('button', { name: 'Save status' })).toBeDisabled();
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Change status', exact: true })).toHaveCount(0);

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
  await expect(page.getByRole('tab')).toHaveCount(0);
  for (const key of ['achievements', 'notes', 'sessions', 'saves', 'about', 'history'])
    await expect(anchor(page, key)).toBeVisible();

  // Lo que era de las tarjetas sigue a mano.
  await expect(page.getByRole('button', { name: 'Edit Steam App ID' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Refresh times' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh ratings' })).toBeAttached();
  await expect(page.getByText('This playthrough', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'See in Journey' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'See it in Stats' })).toBeAttached();

  const plan = await open(PLANNED, true);
  await expect(plan.getByRole('button', { name: 'Add to library' }).first()).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Up next' }).first()).toBeVisible();
});

const pickedFloorInView = async (page: Page, key: string): Promise<void> => {
  // Su parte «Sessions», más abajo en la misma página, montada y con el piso elegido.
  const floor = section(page, 'sessions').locator(`[data-game-lights] [data-floor="${key}"]`);
  await expect(floor).toHaveAttribute('data-selected', 'true');
  await expect(floor).toBeInViewport();
};

test('when you played it: its latest spell as floors, and a floor goes to its day', async () => {
  const page = await open(PLAYING);
  const lights = page.locator('[data-overview-lights]');
  await expect(lights.locator('[data-floor]')).toHaveCount(8);
  await expect(lights.locator('[data-overview-spell]')).toContainText(/\d+ days, \d+h( \d+m)?/);
  await expect(lights.locator('[data-light]').first()).toBeAttached();

  const key = (await lights.locator('[data-floor]').nth(1).getAttribute('data-floor')) as string;
  await lights.locator(`[data-floor-button="${key}"]`).click();
  await pickedFloorInView(page, key);
});

test('the last-played figure and a band go to their day, even in a far spell', async () => {
  let page = await open(PLAYING);
  const last = page.locator('[data-overview-centre] button[data-figure="last"]');
  await expect(last).toBeVisible();
  await last.click();
  const lastKey = (await page
    .locator('[data-game-lights] [data-floor][data-selected]')
    .getAttribute('data-floor')) as string;
  await pickedFloorInView(page, lastKey);

  // La franja más baja es la primera tarde, de la temporada lejana.
  page = await open(PLAYING);
  await page.locator('[data-elevation-band]').first().click();
  const key = (await page
    .locator('[data-game-lights] [data-floor][data-selected]')
    .getAttribute('data-floor')) as string;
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
  page.evaluate(() => (document.querySelector('[data-detail-scroller]') as HTMLElement).scrollTop);

test('at 1920: the rail on the left, the page beside it, the two lists side by side', async () => {
  const before = await launched.window.evaluate(() => ({
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
  }));
  await resizeTo(1920, 1080);
  try {
    const page = await open(PLAYING);
    const rail = (await page.locator('[data-overview-rail]').boundingBox())!;
    const street = (await page.locator('[data-overview-street]').boundingBox())!;
    const centre = (await page.locator('[data-overview-centre]').boundingBox())!;
    const panel = (await page.locator('[data-working-panel]').boundingBox())!;
    expect(rail.x + rail.width).toBeLessThan(centre.x);
    expect(Math.abs(rail.y - centre.y)).toBeLessThan(2);
    // En el carril, la calle arriba y la partida debajo.
    expect(panel.y).toBeGreaterThan(street.y + street.height - 1);
    expect(panel.x + panel.width).toBeLessThanOrEqual(rail.x + rail.width + 1);
    // Los logros y tus notas, uno al lado del otro.
    const achievements = (await section(page, 'achievements').boundingBox())!;
    const notes = (await section(page, 'notes').boundingBox())!;
    expect(achievements.x + achievements.width).toBeLessThan(notes.x);
    expect(Math.abs(achievements.y - notes.y)).toBeLessThan(2);
    // La cabecera de una línea deja el estado y el edificio en el primer pantallazo.
    await expect(headerStatus(page)).toBeInViewport();
    await expect(page.locator('[data-length="main"]')).toBeInViewport();
  } finally {
    await resizeTo(before.width, before.height);
  }
});

test("a game's Sessions section keeps its building in view while its list scrolls on its own", async () => {
  const before = await launched.window.evaluate(() => ({
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
  }));
  await resizeTo(1440, 900);
  try {
    let page = await open(PLAYING);
    await anchor(page, 'sessions').click();
    await expect(section(page, 'sessions').locator('[data-section-heading]')).toBeFocused();
    await expect(anchor(page, 'sessions')).toHaveAttribute('aria-current', 'location');
    const side = page.locator('[data-game-side]');
    await expect(side).toBeVisible();
    const panel = await side.evaluate((el) => ({
      scroll: el.scrollHeight,
      client: el.clientHeight,
    }));
    expect(panel.scroll).toBeGreaterThan(panel.client + 100);

    // Hasta el final de la parte «Sessions» (debajo siguen About y la historia).
    const pageEnd = await page.evaluate(() => {
      document.getElementById('game-section-sessions')?.scrollIntoView({ block: 'end' });
      return (document.querySelector('[data-detail-scroller]') as HTMLElement).scrollTop;
    });
    await page.waitForTimeout(300);
    const floors = page.locator('[data-game-lights] [data-floor]');
    let seen = 0;
    for (let i = 0; i < (await floors.count()); i++) {
      const box = await floors.nth(i).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= 900) seen += 1;
    }
    expect(seen).toBeGreaterThan(0);

    const moved = await side.evaluate((el) => {
      el.scrollTo({ top: 300 });
      return el.scrollTop;
    });
    expect(moved).toBeGreaterThan(0);
    expect(await pageScroller(page)).toBe(pageEnd);

    // Llegar a un día desde el Overview (la primera franja): el piso y su día, a la vista.
    page = await open(PLAYING);
    await page.locator('[data-elevation-band]').first().click();
    const key = (await page
      .locator('[data-game-lights] [data-floor][data-selected]')
      .getAttribute('data-floor')) as string;
    await expect(page.locator(`[data-game-lights] [data-floor="${key}"]`)).toBeInViewport();
    await expect(page.locator(`[data-game-side] [data-game-day="${key}"]`)).toBeInViewport();
  } finally {
    await resizeTo(before.width, before.height);
  }
});

// ── Lo de arriba a la derecha y el carril ──

test('the figures under the headline, and the ones that lead somewhere go there', async () => {
  const page = await open(PLAYING);
  const centre = page.locator('[data-overview-centre]');
  for (const key of ['average', 'sessions', 'achievements', 'last'])
    await expect(centre.locator(`[data-figure="${key}"]`)).toBeVisible();
  // Lo que costó, en su tarjeta del carril.
  const cost = page.locator('[data-cost-card]');
  for (const key of ['spent', 'perHour'])
    await expect(cost.locator(`[data-figure="${key}"]`)).toBeVisible();
  await expect(centre.locator('[data-figure="spent"], [data-figure="perHour"]')).toHaveCount(0);
  await expect(centre.locator('[data-figure="played"]')).toHaveCount(0);
  await expect(centre.locator('[data-figure="average"] [data-value]')).toHaveAttribute(
    'data-value',
    /^\d+h( \d+m)?$|^\d+m$/,
  );
  await expect(centre.locator('[data-figure="achievements"]')).toContainText('rarest: Far Pass');
  await expect(centre.locator('[data-figure="last"]')).toContainText('for 1h 33m');
  await expect(centre.locator('[data-figure="sessions"] [data-value]')).toHaveAttribute(
    'data-value',
    '12',
  );
  await expect(centre.locator('[data-figure="achievements"] [data-value]')).toHaveAttribute(
    'data-value',
    '41 of 62',
  );
  await expect(cost.locator('[data-figure="perHour"]')).toContainText('€0.76');
  // Ni «Played» ni «Spent» se repiten en la partida.
  await expect(page.locator('[data-working-panel] [data-figure]')).toHaveCount(0);
  // «Sessions» salta a su parte de la página y deja el foco en su título.
  await centre.locator('[data-figure="sessions"]').click();
  await expect(section(page, 'sessions').locator('[data-section-heading]')).toBeFocused();
  await expect(section(page, 'sessions').locator('[data-game-lights]')).toBeVisible();
  // Y «Achievements», a la lista entera con sus filtros.
  await centre.locator('[data-figure="achievements"]').click();
  await expect(section(page, 'achievements').locator('[data-section-heading]')).toBeFocused();
});

test('«Last time» says the newest session, with its note and the way to that day', async () => {
  const page = await open(PLAYING);
  const last = page.locator('[data-overview-centre] [data-last-time]');
  await expect(last).toBeVisible();
  await expect(last.getByRole('heading', { name: 'Last time' })).toBeVisible();
  await expect(last.getByRole('button', { name: /^(Edit note|Add a note)$/ })).toBeVisible();
  await last.getByRole('button', { name: 'Open that day' }).click();
  const key = (await page
    .locator('[data-game-lights] [data-floor][data-selected]')
    .getAttribute('data-floor')) as string;
  await pickedFloorInView(page, key);
});

test('notes are in sight beside the achievements and editable', async () => {
  const page = await open(PLAYING);
  const notes = section(page, 'notes');
  await expect(notes.getByRole('heading', { name: 'Your notes' })).toBeVisible();
  await expect(
    notes.getByRole('button', { name: 'Add notes about this game — markdown supported.' }),
  ).toBeVisible();
  await expect(notes.locator('[data-session-notes]')).toBeVisible();
  await expect(notes.getByText('Stuck in the river again')).toBeVisible();
  // No hay otra página de notas a la que ir: la franja salta aquí.
  await expect(page.getByRole('button', { name: 'Open Notes' })).toHaveCount(0);
  await anchor(page, 'notes').click();
  await expect(notes.locator('[data-section-heading]')).toBeFocused();
});

test('two playthroughs: the current one in the table, a line for the first, chips in the panel', async () => {
  const page = await open(REPLAYED);
  await expect(page.locator('[data-recent-session]')).toHaveCount(5);
  await expect(page.locator('[data-earlier-playthroughs]')).toContainText('Your first time');
  const panel = page.locator('#status-form');
  await expect(panel.getByRole('button', { name: /^#1\s+10h$/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: /^#2\s+/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('the last sessions are rows with their note and delete buttons in sight', async () => {
  const page = await open(BARE);
  const rows = page.locator('[data-recent-sessions] [data-recent-session]');
  await expect(rows).toHaveCount(5);
  // Sin gasto no hay «€0.00 Spent» ni «por hora»; apuntar uno está en la cabecera.
  const centre = page.locator('[data-overview-centre]');
  await expect(centre.locator('[data-figure="sessions"]')).toBeVisible();
  await expect(centre.locator('[data-figure="spent"]')).toHaveCount(0);
  await expect(centre.locator('[data-figure="perHour"]')).toHaveCount(0);
  await expect(page.locator('[data-cost-card]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add spend' })).toBeVisible();
  const first = rows.first();
  const id = (await first.getAttribute('data-recent-session')) as string;
  await expect(first.getByRole('button', { name: 'Add a note' })).toBeVisible();
  const trash = first.getByRole('button', { name: 'Delete session' });
  await expect(trash).toBeVisible();
  const box = await trash.boundingBox();
  expect(box && box.width >= 36 && box.height >= 36).toBe(true);
  const sessionsFigure = page.locator(
    '[data-overview-centre] [data-figure="sessions"] [data-value]',
  );
  await expect(sessionsFigure).toHaveAttribute('data-value', '6');
  await trash.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(page.locator(`[data-recent-session="${id}"]`)).toHaveCount(0);
  // V16-2: while the delete is held, the figures above already leave it out,
  // like the list (well before the 10 s of the toast).
  await expect(sessionsFigure).toHaveAttribute('data-value', '5', { timeout: 2_000 });
  // REC-H5: the delete is held while its toast offers Undo; Undo brings the
  // very same row back, and nothing was deleted.
  const toastUndo = page
    .locator('[data-sonner-toast]')
    .filter({ hasText: /^Deleted / })
    .getByRole('button', { name: 'Undo' });
  await toastUndo.click();
  await expect(page.locator(`[data-recent-session="${id}"]`)).toHaveCount(1);
  await expect(sessionsFigure).toHaveAttribute('data-value', '6', { timeout: 2_000 });
  await trash.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(page.locator(`[data-recent-session="${id}"]`)).toHaveCount(0);
  // Once the toast runs out, it is deleted for real and the figures follow.
  await expect(
    page.locator('[data-overview-centre] [data-figure="sessions"] [data-value]'),
  ).toHaveAttribute('data-value', '5', { timeout: 20_000 });
});

test('a Plan game: its figures up top, its place in the rail, its notes beside the achievements', async () => {
  const page = await open(PLANNED, true);
  const centre = page.locator('[data-overview-centre]');
  for (const key of ['waiting', 'achievements', 'spent'])
    await expect(centre.locator(`[data-figure="${key}"]`)).toBeVisible();
  await expect(centre.locator('[data-figure="achievements"]')).toContainText('88');
  await expect(centre.locator('[data-figure="spent"]')).toContainText('€19.99');
  await expect(page.locator('[data-figure="place"], [data-figure="pace"]')).toHaveCount(0);
  const plan = page.locator('[data-overview-rail] [data-panel-plan]');
  await expect(plan.locator('[data-panel-up-next]')).toHaveText('First in Up next');
  await expect(plan.locator('[data-panel-release]')).toHaveText('Out since 2018');
  await expect(plan.getByRole('button', { name: 'Add to library' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add to library' })).toHaveCount(1);
  // Sus notas, a la vista y editables, junto a los logros.
  const notes = section(page, 'notes');
  await expect(notes.getByText('a friend says the Cartographer chapter')).toBeVisible();
  await expect(notes.getByRole('button', { name: 'Edit notes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Notes' })).toHaveCount(0);
  await expect(section(page, 'achievements')).toBeVisible();
  // Lo que dice la gente en una línea, con su refresco; sus curiosidades, en About.
  const ratings = centre.locator('[data-panel-ratings]');
  await expect(ratings).toContainText('What people say');
  await expect(ratings.getByRole('button', { name: 'Refresh ratings' })).toBeVisible();
  await expect(section(page, 'about').locator('[data-things-about-it]')).toContainText(
    'Things about it',
  );
  // La historia, más abajo, con su gasto y sus acciones a la vista.
  const history = page.locator('[data-overview-second] [data-history-section]');
  await expect(history.locator('[data-history-entry="spend"]')).toContainText('€19.99');
  await expect(history.getByRole('button', { name: 'Delete spend entry' })).toBeVisible();
  // La saga, sola a todo el ancho, con su título de sección.
  await expect(
    page.locator('[data-overview-second]').getByRole('heading', { name: 'The saga' }),
  ).toBeAttached();
  await anchor(page, 'history').click();
  await expect(section(page, 'history').locator('[data-section-heading]')).toBeFocused();
});

// BIB-H7: con el playthrough de ahora vacío desaparecían la tabla y la línea
// del primero, y «Sessions: 3» quedaba junto a «No hours in it yet.».
test('a new playthrough without sessions still says so, with a line for the first', async () => {
  const page = await open(NEW_RUN);
  const recent = page.locator('[data-recent-sessions]');
  await expect(recent).toBeVisible();
  await expect(recent.locator('[data-recent-empty]')).toHaveText(
    'No sessions in this playthrough yet.',
  );
  await expect(recent.locator('[data-recent-session]')).toHaveCount(0);
  await expect(page.locator('[data-earlier-playthroughs]')).toContainText(
    'Your first time: 3 sessions, 8h 18m.',
  );
  // Las píldoras del panel dicen sus horas con la duración de la casa (BIB-H20).
  await expect(
    page.locator('#status-form').getByRole('button', { name: /^#2\s+0m$/ }),
  ).toBeVisible();
});

// BIB-H19: con un título de 150 letras, el enlace de volver desbordaba su banda
// y el nombre del vecino salía cortado bajo la calle. A 1000 × 700, el mínimo.
test('a very long title wraps in the back link and under the street, never cut', async () => {
  const { app } = launched;
  const before = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const size = window.getSize();
    window.setSize(1000, 700);
    return size;
  });
  try {
    const page = await open(LONG_TITLE);
    // Al vecino de antes: su página vuelve al título largo y lo tiene al lado.
    const prev = page.locator('[data-street-neighbour="prev"]');
    const prevTitle = (await prev.getAttribute('data-neighbour-title')) as string;
    await prev.click();
    await expect(page.getByRole('heading', { level: 1, name: prevTitle })).toBeVisible();

    const back = page.locator('[data-detail-back]');
    await expect(back).toHaveAttribute('aria-label', `Back to ${LONG_TITLE}`);
    const fits = async (inner: string, outer: string): Promise<boolean> =>
      page.evaluate(
        ([innerSelector, outerSelector]) => {
          const a = document.querySelector(innerSelector)?.getBoundingClientRect();
          const b = document.querySelector(outerSelector)?.getBoundingClientRect();
          return Boolean(a && b && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5);
        },
        [inner, outer],
      );
    await expect.poll(() => fits('[data-detail-back]', '[data-detail-header="line"]')).toBe(true);
    // El texto entero, sin recortar.
    expect(await back.evaluate((node) => node.scrollHeight <= node.clientHeight + 1)).toBe(true);

    // Y el nombre del vecino largo, entero dentro del dibujo de la calle.
    const neighbour = page.locator('[data-street-neighbour="next"]');
    await expect(neighbour).toHaveAttribute('data-neighbour-title', LONG_TITLE);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const name = document
            .querySelector('[data-street-neighbour="next"] > span:last-child')
            ?.getBoundingClientRect();
          const scene = document.querySelector('[data-overview-scene]')?.getBoundingClientRect();
          // El borde de 1 px del recuadro: el suelo se mide desde dentro de él.
          return Boolean(name && scene && name.bottom <= scene.bottom + 1.5);
        }),
      )
      .toBe(true);
  } finally {
    await app.evaluate(({ BrowserWindow }, [width, height]) => {
      BrowserWindow.getAllWindows()[0].setSize(width, height);
    }, before);
  }
});

// BIB-H6: con el #1 elegido en «Which», el panel enseñaba el estado del juego
// junto a las fechas del #1, y el cambio se escribía en el #2 sin decirlo.
test('with an earlier playthrough picked, the panel says its status and where changes go', async () => {
  const page = await open(NEW_RUN);
  const block = page.locator('#status-form');
  await expect(block.locator('[data-status-control="panel"]')).toContainText('Playing');
  await block.getByRole('button', { name: /^#1\s+/ }).click();
  await expect(block.locator('[data-status-control="panel"]')).toHaveCount(0);
  const past = block.locator('[data-status-static]');
  await expect(past).toContainText('Beaten');
  await expect(past).toContainText(
    'A status change goes to the current playthrough, #2. To correct this one, use Edit.',
  );
  await block.getByRole('button', { name: /^#2\s+/ }).click();
  await expect(block.locator('[data-status-control="panel"]')).toContainText('Playing');
});

// ── Los que cambian datos, al final ──

// BIB-H17 y BIB-H18: «Add spend» sin importe no decía nada, y 0.001 se guardaba.
test('Add spend says what is missing and refuses amounts under a cent', async () => {
  const page = await open(NO_LENGTHS);
  await page.getByRole('button', { name: 'Add spend' }).first().click();
  const popover = page.locator('[data-slot="popover-content"]');
  const submit = popover.getByRole('button', { name: 'Add spend', exact: true });
  await submit.click();
  await expect(popover.getByRole('alert')).toHaveText('Enter the amount, like 19.99.');
  // A text field with a decimal keypad since decision K (it was a spinbutton).
  const amount = popover.getByRole('textbox', { name: 'Amount (€)' });
  await amount.fill('0.001');
  await expect(popover.getByRole('alert')).toHaveText('Use at most two decimals, like 19.99.');
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await submit.click();
  await expect(popover).toBeVisible();
  // ALT-33: a half-typed number is said, not read as empty.
  await amount.fill('1e');
  await expect(popover.getByRole('alert')).toHaveText(
    'Enter the amount as a plain number, like 19.99.',
  );
  // A comma is a decimal separator (it used to be read as NaN by Add spend).
  await amount.fill('12,5');
  await expect(popover.getByRole('alert')).toHaveCount(0);
  await submit.click();
  await expect(popover).toHaveCount(0);
  const spend = await page.evaluate(
    (id) => globalThis.api.games.getById(id as never).then((game) => game?.spendHistory ?? []),
    launched.sandbox.gameIds.get(NO_LENGTHS) as string,
  );
  expect(spend.map((entry) => entry.amount)).toEqual([12.5]);

  // Editing it in the History with a comma saves it (it silently kept the old
  // amount); a half-typed amount is said and not saved.
  await page
    .locator('[data-history-entry="spend"]')
    .getByRole('button', { name: 'Edit entry' })
    .click();
  const edit = page.getByRole('textbox', { name: 'Amount (€)' });
  await edit.fill('-');
  await edit.press('Enter');
  await expect(page.getByText('Enter the amount as a plain number, like 19.99.')).toBeVisible();
  await edit.fill('14,75');
  await edit.press('Enter');
  await expect(edit).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        (id) =>
          globalThis.api.games
            .getById(id as never)
            .then((game) => (game?.spendHistory ?? []).map((entry) => entry.amount)),
        launched.sandbox.gameIds.get(NO_LENGTHS) as string,
      ),
    )
    .toEqual([14.75]);
});

test('status changes with a note from the panel, and the stars rate the playthrough', async () => {
  const page = await open(REPLAYED);
  const block = page.locator('#status-form');
  await block.locator('[data-status-control="panel"]').click();
  const form = page.locator('[data-status-form]');
  await form.getByRole('radio', { name: /Put on Hold/ }).click();
  await form.getByPlaceholder('Add a note (e.g. Chapter 3)…').fill('Waiting for a patch');
  await form.getByRole('button', { name: 'Save status' }).click();
  await expect(form).toHaveCount(0);
  await expect(headerStatus(page)).toContainText('On Hold');
  await expect(block.locator('[data-status-control="panel"]')).toContainText('On Hold');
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

test('the status form opens from the header and saves there', async () => {
  const page = await open(NO_LENGTHS);
  await headerStatus(page).click();
  const form = page.locator('[data-status-form]');
  await form.getByRole('radio', { name: /Put on Hold/ }).click();
  await form.getByRole('button', { name: 'Save status' }).click();
  await expect(form).toHaveCount(0);
  await expect(headerStatus(page)).toContainText('On Hold');
  await expect(page.locator('[data-history-section]')).toContainText('On Hold');
});
