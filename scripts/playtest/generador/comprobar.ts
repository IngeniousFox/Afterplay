import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { maxStoredClock } from '../../../src/main/db/v2/connection';
import { findConcurrentActivePlaythroughs } from '../../../src/main/db/v2/queries/playthroughs/merge';
import { getAllSpendEvents } from '../../../src/main/db/v2/queries/playthroughs/spend';
import { getAllStateEvents } from '../../../src/main/db/v2/queries/playthroughs/stateEvents';
import type { QueryContext } from '../../../src/main/db/v2/queries/common/context';
import { getGames } from '../../../src/main/db/v2/queries/library/getGames';
import { getPlannedGames } from '../../../src/main/db/v2/queries/library/getPlannedGames';
import { getSessionStats } from '../../../src/main/db/v2/queries/stats/sessionStats';
import { getSessionsSummary } from '../../../src/main/db/v2/queries/stats/sessionsJournal';
import { getPendingSessions } from '../../../src/main/db/v2/queries/sessions/read';
import { syncedEntries, type SyncedTableName } from '../../../src/main/db/v2/registry';
import {
  DATE_PRECISIONS,
  STATE_EVENT_DATE_PRECISIONS,
  STATE_EVENT_TYPES,
} from '../../../src/main/db/v2/schema';
import type { LocalDb } from '../../../src/main/db/v2/store';
import { ID_BUILDERS } from '../../../src/main/db/v2/store/ids';
import { formatHours, formatMoneyTotals, type MoneyTotals } from '../../../src/shared/format';
import { moneyTotalsOf } from '../../../src/shared/domain/spend';
import {
  finishedGamesIn,
  measuredHoursIn,
  yearTotals,
} from '../../../src/shared/domain/statsTotals';
import {
  listClosedPeriodsWithActivity,
  scopeKeyOf,
  scopeRange,
} from '../../../src/shared/memory/chapters';
import { manualHoursAnchor } from '../../../src/shared/playthroughState';
import { isClock } from '../../../src/shared/sync/clock';
import { isUuid } from '../../../src/shared/sync/ids';
import { DIA_MS, aLas, diaDe, fijaZona, masDias, textoDia, textoLocal } from './fechas';
import { RAIZ } from './generador';

// LA COMPROBACIÓN: abre la base generada EN SOLO LECTURA y dice, en una tabla,
// si cumple los 18 invariantes de README §6.6.5, qué cifras de cabecera da la
// app (con sus propias consultas: src/main/db/v2/queries/stats/… y
// src/shared/domain/statsTotals.ts) y, en P3, si coinciden con las del oráculo
// (scripts/playtest/p3-oracle/p3oracle.py). También calcula por su cuenta, con
// SQL a pelo y aritmética propia, las cifras por año, para cruzarlas con la app.

export interface Fila {
  readonly que: string;
  readonly ok: boolean | null;
  readonly detalle: string;
}

export interface OpcionesComprobacion {
  readonly persona: 'p2' | 'p3';
  readonly hoy: Date;
  readonly zona: string;
  readonly volumen: boolean;
  /** Claves del generador (p. ej. `g:G01`) → id, para casar P3 con el oráculo. */
  readonly ids: Readonly<Record<string, string>>;
  /** Títulos que pueden tener dos playthroughs activos (P3: Two Fronts). */
  readonly concurrentes: readonly string[];
  /** Sin el oráculo de Python (los tests). */
  readonly sinOraculo?: boolean;
}

export interface Informe {
  readonly invariantes: Fila[];
  readonly cruce: Fila[];
  readonly oraculo: Fila[];
  readonly cifras: string[];
  readonly recaps: string[];
  readonly recuentos: Record<string, { vivas: number; lapidas: number }>;
  readonly datos: Record<string, unknown>;
}

type Row = Record<string, unknown>;

const RANDOM_TABLES = new Set(
  syncedEntries
    .filter(
      (e) =>
        e.id.kind === 'random' || (e.id.kind === 'deterministic' && e.id.fallback === 'random'),
    )
    .map((e) => e.name),
);

const horas = (h: number): string => formatHours(h);

export function comprueba(ruta: string, op: OpcionesComprobacion): Informe {
  fijaZona(op.zona);
  const client = new DatabaseSync(ruta, { readOnly: true });
  try {
    return compruebaAbierta(client, op);
  } finally {
    client.close();
  }
}

