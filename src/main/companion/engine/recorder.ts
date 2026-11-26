import { TALK_TOOL_GAMES_MAX, type TalkToolGame } from '../../../shared/companion';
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

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const quote = (value: string, max = 40): string =>
  `"${value.length > max ? `${value.slice(0, max - 1)}…` : value}"`;

/** Una línea que una persona entiende. Sin datos que no estén ya en la conversación. */
export function summariseTool(name: string, input: Json, output: Json | null): string {
  switch (name) {
    case 'search_library': {
      const parts = ['Searched the library'];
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
    case 'plan':
      return 'Looked at the Plan';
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
    default:
      break;
  }
  return games;
}

/** Acumula lo de un turno: herramientas, notas usadas y eventos. */
export class TurnRecorder {
  readonly toolsUsed: TalkToolUse[] = [];
  private readonly notes = new Set<string>();

  constructor(private readonly emit: (event: EngineEvent) => void) {}

  get notesUsed(): string[] {
    return [...this.notes];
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
    const entry: TalkToolUse = { tool: name, summary, ...(games.length > 0 ? { games } : {}) };
    this.toolsUsed.push(entry);
    this.emit({
      type: 'tool',
      tool: name,
      summary,
      ok,
      ...(games.length > 0 ? { games: [...games] } : {}),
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
