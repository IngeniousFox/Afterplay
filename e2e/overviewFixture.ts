import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ElectronApplication, Page } from '@playwright/test';
import { and, asc, eq } from 'drizzle-orm';
import {
  seedCatalog,
  seedSpendEvent,
  seedUnlock,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import { playthroughs, sessions, stateEvents } from '../src/main/db/v2/schema';
import { giveCovers } from './covers';
import type { AfterSeed, Sandbox, SeedGame, SeedSession } from './sandbox';

// LA BIBLIOTECA INVENTADA DEL OVERVIEW (el edificio de cada juego). Títulos,
// estudios, notas y textos inventados; carátulas de e2e/covers.ts y arte de
// cabecera pintado aquí (degradados y formas, sin texto ni arte de nadie).
// Todo cuelga de «ahora», así que las frases relativas no caducan.
//
//   Lantern Ridge  jugando: dos rachas, logros con hora, notas, gasto, arte.
//   Cinder Mile    terminado, con nota y estrellas.
//   Hollow Orbit   sin final y descansando: cientos de horas escritas a mano.
//   Small Hours    jugando, corto: una casita.
//   Paper Ferry    dejado, con nota.
//   Grey Static    jugando, sin carátula ni arte.
//   Two Rivers     dos playthroughs: uno terminado a mano y otro en marcha.
//   Moss Signal    jugando, sin ningún tiempo de HowLongToBeat.
//   Fresh Box      en la biblioteca, sin jugar.
//   Salt Meridian  en el Plan, salido, con tiempos, sin fijar.
//   Long Atlas     en el Plan, con tiempos, fijado en Up next, con notas, gasto y saga.
//   Witch Lane     en el Plan, sin salir.
//   Quiet Map      en el Plan, sin tiempos ni carátula.
//   y diez terminados (Amber Coast…) que dan el ritmo y los vecinos.

const DAY = 86_400_000;
const NOW = Date.now();
/** Medianoche local de hace `days` días, más `hours`. */
const ago = (days: number, hours = 21, minutes = 0): Date => {
  const base = new Date(NOW - days * DAY);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minutes);
};
const ahead = (days: number): Date => {
  const base = new Date(NOW + days * DAY);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate());
};

export const PLAYING = 'Lantern Ridge';
export const FINISHED = 'Cinder Mile';
export const ENDLESS = 'Hollow Orbit';
export const SHORT = 'Small Hours';
export const DROPPED = 'Paper Ferry';
export const BARE = 'Grey Static';
export const REPLAYED = 'Two Rivers';
export const UNPLAYED = 'Fresh Box';
export const PLANNED = 'Long Atlas';
export const UNRELEASED = 'Witch Lane';
export const UNTIMED = 'Quiet Map';
/** En el Plan, ya salido, con tiempos y sin fijar: el caso normal de la ficha del Plan. */
export const PLAN_TIMED = 'Salt Meridian';
/** Jugando y sin ningún tiempo de HowLongToBeat: sin líneas ni botones de duración. */
export const NO_LENGTHS = 'Moss Signal';
/** Un #1 terminado con sus sesiones y un #2 recién empezado sin ninguna (BIB-H6, BIB-H7). */
export const NEW_RUN = 'Zinc Return';
/** Un título de 150 letras, el vecino de NEW_RUN en la Library (BIB-H19). */
export const LONG_TITLE =
  'Zodiac Lighthouse: The Extraordinarily Long Chronicle of the Keeper Who Counted Every Wave Between Dusk and Dawn Across Seven Stormy Winters Edition I';

const NEIGHBOURS: [string, number, number][] = [
  ['Amber Coast', 55.8, 50],
  ['Brass Hollow', 57.4, 52],
  ['Cinder Sky', 68, 60],
  ['Dune Letters', 81.7, 70],
  ['Echo Fields', 9, 8],
  ['Fjord Lights', 24.7, 22],
  ['Glass Harbor', 25.75, 23],
  ['Hearth Engine', 33, 29],
  ['Iron Psalm', 41, 36],
  ['Jade Corridor', 12, 11],
];

