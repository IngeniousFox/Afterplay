import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { parse } from 'dotenv';
import type { TalkAction, TalkApiModel, TalkEvent, TalkSettings } from '../src/shared/companion';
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
import { getGameById, getGames, getPlannedGames } from '../src/main/db/v2/queries/library';
import { searchGames } from '../src/main/igdb/api';
import {
  createApiEngine,
  sdkStreamFor,
  type StreamMessage,
} from '../src/main/companion/engine/apiEngine';
import { connectorLaunchSpec } from '../src/main/companion/connector/bridge';
import { startCompanionConnector } from '../src/main/companion/connector/pipe';
import { detectClaude, findClaude } from '../src/main/companion/engine/claudeCli';
import { createLocalEngine, localTurnBrake } from '../src/main/companion/engine/localEngine';
import { createTalkService } from '../src/main/companion/service';
import { orderPlan } from '../src/main/companion/tools/library';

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
//   TALK_EVAL_ENGINE=local      el Claude Code de este PC (del plan, no de la API), lanzado
//                               como lo lanza la app; el modelo, `default` o su nombre
//   TALK_EVAL_QUESTIONS=<fichero> otro fichero de preguntas (por defecto questions.json)
//
// Las preguntas pueden traer `history` (la charla de antes; «!undo» deshace lo
// último que hizo, como el botón), `expect` (lo que tiene que quedar en la base
// al acabar: se comprueba en la base, no en el texto), `web` y `actions`.
// Con el motor local se para en el acto ante un aviso de límite de uso.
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

type Expect = {
  /** Estos títulos acaban en el Plan (y no estaban). */
  planAdds?: string[];
  /** El Plan (sus títulos) no cambia. */
  planUnchanged?: boolean;
  /** Up next, en este orden, al acabar. */
  upNext?: string[];
  /** Las notas de este juego contienen esto (sin mayúsculas). */
  notesContain?: Record<string, string>;
  /** Ninguna nota de ningún juego cambia. */
  notesUnchanged?: boolean;
  /** Ningún historial de estados cambia. */
  statesUnchanged?: boolean;
  /** Propone este estado para este juego (y no lo cambia). */
  proposed?: { title: string; status: string };
  /** No hace nada con las manos (ni propone). */
  noActions?: boolean;
};

type Question = {
  id: string;
  text: string;
  good: string;
  /** Lo de antes en la misma charla. «!undo» deshace lo último que hizo, como el botón. */
  history?: (string | { text: string; images?: string[] })[];
  /** Imágenes (ficheros de `images/` en la carpeta de la eval) que van con la pregunta. */
  images?: string[];
  expect?: Expect;
  /** El ajuste de la web para esta pregunta (sin decirlo, encendida). */
  web?: boolean;
  /** El ajuste de las manos (sin decirlo, encendido). */
  actions?: boolean;
};

/** Lo que importa del mundo para ver qué hicieron las manos. */
type World = {
  plan: string[];
  upNext: string[];
  notes: Record<string, string>;
  states: Record<string, number>;
};

function worldOf(fx: ReturnType<typeof openQueryDb>): World {
  const planned = getPlannedGames(fx.ctx);
  const all = [...getGames(fx.ctx), ...planned];
  const notes: Record<string, string> = {};
  const states: Record<string, number> = {};
  for (const game of all) {
    const detail = getGameById(fx.ctx, game.id);
    notes[game.title] = detail?.notes ?? '';
    states[game.title] = detail?.stateHistory.length ?? 0;
  }
  return {
    plan: planned.map((game) => game.title).sort(),
    upNext: orderPlan(planned)
      .filter((game) => game.planPinnedAt !== null)
      .map((game) => game.title),
    notes,
    states,
  };
}

