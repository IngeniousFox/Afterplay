// QUÉ BLINDA: las reglas de los canales de Home (cuál existe, quién lo ocupa y
// en qué orden caen las alternativas), que un juego no salga dos veces, la
// frase de cada caso, la guía dibujada a escala (posiciones, fin dentro y fuera,
// sesión en vivo), las horas habituales (muestra corta, cruce de medianoche),
// la rotación diaria del Rerun y el pie.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; `buildTonight` es pura y recibe
// `now`. Las fechas se construyen en hora LOCAL (como las calcula la app), así
// que los tests no dependen de la zona horaria de la máquina.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildTonight,
  footerOf,
  landLuckyDip,
  type Say,
  type TonightChannel,
  type TonightGame,
  type TonightInput,
  type TonightPlanned,
  type TonightSession,
} from '../tonight';
import { guidePct, guideScaleOf, longestRun, usualHoursOf, usualWindowLeft } from '../tonightTime';

// Miércoles 25 de noviembre de 2026, 19:37 (la hora de la maqueta).
const at = (day: number, hour: number, minute = 0, month = 10, year = 2026): number =>
  new Date(year, month, day, hour, minute).getTime();
const NOW = at(25, 19, 37);
const HOUR = 3_600_000;

const game = (patch: Partial<TonightGame> & { id: string }): TonightGame => ({
  title: patch.id,
  coverUrl: null,
  heroUrl: null,
  status: 'playing',
  endless: false,
  hltbMain: null,
  totalHours: 0,
  lastPlayedAt: null,
  sessionCount: 0,
  live: null,
  canLaunch: true,
  ...patch,
});

const planned = (patch: Partial<TonightPlanned> & { id: string }): TonightPlanned => ({
  igdbId: null,
  title: patch.id,
  coverUrl: null,
  heroUrl: null,
  hltbMain: null,
  pinnedAt: null,
  release: { releaseDate: null, releaseDatePrecision: null, releaseYear: null },
  ...patch,
});

const session = (
  gameId: string,
  startedAt: number,
  minutes: number,
  patch: Partial<TonightSession> = {},
): TonightSession => ({
  gameId,
  startedAt,
  endedAt: startedAt + minutes * 60_000,
  durationSec: minutes * 60,
  manual: false,
  note: null,
  ...patch,
});

const input = (patch: Partial<TonightInput>): TonightInput => ({
  now: NOW,
  games: [],
  planned: [],
  sessions: [],
  radar: [],
  upcoming: [],
  recaps: [],
  fact: null,
  curiosities: [],
  unlocks: [],
  ...patch,
});

const kinds = (channels: TonightChannel[]): string[] => channels.map((c) => `${c.n}:${c.kind}`);
const text = (say: Say | null): string =>
  (say ?? [])
    .map((part) =>
      typeof part === 'string'
        ? part
        : 'strong' in part
          ? `**${part.strong}**`
          : `[${new Date(part.time).getHours()}:${String(new Date(part.time).getMinutes()).padStart(2, '0')}]`,
    )
    .join('');

