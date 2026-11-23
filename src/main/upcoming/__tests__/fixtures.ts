import type { IgdbUpcomingGame, IgdbWindowRow, SteamUpcomingItem } from '../schemas';

// Fixtures recortadas de una carga real (IGDB + tienda de Steam, 23-nov-2026):
// datos públicos de juegos, nada personal. Solo los campos que el armado usa,
// con la forma en la que los devuelven las APIs.

/** 23-nov-2026 a mediodía UTC: la ventana va del 2-nov al 28-dic (incluido). */
export const NOW = Date.UTC(2026, 10, 23, 12);

export const PC = 6;
export const SWITCH = 130;
export const SWITCH2 = 508;
export const PS5 = 167;
export const XBOX = 169;

const steamExternal = (appId: number, name?: string): IgdbUpcomingGame['external_games'] => [
  { uid: String(appId), external_game_source: 1, ...(name ? { name } : {}) },
];

export const gravhounds: IgdbUpcomingGame = {
  id: 414958,
  name: 'Gravhounds',
  hypes: 5,
  cover: { image_id: 'cocrh5' },
  first_release_date: 1793577600, // 2-nov-2026
  game_type: 0,
  summary: 'A 1-4 player co-op action builder.',
  genres: [{ name: 'Strategy' }, { name: 'Indie' }],
  videos: [
    { video_id: 'dev1', name: 'Dev Diary #1' },
    { video_id: 'gp1', name: 'Gameplay Trailer' },
  ],
  external_games: steamExternal(2440760),
  platforms: [PC, XBOX],
};

export const catSecretary: IgdbUpcomingGame = {
  id: 292419,
  name: 'Cat Secretary',
  hypes: 6,
  cover: { image_id: 'coby6w' },
  first_release_date: 1793750400, // 4-nov-2026 según IGDB
  game_type: 0,
  genres: [{ name: 'Adventure' }],
  involved_companies: [
    { developer: false, company: { name: 'Some Publisher' } },
    { developer: true, company: { name: 'Good Story Guild' } },
  ],
  external_games: steamExternal(2783280),
  platforms: [PC],
};

export const crymelight: IgdbUpcomingGame = {
  id: 399408,
  name: 'Crymelight',
  hypes: 1,
  cover: { image_id: 'cobz5q' },
  first_release_date: 1793836800, // 5-nov-2026
  game_type: 0,
  collections: [{ id: 9001, name: 'Cry' }],
  videos: [{ video_id: 'ann1', name: 'Announcement Trailer' }],
  external_games: [
    { uid: '3891161', external_game_source: 1, name: 'Crymelight Playtest' },
    { uid: '3891160', external_game_source: 1, name: 'Crymelight' },
  ],
  platforms: [PS5, SWITCH2, PC],
};

export const soloLeveling: IgdbUpcomingGame = {
  id: 349302,
  name: 'Solo Leveling: Arise Overdrive',
  hypes: 6,
  cover: { image_id: 'cosolo' },
  first_release_date: 1763942400, // 24-nov-2025: en consolas llega un año después
  game_type: 0,
  external_games: steamExternal(2373990),
  platforms: [PC, PS5, XBOX],
};

export const godzilla: IgdbUpcomingGame = {
  id: 404939,
  name: 'Godzilla: Destroy All Monsters Melee Remastered',
  hypes: 5,
  total_rating: 78.4,
  total_rating_count: 1,
  cover: { image_id: 'coctec' },
  first_release_date: 1793664000, // 3-nov-2026
  game_type: 9,
  external_games: steamExternal(4251460),
};

/** Sin interés medido: cuenta en el total de la ventana pero no se pinta. */
export const quietGame: IgdbUpcomingGame = {
  id: 500001,
  name: 'Quiet Little Game',
  first_release_date: 1793577600,
  game_type: 0,
};

/** Una edición (version_parent): fuera, ni cuenta. */
export const deluxeEdition: IgdbUpcomingGame = {
  id: 500002,
  name: 'Gravhounds Deluxe Edition',
  hypes: 40,
  game_type: 0,
  version_parent: 414958,
};

/** Un DLC: fuera, pero su appid es de IGDB (no puede ser «solo de Steam»). */
export const someDlc: IgdbUpcomingGame = {
  id: 500003,
  name: 'Some Expansion Pass',
  hypes: 50,
  game_type: 1,
  external_games: steamExternal(777001),
};

