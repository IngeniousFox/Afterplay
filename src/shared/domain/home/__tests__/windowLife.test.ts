// QUÉ BLINDA: la vida de la ventana de Home. El rumbo del avión sale de lo que
// está en camino (aterriza el día que algo sale, llega más bajo cuanto más
// cerca está su día, pasa alto sin nada) y su vuelo; la barca y la nube; cuándo
// tapa la nube la luna; que el turno nunca repita lo mismo dos veces seguidas,
// espere lo suyo y sea determinista con la misma semilla; y qué grúas trabajan.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras. Datos
// sintéticos, con el azar y `now` inyectados.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Shelf, ShelfHand, ShelfOrder, ShelfParcel, ShelfSlab } from '../shelf';
import { mulberry32 } from '../sky';
import {
  boatPass,
  CRANE_WORK_DAYS,
  cloudPass,
  craneWorks,
  moonShade,
  nextSkyCue,
  PLANE_FAR,
  PLANE_HIGH,
  PLANE_LOW,
  PLANE_WINDOW_DAYS,
  planeAltitude,
  planeCourseOf,
  planeFlight,
  SKY_FIRST_WAIT,
  SKY_GAP,
  skyMoment,
  type SkyMomentKind,
  workingSites,
} from '../windowLife';

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 26, 21, 0).getTime();
const midnight = (days: number): number => new Date(2026, 10, 26 + days).getTime();

const parcel = (daysOut: number): ShelfParcel => ({
  id: `door-${daysOut}`,
  title: 'A parcel',
  coverUrl: null,
  heroUrl: null,
  releaseDay: midnight(-daysOut),
  daysOut,
  planDays: 10,
  usual: null,
  yours: null,
});
const order = (daysLeft: number): ShelfOrder => ({
  id: `order-${daysLeft}`,
  title: 'An order',
  coverUrl: null,
  heroUrl: null,
  releaseDay: midnight(daysLeft),
  daysLeft,
  depthHours: null,
});
const slab = (releaseIn: number | null): ShelfSlab => ({
  id: `slab-${releaseIn}`,
  title: 'A slab',
  coverUrl: null,
  heroUrl: null,
  kind: releaseIn === null ? 'timed' : 'unreleased',
  usual: 10,
  yours: 10,
  release: { releaseDate: null, releaseDatePrecision: null, releaseYear: null },
  releaseDay: releaseIn === null ? null : midnight(releaseIn),
  pinnedDays: 3,
  planDays: 9,
  fromHours: 0,
  toHours: 10,
});
const shelfOf = (
  patch: { door?: ShelfParcel[]; order?: ShelfOrder[]; slabs?: ShelfSlab[] } = {},
): Pick<Shelf, 'now' | 'door' | 'order' | 'pile'> => ({
  now: NOW,
  door: patch.door ?? [],
  order: patch.order ?? [],
  pile: { slabs: patch.slabs ?? [], total: { timed: 0, hours: 0, weeks: null } },
});

describe('the plane carries what is on its way', () => {
  it('is a high fly-over with nothing on order', () => {
    assert.deepEqual(planeCourseOf(shelfOf()), { kind: 'over' });
    // Lo que ya salió hace días no está en camino.
    assert.deepEqual(planeCourseOf(shelfOf({ door: [parcel(4)], slabs: [slab(null)] })), {
      kind: 'over',
    });
    assert.equal(planeAltitude({ kind: 'over' }), PLANE_HIGH);
  });

  it('comes in with the nearest dated release, on order or pinned', () => {
    assert.deepEqual(planeCourseOf(shelfOf({ order: [order(30), order(12)] })), {
      kind: 'coming',
      daysLeft: 12,
    });
    assert.deepEqual(planeCourseOf(shelfOf({ order: [order(30)], slabs: [slab(5)] })), {
      kind: 'coming',
      daysLeft: 5,
    });
    // Más allá de la ventana del avión, nada.
    assert.deepEqual(planeCourseOf(shelfOf({ slabs: [slab(PLANE_WINDOW_DAYS + 1)] })), {
      kind: 'over',
    });
  });

  it('lands on release day, at the door or on the pile', () => {
    assert.deepEqual(planeCourseOf(shelfOf({ door: [parcel(0)], order: [order(3)] })), {
      kind: 'landing',
    });
    assert.deepEqual(planeCourseOf(shelfOf({ slabs: [slab(0)] })), { kind: 'landing' });
  });

  it('flies lower the nearer the date', () => {
    const at = (daysLeft: number): number => planeAltitude({ kind: 'coming', daysLeft });
    assert.equal(at(1), PLANE_LOW);
    assert.equal(at(PLANE_WINDOW_DAYS), PLANE_FAR);
    assert.ok(at(3) < at(20) && at(20) < at(60));
    assert.ok(at(PLANE_WINDOW_DAYS) < PLANE_HIGH);
  });

  it('crosses the whole window, and on release day goes down behind the city', () => {
    for (let seed = 1; seed < 40; seed++) {
      const pass = planeFlight({ kind: 'coming', daysLeft: 10 }, mulberry32(seed));
      assert.ok(Math.min(pass.from.x, pass.to.x) < 0 && Math.max(pass.from.x, pass.to.x) > 1);
      assert.ok(pass.to.altitude < pass.from.altitude);
      const over = planeFlight({ kind: 'over' }, mulberry32(seed));
      assert.equal(over.to.altitude, over.from.altitude);
      const landing = planeFlight({ kind: 'landing' }, mulberry32(seed));
      assert.ok(landing.from.x < 0 && landing.to.x > 0.7 && landing.to.x < 0.9);
      assert.ok(landing.to.altitude < 0, 'ends below the horizon');
    }
  });
});