describe('canal 1: Continue y sus caídas', () => {
  it('el juego en Playing jugado más recientemente, con Play y Open game', () => {
    const t = buildTonight(
      input({
        games: [
          game({ id: 'old', lastPlayedAt: at(10, 20) }),
          game({ id: 'neva', lastPlayedAt: at(16, 20), hltbMain: 4, totalHours: 2.5 }),
        ],
      }),
    );
    const first = t.channels[0]!;
    assert.equal(first.kind, 'continue');
    assert.equal(first.osd, 'CONTINUE');
    assert.equal(first.gameId, 'neva');
    assert.deepEqual(
      first.actions.map((a) => a.kind),
      ['play', 'open-game'],
    );
  });

  it('una sesión abierta en este PC manda, como LIVE, sin Play', () => {
    const t = buildTonight(
      input({
        games: [
          game({ id: 'recent', lastPlayedAt: at(25, 18) }),
          game({ id: 'remote', live: { since: at(25, 19), remote: true, deviceName: 'Laptop' } }),
          game({ id: 'here', live: { since: at(25, 19), remote: false, deviceName: 'Desk' } }),
        ],
      }),
    );
    const first = t.channels[0]!;
    assert.equal(first.gameId, 'here');
    assert.equal(first.osd, 'LIVE');
    assert.deepEqual(first.state, { led: 'live', text: 'Session running on Desk' });
    assert.deepEqual(
      first.actions.map((a) => a.kind),
      ['open-game'],
    );
  });

  it('solo una sesión de otro dispositivo: LIVE con el tratamiento remoto', () => {
    const t = buildTonight(
      input({
        games: [
          game({ id: 'remote', live: { since: at(25, 19), remote: true, deviceName: 'Laptop' } }),
        ],
      }),
    );
    assert.deepEqual(t.channels[0]!.state, { led: 'remote', text: 'Session running on Laptop' });
  });

  it('sin nada en Playing: el primero de Up next, que se abre en el Plan', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'done', status: 'beaten', lastPlayedAt: at(20, 20) })],
        planned: [
          planned({ id: 'second', pinnedAt: at(2, 10) }),
          planned({ id: 'first', pinnedAt: at(1, 10) }),
          planned({ id: 'queue' }),
        ],
      }),
    );
    const first = t.channels[0]!;
    assert.equal(first.osd, 'UP NEXT');
    assert.equal(first.plannedId, 'first');
    assert.deepEqual(first.actions, [{ kind: 'open-plan', plannedId: 'first' }]);
  });

  it('sin Playing ni Up next: el último jugado, sin Play ni promesa de continuar', () => {
    const t = buildTonight(
      input({
        games: [
          game({
            id: 'beaten',
            status: 'beaten',
            lastPlayedAt: at(20, 20),
            totalHours: 12,
            sessionCount: 9,
          }),
          game({ id: 'older', status: 'dropped', lastPlayedAt: at(2, 20) }),
        ],
      }),
    );
    const first = t.channels[0]!;
    assert.equal(first.osd, 'LAST PLAYED');
    assert.equal(first.gameId, 'beaten');
    assert.deepEqual(first.actions, [{ kind: 'open-game', gameId: 'beaten' }]);
    assert.equal(first.track.kind, 'text');
    assert.equal(text(first.say), '**12h** across 9 sessions.');
  });

  it('nada jugado y el Plan vacío: ningún canal', () => {
    const t = buildTonight(input({ games: [game({ id: 'new', status: 'unplayed' })] }));
    assert.deepEqual(t.channels, []);
  });
});

describe('las frases de un juego empezado', () => {
  it('(a) termina dentro de la guía: la hora de los créditos y las sesiones habituales', () => {
    const sessions = [0, 1, 2].map((i) => session('neva', at(10 + i, 20), 45));
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', hltbMain: 4, totalHours: 2.5, lastPlayedAt: at(12, 21) })],
        sessions,
      }),
    );
    const first = t.channels[0]!;
    assert.equal(text(first.say), 'Start now and the credits roll around [21:07].');
    assert.equal(text(first.sub), '1h 30m left of a 4h game. Two of your usual sittings.');
    assert.deepEqual(first.progress, { playedHours: 2.5, hltbHours: 4 });
  });

  it('(a) no cabe en la guía: las horas que quedan de cuántas', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'long', hltbMain: 40, totalHours: 34, lastPlayedAt: at(20, 20) })],
      }),
    );
    assert.equal(text(t.channels[0]!.say), 'About **6h** left of a 40h game.');
  });

  it('(b) ya pasó el HowLongToBeat', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'hill', hltbMain: 12, totalHours: 17, lastPlayedAt: at(12, 20) })],
      }),
    );
    assert.equal(text(t.channels[0]!.say), '**17h** in, 5h past the usual main story.');
    assert.equal(t.channels[0]!.progress, null);
  });

  it('(c) infinito: habla de horas, no de créditos', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'moon', endless: true, lastPlayedAt: at(24, 20) })],
        sessions: [session('moon', at(24, 20), 120)],
      }),
    );
    assert.equal(text(t.channels[0]!.say), 'Your most played game this month: **2h**.');
    assert.match(text(t.channels[0]!.sub), /^No credits to reach\./);
  });

  it('(d) sin HowLongToBeat: horas y sesiones', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'x', totalHours: 12, sessionCount: 9, lastPlayedAt: at(20, 20) })],
      }),
    );
    assert.equal(text(t.channels[0]!.say), '**12h** in across 9 sessions.');
  });

  it('la última nota de sesión no vacía del juego, con su fecha', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', lastPlayedAt: at(16, 20) })],
        sessions: [
          session('neva', at(10, 20), 30, { note: 'old note' }),
          session('neva', at(14, 20), 30, { note: 'the one' }),
          session('neva', at(16, 20), 30, { note: '   ' }),
          session('other', at(18, 20), 30, { note: 'not this game' }),
        ],
      }),
    );
    assert.deepEqual(t.channels[0]!.note, { text: 'the one', at: at(14, 20) });
  });
});

