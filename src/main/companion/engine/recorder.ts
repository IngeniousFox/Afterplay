import {
  TALK_TOOL_GAMES_MAX,
  TALK_TOOL_SOURCES_MAX,
  TALK_WEB_FETCH_TOOL,
  TALK_WEB_SEARCH_TOOL,
  cleanSource,
  cleanSources,
  TALK_STATUS_PROPOSALS,
  type TalkAction,
  type TalkActionKind,
  type TalkStatusProposal,
  type TalkShownGame,
  type TalkToolGame,
  type TalkToolSource,
} from '../../../shared/companion';
import { formatDayMonthYear } from '../../../shared/format';
import type { TalkToolUse } from '../../db/v2/schema';
import type { EngineEvent } from './types';

// Lo que queda de cada herramienta consultada en un turno: una línea para la
// persona («Looked at …») y los eventos del cuaderno. Lo usan los dos motores,
// así que los dos cuentan lo mismo del mismo uso. Nunca se guarda la respuesta
// cruda de la herramienta: solo el resumen y los ids del cuaderno.

/** El prefijo con el que Claude Code nombra las herramientas del conector. */
export const MCP_TOOL_PREFIX = 'mcp__afterplay__';

export const bareToolName = (name: string): string =>
  name.startsWith(MCP_TOOL_PREFIX) ? name.slice(MCP_TOOL_PREFIX.length) : name;

type Json = Record<string, unknown>;

type WebTool = typeof TALK_WEB_SEARCH_TOOL | typeof TALK_WEB_FETCH_TOOL;

/** Páginas de una búsqueda que se miran al cruzar con las citas (se guardan menos). */
const PAGES_KEPT = 20;

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const quote = (value: string, max = 40): string =>
  `"${value.length > max ? `${value.slice(0, max - 1)}…` : value}"`;

/** El sitio de una dirección http/https («example.com»), o null. */
const siteOf = (url: unknown): string | null => {
  const source = cleanSource(null, url);
  return source ? new URL(source.url).hostname.replace(/^www\./, '') : null;
};

/** Una línea que una persona entiende. Sin datos que no estén ya en la conversación. */
export function summariseTool(name: string, input: Json, output: Json | null): string {
  switch (name) {
    case 'search_library': {
      // Con un estado solo mira la biblioteca; si no, biblioteca y Plan.
      const where = str(input.status) ? 'the library' : 'the library and the Plan';
      const parts = [`Searched ${where}`];
      const query = str(input.query);
      if (query) parts.push(`for ${quote(query)}`);
      const status = str(input.status);
      if (status) parts.push(`(${status.replace('_', ' ')})`);
      const genre = str(input.genre);
      if (genre) parts.push(`in ${genre}`);
      return parts.join(' ');
    }
    case 'get_game':
      return `Looked at ${str(output?.title) ?? 'a game'}`;
    case 'recent_activity':
      return `Checked the last ${typeof input.days === 'number' ? input.days : 14} days`;
    case 'plan': {
      const query = str(input.query);
      if (query) return `Searched the Plan for ${quote(query)}`;
      return typeof input.offset === 'number' && input.offset > 0
        ? `Looked further down the Plan`
        : 'Looked at the Plan';
    }
    case TALK_WEB_SEARCH_TOOL: {
      const query = str(input.query);
      return query ? `Searched the web for ${quote(query, 60)}` : 'Searched the web';
    }
    case TALK_WEB_FETCH_TOOL: {
      const site = siteOf(input.url);
      return site ? `Read ${site}` : 'Read a page';
    }
    case 'finished_games':
      return `Checked what you finished from ${str(input.from) ?? '?'} to ${str(input.to) ?? '?'}`;
    case 'taste_facts':
      return 'Read your taste facts';
    case 'list_notes':
      return 'Read the notebook';
    case 'add_note':
      return 'Wrote a note';
    case 'rewrite_note':
      return 'Rewrote a note';
    case 'confirm_note':
      return 'Confirmed a note is still true';
    case 'remove_note':
      return 'Removed a note';
    case 'list_calls':
      return 'Looked at past calls';
    case 'record_call':
      return `Recorded a call on ${str(output?.title) ?? str(input.title) ?? 'a game'}`;
    case 'resolve_call':
      return `Marked a call as ${str(input.resolution) ?? 'resolved'}`;
    case 'search_catalog': {
      const query = str(input.query);
      return query ? `Searched the catalogue for ${quote(query)}` : 'Searched the catalogue';
    }
    case 'catalog_game':
      return `Looked up ${str(output?.title) ?? 'a game'} in the catalogue`;
    case 'saga':
      return `Looked at the series of ${str(output?.game) ?? 'a game'}`;
    case 'coming_up':
      return 'Checked what is coming up';
    case 'achievements':
      return `Checked the achievements of ${str(output?.title) ?? 'a game'}`;
    case 'my_numbers': {
      if (input.allTime === true) return 'Checked your numbers for all time';
      if (typeof input.year === 'number') return `Checked your numbers for ${input.year}`;
      const day = (value: unknown): string => {
        const text = str(value);
        return text && /^\d{4}-\d{2}-\d{2}$/.test(text)
          ? formatDayMonthYear(new Date(`${text}T00:00:00`))
          : '?';
      };
      return `Checked your numbers from ${day(input.from)} to ${day(input.to)}`;
    }
    case 'show_games': {
      const count = Array.isArray(input.games) ? input.games.length : 0;
      return `Showed you ${count} ${count === 1 ? 'game' : 'games'}`;
    }
    case 'add_to_plan': {
      const action = output?.action as Json | undefined;
      if (action) return `Added ${str(action.title) ?? 'a game'} to your Plan`;
      const title = str(output?.title);
      return title
        ? `${title} was already in your ${str(output?.alreadyIn) ?? 'Plan'}`
        : 'Tried to add a game to your Plan';
    }
    case 'pin_up_next': {
      const action = output?.action as Json | undefined;
      const title = str(action?.title) ?? str(output?.title) ?? 'a game';
      if (!action)
        return `${title} was already ${input.pinned === false ? 'out of' : 'in'} Up next`;
      return input.pinned === false ? `Took ${title} out of Up next` : `Pinned ${title} to Up next`;
    }
    case 'order_up_next':
      return output?.action ? 'Reordered Up next' : 'Up next was already in that order';
    case 'add_game_note': {
      const action = output?.action as Json | undefined;
      return `Added to the notes of ${str(action?.title) ?? 'a game'}`;
    }
    case 'propose_status': {
      const action = output?.action as Json | undefined;
      return `Proposed ${str(action?.detail) ?? 'a status'} for ${str(action?.title) ?? 'a game'}`;
    }
    default:
      return `Used ${name}`;
  }
}

