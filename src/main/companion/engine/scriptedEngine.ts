import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  TALK_WEB_FETCH_TOOL,
  TALK_WEB_SEARCH_TOOL,
  type LocalClaudeState,
  type TalkEngine,
  type TalkErrorReason,
} from '../../../shared/companion';
import type { QueryContext } from '../../db/v2/queries/common/context';
import { getCompanionTool, runCompanionTool } from '../tools/registry';
import { TurnRecorder } from './recorder';
import {
  TurnCancelled,
  TurnError,
  type CompanionEngine,
  type TurnInput,
  type TurnOutput,
} from './types';

// UN MOTOR CON GUION, SOLO PARA LOS E2E. No habla con ningún modelo ni lanza
// ningún proceso: repite, turno a turno, lo que dice un guion (texto que llega
// a trozos, herramientas de verdad sobre la base desechable, esperas, un fallo
// o quedarse colgado hasta que lo paren). `talkApp.ts` solo lo usa con el modo
// E2E encendido (`isE2E()`, que depende de la carpeta de datos aislada) y con
// el fichero de guion presente: en una instalación normal no hay forma de
// llegar aquí.

// Para imitar cadencias de verdad: `text` llega en trozos de `chunk` letras
// cada `every` ms (12 y 25 por defecto); `burst` llega entero de una vez, en
// trozos de 15 sin espera, como el final de un turno con herramientas;
// `model` dice el modelo, como la línea init de Claude Code.
export type ScriptStep =
  | { readonly text: string; readonly chunk?: number; readonly every?: number }
  | { readonly burst: string }
  | { readonly model: string }
  | { readonly tool: string; readonly input?: Record<string, unknown> }
  // Una búsqueda en la web inventada: se cuenta al empezar, espera `takes` ms
  // (lo que tarda) y vuelve con estas páginas, o falla.
  | {
      readonly webSearch: string;
      readonly results?: readonly { readonly title: string; readonly url: string }[];
      readonly takes?: number;
      readonly fails?: boolean;
    }
  // Una página inventada que abre: igual, con su título.
  | {
      readonly webFetch: string;
      readonly title?: string;
      readonly takes?: number;
      readonly fails?: boolean;
    }
  | { readonly wait: number }
  // Espera a que el test abra la compuerta: un fichero con ese nombre en la
  // carpeta de compuertas (para que el guion no pueda acabar antes de lo que
  // el test quiere comprobar).
  | { readonly gate: string }
  // Dice cuántas imágenes le llegaron y de qué tamaño (para los e2e de imágenes).
  | { readonly describeImages: true }
  | { readonly hang: true }
  | { readonly error: TalkErrorReason; readonly message?: string };

export interface TalkScript {
  /** Lo que dice la detección del Claude Code de este PC. Por defecto, encontrado. */
  readonly localClaude?: LocalClaudeState;
  /** Si hay clave de API. Por defecto, sí. */
  readonly apiKeyPresent?: boolean;
  /** Un guion por turno, en orden; el último se repite. */
  readonly turns: readonly (readonly ScriptStep[])[];
  /**
   * Como los motores de verdad: lo escrito antes de una herramienta no es la
   * respuesta (se quita de lo vivo y no se guarda). Sin esto, el guion guarda
   * todo su texto (las pruebas del ritmo cuentan con ello).
   */
  readonly dropBetweenTools?: boolean;
}

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** Lo mismo que diría el motor de verdad antes de hablar. */
function precheck(kind: TalkEngine, script: TalkScript): TurnError | null {
  if (kind === 'api-key') {
    return script.apiKeyPresent === false
      ? new TurnError('no_key', 'There is no Anthropic API key in Settings → Integrations.')
      : null;
  }
  const state = script.localClaude ?? { state: 'found', version: '2.1.300' };
  switch (state.state) {
    case 'found':
      return null;
    case 'missing':
      return new TurnError('claude_missing', 'Claude Code is not installed on this PC.');
    case 'signed_out':
      return new TurnError('claude_signed_out', 'Claude Code on this PC is not signed in.');
    case 'too_old':
      return new TurnError('claude_too_old', `Claude Code ${state.version} is too old.`);
    case 'unsupported':
      return new TurnError('claude_unsupported', state.detail);
  }
}

