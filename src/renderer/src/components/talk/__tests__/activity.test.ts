import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { effectiveTalkEngine } from '../../../../../shared/companion';
import {
  WEB_SOURCES_SHOWN,
  activityPhrase,
  engineBadge,
  engineFallbackLine,
  engineLine,
  lookedAtLine,
  modelName,
  presentTense,
  webSourcesOf,
} from '../words';

describe('lo que hace mientras piensa', () => {
  it('una sola frase: el paso en curso, en presente', () => {
    assert.equal(presentTense('Looked at Invented Kiln'), 'Looking at Invented Kiln');
    assert.equal(presentTense('Something else'), 'Something else');
    // Las herramientas del compañero nuevo, también en presente mientras trabajan.
    for (const [summary, phrase] of [
      ['Searched the catalogue for "invented"', 'Searching the catalogue for "invented"…'],
      ['Looked up Invented Kiln in the catalogue', 'Looking up Invented Kiln in the catalogue…'],
      ['Checked the achievements of Invented Kiln', 'Checking the achievements of Invented Kiln…'],
      ['Checked what is coming up', 'Checking what is coming up…'],
      ['Looked at the series of Invented Kiln', 'Looking at the series of Invented Kiln…'],
      [
        'Checked your numbers from 2026-11-01 to 2026-11-30',
        'Checking your numbers from 2026-11-01 to 2026-11-30…',
      ],
      ['Showed you 3 games', 'Showing you 3 games…'],
    ] as const) {
      assert.equal(
        activityPhrase({ engine: 'api-key', modelKnown: true, lastTool: summary }),
        phrase,
      );
    }
    // name_game: el juego que no tienes, también en presente mientras lo apunta.
    assert.equal(
      activityPhrase({
        engine: 'api-key',
        modelKnown: true,
        lastTool: "Noted Invented Meridian as a game you don't have",
      }),
      "Noting Invented Meridian as a game you don't have…",
    );
    const base = { engine: 'api-key', modelKnown: true } as const;
    assert.equal(
      activityPhrase({ ...base, lastTool: 'Searched the library (on hold)' }),
      'Searching the library (on hold)…',
    );
    assert.equal(
      activityPhrase({ ...base, lastTool: 'Looked at Invented Kiln (failed)' }),
      'Looking at Invented Kiln…',
    );
    assert.equal(activityPhrase({ ...base, lastTool: 'Wrote a note' }), 'Writing a note…');
    assert.equal(activityPhrase({ ...base, lastTool: 'Rewrote a note' }), 'Writing a note…');
    assert.equal(
      activityPhrase({ ...base, lastTool: 'Recorded a call on Invented Kiln' }),
      'Writing down its call…',
    );
  });

  it('antes de cualquier paso: arrancando, llegando o pensando', () => {
    assert.equal(
      activityPhrase({ engine: 'local-claude', modelKnown: false, lastTool: null }),
      'Starting Claude Code on this PC…',
    );
    assert.equal(
      activityPhrase({ engine: 'api-key', modelKnown: false, lastTool: null }),
      'Reaching Claude…',
    );
    assert.equal(
      activityPhrase({ engine: 'local-claude', modelKnown: true, lastTool: null }),
      'Thinking…',
    );
    assert.equal(activityPhrase({ engine: null, modelKnown: false, lastTool: null }), 'Thinking…');
  });

  it('el nombre del modelo que contesta', () => {
    assert.equal(modelName('claude-opus-5-5'), 'Claude Opus 5.5');
    assert.equal(modelName('claude-other-1'), 'claude-other-1');
  });
});

describe('la web, en la frase de actividad y en «Looked at…»', () => {
  const base = { engine: 'api-key', modelKnown: true } as const;
  it('busca y lee en presente mientras lo hace', () => {
    assert.equal(
      activityPhrase({ ...base, lastTool: 'Searched the web for "Invented Lantern DLC"' }),
      'Searching the web for "Invented Lantern DLC"…',
    );
    assert.equal(activityPhrase({ ...base, lastTool: 'Read example.com' }), 'Reading example.com…');
  });

  it('lo que hizo, en la línea callada', () => {
    assert.equal(
      lookedAtLine([
        'Searched the library and the Plan for "lantern"',
        'Searched the web for "Invented Lantern DLC"',
        'Read example.com',
      ]),
      'Searched the library and the Plan for "lantern", searched the web for "Invented Lantern DLC" and read example.com.',
    );
  });
});