describe('los demás canales', () => {
  const full = (): TonightInput =>
    input({
      games: [
        game({ id: 'neva', hltbMain: 4, totalHours: 2.5, lastPlayedAt: at(16, 20) }),
        game({ id: 'hill', hltbMain: 12, totalHours: 17, lastPlayedAt: at(12, 20) }),
        game({ id: 'moon', endless: true, status: 'resting', lastPlayedAt: at(6, 20) }),
        game({ id: 'halls', endless: true, status: 'resting', lastPlayedAt: at(1, 20) }),
      ],
      planned: [
        planned({ id: 'frame', hltbMain: 1, pinnedAt: at(1, 10) }),
        planned({ id: 'octo', hltbMain: 60, pinnedAt: at(2, 10) }),
      ],
      sessions: [session('halls', at(10, 20), 300), session('moon', at(6, 20), 60)],
    });

  it('se numeran sin huecos y cada uno con su candidato', () => {
    const t = buildTonight(full());
    assert.deepEqual(kinds(t.channels), [
      '1:continue',
      '2:still-going',
      '3:always-on',
      '4:short-feature',
      '5:lucky-dip',
    ]);
    assert.equal(t.channels[1]!.gameId, 'hill');
    // Always on: el infinito con más horas medidas en 30 días (Halls), no el último jugado.
    assert.equal(t.channels[2]!.gameId, 'halls');
    assert.equal(t.channels[3]!.plannedId, 'frame');
  });

  it('un juego no sale en dos canales: el infinito en Playing no repite en Always on', () => {
    const t = buildTonight(
      input({
        games: [
          game({ id: 'moon', endless: true, lastPlayedAt: at(24, 20) }),
          game({ id: 'halls', endless: true, status: 'resting', lastPlayedAt: at(2, 20) }),
        ],
        sessions: [session('moon', at(24, 20), 300)],
      }),
    );
    const ids = t.channels.map((c) => c.gameId ?? c.plannedId).filter(Boolean);
    assert.deepEqual(ids, ['moon', 'halls']);
  });

  it('Always on sin horas en 30 días: el infinito jugado más recientemente; nunca uno abandonado', () => {
    const t = buildTonight(
      input({
        games: [
          game({ id: 'a', endless: true, status: 'resting', lastPlayedAt: at(1, 20, 0, 8) }),
          game({ id: 'b', endless: true, status: 'resting', lastPlayedAt: at(1, 20, 0, 9) }),
          game({ id: 'c', endless: true, status: 'dropped', lastPlayedAt: at(1, 20, 0, 10) }),
        ],
      }),
    );
    const always = t.channels.find((c) => c.kind === 'always-on');
    assert.equal(always?.gameId, 'b');
  });

  it('Short feature: el primero de Up next que cabe en lo que queda de la franja habitual', () => {
    // Doce miércoles de 18:00 a 23:00: la franja de hoy va hasta las 23:00.
    const sessions = Array.from({ length: 12 }, (_, week) =>
      session('neva', at(25 - 7 * (week + 1), 18), 300, {}),
    );
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', lastPlayedAt: at(18, 18) })],
        planned: [
          planned({ id: 'long', hltbMain: 5, pinnedAt: at(1, 9) }),
          planned({ id: 'fits', hltbMain: 2, pinnedAt: at(2, 9) }),
          planned({ id: 'shorter', hltbMain: 1, pinnedAt: at(3, 9) }),
        ],
        sessions,
      }),
    );
    const short = t.channels.find((c) => c.kind === 'short-feature')!;
    assert.equal(short.plannedId, 'fits');
    assert.equal(text(short.say), 'Start to credits before [21:37].');
    assert.equal(
      text(short.sub),
      'About 2h long. It fits tonight with 1h 23m of your usual evening to spare.',
    );
  });

  it('Short feature sin franja: el fijado más corto de 3 h o menos; si no hay, no existe', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', lastPlayedAt: at(18, 18) })],
        planned: [
          planned({ id: 'three', hltbMain: 3, pinnedAt: at(1, 9) }),
          planned({ id: 'two', hltbMain: 2, pinnedAt: at(2, 9) }),
        ],
      }),
    );
    assert.equal(t.channels.find((c) => c.kind === 'short-feature')?.plannedId, 'two');
    const none = buildTonight(
      input({
        games: [game({ id: 'neva', lastPlayedAt: at(18, 18) })],
        planned: [planned({ id: 'long', hltbMain: 30, pinnedAt: at(1, 9) })],
      }),
    );
    assert.equal(
      none.channels.find((c) => c.kind === 'short-feature'),
      undefined,
    );
  });

  it('Premiere: el Plan antes que el radar, el radar antes que Upcoming, nunca uno descartado', () => {
    const day = (offset: number): number => at(25 + offset, 0);
    const base = {
      games: [game({ id: 'neva', lastPlayedAt: at(18, 18) })],
      upcoming: [
        { id: 'igdb:1', igdbId: 1, title: 'Upcoming one', collectionName: null, day: day(1) },
      ],
      radar: [
        {
          igdbId: 7,
          title: 'Dismissed',
          coverUrl: null,
          collectionName: null,
          release: { releaseDate: day(0), releaseDatePrecision: 'day' as const, releaseYear: 2026 },
          dismissed: true,
        },
        {
          igdbId: 8,
          title: 'GTA VI',
          coverUrl: null,
          collectionName: 'Grand Theft Auto',
          release: {
            releaseDate: day(-6),
            releaseDatePrecision: 'day' as const,
            releaseYear: 2026,
          },
          dismissed: false,
        },
      ],
    };
    const fromRadar = buildTonight(input(base)).channels.find((c) => c.kind === 'premiere')!;
    assert.equal(fromRadar.title, 'GTA VI');
    assert.equal(fromRadar.state.text, 'Out 6 days ago, Grand Theft Auto series');
    assert.deepEqual(
      fromRadar.actions.map((a) => a.kind),
      ['see-plan', 'dismiss-radar'],
    );

    const fromPlan = buildTonight(
      input({
        ...base,
        planned: [
          planned({
            id: 'soon',
            release: { releaseDate: day(5), releaseDatePrecision: 'day', releaseYear: 2026 },
          }),
          planned({
            id: 'too-far',
            release: { releaseDate: day(45), releaseDatePrecision: 'day', releaseYear: 2027 },
          }),
        ],
      }),
    ).channels.find((c) => c.kind === 'premiere')!;
    assert.equal(fromPlan.plannedId, 'soon');
    assert.equal(fromPlan.state.text, 'In 5 days, in your Plan');

    const fromUpcoming = buildTonight(input({ ...base, radar: [] })).channels.find(
      (c) => c.kind === 'premiere',
    )!;
    assert.equal(fromUpcoming.title, 'Upcoming one');
    assert.deepEqual(fromUpcoming.actions, [{ kind: 'open-upcoming' }]);
  });

  it('Lucky dip: hace falta un par de fijados (o del Plan) y aterriza en el elegido', () => {
    const one = buildTonight(
      input({
        games: [game({ id: 'n', lastPlayedAt: at(18, 18) })],
        planned: [planned({ id: 'a', pinnedAt: 1 })],
      }),
    );
    assert.equal(
      one.channels.find((c) => c.kind === 'lucky-dip'),
      undefined,
    );

    const t = buildTonight(
      input({
        games: [game({ id: 'n', lastPlayedAt: at(18, 18) })],
        planned: [
          planned({ id: 'a', pinnedAt: 1, hltbMain: 30 }),
          planned({ id: 'b', pinnedAt: 2, hltbMain: 2 }),
          planned({ id: 'c' }),
        ],
      }),
    );
    const dip = t.channels.find((c) => c.kind === 'lucky-dip')!;
    assert.equal(dip.pool?.length, 2);
    assert.equal(
      dip.track.kind === 'text' && dip.track.text,
      'Lands on one of your 2 pinned games.',
    );
    const landed = landLuckyDip(t, dip, dip.pool![1]!);
    assert.equal(landed.title, 'b');
    assert.equal(text(landed.say), 'About **2h**. Credits around [21:37].');
    assert.deepEqual(
      landed.actions.map((a) => a.kind),
      ['open-plan', 'tune-again'],
    );
  });
});

