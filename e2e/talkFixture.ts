import {
  addNote,
  appendMessage,
  createConversation,
  listNotes,
  recordCall,
  resolveCall,
  rewriteNote,
} from '../src/main/db/v2/queries/companion';
import type { SandboxOptions, SeedGame } from './sandbox';

// La biblioteca, el cuaderno y el guion del motor de e2e del compañero Talk
// (fase 3). Todo inventado. Lo usan e2e/talk.spec.ts y las capturas.

/**
 * El mediodía (hora local) del día natural de hace `days` días. Las fechas
 * del fixture se calculan al sembrar, no al cargar el módulo, y van ancladas
 * al mediodía: «ayer» es ayer aunque la vuelta cruce la medianoche entre que
 * se carga el spec y la app pinta. Solo falla si el día cambia justo entre
 * sembrar y pintar, que no tiene arreglo.
 */
export const daysAgo = (days: number, now: Date = new Date()): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12, 0, 0, 0);

export const talkSeed = (): SeedGame[] => [
  {
    title: 'Invented Lantern',
    steamAppId: null,
    releaseYear: 2024,
    genres: ['Puzzle'],
    hltb: { main: 9 },
    playthroughs: [
      {
        platform: 'PC',
        origin: 'Purchased',
        events: [{ type: 'started', at: daysAgo(3), precision: 'day' }],
        sessions: [
          { at: daysAgo(3), hours: 1 },
          { at: daysAgo(LANTERN_LAST_PLAYED_DAYS), hours: 1 },
        ],
      },
    ],
  },
  {
    title: 'Invented Kiln',
    steamAppId: null,
    releaseYear: 2021,
    genres: ['Adventure'],
    hltb: { main: 14 },
    playthroughs: [
      {
        platform: 'PC',
        origin: 'Purchased',
        manualHours: 12,
        events: [
          { type: 'started', at: daysAgo(60), precision: 'day' },
          { type: 'completed', at: daysAgo(KILN_FINISHED_DAYS), precision: 'day' },
        ],
      },
    ],
  },
  // El primero del Plan, sin empezar: una caja de la apertura (fase 4).
  {
    title: 'Invented Harbor',
    steamAppId: null,
    releaseYear: 2025,
    genres: ['Adventure'],
    hltb: { main: 11 },
    planned: true,
  },
];

/** Hace cuántos días se jugó Invented Lantern por última vez (la caja «Played …»). */
export const LANTERN_LAST_PLAYED_DAYS = 1;
/** Hace cuántos días se terminó Invented Kiln (la caja «Finished …»). */
export const KILN_FINISHED_DAYS = 40;

const SHELF_EXTRA_TITLES = [
  'Invented Orchard',
  'Invented Quarry',
  'Invented Signal',
  'Invented Tideway',
  'Invented Bellows',
];

// Más biblioteca para lo que mira una respuesta: buscar «invented» toca más de
// seis juegos, así que la fila de carátulas acaba en «+N».
export const shelfExtra = (): SeedGame[] =>
  SHELF_EXTRA_TITLES.map((title, index) => ({
    title,
    steamAppId: null,
    releaseYear: 2015 + index,
    genres: ['Puzzle'],
    hltb: { main: 8 + index },
    playthroughs: [
      {
        platform: 'PC',
        origin: 'Purchased',
        events: [
          { type: 'started', at: daysAgo(200 + index * 30), precision: 'day' },
          { type: 'completed', at: daysAgo(180 + index * 30), precision: 'day' },
        ],
      },
    ],
  }));

// Una ciudad entera al otro lado del agua (las capturas de la orilla): cuarenta
// juegos inventados terminados a lo largo de diez años, cortos y largos.
const CITY_WORDS = [
  'Alder',
  'Basalt',
  'Cinder',
  'Dune',
  'Eddy',
  'Fathom',
  'Gale',
  'Hollow',
  'Isle',
  'Juniper',
  'Kestrel',
  'Loom',
  'Marrow',
  'Nettle',
  'Oxbow',
  'Pumice',
  'Quill',
  'Rook',
  'Shoal',
  'Thistle',
  'Umber',
  'Vale',
  'Wicker',
  'Yarrow',
  'Zephyr',
  'Bramble',
  'Copper',
  'Drift',
  'Ferrous',
  'Gossamer',
  'Hearth',
  'Inlet',
  'Jetty',
  'Kelp',
  'Lichen',
  'Mire',
  'Nimbus',
  'Ochre',
  'Pewter',
  'Rime',
] as const;
const CITY_TITLES = CITY_WORDS.map((word) => `Invented ${word}`);