function compruebaAbierta(client: DatabaseSync, op: OpcionesComprobacion): Informe {
  const db = drizzle({ client }) as unknown as LocalDb;
  const todas = (sql: string, ...params: (string | number | null)[]): Row[] =>
    client.prepare(sql).all(...params) as Row[];
  const una = (sql: string, ...params: (string | number | null)[]): Row | undefined =>
    client.prepare(sql).get(...params) as Row | undefined;

  const estado = una('SELECT shortDeviceId, shortDeviceIdFor FROM local_sync_state WHERE id = 1');
  const deviceId = String(estado?.shortDeviceIdFor ?? '');
  const corto = String(estado?.shortDeviceId ?? '');
  // La hora de comprobación: hoy a las 12:00, como pide README §6.4 para P3.
  const ahora = aLas(op.hoy, 12);
  const tope = aLas(op.hoy, 0).getTime();
  // Solo lectura: la puerta no existe aquí. Ninguna de las consultas de abajo escribe.
  const ctx: QueryContext = { db, store: undefined as never, deviceId, now: () => ahora };

  const inv: Fila[] = [];
  const fila = (que: string, malos: string[], bien: string): void => {
    inv.push({
      que,
      ok: malos.length === 0,
      detalle:
        malos.length === 0 ? bien : `${malos.length} fallos: ${malos.slice(0, 3).join(' | ')}`,
    });
  };

  // Recuentos por tabla (vivas y con lápida).
  const recuentos: Record<string, { vivas: number; lapidas: number }> = {};
  for (const e of syncedEntries) {
    const r = una(
      `SELECT sum(syncDeleted IS NULL) AS vivas, sum(syncDeleted IS NOT NULL) AS lapidas FROM "${e.name}"`,
    );
    recuentos[e.name] = { vivas: Number(r?.vivas ?? 0), lapidas: Number(r?.lapidas ?? 0) };
  }

  // 1. Por la puerta: relojes bien formados en todas las filas sincronizadas.
  {
    const malos: string[] = [];
    let maxMs = 0;
    for (const e of syncedEntries) {
      for (const r of todas(
        `SELECT id, syncCreated, syncUpdated, syncFields, syncDeleted FROM "${e.name}"`,
      )) {
        const clocks = [r.syncCreated, r.syncUpdated, ...(r.syncDeleted ? [r.syncDeleted] : [])];
        if (!clocks.every(isClock)) malos.push(`${e.name}/${String(r.id)}`);
        else if (String(r.syncUpdated) < String(r.syncCreated))
          malos.push(`${e.name}/${String(r.id)} updated<created`);
        try {
          JSON.parse(String(r.syncFields));
        } catch {
          malos.push(`${e.name}/${String(r.id)} syncFields`);
        }
        maxMs = Math.max(maxMs, Number(String(r.syncUpdated).slice(0, 13)));
      }
    }
    try {
      maxStoredClock(db);
    } catch (error) {
      malos.push(`maxStoredClock: ${(error as Error).message}`);
    }
    if (maxMs > tope)
      malos.push(`reloj por delante de hoy 00:00: ${new Date(maxMs).toISOString()}`);
    fila(
      '1 · escrito por la puerta (relojes válidos, ninguno por delante de hoy)',
      malos,
      'relojes válidos; maxStoredClock abre',
    );
  }

  // 2. Ids aleatorios: UUIDv7 en minúsculas con instante no futuro.
  {
    const malos: string[] = [];
    for (const name of RANDOM_TABLES) {
      const where = name === 'games' ? 'WHERE igdbId IS NULL' : '';
      for (const r of todas(`SELECT id FROM "${name}" ${where}`)) {
        const id = String(r.id);
        const ms = parseInt(id.replace(/-/g, '').slice(0, 12), 16);
        if (!isUuid(id) || id !== id.toLowerCase() || id[14] !== '7' || ms > tope)
          malos.push(`${name}/${id}`);
      }
    }
    fila('2 · ids aleatorios: UUIDv7 en minúsculas, fechados en el pasado', malos, 'todos');
  }

  // 3. Ids deterministas o compuestos: los que calcula la puerta.
  {
    const malos: string[] = [];
    for (const e of syncedEntries) {
      const build = ID_BUILDERS[e.name as SyncedTableName] as
        ((v: Row) => string | null) | undefined;
      if (!build) continue;
      for (const r of todas(`SELECT * FROM "${e.name}"`)) {
        const esperado = build(r);
        if (esperado !== null && esperado !== r.id)
          malos.push(`${e.name}/${String(r.id)} ≠ ${esperado}`);
      }
    }
    fila('3 · ids deterministas y compuestos recalculables', malos, 'todos coinciden');
  }

  // 4. Sin igdbId (ningún juego enlazado al catálogo real).
  fila(
    '4 · ningún juego con igdbId',
    todas('SELECT title FROM games WHERE igdbId IS NOT NULL').map((r) => String(r.title)),
    'ninguno',
  );

  // 5. Dueño de las filas O.
  {
    const malos: string[] = [];
    const equipos = new Set(todas('SELECT id FROM devices').map((r) => String(r.id)));
    for (const t of ['sessions', 'game_installs', 'emulator_installs', 'save_backups']) {
      for (const r of todas(`SELECT id, deviceId, syncCreated, syncDirty FROM "${t}"`)) {
        const firma = String(r.syncCreated).split('-')[2];
        if (!equipos.has(String(r.deviceId))) malos.push(`${t}/${String(r.id)} sin dispositivo`);
        else if (r.deviceId === deviceId && firma !== corto)
          malos.push(`${t}/${String(r.id)} firmada por ${firma}`);
        else if (r.deviceId !== deviceId && (Number(r.syncDirty) !== 0 || firma === corto)) {
          malos.push(`${t}/${String(r.id)} de otro PC escrita como propia`);
        }
      }
    }
    if (!equipos.has(deviceId)) malos.push('falta la fila de este PC en devices');
    fila(
      '5 · dueño: filas O de este PC firmadas por él; las de otros, como llegadas por sync',
      malos,
      `este PC = ${deviceId}`,
    );
  }

  // 6. Sesiones abiertas.
  {
    const malos: string[] = [];
    for (const r of todas(
      `SELECT deviceId, coalesce(playthroughId, 'emu:' || emulatorId) AS objetivo, count(*) AS n
         FROM sessions WHERE endedAt IS NULL AND syncDeleted IS NULL GROUP BY 1, 2 HAVING n > 1`,
    ))
      malos.push(`${String(r.objetivo)} ×${String(r.n)}`);
    const propias = Number(
      una(
        'SELECT count(*) AS n FROM sessions WHERE endedAt IS NULL AND syncDeleted IS NULL AND deviceId = ?',
        deviceId,
      )?.n,
    );
    if (propias > 0) malos.push(`${propias} abiertas de este PC`);
    const abiertas = Number(
      una('SELECT count(*) AS n FROM sessions WHERE endedAt IS NULL AND syncDeleted IS NULL')?.n,
    );
    fila(
      '6 · como mucho una abierta por objetivo y PC; ninguna de este PC',
      malos,
      `${abiertas} abiertas, todas de otro PC`,
    );
  }

  // 7. Toda sesión con objetivo.
  fila(
    '7 · toda sesión con playthrough o emulador',
    todas('SELECT id FROM sessions WHERE playthroughId IS NULL AND emulatorId IS NULL').map((r) =>
      String(r.id),
    ),
    'todas',
  );

  // 8. Sesión cerrada coherente.
  {
    const malos: string[] = [];
    for (const r of todas(
      'SELECT id, startedAt, endedAt, durationSec, closedBy, controllerSec FROM sessions',
    )) {
      const id = String(r.id);
      if (r.endedAt === null) {
        if (r.durationSec !== null || r.closedBy !== null)
          malos.push(`${id} abierta con duración o cierre`);
        continue;
      }
      const esperado = Math.max(0, Math.round((Number(r.endedAt) - Number(r.startedAt)) / 1000));
      if (Number(r.endedAt) < Number(r.startedAt)) malos.push(`${id} acaba antes de empezar`);
      if (r.durationSec !== esperado)
        malos.push(`${id} duración ${String(r.durationSec)} ≠ ${esperado}`);
      if (r.closedBy === null) malos.push(`${id} sin closedBy`);
      if (
        r.controllerSec !== null &&
        (Number(r.controllerSec) < 0 || Number(r.controllerSec) > esperado)
      ) {
        malos.push(`${id} controllerSec fuera de rango`);
      }
    }
    fila('8 · sesiones cerradas coherentes (duración, cierre, mando)', malos, 'todas');
  }

  // 9. Fechas de precisión gruesa en la medianoche local de su primer día.
  {
    const malos: string[] = [];
    const mira = (t: string, col: string): void => {
      for (const r of todas(
        `SELECT id, ${col} AS f, datePrecision AS p FROM "${t}" WHERE datePrecision IN ('day','month','year')`,
      )) {
        const f = new Date(Number(r.f));
        const medianoche = f.getHours() === 0 && f.getMinutes() === 0 && f.getSeconds() === 0;
        const ok =
          medianoche &&
          (r.p === 'day' || f.getDate() === 1) &&
          (r.p !== 'year' || f.getMonth() === 0);
        if (!ok) malos.push(`${t}/${String(r.id)} ${String(r.p)} ${textoLocal(f)}`);
      }
    };
    mira('state_events', 'occurredAt');
    mira('spend_events', 'occurredAt');
    mira('sessions', 'startedAt');
    fila('9 · precisión día/mes/año en la medianoche local de su primer día', malos, 'todas');
  }

  // 10. Tipos de estado.
  fila(
    '10 · tipos de estado válidos (sin plan_to_play)',
    todas('SELECT id, type FROM state_events')
      .filter((r) => !(STATE_EVENT_TYPES as readonly string[]).includes(String(r.type)))
      .map((r) => `${String(r.id)}:${String(r.type)}`),
    'todos',
  );

  // 11. Precisiones; `unknown` solo en el papeleo del alta.
  {
    const malos: string[] = [];
    for (const r of todas(
      `SELECT e.id, e.datePrecision AS p, e.occurredAt AS f, g.addedAt AS a, g.promotedAt AS pr
         FROM state_events e JOIN playthroughs p ON p.id = e.playthroughId JOIN games g ON g.id = p.gameId`,
    )) {
      if (!(STATE_EVENT_DATE_PRECISIONS as readonly string[]).includes(String(r.p)))
        malos.push(`evento ${String(r.id)}`);
      if (r.p === 'unknown' && r.f !== r.a && r.f !== r.pr)
        malos.push(`unknown fuera del alta ${String(r.id)}`);
    }
    for (const t of ['sessions', 'spend_events']) {
      for (const r of todas(`SELECT id, datePrecision AS p FROM "${t}"`)) {
        if (!(DATE_PRECISIONS as readonly string[]).includes(String(r.p)))
          malos.push(`${t}/${String(r.id)}`);
      }
    }
    fila(
      '11 · precisiones válidas; unknown solo con occurredAt = addedAt/promotedAt',
      malos,
      'todas',
    );
  }

  // 12. Orden de creación = orden de la historia dentro de cada playthrough.
  {
    const malos: string[] = [];
    let previo: Row | null = null;
    for (const r of todas(
      'SELECT id, playthroughId, occurredAt FROM state_events WHERE syncDeleted IS NULL ORDER BY playthroughId, syncCreated',
    )) {
      if (
        previo &&
        previo.playthroughId === r.playthroughId &&
        Number(r.occurredAt) < Number(previo.occurredAt)
      ) {
        malos.push(String(r.id));
      }
      previo = r;
    }
    fila('12 · eventos creados en el orden en que ocurrieron', malos, 'todos');
  }

  // 13. Un juego del Plan no tiene playthroughs (salvo el vacío de «devolver al Plan»).
  fila(
    '13 · planeados sin playthroughs con contenido',
    todas(
      `SELECT g.title FROM plan_entries pe JOIN games g ON g.id = pe.gameId
         JOIN playthroughs p ON p.gameId = g.id AND p.syncDeleted IS NULL
        WHERE pe.syncDeleted IS NULL AND (
          EXISTS (SELECT 1 FROM state_events e WHERE e.playthroughId = p.id AND e.syncDeleted IS NULL) OR
          EXISTS (SELECT 1 FROM sessions s WHERE s.playthroughId = p.id AND s.syncDeleted IS NULL))`,
    ).map((r) => String(r.title)),
    'ninguno',
  );

  // 14. Ningún hijo vivo bajo un padre con lápida.
  {
    const pares: [string, string, string][] = [
      ['playthroughs', 'gameId', 'games'],
      ['state_events', 'playthroughId', 'playthroughs'],
      ['sessions', 'playthroughId', 'playthroughs'],
      ['sessions', 'emulatorId', 'emulators'],
      ['spend_events', 'gameId', 'games'],
      ['plan_entries', 'gameId', 'games'],
      ['game_metadata', 'gameId', 'games'],
      ['external_checks', 'gameId', 'games'],
      ['game_installs', 'gameId', 'games'],
      ['emulator_installs', 'emulatorId', 'emulators'],
      ['achievement_catalogs', 'gameId', 'games'],
      ['achievement_unlocks', 'gameId', 'games'],
    ];
    const malos: string[] = [];
    for (const [hijo, col, padre] of pares) {
      const n = Number(
        una(
          `SELECT count(*) AS n FROM "${hijo}" h JOIN "${padre}" p ON p.id = h."${col}"
            WHERE h.syncDeleted IS NULL AND p.syncDeleted IS NOT NULL`,
        )?.n,
      );
      if (n > 0) malos.push(`${hijo}.${col}: ${n}`);
    }
    fila('14 · ningún hijo vivo bajo un padre borrado', malos, 'ninguno');
  }

  // 15. Un solo playthrough activo por juego (con la consulta de la app).
  {
    const juegosVivos = todas('SELECT id, title FROM games WHERE syncDeleted IS NULL');
    const dobles = juegosVivos
      .filter((g) => findConcurrentActivePlaythroughs(ctx, String(g.id)).length > 1)
      .map((g) => String(g.title));
    const malos = [
      ...dobles.filter((t) => !op.concurrentes.includes(t)).map((t) => `${t} (no permitido)`),
      ...op.concurrentes.filter((t) => !dobles.includes(t)).map((t) => `${t} debería tener dos`),
    ];
    fila(
      '15 · un solo playthrough activo por juego (salvo los bordes a propósito)',
      malos,
      dobles.length ? `solo ${dobles.join(', ')}` : 'todos',
    );
  }

  // 16. Sin NUL en ningún texto.
  {
    const malos: string[] = [];
    for (const e of syncedEntries) {
      const columnas = todas(`PRAGMA table_info("${e.name}")`).filter(
        (c) => String(c.type).toUpperCase() === 'TEXT',
      );
      for (const c of columnas) {
        const n = Number(
          una(`SELECT count(*) AS n FROM "${e.name}" WHERE instr("${String(c.name)}", char(0)) > 0`)
            ?.n,
        );
        if (n > 0) malos.push(`${e.name}.${String(c.name)}: ${n}`);
      }
    }
    fila('16 · ningún carácter NUL', malos, 'ninguno');
  }

  // 17. Números: enteros y reales finitos donde toca.
  {
    const malos: string[] = [];
    const enteras: [string, string][] = [
      ['sessions', 'durationSec'],
      ['sessions', 'controllerSec'],
      ['game_installs', 'installSizeBytes'],
      ['playthroughs', 'rating'],
    ];
    for (const [t, c] of enteras) {
      const n = Number(
        una(
          `SELECT count(*) AS n FROM "${t}" WHERE "${c}" IS NOT NULL AND typeof("${c}") <> 'integer'`,
        )?.n,
      );
      if (n > 0) malos.push(`${t}.${c} no entero: ${n}`);
    }
    const malValorado = Number(
      una(
        'SELECT count(*) AS n FROM playthroughs WHERE rating IS NOT NULL AND rating NOT BETWEEN 1 AND 5',
      )?.n,
    );
    if (malValorado > 0) malos.push(`rating fuera de 1-5: ${malValorado}`);
    for (const [t, c] of [
      ['spend_events', 'amount'],
      ['playthroughs', 'manualHours'],
    ] as const) {
      const n = Number(
        una(
          `SELECT count(*) AS n FROM "${t}" WHERE "${c}" IS NOT NULL AND (typeof("${c}") NOT IN ('real','integer') OR abs("${c}") > 1e12)`,
        )?.n,
      );
      if (n > 0) malos.push(`${t}.${c} no finito: ${n}`);
    }
    fila('17 · enteros donde la columna es entera; reales finitos', malos, 'todos');
  }

  // 18. Fechas de dominio en el pasado respecto a hoy a las 12:00 (salvo los bordes futuros).
  {
    const limite = ahora.getTime();
    const malos: string[] = [];
    const futurasPermitidas = op.persona === 'p3' ? new Set(['Future Ending']) : new Set<string>();
    const mira = (sql: string, que: string): void => {
      for (const r of todas(sql)) {
        if (Number(r.f) > limite && !futurasPermitidas.has(String(r.titulo ?? ''))) {
          malos.push(`${que} ${String(r.titulo ?? r.id)} ${textoLocal(new Date(Number(r.f)))}`);
        }
      }
    };
    mira('SELECT s.id, max(s.startedAt, coalesce(s.endedAt, 0)) AS f FROM sessions s', 'sesión');
    mira(
      `SELECT e.id, e.occurredAt AS f, g.title AS titulo FROM state_events e
         JOIN playthroughs p ON p.id = e.playthroughId JOIN games g ON g.id = p.gameId`,
      'evento',
    );
    mira('SELECT id, occurredAt AS f FROM spend_events', 'gasto');
    mira('SELECT id, addedAt AS f, title AS titulo FROM games', 'alta');
    mira('SELECT id, max(plannedAt, coalesce(pinnedAt, 0)) AS f FROM plan_entries', 'plan');
    mira('SELECT id, unlockedAt AS f FROM achievement_unlocks', 'logro');
    fila(
      `18 · fechas de dominio no posteriores a ${textoLocal(ahora)} (salvo bordes futuros)`,
      malos,
      'todas',
    );
  }

  // ── Las cifras de la app ──────────────────────────────────────────────────
  const games = getGames(ctx);
  const stats = getSessionStats(ctx, ahora);
  const spend = getAllSpendEvents(ctx);
  const events = getAllStateEvents(ctx);
  const plan = getPlannedGames(ctx);
  const resumen = getSessionsSummary(
    ctx,
    { gameId: null, deviceId: null, from: null, to: null },
    ahora,
  );
  const pendientes = getPendingSessions(ctx);
  const titulo = new Map(games.map((g) => [g.id, g.title]));

  const anios = [
    ...new Set([
      ...stats.years,
      ...events.map((e) => e.occurredAt.getFullYear()),
      ...games.flatMap((g) =>
        g.manualIterations.map((m) => m.year).filter((y): y is number => y !== null),
      ),
    ]),
  ]
    .filter((y) => y <= op.hoy.getFullYear() + 5)
    .sort((a, b) => a - b);
  const periodos: ('all' | number)[] = ['all', ...anios];
  const cabecera: Record<string, Record<string, unknown>> = {};
  const cifras: string[] = [];
  cifras.push(
    'Periodo  | Horas       | Medidas     | Juegos | Acabados | Gasto          | €/h       | Líder (cuota)',
  );
  for (const p of periodos) {
    const t = yearTotals(games, stats, spend, p);
    const medidas = measuredHoursIn(stats, p);
    const acabados = finishedGamesIn(events, p);
    let lider: { id: string; h: number } | null = null;
    for (const [id, h] of t.hoursByGame)
      if (h > 0 && (!lider || h > lider.h)) lider = { id: String(id), h };
    cabecera[String(p)] = {
      totalHours: t.totalHours,
      measured: medidas,
      totalGames: t.totalGames,
      finished: acabados,
      // What the app shows: per currency (P2-H5), never added across them.
      spentBy: t.spent,
      costPerHourBy: t.costPerHourBy,
      // The README's oracle adds every amount «sin mirar la moneda»: the same
      // per-currency figure, summed here only to compare with it.
      spent: Math.round(t.spent.reduce((s, total) => s + total.amount, 0) * 100) / 100,
      leader: lider ? titulo.get(lider.id) : null,
      leaderShare: lider && t.totalHours > 0 ? Math.round((lider.h / t.totalHours) * 100) : null,
    };
    cifras.push(
      `${String(p).padEnd(8)} | ${horas(t.totalHours).padEnd(11)} | ${horas(medidas).padEnd(11)} | ${String(t.totalGames).padEnd(6)} | ${String(acabados).padEnd(8)} | ${formatMoneyTotals(t.spent).padEnd(14)} | ${(t.costPerHourBy === null ? '—' : formatMoneyTotals(t.costPerHourBy)).padEnd(9)} | ${lider ? `${titulo.get(lider.id)?.slice(0, 40)} (${String(cabecera[String(p)].leaderShare)}%)` : '—'}`,
    );
  }
  const porEstado: Record<string, number> = {};
  for (const g of games) {
    const k = g.currentState ?? 'unplayed';
    porEstado[k] = (porEstado[k] ?? 0) + 1;
  }
  const equipos = todas(
    `SELECT d.name AS nombre, d.id AS id, count(s.id) AS n, coalesce(sum(s.durationSec), 0) AS seg
       FROM devices d LEFT JOIN sessions s ON s.deviceId = d.id AND s.syncDeleted IS NULL
      GROUP BY d.id ORDER BY n DESC`,
  );
  cifras.push('');
  cifras.push(
    `Biblioteca: ${games.length} juegos · Plan: ${plan.length} (${plan.filter((g) => g.planPinnedAt).length} en Up next) · borrados: ${recuentos.games.lapidas}`,
  );
  cifras.push(
    `Estados (Status breakdown): Unplayed ${porEstado.unplayed ?? 0} · Playing ${porEstado.started ?? 0} · Beaten ${porEstado.completed ?? 0} · On Hold ${porEstado.on_hold ?? 0} · Dropped ${porEstado.dropped ?? 0} · Resting ${porEstado.resting ?? 0} (sin fila en el desglose)`,
  );
  cifras.push(
    `Sessions sin filtro: ${resumen.sessions} sesiones · ${horas(resumen.seconds / 3600)} · ${resumen.games} juegos · media ${Math.round(resumen.avgSec)} s · mediana ${resumen.medianSec} s · más larga ${resumen.longest ? `${horas(resumen.longest.durationSec / 3600)} (${resumen.longest.gameTitle.slice(0, 40)})` : '—'}`,
  );
  cifras.push(
    `Rachas: la más larga ${resumen.streak.longest} días · la actual ${resumen.streak.current} (a ${textoLocal(ahora)}) · ritmo 90 días ${stats.pace.recentSeconds} s`,
  );
  cifras.push(
    `Duración (todas): <30m ${stats.lengthAll.counts.join(' · ')} (total ${stats.lengthAll.total}) · mediana ${stats.lengthAll.medianSec} s`,
  );
  cifras.push(`Pendientes de asignar (emulador): ${pendientes.length}`);
  cifras.push(
    `Dispositivos: ${equipos.map((e) => `${String(e.nombre)}${e.id === deviceId ? ' (este PC)' : ''} ${String(e.n)} sesiones / ${horas(Number(e.seg) / 3600)}`).join(' · ')}`,
  );
  const solapes = todas(
    `SELECT a.deviceId = b.deviceId AS mismo, count(*) AS n FROM sessions a JOIN sessions b
        ON a.id < b.id AND a.startedAt < coalesce(b.endedAt, b.startedAt) AND b.startedAt < coalesce(a.endedAt, a.startedAt)
     WHERE a.syncDeleted IS NULL AND b.syncDeleted IS NULL GROUP BY 1`,
  );
  const solape = (mismo: number): number =>
    Number(solapes.find((s) => Number(s.mismo) === mismo)?.n ?? 0);
  cifras.push(
    `Sesiones solapadas: ${solape(0)} pares entre equipos distintos · ${solape(1)} en el mismo equipo`,
  );
  const sinFecha = games
    .flatMap((g) => g.manualIterations)
    .filter((m) => m.year === null)
    .reduce((s, m) => s + m.hours, 0);
  cifras.push(`Horas a mano sin fecha (nota de All time): ${horas(sinFecha)}`);
  cifras.push(`Años con sesiones: ${[...stats.years].sort((a, b) => a - b).join(', ')}`);

  // ── Cálculo propio (SQL a pelo, aritmética aparte) frente a la app ─────────
  const cruce: Fila[] = [];
  {
    const propio = calculoPropio(todas);
    for (const p of periodos) {
      const app = cabecera[String(p)];
      const mio = propio(p);
      const igual = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
      // El gasto, moneda a moneda (la cifra de la app, `spentIn`).
      const gastoMio: MoneyTotals = moneyTotalsOf(
        [...mio.gasto].map(([currency, amount]) => ({ currency, amount })),
      );
      const gastoApp = app.spentBy as MoneyTotals;
      const mismoGasto =
        gastoApp.length === gastoMio.length &&
        gastoMio.every((total) =>
          gastoApp.some(
            (other) =>
              other.currency === total.currency && Math.abs(other.amount - total.amount) < 0.005,
          ),
        );
      const ok =
        igual(Number(app.totalHours), mio.horas) &&
        igual(Number(app.measured), mio.medidas) &&
        Number(app.totalGames) === mio.juegos &&
        Number(app.finished) === mio.acabados &&
        mismoGasto;
      cruce.push({
        que: `año ${String(p)}`,
        ok,
        detalle: `propio ${horas(mio.horas)} / medidas ${horas(mio.medidas)} / ${mio.juegos} juegos / ${mio.acabados} acabados / ${formatMoneyTotals(gastoMio)}${ok ? '' : ` · app ${horas(Number(app.totalHours))} / ${horas(Number(app.measured))} / ${String(app.totalGames)} / ${String(app.finished)} / ${formatMoneyTotals(gastoApp)}`}`,
      });
    }
  }

  // ── Recaps que la app encolaría sola con una clave de Claude ──────────────
  const recaps = recapsAutomaticos(ctx, todas, games, ahora);

  // ── El oráculo (P3) ───────────────────────────────────────────────────────
  const oraculo: Fila[] =
    op.persona === 'p3' && !op.sinOraculo
      ? contraOraculo({ ...op, cabecera, games, stats, resumen, porEstado, todas })
      : [];

  return {
    invariantes: inv,
    cruce,
    oraculo,
    cifras,
    recaps,
    recuentos,
    datos: {
      deviceId,
      cabecera,
      porEstado,
      sesiones: resumen.sessions,
      rachas: resumen.streak,
      ritmo90: stats.pace.recentSeconds,
      plan: plan.length,
      pendientes: pendientes.length,
      dispositivos: equipos,
    },
  };
}

