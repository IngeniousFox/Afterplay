import assert from 'node:assert/strict';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, describe, it } from 'node:test';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { migrate } from 'drizzle-orm/node-sqlite/migrator';
import { BOTTOM } from '../../../../shared/sync/clock';
import type { WireRow } from '../../../../shared/sync/merge';
import { createSyncEngine } from '../../../sync/engine';
import { FakeHub } from '../../../sync/__tests__/fakeHub';
import { openLocalDatabase, type LocalDatabase } from '../connection';
import { LOCAL, MIGRATIONS_FOLDER, OTHER, T0, fakeWall, rawRow, tempDir } from './helpers';

// La primera migración incremental de verdad (§8.7): una base creada con el
// esquema 1 y con filas de `sessions` (fixture sintética, como las de una base
// 2.0 ya instalada) se abre con la app nueva. La columna se añade, los datos
// no cambian, la columna nace con reloj BOTTOM en las filas viejas (§8.3) y un
// valor real que llega después de otro dispositivo gana.

const dirs: { cleanup: () => void }[] = [];
after(() => {
  for (const dir of dirs) dir.cleanup();
});

const FIRST_MIGRATION = '20261115084304_inicial';
const SECOND_MIGRATION = '20261124113635_controller_sec';
const THIRD_MIGRATION = '20261126170036_companion_notebook';
const FOURTH_MIGRATION = '20261126173036_talk_cli_session';
const FIFTH_MIGRATION = '20261126174919_talk_message_end';
const SIXTH_MIGRATION = '20261126182146_call_check';
const SEVENTH_MIGRATION = '20261130121733_talk_message_images';

// Relojes inventados (§8.2): creación, y escrituras posteriores de cada PC.
const C_CREATED = '1763020800000-0000-aaaaaa';
const C_CLOSED = '1763024400000-0000-aaaaaa';
const C_NOTE = '1763030000000-0000-bbbbbb';
const C_OPEN = '1763040000000-0000-bbbbbb';

/** Una base con el esquema 1 tal como la dejaba la app 2.0 anterior. */
function schemaOneDatabase(): { path: string; migrations: string } {
  return databaseWith([FIRST_MIGRATION]);
}

/**
 * Una base creada con SOLO las migraciones dadas (lo que traía una app
 * anterior) y las mismas filas sintéticas. Las filas valen para el esquema 1
 * y el 2: `controllerSec` es opcional.
 */