export const cityExtra = (): SeedGame[] =>
  CITY_TITLES.map((title, index) => {
    const ago = 30 + ((index * 97) % 3_400);
    const hours = [3, 6, 9, 14, 22, 35, 48, 11, 5, 70][index % 10] as number;
    return {
      title,
      steamAppId: null,
      releaseYear: 2010 + (index % 15),
      genres: ['Adventure'],
      hltb: { main: hours },
      playthroughs: [
        {
          platform: 'PC',
          origin: 'Purchased',
          manualHours: hours,
          events: [
            { type: 'started', at: daysAgo(ago + 20), precision: 'day' },
            { type: 'completed', at: daysAgo(ago), precision: 'day' },
          ],
        },
      ],
    };
  });

/** Los títulos con carátula de mentira en las capturas (e2e/covers.ts). */
export const COVERED_TITLES = [
  'Invented Lantern',
  'Invented Kiln',
  'Invented Harbor',
  'Invented Ember',
  ...SHELF_EXTRA_TITLES,
  ...CITY_TITLES,
];

// Un juego que se dejó DESPUÉS de un pronóstico de que gustaría (fase 4): al
// abrir Talk, la regla lo da por fallado y propone preguntar por qué. El
// pronóstico se hizo hace 25 días.
const CALL_MADE_DAYS = 25;
export const wrongCallGame = (): SeedGame => ({
  title: 'Invented Ember',
  steamAppId: null,
  releaseYear: 2023,
  genres: ['Strategy'],
  hltb: { main: 30 },
  playthroughs: [
    {
      platform: 'PC',
      origin: 'Purchased',
      events: [
        { type: 'started', at: daysAgo(20), precision: 'day' },
        { type: 'dropped', at: daysAgo(15), precision: 'day' },
      ],
      sessions: [
        { at: daysAgo(20), hours: 1 },
        { at: daysAgo(18), hours: 1 },
      ],
    },
  ],
});

export type TalkScriptFile = {
  localClaude?: unknown;
  apiKeyPresent?: boolean;
  turns: readonly (readonly unknown[])[];
};

export const TALK_TURN = [
  { tool: 'search_library', input: { query: 'lantern' } },
  { tool: 'list_notes', input: {} },
  { text: 'You played it three evenings running and came back each time. ' },
  {
    tool: 'record_call',
    input: {
      title: 'Invented Lantern',
      stance: 'will_like',
      statement: 'You will finish this one.',
    },
  },
  {
    tool: 'add_note',
    input: { section: 'pulls_you_in', text: 'Comes back to short evenings.', origin: 'talk' },
  },
  { text: 'I wrote down that short evenings keep you coming back.' },
];

/**
 * Una respuesta que busca en la web (con resultados inventados en dominios de
 * ejemplo) y abre una página: el juego está en el Plan, no en la biblioteca.
 * Las esperas dejan ver la frase de actividad de cada paso.
 */
export const WEB_TURN = [
  { model: 'claude-opus-5-5' },
  { tool: 'search_library', input: { query: 'harbor' } },
  { wait: 300 },
  {
    webSearch: 'Invented Harbor length with DLC',
    takes: 1500,
    results: [
      {
        title: 'Invented Harbor: how long to beat',
        url: 'https://www.example.com/invented-harbor',
      },
      { title: 'Invented Harbor expansion notes', url: 'https://example.org/harbor-expansion' },
    ],
  },
  {
    webFetch: 'https://example.org/harbor-expansion',
    title: 'Invented Harbor expansion notes',
    takes: 1500,
  },
  {
    text: 'It is in your Plan, at the top. Afterplay has about 11 hours for the main story; example.com puts the story DLC at another 6 or so, and example.org agrees. Both are fan sites, so take the DLC number as rough.',
    chunk: 14,
    every: 25,
  },
];

/** El juego de fuera del que trata una charla: no está ni en la biblioteca ni en el Plan. */
export const OUTSIDE_TITLE = 'Invented Meridian';

