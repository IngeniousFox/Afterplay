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
    const entry: TalkToolUse = { tool: name, summary };
    this.toolsUsed.push(entry);
    this.emit({ type: 'tool', tool: name, summary, ok });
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
