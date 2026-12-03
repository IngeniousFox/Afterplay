import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { TALK_SETTINGS_DEFAULTS, type TalkEvent } from '../../../shared/companion';
import { getCall, recordCall, resolveCall } from '../../db/v2/queries/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import type { StoreChange } from '../../db/v2/store';
import { LANGUAGE_LINE, turnContext } from '../engine/systemPrompt';
import type { CompanionEngine, TurnInput } from '../engine/types';
import { applyCallChecks, markFollowedUp, matchCallGame, pendingFollowUps } from '../callChecks';
import { notebookView } from '../notebookEdits';
import { createTalkService } from '../service';

// La regla de lo jugado aplicada sobre la base: engancha los pronósticos de
// título libre, resuelve sin pisar lo hecho a mano, no escribe dos veces lo
// mismo y lleva los fallos al siguiente turno una sola vez. Datos inventados.

const DAY = 24 * 60 * 60 * 1000;
let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 0, 10, 12));
});
afterEach(() => fx.close());

const later = (days: number): Date => new Date(fx.ctx.now().getTime() + days * DAY);

/** Juega y termina (o deja) un juego DESPUÉS de ahora. */
function play(gameId: string, ending: 'completed' | 'dropped', days: number[]): void {
  const pt = seedPlaythrough(fx.ctx, { gameId });
  seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: later(days[0]!) });
  for (const day of days) {
    seedSession(fx.ctx, {
      playthroughId: pt,
      startedAt: later(day),
      endedAt: new Date(later(day).getTime() + 3_600_000),
    });
  }
  seedStateEvent(fx.ctx, {
    playthroughId: pt,
    type: ending,
    occurredAt: later(days[days.length - 1]! + 0.1),
  });
}

describe('enganchar pronósticos de título libre', () => {
  const library = [
    { id: 'a', title: 'Invented Lantern', igdbId: 11, steamAppId: null },
    { id: 'b', title: 'Invented Kiln', igdbId: null, steamAppId: 22 },
    { id: 'c', title: 'Twin Title', igdbId: null, steamAppId: null },
    { id: 'd', title: 'Twin  title!', igdbId: null, steamAppId: null },
  ];
  it('por clave externa, luego por título exacto normalizado; lo ambiguo no', () => {
    assert.equal(matchCallGame({ externalId: 'igdb:11', gameTitle: 'Other name' }, library), 'a');
    assert.equal(matchCallGame({ externalId: 'steam:22', gameTitle: 'x' }, library), 'b');
    assert.equal(matchCallGame({ externalId: null, gameTitle: 'invented lantern' }, library), 'a');
    assert.equal(matchCallGame({ externalId: null, gameTitle: 'Twin Title' }, library), null);
    assert.equal(matchCallGame({ externalId: null, gameTitle: 'Invented' }, library), null);
  });

  it('cuando el juego aparece, se engancha y la regla corre desde la fecha del pronóstico', () => {
    const made = recordCall(fx.ctx, {
      title: 'Invented Lantern',
      stance: 'will_like',
      statement: 'You will finish it.',
    });
    assert.ok(made.ok);
    fx.wall.advance(DAY);
    const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
    play(gameId, 'completed', [2, 3, 4]);
    fx.wall.advance(10 * DAY);
    assert.deepEqual(applyCallChecks(fx.ctx), { attached: 1, merged: 0, resolved: 1 });
    const call = getCall(fx.ctx, made.call.id);
    assert.equal(call?.gameId, gameId);
    assert.equal(call?.resolution, 'right');
    assert.equal(call?.resolvedBy, 'rule');
    assert.equal(call?.resolutionText, 'You finished it in three evenings.');
  });
});