/** Las portadas de mentira del catálogo de e2e (dominio .invalid: nunca se descargan). */
export const catalogCoverUrl = (igdbId: number): string =>
  `https://images.example.invalid/e2e/catalog/${igdbId}.jpg`;

/**
 * El catálogo de mentira de los e2e (`talk-catalog-e2e.json`): lo que ven
 * `search_catalog`, `catalog_game`, `show_games` y la ficha corta, sin red.
 * Juegos inventados; Invented Lowtide no tiene portada.
 */
export const E2E_CATALOG = [
  {
    igdbId: 9001,
    title: OUTSIDE_TITLE,
    year: 2025,
    genres: ['Adventure', 'Puzzle'],
    platforms: ['PC (Microsoft Windows)'],
    summary:
      'A lighthouse keeper maps a coast that redraws itself every night. Short chapters, each ending at the shore.',
    coverUrl: catalogCoverUrl(9001),
    release: { date: '2025-03-14T00:00:00.000Z', precision: 'day' },
    series: [{ id: 501, name: 'Invented Tides' }],
    similar: [{ igdbId: 9002, title: 'Invented Quayside', year: 2023 }],
    developer: 'Invented Harbour Works',
    publisher: null,
    criticScore: 82,
    userScore: 77,
    timeToBeat: { main: 18.5, mainPlusExtras: 26, completionist: 41 },
  },
  {
    igdbId: 9002,
    title: 'Invented Quayside',
    year: 2023,
    genres: ['Adventure'],
    platforms: ['PC (Microsoft Windows)', 'Nintendo Switch'],
    summary: 'A small harbour town and the letters that arrive there.',
    coverUrl: catalogCoverUrl(9002),
    release: { date: '2023-06-01T00:00:00.000Z', precision: 'day' },
    series: [],
    similar: [],
    developer: 'Invented Studio',
    publisher: null,
    criticScore: 79,
    userScore: null,
    timeToBeat: { main: 9, mainPlusExtras: null, completionist: null },
  },
  {
    igdbId: 9003,
    title: 'Invented Lowtide',
    year: 2024,
    genres: ['Puzzle'],
    platforms: ['PC (Microsoft Windows)'],
    summary: 'Pools left by the tide, one puzzle each.',
    coverUrl: null,
    release: null,
    series: [],
    similar: [],
    developer: null,
    publisher: null,
    criticScore: null,
    userScore: null,
    timeToBeat: null,
  },
];

/**
 * Una charla sobre un juego que el jugador no tiene, en tres turnos: lo busca
 * en Afterplay y en el catálogo, lo pone delante (`show_games`), lee páginas
 * inventadas en dominios de ejemplo (una se repite entre turnos), deja una nota
 * y un pronóstico y pone delante cuatro juegos (uno suyo, uno del Plan y dos de
 * fuera, uno sin portada); la tercera vez solo habla. Lo de «On the sand».
 */
