import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { TalkAction } from '../../../../shared/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import { addStateEvent } from '../../../db/v2/queries/playthroughs';
import { getGameById, getPlannedGames } from '../../../db/v2/queries/library';
import { reorderUpNext, setPlanPinned, updateGame } from '../../../db/v2/queries/games';
import { fixedCatalog, setCompanionCatalog, type CatalogDetail } from '../../catalog';
import { TurnRecorder } from '../../engine/recorder';
import { undoAcceptedStatus, undoAction, undoBlocked, upNextIds } from '../hands';
import {
  ACTIONS_PER_TURN,
  listCompanionTools,
  runCompanionTool,
  type ToolRunOptions,
} from '../registry';

// QUÉ BLINDA: las «manos» de Talk (directo con deshacer). Apuntar un juego del
// catálogo en el Plan (y no duplicarlo), fijar, soltar y ordenar Up next,
// añadir un párrafo marcado a las notas de un juego y proponer un estado sin
// cambiar nada; que cada una devuelve lo que hace falta para deshacerla y que
// deshacer deja todo como estaba, salvo lo que ya se tocó (Undo apagado con
// su porqué). Con el ajuste apagado no existen; el freno corta a las diez.
// Catálogo simulado y títulos inventados.

let fx: QueryFixture;

const card = (igdbId: number, title: string): CatalogDetail => ({
  igdbId,
  title,
  year: 2024,
  genres: ['Adventure'],
  platforms: ['PC (Microsoft Windows)'],
  summary: `${title}: an invented game.`,
  coverUrl: `https://images.example.invalid/${igdbId}.jpg`,
  release: { date: new Date(Date.UTC(2024, 2, 1)), precision: 'day' },
  series: [],
  similar: [],
  developer: 'Invented Studio',
  publisher: null,
  criticScore: 81,
  userScore: null,
  timeToBeat: { main: 12, mainPlusExtras: 18, completionist: null },
});

beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 5, 15, 12));
  setCompanionCatalog(
    fixedCatalog({ games: [card(201, 'Invented Lighthouse'), card(202, 'Invented Kiln')] }),
  );
});
afterEach(() => {
  setCompanionCatalog(null);
  fx.close();
});

async function run(
  name: string,
  input: unknown,
  options?: ToolRunOptions,
): Promise<{ ok: boolean; output: Record<string, unknown>; text: string }> {
  const outcome = await runCompanionTool(fx.ctx, name, input, options);
  return {
    ok: outcome.ok,
    output: (outcome.ok ? outcome.output : {}) as Record<string, unknown>,
    text: outcome.text,
  };
}

const actionOf = (output: Record<string, unknown>): TalkAction => {
  assert.ok(output.action, 'devuelve la acción');
  return output.action as TalkAction;
};

/** Tres juegos en el Plan, los dos primeros fijados (A antes que B). */
function seedPlan(): { a: string; b: string; c: string } {
  const a = seedGame(fx.ctx, {
    title: 'Invented Harbor',
    planned: { pinnedAt: new Date(Date.UTC(2026, 0, 1)) },
  });
  const b = seedGame(fx.ctx, {
    title: 'Invented Quarry',
    planned: { pinnedAt: new Date(Date.UTC(2026, 0, 2)) },
  });
  const c = seedGame(fx.ctx, { title: 'Invented Orchard', planned: true });
  return { a, b, c };
}