export function createScriptedEngine(
  kind: TalkEngine,
  ctx: () => QueryContext,
  script: () => TalkScript,
  nextTurn: () => number,
  /** La carpeta de las compuertas de `gate` (la aislada de los e2e). */
  gateDir: () => string = () => '.',
): CompanionEngine {
  return {
    kind,
    async runTurn(input: TurnInput): Promise<TurnOutput> {
      const current = script();
      const blocked = precheck(kind, current);
      if (blocked) throw blocked;
      const index = nextTurn();
      const steps = current.turns[Math.min(index, current.turns.length - 1)] ?? [];
      const recorder = new TurnRecorder(input.emit);
      let text = '';
      let webCalls = 0;
      const brake = { count: 0 };
      let afterLastTool = '';
      const drop = current.dropBetweenTools === true;
      const toolStep = (): void => {
        if (!drop) return;
        if (afterLastTool.trim() !== '') input.emit({ type: 'discard' });
        afterLastTool = '';
      };
      for (const step of steps) {
        if (input.signal.aborted) throw new TurnCancelled(text.trim());
        if ('text' in step) {
          const size = Math.max(1, step.chunk ?? 12);
          for (const piece of step.text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? []) {
            await sleep(step.every ?? 25, input.signal);
            if (input.signal.aborted) throw new TurnCancelled(text.trim());
            text += piece;
            afterLastTool += piece;
            input.emit({ type: 'text', delta: piece });
          }
        } else if ('burst' in step) {
          for (const piece of step.burst.match(/[\s\S]{1,15}/g) ?? []) {
            text += piece;
            afterLastTool += piece;
            input.emit({ type: 'text', delta: piece });
          }
        } else if ('model' in step) {
          input.emit({ type: 'model', model: step.model });
        } else if ('tool' in step) {
          // Con las manos apagadas esas herramientas no existen: el paso no ocurre.
          if (getCompanionTool(step.tool)?.hands === true && input.actions === false) continue;
          toolStep();
          const outcome = await runCompanionTool(ctx(), step.tool, step.input ?? {}, {
            actions: input.actions !== false,
            brake,
          });
          recorder.record(
            step.tool,
            step.input ?? {},
            outcome.ok,
            outcome.ok ? outcome.output : null,
          );
        } else if ('webSearch' in step || 'webFetch' in step) {
          // Como los motores de verdad: con la web apagada no hay herramienta,
          // así que el paso no ocurre.
          if (!input.webSearch) continue;
          toolStep();
          const callId = `scripted-web-${webCalls++}`;
          const search = 'webSearch' in step;
          const kind = search ? TALK_WEB_SEARCH_TOOL : TALK_WEB_FETCH_TOOL;
          recorder.startWeb(
            kind,
            callId,
            search ? { query: step.webSearch } : { url: step.webFetch },
          );
          await sleep(step.takes ?? 0, input.signal);
          if (input.signal.aborted) throw new TurnCancelled(text.trim());
          const pages = search
            ? (step.results ?? [])
            : [{ title: step.title ?? null, url: step.webFetch }];
          recorder.finishWeb(kind, callId, step.fails !== true, step.fails ? [] : pages);
        } else if ('wait' in step) {
          await sleep(step.wait, input.signal);
        } else if ('describeImages' in step) {
          const images = input.images ?? [];
          const readable = images.filter((image) => input.loadImage?.(image) != null).length;
          const piece =
            images.length === 0
              ? 'No pictures this time.'
              : `I can see ${images.length} picture${images.length === 1 ? '' : 's'} (${images.map((i) => `${i.width}×${i.height}`).join(', ')}), ${readable} readable.`;
          text += piece;
          afterLastTool += piece;
          input.emit({ type: 'text', delta: piece });
        } else if ('gate' in step) {
          const path = join(gateDir(), step.gate.replace(/[^a-z0-9-]/gi, ''));
          while (!existsSync(path)) {
            await sleep(50, input.signal);
            if (input.signal.aborted) throw new TurnCancelled(text.trim());
          }
        } else if ('hang' in step) {
          await new Promise<void>((resolve) =>
            input.signal.addEventListener('abort', () => resolve()),
          );
          throw new TurnCancelled(text.trim());
        } else {
          throw new TurnError(step.error, step.message ?? 'The talk failed.', text.trim());
        }
      }
      return {
        text: (drop ? afterLastTool.trim() || text : text).trim(),
        toolsUsed: recorder.toolsUsed,
        notesUsed: recorder.notesUsed,
        usage: null,
        // Ningún modelo de verdad: la interfaz cae en lo que diga el ajuste.
        model: null,
      };
    },
  };
}