/**
 * Los juegos de la biblioteca que leyó o tocó una herramienta, sacados de su
 * propia respuesta (que ya trae id y título: ni una consulta más). En el orden
 * en que los devolvió, sin repetir y como mucho TALK_TOOL_GAMES_MAX. Un juego
 * sin título en la respuesta es uno que ya no está en la biblioteca: fuera.
 */
export function gamesOfTool(name: string, output: Json | null): TalkToolGame[] {
  if (!output) return [];
  const games: TalkToolGame[] = [];
  const seen = new Set<string>();
  const add = (idValue: unknown, titleValue: unknown): void => {
    const id = str(idValue);
    const title = str(titleValue);
    if (!id || !title || seen.has(id) || games.length >= TALK_TOOL_GAMES_MAX) return;
    seen.add(id);
    games.push({ id, title });
  };
  const list = (value: unknown): Json[] =>
    Array.isArray(value)
      ? value.filter((item): item is Json => typeof item === 'object' && item !== null)
      : [];
  switch (name) {
    case 'get_game':
      add(output.id, output.title);
      break;
    case 'search_library':
    case 'plan':
    case 'finished_games':
      for (const game of list(output.games)) add(game.id, game.title);
      break;
    case 'recent_activity':
      for (const evening of list(output.evenings)) {
        for (const game of list(evening.games)) add(game.id, game.title);
      }
      for (const change of list(output.statusChanges)) add(change.id, change.title);
      break;
    case 'record_call':
    case 'resolve_call':
      // Solo si el pronóstico va enganchado a un juego de la biblioteca.
      add(output.gameId, output.title);
      break;
    case 'my_numbers':
      for (const game of list(output.topGames)) add(game.id, game.title);
      break;
    case 'add_to_plan':
    case 'pin_up_next':
    case 'add_game_note':
    case 'propose_status': {
      const action = output.action as Json | undefined;
      if (action) add(action.gameId, action.title);
      else add(output.id, output.title);
      break;
    }
    case 'show_games':
      // Los suyos (biblioteca o Plan) cuentan como mirados; los de fuera, no.
      for (const game of list(output.shown)) {
        if (game.where === 'library' || game.where === 'plan') add(game.id, game.title);
      }
      break;
    default:
      break;
  }
  return games;
}

