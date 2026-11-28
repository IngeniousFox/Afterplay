import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { TALK_TOOL_GAMES_MAX } from '../../../../shared/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import { dayKey } from '../../tools/shape';
import { runCompanionTool } from '../../tools/registry';
import { gamesOfTool, MCP_TOOL_PREFIX, TurnRecorder } from '../recorder';
import type { EngineEvent } from '../types';

// QUÉ BLINDA: cada uso de herramienta dice qué juegos de la biblioteca leyó o
// tocó (para enseñar sus carátulas mientras el compañero mira), sacándolos de
// la respuesta REAL de la herramienta: en orden, sin repetir, con tope, y nada
// si falló o si no toca juegos. Datos inventados.

const DAY = 24 * 60 * 60 * 1000;
let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 5, 15, 12));
});
afterEach(() => fx.close());

const ago = (days: number): Date => new Date(fx.ctx.now().getTime() - days * DAY);

/** Ejecuta la herramienta de verdad y la apunta como lo hacen los motores. */
function run(
  name: string,
  input: Record<string, unknown> = {},
): { events: EngineEvent[]; recorder: TurnRecorder } {
  const events: EngineEvent[] = [];
  const recorder = new TurnRecorder((event) => events.push(event));
  const outcome = runCompanionTool(fx.ctx, name, input);
  recorder.record(name, input, outcome.ok, outcome.ok ? outcome.output : null);
  return { events, recorder };
}

const gamesOf = (name: string, input: Record<string, unknown> = {}): unknown => {
  const { events, recorder } = run(name, input);
  const tool = events.find((e) => e.type === 'tool');
  assert.deepEqual(
    tool?.type === 'tool' ? tool.games : undefined,
    recorder.toolsUsed[0]?.games,
    'el evento y lo guardado dicen lo mismo',
  );
  return recorder.toolsUsed[0]?.games;
};

function playedGame(title: string, daysAgo: number, ending?: 'completed'): string {
  const gameId = seedGame(fx.ctx, { title, addedAt: ago(100) });
  const pt = seedPlaythrough(fx.ctx, { gameId });
  seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: ago(daysAgo + 1) });
  seedSession(fx.ctx, { playthroughId: pt, startedAt: ago(daysAgo) });
  if (ending) seedStateEvent(fx.ctx, { playthroughId: pt, type: ending, occurredAt: ago(daysAgo) });
  return gameId;
}

describe('los juegos de cada herramienta', () => {
  it('get_game: ese juego (también con el prefijo MCP)', () => {
    const id = seedGame(fx.ctx, { title: 'Invented Lantern' });
    assert.deepEqual(gamesOf('get_game', { gameId: id }), [{ id, title: 'Invented Lantern' }]);
    // El motor local la apunta con el nombre del conector.
    const recorder = new TurnRecorder(() => {});
    const outcome = runCompanionTool(fx.ctx, 'get_game', { gameId: id });
    assert.ok(outcome.ok);
    recorder.record(`${MCP_TOOL_PREFIX}get_game`, { gameId: id }, true, outcome.output);
    assert.deepEqual(recorder.toolsUsed[0]?.games, [{ id, title: 'Invented Lantern' }]);
  });

  it('search_library: sus resultados, en su orden', () => {
    const a = playedGame('Invented Kiln', 5);
    const b = playedGame('Invented Kiln Two', 1);
    assert.deepEqual(gamesOf('search_library', { query: 'kiln' }), [
      { id: b, title: 'Invented Kiln Two' },
      { id: a, title: 'Invented Kiln' },
    ]);
  });

  it('recent_activity: los de las tardes y los de los cambios, sin repetir', () => {
    const a = playedGame('Invented Bell', 3);
    const b = playedGame('Invented Shelf', 1);
    assert.deepEqual(gamesOf('recent_activity', { days: 14 }), [
      { id: b, title: 'Invented Shelf' },
      { id: a, title: 'Invented Bell' },
    ]);
  });

  it('plan: los del Plan', () => {
    const id = seedGame(fx.ctx, { title: 'Invented Plan Game', planned: true });
    assert.deepEqual(gamesOf('plan'), [{ id, title: 'Invented Plan Game' }]);
  });

  it('finished_games: los terminados del periodo', () => {
    const id = playedGame('Invented Ending', 4, 'completed');
    assert.deepEqual(gamesOf('finished_games', { from: dayKey(ago(10)), to: dayKey(ago(0)) }), [
      { id, title: 'Invented Ending' },
    ]);
  });

  it('record_call / resolve_call: el juego del pronóstico si va enganchado', () => {
    const id = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const recorded = run('record_call', { gameId: id, stance: 'will_like', statement: 'Sí.' });
    assert.deepEqual(recorded.recorder.toolsUsed[0]?.games, [{ id, title: 'Invented Lantern' }]);
    const callId = recorded.recorder.toolsUsed[0]?.ref?.id;
    assert.ok(callId);
    assert.deepEqual(gamesOf('resolve_call', { callId, resolution: 'right' }), [
      { id, title: 'Invented Lantern' },
    ]);
    // De título libre (no está en la biblioteca): ningún juego.
    assert.equal(
      gamesOf('record_call', {
        title: 'Invented Elsewhere',
        stance: 'unsure',
        statement: 'Quizá.',
      }),
      undefined,
    );
  });

  it('una herramienta sin juegos deja el campo fuera', () => {
    const { recorder, events } = run('list_notes');
    assert.equal('games' in recorder.toolsUsed[0]!, false);
    assert.equal('games' in events[0]!, false);
  });

  it('una herramienta que falla no tiene juegos', () => {
    const { recorder, events } = run('get_game', { gameId: 'no-existe' });
    assert.equal(recorder.toolsUsed[0]?.summary.endsWith('(failed)'), true);
    assert.equal('games' in recorder.toolsUsed[0]!, false);
    assert.equal(events[0]?.type === 'tool' && events[0].ok, false);
    assert.equal('games' in events[0]!, false);
  });
});