describe('add_to_plan', () => {
  it('apunta el juego del catálogo con sus datos y carátula, y se deshace', async () => {
    const result = await run('add_to_plan', { game: 'igdb:201' });
    assert.ok(result.ok, result.text);
    const action = actionOf(result.output);
    assert.equal(action.kind, 'add_to_plan');
    assert.equal(action.state, 'done');
    const game = getGameById(fx.ctx, action.gameId);
    assert.ok(game?.planned);
    assert.equal(game?.title, 'Invented Lighthouse');
    assert.equal(game?.igdbId, 201);
    assert.equal(game?.coverUrl, 'https://images.example.invalid/201.jpg');
    assert.equal(game?.developer, 'Invented Studio');

    assert.equal(undoBlocked(fx.ctx, action), null);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.equal(getGameById(fx.ctx, action.gameId), null);
    assert.equal(getPlannedGames(fx.ctx).length, 0);
  });

  it('si ya está en Afterplay no hace nada y dice dónde', async () => {
    const owned = seedGame(fx.ctx, { title: 'Invented Kiln', igdbId: 202 });
    const result = await run('add_to_plan', { game: 'igdb:202' });
    assert.ok(result.ok);
    assert.equal(result.output.done, false);
    assert.equal(result.output.alreadyIn, 'library');
    assert.equal(result.output.id, owned);
    assert.equal(result.output.action, undefined);
    assert.equal(getPlannedGames(fx.ctx).length, 0);
  });

  it('pide el id del catálogo, no un título', async () => {
    const result = await run('add_to_plan', { game: 'Invented Lighthouse' });
    assert.equal(result.ok, false);
    assert.match(result.text, /search_catalog/);
  });

  it('dos a la vez del mismo juego: uno lo apunta y el otro ve que ya está', async () => {
    const [first, second] = await Promise.all([
      run('add_to_plan', { game: 'igdb:201' }),
      run('add_to_plan', { game: 'igdb:201' }),
    ]);
    assert.ok(first.ok && second.ok);
    assert.equal(getPlannedGames(fx.ctx).length, 1);
    assert.equal(second.output.done, false);
  });

  it('Undo se apaga, con su porqué, si el juego se tocó después', async () => {
    const touch: [string, (id: string) => void][] = [
      [
        'sesiones',
        (id) => seedSession(fx.ctx, { playthroughId: seedPlaythrough(fx.ctx, { gameId: id }) }),
      ],
      [
        'estado',
        (id) => seedStateEvent(fx.ctx, { playthroughId: seedPlaythrough(fx.ctx, { gameId: id }) }),
      ],
      ['gasto', (id) => seedSpendEvent(fx.ctx, { gameId: id })],
      ['notas', (id) => updateGame(fx.ctx, id, { notes: 'Mine.' })],
    ];
    for (const [what, change] of touch) {
      const result = await run('add_to_plan', { game: 'igdb:201' });
      const action = actionOf(result.output);
      change(action.gameId);
      const reason = undoBlocked(fx.ctx, action);
      assert.ok(reason, `${what}: no se puede deshacer`);
      assert.deepEqual(undoAction(fx.ctx, action), { ok: false, reason });
      assert.ok(getGameById(fx.ctx, action.gameId), `${what}: el juego sigue`);
      // Limpieza para la siguiente vuelta: otro alta del mismo juego.
      fx.ctx.store.transaction(() => fx.ctx.store.remove('games', action.gameId));
    }
  });
});