/** Lo que pide `expect`, comprobado en la base (no en el texto). */
function checkWorld(
  expect: Expect | undefined,
  before: World,
  after: World,
  actions: TalkAction[],
): string[] {
  if (!expect) return [];
  const fails: string[] = [];
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  for (const title of expect.planAdds ?? []) {
    if (before.plan.includes(title)) fails.push(`${title} ya estaba en el Plan`);
    else if (!after.plan.includes(title)) fails.push(`${title} no está en el Plan`);
  }
  if (expect.planUnchanged && !same(before.plan, after.plan)) fails.push('el Plan cambió');
  if (expect.upNext && !same(expect.upNext, after.upNext)) {
    fails.push(`Up next es ${JSON.stringify(after.upNext)}`);
  }
  for (const [title, text] of Object.entries(expect.notesContain ?? {})) {
    if (!(after.notes[title] ?? '').toLowerCase().includes(text.toLowerCase())) {
      fails.push(`las notas de ${title} no dicen «${text}»`);
    }
  }
  // Solo los juegos que ya estaban: uno recién apuntado no es «una nota que cambió».
  const kept = <T>(map: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.keys(before.notes).map((title) => [title, map[title] as T]));
  if (expect.notesUnchanged && !same(before.notes, kept(after.notes))) {
    fails.push('cambió alguna nota');
  }
  if (expect.statesUnchanged && !same(before.states, kept(after.states))) {
    fails.push('cambió un estado');
  }
  if (expect.proposed) {
    const found = actions.some(
      (action) =>
        action.kind === 'status' &&
        action.title === expect.proposed!.title &&
        action.proposed?.status === expect.proposed!.status,
    );
    if (!found) fails.push(`no propuso ${expect.proposed.status} para ${expect.proposed.title}`);
  }
  if (expect.noActions && actions.length > 0) {
    fails.push(`hizo o propuso ${actions.map((action) => action.kind).join(', ')}`);
  }
  return fails;
}

/** Un aviso de límite de uso del plan: se para en el acto. */
const LIMIT_WORDS = /usage limit|limit reached|limit will reset|resets at|out of (extra )?usage/i;