/**
 * Los juegos que `show_games` puso delante del jugador, tal como los devolvió
 * (los que no encontró se quedan fuera). En su orden y sin repetir.
 */
export function shownOfTool(name: string, output: Json | null): TalkShownGame[] {
  if (name !== 'show_games' || !output || !Array.isArray(output.shown)) return [];
  const out: TalkShownGame[] = [];
  const seen = new Set<string>();
  for (const raw of output.shown) {
    if (typeof raw !== 'object' || raw === null) continue;
    const game = raw as Json;
    const where = game.where;
    const title = str(game.title);
    if ((where !== 'library' && where !== 'plan' && where !== 'outside') || !title) continue;
    const gameId = where === 'outside' ? null : str(game.id);
    const externalId = str(game.externalId);
    const key = gameId ?? externalId ?? title;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      where,
      gameId,
      externalId,
      title,
      year: typeof game.year === 'number' ? game.year : null,
      genres: Array.isArray(game.genres)
        ? game.genres.filter((genre): genre is string => typeof genre === 'string').slice(0, 3)
        : [],
      coverUrl: where === 'outside' ? str(game.coverUrl) : null,
      why: str(game.why) ?? '',
    });
  }
  return out;
}

const ACTION_KINDS: readonly TalkActionKind[] = [
  'add_to_plan',
  'pin',
  'unpin',
  'order',
  'note',
  'status',
];
const HAND_TOOL_NAMES = new Set([
  'add_to_plan',
  'pin_up_next',
  'order_up_next',
  'add_game_note',
  'propose_status',
]);

/**
 * Lo hecho o propuesto por una de las manos, tal como lo devolvió (las
 * herramientas del registro: por el conector llega como texto JSON). Solo
 * campos conocidos y con su forma; si no, nada.
 */
export function actionOfTool(name: string, output: Json | null): TalkAction | null {
  if (!HAND_TOOL_NAMES.has(name) || !output) return null;
  const raw = output.action;
  if (typeof raw !== 'object' || raw === null) return null;
  const action = raw as Json;
  const kind = action.kind as TalkActionKind;
  const gameId = str(action.gameId);
  const title = typeof action.title === 'string' ? action.title : null;
  if (!ACTION_KINDS.includes(kind) || !gameId || title === null) return null;
  const strings = (value: unknown): string[] | undefined =>
    Array.isArray(value) && value.every((item) => typeof item === 'string')
      ? [...(value as string[])]
      : undefined;
  const out: TalkAction = {
    kind,
    gameId,
    title,
    detail: typeof action.detail === 'string' ? action.detail : null,
    state: kind === 'status' ? 'proposed' : 'done',
  };
  const before = strings(action.upNextBefore);
  if (before && (kind === 'pin' || kind === 'unpin' || kind === 'order')) out.upNextBefore = before;
  const after = strings(action.upNextAfter);
  if (after && kind === 'order') out.upNextAfter = after;
  if (kind === 'note') {
    if (typeof action.appended !== 'string' || action.appended === '') return null;
    out.appended = action.appended;
  }
  if (kind === 'status') {
    const proposed = action.proposed as Json | undefined;
    const status = proposed?.status;
    if (
      typeof status !== 'string' ||
      !(TALK_STATUS_PROPOSALS as readonly string[]).includes(status)
    ) {
      return null;
    }
    out.proposed = {
      status: status as TalkStatusProposal,
      note: typeof proposed?.note === 'string' ? proposed.note : null,
      ...(typeof proposed?.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(proposed.on)
        ? { on: proposed.on }
        : {}),
    };
  }
  return out;
}

/** Acumula lo de un turno: herramientas, notas usadas y eventos. */
export class TurnRecorder {
  readonly toolsUsed: TalkToolUse[] = [];
  private readonly notes = new Set<string>();
  /** Lo que hizo en la web en el turno (búsquedas y páginas), por el id de su llamada. */
  private readonly web = new Map<
    string,
    { kind: WebTool; entry: TalkToolUse; done: boolean; pages: TalkToolSource[] }
  >();

  constructor(private readonly emit: (event: EngineEvent) => void) {}

  get notesUsed(): string[] {
    return [...this.notes];
  }