describe('Up next', () => {
  it('pin_up_next fija al final y se deshace volviendo al orden de antes', async () => {
    const { a, b, c } = seedPlan();
    const result = await run('pin_up_next', { gameId: c, pinned: true });
    assert.ok(result.ok, result.text);
    assert.deepEqual(upNextIds(fx.ctx), [a, b, c]);
    const action = actionOf(result.output);
    assert.equal(action.kind, 'pin');
    assert.deepEqual(action.upNextBefore, [a, b]);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.deepEqual(upNextIds(fx.ctx), [a, b]);
  });

  it('soltar y deshacer lo devuelve a su sitio, no al final', async () => {
    const { a, b } = seedPlan();
    const action = actionOf((await run('pin_up_next', { gameId: a, pinned: false })).output);
    assert.equal(action.kind, 'unpin');
    assert.deepEqual(upNextIds(fx.ctx), [b]);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.deepEqual(upNextIds(fx.ctx), [a, b]);
  });

  it('TLK-H2: deshacer el pin de Talk no quita el que la persona puso después', async () => {
    const { a, b, c } = seedPlan();
    fx.ctx.store.transaction(() => {
      fx.ctx.store.patch('plan_entries', a, { pinnedAt: null });
      fx.ctx.store.patch('plan_entries', b, { pinnedAt: null });
    });
    const action = actionOf((await run('pin_up_next', { gameId: a, pinned: true })).output);
    assert.deepEqual(upNextIds(fx.ctx), [a]);
    // A mano, en el Plan: otro pin.
    fx.wall.set(Date.UTC(2026, 5, 15, 13));
    setPlanPinned(fx.ctx, b, true);
    assert.deepEqual(upNextIds(fx.ctx), [a, b]);
    assert.equal(undoBlocked(fx.ctx, action), null);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.deepEqual(upNextIds(fx.ctx), [b], 'solo se quita el pin de Talk');
    assert.ok(!upNextIds(fx.ctx).includes(c));
  });

  it('TLK-H2: soltar, la persona fija otro y deshacer: vuelve a su sitio sin soltar el otro', async () => {
    const { a, b, c } = seedPlan();
    const action = actionOf((await run('pin_up_next', { gameId: a, pinned: false })).output);
    setPlanPinned(fx.ctx, c, true);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.deepEqual(upNextIds(fx.ctx), [a, b, c]);
  });

  it('TLK-H2: si la persona ya lo deshizo a mano, o reordenó después, Undo se apaga', async () => {
    const { a, b, c } = seedPlan();
    const pin = actionOf((await run('pin_up_next', { gameId: c, pinned: true })).output);
    setPlanPinned(fx.ctx, c, false);
    assert.equal(undoBlocked(fx.ctx, pin), 'It is no longer in Up next.');
    const order = actionOf((await run('order_up_next', { gameIds: [b, a] })).output);
    reorderUpNext(fx.ctx, [a, b]);
    assert.equal(undoBlocked(fx.ctx, order), 'Up next has changed since.');
    assert.equal(undoAction(fx.ctx, order).ok, false);
    assert.deepEqual(upNextIds(fx.ctx), [a, b]);
  });

  it('lo que ya está como se pide no cuenta como hecho', async () => {
    const { a } = seedPlan();
    const result = await run('pin_up_next', { gameId: a, pinned: true });
    assert.ok(result.ok);
    assert.equal(result.output.done, false);
    assert.equal(result.output.action, undefined);
  });

  it('solo juegos del Plan', async () => {
    const owned = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const result = await run('pin_up_next', { gameId: owned, pinned: true });
    assert.equal(result.ok, false);
  });

  it('order_up_next: los mismos, en otro orden; se deshace', async () => {
    const { a, b, c } = seedPlan();
    const wrong = await run('order_up_next', { gameIds: [b, c] });
    assert.equal(wrong.ok, false, 'otros juegos: no');
    assert.match(wrong.text, /pin_up_next/);
    const result = await run('order_up_next', { gameIds: [b, a] });
    assert.ok(result.ok, result.text);
    assert.deepEqual(upNextIds(fx.ctx), [b, a]);
    const action = actionOf(result.output);
    assert.equal(action.detail, 'Invented Quarry, Invented Harbor');
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.deepEqual(upNextIds(fx.ctx), [a, b]);
  });
});

