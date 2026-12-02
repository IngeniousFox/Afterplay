import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { StoreChange } from '../../../db/v2/store';
import { userResolveCall } from '../../notebookEdits';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import {
  COMPANION_TOOLS,
  TOOL_OUTPUT_MAX_CHARS,
  listCompanionTools,
  runCompanionTool,
} from '../registry';

// La capa de herramientas del compañero: validación, salidas acotadas y que
// nada escriba fuera del cuaderno. Datos inventados.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Ejecuta y exige éxito; devuelve la salida como objeto. */
async function ok(name: string, input: unknown = {}): Promise<Record<string, unknown>> {
  const outcome = await runCompanionTool(fx.ctx, name, input);
  assert.ok(outcome.ok, `${name}: ${outcome.text}`);
  assert.ok(outcome.text.length <= TOOL_OUTPUT_MAX_CHARS);
  return JSON.parse(outcome.text) as Record<string, unknown>;
}

async function errorCode(name: string, input: unknown): Promise<string | null> {
  const outcome = await runCompanionTool(fx.ctx, name, input);
  return outcome.ok ? null : outcome.error.code;
}

/** Un juego jugado: un playthrough, sesiones en días dados y, si se pide, terminado. */
function playedGame(
  title: string,
  days: readonly number[],
  options: { finishedOn?: number; genres?: string[]; rating?: 1 | 2 | 3 | 4 | 5 } = {},
): string {
  const gameId = seedGame(fx.ctx, {
    title,
    genresOverride: options.genres ?? ['Puzzle'],
    notes: 'My own notes about this invented game.',
  });
  const playthroughId = seedPlaythrough(fx.ctx, { gameId, rating: options.rating ?? null });
  const start = days[0] ?? 0;
  seedStateEvent(fx.ctx, {
    playthroughId,
    type: 'started',
    occurredAt: new Date(fx.ctx.now().getTime() + start * DAY),
  });
  for (const day of days) {
    const startedAt = new Date(fx.ctx.now().getTime() + day * DAY + 20 * HOUR);
    seedSession(fx.ctx, {
      playthroughId,
      startedAt,
      endedAt: new Date(startedAt.getTime() + HOUR),
    });
  }
  if (options.finishedOn !== undefined) {
    seedStateEvent(fx.ctx, {
      playthroughId,
      type: 'completed',
      occurredAt: new Date(fx.ctx.now().getTime() + options.finishedOn * DAY + 23 * HOUR),
    });
  }
  return gameId;
}

const EXPECTED_TOOLS = [
  'search_library',
  'get_game',
  'recent_activity',
  'plan',
  'finished_games',
  'taste_facts',
  'search_catalog',
  'catalog_game',
  'saga',
  'coming_up',
  'achievements',
  'my_numbers',
  'show_games',
  'list_notes',
  'add_note',
  'rewrite_note',
  'confirm_note',
  'remove_note',
  'list_calls',
  'record_call',
  'resolve_call',
  'add_to_plan',
  'pin_up_next',
  'order_up_next',
  'add_game_note',
  'propose_status',
];

describe('registro de herramientas', () => {
  it('tiene exactamente las herramientas acordadas, con esquema de objeto', async () => {
    const listing = listCompanionTools();
    assert.deepEqual(
      listing.map((tool) => tool.name),
      EXPECTED_TOOLS,
    );
    for (const tool of listing) {
      assert.equal(tool.inputSchema.type, 'object', tool.name);
      assert.ok(tool.description.length > 40, `${tool.name}: descripción para el modelo`);
      assert.equal(tool.inputSchema.additionalProperties, false, `${tool.name}: estricta`);
      assert.ok(!/wishlist of|steam wishlist/i.test(tool.description), tool.name);
    }
  });

  it('solo escriben el cuaderno y las manos (Plan y notas de un juego), cada una en lo suyo', async () => {
    const writers = COMPANION_TOOLS.filter((tool) => tool.writes !== 'none').map(
      (tool) => `${tool.name}:${tool.writes}`,
    );
    assert.deepEqual(writers, [
      'add_note:notebook_notes',
      'rewrite_note:notebook_notes',
      'confirm_note:notebook_notes',
      'remove_note:notebook_notes',
      'record_call:notebook_calls',
      'resolve_call:notebook_calls',
      'add_to_plan:plan',
      'pin_up_next:plan',
      'order_up_next:plan',
      'add_game_note:game_notes',
    ]);
    // Las manos, y solo ellas, dependen del ajuste.
    assert.deepEqual(
      COMPANION_TOOLS.filter((tool) => tool.hands === true).map((tool) => tool.name),
      ['add_to_plan', 'pin_up_next', 'order_up_next', 'add_game_note', 'propose_status'],
    );
  });

  it('una herramienta desconocida se rechaza', async () => {
    assert.equal(await errorCode('delete_game', {}), 'unknown_tool');
    assert.equal(await errorCode('', {}), 'unknown_tool');
  });
});

