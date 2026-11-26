import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { settleTail } from '../markdown';
import {
  PACE,
  cutAtWord,
  paceEnd,
  paceReceive,
  paceStart,
  paceStep,
  targetLagMs,
  type PaceState,
} from '../pace';
import { PHRASE_MIN_MS, nextPhrase } from '../phrase';

// El paso de la escritura: lo pintado sigue a lo recibido sin adelantarse,
// sin pararse con algo pendiente, sin volcar un bloque en un fotograma y
// terminando a tiempo cuando llega el final.

const FRAME = 1000 / 60;

/** Una llegada: en `at` ms el texto pasa a medir `length`. */
type Arrival = { at: number; length: number };

/** Simula fotogramas a 60 Hz y devuelve lo pintado en cada uno. */
function simulate(
  arrivals: readonly Arrival[],
  endAt: number | null,
  until: number,
): { at: number; painted: number; received: number }[] {
  let state: PaceState = paceStart(0);
  const frames: { at: number; painted: number; received: number }[] = [];
  let next = 0;
  for (let now = 0; now <= until; now += FRAME) {
    while (next < arrivals.length && arrivals[next]!.at <= now) {
      state = paceReceive(state, arrivals[next]!.length, arrivals[next]!.at);
      next++;
    }
    if (endAt !== null && now >= endAt) state = paceEnd(state, endAt);
    state = paceStep(state, FRAME, now);
    frames.push({ at: now, painted: state.painted, received: state.received });
  }
  return frames;
}

/** Las comprobaciones que valen para cualquier cadencia. */
function checkInvariants(
  frames: ReturnType<typeof simulate>,
  endAt: number | null,
  label: string,
): void {
  let previous = 0;
  for (const frame of frames) {
    assert.ok(frame.painted >= previous - 1e-9, `${label}: retrocede en ${frame.at}`);
    assert.ok(frame.painted <= frame.received + 1e-9, `${label}: se adelanta en ${frame.at}`);
    const step = frame.painted - previous;
    const ended = endAt !== null && frame.at >= endAt;
    const cap = ((ended ? PACE.endCeilCps : PACE.ceilCps) * FRAME) / 1000 + 1e-6;
    assert.ok(
      step <= cap,
      `${label}: ${step.toFixed(1)} caracteres en un fotograma en ${frame.at}`,
    );
    if (frame.received - previous > 0.5) {
      // Con algo pendiente, nunca quieto.
      assert.ok(step > 0, `${label}: parado con texto pendiente en ${frame.at}`);
    }
    previous = frame.painted;
  }
  if (endAt !== null) {
    const done = frames.find((f) => f.at >= endAt + PACE.endMs);
    assert.ok(done, `${label}: no se simuló lo bastante`);
    assert.equal(done.painted, done.received, `${label}: no acabó en ${PACE.endMs} ms`);
  }
}