function databaseWith(published: readonly string[]): { path: string; migrations: string } {
  const dir = tempDir();
  dirs.push(dir);
  const v1 = join(dir.path, 'drizzle-old');
  mkdirSync(v1);
  for (const name of published) {
    cpSync(join(MIGRATIONS_FOLDER, name), join(v1, name), { recursive: true });
  }
  const path = join(dir.path, 'Afterplay2.db');
  const client = new DatabaseSync(path);
  try {
    migrate(drizzle({ client }), { migrationsFolder: v1 });
    const insert = (table: string, row: Record<string, string | number | null>): void => {
      const columns = Object.keys(row);
      client
        .prepare(
          `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        )
        .run(...columns.map((c) => row[c] ?? null));
    };
    const sync = (
      fields: Record<string, string>,
      updated: string,
      dirty = 0,
    ): Record<string, string | number> => ({
      syncCreated: C_CREATED,
      syncUpdated: updated,
      syncFields: JSON.stringify(fields),
      syncDirty: dirty,
    });
    insert('devices', {
      id: LOCAL,
      ...sync({}, C_CREATED),
      name: 'PC-A',
      kind: 'desktop',
      os: 'windows',
      firstSeenAt: T0,
    });
    insert('devices', {
      id: OTHER,
      ...sync({}, C_CREATED),
      name: 'PC-B',
      kind: 'desktop',
      os: 'windows',
      firstSeenAt: T0,
    });
    insert('games', { id: 'game-1', ...sync({}, C_CREATED), title: 'Celeste', addedAt: T0 });
    insert('playthroughs', {
      id: 'pt-1',
      ...sync({}, C_CREATED),
      gameId: 'game-1',
      playedPlatform: 'PC',
      origin: 'Steam',
    });
    // Cerrada por su dueño, con una nota escrita desde el otro PC.
    insert('sessions', {
      id: 'session-closed',
      ...sync(
        { endedAt: C_CLOSED, durationSec: C_CLOSED, closedBy: C_CLOSED, note: C_NOTE },
        C_NOTE,
      ),
      playthroughId: 'pt-1',
      deviceId: LOCAL,
      startedBy: 'watcher',
      source: 'measured',
      startedAt: T0,
      endedAt: T0 + 3_600_000,
      durationSec: 3600,
      datePrecision: 'datetime',
      lastSeenAt: T0 + 3_540_000,
      closedBy: 'owner',
      note: 'boss at last',
    });
    // Abierta en el otro PC, pendiente de subir aquí (por la nota).
    insert('sessions', {
      id: 'session-open',
      ...sync({ lastSeenAt: C_OPEN }, C_OPEN, 1),
      playthroughId: 'pt-1',
      deviceId: OTHER,
      startedBy: 'play',
      source: 'measured',
      startedAt: T0 + 7_200_000,
      datePrecision: 'datetime',
      lastSeenAt: T0 + 7_260_000,
    });
    // Una importada de la 1.x, con su lápida.
    insert('sessions', {
      id: 'session-legacy',
      ...sync({ closedBy: BOTTOM, syncDeleted: C_NOTE }, C_NOTE),
      syncDeleted: C_NOTE,
      playthroughId: 'pt-1',
      deviceId: LOCAL,
      startedBy: 'watcher',
      source: 'legacy_manual',
      startedAt: T0 - 86_400_000,
      endedAt: T0 - 82_800_000,
      durationSec: 3600,
      datePrecision: 'day',
    });
  } finally {
    client.close();
  }
  return { path, migrations: v1 };
}

const SESSION_IDS = ['session-closed', 'session-open', 'session-legacy'];

function readAll(path: string): Record<string, Record<string, unknown>> {
  const client = new DatabaseSync(path);
  try {
    const out: Record<string, Record<string, unknown>> = {};
    for (const id of SESSION_IDS) {
      out[id] = { ...client.prepare('SELECT * FROM sessions WHERE id = ?').get(id) };
    }
    return out;
  } finally {
    client.close();
  }
}

function openUpgraded(path: string): LocalDatabase {
  return openLocalDatabase({
    path,
    deviceId: LOCAL,
    migrationsFolder: MIGRATIONS_FOLDER,
    wall: fakeWall(T0 + 10 * 86_400_000).wall,
  });
}

describe('migración incremental del esquema 1 al 2 (sessions.controllerSec)', () => {
  it('añade la columna sin tocar los datos y con reloj BOTTOM en las filas viejas', () => {
    const { path } = schemaOneDatabase();
    const before = readAll(path);
    assert.equal('controllerSec' in before['session-closed']!, false, 'la base es de esquema 1');

    const local = openUpgraded(path);
    try {
      const migrations = local.db.$client
        .prepare('SELECT name FROM __drizzle_migrations ORDER BY id')
        .all()
        .map((row) => row.name);
      assert.deepEqual(migrations, [
        FIRST_MIGRATION,
        SECOND_MIGRATION,
        THIRD_MIGRATION,
        FOURTH_MIGRATION,
        FIFTH_MIGRATION,
        SIXTH_MIGRATION,
        SEVENTH_MIGRATION,
      ]);

      for (const id of SESSION_IDS) {
        const was = before[id]!;
        const now = rawRow(local, 'sessions', id)!;
        assert.equal(now.controllerSec, null, `${id}: null = no medido`);
        // Todas las columnas de antes, idénticas salvo `syncFields`.
        for (const [column, value] of Object.entries(was)) {
          if (column === 'syncFields') continue;
          assert.deepEqual(now[column], value, `${id}.${column}`);
        }
        const oldFields = JSON.parse(String(was.syncFields)) as Record<string, string>;
        const newFields = JSON.parse(String(now.syncFields)) as Record<string, string>;
        assert.deepEqual(newFields, { ...oldFields, controllerSec: BOTTOM }, `${id}: relojes`);
      }
      // Las demás tablas sincronizadas no cambian.
      assert.equal(rawRow(local, 'games', 'game-1')?.syncFields, '{}');
    } finally {
      local.close();
    }
  });

  it('volver a abrir no vuelve a migrar ni a sellar', () => {
    const { path } = schemaOneDatabase();
    openUpgraded(path).close();
    const once = readAll(path);
    openUpgraded(path).close();
    assert.deepEqual(readAll(path), once);
  });

  it('una fusión posterior con el valor real de otro dispositivo gana', async () => {
    const { path } = schemaOneDatabase();
    const local = openUpgraded(path);
    try {
      // El hub (ya desplegado, §8.7) tiene la sesión abierta de PC-B y PC-B la
      // cierra con su medida. Su reloj de pared va ATRASADO respecto al de la
      // creación de la fila: con el reloj implícito (`syncCreated`) en vez de
      // BOTTOM, el null local empataría o ganaría según el reloj, y se
      // perdería el dato.
      const hub = new FakeHub(T0 + 10 * 86_400_000);
      const behind = '1763010000000-0000-bbbbbb';
      assert.ok(behind < C_CREATED);
      const closedByOther: WireRow = {
        table: 'sessions',
        id: 'session-closed',
        created: C_CREATED,
        deleted: null,
        fields: { controllerSec: 2400 },
        clocks: { controllerSec: behind },
      };
      hub.inject(closedByOther);

      const engine = createSyncEngine({ local, transport: hub, now: () => hub.time });
      const result = await engine.runCycle();
      assert.equal(result.status, 'ok', result.error?.message);

      const row = rawRow(local, 'sessions', 'session-closed')!;
      assert.equal(row.controllerSec, 2400);
      assert.equal(JSON.parse(String(row.syncFields)).controllerSec, behind);
      // Lo demás de la fila sigue igual (la nota de PC-B, el cierre del dueño).
      assert.equal(row.note, 'boss at last');
      assert.equal(row.durationSec, 3600);
      // Y el hub converge con lo mismo.
      assert.equal(hub.get('sessions', 'session-closed')?.fields.controllerSec, 2400);
      assert.equal(hub.get('sessions', 'session-closed')?.fields.note, 'boss at last');
    } finally {
      local.close();
    }
  });
});

/** Todas las filas de todas las tablas de una base, por tabla, en orden estable. */
function dumpTables(path: string): Record<string, unknown[]> {
  const client = new DatabaseSync(path);
  try {
    const names = client
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY name",
      )
      .all()
      .map((row) => String(row.name));
    const out: Record<string, unknown[]> = {};
    for (const name of names) {
      out[name] = client
        .prepare(`SELECT * FROM "${name}" ORDER BY rowid`)
        .all()
        .map((row) => ({ ...row }));
    }
    return out;
  } finally {
    client.close();
  }
}

const COMPANION_TABLES = [
  'notebook_notes',
  'notebook_calls',
  'local_talk_conversations',
  'local_talk_messages',
];

describe('migración del esquema 2 al 3 (cuaderno del compañero)', () => {
  it('solo añade tablas: las de antes quedan idénticas y las nuevas, vacías', () => {
    const { path } = databaseWith([FIRST_MIGRATION, SECOND_MIGRATION]);
    const before = dumpTables(path);
    for (const name of COMPANION_TABLES) assert.equal(name in before, false, name);

    openUpgraded(path).close();
    const after = dumpTables(path);
    for (const name of COMPANION_TABLES) assert.deepEqual(after[name], [], name);
    // Ninguna fila sincronizada de antes cambia: ni datos, ni relojes, ni
    // `syncDirty`. (Las locales de mantenimiento las toca abrir la base: el id
    // corto del reloj se sortea en `local_sync_state`.)
    for (const [name, rows] of Object.entries(before)) {
      if (name.startsWith('local_')) continue;
      assert.deepEqual(after[name], rows, name);
    }
  });

  it('el cuaderno sube en el siguiente ciclo y las conversaciones no salen del PC', async () => {
    const { path } = databaseWith([FIRST_MIGRATION, SECOND_MIGRATION]);
    const local = openUpgraded(path);
    try {
      const note = local.store.create('notebook_notes', {
        text: 'Likes short runs that end on a reveal.',
        section: 'pulls_you_in',
        originKind: 'talk',
        originAt: new Date(T0),
        createdAt: new Date(T0),
        updatedAt: new Date(T0),
      });
      const call = local.store.create('notebook_calls', {
        gameId: 'game-1',
        gameTitle: 'Invented Game',
        stance: 'will_like',
        statement: 'You will like the second half more than the first.',
        madeAt: new Date(T0),
        resolution: 'open',
      });
      local.db.$client
        .prepare(
          `INSERT INTO local_talk_conversations (id, title, createdAt, lastActivityAt, engine) VALUES (?, ?, ?, ?, ?)`,
        )
        .run('conversation-1', 'A private talk', T0, T0, 'api-key');

      const hub = new FakeHub(T0 + 10 * 86_400_000);
      const engine = createSyncEngine({ local, transport: hub, now: () => hub.time });
      const result = await engine.runCycle();
      assert.equal(result.status, 'ok', result.error?.message);

      assert.equal(hub.get('notebook_notes', note.id)?.fields.section, 'pulls_you_in');
      assert.equal(hub.get('notebook_calls', call.id)?.fields.gameId, 'game-1');
      const pushedTables = new Set(hub.pushBodies.flatMap((body) => body.rows.map((r) => r.table)));
      assert.ok(pushedTables.has('notebook_notes'));
      for (const table of pushedTables) assert.ok(!table.startsWith('local_'), table);
      assert.equal(hub.count('local_talk_conversations'), 0);
    } finally {
      local.close();
    }
  });
});

describe('migración de las imágenes de Talk (local_talk_messages.attachments)', () => {
  it('añade una columna local vacía: los mensajes de antes siguen igual y nada sube al hub', async () => {
    const { path } = databaseWith([
      FIRST_MIGRATION,
      SECOND_MIGRATION,
      THIRD_MIGRATION,
      FOURTH_MIGRATION,
      FIFTH_MIGRATION,
      SIXTH_MIGRATION,
    ]);
    // Una charla de antes, con un mensaje, escrita con el esquema anterior.
    const client = new DatabaseSync(path);
    try {
      client
        .prepare(
          `INSERT INTO local_talk_conversations (id, title, createdAt, lastActivityAt, engine) VALUES (?, ?, ?, ?, ?)`,
        )
        .run('conversation-1', 'A private talk', T0, T0, 'api-key');
      client
        .prepare(
          `INSERT INTO local_talk_messages (id, conversationId, position, role, text, at) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('message-1', 'conversation-1', 0, 'user', 'Stuck on a bridge.', T0);
    } finally {
      client.close();
    }
    const before = dumpTables(path);
    assert.equal('attachments' in (before.local_talk_messages![0] as object), false);

    const local = openUpgraded(path);
    try {
      const after = dumpTables(path);
      const message = after.local_talk_messages![0] as Record<string, unknown>;
      assert.equal(message.attachments, null);
      assert.equal(message.text, 'Stuck on a bridge.');
      for (const [name, rows] of Object.entries(before)) {
        if (name.startsWith('local_')) continue;
        assert.deepEqual(after[name], rows, name);
      }
      // Una imagen guardada en la columna no viaja: el sync no conoce la tabla.
      local.db.$client.prepare('UPDATE local_talk_messages SET attachments = ? WHERE id = ?').run(
        JSON.stringify([
          {
            id: 'image-1',
            mediaType: 'image/png',
            width: 10,
            height: 10,
            bytes: 100,
            fileName: 'image-1.png',
          },
        ]),
        'message-1',
      );
      const hub = new FakeHub(T0 + 10 * 86_400_000);
      const engine = createSyncEngine({ local, transport: hub, now: () => hub.time });
      const result = await engine.runCycle();
      assert.equal(result.status, 'ok', result.error?.message);
      const pushed = new Set(hub.pushBodies.flatMap((body) => body.rows.map((r) => r.table)));
      for (const table of pushed) assert.ok(!table.startsWith('local_'), table);
      assert.equal(hub.count('local_talk_messages'), 0);
    } finally {
      local.close();
    }
  });
});
