import { readFileSync } from 'node:fs';
import { writeFileAtomicSync } from '../lib/atomicWrite';
import { describeError } from '../lib/safeLog';

// LO JUGADO CON AFTERPLAY CERRADA CUENTA SI EL JUEGO SIGUE ABIERTO AL VOLVER
// (decisión del dueño, 2026-12-02).
//
// Al salir de Afterplay (Quit de la bandeja o del modo TV, apagar o cerrar
// sesión en Windows, el instalador de una actualización) lo que se está
// cronometrando se CIERRA a la hora de salir, como siempre. Y se apunta aquí,
// fuera de la base, qué ejecución del juego era: su pid y la hora a la que
// nació ese proceso (Windows reutiliza los pids, no la pareja), con la hora
// del cierre y el tiempo desde el arranque del PC en ese momento.
//
// Al volver a abrirla, el primer ciclo del watcher lo lee: si la MISMA
// ejecución sigue viva y el hueco se puede creer (`judgeGap`), la sesión se
// reabre (queries/sessions/reopen.ts) y sigue como UNA sola que cubre el
// hueco. Si no —el juego se cerró, es otra ejecución, el PC se durmió por
// medio, el hueco pasa del tope— la sesión se queda cerrada donde estaba y lo
// que siga corriendo abre la suya con las reglas de siempre.
//
// La misma ficha, sin hora de salida, se apunta mientras se sigue la sesión:
// si Afterplay muere sin salir (un cuelgue, un corte) la sesión se queda
// abierta con su último latido, y al volver el watcher sabe si el proceso
// que encuentra es el mismo (la sigue) u otra ejecución (la cierra en el
// último latido y la nueva empieza por su cuenta).
//
// Es un fichero local, no una tabla: es un hecho de este PC que solo sirve de
// una ejecución a la siguiente, y no hace falta tocar el esquema. Si se pierde
// o está roto, no pasa nada peor que antes: no se tiende el puente.

export interface HandoffEntry {
  readonly sessionId: string;
  /** La clave del objetivo vigilado ("game:…" / "emu:…"). */
  readonly key: string;
  readonly pid: number;
  /** Cuándo nació ese pid. */
  readonly processCreatedAtMs: number;
  /** Solo tras un Quit: el `endedAt` que escribió al cerrar la sesión. */
  readonly quitAtMs?: number;
  /** Solo tras un Quit: el tiempo desde el arranque del PC al salir. */
  readonly uptimeAtQuitMs?: number;
}

export interface HandoffStore {
  load(): HandoffEntry[];
  save(entries: readonly HandoffEntry[]): void;
}

/** Sin persistencia: los tests y la app sin carpeta de datos. */
export const memoryHandoffStore = (initial: readonly HandoffEntry[] = []): HandoffStore => {
  let entries = [...initial];
  return {
    load: () => [...entries],
    save: (next) => {
      entries = [...next];
    },
  };
};

const isEntry = (value: unknown): value is HandoffEntry => {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  const optionalNumber = (field: unknown): boolean =>
    field === undefined || (typeof field === 'number' && Number.isFinite(field));
  return (
    typeof entry.sessionId === 'string' &&
    typeof entry.key === 'string' &&
    typeof entry.pid === 'number' &&
    typeof entry.processCreatedAtMs === 'number' &&
    optionalNumber(entry.quitAtMs) &&
    optionalNumber(entry.uptimeAtQuitMs)
  );
};

/** El fichero de la carpeta de datos. Leer o escribir nunca lanza. */
export const fileHandoffStore = (path: string): HandoffStore => ({
  load: () => {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as { entries?: unknown };
      return Array.isArray(parsed.entries) ? parsed.entries.filter(isEntry) : [];
    } catch {
      return [];
    }
  },
  save: (entries) => {
    try {
      writeFileAtomicSync(path, JSON.stringify({ version: 1, entries }));
    } catch (error) {
      console.error('[watcher] no se pudo guardar el relevo de sesiones:', describeError(error));
    }
  },
});

/** ¿Es el proceso que corre ahora la misma ejecución que la apuntada? */
export const isSameRun = (
  entry: Pick<HandoffEntry, 'pid' | 'processCreatedAtMs'>,
  running: { readonly pid: number; readonly processCreatedAtMs?: number | null },
): boolean =>
  running.pid === entry.pid &&
  running.processCreatedAtMs != null &&
  running.processCreatedAtMs === entry.processCreatedAtMs;

export type GapVerdict =
  /** Se tiende el puente: `gapMs` es lo que se suma a lo ya jugado. */
  | { readonly kind: 'bridge'; readonly gapMs: number }
  /**
   * No se tiende. `resumeAtMs`: desde dónde puede empezar la sesión nueva del
   * mismo proceso (el último despertar), o null para «al verlo», como siempre.
   */
  | {
      readonly kind: 'split';
      readonly reason: 'rebooted' | 'slept' | 'over-cap';
      readonly resumeAtMs: number | null;
    };

/** Cuánto pueden discrepar la pared y el reloj del arranque antes de creer que el reloj se movió. */
export const HANDOFF_CLOCK_AGREEMENT_MS = 5_000;

/**
 * ¿Se puede contar como jugado el hueco entre `fromMs` (la salida, o el
 * último latido tras un cuelgue) y `nowMs`, con el mismo proceso vivo?
 *
 * - El PC se reinició por medio: no (y el proceso no puede ser el mismo).
 * - El PC durmió o hibernó por medio (`wakeMs` posterior a la salida): no,
 *   igual que una suspensión con Afterplay abierta cierra la sesión; la
 *   nueva puede empezar al despertar.
 * - El hueco pasa del tope (`capMs`, el mismo de fechar hacia atrás, 12 h):
 *   no. Un juego olvidado abierto toda la noche no cuenta la noche, y partir
 *   el hueco inventaría dónde se dejó de jugar.
 * - Si la pared y el tiempo desde el arranque discrepan (alguien movió el
 *   reloj), manda el tiempo desde el arranque, que no salta.
 */
export function judgeGap(input: {
  readonly fromMs: number;
  readonly nowMs: number;
  readonly capMs: number;
  readonly uptimeFromMs?: number | null;
  readonly uptimeNowMs?: number | null;
  readonly bootMs?: number | null;
  readonly wakeMs?: number | null;
}): GapVerdict {
  const { fromMs, nowMs, capMs } = input;
  const monoGap =
    input.uptimeFromMs != null && input.uptimeNowMs != null
      ? input.uptimeNowMs - input.uptimeFromMs
      : null;
  if (monoGap !== null && monoGap < 0) {
    return { kind: 'split', reason: 'rebooted', resumeAtMs: null };
  }
  if (input.bootMs != null && input.bootMs > fromMs) {
    return { kind: 'split', reason: 'rebooted', resumeAtMs: null };
  }
  if (input.wakeMs != null && input.wakeMs > fromMs && input.wakeMs <= nowMs) {
    return {
      kind: 'split',
      reason: 'slept',
      resumeAtMs: nowMs - input.wakeMs <= capMs ? input.wakeMs : null,
    };
  }
  const wallGap = nowMs - fromMs;
  const gapMs =
    monoGap !== null && Math.abs(wallGap - monoGap) > HANDOFF_CLOCK_AGREEMENT_MS
      ? monoGap
      : Math.max(0, wallGap);
  if (gapMs > capMs) return { kind: 'split', reason: 'over-cap', resumeAtMs: null };
  return { kind: 'bridge', gapMs };
}
