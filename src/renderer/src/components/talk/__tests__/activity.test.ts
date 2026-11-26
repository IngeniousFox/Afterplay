import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activityPhrase, modelName, presentTense } from '../words';

describe('lo que hace mientras piensa', () => {
  it('una sola frase: el paso en curso, en presente', () => {
    assert.equal(presentTense('Looked at Invented Kiln'), 'Looking at Invented Kiln');
    assert.equal(presentTense('Something else'), 'Something else');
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
