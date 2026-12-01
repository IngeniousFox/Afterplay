/* eslint-disable @typescript-eslint/explicit-function-return-type -- JavaScript sin tipos: corre con el Node suelto del kit */
// Lee la base de Afterplay SIN tocarla (docs/prueba-a-fondo/README.md §5.8):
// copia el fichero y su registro de escritura a una carpeta temporal y consulta
// la copia. Nunca abre la base viva.
//
//   node consulta.mjs "<SQL>" [carpeta de datos]
//
// Imprime las filas en JSON. Usa el SQLite que trae Node.
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const sql = process.argv[2];
const dataDir = process.argv[3] ?? join(process.env.APPDATA, 'Afterplay');
const work = mkdtempSync(join(tmpdir(), 'consulta-'));
try {
  for (const suffix of ['', '-wal', '-shm']) {
    const source = join(dataDir, `Afterplay2.db${suffix}`);
    if (existsSync(source)) copyFileSync(source, join(work, `copia.db${suffix}`));
  }
  const database = new DatabaseSync(join(work, 'copia.db'));
  const rows = database.prepare(sql).all();
  database.close();
  console.log(JSON.stringify(rows));
} finally {
  rmSync(work, { recursive: true, force: true });
}
