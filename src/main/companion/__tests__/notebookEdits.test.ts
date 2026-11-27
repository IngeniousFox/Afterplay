import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addNote, recordCall, resolveCall } from '../../db/v2/queries/companion';
import {
  openQueryDb,
  seedGame,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import {
  latestCallForGame,
  notebookView,
  userAddNote,
  userConfirmNote,
  userRemoveNote,
  userResolveCall,
  userRewriteNote,
} from '../notebookEdits';
import { applyCallChecks } from '../callChecks';

// Lo que la persona hace a mano en el cuaderno: su origen es «tú» y una
// reescritura guarda lo que decía. Datos inventados.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

describe('el cuaderno a mano', () => {
  it('una nota escrita por la persona lleva su origen y se limpia', () => {
    const note = userAddNote(fx.ctx, { section: 'where_you_are', text: '  Plays   on Sundays. ' });
    assert.equal(note?.text, 'Plays on Sundays.');
    assert.equal(note?.originKind, 'user');
    assert.equal(userAddNote(fx.ctx, { section: 'where_you_are', text: '   ' }), null);
    assert.equal(userAddNote(fx.ctx, { section: 'where_you_are', text: 'x'.repeat(281) }), null);
  });

  it('reescribir una nota del compañero la pasa a «tú» y guarda lo que decía', () => {
    const original = addNote(fx.ctx, {
      text: 'Hates long intros.',
      section: 'wears_you_out',
      originKind: 'talk',
    });
    fx.wall.advance(60_000);
    const rewritten = userRewriteNote(
      fx.ctx,
      original.id,
      'Long intros are fine if they are pretty.',
    );
    assert.equal(rewritten?.originKind, 'user');
    assert.equal(rewritten?.previousText, 'Hates long intros.');
    assert.ok(rewritten?.replacedAt);
    assert.equal(userRewriteNote(fx.ctx, 'missing', 'x'), null);
  });

  it('confirmar y arrancar', () => {
    const note = addNote(fx.ctx, { text: 'x', section: 'pulls_you_in', originKind: 'sessions' });
    assert.ok(userConfirmNote(fx.ctx, note.id)?.confirmedAt);
    assert.equal(userRemoveNote(fx.ctx, note.id), true);
    assert.equal(notebookView(fx.ctx).notes.length, 0);
  });

  it('la vista cuenta los pronósticos y da el último de un juego', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const first = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will like it.',
    });
    assert.ok(first.ok);
    resolveCall(fx.ctx, first.call.id, { resolution: 'right' });
    fx.wall.advance(60_000);
    recordCall(fx.ctx, { gameId, stance: 'unsure', statement: 'Not sure about the sequel.' });
    recordCall(fx.ctx, { title: 'Invented Other', stance: 'wont_like', statement: 'Too slow.' });
    const view = notebookView(fx.ctx);
    assert.deepEqual(view.counts, { right: 1, wrong: 0, open: 2, notPlayedSince: 0 });
    assert.equal(view.calls.length, 3);
    assert.equal(latestCallForGame(fx.ctx, gameId)?.statement, 'Not sure about the sequel.');
    assert.equal(latestCallForGame(fx.ctx, 'missing'), null);
  });

  it('la persona da por bueno o por malo un pronóstico abierto, y la regla no lo toca', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const open = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will like it.',
    });
    const other = recordCall(fx.ctx, {
      title: 'Invented Other',
      stance: 'wont_like',
      statement: 'Too slow.',
    });
    assert.ok(open.ok && other.ok);
    fx.wall.advance(60_000);
    const right = userResolveCall(fx.ctx, open.call.id, 'right');
    assert.equal(right?.resolution, 'right');
    assert.equal(right?.resolvedBy, 'user');
    assert.equal(right?.resolutionText, null);
    assert.equal(right?.resolvedAt?.getTime(), fx.ctx.now().getTime());
    assert.equal(userResolveCall(fx.ctx, other.call.id, 'wrong')?.resolution, 'wrong');
    // Ya resuelto, o que no existe: no cambia.
    assert.equal(userResolveCall(fx.ctx, open.call.id, 'wrong'), null);
    assert.equal(userResolveCall(fx.ctx, 'missing', 'right'), null);
    // La regla de lo jugado deja en paz lo que decidió la persona.
    applyCallChecks(fx.ctx);
    const view = notebookView(fx.ctx);
    assert.equal(view.calls.find((call) => call.id === open.call.id)?.resolution, 'right');
    assert.equal(view.calls.find((call) => call.id === open.call.id)?.resolvedBy, 'user');
    assert.deepEqual(view.counts, { right: 1, wrong: 1, open: 0, notPlayedSince: 0 });
  });
});
