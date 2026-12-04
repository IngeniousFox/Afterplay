import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addNote, getCall, recordCall, resolveCall } from '../../db/v2/queries/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import {
  latestCallForGame,
  notebookView,
  userAddNote,
  userConfirmNote,
  userRemoveCall,
  userRemoveNote,
  userResolveCall,
  userRewriteNote,
} from '../notebookEdits';
import { applyCallChecks } from '../callChecks';

// Lo que la persona hace a mano en el cuaderno: su origen es «tú» y una
// reescritura guarda lo que decía. Datos inventados.

const DAY = 24 * 60 * 60 * 1000;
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
    // Que no existe: null.
    assert.equal(userResolveCall(fx.ctx, 'missing', 'right'), null);
    assert.equal(userResolveCall(fx.ctx, 'missing', 'open'), null);
    // La regla de lo jugado deja en paz lo que decidió la persona.
    applyCallChecks(fx.ctx);
    const view = notebookView(fx.ctx);
    assert.equal(view.calls.find((call) => call.id === open.call.id)?.resolution, 'right');
    assert.equal(view.calls.find((call) => call.id === open.call.id)?.resolvedBy, 'user');
    assert.deepEqual(view.counts, { right: 1, wrong: 1, open: 0, notPlayedSince: 0 });
  });

  it('la persona cambia su veredicto: de bueno a malo, con la fecha nueva', () => {
    const made = recordCall(fx.ctx, {
      title: 'Invented Kiln',
      stance: 'will_like',
      statement: 'You will like it.',
    });
    assert.ok(made.ok);
    userResolveCall(fx.ctx, made.call.id, 'right');
    fx.wall.advance(86_400_000);
    const wrong = userResolveCall(fx.ctx, made.call.id, 'wrong');
    assert.equal(wrong?.resolution, 'wrong');
    assert.equal(wrong?.resolvedBy, 'user');
    assert.equal(wrong?.resolvedAt?.getTime(), fx.ctx.now().getTime());
    assert.deepEqual(notebookView(fx.ctx).counts, {
      right: 0,
      wrong: 1,
      open: 0,
      notPlayedSince: 0,
    });
    // Repetir su propio veredicto no escribe nada: la fecha no se mueve.
    const at = wrong?.resolvedAt?.getTime();
    fx.wall.advance(60_000);
    assert.equal(userResolveCall(fx.ctx, made.call.id, 'wrong')?.resolvedAt?.getTime(), at);
  });

  it('la persona cambia lo que resolvió la regla, la regla ya no lo toca, y al retirarlo vuelve', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const made = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will like it.',
    });
    assert.ok(made.ok);
    // Lo juega una tarde y lo deja: la regla dice que falló.
    const pt = seedPlaythrough(fx.ctx, { gameId });
    const at = (days: number): Date => new Date(fx.ctx.now().getTime() + days * DAY);
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: at(1) });
    seedSession(fx.ctx, {
      playthroughId: pt,
      startedAt: at(1),
      endedAt: new Date(at(1).getTime() + 3_600_000),
    });
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'dropped', occurredAt: at(1.1) });
    fx.wall.advance(5 * DAY);
    applyCallChecks(fx.ctx);
    assert.equal(getCall(fx.ctx, made.call.id)?.resolvedBy, 'rule');
    assert.equal(getCall(fx.ctx, made.call.id)?.resolution, 'wrong');

    // Lo que resolvió otro se cambia, pero no se retira.
    assert.equal(userResolveCall(fx.ctx, made.call.id, 'open'), null);
    const right = userResolveCall(fx.ctx, made.call.id, 'right');
    assert.equal(right?.resolution, 'right');
    assert.equal(right?.resolvedBy, 'user');
    assert.equal(right?.resolutionText, null);
    fx.wall.advance(DAY);
    applyCallChecks(fx.ctx);
    assert.equal(getCall(fx.ctx, made.call.id)?.resolution, 'right');
    assert.equal(getCall(fx.ctx, made.call.id)?.resolvedBy, 'user');

    // Retirado, vuelve a ser uno abierto cualquiera: la regla lo resuelve otra vez.
    assert.equal(userResolveCall(fx.ctx, made.call.id, 'open')?.resolution, 'open');
    applyCallChecks(fx.ctx);
    assert.equal(getCall(fx.ctx, made.call.id)?.resolution, 'wrong');
    assert.equal(getCall(fx.ctx, made.call.id)?.resolvedBy, 'rule');
  });

  it('la persona cambia lo que resolvió el modelo, pero no lo retira', () => {
    const made = recordCall(fx.ctx, {
      title: 'Invented Other',
      stance: 'unsure',
      statement: 'Hm.',
    });
    assert.ok(made.ok);
    resolveCall(fx.ctx, made.call.id, { resolution: 'right', text: 'They told me.' });
    assert.equal(userResolveCall(fx.ctx, made.call.id, 'open'), null);
    const wrong = userResolveCall(fx.ctx, made.call.id, 'wrong');
    assert.equal(wrong?.resolution, 'wrong');
    assert.equal(wrong?.resolvedBy, 'user');
    assert.equal(wrong?.resolutionText, null);
  });

  it('la persona retira su veredicto y vuelve a ser un pronóstico abierto cualquiera', () => {
    const made = recordCall(fx.ctx, {
      title: 'Invented Kiln',
      stance: 'wont_like',
      statement: 'Too slow for you.',
    });
    assert.ok(made.ok);
    userResolveCall(fx.ctx, made.call.id, 'wrong');
    const reopened = userResolveCall(fx.ctx, made.call.id, 'open');
    assert.equal(reopened?.resolution, 'open');
    assert.equal(reopened?.resolvedBy, null);
    assert.equal(reopened?.resolvedAt, null);
    assert.equal(reopened?.resolutionText, null);
    assert.deepEqual(notebookView(fx.ctx).counts, {
      right: 0,
      wrong: 0,
      open: 1,
      notPlayedSince: 0,
    });
    // Ya abierto: no hay nada que retirar.
    assert.equal(userResolveCall(fx.ctx, made.call.id, 'open'), null);
  });
  it('la persona borra un pronóstico: sale de la vista, de las cuentas y de la ficha', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const right = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will like it.',
    });
    assert.ok(right.ok);
    resolveCall(fx.ctx, right.call.id, { resolution: 'right' });
    fx.wall.advance(60_000);
    const open = recordCall(fx.ctx, { gameId, stance: 'unsure', statement: 'Not sure about it.' });
    assert.ok(open.ok);

    assert.equal(userRemoveCall(fx.ctx, open.call.id), true);
    assert.equal(getCall(fx.ctx, open.call.id), null);
    // El de antes vuelve a ser el último del juego.
    assert.equal(latestCallForGame(fx.ctx, gameId)?.id, right.call.id);

    assert.equal(userRemoveCall(fx.ctx, right.call.id), true);
    const view = notebookView(fx.ctx);
    assert.equal(view.calls.length, 0);
    assert.deepEqual(view.counts, { right: 0, wrong: 0, open: 0, notPlayedSince: 0 });
    assert.equal(latestCallForGame(fx.ctx, gameId), null);

    // Ya borrado, o que no existe: false.
    assert.equal(userRemoveCall(fx.ctx, right.call.id), false);
    assert.equal(userRemoveCall(fx.ctx, 'missing'), false);
    // Ni se resuelve ya.
    assert.equal(userResolveCall(fx.ctx, open.call.id, 'right'), null);
  });

  it('borrado el abierto de un juego, un pronóstico nuevo sobre él nace aparte', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const first = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will like it.',
    });
    assert.ok(first.ok);
    userRemoveCall(fx.ctx, first.call.id);
    const again = recordCall(fx.ctx, { gameId, stance: 'will_like', statement: 'Said again.' });
    assert.ok(again.ok);
    assert.notEqual(again.call.id, first.call.id);
    assert.equal(getCall(fx.ctx, first.call.id), null);
    assert.equal(notebookView(fx.ctx).calls.length, 1);
  });
});