describe('Rerun: uno al día, determinista por fecha', () => {
  const rerunInput = (now: number): TonightInput =>
    input({
      now,
      games: [game({ id: 'trails', lastPlayedAt: at(18, 18) })],
      sessions: [session('trails', at(10, 20, 0, 10, 2025), 120)],
      recaps: [
        {
          scopeKey: '2025-11',
          headline: 'A Long Road Through Liberl',
          body: 'After 68 hours.',
          readMinutes: 2,
        },
        { scopeKey: '2026-10', headline: 'Last month story', body: null, readMinutes: null },
      ],
      curiosities: [{ gameId: 'trails', text: 'A fact' }],
    });

  it('el mismo día da siempre lo mismo y otro día rota', () => {
    const today = buildTonight(rerunInput(NOW)).channels.find((c) => c.kind === 'rerun')!;
    const again = buildTonight(rerunInput(NOW + HOUR)).channels.find((c) => c.kind === 'rerun')!;
    assert.equal(today.label, again.label);
    const labels = new Set(
      [0, 1, 2].map(
        (offset) =>
          buildTonight(rerunInput(at(25 + offset, 19))).channels.find((c) => c.kind === 'rerun')!
            .label,
      ),
    );
    assert.deepEqual(
      [...labels].sort(),
      ['Rerun, a year ago', 'Rerun, did you know?', 'Rerun, last month'].sort(),
    );
  });

  it('el recap de hace un año: su titular, su juego y el enlace al mes', () => {
    const channels = [0, 1, 2].map((offset) =>
      buildTonight(rerunInput(at(25 + offset, 19))).channels.find((c) => c.kind === 'rerun')!,
    );
    const yearAgo = channels.find((c) => c.label === 'Rerun, a year ago')!;
    assert.equal(yearAgo.title, 'A Long Road Through Liberl');
    assert.equal(yearAgo.rowTitle, 'trails');
    assert.equal(
      yearAgo.track.kind === 'text' && yearAgo.track.text,
      'Your recap of November 2025. About 2 min to read.',
    );
    assert.deepEqual(yearAgo.actions[0], { kind: 'read-month', scopeKey: '2025-11' });
  });

  it('el dato «About you» viaja tal cual para pintarlo; sin candidatos no hay canal', () => {
    const fact = { id: 'night-owl' };
    const t = buildTonight({
      ...input({ games: [game({ id: 'n', lastPlayedAt: at(18, 18) })] }),
      fact,
    });
    const rerun = t.channels.find((c) => c.kind === 'rerun')!;
    assert.equal(rerun.fact, fact);
    assert.deepEqual(rerun.actions, [{ kind: 'see-stats' }]);
    const none = buildTonight(input({ games: [game({ id: 'n', lastPlayedAt: at(18, 18) })] }));
    assert.equal(
      none.channels.find((c) => c.kind === 'rerun'),
      undefined,
    );
  });
});