describe('add_game_note', () => {
  it('añade un párrafo marcado como de Talk y con fecha, sin tocar lo que había; se quita exacto', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln', notes: 'My own words.' });
    const result = await run('add_game_note', {
      gameId: game,
      text: 'Left it at the second   lighthouse.',
    });
    assert.ok(result.ok, result.text);
    const notes = getGameById(fx.ctx, game)?.notes ?? '';
    assert.ok(notes.startsWith('My own words.\n\n'));
    assert.match(notes, /\*Talk, 15 Jun 2026:\* Left it at the second lighthouse\.$/);
    const action = actionOf(result.output);
    assert.equal(action.kind, 'note');
    assert.equal(action.detail, 'Left it at the second lighthouse.');
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.equal(getGameById(fx.ctx, game)?.notes, 'My own words.');
  });

  it('sin notas antes, deshacer las deja vacías', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const action = actionOf((await run('add_game_note', { gameId: game, text: 'A note.' })).output);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.equal(getGameById(fx.ctx, game)?.notes, null);
  });

  it('si el párrafo se cambió a mano, Undo se apaga', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const action = actionOf((await run('add_game_note', { gameId: game, text: 'A note.' })).output);
    updateGame(fx.ctx, game, { notes: 'Rewritten by me.' });
    assert.ok(undoBlocked(fx.ctx, action));
    assert.equal(undoAction(fx.ctx, action).ok, false);
    assert.equal(getGameById(fx.ctx, game)?.notes, 'Rewritten by me.');
  });

  it('TLK-H8: texto añadido a mano al mismo párrafo de Talk: Undo se apaga y no toca nada', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const action = actionOf(
      (await run('add_game_note', { gameId: game, text: 'The second boss needs fire.' })).output,
    );
    const edited = `${getGameById(fx.ctx, game)?.notes} Edited by hand.`;
    updateGame(fx.ctx, game, { notes: edited });
    assert.equal(undoBlocked(fx.ctx, action), 'The note has been changed since.');
    assert.equal(undoAction(fx.ctx, action).ok, false);
    assert.equal(getGameById(fx.ctx, game)?.notes, edited);
  });

  it('TLK-H8: la persona edita OTRO párrafo: Undo quita solo el de Talk y deja su cambio', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln', notes: 'Mine.' });
    const action = actionOf((await run('add_game_note', { gameId: game, text: 'Talk.' })).output);
    const notes = getGameById(fx.ctx, game)?.notes ?? '';
    updateGame(fx.ctx, game, { notes: `${notes.replace('Mine.', 'Mine, edited.')}\n\nLater.` });
    assert.equal(undoBlocked(fx.ctx, action), null);
    assert.deepEqual(undoAction(fx.ctx, action), { ok: true });
    assert.equal(getGameById(fx.ctx, game)?.notes, 'Mine, edited.\n\nLater.');
  });
});

describe('propose_status', () => {
  it('propone y no cambia nada; los estados son los de la ficha', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const playthrough = seedPlaythrough(fx.ctx, { gameId: game });
    seedStateEvent(fx.ctx, { playthroughId: playthrough });
    const before = getGameById(fx.ctx, game)?.stateHistory.length;
    const result = await run('propose_status', { gameId: game, status: 'beaten', note: 'Done!' });
    assert.ok(result.ok, result.text);
    const action = actionOf(result.output);
    assert.equal(action.state, 'proposed');
    assert.deepEqual(action.proposed, { status: 'beaten', note: 'Done!' });
    assert.equal(action.detail, 'Beaten');
    assert.equal(getGameById(fx.ctx, game)?.stateHistory.length, before);
    assert.equal((await run('propose_status', { gameId: game, status: 'resting' })).ok, false);
    const endless = seedGame(fx.ctx, { title: 'Invented Garden', endless: true });
    assert.equal((await run('propose_status', { gameId: endless, status: 'beaten' })).ok, false);
    assert.equal((await run('propose_status', { gameId: endless, status: 'on_hold' })).ok, false);
    assert.ok((await run('propose_status', { gameId: endless, status: 'resting' })).ok);
    const planned = seedGame(fx.ctx, { title: 'Invented Harbor', planned: true });
    assert.equal((await run('propose_status', { gameId: planned, status: 'playing' })).ok, false);
  });

  it('TLK-H18: «lo acabé ayer» lleva el día de ayer; nunca uno futuro', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const result = await run('propose_status', {
      gameId: game,
      status: 'beaten',
      on: '2026-06-14',
    });
    assert.ok(result.ok, result.text);
    const action = actionOf(result.output);
    assert.deepEqual(action.proposed, { status: 'beaten', note: null, on: '2026-06-14' });
    // Lo que guarda el registro (y luego pinta la tarjeta) conserva el día.
    const recorder = new TurnRecorder(() => undefined);
    recorder.record('propose_status', {}, true, result.output);
    assert.equal(recorder.toolsUsed[0]?.action?.proposed?.on, '2026-06-14');
    const today = actionOf(
      (await run('propose_status', { gameId: game, status: 'beaten', on: '2026-06-15' })).output,
    );
    assert.equal(today.proposed?.on, undefined, 'hoy es «ahora»');
    const future = await run('propose_status', {
      gameId: game,
      status: 'beaten',
      on: '2026-06-16',
    });
    assert.equal(future.ok, false);
    assert.equal(
      (await run('propose_status', { gameId: game, status: 'beaten', on: 'yesterday' })).ok,
      false,
    );
  });

  it('aceptado (por la ficha), se deshace quitando solo lo que creó', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const playthrough = seedPlaythrough(fx.ctx, { gameId: game });
    const started = seedStateEvent(fx.ctx, { playthroughId: playthrough });
    const created = addStateEvent(fx.ctx, {
      iterationId: playthrough,
      type: 'completed',
      occurredAt: fx.ctx.now(),
      datePrecision: 'datetime',
      note: null,
    });
    const action: TalkAction = {
      kind: 'status',
      gameId: game,
      title: 'Invented Kiln',
      detail: 'Beaten',
      state: 'accepted',
      proposed: { status: 'beaten', note: null },
      // Un id ajeno se ignora: solo se quita lo de ese juego.
      created: { eventIds: [String(created.id), 'not-a-real-event'], iterationId: null },
    };
    assert.deepEqual(undoAcceptedStatus(fx.ctx, action), { ok: true });
    const history = getGameById(fx.ctx, game)?.stateHistory ?? [];
    assert.deepEqual(
      history.map((event) => String(event.id)),
      [started],
    );
  });
});

