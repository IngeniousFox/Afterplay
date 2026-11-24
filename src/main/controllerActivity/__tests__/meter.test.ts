import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AXIS_DEADZONE,
  BUCKET_MS,
  ControllerMeter,
  SAMPLE_MS,
  START_GRACE_MS,
  padActivity,
  type PadReader,
  type PadState,
} from '../meter';

// El medidor de tiempo con mando (§10.9) con un lector de mandos simulado:
// no hay mando físico en los tests. Falta la prueba con hardware real.

const T0 = 1_763_020_800_000; // múltiplo de BUCKET_MS: los intervalos empiezan en T0

const pad = (
  axes: number[] = [0, 0, 0, 0, 0, 0],
  buttons: boolean[] = [false, false],
): PadState => ({
  id: 1,
  axes,
  buttons,
});

interface Rig {
  meter: ControllerMeter;
  reader: PadReader & { starts: number; stops: number; pads: PadState[] };
  now: { value: number };
  timers: Map<number, () => void>;
  /** Avanza el reloj de muestreo en muestreo durante `ms`, con `pads` en cada uno. */
  play(ms: number, pads?: PadState[]): void;
  flush(): Promise<void>;
}

function rig(options: { available?: boolean } = {}): Rig {
  const now = { value: T0 };
  const timers = new Map<number, () => void>();
  let nextTimer = 0;
  const reader = {
    starts: 0,
    stops: 0,
    pads: [] as PadState[],
    start: async () => {
      reader.starts += 1;
      return options.available ?? true;
    },
    stop: () => {
      reader.stops += 1;
    },
    sample: () => reader.pads,
  };
  const meter = new ControllerMeter({
    reader,
    now: () => now.value,
    every: (ms, fn) => {
      assert.equal(ms, SAMPLE_MS);
      const id = nextTimer++;
      timers.set(id, fn);
      return () => timers.delete(id);
    },
  });
  return {
    meter,
    reader,
    now,
    timers,
    play(ms, pads) {
      if (pads) reader.pads = pads;
      // Un muestreo al principio de cada medio segundo: `ms` de juego ocupan
      // exactamente `ms / BUCKET_MS` intervalos si se empieza en uno.
      for (let elapsed = 0; elapsed < ms; elapsed += SAMPLE_MS) {
        for (const fn of timers.values()) fn();
        now.value += SAMPLE_MS;
      }
    },
    flush: () => new Promise((resolve) => setImmediate(resolve)),
  };
}

const session = (id: string, startedAt = T0): { id: string; startedAt: Date } => ({
  id,
  startedAt: new Date(startedAt),
});

describe('padActivity', () => {
  it('cuenta un stick fuera de la zona muerta y no la deriva', () => {
    assert.equal(padActivity(pad([0.05, -0.08, 0.02, 0, 0, 0]), undefined), false);
    assert.equal(padActivity(pad([AXIS_DEADZONE - 0.01, 0, 0, 0, 0, 0]), undefined), false);
    assert.equal(padActivity(pad([0, -0.9, 0, 0, 0, 0]), undefined), true);
    assert.equal(padActivity(pad([0, 0, 0, 0, 0, 0.6]), undefined), true, 'un gatillo');
  });

  it('cuenta un botón pulsado y uno que cambió desde el muestreo anterior', () => {
    assert.equal(padActivity(pad(undefined, [true, false]), undefined), true);
    assert.equal(padActivity(pad(), pad(undefined, [true, false])), true, 'soltado entre medias');
    assert.equal(padActivity(pad(), pad()), false);
  });
});