export const OUTSIDE_TURNS = [
  [
    { model: 'claude-opus-5-5' },
    { tool: 'search_library', input: { query: 'meridian' } },
    { tool: 'search_catalog', input: { query: 'meridian' } },
    {
      webSearch: 'Invented Meridian how long to beat',
      results: [
        {
          title: 'How long is Invented Meridian? Every chapter timed',
          url: 'https://www.lengthguide.example/invented-meridian',
        },
        {
          title: 'Invented Meridian review: a slow tide worth waiting for',
          url: 'https://reviews.example.org/invented-meridian',
        },
        { title: 'pressroom.example', url: 'https://pressroom.example/meridian/launch-notes' },
      ],
    },
    {
      tool: 'show_games',
      input: {
        games: [
          {
            game: 'igdb:9001',
            why: 'Short chapters that end at a good place, like the ones you finish.',
          },
        ],
      },
    },
    {
      text: 'It is not in your library or your Plan. The guides put the story at about 20 hours, and the reviews say the second half is slower. Your short-evening habit fits its chapters well.',
      chunk: 20,
      every: 15,
    },
  ],
  [
    { tool: 'search_library', input: { query: 'kiln' } },
    {
      webSearch: 'Invented Meridian DLC',
      results: [
        {
          title: 'Invented Meridian: the two expansions, in order',
          url: 'https://forum.example.net/t/meridian-expansions-in-order',
        },
        {
          title: 'How long is Invented Meridian? Every chapter timed',
          url: 'https://www.lengthguide.example/invented-meridian',
        },
      ],
    },
    {
      webFetch: 'https://wiki.example.com/Invented_Meridian/Expansions',
      title: 'Expansions | Invented Meridian Wiki',
    },
    {
      tool: 'add_note',
      input: {
        section: 'pulls_you_in',
        text: 'Takes a little longer than the main story says.',
        origin: 'talk',
      },
    },
    {
      tool: 'record_call',
      input: {
        title: OUTSIDE_TITLE,
        externalId: 'igdb:9001',
        stance: 'will_like',
        statement: 'You will finish the base game and stop before the last expansion.',
      },
    },
    {
      tool: 'show_games',
      input: {
        games: [
          {
            game: '{{game:Invented Kiln}}',
            why: 'You finished it in four evenings: the same rhythm.',
          },
          { game: '{{game:Invented Harbor}}', why: 'Already first in your Plan, and shorter.' },
          { game: 'igdb:9002', why: 'Same studio feel, and about 9 hours.' },
          { game: 'igdb:9003', why: 'One puzzle per evening, if you want something lighter.' },
        ],
      },
    },
    {
      text: 'Two expansions, both out. Like Invented Kiln, it ends each chapter at a good stopping place. I noted that you usually take a little longer than the main story says.',
      chunk: 20,
      every: 15,
    },
  ],
  [{ text: 'About 30 hours with both expansions, then.', chunk: 20, every: 15 }],
];

/**
 * Una charla de antes de `show_games` (sembrada, con `name_game`): nombró como
 * «de fuera» un juego que luego se añadió al Plan (Invented Harbor, con otras
 * mayúsculas), que ya es una fila más, y uno que sigue sin estar (sin id de
 * catálogo: «Add to Plan» lo busca por su título).
 */
export const OLD_OUTSIDE_TITLE = 'Invented Driftwood';
export const OLD_TALK_TITLE = 'Is Invented Harbor any good?';

/**
 * Una respuesta «rica» (fase 4): mira más de seis juegos (la fila de
 * carátulas acaba en «+N»), apunta un pronóstico sobre un juego de la
 * biblioteca (con su carátula en el resguardo) y escribe una nota.
 */
export const RICH_TURN = [
  { model: 'claude-opus-5-5' },
  { wait: 300 },
  { tool: 'search_library', input: { query: 'invented' } },
  { wait: 250 },
  { tool: 'finished_games', input: { from: '2000-01-01', to: '2099-12-31' } },
  { wait: 250 },
  { tool: 'list_notes', input: {} },
  { wait: 400 },
  {
    tool: 'record_call',
    input: {
      gameId: '{{game:Invented Lantern}}',
      stance: 'will_like',
      statement: 'You will finish this one.',
    },
  },
  { text: 'You played it three evenings running and came back each time. ', chunk: 14, every: 30 },
  {
    tool: 'add_note',
    input: { section: 'pulls_you_in', text: 'Comes back to short evenings.', origin: 'talk' },
  },
  {
    text: 'Short games that let you stop at a good place are the ones you finish, and this one has a clean stop after every chapter. I wrote down that short evenings keep you coming back.',
    chunk: 14,
    every: 30,
  },
];

/**
 * Una respuesta que se apoya en notas que ya estaban (con el cuaderno
 * sembrado): las usa y las confirma, así que van a los papeles de la derecha.
 */
export const USED_TURN = [
  { model: 'claude-opus-5-5' },
  { tool: 'search_library', input: { query: 'kiln' } },
  { tool: 'list_notes', input: {} },
  {
    tool: 'confirm_note',
    input: { noteId: '{{note:Likes small places you can learn by heart.}}' },
  },
  { tool: 'confirm_note', input: { noteId: '{{note:Slow openings lose you.}}' } },
  {
    text: 'Invented Kiln is a small place you learnt by heart, and its opening is quick. Both of those are things you have told me before, so I would expect you to enjoy going back.',
    chunk: 14,
    every: 30,
  },
];

// ── Cadencias de verdad, para el ritmo de un turno ──────────────────────────
//
// Lo que se ha visto con los motores de verdad, imitado con el guion: todo de
// golpe al final, a golpes con pausas, un arranque lento, herramientas y luego
// texto, y un pronóstico apuntado cuando el texto ya había empezado.