describe('la guía, a escala', () => {
  it('empieza en la media hora de antes y dura 270 minutos, con un rótulo cada 30', () => {
    const t = buildTonight(input({ games: [game({ id: 'n', lastPlayedAt: at(18, 18) })] }));
    assert.equal(t.guide.start, at(25, 19, 30));
    assert.equal(t.guide.end, at(26, 0, 0));
    assert.equal(t.guide.ticks.length, 10);
    assert.equal(t.guide.ticks[1]!.at, at(25, 20, 0));
    assert.ok(Math.abs(t.guide.nowPct - (7 / 270) * 100) < 1e-9);
  });

  it('un bloque que acaba dentro: empieza en «ahora», mide lo que queda y escribe su hora', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', hltbMain: 4, totalHours: 2.5, lastPlayedAt: at(16, 20) })],
      }),
    );
    const track = t.channels[0]!.track;
    assert.equal(track.kind, 'block');
    if (track.kind !== 'block') return;
    const scale = guideScaleOf(NOW);
    assert.ok(Math.abs(track.block.left - guidePct(scale, NOW)) < 1e-9);
    assert.ok(Math.abs(track.block.width - (90 / 270) * 100) < 1e-9);
    assert.equal(track.block.until, NOW + 90 * 60_000);
    assert.equal(track.block.fade, false);
    assert.equal(track.block.label, 'to the credits');
  });

  it('un bloque que no cabe llega al borde, se desvanece y dice lo que queda', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'long', hltbMain: 40, totalHours: 34, lastPlayedAt: at(20, 20) })],
      }),
    );
    const track = t.channels[0]!.track;
    if (track.kind !== 'block') throw new Error('sin bloque');
    assert.ok(Math.abs(track.block.left + track.block.width - 100) < 1e-9);
    assert.equal(track.block.until, null);
    assert.equal(track.block.fade, true);
    assert.equal(track.block.label, '6h left');
  });

  it('sin final: la sesión habitual con el juego (mediana de 3 o más), desvanecida', () => {
    const sessions = [30, 60, 90].map((minutes, i) => session('hill', at(10 + i, 20), minutes));
    const t = buildTonight(
      input({
        games: [game({ id: 'hill', hltbMain: 12, totalHours: 17, lastPlayedAt: at(12, 20) })],
        sessions,
      }),
    );
    const track = t.channels[0]!.track;
    if (track.kind !== 'block') throw new Error('sin bloque');
    assert.equal(track.block.label, 'your usual sitting, 1h');
    assert.equal(track.block.fade, true);
    assert.ok(Math.abs(track.block.width - (60 / 270) * 100) < 1e-9);
  });

  it('con menos de 3 sesiones del juego, la mediana global', () => {
    const sessions = [
      session('other', at(1, 20), 20),
      session('other', at(2, 20), 40),
      session('other', at(3, 20), 120),
      session('hill', at(4, 20), 200),
    ];
    const t = buildTonight(
      input({
        games: [game({ id: 'hill', hltbMain: 12, totalHours: 17, lastPlayedAt: at(12, 20) })],
        sessions,
      }),
    );
    const track = t.channels[0]!.track;
    if (track.kind !== 'block') throw new Error('sin bloque');
    assert.equal(track.block.label, 'your usual sitting, 1h 20m');
  });

  it('en vivo: el tramo ya jugado, recortado al inicio de la guía, hasta «ahora»', () => {
    const t = buildTonight(
      input({
        games: [
          game({
            id: 'neva',
            hltbMain: 4,
            totalHours: 2.5,
            live: { since: at(25, 18, 50), remote: false, deviceName: 'Desk' },
          }),
        ],
      }),
    );
    const track = t.channels[0]!.track;
    if (track.kind !== 'block') throw new Error('sin bloque');
    assert.deepEqual(track.played, { left: 0, width: (7 / 270) * 100 });
  });
});

