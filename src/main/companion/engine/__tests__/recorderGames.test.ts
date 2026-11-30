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
async function run(
  name: string,
  input: Record<string, unknown> = {},
): Promise<{ events: EngineEvent[]; recorder: TurnRecorder }> {
  const events: EngineEvent[] = [];
  const recorder = new TurnRecorder((event) => events.push(event));
  const outcome = await runCompanionTool(fx.ctx, name, input);
  recorder.record(name, input, outcome.ok, outcome.ok ? outcome.output : null);
  return { events, recorder };
}

const gamesOf = async (name: string, input: Record<string, unknown> = {}): Promise<unknown> => {
  const { events, recorder } = await run(name, input);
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
  it('get_game: ese juego (también con el prefijo MCP)', async () => {
    const id = seedGame(fx.ctx, { title: 'Invented Lantern' });
    assert.deepEqual(await gamesOf('get_game', { gameId: id }), [
      { id, title: 'Invented Lantern' },
    ]);
    // El motor local la apunta con el nombre del conector.
    const recorder = new TurnRecorder(() => {});
    const outcome = await runCompanionTool(fx.ctx, 'get_game', { gameId: id });
    assert.ok(outcome.ok);
    recorder.record(`${MCP_TOOL_PREFIX}get_game`, { gameId: id }, true, outcome.output);
    assert.deepEqual(recorder.toolsUsed[0]?.games, [{ id, title: 'Invented Lantern' }]);
  });

  it('search_library: sus resultados, en su orden', async () => {
    const a = playedGame('Invented Kiln', 5);
    const b = playedGame('Invented Kiln Two', 1);
    assert.deepEqual(await gamesOf('search_library', { query: 'kiln' }), [
      { id: b, title: 'Invented Kiln Two' },
      { id: a, title: 'Invented Kiln' },
    ]);
  });

  it('recent_activity: los de las tardes y los de los cambios, sin repetir', async () => {
    const a = playedGame('Invented Bell', 3);
    const b = playedGame('Invented Shelf', 1);
    assert.deepEqual(await gamesOf('recent_activity', { days: 14 }), [
      { id: b, title: 'Invented Shelf' },
      { id: a, title: 'Invented Bell' },
    ]);
  });

  it('plan: los del Plan', async () => {
    const id = seedGame(fx.ctx, { title: 'Invented Plan Game', planned: true });
    assert.deepEqual(await gamesOf('plan'), [{ id, title: 'Invented Plan Game' }]);
  });

  it('finished_games: los terminados del periodo', async () => {
    const id = playedGame('Invented Ending', 4, 'completed');
    assert.deepEqual(
      await gamesOf('finished_games', { from: dayKey(ago(10)), to: dayKey(ago(0)) }),
      [{ id, title: 'Invented Ending' }],
    );
  });

  it('record_call / resolve_call: el juego del pronóstico si va enganchado', async () => {
    const id = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const recorded = await run('record_call', {
      gameId: id,
      stance: 'will_like',
      statement: 'Sí.',
    });
    assert.deepEqual(recorded.recorder.toolsUsed[0]?.games, [{ id, title: 'Invented Lantern' }]);
    const callId = recorded.recorder.toolsUsed[0]?.ref?.id;
    assert.ok(callId);
    assert.deepEqual(await gamesOf('resolve_call', { callId, resolution: 'right' }), [
      { id, title: 'Invented Lantern' },
    ]);
    // De título libre (no está en la biblioteca): ningún juego.
    assert.equal(
      await gamesOf('record_call', {
        title: 'Invented Elsewhere',
        stance: 'unsure',
        statement: 'Quizá.',
      }),
      undefined,
    );
  });

  it('una herramienta sin juegos deja el campo fuera', async () => {
    const { recorder, events } = await run('list_notes');
    assert.equal('games' in recorder.toolsUsed[0]!, false);
    assert.equal('games' in events[0]!, false);
  });

  it('una herramienta que falla no tiene juegos', async () => {
    const { recorder, events } = await run('get_game', { gameId: 'no-existe' });
    assert.equal(recorder.toolsUsed[0]?.summary.endsWith('(failed)'), true);
    assert.equal('games' in recorder.toolsUsed[0]!, false);
    assert.equal(events[0]?.type === 'tool' && events[0].ok, false);
    assert.equal('games' in events[0]!, false);
  });
});

describe('orden, repetidos y tope', () => {
  it('sin repetir, en orden y como mucho el tope', async () => {
    const games = Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, title: `Invented ${i}` }));
    const output = { games: [games[0], games[1], games[0], ...games.slice(2)] };
    assert.deepEqual(gamesOfTool('search_library', output), games.slice(0, TALK_TOOL_GAMES_MAX));
  });

  it('sin título (ya no está en la biblioteca) o sin id: fuera', async () => {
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