describe('el paso de la escritura', () => {
  it('una respuesta entera de golpe al final se escribe y acaba a tiempo', () => {
    const frames = simulate([{ at: 100, length: 1500 }], 120, 2000);
    checkInvariants(frames, 120, 'ráfaga');
    // No aparece de golpe: a mitad del tope aún falta.
    const mid = frames.find((f) => f.at >= 120 + PACE.endMs / 2)!;
    assert.ok(mid.painted < 1500 && mid.painted > 300);
  });

  it('a golpes de 150-300 caracteres con pausas de 400-900 ms no se queda quieto', () => {
    const sizes = [220, 160, 300, 180, 250, 150, 280];
    const pauses = [700, 400, 900, 500, 800, 600, 450];
    const arrivals: Arrival[] = [];
    let at = 0;
    let length = 0;
    for (const [i, size] of sizes.entries()) {
      at += pauses[i]!;
      length += size;
      arrivals.push({ at, length });
    }
    const endAt = at + 20;
    const frames = simulate(arrivals, endAt, endAt + 1500);
    checkInvariants(frames, endAt, 'golpes');
    // Entre el primer golpe y el final, nunca se agota: siempre queda algo
    // por escribir cuando llega el siguiente (eso es lo que quita el tirón).
    const between = frames.filter((f) => f.at > arrivals[1]!.at && f.at < endAt);
    const idle = between.filter((f) => f.received - f.painted < 0.5);
    assert.ok(idle.length < between.length * 0.05, `quieto ${idle.length} de ${between.length}`);
  });

  it('seguido y despacio: el retraso se queda en unas décimas', () => {
    // 12 caracteres cada 200 ms (60 c/s), como un modelo que escribe tranquilo.
    const arrivals: Arrival[] = Array.from({ length: 40 }, (_, i) => ({
      at: 200 * (i + 1),
      length: 12 * (i + 1),
    }));
    const frames = simulate(arrivals, 8020, 9500);
    checkInvariants(frames, 8020, 'seguido');
    for (const frame of frames.filter((f) => f.at > 1000 && f.at < 8000)) {
      const lagChars = frame.received - frame.painted;
      // A 60 c/s, 600 ms son 36 caracteres.
      assert.ok(lagChars <= 36, `${lagChars.toFixed(0)} caracteres por detrás en ${frame.at}`);
    }
  });

  it('lo poco pendiente no se arrastra (suelo) y lo mucho no se vuelca (techo)', () => {
    let state = paceReceive(paceStart(0), 3, 0);
    state = paceStep(state, FRAME, FRAME);
    assert.ok(state.speed >= PACE.floorCps);
    state = paceReceive(paceStart(0), 5000, 0);
    state = paceStep(state, FRAME, FRAME);
    assert.ok(state.painted <= (PACE.ceilCps * FRAME) / 1000 + 1e-9);
  });

  it('el retraso objetivo se adapta a cómo llega, entre sus topes', () => {
    assert.equal(targetLagMs(25), PACE.lagMinMs);
    assert.equal(targetLagMs(600), 600);
    assert.equal(targetLagMs(5000), PACE.lagMaxMs);
  });

  it('empieza con lo que ya había y vuelve a cero si el texto encoge (otro turno)', () => {
    assert.equal(paceStart(42).painted, 42);
    let state = paceReceive(paceStart(0), 100, 0);
    state = paceStep(state, FRAME, FRAME);
    state = paceReceive(state, 10, 50);
    assert.equal(state.painted, 0);
    assert.equal(state.received, 10);
    assert.equal(state.endedAt, null);
  });

  it('corta en palabras enteras, salvo una palabra muy larga', () => {
    const text = 'Short evenings keep you coming back';
    assert.equal(cutAtWord(text, 8), 6, 'media palabra: hasta el espacio anterior');
    assert.equal(cutAtWord(text, 6), 6);
    assert.equal(cutAtWord(text, 15), 15);
    assert.equal(cutAtWord(text, 999), text.length);
    assert.equal(cutAtWord(text, 2), 0, 'la primera palabra, entera o nada');
    const long = 'a'.repeat(40);
    assert.equal(cutAtWord(long, 30), 30);
    let previous = 0;
    for (let p = 0; p <= text.length; p += 0.37) {
      const cut = cutAtWord(text, p);
      assert.ok(cut >= previous, 'nunca retrocede');
      previous = cut;
    }
  });
});

describe('el texto a medio escribir', () => {
  it('no enseña marcas sueltas ni viñetas vacías', () => {
    assert.equal(settleTail('Hello **wor'), 'Hello **wor**');
    assert.equal(settleTail('Hello **'), 'Hello');
    assert.equal(settleTail('Hello *'), 'Hello');
    assert.equal(settleTail('Hello *it'), 'Hello *it*');
    assert.equal(settleTail('**bold*'), '**bold**');
    assert.equal(settleTail('A `cod'), 'A `cod`');
    assert.equal(settleTail('A `'), 'A');
    assert.equal(settleTail('Done.\n-'), 'Done.\n');
    assert.equal(settleTail('Done.\n- '), 'Done.\n');
    assert.equal(settleTail('Done.\n1.'), 'Done.\n');
    assert.equal(settleTail('Done.\n##'), 'Done.\n');
    assert.equal(settleTail('- **Ki'), '- **Ki**');
    assert.equal(settleTail('* item'), '* item', 'la viñeta con asterisco no es énfasis');
  });

  it('medio enlace se queda en su texto', () => {
    assert.equal(settleTail('See [the pl'), 'See the pl');
    assert.equal(settleTail('See [the plan]'), 'See the plan');
    assert.equal(settleTail('See [the plan](https://exa'), 'See the plan');
    assert.equal(settleTail('See [the plan](x) now'), 'See [the plan](x) now');
  });

  it('lo completo no se toca, y snake_case no abre nada', () => {
    assert.equal(settleTail('A **b** and *c* and `d`.'), 'A **b** and *c* and `d`.');
    assert.equal(settleTail('the snake_case name'), 'the snake_case name');
    assert.equal(settleTail('First line **open\nsecond'), 'First line **open\nsecond');
    assert.equal(settleTail(''), '');
  });
});

describe('la frase de actividad', () => {
  it('se queda un mínimo y luego salta a la última, sin cola', () => {
    let { state } = nextPhrase(null, 'Reaching Claude…', 0);
    let step = nextPhrase(state, 'Thinking…', 100);
    assert.equal(step.state.text, 'Reaching Claude…');
    assert.equal(step.wakeAt, PHRASE_MIN_MS);
    step = nextPhrase(step.state, 'Searching the library…', 300);
    assert.equal(step.state.text, 'Reaching Claude…');
    // Al despertar, la última: «Thinking…» nunca se vio.
    step = nextPhrase(step.state, 'Reading the notebook…', PHRASE_MIN_MS);
    state = step.state;
    assert.equal(state.text, 'Reading the notebook…');
    assert.deepEqual(state.previous, { text: 'Reaching Claude…', seq: 0 });
    assert.equal(state.seq, 1);
    assert.equal(nextPhrase(state, 'Reading the notebook…', 5000).state, state);
  });
});