describe('validación', () => {
  it('toda herramienta rechaza claves desconocidas y tipos erróneos', async () => {
    for (const tool of COMPANION_TOOLS) {
      assert.equal(await errorCode(tool.name, { surprise: 1 }), 'invalid_input', tool.name);
      assert.equal(await errorCode(tool.name, 'not an object'), 'invalid_input', tool.name);
    }
  });

  it('límites y formatos concretos', async () => {
    assert.equal(await errorCode('search_library', { limit: 26 }), 'invalid_input');
    assert.equal(await errorCode('search_library', { limit: 0 }), 'invalid_input');
    assert.equal(await errorCode('search_library', { status: 'abandoned' }), 'invalid_input');
    assert.equal(await errorCode('search_library', { query: 'x'.repeat(101) }), 'invalid_input');
    assert.equal(await errorCode('get_game', {}), 'invalid_input');
    assert.equal(await errorCode('recent_activity', { days: 91 }), 'invalid_input');
    assert.equal(
      await errorCode('finished_games', { from: '2026-13-01', to: '2026-12-31' }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('finished_games', { from: '2026-02-01', to: '2026-01-01' }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('add_note', { section: 'mood', text: 'x', origin: 'talk' }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('add_note', {
        section: 'pulls_you_in',
        text: 'x'.repeat(281),
        origin: 'talk',
      }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('record_call', { stance: 'will_like', statement: 'x' }),
      'invalid_input',
      'falta el juego',
    );
    assert.equal(
      await errorCode('record_call', {
        gameId: 'a',
        title: 'b',
        stance: 'will_like',
        statement: 'x',
      }),
      'invalid_input',
      'juego y título a la vez',
    );
    assert.equal(
      await errorCode('record_call', { title: 'b', stance: 'will_like', statement: 'two\nlines' }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('record_call', {
        title: 'b',
        externalId: 'gog:1',
        stance: 'unsure',
        statement: 'x',
      }),
      'invalid_input',
    );
    assert.equal(
      await errorCode('resolve_call', { callId: 'c', resolution: 'maybe' }),
      'invalid_input',
    );
  });

  it('lo que no existe vuelve como not_found, sin lanzar', async () => {
    assert.equal(await errorCode('get_game', { gameId: 'missing' }), 'not_found');
    assert.equal(await errorCode('rewrite_note', { noteId: 'missing', text: 'x' }), 'not_found');
    assert.equal(await errorCode('confirm_note', { noteId: 'missing' }), 'not_found');
    assert.equal(await errorCode('remove_note', { noteId: 'missing' }), 'not_found');
    assert.equal(
      await errorCode('record_call', { gameId: 'missing', stance: 'unsure', statement: 'x' }),
      'not_found',
    );
    assert.equal(
      await errorCode('resolve_call', { callId: 'missing', resolution: 'right' }),
      'not_found',
    );
  });
});

describe('biblioteca (solo lectura)', () => {
  it('search_library filtra por texto, estado y género, y ordena', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    playedGame('Invented Orchard', [-40, -39, -2], { genres: ['Puzzle'] });
    playedGame('Invented Furnace', [-10], { finishedOn: -9, genres: ['Action'] });
    seedGame(fx.ctx, { title: 'Invented Shelf Ornament' });

    const byText = (await ok('search_library', { query: 'orchard' })) as {
      games: { title: string }[];
    };
    assert.deepEqual(
      byText.games.map((g) => g.title),
      ['Invented Orchard'],
    );
    const finished = (await ok('search_library', { status: 'finished' })) as {
      games: { title: string }[];
    };
    assert.deepEqual(
      finished.games.map((g) => g.title),
      ['Invented Furnace'],
    );
    const action = (await ok('search_library', { genre: 'act' })) as { total: number };
    assert.equal(action.total, 1);
    const notStarted = (await ok('search_library', { status: 'not_started' })) as {
      games: { title: string }[];
    };
    assert.deepEqual(
      notStarted.games.map((g) => g.title),
      ['Invented Shelf Ornament'],
    );
    const recent = (await ok('search_library', {})) as { games: { title: string }[] };
    assert.equal(recent.games[0]?.title, 'Invented Orchard', 'por última vez jugado');
  });

  it('get_game resume las sesiones por tardes y huecos', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    const gameId = playedGame('Invented Orchard', [-100, -99, -98, -40, -2], { rating: 4 });
    const game = (await ok('get_game', { gameId })) as {
      status: string;
      hours: string;
      playerNotes: string;
      playthroughs: { score: number; outcome: string }[];
      sessions: {
        evenings: number;
        longestGapDays: number;
        breaksOver30Days: number;
        typicalMinutesPerEvening: number;
        recentEvenings: unknown[];
      };
    };
    assert.equal(game.status, 'playing');
    assert.equal(game.hours, '5h');
    assert.equal(game.playerNotes, 'My own notes about this invented game.');
    assert.equal(game.playthroughs[0]?.score, 4);
    assert.equal(game.sessions.evenings, 5);
    assert.equal(game.sessions.longestGapDays, 58);
    assert.equal(game.sessions.breaksOver30Days, 2);
    assert.equal(game.sessions.typicalMinutesPerEvening, 60);
  });

  it('recent_activity, plan, finished_games y taste_facts responden con lo que hay', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    playedGame('Invented Orchard', [-3, -1]);
    playedGame('Invented Furnace', [-20], { finishedOn: -19 });
    seedGame(fx.ctx, { title: 'Invented Plan Entry', planned: { note: 'A friend said so.' } });

    const recent = (await ok('recent_activity', { days: 7 })) as { eveningsPlayed: number };
    assert.equal(recent.eveningsPlayed, 2);
    const planned = (await ok('plan', {})) as {
      total: number;
      games: { title: string; note: string }[];
    };
    assert.equal(planned.total, 1);
    assert.equal(planned.games[0]?.note, 'A friend said so.');
    const done = (await ok('finished_games', { from: '2026-01-01', to: '2026-12-31' })) as {
      games: { title: string }[];
    };
    assert.deepEqual(
      done.games.map((g) => g.title),
      ['Invented Furnace'],
    );
    const taste = (await ok('taste_facts')) as { playedGames: number; facts: unknown[] };
    assert.equal(taste.playedGames, 2);
    assert.ok(Array.isArray(taste.facts));
  });

  it('TLK-H5: una tarde con muchos juegos dice cuántos se quedan fuera, y el estado de hoy', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    // Dieciocho juegos la misma tarde, de 1 a 18 minutos.
    for (let i = 1; i <= 18; i++) {
      const gameId = seedGame(fx.ctx, { title: `Invented Evening ${i}` });
      const playthroughId = seedPlaythrough(fx.ctx, { gameId });
      const startedAt = new Date(fx.ctx.now().getTime() - DAY + 20 * HOUR + i * 60_000);
      seedSession(fx.ctx, {
        playthroughId,
        startedAt,
        endedAt: new Date(startedAt.getTime() + i * 60_000),
      });
    }
    // Aparcado y vuelto a empezar el mismo día: hoy está en Playing.
    const lantern = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const lanternRun = seedPlaythrough(fx.ctx, { gameId: lantern });
    seedStateEvent(fx.ctx, {
      playthroughId: lanternRun,
      type: 'on_hold',
      occurredAt: new Date(fx.ctx.now().getTime() - DAY + 21 * HOUR),
    });
    seedStateEvent(fx.ctx, {
      playthroughId: lanternRun,
      type: 'started',
      occurredAt: new Date(fx.ctx.now().getTime() - DAY + 21 * HOUR + 2 * 60_000),
    });
    const recent = (await ok('recent_activity', { days: 10 })) as {
      leftOut?: string;
      evenings: {
        gamesPlayed: number;
        games: { title: string; minutes: number }[];
        gamesLeftOut?: number;
      }[];
      statusChanges: { title: string; event: string; statusNow: string }[];
    };
    const evening = recent.evenings[0]!;
    assert.equal(evening.gamesPlayed, 18);
    assert.equal(evening.games[0]!.title, 'Invented Evening 18', 'los de más minutos primero');
    assert.equal(evening.games.length + (evening.gamesLeftOut ?? 0), 18, 'nada se calla');
    assert.ok((evening.gamesLeftOut ?? 0) > 0);
    assert.match(recent.leftOut ?? '', /gamesLeftOut/);
    const onHold = recent.statusChanges.find((change) => change.event === 'on_hold');
    assert.equal(onHold?.statusNow, 'playing');
  });

  it('TLK-H3: «Celeste» es Celeste, no el título más largo que lo contiene', async () => {
    const longer = seedGame(fx.ctx, { title: 'Invented Celeste 64: Fragments' });
    const exact = seedGame(fx.ctx, { title: 'Invented Celeste' });
    const plan = seedGame(fx.ctx, { title: 'Invented Celeste Two', planned: true });
    const byName = (await ok('get_game', { gameId: 'invented celeste' })) as { id: string };
    assert.equal(byName.id, exact);
    const achievements = (await ok('achievements', { gameId: 'Invented Celeste' })) as {
      title: string;
    };
    assert.equal(achievements.title, 'Invented Celeste');
    const byId = (await ok('get_game', { gameId: longer })) as { id: string };
    assert.equal(byId.id, longer, 'un id sigue siendo un id');
    // Solo a medias y con varios: no adivina, pregunta.
    const outcome = await runCompanionTool(fx.ctx, 'get_game', { gameId: 'celeste' });
    assert.equal(outcome.ok ? null : outcome.error.code, 'conflict');
    assert.match(outcome.text, new RegExp(plan));
    const search = (await ok('search_library', { query: 'Invented Celeste' })) as {
      games: { id: string }[];
    };
    assert.equal(search.games[0]!.id, exact);
  });

  it('las salidas siguen acotadas con una biblioteca grande', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    const long = 'L'.repeat(150);
    let bigGame = '';
    fx.ctx.store.transaction(() => {
      for (let i = 0; i < 120; i++) {
        const gameId = seedGame(fx.ctx, {
          title: `Invented ${i} ${long}`,
          genresOverride: ['Puzzle', 'Action', 'Adventure', 'Strategy', 'Shooter', 'Racing'],
          notes: long.repeat(20),
        });
        const playthroughId = seedPlaythrough(fx.ctx, { gameId });
        for (let d = 0; d < (i === 0 ? 300 : 2); d++) {
          const startedAt = new Date(fx.ctx.now().getTime() - (d + 1) * DAY);
          seedSession(fx.ctx, {
            playthroughId,
            startedAt,
            endedAt: new Date(startedAt.getTime() + HOUR),
          });
        }
        seedStateEvent(fx.ctx, {
          playthroughId,
          type: 'completed',
          occurredAt: new Date(fx.ctx.now().getTime() - DAY),
        });
        if (i === 0) bigGame = gameId;
      }
      for (let i = 0; i < 80; i++) {
        seedGame(fx.ctx, { title: `Planned ${i} ${long}`, planned: { note: long.repeat(5) } });
      }
    });
    for (let i = 0; i < 80; i++) {
      const note = (await ok('add_note', {
        section: 'pulls_you_in',
        text: 'N'.repeat(280),
        origin: 'talk',
        originDetail: 'D'.repeat(80),
      })) as { id: string };
      // El peor caso: con lo que decía antes.
      await ok('rewrite_note', {
        noteId: note.id,
        text: 'M'.repeat(280),
        origin: 'talk',
        originDetail: 'E'.repeat(80),
      });
      await ok('record_call', { title: `T ${i}`, stance: 'unsure', statement: 'S'.repeat(240) });
    }

    const search = (await ok('search_library', { limit: 25 })) as {
      total: number;
      inLibrary: number;
      games: unknown[];
    };
    assert.equal(search.total, 200, 'biblioteca y Plan');
    assert.equal(search.inLibrary, 120);
    assert.equal(search.games.length, 25);
    const game = (await ok('get_game', { gameId: bigGame })) as {
      sessions: { evenings: number; recentEvenings: unknown[] };
      playerNotes: string;
      genres: unknown[];
    };
    assert.equal(game.sessions.evenings, 300);
    assert.equal(game.sessions.recentEvenings.length, 8);
    assert.ok(game.playerNotes.length <= 800);
    assert.ok(game.genres.length <= 5);
    const recent = (await ok('recent_activity', { days: 90, limit: 30 })) as {
      evenings: unknown[];
    };
    assert.ok(recent.evenings.length <= 30);
    assert.ok(((await ok('plan', {})) as { games: unknown[] }).games.length <= 25);
    assert.equal(
      ((await ok('search_library', { query: 'planned', limit: 25 })) as { total: number }).total,
      80,
    );
    assert.ok(
      (
        (await ok('finished_games', { from: '2026-01-01', to: '2026-12-31', limit: 30 })) as {
          games: unknown[];
        }
      ).games.length <= 30,
    );
    const notes = (await ok('list_notes')) as { total: number; notes: unknown[] };
    assert.equal(notes.total, 80);
    assert.equal(notes.notes.length, 36);
    assert.equal(
      ((await ok('list_calls', { limit: 30 })) as { calls: unknown[] }).calls.length,
      30,
    );
    await ok('taste_facts');
  });
});

