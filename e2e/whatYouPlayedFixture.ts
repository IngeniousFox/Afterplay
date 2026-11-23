import {
  asOtherDevice,
  seedEmulator,
  seedSpendEvent,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import type { AfterSeed, SeedGame } from './sandbox';

// UNA BIBLIOTECA SINTÉTICA PARA «WHAT YOU PLAYED» (Overview, capítulo 2) y su
// hero: con la forma de la real (años de horas tecleadas y estados fechados,
// solo unos meses de sesiones medidas, compras desde 2012) y con lo que sus
// tarjetas necesitan para llenarse: etiquetas de Steam con votos, plataformas
// y orígenes variados, juegos comprados sin jugar, algún gasto dentro del
// juego y un segundo PC con sesiones. Nada personal: títulos inventados.

const TAGS: readonly (readonly [string, number][])[] = [
  [
    ['Roguelite', 900],
    ['Pixel Graphics', 500],
    ['Difficult', 300],
  ],
  [
    ['Metroidvania', 800],
    ['Atmospheric', 600],
    ['Exploration', 350],
  ],
  [
    ['Roguelite', 700],
    ['Deckbuilding', 650],
    ['Strategy', 200],
  ],
  [
    ['Narrative', 900],
    ['Atmospheric', 500],
    ['Mystery', 400],
  ],
  [
    ['Metroidvania', 600],
    ['Pixel Graphics', 450],
    ['Difficult', 420],
  ],
];
const UNPLAYED_TAGS: readonly [string, number][] = [
  ['Open World', 900],
  ['Management', 600],
  ['Base Building', 400],
];
const PLATFORMS = ['Steam', 'Steam', 'Steam', 'PC', 'Emulated', 'Switch'];
const ORIGINS = ['Purchased', 'Purchased', 'Gift', 'Purchased', 'Free to Play', 'Purchased'];

export const ARCHIVE_COUNT = 30;
export const UNPLAYED_COUNT = 5;

export const whatYouPlayedLibrary = (): SeedGame[] => {
  const games: SeedGame[] = [];
  for (let index = 0; index < ARCHIVE_COUNT; index++) {
    const year = 2014 + (index % 12);
    const finished = index % 4 !== 0;
    games.push({
      title: `Archive Run ${String(index + 1).padStart(2, '0')}`,
      releaseYear: year - (index % 6),
      genres: ['Indie'],
      hltb: { main: 8 + (index % 7) * 5 },
      endless: index % 13 === 6,
      isEmulated: PLATFORMS[index % PLATFORMS.length] === 'Emulated',
      steamAppId: PLATFORMS[index % PLATFORMS.length] === 'Emulated' ? null : undefined,
      playthroughs: [
        {
          manualHours: 5 + ((index * 11) % 70),
          platform: PLATFORMS[index % PLATFORMS.length],
          origin: ORIGINS[index % ORIGINS.length],
          events: [
            { type: 'started', at: new Date(year, index % 12, 4), precision: 'day' },
            {
              type: finished ? 'completed' : 'dropped',
              at: new Date(year, (index % 12) + 2, 20),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  // Seis juegos medidos desde julio de 2026 (sesiones en ESTE PC).
  for (let index = 0; index < 6; index++) {
    games.push({
      title: `Measured Run ${index + 1}`,
      releaseYear: 2019 + index,
      genres: ['Indie'],
      hltb: { main: 12 + index * 4 },
      playthroughs: [
        {
          platform: 'Steam',
          origin: 'Purchased',
          events: [{ type: 'started', at: new Date(2026, 6, 2 + index), precision: 'day' }],
          sessions: Array.from({ length: 4 + index }, (_, n) => ({
            at: new Date(2026, 6 + (n % 4), 1 + ((n * 5 + index) % 26), 19 + (n % 4)),
            hours: 0.5 + ((n * (index + 3)) % 7) * 0.4,
          })),
        },
      ],
    });
  }
  // Comprados y sin tocar: «lo que compras y no juegas».
  for (let index = 0; index < UNPLAYED_COUNT; index++) {
    games.push({
      title: `Shelf Pick ${index + 1}`,
      releaseYear: 2020 + index,
      genres: ['Simulator'],
    });
  }
  return games;
};

export const whatYouPlayedAfterSeed: AfterSeed = (ctx, ids) => {
  const titles = [...ids.keys()];
  titles.forEach((title, index) => {
    const id = ids.get(title)!;
    const tags = title.startsWith('Shelf Pick') ? UNPLAYED_TAGS : TAGS[index % TAGS.length];
    ctx.store.patch('game_metadata', id, {
      steamTags: tags.map(([name, votes]) => ({ name, votes })),
    });
    if (title.startsWith('Archive Run') || title.startsWith('Shelf Pick')) {
      seedSpendEvent(ctx, {
        gameId: id,
        amount: 9.99 + ((index * 7) % 40),
        occurredAt: new Date(2012 + (index % 15), (index * 5) % 12, 12),
      });
    }
  });
  // Algún DLC y microtransacción (D3).
  const dlc = (title: string, amount: number, when: Date): void => {
    seedSpendEvent(ctx, {
      gameId: ids.get(title)!,
      amount,
      occurredAt: when,
      type: 'ingame_spend',
    });
  };
  dlc('Archive Run 03', 14.99, new Date(2019, 4, 2));
  dlc('Archive Run 03', 4.99, new Date(2021, 8, 9));
  dlc('Archive Run 08', 9.99, new Date(2024, 1, 20));
  dlc('Measured Run 2', 6.99, new Date(2026, 8, 14));

  // Un portátil con sesiones medidas (G1 y el filtro Device). Unas cuantas
  // salen de dos emuladores (la lista de emuladores de F2), sin horas nuevas.
  const dolphin = seedEmulator(ctx, { name: 'Dolphin', executablePath: null });
  const retroArch = seedEmulator(ctx, { name: 'RetroArch', executablePath: null });
  const measured = ids.get('Measured Run 3')!;
  const playthroughId = (
    ctx.db.$client
      .prepare(`SELECT id FROM playthroughs WHERE gameId = ? AND syncDeleted IS NULL`)
      .get(measured) as { id: string }
  ).id;
  const laptop = asOtherDevice(ctx, { name: 'Laptop', home: 'C:\\Users\\player' });
  for (let n = 0; n < 12; n++) {
    const startedAt = new Date(2026, 7 + (n % 3), 2 + n * 2, 14 + (n % 3));
    laptop.seedSession({
      playthroughId,
      emulatorId: n % 3 === 0 ? dolphin : n % 4 === 1 ? retroArch : null,
      startedAt,
      endedAt: new Date(startedAt.getTime() + (0.4 + (n % 4) * 0.2) * 3_600_000),
    });
  }
};