describe('aplicar la regla', () => {
  it('resuelve, y aplicarla otra vez no escribe nada', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const made = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'Your kind of game.',
    });
    assert.ok(made.ok);
    play(gameId, 'dropped', [1, 2]);
    fx.wall.advance(5 * DAY);
    assert.equal(applyCallChecks(fx.ctx).resolved, 1);
    assert.equal(getCall(fx.ctx, made.call.id)?.resolution, 'wrong');
    assert.equal(getCall(fx.ctx, made.call.id)?.resolutionText, 'You dropped it after 2h.');

    const changes: StoreChange[] = [];
    const off = fx.local.store.onChange((change) => changes.push(change));
    fx.wall.advance(DAY);
    assert.deepEqual(applyCallChecks(fx.ctx), { attached: 0, merged: 0, resolved: 0 });
    off();
    assert.deepEqual(changes, [], 'ni una escritura: nada que sincronizar');
  });

  it('lo resuelto a mano (modelo o persona) no lo pisa la regla', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const made = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'Your kind of game.',
    });
    assert.ok(made.ok);
    resolveCall(fx.ctx, made.call.id, { resolution: 'right', text: 'The player said so.' });
    play(gameId, 'dropped', [1]);
    fx.wall.advance(5 * DAY);
    applyCallChecks(fx.ctx);
    const call = getCall(fx.ctx, made.call.id);
    assert.equal(call?.resolution, 'right');
    assert.equal(call?.resolvedBy, 'model');
    assert.equal(call?.resolutionText, 'The player said so.');
  });

  it('al año sin jugarlo, abierto y fuera de la cuenta', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Shelf' });
    recordCall(fx.ctx, { gameId, stance: 'wont_like', statement: 'Not for you.' });
    fx.wall.advance(400 * DAY);
    applyCallChecks(fx.ctx);
    const view = notebookView(fx.ctx);
    assert.equal(view.calls[0]?.resolution, 'open');
    assert.equal(view.calls[0]?.notPlayedSince, true);
    assert.deepEqual(view.counts, { right: 0, wrong: 0, open: 0, notPlayedSince: 1 });
  });
});

describe('la pregunta después de un fallo', () => {
  it('va en el contexto del siguiente turno una sola vez', async () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const made = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'Your kind of game.',
    });
    assert.ok(made.ok);
    play(gameId, 'dropped', [1, 2]);
    fx.wall.advance(5 * DAY);

    const seen: TurnInput[] = [];
    const engine: CompanionEngine = {
      kind: 'api-key',
      runTurn: (input) => {
        seen.push(input);
        return Promise.resolve({
          text: 'Ok.',
          toolsUsed: [],
          notesUsed: [],
          usage: null,
          model: 'fake',
        });
      },
    };
    const events: TalkEvent[] = [];
    const talk = createTalkService({
      ctx: () => fx.ctx,
      settings: () => ({ ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'api-key' }),
      emit: (event) => events.push(event),
      apiKeyPresent: () => true,
      localClaude: async () => ({ state: 'missing' }),
      engines: { 'api-key': engine, 'local-claude': engine },
      prepareTurn: () => {
        applyCallChecks(fx.ctx);
        return pendingFollowUps(fx.ctx);
      },
      followedUp: (ids) => markFollowedUp(fx.ctx, ids, fx.ctx.now()),
    });

    const first = talk.startTurn({ conversationId: null, text: 'Hi' });
    assert.ok(first.ok);
    await talk.idle(first.conversationId);
    assert.deepEqual(
      seen[0]?.followUps?.map((f) => f.gameTitle),
      ['Invented Kiln'],
    );
    const context = turnContext({ today: '2026-01-15', game: null, followUps: seen[0]?.followUps });
    assert.match(
      context,
      /"Invented Kiln": you said "Your kind of game\." — You dropped it after 2h\./,
    );
    assert.match(context, /ask what you missed \(without spoilers\)/);
    assert.ok(getCall(fx.ctx, made.call.id)?.followedUpAt, 'marcado como hablado');

    const second = talk.startTurn({ conversationId: first.conversationId, text: 'Again' });
    assert.ok(second.ok);
    await talk.idle(first.conversationId);
    assert.deepEqual(seen[1]?.followUps, [], 'no se vuelve a preguntar');
    assert.equal(
      turnContext({ today: '2026-01-15', game: null, followUps: [] }),
      `Today is 2026-01-15.\n${LANGUAGE_LINE}`,
    );
  });
});
