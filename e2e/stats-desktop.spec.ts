import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';
import { DEFAULT_SEED } from './seed';

test.describe('Stats de escritorio', () => {
  test('Overview abre con hero, titulares y capítulos del periodo; You con los rasgos', async ({
    afterplay,
  }, testInfo) => {
    const { window } = afterplay;
    await goTo(window, '/stats');

    await expect(window.locator('.afterplay-stats-hero')).toBeVisible();
    await expect(window.locator('[data-stats-tab="overview"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(window.getByText('All time, every year you have logged')).toBeVisible();
    await expect(window.getByRole('heading', { name: 'When you played' })).toBeVisible();
    await expect(window.getByRole('heading', { name: 'What you played' })).toBeVisible();
    await expect(window.getByText('Games tracked', { exact: true })).toBeVisible();
    await expect(window.getByText('Total playtime', { exact: true })).toBeAttached();
    await expect(window.getByRole('navigation', { name: 'Stats chapters' })).toHaveCount(0);
    // El seed no apunta compras: una línea en vez de «€0.00» como cifra.
    await expect(window.getByText('Average cost per hour', { exact: true })).toHaveCount(0);
    await expect(window.locator('.afterplay-stats-no-spend')).toHaveText(
      'No purchases logged yet.',
    );
    // Lo medido y lo registrado, separados con su leyenda.
    await expect(window.locator('.afterplay-stats-origin-measured')).toContainText('measured');
    await expect(window.locator('.afterplay-stats-origin-logged')).toContainText('logged by hand');
    // Los tres titulares del periodo (o la línea que dice que aún no hay).
    await expect(window.getByRole('region', { name: 'Period headlines' })).toBeVisible();

    await window.waitForTimeout(800);
    await window.screenshot({ path: testInfo.outputPath('stats-redesign.png'), fullPage: false });

    // Con «All time», la ventana va en el título y la cobertura debajo.
    const hours = window.getByText('Hours per month, last 12 months', { exact: true });
    await hours.evaluate((element) =>
      element.closest('.afterplay-stat-card')?.scrollIntoView({ block: 'start' }),
    );
    await expect(hours).toBeInViewport();
    await expect(
      window.locator('.afterplay-category-card').first().locator('.afterplay-chart-coverage'),
    ).toHaveText(/^Measured sessions only, since /);
    await expect(window.locator('.afterplay-category-card')).toHaveCount(2);
    // La racha ya no existe: la sustituye la constancia (A5), que sin días
    // suficientes es una línea, nunca un «0 days» gigante.
    await expect(window.locator('.afterplay-streak-orbit')).toHaveCount(0);
    await expect(window.locator('[data-insight="when-you-played.consistency"]')).toHaveAttribute(
      'data-insight-state',
      'insufficient',
    );
    const inspectedBar = window
      .locator('.afterplay-category-card')
      .first()
      .locator('.afterplay-category-column:not(.is-empty)')
      .first();
    await inspectedBar.hover();
    await expect(inspectedBar).toHaveClass(/is-active/);
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-rhythm.png'),
      fullPage: false,
    });

    // Sin compras, el gasto del periodo es una línea.
    const spent = window.locator('[data-insight="what-you-played.spend"]');
    await spent.scrollIntoViewIfNeeded();
    await expect(spent).toContainText('Spent per year');
    await expect(spent).toContainText('No purchases logged yet.');
    await window.waitForTimeout(300);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-rhythm-lower.png'),
      fullPage: false,
    });

    // La huella de etiquetas (B1) sustituye al radar de géneros.
    await expect(window.locator('.afterplay-genre-card')).toHaveCount(0);
    const genre = window.locator('[data-insight="what-you-played.tag-fingerprint"]');
    await genre.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await expect(genre).toBeInViewport();
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-games.png'),
      fullPage: false,
    });

    const completed = window.locator('.afterplay-completed-button').first();
    await completed.evaluate((element) =>
      element.closest('.afterplay-stat-card')?.scrollIntoView({ block: 'center' }),
    );
    await expect(completed).toBeInViewport();
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-completed.png'),
      fullPage: false,
    });

    const age = window.locator('.afterplay-age-card');
    await age.scrollIntoViewIfNeeded();
    await expect(age).toBeInViewport();
    await expect(age.locator('.afterplay-age-era')).toHaveCount(4);
    const firstEra = age.locator('.afterplay-age-era').first();
    await firstEra.hover();
    await expect(firstEra).toHaveAttribute('data-active', 'true');
    await window.waitForTimeout(380);
    await age.screenshot({ path: testInfo.outputPath('stats-redesign-game-age.png') });

    // Con un año, los días para el recuerdo de ese año (H5) salen enteros.
    await window.getByRole('button', { name: '2026', exact: true }).click();
    await expect(window.locator('[data-insight="when-you-played.memorable-days"]')).toHaveAttribute(
      'data-insight-state',
      'ready',
    );
    await expect(window.getByText('Hours per month in 2026', { exact: true })).toBeVisible();

    // You: los rasgos de todo el historial, sin filtro de año.
    await window.getByRole('button', { name: 'You', exact: true }).click();
    await expect(window).toHaveURL(/#\/stats\?tab=you$/);
    await expect(window.getByRole('button', { name: '2026', exact: true })).toHaveCount(0);

    const backlog = window.getByRole('heading', { name: 'Your history' });
    await backlog.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await expect(backlog).toBeInViewport();
    // La estantería por estados (F1) sustituye al Backlog flow.
    await expect(window.locator('[data-insight="your-history.shelf"]')).toBeAttached();
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-backlog.png'),
      fullPage: false,
    });

    const pace = window.getByRole('heading', { name: 'How you finish' });
    await pace.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await expect(pace).toBeInViewport();
    // «You vs HowLongToBeat» es ahora la tarjeta C3 (una línea con el seed mínimo).
    await expect(window.locator('[data-insight="how-you-finish.hltb-ratio"]')).toBeVisible();
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-pace.png'),
      fullPage: false,
    });

    const milestones = window.getByRole('heading', { name: 'The cabinet' });
    await milestones.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await expect(milestones).toBeInViewport();
    await window.waitForTimeout(350);
    await window.screenshot({
      path: testInfo.outputPath('stats-redesign-milestones.png'),
      fullPage: false,
    });

    const debt = window.locator('.afterplay-debt-card');
    await debt.scrollIntoViewIfNeeded();
    await expect(debt).toBeInViewport();
    // H3 absorbe la previsión: el simulador va delante y lo que espera, al lado.
    await expect(window.locator('[data-insight="whats-next.what-if"]')).toHaveAttribute(
      'data-insight-state',
      'ready',
    );
    await window.waitForTimeout(450);
    await debt.screenshot({ path: testInfo.outputPath('stats-redesign-debt.png') });
  });

  // Fósforo quitó la numeración de los capítulos: título en Big Shoulders y
  // descripción al lado, en una sola línea cuando cabe.
  test('los capítulos llevan título y descripción sin numeración', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/stats?tab=you');

    // You: Your history, What draws you, How you finish, The cabinet y
    // What's next (los capítulos sin tarjetas aún no se pintan); Player DNA
    // lleva el suyo.
    const headings = window.locator('.afterplay-stats-chapter-heading');
    await expect(headings).toHaveCount(5);
    await expect(window.locator('.afterplay-stats-chapter-number')).toHaveCount(0);
    const overlaps = await headings.evaluateAll((elements) =>
      elements.flatMap((element, index) => {
        const title = element.querySelector('h2');
        const description = element.querySelector('p');
        if (!title || !description) return [`chapter ${index + 1}: missing geometry`];
        const titleBox = title.getBoundingClientRect();
        const descriptionBox = description.getBoundingClientRect();
        const sameLine = descriptionBox.top < titleBox.bottom;
        return !sameLine || titleBox.right <= descriptionBox.left
          ? []
          : [`chapter ${index + 1}: overlap`];
      }),
    );
    expect(overlaps).toEqual([]);

    await headings.last().evaluate((element) => element.scrollIntoView({ block: 'start' }));
    // El último capítulo queda bajo la cabecera fija, no tapado.
    await expect(window.getByRole('heading', { name: "What's next" })).toBeInViewport();

    // Overview: When you played y What you played.
    await window.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(headings).toHaveCount(2);
  });

  test('las pestañas se enlazan por URL y Compare pone dos años frente a frente', async ({
    afterplay,
  }) => {
    const { window } = afterplay;
    await goTo(window, '/stats?tab=compare');
    await expect(window.locator('[data-stats-tab="compare"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // El seed tiene actividad en varios años: Compare ya enseña sus bloques.
    await expect(window.locator('[data-stats-tab-state="ready"]')).toBeVisible();
    await expect(window.locator('[data-insight="compare.metrics"]')).toBeVisible();
    await expect(window.getByRole('heading', { name: 'Compare two years' })).toBeVisible();
    // Un solo dispositivo con sesiones: no hay filtro Device.
    await goTo(window, '/stats');
    await expect(window.locator('[data-stats-tab="overview"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(window.getByRole('button', { name: 'All devices' })).toHaveCount(0);
    await goTo(window, '/stats?tab=journey');
    await expect(window.getByRole('navigation', { name: 'Journey date navigation' })).toBeVisible();
  });

  test('el movimiento anual comparte el nuevo lenguaje visual', async ({ afterplay }, testInfo) => {
    const { window } = afterplay;
    await goTo(window, '/stats');

    await window.getByRole('button', { name: '2026', exact: true }).click();

    const movement = window.locator('.afterplay-movement-card');
    await movement.scrollIntoViewIfNeeded();
    await expect(movement).toBeInViewport();
    await expect(movement.locator('.afterplay-movement-stage')).toBeVisible();
    await expect(movement.locator('.afterplay-movement-side')).toHaveCount(2);
    await window.waitForTimeout(1_200);
    await movement.screenshot({ path: testInfo.outputPath('stats-backlog-movement.png') });
  });

  test('Session length conserva un gráfico compacto y You vs HLTB sale con diez terminados', async ({}, testInfo) => {
    const durationHours = [
      ...Array.from({ length: 39 }, () => 0.25),
      ...Array.from({ length: 32 }, () => 0.65),
      ...Array.from({ length: 17 }, () => 1.25),
      ...Array.from({ length: 4 }, () => 2.5),
    ];
    // Diez terminados con HLTB: la muestra mínima de «You vs HowLongToBeat» (C3).
    const games: SeedGame[] = Array.from({ length: 10 }, (_, gameIndex) => ({
      title: `Pace sample ${gameIndex + 1}`,
      releaseYear: 2020 + gameIndex,
      hltb: { main: 8 + gameIndex * 2 },
      playthroughs: [
        {
          manualHours: gameIndex === 0 ? 0 : 5 + gameIndex * 3,
          sessions:
            gameIndex === 0
              ? durationHours.map((hours, sessionIndex) => ({
                  at: new Date(
                    Date.UTC(
                      2026,
                      sessionIndex % 6,
                      1 + (sessionIndex % 27),
                      8 + (sessionIndex % 10),
                    ),
                  ),
                  hours,
                }))
              : undefined,
          events: [
            { type: 'started', at: new Date('2026-01-01T09:00:00.000Z'), precision: 'day' },
            { type: 'completed', at: new Date('2026-08-20T18:00:00.000Z'), precision: 'day' },
          ],
        },
      ],
    }));
    const launched = await launchAfterplay({ games });

    try {
      const { window } = launched;
      // You vs HLTB es un rasgo (You › How you finish).
      await goTo(window, '/stats?tab=you');
      const hltb = window.locator('[data-insight="how-you-finish.hltb-ratio"]');
      await expect(hltb).toHaveAttribute('data-insight-state', 'ready');
      await expect(hltb.locator('.afterplay-insight-sample')).toHaveText(
        'n = 10 finished games with an HLTB time',
      );

      // La duración de las sesiones es del periodo (Overview › When you played).
      await goTo(window, '/stats');
      const sessionLength = window.locator('.afterplay-session-length-card.is-overview');
      await sessionLength.scrollIntoViewIfNeeded();
      await expect(sessionLength.locator('.afterplay-chart-coverage')).toHaveText(
        /^Measured sessions only, since /,
      );
      await expect(sessionLength.locator('.afterplay-session-insights > div')).toHaveCount(3);
      await expect(sessionLength.getByText('0h 39m', { exact: true })).toBeVisible();
      await expect(sessionLength.getByText('77%', { exact: true })).toBeVisible();
      await expect(sessionLength.getByText('2h 30m', { exact: true })).toBeVisible();

      const longSessions = sessionLength.getByRole('group', { name: /2–4h, 4 sessions/ });
      const focusLine = await sessionLength.locator('.afterplay-session-focus').textContent();
      await longSessions.hover();
      // El hover común de Stats: el tramo va en una ficha flotante y la línea
      // de lectura de encima no cambia (si cambiara, movería la gráfica).
      await expect(sessionLength.locator('[data-chart-tip]')).toContainText('2–4h sessions');
      await expect(sessionLength.locator('.afterplay-session-focus')).toHaveText(focusLine ?? '');
      await expect(longSessions).toHaveClass(/is-active/);

      const geometry = await sessionLength.evaluate((card) => {
        const cardBox = card.getBoundingClientRect();
        const stageBox = card.querySelector('.afterplay-session-stage')?.getBoundingClientRect();
        const insightsBox = card
          .querySelector('.afterplay-session-insights')
          ?.getBoundingClientRect();
        return {
          cardHeight: cardBox.height,
          stageHeight: stageBox?.height ?? 0,
          stageInsideCard: Boolean(
            stageBox && stageBox.top >= cardBox.top && stageBox.bottom <= cardBox.bottom,
          ),
          insightsBelowChart: Boolean(stageBox && insightsBox && insightsBox.top > stageBox.bottom),
        };
      });
      // Ya no se estira junto a la lista de HLTB (que vive en You): su alto
      // es el natural, con las tres cifras bajo la gráfica.
      expect(geometry.cardHeight).toBeGreaterThan(400);
      expect(geometry.stageHeight).toBeGreaterThanOrEqual(148);
      expect(geometry.stageHeight).toBeLessThanOrEqual(152);
      expect(geometry.cardHeight).toBeGreaterThan(geometry.stageHeight * 2.5);
      expect(geometry.stageInsideCard).toBe(true);
      expect(geometry.insightsBelowChart).toBe(true);

      await sessionLength.locator('.afterplay-chart-heading').hover();
      await window.waitForTimeout(700);
      await window.screenshot({
        path: testInfo.outputPath('stats-session-length-capped.png'),
        fullPage: false,
      });
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('La estantería y la deuda aguantan totales muy descompensados', async ({}, testInfo) => {
    // Replica la forma de una biblioteca importada en bloque: Library y Plan
    // saltan casi de golpe, mientras Completed conserva años de actividad.
    // Las cifras son menores que las reales para mantener rápido el test,
    // pero respetan aproximadamente la misma desproporción.
    const libraryGames: SeedGame[] = Array.from({ length: 34 }, (_, index) => {
      const completedAt = new Date(Date.UTC(2021 + Math.floor(index / 3), (index * 4) % 12, 15));
      const startedAt = new Date(completedAt.getTime() - 7 * 24 * 60 * 60 * 1000);
      const isCompleted = index < 14;
      const isStarted = index >= 14 && index < 32;
      const paceSessions =
        index === 14
          ? Array.from({ length: 10 }, (_, sessionIndex) => ({
              at: new Date(Date.UTC(2026, 5, 26 + sessionIndex * 7)),
              hours: 9.6,
            }))
          : undefined;
      return {
        title: `Flow library ${index + 1}`,
        addedAt: new Date('2026-09-01T12:00:00.000Z'),
        releaseYear: 1998 + (index % 28),
        hltb: { main: index >= 32 ? 3.5 : 10 },
        playthroughs: isCompleted
          ? [
              {
                events: [
                  { type: 'started', at: startedAt, precision: 'day' },
                  { type: 'completed', at: completedAt, precision: 'day' },
                ],
              },
            ]
          : isStarted
            ? [
                {
                  events: [
                    {
                      type: 'started',
                      at: new Date('2026-01-15T12:00:00.000Z'),
                      precision: 'day',
                    },
                  ],
                  sessions: paceSessions,
                },
              ]
            : undefined,
      };
    });
    const plannedGames: SeedGame[] = Array.from({ length: 67 }, (_, index) => ({
      title: `Flow plan ${index + 1}`,
      planned: true,
      addedAt: new Date('2026-09-01T12:00:00.000Z'),
      releaseYear: 1990 + (index % 36),
      hltb: { main: 110 },
    }));
    const launched = await launchAfterplay({ games: [...libraryGames, ...plannedGames] });

    try {
      const { window } = launched;
      await goTo(window, '/stats?tab=you');
      // La estantería por estados (F1), que sustituye al Backlog flow, se
      // reconstruye con los estados fechados y no con el alta en bloque.
      const shelf = window.locator('[data-insight="your-history.shelf"]');
      await shelf.scrollIntoViewIfNeeded();
      await expect(shelf).toHaveAttribute('data-insight-state', 'ready');
      await shelf.screenshot({ path: testInfo.outputPath('stats-shelf-imbalanced.png') });

      const debt = window.locator('.afterplay-debt-card');
      await debt.scrollIntoViewIfNeeded();
      await expect(debt.getByText('7,377', { exact: true })).toBeVisible();
      await expect(debt.getByText('2', { exact: true })).toBeVisible();
      await expect(debt.getByText('67', { exact: true })).toBeVisible();
      const debtGeometry = await debt.evaluate((card) => {
        const box = card.getBoundingClientRect();
        const total = card.querySelector('.afterplay-debt-total strong')?.getBoundingClientRect();
        const sources = Array.from(card.querySelectorAll('.afterplay-debt-source')).map((source) =>
          source.getBoundingClientRect(),
        );
        return {
          totalFits: Boolean(total && total.right <= box.right + 1),
          sourcesFit:
            sources.length === 2 && sources.every((source) => source.right <= box.right + 1),
        };
      });
      expect(debtGeometry).toEqual({ totalFits: true, sourcesFit: true });
      await debt.screenshot({ path: testInfo.outputPath('stats-debt-large.png') });
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('Completed sube ligeramente sin crecer y Hall of Fame responde con suavidad', async ({
    afterplay,
  }) => {
    const { window } = afterplay;
    await goTo(window, '/stats');

    const completed = window.locator('.afterplay-completed-button').first();
    await completed.scrollIntoViewIfNeeded();
    await completed.hover();
    const readCompletedMotion = (): Promise<{
      scaleX: number;
      scaleY: number;
      translateY: number;
      coverScaleX: number;
      coverScaleY: number;
    }> =>
      completed.evaluate((element) => {
        const matrixFor = (target: Element): DOMMatrixReadOnly => {
          const transform = getComputedStyle(target).transform;
          return transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(transform);
        };
        const button = matrixFor(element);
        const cover = element.querySelector('.afterplay-completed-cover');
        const coverMatrix = cover ? matrixFor(cover) : new DOMMatrixReadOnly();
        return {
          scaleX: button.a,
          scaleY: button.d,
          translateY: button.f,
          coverScaleX: coverMatrix.a,
          coverScaleY: coverMatrix.d,
        };
      });
    await expect
      .poll(async () => (await readCompletedMotion()).translateY, { timeout: 2_000 })
      .toBeLessThan(-1);
    const completedMotion = await readCompletedMotion();
    expect(completedMotion.scaleX).toBeCloseTo(1, 2);
    expect(completedMotion.scaleY).toBeCloseTo(1, 2);
    expect(completedMotion.translateY).toBeLessThan(-1);
    expect(completedMotion.translateY).toBeGreaterThan(-3);
    expect(completedMotion.coverScaleX).toBeCloseTo(1, 2);
    expect(completedMotion.coverScaleY).toBeCloseTo(1, 2);

    // El medallero vive en la vitrina de You.
    await goTo(window, '/stats?tab=you');
    const fame = window.locator('.afterplay-fame-medallion').first();
    await fame.scrollIntoViewIfNeeded();
    await fame.hover();
    const readFameMotion = (): Promise<{ translateY: number; iconTransform: string }> =>
      fame.evaluate((element) => {
        const transform = getComputedStyle(element).transform;
        const matrix =
          transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(transform);
        const icon = element.querySelector('.afterplay-fame-icon');
        return {
          translateY: matrix.f,
          iconTransform: icon ? getComputedStyle(icon).transform : 'none',
        };
      });
    await expect
      .poll(async () => (await readFameMotion()).translateY, { timeout: 2_000 })
      .toBeLessThan(-2);
    const fameMotion = await readFameMotion();
    expect(fameMotion.translateY).toBeLessThan(-2);
    expect(fameMotion.iconTransform).not.toBe('none');
  });

  test('el líder del hero abre su juego', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/stats');

    await window.locator('button.afterplay-stats-leader[aria-label="Open Terraria"]').click();
    await expect(window).toHaveURL(/#\/games\/[0-9a-f-]+$/);
  });

  test('Almost There conserva una composición potente con varios juegos', async ({}, testInfo) => {
    // Variante desechable del seed: no toca la biblioteca real ni modifica
    // el seed canónico. Solo acerca tres catálogos existentes al 100% para
    // poder verificar el bloque que la muestra normal no alcanza a pintar.
    const unlockedByTitle = new Map([
      ['007 First Light', 22],
      ['Strange Horticulture', 15],
      ['Halls of Torment', 20],
    ]);
    const games = DEFAULT_SEED.map((game) => {
      const unlocked = unlockedByTitle.get(game.title);
      return unlocked === undefined || !game.achievements
        ? game
        : { ...game, achievements: { ...game.achievements, unlocked } };
    });
    const launched = await launchAfterplay({ games });

    try {
      const { window } = launched;
      await goTo(window, '/stats?tab=you');
      const almostThere = window.getByText('Almost there', { exact: true });
      await almostThere.evaluate((element) =>
        element.closest('.afterplay-almost-section')?.scrollIntoView({ block: 'center' }),
      );
      await expect(almostThere).toBeInViewport();
      await expect(window.locator('.afterplay-almost-card')).toHaveCount(3);
      await window.waitForTimeout(500);
      await window.screenshot({
        path: testInfo.outputPath('stats-redesign-almost-there.png'),
        fullPage: false,
      });
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});