describe('cualquier juego que tenga, esté donde esté (Plan de 700)', () => {
  /** Un Plan de 700 inventados; el puesto 400 es «Ëlden Kéeper's Lantern: Part-Two». */
  function bigPlan(): { target: string } {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    let target = '';
    fx.ctx.store.transaction(() => {
      // Sin fijados, la cola va de lo último añadido a lo primero: se añade
      // al revés para que el puesto N sea el juego N.
      for (let i = 700; i >= 1; i--) {
        fx.wall.advance(1000);
        const title = i === 400 ? "Ëlden Kéeper's Lantern: Part-Two" : `Invented Queue Game ${i}`;
        const gameId = seedGame(fx.ctx, {
          title,
          planned: { note: i === 400 ? 'Saw it at a friend’s.' : null },
          ...(i === 400
            ? {
                metadata: {
                  hltbMain: 20,
                  hltbMainExtras: 31,
                  hltbCompletionist: 48,
                  ratingCritics: 83.6,
                },
                genresOverride: ['Adventure'],
              }
            : {}),
        });
        if (i === 400) target = gameId;
      }
    });
    // Y una biblioteca con algo que se parece.
    playedGame('Invented Lantern Classic', [-3]);
    return { target };
  }

  type Found = {
    total: number;
    inPlan: number;
    inLibrary: number;
    nextOffset: number | null;
    games: {
      id: string;
      title: string;
      where: string;
      planPosition?: number;
      upNext?: boolean;
      timeToBeatHours?: { main: number | null; mainPlusExtras: number | null };
    }[];
  };

  it('search_library lo encuentra en el puesto 400, sin tildes, con trozos de palabra y en otro orden', async () => {
    const { target } = bigPlan();
    for (const query of [
      'elden keeper lantern',
      'lantern part two',
      'KEEPERS lant',
      'eld kee',
      "kéeper's: part-two",
    ]) {
      const found = (await ok('search_library', { query })) as Found;
      const hit = found.games.find((g) => g.id === target);
      assert.ok(hit, `«${query}» lo encuentra`);
      assert.equal(hit.where, 'plan');
      assert.equal(hit.planPosition, 400);
      assert.equal(hit.upNext, false);
      assert.deepEqual(hit.timeToBeatHours, { main: 20, mainPlusExtras: 31, completionist: 48 });
      assert.equal((hit as { criticScore?: number }).criticScore, 84);
    }
    // Biblioteca y Plan a la vez, cada uno con su sitio; el mejor parecido, primero.
    const both = (await ok('search_library', { query: 'lantern' })) as Found;
    assert.equal(both.total, 2);
    assert.deepEqual(both.games.map((g) => g.where).sort(), ['library', 'plan']);
    // Un estado mira solo la biblioteca.
    assert.equal(
      ((await ok('search_library', { query: 'lantern', status: 'playing' })) as Found).total,
      1,
    );
    // Lo que no tiene, no sale.
    assert.equal(
      ((await ok('search_library', { query: 'nonexistent invented thing' })) as Found).total,
      0,
    );
  });

  it('get_game funciona con un juego del Plan', async () => {
    const { target } = bigPlan();
    const game = (await ok('get_game', { gameId: target })) as {
      title: string;
      inPlan: boolean;
      planPosition: number;
      upNext: boolean;
      status: string;
      planNote: string;
      timeToBeatHours: { main: number };
    };
    assert.equal(game.title, "Ëlden Kéeper's Lantern: Part-Two");
    assert.equal(game.inPlan, true);
    assert.equal(game.planPosition, 400);
    assert.equal(game.upNext, false);
    assert.equal(game.status, 'planned');
    assert.equal(game.planNote, 'Saw it at a friend’s.');
    assert.equal(game.timeToBeatHours.main, 20);
  });

  it('plan dice cuántos hay, avanza por páginas y busca por título', async () => {
    const { target } = bigPlan();
    const first = (await ok('plan', {})) as Found & { offset: number };
    assert.equal(first.total, 700);
    assert.equal(first.games.length, 25);
    assert.equal(first.games[0]?.planPosition, 1);
    assert.equal(first.nextOffset, 25);
    // Página a página se llega a todos, y el 400 está donde debe.
    const seen: string[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const page = (await ok('plan', { offset, limit: 25 })) as Found;
      seen.push(...page.games.map((g) => g.id));
      offset = page.nextOffset;
    }
    assert.equal(seen.length, 700);
    assert.equal(new Set(seen).size, 700);
    assert.equal(seen[399], target);
    const page = (await ok('plan', { offset: 390, limit: 20 })) as Found;
    assert.equal(page.games[9]?.id, target);
    assert.equal(page.games[9]?.planPosition, 400);
    // Por título, en cualquier sitio del Plan.
    const query = (await ok('plan', { query: 'keeper lantern' })) as Found & { matched: number };
    assert.equal(query.matched, 1);
    assert.equal(query.games[0]?.id, target);
    // Más allá del final: vacío, sin error.
    const past = (await ok('plan', { offset: 5000 })) as Found;
    assert.deepEqual(past.games, []);
    assert.equal(past.nextOffset, null);
  });

  it('los juegos de cada herramienta incluyen los del Plan que encontró', async () => {
    const { target } = bigPlan();
    const { gamesOfTool } = await import('../../engine/recorder');
    const found = await ok('search_library', { query: 'keeper' });
    assert.deepEqual(gamesOfTool('search_library', found), [
      { id: target, title: "Ëlden Kéeper's Lantern: Part-Two" },
    ]);
    const plan = await ok('plan', { query: 'keeper' });
    assert.deepEqual(gamesOfTool('plan', plan), [
      { id: target, title: "Ëlden Kéeper's Lantern: Part-Two" },
    ]);
  });
});

