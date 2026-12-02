// QUÉ BLINDA: las reglas puras de entrada del modo TV.
//  · TV-H1: la leyenda de teclado nunca anuncia una letra donde las letras
//    escriben, y el menú Start tiene una tecla que no escribe (Tab) que el
//    espejo de teclado de verdad escucha.
//  · TV-H13: un mando sin mapping estándar se cuenta una vez, no se calla.
//  · TV-H12: los avisos de TV se escalan a la letra de la tele y salen bajo la
//    cabecera (lejos del pie).
//  · TV-H17: con los sonidos apagados, la música va a cero.
//  · TV-H6: una fila más alta que su panel se lee desplazando antes de soltar
//    el foco, y al enfocarla se ve su principio.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nearestScrollTop, tallScrollTarget } from '../focusScroll';
import {
  BUTTON_KEYS,
  createTvKeyReader,
  KEYBOARD_ACTIONS,
  keyboardActionFor,
  keyboardGlyphs,
  TYPING_PAUSE_MS,
  type TvKeyDecision,
  type TvKeyLike,
} from '../legendKeys';
import { beginTvSearchHandoff, feedTvSearchHandoff, takeTvSearchHandoff } from '../tvSearchHandoff';
import { splitPads, UNSUPPORTED_PAD_MESSAGE } from '../padMapping';
import { ambienceLevelFor, sfxAudible } from '../sound';
import { TOAST_TITLE_PX, tvBaseFontPx, tvToastLayout } from '../tvToastLayout';

describe('tv/legendKeys (TV-H1)', () => {
  it('advertises M for the Start menu where letters do not type', () => {
    const glyphs = keyboardGlyphs(false);
    assert.equal(glyphs.start, 'M');
    assert.equal(glyphs.lbrb, 'Q·E');
    assert.deepEqual(keyboardActionFor('KeyM', 'm'), { type: 'button', button: 'start' });
  });

  it('never advertises a letter while letters type, and shows Tab for the menu', () => {
    const glyphs = keyboardGlyphs(true);
    assert.equal(glyphs.start, 'Tab');
    for (const action of ['x', 'y', 'lb', 'rb', 'lbrb'] as const) {
      assert.equal(glyphs[action], null, `${action} is a letter and must not be advertised`);
    }
    for (const glyph of Object.values(glyphs)) {
      if (glyph === null) continue;
      assert.doesNotMatch(glyph, /(^|·)[A-Z](·|$)/, `${glyph} would type`);
    }
    assert.equal(glyphs.a, 'Enter');
    assert.equal(glyphs.b, 'Esc');
  });

  it('maps Tab to Start in the keyboard mirror (the key the legend promises)', () => {
    assert.deepEqual(keyboardActionFor('Tab', 'Tab'), { type: 'button', button: 'start' });
    // Lo que sigue funcionando igual.
    assert.deepEqual(keyboardActionFor('ArrowDown', 'ArrowDown'), { type: 'move', dir: 'down' });
    assert.deepEqual(keyboardActionFor('NumpadEnter', 'Enter'), { type: 'button', button: 'a' });
    assert.equal(keyboardActionFor('KeyZ', 'z'), undefined);
  });

  it('every single-key glyph the legend shows has a key in the mirror', () => {
    const byGlyph: Record<string, string> = {
      Enter: 'Enter',
      Esc: 'Escape',
      X: 'KeyX',
      F: 'KeyF',
      Q: 'KeyQ',
      E: 'KeyE',
      PgUp: 'PageUp',
      PgDn: 'PageDown',
      Home: 'Home',
      M: 'KeyM',
      Tab: 'Tab',
    };
    for (const typing of [false, true]) {
      for (const glyph of Object.values(keyboardGlyphs(typing))) {
        if (glyph === null || glyph.includes('·')) continue;
        const code = byGlyph[glyph];
        assert.ok(code, `no key known for glyph ${glyph}`);
        assert.ok(KEYBOARD_ACTIONS[code], `the mirror does not listen to ${code}`);
      }
    }
  });
});