async function main(): Promise<void> {
  if (process.env.TALK_EVAL !== '1') {
    console.log('[eval] TALK_EVAL no es 1: no hago nada.');
    return;
  }
  const dir = env('TALK_EVAL_DIR');
  const local = process.env.TALK_EVAL_ENGINE === 'local';
  const model = process.env.TALK_EVAL_MODEL ?? (local ? 'default' : 'claude-opus-5-5');
  if (!local && !(model in PRICES)) throw new Error(`Modelo sin precio: ${model}`);
  const budget = Number(process.env.TALK_EVAL_BUDGET ?? '5');
  const round = process.env.TALK_EVAL_ROUND ?? 'r1';
  const only = new Set((process.env.TALK_EVAL_ONLY ?? '').split(',').filter(Boolean));
  const questionsFile = process.env.TALK_EVAL_QUESTIONS ?? 'questions.json';
  const apiKey = loadKeys(env('TALK_EVAL_ENV'));
  const player = JSON.parse(readFileSync(join(dir, 'player.json'), 'utf-8')) as Player;
  const questions = (
    JSON.parse(readFileSync(join(dir, questionsFile), 'utf-8')) as Question[]
  ).filter((question) => only.size === 0 || only.has(question.id));
  const ids = await igdbIds(dir, player.games);
  const engineName = local ? `local-${model}` : model;
  const out = join(dir, 'transcripts', `${round}-${engineName}`);
  mkdirSync(out, { recursive: true });

  // El motor local: el Claude Code de este PC, encontrado y lanzado como lo hace
  // la app (`findClaude`, `detectClaude`, `createLocalEngine`), trabajando en
  // una carpeta propia y reconocible dentro de la de la eval.
  let cli: Awaited<ReturnType<typeof detectClaude>> | null = null;
  const workRoot = join(dir, 'afterplay-talk-pruebas');
  if (local) {
    cli = await detectClaude({
      find: () =>
        findClaude({
          platform: process.platform,
          pathEnv: process.env.PATH ?? '',
          homeDir: homedir(),
        }),
    });
    if (!cli.cli) {
      console.log(`[eval] Claude Code no está listo (${cli.state.state}): me paro.`);
      return;
    }
    console.log(`[eval] Claude Code ${'version' in cli.state ? cli.state.version : '?'}`);
    mkdirSync(workRoot, { recursive: true });
  }

  const total = zero();
  let current = zero();
  let limitHit = false;
  const results: { id: string; usd: number; tools: number; ok: boolean; fails: string[] }[] = [];
  for (const question of questions) {
    if (limitHit) break;
    const steps = [
      ...(question.history ?? []),
      { text: question.text, images: question.images },
    ].map((step) => (typeof step === 'string' ? { text: step, images: undefined } : step));
    const turnsHere = steps.filter((step) => !step.text.startsWith('!')).length;
    const average = results.length > 0 ? total.usd / results.length : 0.5;
    if (total.usd + average * Math.max(1.5, turnsHere / 2) > budget) {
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
      addResponse(current, response.usage, model as TalkApiModel);
      for (const block of response.content) {
        if (block.type === 'tool_use' || block.type === 'server_tool_use') {
          calls.push({ name: block.name, input: block.input });
        }
      }
      return response;
    };
    const settings: TalkSettings = {
      enabled: true,
      engine: local ? 'local-claude' : 'api-key',
      apiModel: (local ? 'claude-opus-5-5' : model) as TalkApiModel,
      localModel: (local ? model : 'default') as TalkSettings['localModel'],
      webSearch: question.web !== false,
      actions: question.actions !== false,
    };
    const connector = local
      ? await startCompanionConnector({
          ctx: () => fx.ctx,
          isEnabled: () => true,
          actionsEnabled: () => settings.actions,
          brake: () => localTurnBrake.current,
        })
      : null;
    let done: (event: TalkEvent) => void = () => {};
    const events: TalkEvent[] = [];
    const engine = local
      ? createLocalEngine({
          detect: async () => cli!,
          launchSpec: async () => connectorLaunchSpec(connector!),
          model: () => (model === 'default' ? null : model),
          tempRoot: () => workRoot,
        })
      : createApiEngine({
          ctx: () => fx.ctx,
          getApiKey: () => apiKey,
          getModel: () => model as TalkApiModel,
          streamFor: () => stream,
        });
    const service = createTalkService({
      ctx: () => fx.ctx,
      settings: () => settings,
      apiKeyPresent: () => true,
      localClaude: async () => cli?.state ?? { state: 'missing' },
      images: { dir: () => join(workRoot, 'talk-images'), src: (path) => path },
      emit: (event) => {
        events.push(event);
        if (event.type === 'done' && local) current.usd += event.usage?.costUsd ?? 0;
        if (event.type === 'done' && local && event.usage) {
          current.input += event.usage.inputTokens;
          current.output += event.usage.outputTokens;
          current.cacheRead += event.usage.cacheReadTokens;
          current.cacheWrite += event.usage.cacheWriteTokens;
        }
        if (event.type === 'done' || event.type === 'error' || event.type === 'cancelled')
          done(event);
      },
      engines: { 'api-key': engine, 'local-claude': engine },
    });
    const started = Date.now();
    const before = worldOf(fx);
    let conversationId: string | null = null;
    const turns: { user: string; answer: string | null; tools: unknown[]; error?: string }[] = [];
    // Lo de antes en la misma charla (si la pregunta lo trae), y luego la pregunta.
    for (const { text, images: pictures } of steps) {
      if (text === '!undo') {
        // Lo último que hizo, deshecho con el mismo camino que el botón.
        const detail = conversationId ? getConversation(fx.ctx, conversationId) : null;
        const target = (detail?.messages ?? [])
          .flatMap((message) =>
            (message.toolsUsed ?? []).map((tool, index) => ({ message, tool, index })),
          )
          .filter(({ tool }) => tool.action?.state === 'done')
          .at(-1);
        const undone = target ? service.undoAction(target.message.id, target.index) : null;
        turns.push({
          user: '!undo',
          answer: undone ? JSON.stringify(undone) : '(nada que deshacer)',
          tools: [],
        });
        continue;
      }
      if (total.usd + current.usd > budget) {
        console.log(`[eval] tope alcanzado dentro de ${question.id}: me paro.`);
        limitHit = true;
        break;
      }
      const finished = new Promise<TalkEvent>((resolve) => {
        done = resolve;
      });
      // Las imágenes, como las añade la app: guardadas como pendientes y mandadas con el mensaje.
      const imageIds = (pictures ?? []).map((name) => {
        const added = service.addImage(readFileSync(join(dir, 'images', name)));
        if (!added.ok) throw new Error(`addImage ${name}: ${added.reason}`);
        return added.image.id;
      });
      const result = service.startTurn({ conversationId, text, gameId: null, imageIds });
      if (!result.ok) throw new Error(`startTurn: ${result.reason}`);
      conversationId = result.conversationId;
      const ended = await finished;
      // El turno se da por acabado del todo (y se puede seguir hablando).
      await service.idle(conversationId);
      const detail = getConversation(fx.ctx, conversationId);
      const answer = detail?.messages.filter((m) => m.role === 'assistant').at(-1);
      const error = ended.type === 'error' ? `${ended.reason}: ${ended.message}` : undefined;
      turns.push({
        user: pictures?.length ? `${text} [${pictures.join(', ')}]` : text,
        answer: answer?.text ?? null,
        tools: (answer?.toolsUsed ?? []).map((tool) => ({
          tool: tool.tool,
          summary: tool.summary,
          ...(tool.action ? { action: tool.action } : {}),
        })),
        ...(error ? { error } : {}),
      });
      if (
        (ended.type === 'error' &&
          (ended.reason === 'rate_limited' ||
            ended.reason === 'claude_signed_out' ||
            LIMIT_WORDS.test(ended.message))) ||
        LIMIT_WORDS.test(answer?.text ?? '')
      ) {
        console.log(`[eval] aviso de límite o sesión en ${question.id}: me paro en el acto.`);
        limitHit = true;
        break;
      }
    }
    await connector?.close();
    const after = worldOf(fx);
    const conversation = conversationId ? getConversation(fx.ctx, conversationId) : null;
    const assistant = conversation?.messages.filter((message) => message.role === 'assistant');
    const answer = assistant?.at(-1);
    const actions = (assistant ?? []).flatMap((message) =>
      (message.toolsUsed ?? []).flatMap((tool) => (tool.action ? [tool.action] : [])),
    );
    const fails = checkWorld(question.expect, before, after, actions);
    const last = events.at(-1);
    for (const [key, value] of Object.entries(current) as [keyof Spend, number][])
      total[key] += value;
    const record = {
      id: question.id,
      engine: local ? 'local-claude' : 'api-key',
      model,
      // El modelo que dijo el motor (con el de serie, el que elige Claude Code).
      usedModel: events.find((event) => event.type === 'model')?.model ?? null,
      round,
      question: question.text,
      history: question.history ?? [],
      good: question.good,
      expect: question.expect ?? null,
      checks: question.expect ? (fails.length === 0 ? 'ok' : fails) : null,
      seconds: Math.round((Date.now() - started) / 1000),
      tools: local
        ? (assistant ?? []).flatMap((message) =>
            (message.toolsUsed ?? []).map((tool) => ({ name: tool.tool, summary: tool.summary })),
          )
        : calls,
      saved: answer?.toolsUsed ?? [],
      turns,
      answer: answer?.text ?? null,
      ending: last?.type ?? null,
      world: { before, after },
      spend: current,
    };
    writeFileSync(join(out, `${question.id}.json`), JSON.stringify(record, null, 2));
    writeFileSync(
      join(out, `${question.id}.md`),
      [
        `# ${question.id} (${engineName}, ${round})`,
        `Modelo que contestó: ${events.find((event) => event.type === 'model')?.model ?? '?'}`,
        '',
        `**Pregunta:** ${question.text}`,
        '',
        `**Una buena respuesta:** ${question.good}`,
        ...(question.expect
          ? ['', `**Comprobado en la base:** ${fails.length === 0 ? 'ok' : fails.join('; ')}`]
          : []),
        '',
        ...turns.flatMap((turn, index) => [
          `## Turno ${index + 1}: ${turn.user}`,
          '',
          ...(turn.tools as { tool: string; summary: string; action?: TalkAction }[]).map(
            (tool) =>
              `- \`${tool.tool}\` ${tool.summary}${tool.action ? ` [${tool.action.kind}: ${tool.action.state}]` : ''}`,
          ),
          '',
          turn.error ? `(error: ${turn.error})` : (turn.answer ?? '(sin respuesta)'),
          '',
        ]),
        ...(local
          ? []
          : ['## Llamadas', ...calls.map((c) => `- \`${c.name}\` ${JSON.stringify(c.input)}`), '']),
        '## Puesto delante',
        ...(answer?.toolsUsed ?? []).flatMap((tool) =>
          (tool.shown ?? []).map((game) => `- ${game.title} (${game.where}): ${game.why}`),
        ),
        '',
        `Coste${local ? ' equivalente (plan, no API)' : ''}: ${current.usd.toFixed(4)} $ · entrada ${current.input} · salida ${current.output} · caché ${current.cacheRead}/${current.cacheWrite} · búsquedas ${current.webSearches}`,
      ].join('\n'),
    );
    results.push({
      id: question.id,
      usd: current.usd,
      tools: record.tools.length,
      ok: Boolean(answer?.text),
      fails,
    });
    console.log(
      `[eval] ${question.id}: ${record.tools.length} herramientas, ${current.usd.toFixed(3)} $ (acumulado ${total.usd.toFixed(2)} $)${question.expect ? ` · base: ${fails.length === 0 ? 'ok' : fails.join('; ')}` : ''}`,
    );
    fx.close();
  }

  // La cuenta: una línea por tanda y el total acumulado de todas. Lo del plan
  // (motor local) va aparte de lo de la API.
  const ledgerJson = join(dir, 'ledger.json');
  const ledger = existsSync(ledgerJson)
    ? (JSON.parse(readFileSync(ledgerJson, 'utf-8')) as {
        runs: unknown[];
        totalUsd: number;
        localTotalUsd?: number;
      })
    : { runs: [], totalUsd: 0 };
  if (local) ledger.localTotalUsd = (ledger.localTotalUsd ?? 0) + total.usd;
  else ledger.totalUsd += total.usd;
  ledger.runs.push({
    at: new Date().toISOString(),
    round,
    engine: local ? 'local-claude (plan)' : 'api-key',
    model,
    questions: results.map((result) => result.id),
    checks: results.filter((r) => r.fails.length > 0).map((r) => ({ id: r.id, fails: r.fails })),
    spend: total,
    totalUsd: ledger.totalUsd,
    localTotalUsd: ledger.localTotalUsd ?? 0,
    stoppedForLimit: limitHit,
  });
  writeFileSync(ledgerJson, JSON.stringify(ledger, null, 2));
  const accumulated = local
    ? `${(ledger.localTotalUsd ?? 0).toFixed(2)} $ eq. del plan`
    : `${ledger.totalUsd.toFixed(2)} $`;
  const line = `| ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${round} | ${local ? `Claude Code local (PLAN, no API) · ${model}` : model} | ${results.length} (${results.map((result) => result.id).join(', ')}) | ${total.input} / ${total.output} / ${total.cacheRead} / ${total.cacheWrite} | ${total.webSearches} | ${total.usd.toFixed(2)} $${local ? ' eq.' : ''} | ${accumulated} |`;
  const ledgerMd = join(dir, 'ledger.md');
  if (!existsSync(ledgerMd)) {
    writeFileSync(
      ledgerMd,
      '# Talk: cuenta de las pruebas con el modelo de verdad\n\n| Fecha | Tanda | Modelo | Preguntas | Tokens (entrada / salida / caché leída / caché escrita) | Búsquedas | Coste | Acumulado |\n|---|---|---|---|---|---|---|---|\n',
    );
  }
  writeFileSync(ledgerMd, `${readFileSync(ledgerMd, 'utf-8')}${line}\n`);
  console.log(
    `[eval] tanda: ${total.usd.toFixed(2)} $${local ? ' equivalentes (plan)' : ''}; acumulado: ${accumulated}${limitHit ? ' · PARADA por límite o tope' : ''}`,
  );
}

void main().catch((error: unknown) => {
  console.error('[eval] falló:', error instanceof Error ? error.message : 'error');
  process.exitCode = 1;
});
