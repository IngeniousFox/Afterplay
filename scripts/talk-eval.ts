import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { parse } from 'dotenv';
import type { TalkApiModel, TalkEvent, TalkSettings } from '../src/shared/companion';
import { addNote, getConversation, recordCall } from '../src/main/db/v2/queries/companion';
import {
  openQueryDb,
  seedCatalog,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  seedUnlock,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import { searchGames } from '../src/main/igdb/api';
import {
  createApiEngine,
  sdkStreamFor,
  type StreamMessage,
} from '../src/main/companion/engine/apiEngine';
import { createTalkService } from '../src/main/companion/service';

// LAS PRUEBAS DE TALK CONTRA EL MODELO DE VERDAD (aprobadas, con cuenta). No
// corre en la batería normal: solo con TALK_EVAL=1. El motor de la API de
// verdad (el mismo `createTalkService` y `createApiEngine` de la app), la web
// encendida y el catálogo de verdad, contra una biblioteca de pruebas en una
// base EN MEMORIA: un jugador inventado con juegos conocidos de verdad. La
// biblioteca y las preguntas viven FUERA del repositorio (el repositorio es
// público y no lleva títulos reales), igual que lo que escribe: transcripciones
// y la cuenta (`ledger.md`).
//
//   TALK_EVAL=1                 sin esto, no hace nada
//   TALK_EVAL_ENV=<ruta>        el .env con ANTHROPIC_API_KEY y las de IGDB (nunca se imprimen)
//   TALK_EVAL_DIR=<carpeta>     player.json, questions.json; ahí escribe
//   TALK_EVAL_MODEL=claude-opus-5-5 | claude-sonnet-5-5
//   TALK_EVAL_BUDGET=<dólares>  el tope de ESTA tanda (se para antes de pasarlo)
//   TALK_EVAL_ONLY=q01,q07      solo esas preguntas
//   TALK_EVAL_ROUND=r1          el nombre de la tanda (carpeta de transcripciones)
//
// npx tsx scripts/talk-eval.ts

/** Precios de lista por millón de tokens (los del encargo) y por búsqueda. */
const PRICES: Record<
  'claude-opus-5-5' | 'claude-sonnet-5-5',
  { in: number; out: number; read: number }
> = {
  'claude-opus-5-5': { in: 4, out: 20, read: 0.2 },
  'claude-sonnet-5-5': { in: 2, out: 10, read: 0.1 },
};
const WEB_SEARCH_USD = 10 / 1000;
const DAY = 24 * 60 * 60 * 1000;

type PlayerGame = {
  title: string;
  year?: number;
  genres?: string[];
  hltb?: [number | null, number | null, number | null];
  status: 'finished' | 'dropped' | 'playing' | 'on_hold' | 'plan' | 'unplayed';
  /** Hace cuántos días empezó / acabó (o lo dejó). */
  started?: number;
  ended?: number;
  /** Sesiones repartidas entre `started` y `ended` (o hoy), de tantas horas. */
  sessions?: { count: number; hours: number };
  pinned?: boolean;
  planNote?: string;
  notes?: string;
  spend?: [number, number][];
  rating?: 1 | 2 | 3 | 4 | 5;
  achievements?: {
    unlocked: [string, string | null, number, number | null][];
    locked?: [string, string | null, number | null, boolean?][];
  };
};

type Player = {
  games: PlayerGame[];
  notes: {
    section: 'pulls_you_in' | 'wears_you_out' | 'where_you_are';
    text: string;
    origin?: 'talk' | 'sessions' | 'user';
  }[];
  calls?: {
    title: string;
    stance: 'will_like' | 'wont_like' | 'unsure';
    statement: string;
    daysAgo: number;
  }[];
};

type Question = { id: string; text: string; good: string; history?: string[] };

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}.`);
  return value;
};

/** Las claves del fichero, al entorno de ESTE proceso; nunca se imprimen (solo su longitud). */
function loadKeys(path: string): string {
  const parsed = parse(readFileSync(path, 'utf-8'));
  const key = parsed.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error('No ANTHROPIC_API_KEY in the env file.');
  for (const name of ['TWITCH_CLIENT_ID', 'TWITCH_CLIENT_SECRET'] as const) {
    const value = parsed[name]?.trim();
    if (value) process.env[name] = value;
  }
  console.log(
    `[eval] claves: anthropic ${key.length} caracteres, twitch id ${process.env.TWITCH_CLIENT_ID?.length ?? 0}, secreto ${process.env.TWITCH_CLIENT_SECRET?.length ?? 0}`,
  );
  return key;
}

/** Los ids de catálogo de los juegos del jugador, buscados una vez y guardados aparte. */
async function igdbIds(dir: string, games: readonly PlayerGame[]): Promise<Map<string, number>> {
  const path = join(dir, 'igdb-ids.json');
  const known: Record<string, number | null> = existsSync(path)
    ? (JSON.parse(readFileSync(path, 'utf-8')) as Record<string, number | null>)
    : {};
  for (const game of games) {
    if (game.title in known) continue;
    try {
      const hits = await searchGames(game.title);
      const fold = (text: string): string =>
        text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
      const exact = hits.filter((hit) => fold(hit.title) === fold(game.title));
      const pick =
        exact.find((hit) => game.year === undefined || hit.releaseYear === game.year) ??
        exact[0] ??
        null;
      known[game.title] = pick?.igdbId ?? null;
    } catch {
      known[game.title] = null;
    }
  }
  writeFileSync(path, JSON.stringify(known, null, 2));
  return new Map(
    Object.entries(known).filter((entry): entry is [string, number] => entry[1] !== null),
  );
}

function seedPlayer(
  fx: ReturnType<typeof openQueryDb>,
  player: Player,
  ids: Map<string, number>,
): void {
  const now = Date.now();
  const at = (daysAgo: number, hour = 21): Date => {
    const date = new Date(now - daysAgo * DAY);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const byTitle = new Map<string, string>();
  for (const game of player.games) {
    const planned = game.status === 'plan';
    const gameId = seedGame(fx.ctx, {
      title: game.title,
      igdbId: ids.get(game.title) ?? null,
      addedAt: at((game.started ?? 30) + 10),
      notes: game.notes ?? null,
      ...(planned
        ? {
            planned: {
              plannedAt: at(game.started ?? 60),
              pinnedAt: game.pinned ? at(5) : null,
              note: game.planNote ?? null,
            },
          }
        : {}),
      metadata: {
        releaseYear: game.year ?? null,
        genres: game.genres ?? null,
        hltbMain: game.hltb?.[0] ?? null,
        hltbMainExtras: game.hltb?.[1] ?? null,
        hltbCompletionist: game.hltb?.[2] ?? null,
      },
    });
    byTitle.set(game.title, gameId);
    if (planned || game.status === 'unplayed') continue;
    const playthrough = seedPlaythrough(fx.ctx, {
      gameId,
      ...(game.rating ? { rating: game.rating } : {}),
    });
    const started = game.started ?? 30;
    const ended = game.ended ?? 0;
    seedStateEvent(fx.ctx, {
      playthroughId: playthrough,
      type: 'started',
      occurredAt: at(started, 20),
    });
    const sessions = game.sessions ?? { count: 4, hours: 1.5 };
    for (let index = 0; index < sessions.count; index++) {
      const daysAgo =
        sessions.count === 1
          ? started
          : started - ((started - ended) * index) / (sessions.count - 1);
      const startedAt = at(Math.max(ended, daysAgo), 21);
      seedSession(fx.ctx, {
        playthroughId: playthrough,
        startedAt,
        endedAt: new Date(startedAt.getTime() + sessions.hours * 60 * 60 * 1000),
      });
    }
    const ending = { finished: 'completed', dropped: 'dropped', on_hold: 'on_hold' } as const;
    if (game.status in ending) {
      seedStateEvent(fx.ctx, {
        playthroughId: playthrough,
        type: ending[game.status as keyof typeof ending],
        occurredAt: at(ended, 23),
      });
    }
    for (const [daysAgo, amount] of game.spend ?? []) {
      seedSpendEvent(fx.ctx, { gameId, amount, occurredAt: at(daysAgo, 12) });
    }
    if (game.achievements) {
      const unlocked = game.achievements.unlocked;
      const locked = game.achievements.locked ?? [];
      seedCatalog(fx.ctx, {
        gameId,
        items: [
          ...unlocked.map(([name, description, , rarity], index) => ({
            apiName: `U${index}`,
            displayName: name,
            description,
            globalPercent: rarity,
          })),
          ...locked.map(([name, description, rarity, hidden], index) => ({
            apiName: `L${index}`,
            displayName: name,
            description,
            globalPercent: rarity,
            hidden: hidden === true,
          })),
        ],
      });
      unlocked.forEach(([, , daysAgo], index) =>
        seedUnlock(fx.ctx, { gameId, apiName: `U${index}`, unlockedAt: at(daysAgo, 22) }),
      );
    }
  }
  for (const note of player.notes) {
    addNote(fx.ctx, { text: note.text, section: note.section, originKind: note.origin ?? 'talk' });
  }
  for (const call of player.calls ?? []) {
    const gameId = byTitle.get(call.title);
    recordCall(
      { ...fx.ctx, now: () => at(call.daysAgo, 12) },
      gameId
        ? { gameId, stance: call.stance, statement: call.statement }
        : { title: call.title, stance: call.stance, statement: call.statement },
    );
  }
}

type Spend = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  webSearches: number;
  usd: number;
};

const zero = (): Spend => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  webSearches: 0,
  usd: 0,
});

function addResponse(spend: Spend, usage: Anthropic.Usage, model: TalkApiModel): number {
  const price = PRICES[model as keyof typeof PRICES];
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  const usd =
    (usage.input_tokens * price.in +
      usage.output_tokens * price.out +
      (usage.cache_read_input_tokens ?? 0) * price.read +
      (usage.cache_creation_input_tokens ?? 0) * price.in * 1.25) /
      1_000_000 +
    searches * WEB_SEARCH_USD;
  spend.input += usage.input_tokens;
  spend.output += usage.output_tokens;
  spend.cacheRead += usage.cache_read_input_tokens ?? 0;
  spend.cacheWrite += usage.cache_creation_input_tokens ?? 0;
  spend.webSearches += searches;
  spend.usd += usd;
  return usd;
}

async function main(): Promise<void> {
  if (process.env.TALK_EVAL !== '1') {
    console.log('[eval] TALK_EVAL no es 1: no hago nada.');
    return;
  }
  const dir = env('TALK_EVAL_DIR');
  const model = (process.env.TALK_EVAL_MODEL ?? 'claude-opus-5-5') as TalkApiModel;
  if (!(model in PRICES)) throw new Error(`Modelo sin precio: ${model}`);
  const budget = Number(process.env.TALK_EVAL_BUDGET ?? '5');
  const round = process.env.TALK_EVAL_ROUND ?? 'r1';
  const only = new Set((process.env.TALK_EVAL_ONLY ?? '').split(',').filter(Boolean));
  const apiKey = loadKeys(env('TALK_EVAL_ENV'));
  const player = JSON.parse(readFileSync(join(dir, 'player.json'), 'utf-8')) as Player;
  const questions = (
    JSON.parse(readFileSync(join(dir, 'questions.json'), 'utf-8')) as Question[]
  ).filter((question) => only.size === 0 || only.has(question.id));
  const ids = await igdbIds(dir, player.games);
  const out = join(dir, 'transcripts', `${round}-${model}`);
  mkdirSync(out, { recursive: true });

  const total = zero();
  let current = zero();
  const results: { id: string; usd: number; tools: number; ok: boolean }[] = [];
  for (const question of questions) {
    const average = results.length > 0 ? total.usd / results.length : 0.5;
    if (total.usd + average * 1.5 > budget) {
      console.log(
        `[eval] me paro antes de ${question.id}: ${total.usd.toFixed(2)} $ de ${budget} $.`,
      );
      break;
    }
    // Cada pregunta, una charla nueva en una biblioteca recién sembrada.
    const fx = openQueryDb({ realClock: true });
    seedPlayer(fx, player, ids);
    current = zero();
    const calls: { name: string; input: unknown }[] = [];
    const stream: StreamMessage = async (params, options) => {
      if (total.usd + current.usd > budget) throw new Error('budget');
      const response = await sdkStreamFor(apiKey)(params, options);
      addResponse(current, response.usage, model);
      for (const block of response.content) {
        if (block.type === 'tool_use' || block.type === 'server_tool_use') {
          calls.push({ name: block.name, input: block.input });
        }
      }
      return response;
    };
    const settings: TalkSettings = {
      enabled: true,
      engine: 'api-key',
      apiModel: model,
      localModel: 'default',
      webSearch: true,
    } as TalkSettings;
    let done: (event: TalkEvent) => void = () => {};
    const events: TalkEvent[] = [];
    const service = createTalkService({
      ctx: () => fx.ctx,
      settings: () => settings,
      apiKeyPresent: () => true,
      localClaude: async () => ({ state: 'missing' }),
      emit: (event) => {
        events.push(event);
        if (event.type === 'done' || event.type === 'error' || event.type === 'cancelled')
          done(event);
      },
      engines: {
        'api-key': createApiEngine({
          ctx: () => fx.ctx,
          getApiKey: () => apiKey,
          getModel: () => model,
          streamFor: () => stream,
        }),
        'local-claude': createApiEngine({
          ctx: () => fx.ctx,
          getApiKey: () => undefined,
          getModel: () => model,
        }),
      },
    });
    const started = Date.now();
    let conversationId: string | null = null;
    // Lo de antes en la misma charla (si la pregunta lo trae), y luego la pregunta.
    for (const text of [...(question.history ?? []), question.text]) {
      const finished = new Promise<TalkEvent>((resolve) => {
        done = resolve;
      });
      const result = service.startTurn({ conversationId, text, gameId: null });
      if (!result.ok) throw new Error(`startTurn: ${result.reason}`);
      conversationId = result.conversationId;
      await finished;
    }
    const last = events.at(-1);
    const conversation = conversationId ? getConversation(fx.ctx, conversationId) : null;
    const answer = conversation?.messages.filter((message) => message.role === 'assistant').at(-1);
    for (const [key, value] of Object.entries(current) as [keyof Spend, number][])
      total[key] += value;
    const record = {
      id: question.id,
      model,
      round,
      question: question.text,
      history: question.history ?? [],
      good: question.good,
      seconds: Math.round((Date.now() - started) / 1000),
      tools: calls,
      saved: answer?.toolsUsed ?? [],
      answer: answer?.text ?? null,
      ending: last?.type ?? null,
      spend: current,
    };
    writeFileSync(join(out, `${question.id}.json`), JSON.stringify(record, null, 2));
    writeFileSync(
      join(out, `${question.id}.md`),
      [
        `# ${question.id} (${model}, ${round})`,
        '',
        `**Pregunta:** ${question.text}`,
        '',
        `**Una buena respuesta:** ${question.good}`,
        '',
        '## Herramientas',
        ...calls.map((call) => `- \`${call.name}\` ${JSON.stringify(call.input)}`),
        '',
        '## Respuesta',
        '',
        answer?.text ?? '(sin respuesta)',
        '',
        '## Puesto delante',
        ...(answer?.toolsUsed ?? []).flatMap((tool) =>
          (tool.shown ?? []).map((game) => `- ${game.title} (${game.where}): ${game.why}`),
        ),
        '',
        `Coste: ${current.usd.toFixed(4)} $ · entrada ${current.input} · salida ${current.output} · caché ${current.cacheRead}/${current.cacheWrite} · búsquedas ${current.webSearches}`,
      ].join('\n'),
    );
    results.push({
      id: question.id,
      usd: current.usd,
      tools: calls.length,
      ok: Boolean(answer?.text),
    });
    console.log(
      `[eval] ${question.id}: ${calls.length} herramientas, ${current.usd.toFixed(3)} $ (acumulado ${total.usd.toFixed(2)} $)`,
    );
    fx.close();
  }

  // La cuenta: una línea por tanda y el total acumulado de todas.
  const ledgerJson = join(dir, 'ledger.json');
  const ledger = existsSync(ledgerJson)
    ? (JSON.parse(readFileSync(ledgerJson, 'utf-8')) as { runs: unknown[]; totalUsd: number })
    : { runs: [], totalUsd: 0 };
  ledger.totalUsd += total.usd;
  ledger.runs.push({
    at: new Date().toISOString(),
    round,
    model,
    questions: results.map((result) => result.id),
    spend: total,
    totalUsd: ledger.totalUsd,
  });
  writeFileSync(ledgerJson, JSON.stringify(ledger, null, 2));
  const line = `| ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${round} | ${model} | ${results.length} (${results.map((result) => result.id).join(', ')}) | ${total.input} / ${total.output} / ${total.cacheRead} / ${total.cacheWrite} | ${total.webSearches} | ${total.usd.toFixed(2)} $ | ${ledger.totalUsd.toFixed(2)} $ |`;
  const ledgerMd = join(dir, 'ledger.md');
  if (!existsSync(ledgerMd)) {
    writeFileSync(
      ledgerMd,
      '# Talk: cuenta de las pruebas con el modelo de verdad\n\n| Fecha | Tanda | Modelo | Preguntas | Tokens (entrada / salida / caché leída / caché escrita) | Búsquedas | Coste | Acumulado |\n|---|---|---|---|---|---|---|---|\n',
    );
  }
  writeFileSync(ledgerMd, `${readFileSync(ledgerMd, 'utf-8')}${line}\n`);
  console.log(
    `[eval] tanda: ${total.usd.toFixed(2)} $; acumulado: ${ledger.totalUsd.toFixed(2)} $`,
  );
}

void main().catch((error: unknown) => {
  console.error('[eval] falló:', error instanceof Error ? error.message : 'error');
  process.exitCode = 1;
});