describe('tv/legendKeys — teclear no es pulsar (V19-6)', () => {
  const key = (code: string, value: string, extra: Partial<TvKeyLike> = {}): TvKeyLike => ({
    code,
    key: value,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...extra,
  });
  const codeOf = (char: string): string => {
    if (char === ' ') return 'Space';
    if (/^[a-z]$/i.test(char)) return `Key${char.toUpperCase()}`;
    if (/^\d$/.test(char)) return `Digit${char}`;
    return 'Slash';
  };
  const typeSentence = (
    read: (event: TvKeyLike) => TvKeyDecision,
    sentence: string,
    tick: () => void,
  ): TvKeyDecision[] =>
    [...sentence].map((char) => {
      tick();
      return read(
        key(codeOf(char), char, { shiftKey: char !== char.toLowerCase() && char !== ' ' }),
      );
    });

  it('no plain letter confirms, goes back or changes anything', () => {
    for (const [code, action] of Object.entries(KEYBOARD_ACTIONS)) {
      if (!/^Key[A-Z]$/.test(code) || action.type !== 'button') continue;
      assert.notEqual(action.button, 'a', `${code} must not confirm`);
      assert.notEqual(action.button, 'b', `${code} must not go back`);
    }
    // Confirmar y volver tienen sus teclas que no escriben.
    assert.deepEqual(BUTTON_KEYS.a, ['Enter', 'Space']);
    assert.deepEqual(BUTTON_KEYS.b, ['Escape', 'Backspace']);
    assert.equal(keyboardActionFor('KeyA', 'a'), undefined, 'A is a letter, not the A button');
  });

  it('the legend comes from the same table as the mirror', () => {
    const glyphs = keyboardGlyphs(false);
    assert.equal(glyphs.a, 'Enter');
    assert.equal(glyphs.b, 'Esc');
    assert.equal(glyphs.x, 'X');
    assert.equal(glyphs.y, 'F');
    assert.equal(glyphs.lbrb, 'Q·E');
    assert.equal(glyphs.ltrt, 'PgUp·PgDn');
    assert.equal(glyphs.start, 'M');
  });

  it('a typed sentence confirms nothing: its spaces, letters and Enter are text', () => {
    let clock = 0;
    const read = createTvKeyReader(() => clock);
    const decisions = typeSentence(read, 'Which game did I play most this week?', () => {
      clock += 120;
    });
    assert.ok(
      decisions.every((decision) => decision.kind === 'swallow'),
      JSON.stringify(decisions.filter((decision) => decision.kind !== 'swallow')),
    );
    clock += 120;
    assert.deepEqual(read(key('Enter', 'Enter')), { kind: 'swallow' }, 'Enter ends the text');
    // Tras una pausa, todo vuelve a ser botón.
    clock += TYPING_PAUSE_MS + 1;
    assert.deepEqual(read(key('Space', ' ')), {
      kind: 'action',
      action: { type: 'button', button: 'a' },
    });
  });

  it('a sentence that starts with a shortcut letter fires at most that harmless key', () => {
    let clock = 0;
    const read = createTvKeyReader(() => clock);
    const decisions = typeSentence(read, 'xa a a a', () => {
      clock += 150;
    });
    const fired = decisions.filter((decision) => decision.kind === 'action');
    assert.deepEqual(fired, [{ kind: 'action', action: { type: 'button', button: 'x' } }]);
  });

  it('shortcut letters alone still work, and repeat quickly', () => {
    let clock = 0;
    const read = createTvKeyReader(() => clock);
    for (let index = 0; index < 3; index++) {
      clock += 100;
      assert.deepEqual(read(key('KeyQ', 'q')), {
        kind: 'action',
        action: { type: 'button', button: 'lb' },
      });
    }
    clock += 100;
    assert.deepEqual(read(key('Space', ' ')), {
      kind: 'action',
      action: { type: 'button', button: 'a' },
    });
  });

  it('a held key confirms once: OS auto-repeat is swallowed for buttons, kept for moves', () => {
    const read = createTvKeyReader(() => 0);
    assert.deepEqual(read(key('Enter', 'Enter')).kind, 'action');
    assert.deepEqual(read(key('Enter', 'Enter', { repeat: true })), { kind: 'swallow' });
    assert.deepEqual(read(key('Space', ' ', { repeat: true })), { kind: 'swallow' });
    assert.deepEqual(read(key('ArrowDown', 'ArrowDown', { repeat: true })), {
      kind: 'action',
      action: { type: 'move', dir: 'down', repeat: true },
    });
  });

  it('Ctrl K is the TV search; other modifier chords and text fields are not shortcuts', () => {
    let clock = 0;
    const read = createTvKeyReader(() => clock);
    assert.deepEqual(read(key('KeyF', 'f', { ctrlKey: true })), { kind: 'ignore' });
    assert.deepEqual(read(key('Enter', 'Enter', { altKey: true })), { kind: 'ignore' });
    assert.deepEqual(read(key('KeyK', 'k', { ctrlKey: true })), { kind: 'search' });
    clock += 100;
    assert.deepEqual(read(key('Space', ' ')), { kind: 'swallow' }, 'what follows is text');
    clock += TYPING_PAUSE_MS + 1;
    assert.deepEqual(read(key('KeyX', 'x', { editable: true })), { kind: 'ignore' });
    assert.deepEqual(read(key('Space', ' ', { editable: true })), { kind: 'ignore' });
    assert.deepEqual(read(key('Escape', 'Escape', { editable: true })), {
      kind: 'action',
      action: { type: 'button', button: 'b' },
    });
  });

  it('what is typed after Ctrl K reaches the Library search once', () => {
    beginTvSearchHandoff(0);
    assert.equal(feedTvSearchHandoff('h', 10), true);
    assert.equal(feedTvSearchHandoff('ix', 20), false, 'only single characters');
    assert.equal(feedTvSearchHandoff('o', 30), true);
    assert.equal(feedTvSearchHandoff('Backspace', 40), true);
    assert.equal(feedTvSearchHandoff('i', 50), true);
    assert.equal(takeTvSearchHandoff(60), 'hi');
    assert.equal(takeTvSearchHandoff(70), null, 'taken once');
    assert.equal(feedTvSearchHandoff('z', 80), false, 'closed after it is taken');
    beginTvSearchHandoff(0);
    assert.equal(takeTvSearchHandoff(60_000), null, 'expires when nobody takes it');
  });
});