// La aritmética propia: las reglas de README §6.4 «Reglas que entran en todas
// las cifras», con el día de juego de 06:00 a 06:00 (src/shared/playDay.ts,
// regla vigente en la app) escrito aquí aparte.
function calculoPropio(todas: (sql: string) => Row[]): (p: 'all' | number) => {
  horas: number;
  medidas: number;
  juegos: number;
  acabados: number;
  /** Importe por moneda. */
  gasto: Map<string, number>;
} {
  const vivos = `g.syncDeleted IS NULL AND NOT EXISTS (SELECT 1 FROM plan_entries pe WHERE pe.gameId = g.id AND pe.syncDeleted IS NULL)`;
  const sesiones = todas(
    `SELECT g.id AS juego, s.startedAt AS ini, s.endedAt AS fin, coalesce(s.durationSec, 0) AS seg, s.datePrecision AS p
       FROM sessions s JOIN playthroughs pt ON pt.id = s.playthroughId JOIN games g ON g.id = pt.gameId
      WHERE s.syncDeleted IS NULL AND pt.syncDeleted IS NULL AND ${vivos}`,
  );
  const anioDeSesion = (r: Row): number => {
    const f = new Date(Number(r.ini));
    const dia =
      r.p === 'datetime' && f.getHours() < 6
        ? new Date(f.getFullYear(), f.getMonth(), f.getDate() - 1)
        : f;
    return dia.getFullYear();
  };
  const pts = todas(
    `SELECT pt.id, pt.manualHours AS h, g.id AS juego, g.endless AS endless FROM playthroughs pt JOIN games g ON g.id = pt.gameId
      WHERE pt.syncDeleted IS NULL AND pt.manualHours IS NOT NULL AND ${vivos}`,
  );
  const eventos = todas(
    `SELECT e.playthroughId AS pt, e.type AS t, e.occurredAt AS f, e.datePrecision AS p, g.id AS juego
       FROM state_events e JOIN playthroughs pt ON pt.id = e.playthroughId JOIN games g ON g.id = pt.gameId
      WHERE e.syncDeleted IS NULL AND pt.syncDeleted IS NULL AND g.syncDeleted IS NULL`,
  );
  const anioManual = new Map<string, number | null>();
  for (const pt of pts) {
    if (Number(pt.endless)) {
      anioManual.set(String(pt.id), null);
      continue;
    }
    const suyos = eventos.filter((e) => e.pt === pt.id && e.p !== 'unknown');
    const finales = suyos
      .filter((e) => ['completed', 'dropped', 'on_hold'].includes(String(e.t)))
      .map((e) => Number(e.f));
    const inicios = suyos.filter((e) => e.t === 'started').map((e) => Number(e.f));
    const ancla = finales.length
      ? Math.max(...finales)
      : inicios.length
        ? Math.min(...inicios)
        : null;
    anioManual.set(String(pt.id), ancla === null ? null : new Date(ancla).getFullYear());
  }
  const gastos = todas(
    `SELECT sp.amount AS a, sp.occurredAt AS f, sp.currency AS m FROM spend_events sp JOIN games g ON g.id = sp.gameId
      WHERE sp.syncDeleted IS NULL AND g.syncDeleted IS NULL`,
  );
  const biblioteca = todas(`SELECT id FROM games g WHERE ${vivos}`).length;
  return (p) => {
    const enPeriodo = (y: number | null): boolean => p === 'all' || y === p;
    let segTodos = 0;
    let medidas = 0;
    const jugados = new Set<string>();
    for (const s of sesiones) {
      const y = anioDeSesion(s);
      if (!enPeriodo(y)) continue;
      segTodos += Number(s.seg);
      jugados.add(String(s.juego));
      if (s.fin !== null) medidas += Number(s.seg);
    }
    let manual = 0;
    for (const pt of pts) {
      const y = anioManual.get(String(pt.id)) ?? null;
      if (p !== 'all' && y !== p) continue;
      // Un valor negativo cuenta como 0 (V14-2): la regla vigente, no la del README.
      const h = Number(pt.h);
      manual += Number.isFinite(h) && h > 0 ? h : 0;
      if (h > 0) jugados.add(String(pt.juego));
    }
    const acabados = new Set(
      eventos
        .filter(
          (e) =>
            e.t === 'completed' &&
            e.p !== 'unknown' &&
            enPeriodo(new Date(Number(e.f)).getFullYear()),
        )
        .map((e) => String(e.juego)),
    ).size;
    // Por moneda, como la app: nunca se suman monedas distintas.
    const porMoneda = new Map<string, number>();
    for (const g of gastos) {
      if (!enPeriodo(new Date(Number(g.f)).getFullYear())) continue;
      const m = String(g.m || 'EUR');
      porMoneda.set(m, (porMoneda.get(m) ?? 0) + Number(g.a));
    }
    return {
      horas: segTodos / 3600 + manual,
      medidas: medidas / 3600,
      juegos: p === 'all' ? biblioteca : jugados.size,
      acabados,
      gasto: porMoneda,
    };
  };
}

