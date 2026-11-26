import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TALK_API_MODELS,
  TALK_LOCAL_MODELS,
  TALK_ENGINES,
  TALK_SETTINGS_DEFAULTS,
  sanitizeTalkSettings,
} from '../companion';

describe('ajuste Talk', () => {
  it('de serie: apagado, el Claude de este PC y Opus 5.5 para la API', () => {
    assert.deepEqual(TALK_SETTINGS_DEFAULTS, {
      enabled: false,
      engine: 'local-claude',
      apiModel: 'claude-opus-5-5',
      localModel: 'default',
    });
    assert.deepEqual(sanitizeTalkSettings(undefined), TALK_SETTINGS_DEFAULTS);
    assert.deepEqual(sanitizeTalkSettings({}), TALK_SETTINGS_DEFAULTS);
  });

  it('solo los motores y modelos acordados', () => {
    assert.deepEqual([...TALK_ENGINES], ['local-claude', 'api-key']);
    assert.deepEqual(
      [...TALK_API_MODELS],
      ['claude-opus-5-5', 'claude-fable-5-2', 'claude-sonnet-5-5'],
    );
    // El motor local: «que elija Claude Code» (sin --model) y los mismos tres.
    assert.deepEqual([...TALK_LOCAL_MODELS], ['default', ...TALK_API_MODELS]);
  });

  it('conserva lo válido y devuelve a su valor de serie lo desconocido', () => {
    assert.deepEqual(
      sanitizeTalkSettings({
        enabled: true,
        engine: 'api-key',
        apiModel: 'claude-sonnet-5-5',
        localModel: 'claude-fable-5-2',
      }),
      {
        enabled: true,
        engine: 'api-key',
        apiModel: 'claude-sonnet-5-5',
        localModel: 'claude-fable-5-2',
      },
    );
    assert.deepEqual(
      sanitizeTalkSettings({
        enabled: 'yes',
        engine: 'other',
        apiModel: 'gpt',
        localModel: 'opus',
      }),
      TALK_SETTINGS_DEFAULTS,
      'nada distinto de true lo enciende',
    );
    assert.deepEqual(sanitizeTalkSettings(null), TALK_SETTINGS_DEFAULTS);
  });
});
