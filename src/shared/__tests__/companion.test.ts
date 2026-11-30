import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TALK_API_MODELS,
  TALK_LOCAL_MODELS,
  TALK_ENGINES,
  TALK_SETTINGS_DEFAULTS,
  TALK_TOOL_SOURCES_MAX,
  cleanSource,
  cleanSources,
  sanitizeTalkSettings,
} from '../companion';

describe('ajuste Talk', () => {
  it('de serie: apagado, el Claude de este PC, Opus 5.5 para la API y la web encendida', () => {
    assert.deepEqual(TALK_SETTINGS_DEFAULTS, {
      enabled: false,
      engine: 'local-claude',
      apiModel: 'claude-opus-5-5',
      localModel: 'default',
      webSearch: true,
      actions: true,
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
        webSearch: false,
        actions: false,
      }),
      {
        enabled: true,
        engine: 'api-key',
        apiModel: 'claude-sonnet-5-5',
        localModel: 'claude-fable-5-2',
        webSearch: false,
        actions: false,
      },
    );
    assert.deepEqual(
      sanitizeTalkSettings({
        enabled: 'yes',
        engine: 'other',
        apiModel: 'gpt',
        localModel: 'opus',
        webSearch: 'no',
        actions: 'off',
      }),
      TALK_SETTINGS_DEFAULTS,
      'nada distinto de true lo enciende; nada distinto de false apaga la web',
    );
    assert.deepEqual(sanitizeTalkSettings(null), TALK_SETTINGS_DEFAULTS);
  });
});

describe('fuentes de la web', () => {
  it('solo http/https, sin credenciales en la dirección, con título acotado', () => {
    assert.deepEqual(cleanSource('An invented page', 'https://www.example.com/a?b=1'), {
      title: 'An invented page',
      url: 'https://www.example.com/a?b=1',
    });
    assert.deepEqual(cleanSource('', 'http://www.example.org/'), {
      title: 'example.org',
      url: 'http://www.example.org/',
    });
    assert.equal(cleanSource('x', 'javascript:alert(1)'), null);
    assert.equal(cleanSource('x', 'file:///C:/secret.txt'), null);
    assert.equal(cleanSource('x', 'https://user:pw@example.com/'), null);
    assert.equal(cleanSource('x', 'not a url'), null);
    assert.equal(cleanSource('x', 42), null);
    const long = cleanSource('T'.repeat(500), 'https://example.com/');
    assert.ok(long && long.title.length <= 160 && long.title.endsWith('…'));
    assert.equal(cleanSource('two\nlines', 'https://example.com/')?.title, 'two lines');
  });

  it('sin repetir y con tope', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      title: `Page ${i}`,
      url: `https://example.com/${i % 8}`,
    }));
    const clean = cleanSources(many);
    assert.equal(clean.length, TALK_TOOL_SOURCES_MAX);
    assert.equal(new Set(clean.map((s) => s.url)).size, clean.length);
  });
});