describe('las páginas de la web bajo la respuesta', () => {
  it('sin repetir, solo http/https, con su sitio y con tope', () => {
    const shown = webSourcesOf([
      { title: 'Invented guide', url: 'https://www.example.com/a' },
      { title: 'Again', url: 'https://www.example.com/a' },
      { title: 'Bad', url: 'javascript:alert(1)' },
      { title: '', url: 'http://example.org/b' },
      { title: 'Not a url', url: 'nope' },
    ]);
    assert.deepEqual(shown, [
      { title: 'Invented guide', url: 'https://www.example.com/a', site: 'example.com' },
      { title: 'example.org', url: 'http://example.org/b', site: 'example.org' },
    ]);
    const many = Array.from({ length: 20 }, (_, i) => ({
      title: `P${i}`,
      url: `https://e.com/${i}`,
    }));
    assert.equal(webSourcesOf(many).length, WEB_SOURCES_SHOWN);
  });
});

describe('REC-H12: el motor que contesta, aunque no sea el elegido', () => {
  it('Claude Code elegido pero no está, y la clave sí: la clave, y se dice', () => {
    assert.equal(effectiveTalkEngine('local-claude', true, { state: 'missing' }), 'api-key');
    assert.equal(
      effectiveTalkEngine('local-claude', true, { state: 'signed_out', version: '2.1.300' }),
      'api-key',
    );
    assert.match(engineFallbackLine('local-claude', 'api-key') ?? '', /uses your API key/);
  });

  it('la clave elegida sin clave, y Claude Code listo: Claude Code', () => {
    assert.equal(
      effectiveTalkEngine('api-key', false, { state: 'found', version: '2.1.300' }),
      'local-claude',
    );
  });

  it('si el elegido puede, o ninguno puede, o aún no se sabe: el elegido', () => {
    assert.equal(
      effectiveTalkEngine('local-claude', true, { state: 'found', version: '2.1.300' }),
      'local-claude',
    );
    assert.equal(effectiveTalkEngine('local-claude', false, { state: 'missing' }), 'local-claude');
    assert.equal(effectiveTalkEngine('local-claude', true, null), 'local-claude');
    assert.equal(engineFallbackLine('api-key', 'api-key'), null);
  });
});

describe('TLK-H19: qué Claude contesta ahora', () => {
  const base = {
    apiModel: 'claude-sonnet-5-5',
    localModel: 'default',
    webSearch: true,
    turn: null,
  } as const;

  it('una charla hecha con la API, abierta con el motor local: no mezcla su modelo', () => {
    const line = engineLine({
      ...base,
      engine: 'local-claude',
      conversation: { engine: 'api-key', model: 'claude-fable-5-2' },
    });
    assert.equal(
      line,
      'Runs on the Claude Code on this PC. It reads your library and its notes, and can search the web.',
    );
    assert.doesNotMatch(line, /Fable/);
  });

  it('el modelo de la charla vale con el mismo motor; si no, el del ajuste', () => {
    assert.match(
      engineLine({
        ...base,
        engine: 'api-key',
        conversation: { engine: 'api-key', model: 'claude-fable-5-2' },
      }),
      /^Claude Fable 5\.2, with your Anthropic API key\./,
    );
    assert.match(
      engineLine({ ...base, engine: 'api-key', conversation: null }),
      /^Claude Sonnet 5\.5, with your Anthropic API key\./,
    );
    assert.match(
      engineLine({ ...base, engine: 'local-claude', webSearch: false, conversation: null }),
      /nothing else\.$/,
    );
  });

  it('«In use» solo si puede contestar', () => {
    assert.equal(engineBadge(true), 'In use');
    assert.equal(engineBadge(false), 'Chosen, not ready yet');
  });
});