// Los periodos que `runMemoriesAutoDetection` (src/main/memories/detect.ts)
// encolaría al arrancar con ANTHROPIC_API_KEY: cerrados, con actividad, sin
// recap y con el cierre en los últimos 92 días. Con la regla real
// (`listClosedPeriodsWithActivity`) sobre las sesiones, los eventos y las horas
// a mano de la base.
function recapsAutomaticos(
  ctx: QueryContext,
  todas: (sql: string) => Row[],
  games: ReturnType<typeof getGames>,
  ahora: Date,
): string[] {
  const sesiones = todas(
    `SELECT s.id, pt.gameId AS juego, s.startedAt AS ini, s.endedAt AS fin, s.durationSec AS seg, s.source AS src
       FROM sessions s JOIN playthroughs pt ON pt.id = s.playthroughId JOIN games g ON g.id = pt.gameId
      WHERE s.syncDeleted IS NULL AND pt.syncDeleted IS NULL AND g.syncDeleted IS NULL`,
  ).map((r) => ({
    id: String(r.id),
    gameId: String(r.juego),
    startedAt: new Date(Number(r.ini)),
    endedAt: r.fin === null ? null : new Date(Number(r.fin)),
    durationSec: r.seg === null ? null : Number(r.seg),
    isManual: r.src === 'legacy_manual',
  }));
  const eventos = getAllStateEvents(ctx).map((e) => ({
    gameId: e.gameId,
    type: e.type,
    occurredAt: e.occurredAt,
    datePrecision: e.datePrecision,
  }));
  const porPt = new Map<string, typeof eventos>();
  for (const e of getAllStateEvents(ctx)) {
    const lista = porPt.get(e.iterationId) ?? [];
    lista.push({
      gameId: e.gameId,
      type: e.type,
      occurredAt: e.occurredAt,
      datePrecision: e.datePrecision,
    });
    porPt.set(e.iterationId, lista);
  }
  const bloques = games.flatMap((g) =>
    g.manualIterations.map((m) => ({
      gameId: g.id,
      hours: m.hours,
      anchor: g.endless
        ? null
        : manualHoursAnchor(porPt.get(m.iterationId) ?? [], undefined, undefined, 'datePrecision'),
    })),
  );
  const { months, years } = listClosedPeriodsWithActivity(sesiones, eventos, ahora, bloques);
  const guardados = new Set(
    todas('SELECT id FROM generated_memories WHERE syncDeleted IS NULL').map((r) => String(r.id)),
  );
  const ventana = 92 * DIA_MS;
  const auto = [...months, ...years].filter((s) => {
    const fin = scopeRange(s).end.getTime();
    return (
      !guardados.has(`${s.type}:${scopeKeyOf(s)}`) &&
      ahora.getTime() >= fin &&
      ahora.getTime() - fin <= ventana
    );
  });
  const total = months.length + years.length;
  return [
    `Periodos cerrados con actividad: ${months.length} meses y ${years.length} años (${total}); recaps guardados: ${guardados.size}.`,
    auto.length === 0
      ? `Con clave de Claude, al arrancar el ${textoDia(ahora)} NO se encola ningún recap automático.`
      : `Con clave de Claude, al arrancar el ${textoDia(ahora)} se encolarían ${auto.length} recaps automáticos: ${auto.map((s) => scopeKeyOf(s)).join(', ')} (y el día que cierre el mes en curso, otro).`,
    `El botón de Ajustes (backfill) pediría ${total} recaps si alguien lo pulsa.`,
  ];
}