describe('las horas habituales', () => {
  it('con menos de 8 sesiones de ese día de la semana, nada sombreado', () => {
    const sessions = Array.from({ length: 7 }, (_, week) =>
      session('x', at(25 - 7 * (week + 1), 20), 60),
    );
    const usual = usualHoursOf(sessions, NOW);
    assert.equal(usual.shaded, null);
    assert.equal(usual.run, null);
    const t = buildTonight(
      input({ games: [game({ id: 'x', lastPlayedAt: at(18, 20) })], sessions }),
    );
    assert.deepEqual(t.guide.shaded, []);
    assert.equal(t.guide.usual, null);
    assert.equal(t.guide.weekday, 'Wednesday');
  });

  it('las sesiones de menos de 5 minutos no cuentan para la muestra', () => {
    const sessions = Array.from({ length: 10 }, (_, week) =>
      session('x', at(25 - 7 * (week + 1), 20), 4),
    );
    assert.equal(usualHoursOf(sessions, NOW).shaded, null);
  });

  it('una sesión que cruza la medianoche reparte sus horas reales y cuenta para el día en que empezó', () => {
    // Ocho miércoles de 23:00 a 01:00 (jueves por la mañana).
    const sessions = Array.from({ length: 8 }, (_, week) =>
      session('x', at(25 - 7 * (week + 1), 23), 120),
    );
    const usual = usualHoursOf(sessions, NOW);
    assert.ok(usual.shaded);
    assert.equal(usual.shaded[23], true);
    assert.equal(usual.shaded[0], true);
    assert.equal(usual.shaded[22], false);
    assert.deepEqual(usual.run, { startHour: 23, hours: 2 });
    // Los jueves no tienen nada: esas sesiones no son suyas.
    assert.equal(usualHoursOf(sessions, at(26, 12)).sessions, 0);
  });

  it('el tramo más largo es cíclico y la franja de hoy dice lo que queda', () => {
    const shaded = Array.from({ length: 24 }, (_, hour) => hour >= 21 || hour < 2 || hour === 10);
    assert.deepEqual(longestRun(shaded), { startHour: 21, hours: 5 });
    const left = usualWindowLeft(
      { weekday: 3, sessions: 8, shaded, run: { startHour: 21, hours: 5 } },
      NOW,
    );
    assert.deepEqual(left, { from: at(25, 21), to: at(26, 2), leftMs: 5 * HOUR });
    const late = usualWindowLeft(
      { weekday: 3, sessions: 8, shaded, run: { startHour: 21, hours: 5 } },
      at(26, 0, 30),
    );
    assert.equal(late?.leftMs, 1.5 * HOUR);
  });

  it('se sombrean en la guía las horas de cuota ≥ 6 %', () => {
    const sessions = Array.from({ length: 8 }, (_, week) =>
      session('x', at(25 - 7 * (week + 1), 20), 120),
    );
    const t = buildTonight(
      input({ games: [game({ id: 'x', lastPlayedAt: at(18, 20) })], sessions }),
    );
    // 20:00 a 22:00 sobre una guía de 19:30 a 00:00.
    assert.equal(t.guide.shaded.length, 1);
    assert.ok(Math.abs(t.guide.shaded[0]!.left - (30 / 270) * 100) < 1e-9);
    assert.ok(Math.abs(t.guide.shaded[0]!.width - (120 / 270) * 100) < 1e-9);
    assert.deepEqual(t.guide.usual, { from: at(25, 20), to: at(25, 22) });
  });
});