const sit = (days: number, hours: number, start = 21, minutes = 0): SeedSession => ({
  at: ago(days, start, minutes),
  hours,
});

export const overviewLibrary = (): SeedGame[] => [
  {
    title: PLAYING,
    genres: ['Racing', 'Simulator', 'Sport'],
    releaseYear: 2026,
    steamAppId: null,
    hltb: { main: 12, extras: 23, completionist: 35 },
    playthroughs: [
      {
        events: [{ type: 'started', at: ago(36, 20), precision: 'day' }],
        sessions: [
          sit(36, 2.4, 20),
          sit(35, 2.8, 20, 30),
          sit(34, 1.2, 22),
          sit(33, 2.1, 21),
          sit(17, 1.5, 20),
          sit(16, 2.2, 21),
          sit(14, 0.9, 22, 10),
          sit(12, 1.7, 20, 40),
          sit(11, 0.03, 23, 20),
          sit(10, 1.1, 21),
          sit(9, 0.4, 22, 30),
          sit(8, 1.55, 21, 5),
        ],
      },
    ],
  },
  {
    title: FINISHED,
    genres: ['Shooter', 'Adventure'],
    releaseYear: 2026,
    steamAppId: null,
    hltb: { main: 16, extras: 19, completionist: 25 },
    playthroughs: [
      {
        events: [
          { type: 'started', at: ago(130, 20), precision: 'day' },
          { type: 'completed', at: ago(121, 23), precision: 'day' },
        ],
        sessions: Array.from({ length: 20 }, (_, i) =>
          sit(130 - Math.floor(i / 2), i === 19 ? 0.75 : 1.0, i % 2 ? 22 : 19, 30),
        ),
      },
    ],
  },
  {
    title: ENDLESS,
    endless: true,
    genres: ['Strategy', 'Simulator'],
    releaseYear: 2018,
    steamAppId: null,
    playthroughs: [
      {
        manualHours: 386,
        events: [
          { type: 'started', at: ago(60, 20), precision: 'day' },
          { type: 'resting', at: ago(14, 12), precision: 'day' },
        ],
        sessions: Array.from({ length: 58 }, (_, i) =>
          sit(56 - Math.floor(i / 3), 0.55 + ((i * 7) % 10) / 10, 15 + (i % 3) * 3),
        ),
      },
    ],
  },
  {
    title: SHORT,
    genres: ['Platform', 'Puzzle'],
    releaseYear: 2024,
    steamAppId: null,
    hltb: { main: 4, extras: 5, completionist: 6 },
    playthroughs: [
      {
        events: [{ type: 'started', at: ago(13, 20), precision: 'day' }],
        sessions: [
          sit(13, 0.6, 21),
          sit(10, 0.25, 22),
          sit(7, 1.55, 20),
          sit(5, 0.05, 12),
          sit(4, 0.02, 11),
        ],
      },
    ],
  },
  {
    title: DROPPED,
    genres: ['Adventure', 'Indie'],
    releaseYear: 2022,
    steamAppId: null,
    hltb: { main: 30, extras: 38, completionist: 52 },
    playthroughs: [
      {
        events: [
          { type: 'started', at: ago(90, 20), precision: 'day' },
          { type: 'on_hold', at: ago(62, 12), precision: 'day' },
          { type: 'started', at: ago(56, 20), precision: 'day' },
          { type: 'dropped', at: ago(48, 12), precision: 'day' },
        ],
        sessions: Array.from({ length: 14 }, (_, i) => sit(90 - i * 3, 1.4 + (i % 4) * 0.35, 20)),
      },
    ],
  },
  {
    title: BARE,
    genres: ['Horror'],
    releaseYear: 2025,
    steamAppId: null,
    hltb: { main: 9, extras: 12 },
    playthroughs: [
      {
        events: [{ type: 'started', at: ago(20, 20), precision: 'day' }],
        sessions: [sit(20, 1.2), sit(18, 0.9), sit(15, 1.1), sit(9, 0.7), sit(6, 1.3), sit(3, 0.8)],
      },
    ],
  },
  {
    title: REPLAYED,
    genres: ['Role-playing (RPG)'],
    releaseYear: 2019,
    steamAppId: null,
    hltb: { main: 11, extras: 16, completionist: 24 },
    playthroughs: [
      {
        manualHours: 10,
        events: [
          {
            type: 'started',
            at: new Date(new Date(NOW).getFullYear() - 2, 2, 1),
            precision: 'month',
          },
          {
            type: 'completed',
            at: new Date(new Date(NOW).getFullYear() - 2, 4, 1),
            precision: 'month',
          },
        ],
      },
      {
        events: [{ type: 'started', at: ago(25, 20), precision: 'day' }],
        sessions: [
          sit(25, 1.4),
          sit(23, 1.1),
          sit(21, 1.6),
          sit(18, 0.9),
          sit(12, 1.2),
          sit(6, 0.8),
        ],
      },
    ],
  },
  {
    title: NO_LENGTHS,
    genres: ['Puzzle', 'Indie'],
    releaseYear: 2025,
    steamAppId: null,
    playthroughs: [
      {
        events: [{ type: 'started', at: ago(30, 20), precision: 'day' }],
        sessions: [sit(30, 1.3), sit(27, 0.8, 22), sit(24, 2.1, 20), sit(22, 1.1)],
      },
    ],
  },
  {
    title: UNPLAYED,
    genres: ['Puzzle'],
    releaseYear: 2023,
    steamAppId: null,
    hltb: { main: 14, extras: 18 },
  },
  {
    title: NEW_RUN,
    genres: ['Adventure'],
    releaseYear: 2020,
    steamAppId: null,
    hltb: { main: 8, extras: 11 },
    playthroughs: [
      {
        events: [
          { type: 'started', at: ago(70, 20), precision: 'day' },
          { type: 'completed', at: ago(60, 23), precision: 'day' },
        ],
        sessions: [sit(70, 2.5), sit(66, 3), sit(61, 2.8)],
      },
      { events: [{ type: 'started', at: ago(2, 20), precision: 'day' }] },
    ],
  },
  {
    title: LONG_TITLE,
    genres: ['Adventure'],
    releaseYear: 2021,
    steamAppId: null,
    playthroughs: [
      {
        events: [{ type: 'started', at: ago(40, 20), precision: 'day' }],
        sessions: [sit(40, 1.5), sit(38, 2)],
      },
    ],
  },
  {
    title: PLAN_TIMED,
    planned: true,
    genres: ['Strategy', 'Adventure'],
    releaseYear: 2022,
    steamAppId: null,
    hltb: { main: 22, extras: 30, completionist: 41 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: ago(57, 12), precision: 'day' }] }],
  },
  {
    title: PLANNED,
    planned: true,
    pinnedAt: ago(40, 12),
    notes:
      'Start with the **Fisher** path; a friend says the Cartographer chapter is the best one.\n\nWait for the summer sale if the price is still high.',
    genres: ['Role-playing (RPG)', 'Adventure'],
    releaseYear: 2018,
    steamAppId: null,
    hltb: { main: 60, extras: 81, completionist: 104 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: ago(128, 12), precision: 'day' }] }],
  },
  {
    title: UNRELEASED,
    planned: true,
    genres: ['Role-playing (RPG)', 'Simulator'],
    releaseYear: new Date(NOW + 62 * DAY).getFullYear(),
    steamAppId: null,
    playthroughs: [{ events: [{ type: 'plan_to_play', at: ago(110, 12), precision: 'day' }] }],
  },
  {
    title: UNTIMED,
    planned: true,
    genres: ['Strategy'],
    releaseYear: 2021,
    steamAppId: null,
    playthroughs: [{ events: [{ type: 'plan_to_play', at: ago(9, 12), precision: 'day' }] }],
  },
  ...NEIGHBOURS.map(([title, hours, main], index): SeedGame => ({
    title,
    genres: ['Adventure'],
    releaseYear: 2015 + (index % 8),
    steamAppId: null,
    hltb: { main, extras: main * 1.4 },
    playthroughs: [
      {
        manualHours: hours,
        events: [
          { type: 'started', at: ago(400 + index * 30, 12), precision: 'day' },
          { type: 'completed', at: ago(300 + index * 30, 12), precision: 'day' },
        ],
      },
    ],
  })),
];

