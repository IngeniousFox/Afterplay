// QUÉ BLINDA (REC-H12, TLK-H19): Talk contesta con el motor que puede. Un
// perfil nuevo trae «Claude Code» elegido; si no está en este PC y la clave de
// la API sí, el turno va por la clave, la conversación lo apunta y el estado
// lo dice (`engineInUse`) para que Settings explique por qué. Motores falsos:
// nada sale a la red. Datos inventados.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { TALK_SETTINGS_DEFAULTS, type LocalClaudeState } from '../../../shared/companion';
import { getConversation } from '../../db/v2/queries/companion';
import { openQueryDb, type QueryFixture } from '../../db/v2/queries/common/__tests__/fixtures';
import type { CompanionEngine } from '../engine/types';
import { createTalkService, type TalkService } from '../service';

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const fakeEngine = (kind: 'api-key' | 'local-claude', ran: string[]): CompanionEngine =>
  ({
    kind,
    runTurn: async () => {
      ran.push(kind);
      return { text: 'Hi', toolsUsed: [], notesUsed: [], usage: null, model: 'fake' };
    },
  }) as unknown as CompanionEngine;

const serviceWith = (local: LocalClaudeState, apiKey: boolean, ran: string[]): TalkService =>
  createTalkService({
    ctx: () => fx.ctx,
    settings: () => ({ ...TALK_SETTINGS_DEFAULTS, enabled: true }),
    emit: () => undefined,
    apiKeyPresent: () => apiKey,
    localClaude: async () => local,
    engines: {
      'api-key': fakeEngine('api-key', ran),
      'local-claude': fakeEngine('local-claude', ran),
    },
  });

describe('el motor que contesta', () => {
  it('de serie Claude Code; sin él y con clave, contesta la clave y se dice', async () => {
    const ran: string[] = [];
    const talk = serviceWith({ state: 'missing' }, true, ran);
    const status = await talk.status();
    assert.equal(status.engine, 'local-claude', 'lo elegido no cambia');
    assert.equal(status.engineInUse, 'api-key');
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    assert.deepEqual(ran, ['api-key']);
    assert.equal(getConversation(fx.ctx, started.conversationId)?.conversation.engine, 'api-key');
  });

  it('con Claude Code listo, el elegido', async () => {
    const ran: string[] = [];
    const talk = serviceWith({ state: 'found', version: '2.1.300' }, true, ran);
    assert.equal((await talk.status()).engineInUse, 'local-claude');
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    assert.deepEqual(ran, ['local-claude']);
  });
});