const row = (
  id: number,
  game: IgdbUpcomingGame,
  platform: number,
  date: number,
  dateFormat = 0,
): IgdbWindowRow => ({ id, date, date_format: dateFormat, platform, game });

export const windowRows: IgdbWindowRow[] = [
  row(1, gravhounds, PC, 1793577600),
  row(2, gravhounds, XBOX, 1793577600),
  row(3, godzilla, PC, 1793664000),
  row(4, godzilla, PS5, 1793664000),
  row(5, godzilla, SWITCH, 1793664000),
  row(6, soloLeveling, PS5, 1793664000),
  row(7, soloLeveling, XBOX, 1793664000),
  row(8, catSecretary, PC, 1793750400),
  row(9, crymelight, PS5, 1793836800),
  row(10, crymelight, SWITCH2, 1793836800),
  row(11, crymelight, PC, 1796083200), // 1-dic-2026
  row(12, quietGame, PC, 1793577600),
  row(13, deluxeEdition, PC, 1793577600),
  row(14, someDlc, PC, 1793577600),
  // Un «solo año» (31-dic) que se colase: no es un día firme.
  row(15, { ...quietGame, id: 500004, name: 'Year Only', hypes: 30 }, PC, 1795392000, 2),
  // Una plataforma que no cubre el calendario (PS4 = 48): se ignora.
  row(16, gravhounds, 48, 1793577600),
];

// ── «Further out» ──

export const elderScrolls: IgdbUpcomingGame = {
  id: 81249,
  name: 'The Elder Scrolls VI: Sentinel',
  hypes: 504,
  game_type: 0,
  involved_companies: [{ developer: true, company: { name: 'Bethesda Game Studios' } }],
  release_dates: [
    { platform: XBOX, date_format: 7 },
    { platform: PC, date_format: 7 },
  ],
  platforms: [XBOX, PC],
};

export const fable: IgdbUpcomingGame = {
  id: 92550,
  name: 'Fable',
  hypes: 443,
  first_release_date: 1803340800,
  game_type: 0,
  external_games: steamExternal(2769570),
  release_dates: [
    { platform: PC, date: 1802908800, date_format: 0 }, // 18-feb-2027
    { platform: PS5, date: 1803340800, date_format: 0 }, // 23-feb-2027
    { platform: XBOX, date: 1803340800, date_format: 0 },
    { platform: XBOX, date: 1830211200, date_format: 2 }, // otra región, solo año: pierde
  ],
};

export const witcher4: IgdbUpcomingGame = {
  id: 194662,
  name: 'The Witcher IV',
  hypes: 290,
  first_release_date: 1861833600,
  game_type: 0,
  release_dates: [
    { platform: PC, date: 1861833600, date_format: 2 }, // 2028
    { platform: PS5, date: 1861833600, date_format: 2 },
  ],
  // Xbox anunciada sin fila de fecha.
  platforms: [PC, PS5, XBOX],
};

/** Acceso anticipado desde 2024: esa fecha no es un estreno que esperar. */
export const earlyAccess: IgdbUpcomingGame = {
  id: 600001,
  name: 'Old Early Access',
  hypes: 60,
  game_type: 0,
  release_dates: [
    { platform: PC, date: 1706054400, date_format: 0 },
    { platform: PS5, date: 1811808000, date_format: 4 }, // Q2 2027
  ],
};

export const laterGames: IgdbUpcomingGame[] = [elderScrolls, fable, earlyAccess, witcher4];

// ── Un mes pasado (octubre de 2026) ──

export const gearsEDay: IgdbUpcomingGame = {
  id: 305160,
  name: 'Gears of War: E-Day',
  hypes: 115,
  total_rating: 79.2,
  total_rating_count: 26,
  first_release_date: 1791244800,
  game_type: 0,
  external_games: steamExternal(3010850),
  release_dates: [
    { platform: PC, date: 1790812800, date_format: 0 },
    { platform: XBOX, date: 1790812800, date_format: 0 },
  ],
};

export const enshrouded: IgdbUpcomingGame = {
  id: 248643,
  name: 'Enshrouded',
  total_rating: 84,
  total_rating_count: 79,
  first_release_date: 1792022400,
  game_type: 0,
  external_games: steamExternal(1203620),
  release_dates: [
    { platform: PC, date: 1706054400, date_format: 0 },
    { platform: PS5, date: 1792022400, date_format: 0 },
  ],
};

export const octoberGames: IgdbUpcomingGame[] = [enshrouded, gearsEDay];