// ── Contra el oráculo ───────────────────────────────────────────────────────

interface OraculoEntrada extends OpcionesComprobacion {
  readonly cabecera: Record<string, Record<string, unknown>>;
  readonly games: ReturnType<typeof getGames>;
  readonly stats: ReturnType<typeof getSessionStats>;
  readonly resumen: ReturnType<typeof getSessionsSummary>;
  readonly porEstado: Record<string, number>;
  readonly todas: (sql: string) => Row[];
}

const DIAS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Diferencias que se conocen y su porqué (README frente a la app de hoy). */
const V14_2 =
  'V14-2 (shared/domain/hours.ts, countedManualHours): unas horas a mano negativas cuentan como 0, así que las −10 h de G21 ya no restan';
const EXPLICACIONES: Record<string, string> = {
  'hero_all.totalHours': V14_2,
  'hero_2026.totalHours': V14_2,
  'hero_all.finished':
    'STA-H6 (finishedGamesIn): «Games finished» cuenta JUEGOS con un final, no finales; G06, acabado dos veces, cuenta una',
  'hero_2025.totalGames':
    'gamesPlayedIn (statsTotals.ts, V13-6) cuenta un juego con CUALQUIER sesión del año, también la de 0 s de G02; el oráculo pide horas > 0',
  wd_all:
    'el oráculo pone cada sesión en su día de calendario; la app, en su día de juego (06:00-06:00, playDay.ts): G08 y G09 empiezan a la 01:30 y pasan del domingo al sábado',
  wd_2026: 'ídem: G08 y G09 (01:30 del domingo) cuentan en el sábado',
  wd_2026_peak: 'ídem: con G08 y G09 en el sábado cambia el día con más horas de 2026',
};