describe('ControllerMeter', () => {
  it('sin sesiones abiertas no lee mandos ni deja temporizador', async () => {
    const r = rig();
    r.meter.setOpenSessions([]);
    await r.flush();
    assert.equal(r.reader.starts, 0);
    assert.equal(r.timers.size, 0);
  });

  it('cuenta los intervalos de 10 s con actividad y nada más', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    assert.equal(r.reader.starts, 1);
    assert.equal(r.timers.size, 1);

    r.play(30_000, [pad([0, 0.8, 0, 0, 0, 0])]); // 3 intervalos con el stick
    r.play(60_000, [pad([0.04, -0.03, 0, 0, 0, 0])]); // 6 de deriva: no cuentan
    r.play(20_000, [pad(undefined, [true, false])]); // 2 con un botón
    const end = new Date(r.now.value);
    assert.equal(r.meter.secondsFor(session('s1'), end), 50);
    // Leer otra vez da lo mismo.
    assert.equal(r.meter.secondsFor(session('s1'), end), 50);
  });

  it('un intervalo cuenta una vez aunque tenga mucha actividad', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    r.play(BUCKET_MS, [pad([1, 1, 1, 1, 1, 1], [true, true])]);
    assert.equal(r.meter.secondsFor(session('s1'), new Date(r.now.value)), 10);
  });

  it('medido sin mandos conectados es 0, no null', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    r.play(60_000, []);
    assert.equal(r.meter.secondsFor(session('s1'), new Date(r.now.value)), 0);
  });

  it('sin lectura de mandos (SDL no carga) no hay dato', async () => {
    const r = rig({ available: false });
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    assert.equal(r.timers.size, 0);
    assert.equal(r.meter.available, false);
    assert.equal(r.meter.secondsFor(session('s1'), new Date(T0 + 60_000)), null);
    // Y no lo vuelve a intentar con cada sesión.
    r.meter.setOpenSessions([]);
    r.meter.setOpenSessions([session('s2')]);
    await r.flush();
    assert.equal(r.reader.starts, 1);
  });

  it('una sesión que no se siguió desde su inicio no tiene dato (la app murió a mitad)', async () => {
    const r = rig();
    // Al volver, el watcher adopta una sesión que empezó hace una hora.
    r.now.value = T0 + 3_600_000;
    r.meter.setOpenSessions([session('adopted', T0)]);
    await r.flush();
    r.play(60_000, [pad([0, 1, 0, 0, 0, 0])]);
    assert.equal(r.meter.secondsFor(session('adopted', T0), new Date(r.now.value)), null);
  });

  it('dentro del margen de inicio sí mide (Play, sondeo del watcher)', async () => {
    const r = rig();
    r.now.value = T0 + START_GRACE_MS - BUCKET_MS;
    r.meter.setOpenSessions([session('s1', T0)]);
    await r.flush();
    r.play(BUCKET_MS, [pad([0, 1, 0, 0, 0, 0])]);
    assert.equal(r.meter.secondsFor(session('s1', T0), new Date(r.now.value)), 10);
  });

  it('una sesión desconocida no tiene dato', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    r.play(BUCKET_MS, [pad([0, 1, 0, 0, 0, 0])]);
    assert.equal(r.meter.secondsFor(session('otra'), new Date(r.now.value)), null);
  });

  it('dos sesiones a la vez: la que empezó después no hereda lo anterior', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('juego')]);
    await r.flush();
    r.play(30_000, [pad([0, 1, 0, 0, 0, 0])]);
    const emuStart = r.now.value;
    r.meter.setOpenSessions([session('juego'), session('emu', emuStart)]);
    r.play(20_000, [pad([0, 1, 0, 0, 0, 0])]);
    const end = new Date(r.now.value);
    assert.equal(r.meter.secondsFor(session('juego'), end), 50);
    assert.equal(r.meter.secondsFor(session('emu', emuStart), end), 20);
  });

  it('al cerrarse la última sesión suelta el lector y el temporizador', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    r.meter.setOpenSessions([]);
    assert.equal(r.timers.size, 0);
    assert.equal(r.reader.stops, 1);
    // La sesión ya no se sigue: lo suyo se olvida.
    assert.equal(r.meter.secondsFor(session('s1'), new Date(r.now.value)), null);
  });

  it('un arranque del lector que llega tarde, ya sin sesiones, no enciende nada', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    r.meter.setOpenSessions([]); // antes de que resuelva start()
    await r.flush();
    assert.equal(r.timers.size, 0);
  });

  it('dispose lo para todo', async () => {
    const r = rig();
    r.meter.setOpenSessions([session('s1')]);
    await r.flush();
    r.meter.dispose();
    assert.equal(r.timers.size, 0);
    assert.equal(r.reader.stops, 1);
  });
});
