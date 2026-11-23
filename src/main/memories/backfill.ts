import type { ChapterScope } from '../../shared/memory/chapters';
import type {
  MemoriesRewritePlan,
  MemoriesRewriteRequest,
  MemoriesRewriteYear,
  MemoriesStatus,
} from '../../shared/types';
import type { QuietScope } from './quiet';
import { enqueueMemories, isMemoriesQueueRunning, type MemoryJobScope } from './queue';
import { computeMemoriesOverview, type MemoriesOverview } from './status';
import { estimateRecapCost } from './usage';

// Los caminos MANUALES del sistema de recaps (la tarjeta de Ajustes, §3.6).
// Ninguno genera nada por su cuenta: todos encolan, que es lo que garantiza
// que un periodo no se pague dos veces y que las llamadas salgan de una en
// una. La detección automática vive aparte, en detect.ts.

export const getMemoriesStatus = async (): Promise<MemoriesStatus> => {
  const { overview } = await computeMemoriesOverview();
  return {
    current: overview.current,
    missing: overview.missing.length,
    stale: overview.stale.length,
    upgradable: overview.upgradable.length,
    quietMissing: overview.quietMissing.length + overview.quietStale.length,
    running: isMemoriesQueueRunning(),
  };
};

// El backfill del pasado: todos los periodos cerrados con actividad que aún
// no tienen recap — el gasto gordo inicial, que por eso es un botón y no
// algo de fondo. Devuelve en milisegundos: solo lee la lista y encola.
export const runMemoriesBackfill = async (): Promise<void> => {
  if (!process.env.ANTHROPIC_API_KEY) return;
  const { overview } = await computeMemoriesOverview();
  enqueueMemories(overview.missing, 'manual');
};

// Regenerar los desactualizados (corregiste el pasado, §7.2) — siempre a
// mano: pagar por sorpresa es exactamente lo que no se hace.
export const regenerateStaleMemories = async (): Promise<void> => {
  if (!process.env.ANTHROPIC_API_KEY) return;
  const { overview } = await computeMemoriesOverview();
  enqueueMemories(overview.stale, 'manual');
};

// ── Reescritura con el formato nuevo (vista de Ajustes) ────────────────────

// Todo lo que no está al día, en un orden que se lee bien mientras avanza:
// del más reciente al más antiguo, y dentro del año los meses antes que el
// propio año (el recap de año se apoya en el contexto de sus meses).
const pendingOf = (overview: MemoriesOverview): MemoryJobScope[] => {
  const chapters: ChapterScope[] = [...overview.missing, ...overview.stale, ...overview.upgradable];
  const quiet: QuietScope[] = [...overview.quietMissing, ...overview.quietStale];
  const order = (scope: MemoryJobScope): number =>
    scope.type === 'year' ? scope.year * 13 + 12.5 : scope.year * 13 + scope.month;
  return [...chapters, ...quiet].sort((a, b) => order(b) - order(a));
};

export const getMemoriesRewritePlan = async (): Promise<MemoriesRewritePlan> => {
  const { overview } = await computeMemoriesOverview();
  const cost = {
    month: estimateRecapCost('month'),
    year: estimateRecapCost('year'),
    quiet: estimateRecapCost('quiet'),
  };
  const byYear = new Map<number, MemoriesRewriteYear>();
  const row = (year: number): MemoriesRewriteYear => {
    const existing = byYear.get(year);
    if (existing) return existing;
    const created: MemoriesRewriteYear = {
      year,
      missing: 0,
      stale: 0,
      upgradable: 0,
      quiet: 0,
      yearRecap: null,
      usd: 0,
    };
    byYear.set(year, created);
    return created;
  };
  const tally = (scopes: ChapterScope[], bucket: 'missing' | 'stale' | 'upgradable'): void => {
    for (const scope of scopes) {
      const entry = row(scope.year);
      if (scope.type === 'year') {
        entry.yearRecap = bucket;
        entry.usd += cost.year.usd;
      } else {
        entry[bucket] += 1;
        entry.usd += cost.month.usd;
      }
    }
  };
  tally(overview.missing, 'missing');
  tally(overview.stale, 'stale');
  tally(overview.upgradable, 'upgradable');
  for (const scope of [...overview.quietMissing, ...overview.quietStale]) {
    const entry = row(scope.year);
    entry.quiet += 1;
    entry.usd += cost.quiet.usd;
  }
  const years = [...byYear.values()].sort((a, b) => b.year - a.year);
  const totalItems = years.reduce(
    (sum, year) =>
      sum + year.missing + year.stale + year.upgradable + year.quiet + (year.yearRecap ? 1 : 0),
    0,
  );
  return {
    years,
    cost,
    totalItems,
    totalUsd: years.reduce((sum, year) => sum + year.usd, 0),
    upgradable: overview.upgradable.length,
    running: isMemoriesQueueRunning(),
  };
};

const scopeFromRequest = (
  scope: 'month' | 'year' | 'quiet',
  key: string,
): MemoryJobScope | null => {
  const [year, month] = key.split('-').map(Number);
  if (!Number.isInteger(year)) return null;
  if (scope === 'year') return { type: 'year', year };
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return scope === 'quiet'
    ? { type: 'quiet', year, month: month - 1 }
    : { type: 'month', year, month: month - 1 };
};

// Encola lo pedido. Nunca automático: solo lo llama un botón. Un periodo
// suelto se acepta aunque esté al día (el botón «Rewrite» de su página),
// pero solo si existe de verdad en el overview (tiene hechos que narrar).
export const runMemoriesRewrite = async (request: MemoriesRewriteRequest): Promise<number> => {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  const { overview } = await computeMemoriesOverview();
  if (request.kind === 'scope') {
    const scope = scopeFromRequest(request.scope, request.key);
    if (!scope) return 0;
    enqueueMemories([scope], 'manual');
    return 1;
  }
  const pending = pendingOf(overview).filter(
    (scope) => request.kind === 'all' || scope.year === request.year,
  );
  enqueueMemories(pending, 'manual');
  return pending.length;
};