describe('tv/padMapping (TV-H13)', () => {
  const pad = (
    id: string,
    mapping: string,
    connected = true,
  ): { id: string; mapping: string; connected: boolean } => ({ id, mapping, connected });

  it('reads standard pads and reports each unsupported one once', () => {
    const seen = new Set<string>();
    const first = splitPads(
      [pad('xbox', 'standard'), pad('odd', ''), null, pad('gone', '', false)],
      seen,
    );
    assert.deepEqual(
      first.standard.map((entry) => entry.id),
      ['xbox'],
    );
    assert.deepEqual(first.newlyUnsupported, ['odd']);
    const second = splitPads([pad('xbox', 'standard'), pad('odd', '')], seen);
    assert.deepEqual(second.newlyUnsupported, []);
    const third = splitPads([pad('odd', ''), pad('odd-2', 'vendor')], seen);
    assert.deepEqual(third.newlyUnsupported, ['odd-2']);
  });

  it('says what works instead', () => {
    assert.match(UNSUPPORTED_PAD_MESSAGE, /isn't recognised/);
    assert.match(UNSUPPORTED_PAD_MESSAGE, /arrows to move, Enter to select, Esc to go back/);
  });
});

describe('tv/tvToastLayout (TV-H12)', () => {
  it('follows the TV base font clamp', () => {
    assert.equal(tvBaseFontPx(600), 18);
    assert.equal(tvBaseFontPx(1080), 1080 * 0.022);
    assert.equal(tvBaseFontPx(2160), 30);
  });

  it('scales the toast title to at least the TV base size and sits below the header', () => {
    for (const height of [720, 768, 1080, 1440, 2160]) {
      const { scale, top } = tvToastLayout(height);
      const base = tvBaseFontPx(height);
      assert.ok(
        TOAST_TITLE_PX * scale >= base,
        `title ${TOAST_TITLE_PX * scale}px < base ${base}px at ${height}`,
      );
      assert.ok(top >= base * 3.4, `toast top ${top}px overlaps the header at ${height}`);
      assert.ok(top < height / 4, 'stays near the top, far from the footer');
    }
  });
});

describe('tv/sound (TV-H17)', () => {
  it('silences music and UI sounds when sounds are off', () => {
    assert.ok(ambienceLevelFor({ ducked: false, muted: false }) > 0);
    assert.equal(ambienceLevelFor({ ducked: false, muted: true }), 0);
    assert.equal(ambienceLevelFor({ ducked: true, muted: false }), 0);
    assert.equal(sfxAudible(true), false);
    assert.equal(sfxAudible(false), true);
  });
});

describe('tv/focusScroll (TV-H6)', () => {
  // Un panel de 571 px (el del hallazgo) con colchón 10/13 y una nota de 1176.
  const panel = { clientHeight: 571, padTop: 10, padBottom: 13, maxScrollTop: 1400 };

  it('scrolls a tall focused note down step by step until its end shows, then lets focus move', () => {
    let scrollTop = 100;
    const elementTopAt0 = 200; // la nota empieza 200 px por debajo del principio del contenido
    const steps: number[] = [];
    for (let guard = 0; guard < 10; guard++) {
      const target = tallScrollTarget({
        dir: 'down',
        scrollTop,
        ...panel,
        elementTop: elementTopAt0 - scrollTop,
        elementHeight: 1176,
      });
      if (target === null) break;
      assert.ok(target - scrollTop <= Math.round(571 * 0.8) + 0.5, 'one step at most');
      steps.push(target);
      scrollTop = target;
    }
    assert.ok(steps.length >= 2, 'took several presses to read it');
    // Al final, el pie de la nota queda a la vista (dentro del colchón).
    assert.ok(elementTopAt0 - scrollTop + 1176 <= 571 - 13 + 1);
  });

  it('scrolls back up while the top is hidden, and never for rows that fit', () => {
    assert.equal(
      tallScrollTarget({ dir: 'up', scrollTop: 0, ...panel, elementTop: 10, elementHeight: 1176 }),
      null,
    );
    const up = tallScrollTarget({
      dir: 'up',
      scrollTop: 800,
      ...panel,
      elementTop: -600,
      elementHeight: 1176,
    });
    assert.equal(up, 800 - Math.round(571 * 0.8));
    assert.equal(
      tallScrollTarget({
        dir: 'down',
        scrollTop: 0,
        ...panel,
        elementTop: 500,
        elementHeight: 200,
      }),
      null,
    );
  });

  it('aligns the START of an element taller than the panel, nearest otherwise', () => {
    // Una nota larga que entra por abajo: antes se alineaba su final.
    assert.equal(
      nearestScrollTop({ scrollTop: 100, top: 300, bottom: 1500, clientHeight: 571 }),
      400,
    );
    // Una fila normal cortada por abajo: su final, como siempre.
    assert.equal(
      nearestScrollTop({ scrollTop: 100, top: 500, bottom: 650, clientHeight: 571 }),
      179,
    );
    assert.equal(nearestScrollTop({ scrollTop: 100, top: -40, bottom: 60, clientHeight: 571 }), 60);
    assert.equal(
      nearestScrollTop({ scrollTop: 100, top: 20, bottom: 300, clientHeight: 571 }),
      null,
    );
    // Una carátula escalada por el foco que "desborda" solo por el escalado
    // no es alta: 'nearest' de siempre, sin saltar a su principio.
    assert.equal(
      nearestScrollTop({ scrollTop: 0, top: -6, bottom: 214, clientHeight: 210, span: 200 }),
      -6,
    );
    assert.equal(
      nearestScrollTop({ scrollTop: 50, top: 4, bottom: 214, clientHeight: 210, span: 200 }),
      54,
    );
  });
});