const RHYTHM_PARAGRAPHS = [
  'You played **Invented Lantern** three evenings running, and each time you came back the next day. That is the pattern you keep with short games that let you stop at a good place.',
  'What tends to work for you:\n- Sessions under an hour that end on a small win.\n- Places you can learn by heart, like *Invented Kiln* was.\n- No long opening before the first real choice.',
  'The one risk is the middle chapter, which is slower. If you get past it, the last part is short and kind, and you will see it through.',
];
export const RHYTHM_TEXT = RHYTHM_PARAGRAPHS.join('\n\n');

/** Corta un texto en golpes de entre `min` y `max` letras. */
const batches = (text: string, sizes: readonly number[]): string[] => {
  const out: string[] = [];
  let at = 0;
  for (let i = 0; at < text.length; i++) {
    const size = sizes[i % sizes.length]!;
    out.push(text.slice(at, at + size));
    at += size;
  }
  return out;
};

const LANTERN_CALL = {
  tool: 'record_call',
  input: { title: 'Invented Lantern', stance: 'will_like', statement: 'You will finish this one.' },
};
const SHORT_NOTE = {
  tool: 'add_note',
  input: { section: 'pulls_you_in', text: 'Comes back to short evenings.', origin: 'talk' },
};

export const RHYTHM_SCRIPTS = {
  /** (a) Herramientas, una pausa y la respuesta entera de golpe al final. */
  burst: [
    { tool: 'search_library', input: { query: 'lantern' } },
    { tool: 'list_notes', input: {} },
    { wait: 1200 },
    { burst: RHYTHM_TEXT },
  ],
  /** (b) A golpes de 150-300 letras con pausas de 400-900 ms. */
  batches: batches(RHYTHM_TEXT, [220, 160, 300, 180, 250]).flatMap((piece, index) => [
    { wait: [700, 400, 900, 500, 800][index % 5]! },
    { burst: piece },
  ]),
  /** (c) Varios segundos sin decir nada, luego el modelo y el texto a ritmo normal. */
  slowStart: [{ wait: 3500 }, { model: 'claude-opus-5-5' }, { wait: 900 }, { text: RHYTHM_TEXT }],
  /** (d) Herramientas, un pronóstico y una nota, y luego el texto. */
  toolsThenText: [
    { model: 'claude-opus-5-5' },
    { wait: 500 },
    { tool: 'search_library', input: { query: 'lantern' } },
    { wait: 700 },
    { tool: 'list_notes', input: {} },
    { wait: 700 },
    LANTERN_CALL,
    { wait: 500 },
    SHORT_NOTE,
    { wait: 600 },
    { text: RHYTHM_TEXT, chunk: 14, every: 40 },
  ],
  /** (e) El pronóstico llega cuando el texto ya había empezado. */
  lateCall: [
    { model: 'claude-opus-5-5' },
    { wait: 400 },
    { tool: 'search_library', input: { query: 'lantern' } },
    { wait: 400 },
    { text: RHYTHM_PARAGRAPHS[0]!, chunk: 14, every: 40 },
    LANTERN_CALL,
    { text: `\n\n${RHYTHM_PARAGRAPHS.slice(1).join('\n\n')}`, chunk: 14, every: 40 },
  ],
} as const;

/**
 * Las manos de Talk (entrega 2): una respuesta que apunta un juego del
 * catálogo en el Plan, fija otro en Up next y anota dónde vas en un tercero;
 * luego, dos que proponen un cambio de estado (una se acepta y la otra no).
 */
export const HANDS_TURNS = [
  [
    { tool: 'search_catalog', input: { query: 'quayside' } },
    { tool: 'add_to_plan', input: { game: 'igdb:9002' } },
    { tool: 'pin_up_next', input: { gameId: '{{game:Invented Harbor}}', pinned: true } },
    {
      tool: 'add_game_note',
      input: {
        gameId: '{{game:Invented Lantern}}',
        text: 'Stopped at the third lighthouse, with the cellar key still unused.',
      },
    },
    {
      text: 'Done: Invented Quayside is on your Plan, Invented Harbor is pinned to Up next and I noted where you are in Invented Lantern.',
      every: 10,
    },
  ],
  [
    {
      tool: 'propose_status',
      input: {
        gameId: '{{game:Invented Lantern}}',
        status: 'beaten',
        note: 'The last tower, at last.',
      },
    },
    { text: 'Nice. Want me to mark it as Beaten? It is waiting for your click.', every: 10 },
  ],
  [
    { tool: 'propose_status', input: { gameId: '{{game:Invented Lantern}}', status: 'on_hold' } },
    { text: 'Then maybe set it aside for now? Only if you want.', every: 10 },
  ],
];