describe('the boat and the cloud', () => {
  it('the boat crosses either way, slowly, in a lane near the horizon', () => {
    const ways = new Set<boolean>();
    for (let seed = 1; seed < 40; seed++) {
      const boat = boatPass(mulberry32(seed));
      ways.add(boat.ltr);
      assert.ok(boat.lane >= 0 && boat.lane <= 1);
      assert.ok(boat.duration >= 90_000);
    }
    assert.equal(ways.size, 2);
  });

  it('one or two clouds, the first across the moon, on a long cycle', () => {
    const counts = new Set<number>();
    for (let seed = 1; seed < 60; seed++) {
      const pass = cloudPass(mulberry32(seed));
      counts.add(pass.clouds.length);
      assert.ok(pass.clouds.length >= 1 && pass.clouds.length <= 2);
      assert.ok(Math.abs(pass.clouds[0]?.lane ?? 9) <= 0.15);
      assert.ok(pass.duration >= 160_000);
    }
    assert.deepEqual([...counts].sort(), [1, 2]);
  });

  it('shades the moon while the cloud is over it', () => {
    // Ventana de 1000, nube de 200 y la luna en 250: el centro de la nube pasa
    // por la luna a (250 + 100) / 1200 de la pasada.
    const shade = moonShade(1000, 200, 250);
    assert.ok(Math.abs(shade.start + shade.length / 2 - 350 / 1200) < 0.001);
    assert.ok(shade.length > 0.1 && shade.length < 0.13);
    const edge = moonShade(1000, 200, 0);
    assert.ok(edge.start >= 0 && edge.start + edge.length <= 1);
  });
});

describe('the shared turn', () => {
  it('never plays the same thing twice in a row, and waits its gap', () => {
    const random = mulberry32(7);
    let previous: SkyMomentKind | null = null;
    const seen = new Set<SkyMomentKind>();
    for (let index = 0; index < 400; index++) {
      const cue = nextSkyCue(random, previous, { kind: 'coming', daysLeft: 8 });
      const [low, high] = previous === null ? SKY_FIRST_WAIT : SKY_GAP;
      assert.ok(cue.wait >= low && cue.wait <= high);
      assert.notEqual(cue.kind, previous);
      seen.add(cue.kind);
      previous = cue.kind;
    }
    assert.deepEqual([...seen].sort(), ['boat', 'cloud', 'plane', 'star']);
  });

  it('makes the high fly-over rare when nothing is on its way', () => {
    const planes = (course: Parameters<typeof nextSkyCue>[2]): number => {
      const random = mulberry32(11);
      let count = 0;
      for (let index = 0; index < 2000; index++) {
        if (nextSkyCue(random, 'star', course).kind === 'plane') count++;
      }
      return count;
    };
    assert.ok(planes({ kind: 'over' }) * 2 < planes({ kind: 'coming', daysLeft: 3 }));
  });

  it('is deterministic for the same seed', () => {
    const a = nextSkyCue(mulberry32(3), 'boat', { kind: 'over' });
    const b = nextSkyCue(mulberry32(3), 'boat', { kind: 'over' });
    assert.deepEqual(a, b);
    assert.deepEqual(
      skyMoment('cloud', 99, { kind: 'over' }),
      skyMoment('cloud', 99, { kind: 'over' }),
    );
    const plane = skyMoment('plane', 5, { kind: 'landing' });
    assert.equal(plane.kind, 'plane');
    if (plane.kind === 'plane') assert.equal(plane.duration, plane.flight.duration);
  });
});

describe('cranes that work', () => {
  it('turn only for games played in the last few days, or live', () => {
    const hand = (
      daysSinceLast: number | null,
      live = false,
    ): Pick<ShelfHand, 'daysSinceLast' | 'live'> => ({
      daysSinceLast,
      live: live ? { since: NOW - DAY, remote: false, deviceName: null } : null,
    });
    assert.equal(craneWorks(hand(0)), true);
    assert.equal(craneWorks(hand(CRANE_WORK_DAYS)), true);
    assert.equal(craneWorks(hand(CRANE_WORK_DAYS + 1)), false);
    assert.equal(craneWorks(hand(null)), false);
    assert.equal(craneWorks(hand(40, true)), true);
    assert.deepEqual(
      [
        ...workingSites([
          { id: 'a', ...hand(1) },
          { id: 'b', ...hand(12) },
          { id: 'c', ...hand(null, true) },
        ]),
      ],
      ['a', 'c'],
    );
  });
});
