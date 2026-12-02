import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  finishKeyOf,
  lightsFromManualHours,
  lightsFromPending,
  lightsFromSessions,
} from '../towerLights';
import {
  buildTower,
  scopedCoarse,
  scopedDays,
  towerFacts,
  type Scope,
  type TowerLight,
} from '../towerModel';
import { monthFigureLine, playedDetail, remoteOpenWords } from '../towerWords';

// LO QUE ENCONTRÓ LA BIBLIOTECA DE CASOS LÍMITE (P3) EN SESSIONS.
//  · P3-H2: una sesión abierta de OTRO PC cuenta hasta su última señal y no
//    crece con el reloj de este PC; la de este PC sí corre.
//  · P3-H3: las horas apuntadas a mano con fecha no son tiempo de ese día: ni
//    «Brightest day», ni encienden el piso, ni suman en la cifra del mes (la de
//    Stats); «Played» las lleva dentro, dicho.
//  · P3-H4: una de emulador sin juego cuenta igual en el edificio y en el
//    marcador, dicho.
//  · P3-H5: el cartel «Finished» va al día de calendario del final.

const at = (y: number, m: number, d: number, h: number, min = 0): number =>
  new Date(y, m - 1, d, h, min).getTime();

const ALL: Scope = { from: null, to: null, gameId: null };

const facts = (
  lights: TowerLight[],
  now: number,
): { tower: ReturnType<typeof buildTower>; facts: ReturnType<typeof towerFacts> } => {
  const tower = buildTower(lights, [], now);
  return {
    tower,
    facts: towerFacts(scopedDays(tower, ALL), tower.today, scopedCoarse(lights, ALL)),
  };
};

type SessionInput = Parameters<typeof lightsFromSessions>[0][number];

const session = (extra: Partial<SessionInput>): SessionInput => ({
  id: 's',
  gameId: 'g',
  startedAt: new Date(at(2026, 12, 10, 10)),
  endedAt: null,
  durationSec: null,
  datePrecision: 'datetime',
  hasNote: false,
  isManual: false,
  deviceId: 'pc',
  lastHeartbeatAt: null,
  ...extra,
});

describe('P3-H2 · an open session of another PC', () => {
  const startedAt = new Date(at(2026, 12, 10, 10));

  it('counts up to its last heartbeat and does not grow with this PC clock', () => {
    const lastHeartbeatAt = new Date(at(2026, 12, 10, 11, 30));
    const read = (now: number): TowerLight =>
      lightsFromSessions(
        [session({ deviceId: 'other', startedAt, lastHeartbeatAt })],
        [],
        now,
        'pc',
      )[0] as TowerLight;
    const noon = read(at(2026, 12, 10, 12));
    const weekLater = read(at(2026, 12, 16, 12));
    assert.equal(noon.seconds, 90 * 60);
    assert.equal(weekLater.seconds, 90 * 60);
    assert.equal(weekLater.end, lastHeartbeatAt.getTime());
    assert.ok(weekLater.live);
    assert.ok(weekLater.remote);
  });

  it('with no heartbeat at all it adds nothing (P3: «Played» grew by 2h 9m)', () => {
    const [light] = lightsFromSessions(
      [session({ deviceId: 'other', startedAt })],
      [],
      at(2026, 12, 10, 12, 9),
      'pc',
    );
    assert.equal(light?.seconds, 0);
    const { facts: figures } = facts([light as TowerLight], at(2026, 12, 10, 12, 9));
    assert.equal(figures.seconds, 0);
    assert.equal(figures.litDays, 0);
  });

  it('this PC own open session keeps ticking', () => {
    const [light] = lightsFromSessions([session({ startedAt })], [], at(2026, 12, 10, 12), 'pc');
    assert.equal(light?.seconds, 2 * 3600);
    assert.equal(light?.remote, false);
    // Stats gives an open session no time until it closes: «Played» says why
    // it is ahead.
    const { facts: figures } = facts([light as TowerLight], at(2026, 12, 10, 12));
    assert.equal(figures.liveSeconds, 2 * 3600);
    assert.equal(playedDetail(figures), 'incl. 2h still being timed');
  });

  it('says where it is: playing there now while the signal is fresh, still open and last seen once it is stale', () => {
    const start = at(2026, 12, 10, 10);
    const seen = at(2026, 12, 10, 11, 30);
    assert.equal(
      remoteOpenWords('OTRO-PC', start, seen, seen + 60_000, '24h'),
      'Playing on OTRO-PC now, since 10:00',
    );
    assert.equal(
      remoteOpenWords('OTRO-PC', start, seen, at(2026, 12, 10, 12), '24h'),
      'Still open on OTRO-PC, last seen at 11:30',
    );
    assert.equal(
      remoteOpenWords('OTRO-PC', start, seen, at(2026, 12, 16, 12), '24h'),
      'Still open on OTRO-PC, last seen on 10 Dec 2026 at 11:30',
    );
  });
});