export const talkOptions = (options: {
  enabled?: boolean;
  engine?: 'api-key' | 'local-claude';
  /** El ajuste de la web; sin decirlo, el de serie (encendido). */
  webSearch?: boolean;
  /** El ajuste de las manos («Let it do things in Afterplay»); sin decirlo, encendido. */
  actions?: boolean;
  script?: TalkScriptFile;
  seedNotebook?: boolean;
  /** Añade un juego dejado después de un pronóstico de que gustaría. */
  wrongCall?: boolean;
  /**
   * `empty`: sin biblioteca (la apertura sin cajas). `wide`: más juegos que
   * mirar. `city`: además, una ciudad entera al otro lado del agua.
   */
  library?: 'seed' | 'empty' | 'wide' | 'city';
  /**
   * El cielo con más que mirar (implica `seedNotebook`): una nota que ya
   * pregunta si sigue valiendo, una reescrita, una tuya y pronósticos que
   * llegaron a la ciudad o se quedaron en el agua.
   */
  sky?: boolean;
  /** Una charla de antes que nombró como «de fuera» un juego que ya está en el Plan. */
  oldTalk?: boolean;
  /** Tantas charlas de antes, una por día hacia atrás (TLK-H16: «Other nights» de 50 en 50). */
  manyTalks?: number;
  /** El catálogo de mentira; `unavailable`, como sin claves. Por defecto, E2E_CATALOG. */
  catalog?: { games: unknown[]; unavailable?: boolean };
}): SandboxOptions => {
  // El guion puede nombrar un juego por su título («{{game:Invented Lantern}}»):
  // los ids solo existen tras sembrar, así que se ponen entonces (el fichero se
  // escribe después).
  const files = {
    'talk-e2e.json': JSON.stringify(options.script ?? { turns: [TALK_TURN] }),
    // Siempre: ningún e2e sale a la red a por el catálogo.
    'talk-catalog-e2e.json': JSON.stringify(options.catalog ?? { games: E2E_CATALOG }),
  };
  return {
    games:
      options.library === 'empty'
        ? []
        : [
            ...talkSeed(),
            ...(options.wrongCall ? [wrongCallGame()] : []),
            ...(options.library === 'wide' || options.library === 'city' ? shelfExtra() : []),
            ...(options.library === 'city' ? cityExtra() : []),
          ],
    config: {
      talk: {
        enabled: options.enabled ?? true,
        engine: options.engine ?? 'api-key',
        apiModel: 'claude-opus-5-5',
        ...(options.webSearch === undefined ? {} : { webSearch: options.webSearch }),
        ...(options.actions === undefined ? {} : { actions: options.actions }),
      },
    },
    files,
    afterSeed: (ctx, gameIds) => {
      const emberId = gameIds.get('Invented Ember');
      if (options.wrongCall && emberId) {
        // El pronóstico se hizo antes de jugarlo: su fecha es la de entonces.
        recordCall(
          { ...ctx, now: () => daysAgo(CALL_MADE_DAYS) },
          { gameId: emberId, stance: 'will_like', statement: 'You will sink weeks into it.' },
        );
      }
      seedNotebookFor(options.seedNotebook || options.sky)?.(ctx, gameIds);
      if (options.sky) seedSky(ctx, gameIds);
      if (options.oldTalk) seedOldTalk(ctx);
      for (let i = 0; i < (options.manyTalks ?? 0); i++) {
        const at: SeedContext = { ...ctx, now: () => daysAgo(i + 2) };
        const title = `Invented night ${i + 1}`;
        const talk = createConversation(at, { title, engine: 'api-key' });
        appendMessage(at, talk.id, { role: 'user', text: title });
        appendMessage(at, talk.id, { role: 'assistant', text: 'An invented answer.' });
      }
      // Ya sembrado todo: los juegos y las notas que nombra el guion, por su id.
      const notes = listNotes(ctx);
      files['talk-e2e.json'] = files['talk-e2e.json']
        .replace(/\{\{game:([^}]+)\}\}/g, (_, title: string) => gameIds.get(title) ?? '')
        .replace(
          /\{\{note:([^}]+)\}\}/g,
          (_, text: string) => notes.find((note) => note.text === text)?.id ?? '',
        );
    },
  };
};