  /**
   * Una búsqueda en la web o una página que empieza (la API o Claude Code ya
   * dijeron qué buscan o qué abren): se cuenta YA, para que la frase de
   * actividad diga «Searching the web…» o «Reading <sitio>…» mientras tanto.
   * Su resultado llega después (`finishWeb`). La misma llamada dos veces (el
   * bloque en vivo y luego en la respuesta entera) cuenta una.
   */
  startWeb(kind: WebTool, callId: string, input: unknown): void {
    if (this.web.has(callId)) return;
    const args = (typeof input === 'object' && input !== null ? input : {}) as Json;
    const summary = summariseTool(kind, args, null);
    const entry: TalkToolUse = { tool: kind, summary };
    this.web.set(callId, { kind, entry, done: false, pages: [] });
    this.toolsUsed.push(entry);
    this.emit({ type: 'tool', tool: kind, summary, ok: true });
  }

  /**
   * El resultado: falló (se dice en su línea) o trajo páginas (saneadas: solo
   * http/https, sin repetir, con tope). Una página abierta es su propia
   * fuente. Una vez por llamada.
   */
  finishWeb(
    kind: WebTool,
    callId: string,
    ok: boolean,
    pages: readonly { title?: unknown; url?: unknown }[],
  ): void {
    if (!this.web.has(callId)) this.startWeb(kind, callId, {});
    const call = this.web.get(callId)!;
    if (call.done) return;
    call.done = true;
    if (!ok) {
      call.entry.summary += ' (failed)';
      return;
    }
    call.pages = cleanSources(pages, PAGES_KEPT);
    const sources = call.pages.slice(0, TALK_TOOL_SOURCES_MAX);
    if (sources.length > 0) call.entry.sources = sources;
  }

  /**
   * Si la respuesta citó páginas, cada búsqueda se queda solo con las que
   * citó (las que usó de verdad). Sin citas, se quedan las que encontró. Las
   * páginas que abrió cuentan siempre.
   */
  keepCitedSources(cited: readonly { title?: unknown; url?: unknown }[]): void {
    const urls = new Set(cleanSources(cited, Number.POSITIVE_INFINITY).map((s) => s.url));
    if (urls.size === 0) return;
    for (const { kind, entry, pages } of this.web.values()) {
      if (kind !== TALK_WEB_SEARCH_TOOL) continue;
      const used: TalkToolSource[] = pages
        .filter((s) => urls.has(s.url))
        .slice(0, TALK_TOOL_SOURCES_MAX);
      if (used.length > 0) entry.sources = used;
      else delete entry.sources;
    }
  }

  /**
   * Una herramienta terminada. `name` con o sin el prefijo MCP; `output` es lo
   * que devolvió (ya como objeto) o null si falló.
   */
  record(rawName: string, input: unknown, ok: boolean, output: unknown): void {
    const name = bareToolName(rawName);
    const args = (typeof input === 'object' && input !== null ? input : {}) as Json;
    const result = ok && typeof output === 'object' && output !== null ? (output as Json) : null;
    const summary = summariseTool(name, args, result) + (ok ? '' : ' (failed)');
    const games = gamesOfTool(name, result);
    const shown = shownOfTool(name, result);
    const action = actionOfTool(name, result);
    const entry: TalkToolUse = {
      tool: name,
      summary,
      ...(games.length > 0 ? { games } : {}),
      ...(shown.length > 0 ? { shown } : {}),
      ...(action ? { action } : {}),
    };
    this.toolsUsed.push(entry);
    this.emit({
      type: 'tool',
      tool: name,
      summary,
      ok,
      ...(games.length > 0 ? { games: [...games] } : {}),
      ...(shown.length > 0 ? { shown: shown.map((game) => ({ ...game })) } : {}),
      ...(action ? { action: { ...action } } : {}),
    });
    if (!result) return;
    const id = str(result.id);
    const note = (
      kind: 'used' | 'added' | 'rewritten' | 'removed',
      noteId: string | null,
    ): void => {
      if (!noteId) return;
      entry.ref ??= { kind: 'note', id: noteId, action: kind };
      this.notes.add(noteId);
      this.emit({ type: 'note', kind, noteId });
    };
    switch (name) {
      case 'add_note':
        note('added', id);
        break;
      case 'rewrite_note':
        note('rewritten', id);
        break;
      case 'confirm_note':
        note('used', id);
        break;
      case 'remove_note':
        note('removed', str(result.removed));
        break;
      case 'record_call':
        if (id) {
          entry.ref = { kind: 'call', id, action: 'recorded' };
          this.emit({ type: 'call', kind: 'recorded', callId: id });
        }
        break;
      case 'resolve_call':
        if (id) {
          entry.ref = { kind: 'call', id, action: 'resolved' };
          this.emit({ type: 'call', kind: 'resolved', callId: id });
        }
        note('used', str(result.rewrittenNoteId));
        break;
      default:
        break;
    }
  }
}