describe('qué ha terminado (para no destripar nada)', () => {
  it('terminado, dejado, en curso y solo contenido añadido, sin ambigüedad', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    const at = (days: number): Date => new Date(fx.ctx.now().getTime() + days * DAY);
    const finished = seedGame(fx.ctx, { title: 'Invented Finished' });
    const base = seedPlaythrough(fx.ctx, { gameId: finished });
    seedStateEvent(fx.ctx, { playthroughId: base, type: 'started', occurredAt: at(-30) });
    seedStateEvent(fx.ctx, { playthroughId: base, type: 'completed', occurredAt: at(-20) });
    // Luego lo volvió a empezar: sigue habiéndolo terminado una vez.
    seedStateEvent(fx.ctx, { playthroughId: base, type: 'started', occurredAt: at(-5) });

    const dropped = seedGame(fx.ctx, { title: 'Invented Dropped' });
    const droppedRun = seedPlaythrough(fx.ctx, { gameId: dropped });
    seedStateEvent(fx.ctx, { playthroughId: droppedRun, type: 'started', occurredAt: at(-30) });
    seedStateEvent(fx.ctx, { playthroughId: droppedRun, type: 'dropped', occurredAt: at(-25) });

    const dlcOnly = seedGame(fx.ctx, { title: 'Invented Expansion Run' });
    const dlcRun = seedPlaythrough(fx.ctx, { gameId: dlcOnly, extraContent: true });
    seedStateEvent(fx.ctx, { playthroughId: dlcRun, type: 'started', occurredAt: at(-12) });
    seedStateEvent(fx.ctx, { playthroughId: dlcRun, type: 'completed', occurredAt: at(-10) });

    const playing = seedGame(fx.ctx, { title: 'Invented Playing' });
    const playingRun = seedPlaythrough(fx.ctx, { gameId: playing });
    seedStateEvent(fx.ctx, { playthroughId: playingRun, type: 'started', occurredAt: at(-2) });

    type Completion = {
      completion: { finishedBaseGameAtLeastOnce: boolean; finishedAnExtraContentRun: boolean };
      playthroughs: { finished: boolean; extraContentOnly: boolean; outcome: string }[];
    };
    const game = async (gameId: string): Promise<Completion> =>
      (await ok('get_game', { gameId })) as Completion;

    assert.deepEqual((await game(finished)).completion, {
      finishedBaseGameAtLeastOnce: true,
      finishedAnExtraContentRun: false,
    });
    assert.deepEqual(
      (await game(finished)).playthroughs.map((p) => [p.outcome, p.finished]),
      [['playing', true]],
    );
    assert.deepEqual((await game(dropped)).completion.finishedBaseGameAtLeastOnce, false);
    assert.deepEqual((await game(dropped)).playthroughs[0], {
      ...(await game(dropped)).playthroughs[0],
      outcome: 'dropped',
      finished: false,
    });
    assert.deepEqual((await game(dlcOnly)).completion, {
      finishedBaseGameAtLeastOnce: false,
      finishedAnExtraContentRun: true,
    });
    assert.equal((await game(dlcOnly)).playthroughs[0]?.extraContentOnly, true);
    assert.equal((await game(playing)).completion.finishedBaseGameAtLeastOnce, false);

    const search = (await ok('search_library', { sort: 'title' })) as {
      games: { title: string; finishedAtLeastOnce: boolean }[];
    };
    assert.deepEqual(
      search.games.map((g) => [g.title, g.finishedAtLeastOnce]),
      [
        ['Invented Dropped', false],
        ['Invented Expansion Run', true],
        ['Invented Finished', true],
        ['Invented Playing', false],
      ],
    );
  });

  it('las descripciones dicen que DLC y expansiones no se registran', async () => {
    const listing = new Map(COMPANION_TOOLS.map((tool) => [tool.name, tool.description]));
    assert.match(listing.get('get_game') ?? '', /does NOT track which DLC, expansions/);
    assert.match(listing.get('get_game') ?? '', /Treat anything not shown as finished as unseen/);
    assert.match(
      listing.get('search_library') ?? '',
      /Dropped, set-down, in-progress, planned and never-played games are not finished/,
    );
  });
});