describe('el pie', () => {
  it('días desde la última sesión, dos semanas, racha actual y último logro', () => {
    const sessions = [
      session('a', at(22, 20), 60),
      session('b', at(23, 20), 63),
      session('a', at(24, 20), 60),
      session('c', at(1, 20), 60),
      session('old', at(1, 20, 0, 9), 600),
      session('manual', at(25, 10), 60, { manual: true }),
    ];
    const unlock = {
      gameId: 'a',
      gameTitle: 'A',
      achievementId: 'x',
      name: 'Totaled',
      at: at(24, 21),
    };
    const footer = footerOf(sessions, [unlock], NOW);
    assert.equal(footer.daysSinceLast, 1);
    assert.deepEqual(footer.twoWeeks, { seconds: (60 + 63 + 60) * 60, games: 2 });
    assert.deepEqual(footer.run, { kind: 'current', days: 3 });
    assert.equal(footer.achievement, unlock);
  });

  it('sin racha viva: la última de dos días o más, con sus fechas', () => {
    const sessions = [11, 12, 13, 14, 15, 16].map((day) => session('a', at(day, 20), 60));
    const footer = footerOf(sessions, [], NOW);
    assert.equal(footer.daysSinceLast, 9);
    assert.deepEqual(footer.run, { kind: 'last', days: 6, from: at(11, 0), to: at(16, 0) });
    assert.equal(footer.twoWeeks?.games, 1);
  });

  it('una sesión abierta hace segundos ya cuenta como jugado hoy', () => {
    const live = session('a', NOW + 20_000, 0, { endedAt: null, durationSec: null });
    const footer = footerOf([session('a', at(16, 20), 60), live], [], NOW);
    assert.equal(footer.daysSinceLast, 0);
    assert.deepEqual(footer.run, { kind: 'current', days: 1 });
  });

  it('por debajo de la hora, los minutos a secas', () => {
    const t = buildTonight(
      input({
        games: [game({ id: 'neva', hltbMain: 4, totalHours: 3.2, lastPlayedAt: at(16, 20) })],
      }),
    );
    assert.equal(text(t.channels[0]!.sub), '48m left of a 4h game.');
  });

  it('sin nada que contar, todo null', () => {
    assert.deepEqual(footerOf([], [], NOW), {
      daysSinceLast: null,
      twoWeeks: null,
      run: null,
      achievement: null,
    });
  });
});