describe('P3-H3 · hours logged by hand with a date', () => {
  // Free Orbit: 150 h apuntadas con el «started» del 1 de marzo de 2024 y una
  // sesión de 3 h ese día; otro día, una sesión de 6 h.
  const hand = lightsFromManualHours(
    [
      {
        id: 'orbit',
        endless: false,
        addedAt: new Date(2024, 2, 1),
        promotedAt: null,
        manualIterations: [{ iterationId: 'orbit-1', hours: 150, year: 2024 }],
      },
    ],
    [
      {
        iterationId: 'orbit-1',
        type: 'started',
        occurredAt: new Date(at(2024, 3, 1, 20)),
        datePrecision: 'datetime',
      },
    ],
  ).lights;
  const played: TowerLight[] = lightsFromSessions(
    [
      session({
        id: 'a',
        gameId: 'orbit',
        startedAt: new Date(at(2024, 3, 1, 20)),
        endedAt: new Date(at(2024, 3, 1, 23)),
        durationSec: 3 * 3600,
      }),
      session({
        id: 'b',
        gameId: 'other',
        startedAt: new Date(at(2024, 3, 5, 14)),
        endedAt: new Date(at(2024, 3, 5, 20)),
        durationSec: 6 * 3600,
      }),
    ],
    [],
    at(2024, 3, 20, 12),
    'pc',
  );

  it('never make the brightest day, and the day and the month count only sessions', () => {
    const { tower, facts: figures } = facts([...hand, ...played], at(2024, 3, 20, 12));
    assert.deepEqual(figures.brightest, { key: '2024-03-05', seconds: 6 * 3600 });
    const day = tower.floors.get('2024-03-01');
    assert.equal(day?.seconds, 3 * 3600);
    assert.equal(day?.handSeconds, 150 * 3600);
    const march = tower.months.find((month) => month.key === '2024-03');
    assert.equal(march?.seconds, 9 * 3600);
    assert.equal(march?.handSeconds, 150 * 3600);
    assert.equal(march?.litDays, 2);
    assert.equal(monthFigureLine(march!), '9h across 2 days; plus 150h logged by hand');
  });

  it('stay inside «Played», said', () => {
    const { facts: figures } = facts([...hand, ...played], at(2024, 3, 20, 12));
    assert.equal(figures.seconds, 159 * 3600);
    assert.equal(figures.handSeconds, 150 * 3600);
    assert.equal(figures.sessions, 2);
    assert.equal(playedDetail(figures), 'incl. 150h logged by hand');
  });
});

describe('P3-H4 · an emulator session with no game yet', () => {
  it('counts in the month and in «Played» alike, said, but not as a game', () => {
    const now = at(2025, 7, 20, 12);
    const pending = lightsFromPending(
      [
        {
          id: 'p1' as never,
          emulatorId: 'e1' as never,
          emulatorName: 'EmuFalso A',
          startedAt: new Date(at(2025, 7, 9, 19)),
          endedAt: new Date(at(2025, 7, 9, 19, 45)),
          durationSec: 45 * 60,
        },
      ],
      now,
    );
    const game = lightsFromSessions(
      [
        session({
          id: 'g',
          startedAt: new Date(at(2025, 7, 8, 19)),
          endedAt: new Date(at(2025, 7, 8, 20)),
          durationSec: 3600,
        }),
      ],
      [],
      now,
      'pc',
    );
    const { tower, facts: figures } = facts([...pending, ...game], now);
    const july = tower.months.find((month) => month.key === '2025-07');
    assert.equal(july?.seconds, 105 * 60);
    assert.equal(figures.seconds, july?.seconds);
    assert.equal(figures.pendingSeconds, 45 * 60);
    assert.equal(figures.games, 1);
    assert.equal(figures.sessions, 1);
    assert.equal(playedDetail(figures), 'incl. 45m not linked to a game yet');
    assert.equal(
      monthFigureLine(july!),
      '1h 45m across 2 days, incl. 45m not linked to a game yet',
    );
  });
});

describe('P3-H5 · the «Finished» sign', () => {
  it('goes to the calendar day of the finish, also with a time before 06:00', () => {
    assert.equal(
      finishKeyOf({
        type: 'completed',
        occurredAt: new Date(at(2024, 9, 1, 2)),
        datePrecision: 'datetime',
      }),
      '2024-09-01',
    );
    assert.equal(
      finishKeyOf({ type: 'completed', occurredAt: new Date(2024, 8, 1), datePrecision: 'day' }),
      '2024-09-01',
    );
    assert.equal(
      finishKeyOf({ type: 'completed', occurredAt: new Date(2025, 0, 1), datePrecision: 'year' }),
      null,
    );
    assert.equal(
      finishKeyOf({ type: 'started', occurredAt: new Date(2025, 0, 1), datePrecision: 'day' }),
      null,
    );
  });
});