// ── Tienda de Steam ──

export const TAG_NAMES = new Map<number, string>([
  [1, 'Online Co-Op'],
  [2, 'Tower Defense'],
  [3, 'Cozy'],
  [4, 'Cats'],
  [5, 'Roguelike'],
  [6, 'Action'],
  [7, 'Base Building'],
  [8, 'Survival'],
]);

const capsule = (appId: number): SteamUpcomingItem['assets'] => ({
  asset_url_format: `steam/apps/${appId}/\${FILENAME}?t=1`,
  library_capsule: 'library_capsule.jpg',
});

export const steamItems: SteamUpcomingItem[] = [
  {
    appid: 2440760,
    type: 0,
    name: 'Gravhounds',
    release: { steam_release_date: 1793638884, is_coming_soon: false },
    tags: [
      { tagid: 1, weight: 900 },
      { tagid: 2, weight: 800 },
      { tagid: 999, weight: 700 }, // sin nombre en el diccionario: fuera
      { tagid: 7, weight: 600 },
      { tagid: 6, weight: 500 },
      { tagid: 8, weight: 400 },
      { tagid: 5, weight: 300 },
      { tagid: 3, weight: 200 },
    ],
    reviews: { summary_filtered: { percent_positive: 90, review_count: 512 } },
    assets: capsule(2440760),
  },
  {
    appid: 2783280,
    type: 0,
    name: 'Cat Secretary',
    release: {
      steam_release_date: 1800464400, // 20-ene-2027: manda sobre el 4-nov de IGDB
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
    tags: [
      { tagid: 3, weight: 10 },
      { tagid: 4, weight: 9 },
    ],
    related_items: { demo_appid: [2783290] },
  },
  {
    appid: 3891160,
    type: 0,
    name: 'Crymelight',
    release: { is_coming_soon: true, coming_soon_display: 'text_comingsoon' },
    related_items: { demo_appid: 3891170 },
  },
  {
    appid: 2373990,
    type: 0,
    name: 'Solo Leveling: Arise Overdrive',
    release: { steam_release_date: 1763942400, is_coming_soon: false },
    reviews: { summary_filtered: { percent_positive: 75, review_count: 0 } }, // sin reseñas: null
  },
  // Estrenos solo de Steam.
  {
    appid: 1752080,
    type: 0,
    name: 'HUNGER',
    release: {
      steam_release_date: 1796292000,
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
    basic_info: {
      short_description: 'An extraction RPG.',
      developers: [{ name: 'GOOD FUN CORP' }],
    },
    assets: {
      asset_url_format: 'steam/apps/1752080/${FILENAME}?t=2',
      library_capsule: 'library_600x900.jpg',
    },
    tags: [{ tagid: 8, weight: 1 }],
  },
  {
    appid: 4877420,
    type: 0,
    name: 'Rec Room: A New Semester',
    release: {
      steam_release_date: 1795552860,
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
    assets: capsule(4877420),
  },
  {
    appid: 888001,
    type: 4, // un DLC: no entra
    name: 'Some Soundtrack',
    release: {
      steam_release_date: 1795552860,
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
  },
  {
    appid: 888002,
    type: 0,
    name: 'Only A Month',
    release: {
      steam_release_date: 1795552860,
      is_coming_soon: true,
      coming_soon_display: 'date_month',
    },
  },
  {
    appid: 888003,
    type: 0,
    name: 'Far Away',
    release: {
      steam_release_date: 1830211200,
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
  },
  {
    appid: 2769570,
    type: 0,
    name: 'Fable',
    release: {
      steam_release_date: 1802908800,
      is_coming_soon: true,
      coming_soon_display: 'date_full',
    },
  },
];

export const steamItemMap = new Map(steamItems.map((item) => [item.appid ?? 0, item]));

/** El orden de deseados (appid → puesto) que usan los tests. */
export const RANKS: [number, number][] = [
  [2769570, 4], // Fable
  [1752080, 43], // HUNGER
  [3891160, 467], // Crymelight
  [4877420, 869], // Rec Room
  [888001, 900],
  [888002, 901],
  [888003, 902],
  [777001, 950], // el DLC de IGDB
  [999999, 1500], // demasiado abajo para «solo de Steam»
];

/** «Próximamente» de Steam, en orden. */
export const COMING_SOON = [1752080, 4877420, 888001, 888002, 888003, 777001, 999999, 2783280];
