import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  TALK_SETTINGS_DEFAULTS,
  type TalkAction,
  type TalkConversationDetail,
  type TalkSettings,
} from '../../../shared/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { getGameById, getPlannedGames } from '../../db/v2/queries/library';
import { fixedCatalog, setCompanionCatalog } from '../catalog';
import { createScriptedEngine, type TalkScript } from '../engine/scriptedEngine';
import { createTalkService, type TalkService } from '../service';

// Las manos de Talk de punta a punta en el servicio, con el motor de guion
// (nada sale a la red ni a un modelo): una respuesta apunta, fija y anota; lo
// hecho se guarda con la respuesta; deshacer cada cosa la deshace y queda
// guardado como deshecho al volver a leer la charla; lo que se tocó después
// llega con su Undo apagado; una propuesta se acepta o se descarta; y con el
// ajuste apagado no pasa nada. Datos inventados.

let fx: QueryFixture;
let settings: TalkSettings;
let script: TalkScript;

beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 5, 15, 12));
  settings = { ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'api-key' };
  setCompanionCatalog(
    fixedCatalog({
      games: [
        {
          igdbId: 301,
          title: 'Invented Lighthouse',
          year: 2024,
          genres: ['Adventure'],
          platforms: [],
          summary: null,
          coverUrl: null,
          release: null,
          series: [],
          similar: [],
          developer: null,
          publisher: null,
          criticScore: null,
          userScore: null,
          timeToBeat: null,
        },
      ],
    }),
  );
});
afterEach(() => {
  setCompanionCatalog(null);
  fx.close();
});

function service(): TalkService {
  let turn = 0;
  const engine = createScriptedEngine(
    'api-key',
    () => fx.ctx,
    () => script,
    () => turn++,
  );
  return createTalkService({
    ctx: () => fx.ctx,
    settings: () => settings,
    emit: () => {},
    apiKeyPresent: () => true,
    localClaude: async () => ({ state: 'missing' }),
    engines: { 'api-key': engine, 'local-claude': engine },
  });
}

async function talk(talkService: TalkService, text: string): Promise<TalkConversationDetail> {
  const started = talkService.startTurn({ conversationId: null, text });
  assert.ok(started.ok);
  await talkService.idle(started.conversationId);
  const detail = talkService.getConversation(started.conversationId);
  assert.ok(detail && 'messages' in detail);
  return detail;
}

const actionsIn = (
  detail: TalkConversationDetail,
): { id: string; index: number; action: TalkAction }[] =>
  detail.messages.flatMap((message) =>
    (message.toolsUsed ?? []).flatMap((tool, index) =>
      tool.action ? [{ id: message.id, index, action: tool.action }] : [],
    ),
  );

