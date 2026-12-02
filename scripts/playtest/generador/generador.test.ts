import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, describe, it } from 'node:test';
import { tempDir } from '../../../src/main/db/v2/__tests__/helpers';
import { comprueba, todoBien } from './comprobar';
import { fijaZona, local } from './fechas';
import { MAQUINA, compruebaDestino, genera } from './generador';
import { P3_CONCURRENTES_PERMITIDOS } from './p3';

// Se ejecuta aparte (no entra en el glob de `npm test`):
//   npx tsx --test scripts/playtest/generador/generador.test.ts
//
// Genera P3 (la tabla de README §6.4, pequeña y rápida) y una P2 recortada en
// una carpeta temporal, y comprueba un puñado de invariantes y cifras. Con
// «hoy» fijo: no depende de la hora a la que corra.

fijaZona('Europe/Madrid');
const HOY = local(2026, 12, 10);
const carpeta = tempDir();
after(() => carpeta.cleanup());

const vuelca = (ruta: string): string => {
  const db = new DatabaseSync(ruta, { readOnly: true });
  try {
    const tablas = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name <> '__drizzle_migrations' ORDER BY name",
      )
      .all() as { name: string }[];
    // Sin los relojes de sync: las filas "llegadas por sync" de otro PC
    // (`insertSynced` de las fixtures) numeran sus relojes con un contador del
    // módulo, que sigue contando entre dos generaciones del MISMO proceso. En
    // dos ejecuciones separadas salen iguales también (ver LEEME).
    const RELOJES = new Set(['syncCreated', 'syncUpdated', 'syncFields']);
    const sinRelojes = (fila: Record<string, unknown>): Record<string, unknown> =>
      Object.fromEntries(Object.entries(fila).filter(([columna]) => !RELOJES.has(columna)));
    return tablas
      .map(({ name }) => {
        const filas = db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all() as Record<
          string,
          unknown
        >[];
        return `${name}\n${JSON.stringify(filas.map(sinRelojes))}`;
      })
      .join('\n');
  } finally {
    db.close();
  }
};

describe('generador de personas', () => {
  it('P3: la tabla de §6.4 pasa los 18 invariantes y da las cifras por juego', () => {
    const r = genera(
      {
        persona: 'p3',
        semilla: 'prueba',
        hoy: HOY,
        carpeta: join(carpeta.path, 'p3'),
        zona: 'Europe/Madrid',
        equipo: null,
        sinRecientes: false,
        volumen: false,
      },
      true,
    );
    assert.ok(
      existsSync(join(carpeta.path, 'p3', MAQUINA)),
      'sin --equipo deja machine-saves.json',
    );
    const informe = comprueba(r.ruta, {
      persona: 'p3',
      hoy: HOY,
      zona: 'Europe/Madrid',
      volumen: false,
      ids: r.ids,
      concurrentes: P3_CONCURRENTES_PERMITIDOS,
      sinOraculo: true,
    });
    assert.equal(informe.invariantes.length, 18);
    for (const f of informe.invariantes) assert.equal(f.ok, true, `${f.que}: ${f.detalle}`);
    assert.ok(todoBien(informe));
    assert.deepEqual(informe.recuentos.games, { vivas: 35, lapidas: 1 });
    assert.equal(informe.recuentos.plan_entries.vivas, 6);
    const datos = informe.datos as {
      sesiones: number;
      rachas: { longest: number; current: number };
      ritmo90: number;
      cabecera: Record<string, { measured: number; totalGames: number; spent: number }>;
    };
    assert.equal(datos.sesiones, 928);
    assert.deepEqual(datos.rachas, { longest: 900, current: 1 });
    assert.equal(datos.ritmo90, 14400);
    assert.equal(datos.cabecera.all.totalGames, 29);
    assert.ok(Math.abs(datos.cabecera.all.measured - 2079.5330555) < 1e-6);
    assert.equal(datos.cabecera.all.spent, 1000264.99);
  });

  it('P3: misma semilla y mismo hoy, mismas filas', () => {
    const op = {
      persona: 'p3' as const,
      semilla: 'prueba',
      hoy: HOY,
      zona: 'Europe/Madrid',
      equipo: { deviceId: '0194c2f0-aaaa-7000-8000-00000000000a', nombre: 'VM' },
      sinRecientes: false,
      volumen: false,
    };
    const a = genera({ ...op, carpeta: join(carpeta.path, 'a') }, true);
    const b = genera({ ...op, carpeta: join(carpeta.path, 'b') }, true);
    assert.equal(a.deviceId, '0194c2f0-aaaa-7000-8000-00000000000a');
    assert.ok(!existsSync(join(carpeta.path, 'a', MAQUINA)), 'con --equipo no hace falta');
    assert.equal(vuelca(a.ruta), vuelca(b.ruta));
  });

  it('P2 sin lo reciente: 420 + 60 juegos, invariantes en verde, ningún recap automático', () => {
    const r = genera(
      {
        persona: 'p2',
        semilla: 'prueba',
        hoy: HOY,
        carpeta: join(carpeta.path, 'p2'),
        zona: 'Europe/Madrid',
        equipo: null,
        sinRecientes: true,
        volumen: false,
      },
      true,
    );
    const informe = comprueba(r.ruta, {
      persona: 'p2',
      hoy: HOY,
      zona: 'Europe/Madrid',
      volumen: false,
      ids: r.ids,
      concurrentes: [],
      sinOraculo: true,
    });
    for (const f of [...informe.invariantes, ...informe.cruce]) {
      assert.notEqual(f.ok, false, `${f.que}: ${f.detalle}`);
    }
    assert.equal(informe.recuentos.plan_entries.vivas, 60);
    assert.equal(informe.recuentos.games.vivas, 480);
    assert.equal(informe.recuentos.devices.vivas, 3);
    assert.match(informe.recaps[1], /NO se encola/);
  });

  it('nunca escribe en %APPDATA%', () => {
    const appData = process.env.APPDATA ?? 'C:\\Users\\x\\AppData\\Roaming';
    process.env.APPDATA = appData;
    assert.throws(() => compruebaDestino(join(appData, 'Afterplay')), /prohibido/);
  });
});