describe('el ajuste y el freno', () => {
  it('con el ajuste apagado no existen ni se pueden llamar', async () => {
    const names = (actions: boolean): string[] =>
      listCompanionTools({ actions }).map((tool) => tool.name);
    for (const hand of [
      'add_to_plan',
      'pin_up_next',
      'order_up_next',
      'add_game_note',
      'propose_status',
    ]) {
      assert.ok(names(true).includes(hand), hand);
      assert.ok(!names(false).includes(hand), hand);
    }
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const result = await run('add_game_note', { gameId: game, text: 'x' }, { actions: false });
    assert.equal(result.ok, false);
    assert.match(result.text, /unknown_tool/);
    assert.equal(getGameById(fx.ctx, game)?.notes, null);
  });

  it('a las diez cosas hechas en un turno, para', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const options = { actions: true, brake: { count: 0 } };
    for (let i = 0; i < ACTIONS_PER_TURN; i++) {
      assert.ok((await run('add_game_note', { gameId: game, text: `n${i}` }, options)).ok);
    }
    const stopped = await run('add_game_note', { gameId: game, text: 'one more' }, options);
    assert.equal(stopped.ok, false);
    assert.match(stopped.text, /conflict/);
    assert.doesNotMatch(getGameById(fx.ctx, game)?.notes ?? '', /one more/);
  });

  it('el registro guarda la acción con la respuesta y la línea para la persona', async () => {
    const game = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const events: unknown[] = [];
    const recorder = new TurnRecorder((event) => events.push(event));
    const input = { gameId: game, text: 'A note.' };
    const result = await run('add_game_note', input);
    recorder.record('mcp__afterplay__add_game_note', input, true, result.output);
    const entry = recorder.toolsUsed[0]!;
    assert.equal(entry.summary, 'Added to the notes of Invented Kiln');
    assert.equal(entry.action?.kind, 'note');
    assert.equal(entry.action?.appended, actionOf(result.output).appended);
    // Lo que no tiene forma de acción no se guarda como tal.
    recorder.record('add_game_note', input, true, { action: { kind: 'delete_everything' } });
    assert.equal(recorder.toolsUsed[1]!.action, undefined);
    recorder.record('get_game', {}, true, { action: actionOf(result.output) });
    assert.equal(recorder.toolsUsed[2]!.action, undefined, 'solo de las manos');
  });
});