describe('las manos en el servicio', () => {
  it('apunta, fija y anota; cada cosa se deshace y queda guardada como deshecha', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln', notes: 'Mine.' });
    const harbor = seedGame(fx.ctx, { title: 'Invented Harbor', planned: true });
    script = {
      turns: [
        [
          { tool: 'add_to_plan', input: { game: 'igdb:301' } },
          { tool: 'pin_up_next', input: { gameId: harbor, pinned: true } },
          { tool: 'add_game_note', input: { gameId: kiln, text: 'At the second bridge.' } },
          { text: 'Done: added, pinned and noted.' },
        ],
      ],
    };
    const talkService = service();
    const detail = await talk(talkService, 'Add it, pin Harbor and note where I am in Kiln');
    const actions = actionsIn(detail);
    assert.deepEqual(
      actions.map((entry) => [entry.action.kind, entry.action.state, entry.action.undoBlocked]),
      [
        ['add_to_plan', 'done', null],
        ['pin', 'done', null],
        ['note', 'done', null],
      ],
    );
    const added = actions[0]!.action.gameId;
    assert.ok(getPlannedGames(fx.ctx).some((game) => game.id === added));

    for (const { id, index } of actions) {
      const undone = talkService.undoAction(id, index);
      assert.ok(undone.ok, JSON.stringify(undone));
      assert.equal(undone.action.state, 'undone');
    }
    assert.equal(getGameById(fx.ctx, added), null);
    assert.equal(getPlannedGames(fx.ctx).find((g) => g.id === harbor)?.planPinnedAt, null);
    assert.equal(getGameById(fx.ctx, kiln)?.notes, 'Mine.');

    // Al volver a leer la charla, sigue deshecho; deshacer otra vez no hace nada.
    const again = talkService.getConversation(detail.conversation.id);
    assert.ok(again && 'messages' in again);
    assert.deepEqual(
      actionsIn(again).map((entry) => entry.action.state),
      ['undone', 'undone', 'undone'],
    );
    assert.equal(talkService.undoAction(actions[1]!.id, actions[1]!.index).ok, false);
  });

  it('lo que se tocó después llega con su Undo apagado y su porqué', async () => {
    script = {
      turns: [[{ tool: 'add_to_plan', input: { game: 'igdb:301' } }, { text: 'Added.' }]],
    };
    const talkService = service();
    const detail = await talk(talkService, 'Add it');
    const [entry] = actionsIn(detail);
    seedSession(fx.ctx, {
      playthroughId: seedPlaythrough(fx.ctx, { gameId: entry!.action.gameId }),
    });
    const reread = talkService.getConversation(detail.conversation.id);
    assert.ok(reread && 'messages' in reread);
    assert.match(actionsIn(reread)[0]!.action.undoBlocked ?? '', /sessions/);
    const refused = talkService.undoAction(entry!.id, entry!.index);
    assert.equal(refused.ok, false);
    assert.ok(getGameById(fx.ctx, entry!.action.gameId));
  });

  it('una propuesta: aceptada guarda lo que creó y se deshace; descartada no cambia nada', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln' });
    script = {
      turns: [
        [
          { tool: 'propose_status', input: { gameId: kiln, status: 'beaten' } },
          { text: 'Want to mark it as beaten?' },
        ],
      ],
    };
    const talkService = service();
    const detail = await talk(talkService, 'I finished Kiln');
    const [entry] = actionsIn(detail);
    assert.equal(entry!.action.state, 'proposed');
    assert.equal(getGameById(fx.ctx, kiln)?.stateHistory.length, 0, 'proponer no cambia nada');

    const declined = talkService.settleProposal(entry!.id, entry!.index, { outcome: 'declined' });
    assert.ok(declined.ok);
    assert.equal(declined.action.state, 'declined');
    assert.equal(
      talkService.settleProposal(entry!.id, entry!.index, { outcome: 'accepted' }).ok,
      false,
      'ya contestada',
    );
  });

  it('con el ajuste apagado, las manos no existen y nada cambia', async () => {
    settings = { ...settings, actions: false };
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln' });
    script = {
      turns: [
        [
          { tool: 'add_game_note', input: { gameId: kiln, text: 'Nope.' } },
          { tool: 'add_to_plan', input: { game: 'igdb:301' } },
          { text: 'I cannot change things here.' },
        ],
      ],
    };
    const detail = await talk(service(), 'Note it and add it');
    assert.deepEqual(actionsIn(detail), []);
    assert.equal(getGameById(fx.ctx, kiln)?.notes, null);
    assert.equal(getPlannedGames(fx.ctx).length, 0);
  });

  it('TLK-H7: Stop después de que Talk hiciera algo: lo hecho queda con su tarjeta y su Undo', async () => {
    script = {
      turns: [[{ tool: 'add_to_plan', input: { game: 'igdb:301' } }, { hang: true }]],
    };
    const talkService = service();
    const started = talkService.startTurn({ conversationId: null, text: 'Add it and explain' });
    assert.ok(started.ok);
    while (getPlannedGames(fx.ctx).length === 0) await new Promise((r) => setTimeout(r, 1));
    assert.equal(talkService.cancel(started.conversationId), true);
    await talkService.idle(started.conversationId);
    const detail = talkService.getConversation(started.conversationId);
    assert.ok(detail && 'messages' in detail);
    const [entry] = actionsIn(detail);
    assert.equal(entry?.action.kind, 'add_to_plan');
    assert.equal(entry?.action.state, 'done');
    assert.equal(entry?.action.undoBlocked, null);
    assert.equal(detail.messages.at(-1)?.endedAs, 'stopped');
    const undone = talkService.undoAction(entry!.id, entry!.index);
    assert.ok(undone.ok);
    assert.equal(getPlannedGames(fx.ctx).length, 0);
  });

  it('TLK-H7: un fallo después de que Talk hiciera algo, igual', async () => {
    const harbor = seedGame(fx.ctx, { title: 'Invented Harbor', planned: true });
    script = {
      turns: [
        [{ tool: 'pin_up_next', input: { gameId: harbor, pinned: true } }, { error: 'network' }],
      ],
    };
    const detail = await talk(service(), 'Pin Harbor');
    const [entry] = actionsIn(detail);
    assert.equal(entry?.action.kind, 'pin');
    assert.equal(detail.messages.at(-1)?.endedAs, 'failed');
  });

  it('TLK-H6: «Try again» de una pregunta sin respuesta no la guarda dos veces', async () => {
    script = { turns: [[{ error: 'network' }], [{ text: 'Hi there.' }]] };
    const talkService = service();
    const first = await talk(talkService, 'Hello');
    assert.deepEqual(
      first.messages.map((m) => [m.role, m.text]),
      [['user', 'Hello']],
    );
    const again = talkService.startTurn({
      conversationId: first.conversation.id,
      text: 'Hello',
      retry: true,
    });
    assert.ok(again.ok);
    await talkService.idle(first.conversation.id);
    const after = talkService.getConversation(first.conversation.id);
    assert.ok(after && 'messages' in after);
    assert.deepEqual(
      after.messages.map((m) => [m.role, m.text]),
      [
        ['user', 'Hello'],
        ['assistant', 'Hi there.'],
      ],
    );
    // Sin «retry» (o con otro texto), es otro mensaje.
    const other = talkService.startTurn({
      conversationId: first.conversation.id,
      text: 'Hi there.',
      retry: true,
    });
    assert.ok(other.ok);
    await talkService.idle(first.conversation.id);
    const third = talkService.getConversation(first.conversation.id);
    assert.ok(third && 'messages' in third);
    assert.equal(third.messages.filter((m) => m.role === 'user').length, 2);
  });

  it('con Talk apagado no se deshace nada', () => {
    settings = { ...settings, enabled: false };
    const result = service().undoAction('m', 0);
    assert.deepEqual(result.ok, false);
    assert.equal(!result.ok && result.reason, 'talk_off');
  });
});