const SUMMARY: Record<string, string> = {
  [PLAYING]:
    'Drive old trucks over ridges, rivers and mud with a lamp on the roof. Plan the route, mind the fuel and get the cargo home before the weather turns.',
  [FINISHED]:
    'A quiet agent story told across one long night in a city of tunnels. Sneak, listen, and choose who to trust before the lights come back on.',
  [ENDLESS]:
    'Build a colony on a cold moon and keep its people fed, warm and talking to each other.',
  [PLANNED]:
    'Eight travellers cross a continent of paper maps. Each has a reason to go and a reason to come back, and the roads only open one chapter at a time.',
  [UNRELEASED]: 'A school of small magic in a hill town, where every errand turns into a lesson.',
};

/** Las filas que el sembrado declarativo no cubre: logros con hora, notas, estudio, notas, gasto. */
export const overviewExtras: AfterSeed = (ctx, ids) => {
  const id = (title: string): string => ids.get(title) as string;
  const sessionsOf = (
    title: string,
  ): { id: string; startedAt: Date; playthroughId: string | null }[] =>
    ctx.db
      .select({
        id: sessions.id,
        startedAt: sessions.startedAt,
        playthroughId: sessions.playthroughId,
      })
      .from(sessions)
      .innerJoin(playthroughs, eq(playthroughs.id, sessions.playthroughId))
      .where(eq(playthroughs.gameId, id(title)))
      .orderBy(asc(sessions.startedAt))
      .all();

  const meta = (title: string, patch: Record<string, unknown>): void => {
    ctx.store.patch('game_metadata', id(title), patch as never);
  };
  meta(PLAYING, {
    developer: 'Northwind Garage',
    publisher: 'Northwind Garage',
    summary: SUMMARY[PLAYING],
    steamTags: ['Driving', 'Co-op', 'Offroad', 'Atmospheric'].map((name, i) => ({
      name,
      votes: 400 - i * 50,
    })),
    steamPositive: 1860,
    steamNegative: 139,
    ratingCritics: 81,
    ratingCriticsCount: 12,
  });
  meta(FINISHED, {
    developer: 'Low Lamp Interactive',
    summary: SUMMARY[FINISHED],
    ratingUsers: 77,
    ratingUsersCount: 230,
  });
  meta(ENDLESS, { developer: 'Ninefold Studio', summary: SUMMARY[ENDLESS] });
  meta(SHORT, { developer: 'Petal Works' });
  meta(DROPPED, { developer: 'Harbour Kite' });
  meta(REPLAYED, { developer: 'Old Mill Games', igdbCollections: [{ id: 7, name: 'Two Rivers' }] });
  meta(PLANNED, {
    developer: 'Compass Rose Division',
    publisher: 'Long Road Publishing',
    summary: SUMMARY[PLANNED],
    igdbCollections: [{ id: 9, name: 'Long Atlas' }],
    ratingCritics: 84,
    ratingCriticsCount: 10,
    ratingUsers: 80,
    ratingUsersCount: 158,
    steamPositive: 14_600,
    steamNegative: 2_649,
    steamTags: ['RPG', 'JRPG', 'Turn-Based', 'Story Rich'].map((name, i) => ({
      name,
      votes: 300 - i * 40,
    })),
  });
  meta(UNRELEASED, {
    developer: 'Bramble & Bell',
    summary: SUMMARY[UNRELEASED],
    releaseDate: ahead(62),
    releaseDatePrecision: 'day',
  });

  // Lantern Ridge: 41 de 62 logros con su hora (9 en la primera tarde), dos notas y un gasto.
  const lantern = sessionsOf(PLAYING);
  const items = Array.from({ length: 62 }, (_, i) => ({
    apiName: `LR_${i}`,
    displayName: i === 30 ? 'Far Pass' : `Waypoint ${i + 1}`,
    globalPercent: i === 30 ? 6.8 : 12 + ((i * 13) % 70),
  }));
  seedCatalog(ctx, { gameId: id(PLAYING), items });
  let next = 0;
  lantern.forEach((session, index) => {
    if (index === 8) return;
    const count = index === 0 ? 9 : index === 10 ? 1 : index === 9 ? 3 : 4;
    for (let k = 0; k < count && next < 41; k++) {
      const apiName = next === 31 ? 'LR_30' : `LR_${next === 30 ? 31 : next}`;
      seedUnlock(ctx, {
        gameId: id(PLAYING),
        apiName,
        unlockedAt: new Date(session.startedAt.getTime() + (k + 1) * 9 * 60_000),
        sessionId: session.id,
        playthroughId: session.playthroughId,
      });
      next += 1;
    }
  });
  ctx.store.patch('sessions', lantern[5]!.id, {
    note: 'Took the long road over the pass',
  } as never);
  ctx.store.patch('sessions', lantern[11]!.id, { note: 'Stuck in the river again' } as never);
  seedSpendEvent(ctx, { gameId: id(PLAYING), amount: 13.56, occurredAt: ago(37, 12) });

  // Small Hours: una nota en la entrada de un minuto, 18 logros sin conseguir.
  const small = sessionsOf(SHORT);
  ctx.store.patch('sessions', small[4]!.id, { note: 'Just a quick look at the map' } as never);
  seedCatalog(ctx, {
    gameId: id(SHORT),
    items: Array.from({ length: 18 }, (_, i) => ({ apiName: `SH_${i}`, globalPercent: 30 + i })),
  });

  // Cinder Mile: la nota de cuando lo terminaste, tres estrellas y 25 de 37 logros.
  const cinder = sessionsOf(FINISHED);
  const cinderPlaythrough = cinder[0]!.playthroughId as string;
  ctx.store.patch('playthroughs', cinderPlaythrough, { rating: 3 } as never);
  const completed = ctx.db
    .select({ id: stateEvents.id })
    .from(stateEvents)
    .where(and(eq(stateEvents.playthroughId, cinderPlaythrough), eq(stateEvents.type, 'completed')))
    .all()[0];
  if (completed)
    ctx.store.patch('state_events', completed.id, {
      note: 'The last stretch dragged a little',
    } as never);
  ctx.store.patch('sessions', cinder[19]!.id, { note: 'Credits at last' } as never);
  seedCatalog(ctx, {
    gameId: id(FINISHED),
    items: Array.from({ length: 37 }, (_, i) => ({
      apiName: `CM_${i}`,
      displayName: i === 4 ? 'Always an exit' : `Chapter ${i + 1}`,
      globalPercent: i === 4 ? 16.2 : 20 + i,
    })),
  });
  for (let i = 0; i < 25; i++) {
    const session = cinder[Math.min(19, Math.floor(i * 0.8))]!;
    seedUnlock(ctx, {
      gameId: id(FINISHED),
      apiName: `CM_${i}`,
      unlockedAt: new Date(session.startedAt.getTime() + 20 * 60_000),
      sessionId: session.id,
      playthroughId: session.playthroughId,
    });
  }

  // Paper Ferry: la nota de cuando lo dejaste.
  const ferry = sessionsOf(DROPPED);
  const dropped = ctx.db
    .select({ id: stateEvents.id })
    .from(stateEvents)
    .where(
      and(
        eq(stateEvents.playthroughId, ferry[0]!.playthroughId as string),
        eq(stateEvents.type, 'dropped'),
      ),
    )
    .all()[0];
  if (dropped)
    ctx.store.patch('state_events', dropped.id, {
      note: 'Lost the thread after the flood level',
    } as never);
  seedSpendEvent(ctx, { gameId: id(DROPPED), amount: 24.99, occurredAt: ago(91, 12) });
  seedSpendEvent(ctx, { gameId: id(DROPPED), amount: 4.99, occurredAt: ago(70, 12) });

  // Salt Meridian: lo de catálogo, para el caso normal de la ficha del Plan.
  meta(PLAN_TIMED, {
    developer: 'Gull Street Works',
    summary:
      'Run a salt road across a dry sea, trading with towns that move when the wind does. Every crossing changes the map for the next one.',
    steamTags: ['Strategy', 'Trading', 'Exploration'].map((name, i) => ({
      name,
      votes: 200 - i * 30,
    })),
    ratingCritics: 79,
    ratingCriticsCount: 21,
    steamPositive: 3_120,
    steamNegative: 410,
  });

  // Long Atlas: un gasto apuntado antes de tenerlo (una reserva).
  seedSpendEvent(ctx, { gameId: id(PLANNED), amount: 19.99, occurredAt: ago(30, 12) });

  // Long Atlas: 88 logros por conseguir.
  seedCatalog(ctx, {
    gameId: id(PLANNED),
    items: Array.from({ length: 88 }, (_, i) => ({
      apiName: `LA_${i}`,
      globalPercent: 10 + (i % 60),
    })),
  });

  // Curiosidades inventadas de Long Atlas.
  ctx.store.create('game_curiosities', {
    gameId: id(PLANNED),
    items: [
      'Each traveller was written by a different member of the team, then swapped halfway through.',
      'The paper maps on the loading screens were drawn by hand and scanned at the end.',
    ],
    generatedAt: new Date(NOW - 30 * DAY),
    model: null,
  } as never);
};

