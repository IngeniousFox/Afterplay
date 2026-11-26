import { addNote, recordCall } from '../src/main/db/v2/queries/companion';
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
  turns: unknown[][];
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

export const talkOptions = (options: {
  enabled?: boolean;
  engine?: 'api-key' | 'local-claude';
  script?: TalkScriptFile;
  seedNotebook?: boolean;
  /** Añade un juego dejado después de un pronóstico de que gustaría. */
  wrongCall?: boolean;
}): SandboxOptions => ({
  games: options.wrongCall ? [...TALK_SEED, WRONG_CALL_GAME] : TALK_SEED,
  config: {
    talk: {
      enabled: options.enabled ?? true,
      engine: options.engine ?? 'api-key',
      apiModel: 'claude-opus-5-5',
    },
  },
  files: { 'talk-e2e.json': JSON.stringify(options.script ?? { turns: [TALK_TURN] }) },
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
  },
});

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