const seedOldTalk = (ctx: SeedContext): void => {
  const at = (days: number): SeedContext => ({ ...ctx, now: () => daysAgo(days) });
  const talk = createConversation(at(5), { title: OLD_TALK_TITLE, engine: 'api-key' });
  appendMessage(at(5), talk.id, { role: 'user', text: OLD_TALK_TITLE });
  appendMessage(at(5), talk.id, {
    role: 'assistant',
    text: 'It is not in Afterplay yet. People say it is short and kind.',
    toolsUsed: [
      { tool: 'search_library', summary: 'Searched the library and the Plan for "harbor"' },
      {
        tool: 'name_game',
        summary: "Noted invented HARBOR as a game you don't have",
        outside: { title: 'invented HARBOR' },
      },
    ],
  });
  appendMessage(at(5), talk.id, { role: 'user', text: 'And the other one?' });
  appendMessage(at(5), talk.id, {
    role: 'assistant',
    text: 'That one is not in Afterplay either.',
    toolsUsed: [
      {
        tool: 'name_game',
        summary: `Noted ${OLD_OUTSIDE_TITLE} as a game you don't have`,
        outside: { title: OLD_OUTSIDE_TITLE },
      },
    ],
  });
};

/** Los días sin mirar de la nota que ya pregunta «Still true?» (más de 30). */
export const SKY_STALE_DAYS = 64;
type SeedContext = Parameters<NonNullable<SandboxOptions['afterSeed']>>[0];

const seedSky = (ctx: SeedContext, gameIds: ReadonlyMap<string, string>): void => {
  const at = (days: number): SeedContext => ({ ...ctx, now: () => daysAgo(days) });
  addNote(at(SKY_STALE_DAYS), {
    text: 'Puts a game down when the map gets too big.',
    section: 'wears_you_out',
    originKind: 'talk',
  });
  const turned = addNote(at(48), {
    text: 'Plays late, after everyone is asleep.',
    section: 'where_you_are',
    originKind: 'sessions',
    originDetail: 'most sessions start after 23:00',
  });
  rewriteNote(at(6), turned.id, {
    text: 'Plays late on weekdays, earlier on Sundays.',
    originKind: 'talk',
    originDetail: null,
  });
  addNote(at(12), {
    text: 'Wants one quiet game going at a time.',
    section: 'where_you_are',
    originKind: 'user',
  });
  addNote(at(20), {
    text: 'Likes a story that trusts you to notice things.',
    section: 'pulls_you_in',
    originKind: 'talk',
  });
  const kiln = gameIds.get('Invented Kiln');
  if (kiln) {
    const made = recordCall(at(40), {
      gameId: kiln,
      stance: 'will_like',
      statement: 'The slow start pays off for you here.',
    });
    if (made.ok) {
      resolveCall(at(30), made.call.id, {
        resolution: 'right',
        text: 'You finished it in four evenings.',
      });
    }
  }
  recordCall(at(9), {
    title: 'Invented Tideglass',
    stance: 'wont_like',
    statement: 'Too many menus between you and the sea.',
  });
};

const seedNotebookFor = (seed: boolean | undefined): SandboxOptions['afterSeed'] =>
  seed
    ? (ctx, gameIds) => {
        addNote(ctx, {
          text: 'Slow openings lose you.',
          section: 'wears_you_out',
          originKind: 'sessions',
          originDetail: 'three games left early',
        });
        addNote(ctx, {
          text: 'Likes small places you can learn by heart.',
          section: 'pulls_you_in',
          originKind: 'talk',
        });
        const gameId = gameIds.get('Invented Lantern');
        if (gameId) {
          recordCall(ctx, {
            gameId,
            stance: 'will_like',
            statement: 'Short and kind: you will see it through.',
          });
        }
      }
    : undefined;