/** Pinta un arte de cabecera inventado (cielo, colinas y una luna) en el renderer. */
const paintHero = (page: Page, hue: number): Promise<string> =>
  page.evaluate(async (h) => {
    const width = 1600;
    const height = 640;
    const canvas = new OffscreenCanvas(width, height);
    const g = canvas.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, `hsl(${h} 45% 22%)`);
    sky.addColorStop(1, `hsl(${(h + 30) % 360} 35% 8%)`);
    g.fillStyle = sky;
    g.fillRect(0, 0, width, height);
    g.fillStyle = `hsl(${(h + 180) % 360} 60% 80% / .55)`;
    g.beginPath();
    g.arc(width * 0.72, height * 0.3, 70, 0, Math.PI * 2);
    g.fill();
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = `hsl(${h} 30% ${16 - layer * 4}%)`;
      g.beginPath();
      g.moveTo(0, height);
      for (let x = 0; x <= width; x += 40) {
        const y = height * (0.55 + layer * 0.12) + Math.sin(x / (140 - layer * 30) + layer) * 40;
        g.lineTo(x, y);
      }
      g.lineTo(width, height);
      g.fill();
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }, hue);

/** Carátulas para casi todos (no para Grey Static ni Quiet Map) y arte de cabecera para tres. */
export const giveOverviewArt = async (
  app: ElectronApplication,
  window: Page,
  sandbox: Sandbox,
): Promise<void> => {
  const covered = [
    PLAYING,
    FINISHED,
    ENDLESS,
    SHORT,
    DROPPED,
    REPLAYED,
    UNPLAYED,
    PLANNED,
    PLAN_TIMED,
    UNRELEASED,
    NO_LENGTHS,
    ...NEIGHBOURS.map(([title]) => title),
  ];
  await giveCovers(app, window, sandbox, covered);
  const heroes: [string, number][] = [
    [PLAYING, 195],
    [PLANNED, 30],
    [UNRELEASED, 260],
  ];
  const dir = join(sandbox.userDataDir, 'heroes');
  mkdirSync(dir, { recursive: true });
  for (const [title, hue] of heroes) {
    const url = `https://images.example.invalid/e2e/heroes/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    writeFileSync(
      join(dir, `${createHash('sha256').update(url).digest('hex')}.png`),
      Buffer.from(await paintHero(window, hue), 'base64'),
    );
    await window.evaluate(
      ({ gameId, heroUrl }) => globalThis.api.games.update(gameId as never, { heroUrl }),
      {
        gameId: sandbox.gameIds.get(title) as string,
        heroUrl: url,
      },
    );
  }
};