function contraOraculo(e: OraculoEntrada): Fila[] {
  const ruta = join(RAIZ, 'scripts', 'playtest', 'p3-oracle', 'p3oracle.py');
  const salida = spawnSync('python', ['-X', 'utf8', ruta], { encoding: 'utf8' });
  if (salida.status !== 0 || !salida.stdout) {
    return [
      {
        que: 'oráculo',
        ok: null,
        detalle: `no se pudo ejecutar python: ${salida.error?.message ?? salida.stderr}`,
      },
    ];
  }
  const o = JSON.parse(salida.stdout) as Record<string, unknown>;
  const filas: Fila[] = [];
  const hoyEsElDelPlan = textoDia(e.hoy) === '2026-12-10';
  const compara = (
    clave: string,
    esperado: unknown,
    obtenido: unknown,
    tolerancia = 1e-3,
  ): void => {
    const ok =
      typeof esperado === 'number' && typeof obtenido === 'number'
        ? Math.abs(esperado - obtenido) <= tolerancia
        : JSON.stringify(esperado) === JSON.stringify(obtenido);
    filas.push({
      que: clave,
      ok,
      detalle: `oráculo ${JSON.stringify(esperado)} · app ${JSON.stringify(obtenido)}${ok ? '' : ` — ${EXPLICACIONES[clave] ?? 'sin explicar: investigar'}`}`,
    });
  };

  // Por juego (C.4): vale también con el anexo de volumen.
  const porId = new Map(e.games.map((g) => [g.id, g]));
  const oPorJuego = o.per_game as Record<
    string,
    { total_h: number; sessions: number; state: string | null; spend: number; last: string | null }
  >;
  const gastoPorJuego = new Map<string, number>();
  for (const r of e.todas(
    'SELECT gameId, sum(amount) AS s FROM spend_events WHERE syncDeleted IS NULL GROUP BY gameId',
  )) {
    gastoPorJuego.set(String(r.gameId), Number(r.s));
  }
  let juegosBien = 0;
  const juegosMal: string[] = [];
  for (const [clave, esperado] of Object.entries(oPorJuego)) {
    const id = e.ids[`g:${clave}`];
    const g = id ? porId.get(id) : undefined;
    if (!g) {
      juegosMal.push(`${clave}: no está en la biblioteca`);
      continue;
    }
    const last = g.lastPlayedAt
      ? `${textoDia(g.lastPlayedAt)} ${String(g.lastPlayedAt.getHours()).padStart(2, '0')}:${String(g.lastPlayedAt.getMinutes()).padStart(2, '0')}`
      : null;
    const fallos: string[] = [];
    if (Math.abs(g.totalHours - esperado.total_h) > 1e-4)
      fallos.push(`horas ${g.totalHours} ≠ ${esperado.total_h}`);
    if (g.sessionCount !== esperado.sessions)
      fallos.push(`sesiones ${g.sessionCount} ≠ ${esperado.sessions}`);
    if ((g.currentState ?? null) !== esperado.state)
      fallos.push(`estado ${g.currentState} ≠ ${esperado.state}`);
    if (Math.abs((gastoPorJuego.get(id) ?? 0) - esperado.spend) > 1e-6)
      fallos.push(`gasto ≠ ${esperado.spend}`);
    // G29: el oráculo fija la sesión abierta el 2026-12-10 a las 10:00; aquí va a «hoy».
    if (last !== esperado.last && !(clave === 'G29' && !hoyEsElDelPlan))
      fallos.push(`last ${last} ≠ ${esperado.last}`);
    if (fallos.length)
      juegosMal.push(`${clave}: ${fallos.join(', ')}${clave === 'G21' ? ` — ${V14_2}` : ''}`);
    else juegosBien++;
  }
  filas.push({
    que: 'C.4 por juego (horas, sesiones, estado, gasto, last played)',
    ok: juegosMal.length === 0,
    detalle: `${juegosBien} juegos iguales${juegosMal.length ? `; distintos: ${juegosMal.join(' | ')}` : ''}`,
  });

  if (e.volumen) {
    filas.push({
      que: 'cifras agregadas',
      ok: null,
      detalle: 'no aplican: P3V añade 300 juegos; las da la tabla de cifras de arriba',
    });
    return filas;
  }

  for (const p of ['all', '2024', '2025', '2026']) {
    const h = o[`hero_${p}`] as Record<string, number>;
    const a = e.cabecera[p];
    compara(`hero_${p}.totalHours`, h.totalHours, a.totalHours);
    compara(`hero_${p}.measured`, h.measured, a.measured);
    compara(`hero_${p}.totalGames`, h.totalGames, a.totalGames);
    compara(`hero_${p}.finished`, h.finished, a.finished);
    compara(`hero_${p}.spent`, h.spent, a.spent, 0.005);
  }
  for (const p of ['all', '2024', '2025', '2026']) {
    const l = o[`len_${p}`] as { counts: number[]; total: number; median: number; longest: number };
    const a =
      p === 'all' ? e.stats.lengthAll : e.stats.lengthByYear.find((x) => x.year === Number(p));
    compara(
      `len_${p}`,
      [l.counts, l.total, l.median, l.longest],
      a ? [a.counts, a.total, a.medianSec, a.longestSec] : null,
    );
  }
  for (const y of [2024, 2025, 2026]) {
    const [seg] = o[`months_${y}_total`] as [number, string];
    const app = e.stats.days
      .filter((d) => new Date(d.dayMs).getFullYear() === y)
      .reduce((s, d) => s + d.seconds, 0);
    compara(`months_${y}_total`, seg, app);
  }
  for (const p of ['all', '2024', '2025', '2026']) {
    const app = [0, 0, 0, 0, 0, 0, 0];
    for (const d of e.stats.days) {
      const f = new Date(d.dayMs);
      if (p !== 'all' && f.getFullYear() !== Number(p)) continue;
      app[(f.getDay() + 6) % 7] += d.seconds;
    }
    compara(`wd_${p}`, o[`wd_${p}`], app);
    compara(`wd_${p}_peak`, o[`wd_${p}_peak`], DIAS[app.indexOf(Math.max(...app))]);
  }
  const ss = o.sessions_summary as Record<string, number>;
  compara('sessions_summary.seconds', ss.seconds, e.resumen.seconds);
  compara('sessions_summary.sessions', ss.sessions, e.resumen.sessions);
  compara('sessions_summary.games', ss.games, e.resumen.games);
  compara('sessions_summary.avgSec', ss.avgSec, e.resumen.avgSec, 0.01);
  compara('sessions_summary.medianSec', ss.medianSec, e.resumen.medianSec);
  const st = o.streak as { longest: number; current: number };
  compara('streak.longest', st.longest, e.resumen.streak.longest);
  if (hoyEsElDelPlan) {
    compara('streak.current', st.current, e.resumen.streak.current);
    compara('pace_recent', o.pace_recent, e.stats.pace.recentSeconds);
  } else {
    filas.push({
      que: 'streak.current y pace_recent',
      ok: null,
      detalle: `dependen de hoy (el oráculo fija 2026-12-10): app ${e.resumen.streak.current} días y ${e.stats.pace.recentSeconds} s`,
    });
  }
  const estados = o.states_all as Record<string, number>;
  const appEstados: Record<string, number> = {};
  for (const [k, v] of Object.entries(e.porEstado)) appEstados[k === 'unplayed' ? 'null' : k] = v;
  compara('states_all', ordena(estados), ordena(appEstados));
  return filas;
}

