import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { getMemoryFacts, insertMemory } from '../src/main/db/v2/queries/loop';
import {
  seedCatalog,
  seedSpendEvent,
  seedUnlock,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import { chapterHash } from '../src/main/memories/hash';
import { buildChapter, type ChapterScope } from '../src/shared/memory/chapters';
import { deriveMoments } from '../src/shared/memory/moments';
import type { RecapPayload } from '../src/shared/memory/payload';
import type { AfterSeed, SeedGame } from './sandbox';

// UNA BIBLIOTECA INVENTADA PARA EL JOURNEY NUEVO (capturas y e2e).
//
// Meses con y sin sesiones (antes de julio de 2026 todo es a mano, como en la
// biblioteca real), logros fechados, compras, fichas de IGDB, dos recaps v5
// guardados (el formato viejo, que tiene que seguir pintándose) y actividad
// en el mes en curso. Nada personal: títulos y textos inventados.

const at = (iso: string): Date => new Date(iso);

const now = new Date();
const thisMonth = (day: number, hour = 20): Date =>
  new Date(now.getFullYear(), now.getMonth(), Math.min(day, Math.max(1, now.getDate())), hour);

export const JOURNEY_GAMES: SeedGame[] = [
  {
    title: 'Hollow Pines',
    genres: ['Adventure'],
    hltb: { main: 12 },
    releaseYear: 2019,
    playthroughs: [
      {
        events: [
          { type: 'started', at: at('2026-08-01T10:00') },
          { type: 'completed', at: at('2026-08-09T22:00') },
        ],
        sessions: [
          { at: at('2026-08-02T20:00'), hours: 4 },
          { at: at('2026-08-05T20:00'), hours: 3.5 },
          { at: at('2026-08-08T20:00'), hours: 2 },
        ],
      },
    ],
  },
  { title: 'Hollow Pines II', releaseYear: 2023, planned: true },
  {
    title: 'Iron Nest',
    genres: ['Strategy'],
    playthroughs: [
      {
        events: [{ type: 'started', at: at('2026-08-17T10:00') }],
        sessions: [
          { at: at('2026-08-18T21:00'), hours: 2 },
          { at: at('2026-09-03T21:00'), hours: 3 },
        ],
      },
    ],
  },
  {
    title: 'Moss Kingdom',
    endless: true,
    genres: ['Roguelike'],
    playthroughs: [
      {
        events: [{ type: 'started', at: at('2026-09-10T18:00') }],
        sessions: [
          { at: at('2026-09-10T18:00'), hours: 5 },
          { at: at('2026-10-02T18:00'), hours: 6 },
          { at: at('2026-10-20T18:00'), hours: 4 },
          { at: thisMonth(2), hours: 3 },
          { at: thisMonth(5), hours: 2.5 },
        ],
      },
    ],
  },
  {
    title: 'Cinder Vale',
    genres: ['RPG'],
    hltb: { main: 45 },
    playthroughs: [
      {
        manualHours: 40,
        events: [
          { type: 'started', at: at('2024-03-02T10:00') },
          { type: 'completed', at: at('2024-06-20T10:00') },
        ],
      },
    ],
  },
  { title: 'Tidebreaker', genres: ['Action'], playthroughs: [{}] },
  {
    title: 'Starfold',
    genres: ['Simulation'],
    playthroughs: [
      {
        manualHours: 6,
        events: [
          { type: 'started', at: at('2024-09-03T10:00') },
          { type: 'dropped', at: at('2024-10-22T10:00') },
        ],
      },
    ],
  },
  {
    title: 'Lantern Row',
    genres: ['Puzzle'],
    playthroughs: [
      { manualHours: 12, events: [{ type: 'completed', at: at('2023-11-05T10:00') }] },
    ],
  },
  {
    title: 'Copper Saint',
    genres: ['Platformer'],
    playthroughs: [
      {
        manualHours: 20,
        events: [
          { type: 'started', at: at('2025-04-10T10:00') },
          { type: 'completed', at: at('2025-05-30T10:00') },
        ],
      },
    ],
  },
  {
    title: 'Ember Road',
    genres: ['Adventure'],
    playthroughs: [
      {
        events: [{ type: 'started', at: thisMonth(1, 11) }],
        sessions: [{ at: thisMonth(3, 21), hours: 1.5 }],
      },
    ],
  },
];

const V5_MONTH: RecapPayload = {
  headline: 'The long road through Cinder Vale ends',
  narrative:
    'You saw the credits of Cinder Vale on June 20, closing a run that had started back in March. A steady month with one clear destination.',
  highlights: ['Finished Cinder Vale'],
  closingLine: 'Some journeys are better for taking their time.',
};

const V5_YEAR: RecapPayload = {
  headline: 'A quiet year with one lantern lit',
  narrative: 'Your 2023 was short and sweet: you finished Lantern Row in November.',
  highlights: ['Finished Lantern Row in November'],
  closingLine: 'Small years count too.',
};

export const journeyAfterSeed: AfterSeed = (ctx, ids) => {
  const id = (title: string): string => {
    const value = ids.get(title);
    if (!value) throw new Error(`juego sin sembrar: ${title}`);
    return value;
  };
  ctx.store.patch('game_metadata', id('Hollow Pines'), {
    summary:
      'A folk-horror detective story set in a mountain town where hikers keep disappearing. Follow the trail through the pines and piece together what the town is hiding.',
    steamTags: [
      { name: 'Detective', votes: 900 },
      { name: 'Folk Horror', votes: 700 },
      { name: 'Atmospheric', votes: 500 },
    ],
    releaseDate: at('2019-03-01T00:00'),
    releaseDatePrecision: 'day',
    igdbCollections: [{ id: 1, name: 'Hollow Pines' }],
  });
  ctx.store.patch('game_metadata', id('Hollow Pines II'), {
    releaseDate: at('2023-06-01T00:00'),
    releaseDatePrecision: 'day',
    igdbCollections: [{ id: 1, name: 'Hollow Pines' }],
  });
  ctx.store.patch('game_metadata', id('Cinder Vale'), {
    summary: 'A sprawling volcanic RPG about a courier crossing a land of ash and embers.',
  });

  const buy = (title: string, iso: string | Date, amount: number): void => {
    seedSpendEvent(ctx, {
      gameId: id(title),
      amount,
      occurredAt: typeof iso === 'string' ? at(iso) : iso,
    });
  };
  buy('Hollow Pines', '2026-08-01T09:00', 19.99);
  buy('Iron Nest', '2026-08-16T09:00', 24.99);
  buy('Cinder Vale', '2024-03-01T09:00', 29.99);
  buy('Tidebreaker', '2024-05-12T09:00', 4.99);
  buy('Ember Road', thisMonth(1, 9), 14.99);

  const achievements = (title: string, items: [string, number, Date][]): void => {
    seedCatalog(ctx, {
      gameId: id(title),
      items: items.map(([name, percent], index) => ({
        apiName: `J_${index}`,
        displayName: name,
        description: `Do ${name.toLowerCase()}`,
        globalPercent: percent,
      })),
      fetchedAt: at('2026-01-01T00:00'),
    });
    items.forEach(([, , unlockedAt], index) => {
      seedUnlock(ctx, { gameId: id(title), apiName: `J_${index}`, unlockedAt });
    });
  };
  achievements('Hollow Pines', [
    ['First clue', 80, at('2026-08-04T21:00')],
    ['Second clue', 70, at('2026-08-04T21:10')],
    ['Third clue', 61, at('2026-08-04T21:20')],
    ['Every hiker found', 6, at('2026-08-09T21:00')],
  ]);
  achievements('Moss Kingdom', [
    ['Arena novice', 55, at('2025-02-08T19:00')],
    ['Arena adept', 31, at('2025-02-08T19:30')],
    ['Arena master', 4, at('2025-02-09T20:00')],
    ['Deep roots', 22, at('2026-10-02T19:00')],
    ['Mossback', 12, at('2026-10-02T20:00')],
    ['Ancient grove', 2.5, at('2026-10-20T20:00')],
    ['Sprout', 70, thisMonth(2, 21)],
  ]);

  // Dos recaps v5, sellados con la firma de hoy: quedan «se pueden reescribir»,
  // no obsoletos.
  const facts = getMemoryFacts(ctx);
  const moments = deriveMoments(facts.sessions, facts.manualHoursByGame);
  const seal = (scope: ChapterScope, key: string, payload: RecapPayload): void => {
    const chapter = buildChapter(
      scope,
      facts.sessions,
      facts.events,
      facts.titlesByGame,
      moments,
      new Date(),
      facts.manualBlocks,
      facts.unlocks,
    );
    if (!chapter) throw new Error(`sin capítulo para ${key}`);
    insertMemory(ctx, {
      scopeType: scope.type,
      scopeKey: key,
      payload,
      sourceHash: chapterHash(chapter),
      model: 'claude-sonnet-5',
      promptVersion: 5,
    });
  };
  seal({ type: 'month', year: 2024, month: 5 }, '2024-06', V5_MONTH);
  seal({ type: 'year', year: 2023 }, '2023', V5_YEAR);
};

// ── Arte de prueba (mismo truco que redesign-shots) ────────────────────────

const paintArt = async (
  page: Page,
  title: string,
  width: number,
  height: number,
  colors: [string, string],
): Promise<Buffer> => {
  const base64 = await page.evaluate(
    async ({ title, width, height, colors }) => {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d')!;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, colors[0]);
      gradient.addColorStop(1, colors[1]);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      for (let r = 20; r < width; r += 18) {
        ctx.beginPath();
        ctx.arc(width / 2, height * 0.4, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (title) {
        ctx.fillStyle = 'rgba(255,240,220,.92)';
        ctx.font = `bold ${Math.round(width / 8)}px Georgia, serif`;
        ctx.fillText(title, Math.round(width * 0.08), Math.round(height * 0.88));
      }
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    },
    { title, width, height, colors },
  );
  return Buffer.from(base64, 'base64');
};

const seedArtFile = (
  userDataDir: string,
  kind: 'covers' | 'heroes',
  slug: string,
  image: Buffer,
): string => {
  const url = `https://images.example.invalid/journey/${kind}/${slug}.png`;
  const dir = join(userDataDir, kind);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${createHash('sha256').update(url).digest('hex')}.png`), image);
  return url;
};

const PALETTE: [string, string][] = [
  ['#1f3a22', '#0a140c'],
  ['#2a2f3a', '#090b10'],
  ['#3a1a1a', '#120708'],
  ['#1d2a3a', '#0b0f16'],
  ['#3a2f1a', '#141008'],
  ['#2a1a3a', '#0d0714'],
];

export const seedJourneyArt = async (
  page: Page,
  userDataDir: string,
  gameIds: ReadonlyMap<string, string>,
): Promise<void> => {
  let index = 0;
  for (const [title, id] of gameIds) {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const colors = PALETTE[index % PALETTE.length];
    index += 1;
    const patch = {
      coverUrl: seedArtFile(
        userDataDir,
        'covers',
        slug,
        await paintArt(page, title.split(' ')[0], 264, 374, colors),
      ),
      heroUrl: seedArtFile(userDataDir, 'heroes', slug, await paintArt(page, '', 960, 310, colors)),
    };
    await page.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
      id,
      patch,
    });
  }
};

// ── API de mensajes falsa ──────────────────────────────────────────────────
//
// Contesta un recap v6 construido con los ids y cifras del propio prompt, de
// modo que la validación real de la app (ids, números) se ejerce entera. Se
// apunta con ANTHROPIC_BASE_URL (el SDK lo lee del entorno).

type FakeRequest = {
  system?: { text: string }[] | string;
  messages?: { content: string }[];
  output_config?: { format?: unknown };
};

const factLines = (prompt: string): Map<string, string> =>
  new Map([...prompt.matchAll(/^\[([^\]]+)\] (.*)$/gm)].map((match) => [match[1], match[2]]));

const fakeMonth = (prompt: string): unknown => {
  const facts = factLines(prompt);
  const featured = [
    ...(/Featured games \(use these ids for vignettes\): (.*)$/m.exec(prompt)?.[1] ?? '').matchAll(
      /(g\d) = ([^;]+)/g,
    ),
  ].map((m) => ({ key: m[1], title: m[2].trim() }));
  const finish = facts.get('finish.1');
  const lead = featured[0]?.title ?? 'the month';
  const paragraphs = [
    finish
      ? `${finish.replace(/^Finished/, 'You finished').replace(/\.$/, '')}, and the credits felt earned.`
      : `${lead} set the tone for the month, one evening at a time.`,
    facts.has('g1.about')
      ? `The story clearly landed: you followed every trail it laid out, and the rarest of them did not escape you either.`
      : `Nothing flashy, just steady time with games you already knew you liked.`,
  ];
  const figureIds = [...facts.entries()]
    .filter(([, line]) => line.includes('{figure:'))
    .map(([id]) => id);
  return {
    headline: finish ? `Credits in the pines` : `A month with ${lead}`,
    standfirst: `${lead} at the centre of it, with room left for something new.`,
    narrative: paragraphs,
    vignettes: featured.map((game, index) => ({
      gameId: game.key,
      text:
        index === 0
          ? `The one that defined the month: a story you kept coming back to.`
          : `A quieter companion on the side, picked up between longer evenings.`,
    })),
    moment: facts.has('ach.1.rarest')
      ? { factId: 'ach.1.rarest', text: 'The rarest find of the month, and a satisfying one.' }
      : null,
    numbers: figureIds.slice(0, 3),
    closingLine: 'Some months just click.',
    mood: finish ? 'triumphant' : 'cozy',
  };
};

const fakeYear = (prompt: string): unknown => {
  const facts = factLines(prompt);
  const awards = [...facts.keys()]
    .filter((key) => key.startsWith('award.'))
    .map((key) => key.slice(6));
  return {
    headline: 'The year of the long runs',
    standfirst: 'A slow start, one big journey and a dropped detour.',
    acts: [
      {
        title: 'Into the ash',
        text: 'The year opened with a long walk into Cinder Vale, one evening after another.',
      },
      {
        title: 'Credits in summer',
        text: 'By summer the courier reached the end of the road, and you saw it through.',
      },
      {
        title: 'A detour that ended',
        text: 'In autumn you tried Starfold for a while, and let it go.',
      },
    ],
    awards: awards.map((id) => ({
      id,
      line:
        id === 'most_played'
          ? 'Where most of the year went, and gladly.'
          : id === 'best_buy'
            ? 'Paid off many times over.'
            : 'A highlight worth keeping.',
    })),
    closingLine: 'Not every year needs to be loud.',
    mood: 'grinding',
  };
};

const fakeQuiet = (prompt: string): unknown => {
  const facts = factLines(prompt);
  const ach = facts.get('ach.1');
  const game = /In ([^:]+):/.exec(ach ?? '')?.[1];
  if (game)
    return { line: `A weekend back in ${game}, picking up a handful of trophies along the way.` };
  const buy = /Bought ([^ ]+(?: [^ ]+)?) on/.exec(facts.get('buy.1') ?? '')?.[1];
  return { line: `You picked up ${buy ?? 'something new'} and saved it for later.` };
};

// `delayMs` deja ver el progreso; `rejectFormat` contesta 400 a la salida
// estructurada para ejercer el reintento en texto plano.
export type FakeApi = {
  server: Server;
  calls: { kind: string; structured: boolean }[];
  state: { delayMs: number; rejectFormat: boolean };
};

export const startFakeRecapApi = async (): Promise<FakeApi> => {
  const calls: FakeApi['calls'] = [];
  const state: FakeApi['state'] = { delayMs: 0, rejectFormat: false };
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const payload = JSON.parse(body || '{}') as FakeRequest;
      const system = Array.isArray(payload.system)
        ? payload.system.map((block) => block.text).join('\n')
        : (payload.system ?? '');
      const prompt = payload.messages?.[0]?.content ?? '';
      const kind = system.includes('quiet month')
        ? 'quiet'
        : system.includes('one year')
          ? 'year'
          : system.includes('one month')
            ? 'month'
            : 'other';
      const structured = Boolean(payload.output_config?.format);
      calls.push({ kind, structured });
      if (kind === 'other' || (structured && state.rejectFormat)) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            type: 'error',
            error: { type: 'invalid_request_error', message: 'Fake API' },
          }),
        );
        return;
      }
      const result =
        kind === 'quiet'
          ? fakeQuiet(prompt)
          : kind === 'year'
            ? fakeYear(prompt)
            : fakeMonth(prompt);
      setTimeout(() => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            id: 'msg_fake',
            type: 'message',
            role: 'assistant',
            model: kind === 'quiet' ? 'claude-haiku-5-5' : 'claude-sonnet-5-5',
            content: [{ type: 'text', text: JSON.stringify(result) }],
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage:
              kind === 'quiet'
                ? { input_tokens: 520, output_tokens: 180 }
                : kind === 'year'
                  ? { input_tokens: 3_900, output_tokens: 3_100 }
                  : { input_tokens: 2_700, output_tokens: 2_050 },
          }),
        );
      }, state.delayMs);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, calls, state };
};
