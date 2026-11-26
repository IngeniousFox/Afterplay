import { addNote, listNotes, recordCall } from '../src/main/db/v2/queries/companion';
import type { SandboxOptions, SeedGame } from './sandbox';

// La biblioteca, el cuaderno y el guion del motor de e2e del compañero Talk
// (fase 3). Todo inventado. Lo usan e2e/talk.spec.ts y las capturas.

const DAY = 24 * 60 * 60 * 1000;

export const TALK_SEED: SeedGame[] = [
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
        events: [{ type: 'started', at: new Date(Date.now() - 3 * DAY), precision: 'day' }],
        sessions: [
          { at: new Date(Date.now() - 3 * DAY), hours: 1 },
          { at: new Date(Date.now() - 1 * DAY), hours: 1 },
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
          { type: 'started', at: new Date(Date.now() - 60 * DAY), precision: 'day' },
          { type: 'completed', at: new Date(Date.now() - 40 * DAY), precision: 'day' },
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

// Más biblioteca para lo que mira una respuesta: buscar «invented» toca más de
// seis juegos, así que la fila de carátulas acaba en «+N».
export const SHELF_EXTRA: SeedGame[] = [
  'Invented Orchard',
  'Invented Quarry',
  'Invented Signal',
  'Invented Tideway',
  'Invented Bellows',
].map((title, index) => ({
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
        { type: 'started', at: new Date(Date.now() - (200 + index * 30) * DAY), precision: 'day' },
        {
          type: 'completed',
          at: new Date(Date.now() - (180 + index * 30) * DAY),
          precision: 'day',
        },
      ],
    },
  ],
}));

/** Los títulos con carátula de mentira en las capturas (e2e/covers.ts). */
export const COVERED_TITLES = [
  'Invented Lantern',
  'Invented Kiln',
  'Invented Harbor',
  'Invented Ember',
  ...SHELF_EXTRA.map((game) => game.title),
];

// Un juego que se dejó DESPUÉS de un pronóstico de que gustaría (fase 4): al
// abrir Talk, la regla lo da por fallado y propone preguntar por qué.
const CALL_MADE = new Date(Date.now() - 25 * DAY);
export const WRONG_CALL_GAME: SeedGame = {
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
        { type: 'started', at: new Date(Date.now() - 20 * DAY), precision: 'day' },
        { type: 'dropped', at: new Date(Date.now() - 15 * DAY), precision: 'day' },
      ],
      sessions: [
        { at: new Date(Date.now() - 20 * DAY), hours: 1 },
        { at: new Date(Date.now() - 18 * DAY), hours: 1 },
      ],
    },
  ],
};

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

export const talkOptions = (options: {
  enabled?: boolean;
  engine?: 'api-key' | 'local-claude';
  script?: TalkScriptFile;
  seedNotebook?: boolean;
  /** Añade un juego dejado después de un pronóstico de que gustaría. */
  wrongCall?: boolean;
  /** `empty`: sin biblioteca (la apertura sin cajas). `wide`: más juegos que mirar. */
  library?: 'seed' | 'empty' | 'wide';
}): SandboxOptions => {
  // El guion puede nombrar un juego por su título («{{game:Invented Lantern}}»):
  // los ids solo existen tras sembrar, así que se ponen entonces (el fichero se
  // escribe después).
  const files = { 'talk-e2e.json': JSON.stringify(options.script ?? { turns: [TALK_TURN] }) };
  return {
    games:
      options.library === 'empty'
        ? []
        : [
            ...TALK_SEED,
            ...(options.wrongCall ? [WRONG_CALL_GAME] : []),
            ...(options.library === 'wide' ? SHELF_EXTRA : []),
          ],
    config: {
      talk: {
        enabled: options.enabled ?? true,
        engine: options.engine ?? 'api-key',
        apiModel: 'claude-opus-5-5',
      },
    },
    files,
    afterSeed: (ctx, gameIds) => {
      const emberId = gameIds.get('Invented Ember');
      if (options.wrongCall && emberId) {
        // El pronóstico se hizo antes de jugarlo: su fecha es la de entonces.
        recordCall(
          { ...ctx, now: () => CALL_MADE },
          { gameId: emberId, stance: 'will_like', statement: 'You will sink weeks into it.' },
        );
      }
      seedNotebookFor(options.seedNotebook)?.(ctx, gameIds);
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