const ordena = (o: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

// ── Impresión ───────────────────────────────────────────────────────────────

const marca = (ok: boolean | null): string => (ok === null ? ' · ' : ok ? ' ✓ ' : ' ✗ ');

export function imprime(informe: Informe): string {
  const l: string[] = [];
  l.push('INVARIANTES (README §6.6.5)');
  for (const f of informe.invariantes) l.push(`${marca(f.ok)} ${f.que} — ${f.detalle}`);
  l.push('');
  l.push(
    'CIFRAS DE CABECERA SEGÚN LA APP (yearTotals, measuredHoursIn, finishedGamesIn, getSessionsSummary…)',
  );
  for (const c of informe.cifras) l.push(`   ${c}`);
  l.push('');
  l.push('CÁLCULO PROPIO (SQL a pelo) FRENTE A LA APP');
  for (const f of informe.cruce) l.push(`${marca(f.ok)} ${f.que} — ${f.detalle}`);
  if (informe.oraculo.length) {
    l.push('');
    l.push('ORÁCULO P3 (p3oracle.py) FRENTE A LA APP');
    for (const f of informe.oraculo) l.push(`${marca(f.ok)} ${f.que} — ${f.detalle}`);
  }
  l.push('');
  l.push('IA (recaps automáticos)');
  for (const r of informe.recaps) l.push(`   ${r}`);
  return l.join('\n');
}

/** El veredicto: invariantes y cruce propio en verde (el oráculo informa, sus diferencias se explican). */
export const todoBien = (informe: Informe): boolean =>
  informe.invariantes.every((f) => f.ok !== false) && informe.cruce.every((f) => f.ok !== false);

// ── Uso suelto: npx tsx scripts/playtest/generador/comprobar.ts <Afterplay2.db> ──

const esPrincipal = process.argv[1] && /comprobar\.ts$/.test(process.argv[1]);
if (esPrincipal) {
  const ruta = process.argv[2];
  if (!ruta || !existsSync(ruta)) {
    console.error(
      'Uso: npx tsx scripts/playtest/generador/comprobar.ts <ruta a Afterplay2.db generada>',
    );
    process.exit(2);
  }
  const manifiesto = JSON.parse(readFileSync(join(dirname(ruta), 'manifiesto.json'), 'utf8')) as {
    persona: 'p2' | 'p3';
    hoy: string;
    zona: string;
    volumen: boolean;
    ids: Record<string, string>;
    concurrentes: string[];
  };
  fijaZona(manifiesto.zona);
  const [y, m, d] = manifiesto.hoy.split('-').map(Number);
  const informe = comprueba(ruta, {
    persona: manifiesto.persona,
    hoy: new Date(y, m - 1, d),
    zona: manifiesto.zona,
    volumen: manifiesto.volumen,
    ids: manifiesto.ids,
    concurrentes: manifiesto.concurrentes,
  });
  console.log(imprime(informe));
  process.exit(todoBien(informe) ? 0 : 1);
}

export { diaDe, masDias };