describe('orden, repetidos y tope', () => {
  it('sin repetir, en orden y como mucho el tope', () => {
    const games = Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, title: `Invented ${i}` }));
    const output = { games: [games[0], games[1], games[0], ...games.slice(2)] };
    assert.deepEqual(gamesOfTool('search_library', output), games.slice(0, TALK_TOOL_GAMES_MAX));
  });

  it('sin título (ya no está en la biblioteca) o sin id: fuera', () => {
    assert.deepEqual(
      gamesOfTool('finished_games', {
        games: [
          { id: 'a', title: null },
          { id: null, title: 'Invented' },
          { id: 'b', title: 'Invented B' },
        ],
      }),
      [{ id: 'b', title: 'Invented B' }],
    );
    assert.deepEqual(gamesOfTool('get_game', null), []);
    assert.deepEqual(gamesOfTool('taste_facts', { facts: [] }), []);
  });
});

// QUÉ BLINDA: `name_game` dice de qué juego fuera de Afterplay trata la charla
// (para su caja con «Add to Plan») sin tocar nada; si el título resulta estar
// en la biblioteca o el Plan (plegado como la búsqueda de títulos), cuenta
// como un juego mirado. Títulos inventados.
describe('name_game', () => {
  it('un juego que no está: outside, con su título, en lo guardado y en el evento', () => {
    seedGame(fx.ctx, { title: 'Quiet Harbour Lights', addedAt: ago(10) });
    const before = runCompanionTool(fx.ctx, 'search_library', {});
    const { events, recorder } = run('name_game', { title: '  Saltmarsh Engine  ' });
    const [entry] = recorder.toolsUsed;
    assert.deepEqual(entry?.outside, { title: 'Saltmarsh Engine' });
    assert.equal(entry?.summary, "Noted Saltmarsh Engine as a game you don't have");
    assert.equal(entry?.games, undefined);
    const tool = events.find((e) => e.type === 'tool');
    assert.deepEqual(tool?.type === 'tool' ? tool.outside : null, { title: 'Saltmarsh Engine' });
    // No añade nada: la biblioteca y el Plan siguen igual.
    assert.equal(runCompanionTool(fx.ctx, 'search_library', {}).text, before.text);
  });

  it('un título que sí está (biblioteca o Plan, sin mayúsculas ni puntuación): in_afterplay y mirado', () => {
    const owned = seedGame(fx.ctx, { title: "Keeper's Lantern: Part Two", addedAt: ago(10) });
    const planned = seedGame(fx.ctx, { title: 'Glass Orchard', planned: true });
    const library = runCompanionTool(fx.ctx, 'name_game', { title: 'keepers lantern part two' });
    assert.ok(library.ok);
    assert.deepEqual(library.output, {
      status: 'in_afterplay',
      id: owned,
      title: "Keeper's Lantern: Part Two",
      where: 'library',
    });
    const { recorder } = run('name_game', { title: 'GLASS ORCHARD' });
    assert.deepEqual(recorder.toolsUsed[0]?.games, [{ id: planned, title: 'Glass Orchard' }]);
    assert.equal(recorder.toolsUsed[0]?.outside, undefined);
    assert.equal(recorder.toolsUsed[0]?.summary, 'Looked at Glass Orchard');
  });

  it('solo casa el título entero, y la entrada es estricta y acotada', () => {
    seedGame(fx.ctx, { title: 'Glass Orchard Deluxe', addedAt: ago(10) });
    const partial = runCompanionTool(fx.ctx, 'name_game', { title: 'Glass Orchard' });
    assert.ok(partial.ok);
    assert.equal((partial.output as { status: string }).status, 'outside');
    for (const input of [{ title: '' }, { title: '   ' }, { title: 'x'.repeat(121) }, {}]) {
      const outcome = runCompanionTool(fx.ctx, 'name_game', input);
      assert.equal(outcome.ok ? null : outcome.error.code, 'invalid_input', JSON.stringify(input));
    }
    const extra = runCompanionTool(fx.ctx, 'name_game', { title: 'A', gameId: 'b' });
    assert.equal(extra.ok ? null : extra.error.code, 'invalid_input');
  });

  it('un fallo no deja caja', () => {
    const recorder = new TurnRecorder(() => undefined);
    recorder.record(`${MCP_TOOL_PREFIX}name_game`, { title: 'Saltmarsh Engine' }, false, null);
    assert.equal(recorder.toolsUsed[0]?.outside, undefined);
    assert.equal(
      recorder.toolsUsed[0]?.summary,
      "Noted Saltmarsh Engine as a game you don't have (failed)",
    );
  });
});