describe('cuaderno y pronósticos por herramientas', () => {
  it('rewrite_note conserva lo de antes', async () => {
    const note = (await ok('add_note', {
      section: 'wears_you_out',
      text: 'Long tutorials.',
      origin: 'talk',
      originDetail: 'talk about an invented game',
    })) as { id: string };
    fx.wall.advance(DAY);
    const rewritten = (await ok('rewrite_note', {
      noteId: note.id,
      text: 'Long unskippable tutorials.',
    })) as {
      text: string;
      before: { text: string; until: string };
    };
    assert.equal(rewritten.text, 'Long unskippable tutorials.');
    assert.equal(rewritten.before.text, 'Long tutorials.');
    assert.match(rewritten.before.until, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('ciclo de un pronóstico', async () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const call = (await ok('record_call', {
      gameId,
      stance: 'will_like',
      statement: 'You will love the ending.',
    })) as {
      id: string;
      title: string;
      resolution: string;
    };
    assert.equal(call.title, 'Invented Lantern');
    assert.equal(call.resolution, 'open');
    const resolved = (await ok('resolve_call', {
      callId: call.id,
      resolution: 'right',
      text: 'Finished it twice.',
    })) as {
      resolution: string;
      resolutionText: string;
    };
    assert.equal(resolved.resolution, 'right');
    const open = (await ok('list_calls', { resolution: 'open' })) as { total: number };
    assert.equal(open.total, 0);
  });

  it('lo que decidió la persona no lo cambia el modelo', async () => {
    const call = (await ok('record_call', {
      title: 'Invented Kiln',
      stance: 'wont_like',
      statement: 'Too slow for you.',
    })) as { id: string };
    userResolveCall(fx.ctx, call.id, 'right');
    assert.equal(
      await errorCode('resolve_call', { callId: call.id, resolution: 'wrong' }),
      'conflict',
    );
    assert.equal(
      await errorCode('resolve_call', { callId: call.id, resolution: 'open' }),
      'conflict',
    );
    // Si lo retira, vuelve a ser del modelo también.
    userResolveCall(fx.ctx, call.id, 'open');
    await ok('resolve_call', {
      callId: call.id,
      resolution: 'wrong',
      text: 'They said it dragged.',
    });
  });
});

describe('nada escribe fuera del cuaderno', () => {
  it('las de lectura no escriben; las de escritura solo tocan su tabla', async () => {
    fx.wall.set(Date.UTC(2026, 5, 1, 12));
    const gameId = playedGame('Invented Orchard', [-3, -1], { finishedOn: -1 });
    seedGame(fx.ctx, { title: 'Invented Plan Entry', planned: true });
    const changes: StoreChange[] = [];
    const off = fx.local.store.onChange((change) => changes.push(change));
    const before = (): number =>
      Number(fx.local.db.$client.prepare('SELECT total_changes() AS n').get()?.n);

    const reads: [string, unknown][] = [
      ['search_library', {}],
      ['get_game', { gameId }],
      ['recent_activity', {}],
      ['plan', {}],
      ['finished_games', { from: '2026-01-01', to: '2026-12-31' }],
      ['taste_facts', {}],
      ['list_notes', {}],
      ['list_calls', {}],
    ];
    const start = before();
    for (const [name, input] of reads) await ok(name, input);
    assert.deepEqual(changes, []);
    assert.equal(before(), start, 'ninguna escritura en ninguna tabla, tampoco local');

    const note = (await ok('add_note', { section: 'pulls_you_in', text: 'x', origin: 'user' })) as {
      id: string;
    };
    await ok('rewrite_note', { noteId: note.id, text: 'y' });
    await ok('confirm_note', { noteId: note.id });
    const call = (await ok('record_call', { gameId, stance: 'unsure', statement: 'z' })) as {
      id: string;
    };
    await ok('resolve_call', { callId: call.id, resolution: 'wrong', rewrittenNoteId: note.id });
    await ok('remove_note', { noteId: note.id });
    off();
    // deepEqual(changes, []) de arriba estrecha el tipo a never[]: se recupera.
    const touched = new Set((changes as StoreChange[]).flatMap((change) => change.tables));
    assert.deepEqual([...touched].sort(), ['notebook_calls', 'notebook_notes']);
  });
});
