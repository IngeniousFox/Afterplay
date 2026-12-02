import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Azar } from './azar';
import { aLas, fijaZona, masDias, textoDia, textoLocal } from './fechas';
import { Guion, ejecuta, type OtroEquipo } from './motor';
import { P2_EQUIPOS, personaP2 } from './p2';
import { personaP3 } from './p3';

// La puerta de entrada del generador: elige la persona, prepara la identidad
// y las opciones, escribe la base y deja al lado el manifiesto (y, si no se
// dio el id de la máquina de destino, un machine-saves.json para ella).

export const RAIZ = resolve(fileURLToPath(import.meta.url), '../../../..');
export const BASE = 'Afterplay2.db';
export const MANIFIESTO = 'manifiesto.json';
export const MAQUINA = 'machine-saves.json';

export type Persona = 'p2' | 'p3';

export interface OpcionesGenerador {
  readonly persona: Persona;
  readonly semilla: string;
  /** Hoy a medianoche local (en la zona `zona`). */
  readonly hoy: Date;
  readonly carpeta: string;
  readonly zona: string;
  /** El `machineId` de la máquina de destino; sin él, uno sembrado. */
  readonly equipo: { readonly deviceId: string; readonly nombre: string } | null;
  readonly sinRecientes: boolean;
  readonly volumen: boolean;
}

export interface ResultadoGenerador {
  readonly ruta: string;
  readonly deviceId: string;
  readonly otros: Readonly<Record<string, OtroEquipo>>;
  readonly ids: Readonly<Record<string, string>>;
  readonly pasos: number;
  readonly ms: number;
  readonly resumen: string[];
  readonly maquinaEscrita: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** La carpeta por defecto: `D:\AfterplayPlaytest\personas\<persona>-<semilla>-<hoy>`. */
export const carpetaPorDefecto = (persona: string, semilla: string, hoy: Date): string =>
  join('D:\\AfterplayPlaytest\\personas', `${persona}-${semilla}-${textoDia(hoy)}`);

/**
 * Rechaza cualquier destino dentro de los datos de una Afterplay instalada
 * (`%APPDATA%\Afterplay*`) o dentro del repositorio. Nunca se escribe ahí.
 */
export function compruebaDestino(carpeta: string, permitirTemporal = false): void {
  const ruta = resolve(carpeta).toLowerCase();
  const appData = process.env.APPDATA ? resolve(process.env.APPDATA).toLowerCase() : null;
  // Las carpetas de datos de Afterplay (la instalada y los perfiles) viven en
  // %APPDATA%: se rechaza todo lo que caiga dentro, sin mirar el nombre.
  if (appData && (ruta === appData || ruta.startsWith(`${appData}${sep}`))) {
    throw new Error(`Destino prohibido (dentro de %APPDATA%): ${carpeta}`);
  }
  const raiz = RAIZ.toLowerCase();
  if (!permitirTemporal && (ruta === raiz || ruta.startsWith(`${raiz}${sep}`))) {
    throw new Error(`El destino tiene que estar fuera del repositorio: ${carpeta}`);
  }
}

/** El id y el nombre de una máquina, leídos de una COPIA de su machine-saves.json. */
export function leeEquipo(ruta: string): { deviceId: string; nombre: string } {
  compruebaDestino(ruta, true);
  const datos = JSON.parse(readFileSync(ruta, 'utf8')) as {
    machineId?: unknown;
    machineName?: unknown;
  };
  if (typeof datos.machineId !== 'string' || !UUID.test(datos.machineId.toLowerCase())) {
    throw new Error(`${ruta} no trae un machineId válido`);
  }
  return {
    deviceId: datos.machineId.toLowerCase(),
    nombre: typeof datos.machineName === 'string' ? datos.machineName : 'ESTE-PC',
  };
}

const versionApp = (): string =>
  (JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { version: string }).version;

export function commitActual(): { commit: string | null; cambiosSinGuardar: boolean | null } {
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: RAIZ,
      encoding: 'utf8',
    }).trim();
    const estado = execFileSync('git', ['status', '--porcelain'], { cwd: RAIZ, encoding: 'utf8' });
    return { commit, cambiosSinGuardar: estado.trim().length > 0 };
  } catch {
    return { commit: null, cambiosSinGuardar: null };
  }
}

export function genera(op: OpcionesGenerador, permitirTemporal = false): ResultadoGenerador {
  fijaZona(op.zona);
  compruebaDestino(op.carpeta, permitirTemporal);
  if (op.persona === 'p3' && op.zona !== 'Europe/Madrid') {
    throw new Error('P3 está escrita en hora de Madrid (README §6.4): usa --zona Europe/Madrid');
  }
  // La última fila con fecha fija de la tabla es la sesión de G29 del 2026-11-20.
  if (op.persona === 'p3' && op.hoy.getTime() < new Date(2026, 10, 21).getTime()) {
    throw new Error('P3 necesita --hoy 2026-11-21 o posterior (sus filas son de fecha fija)');
  }
  mkdirSync(op.carpeta, { recursive: true });
  const ruta = join(op.carpeta, BASE);
  if (existsSync(ruta)) throw new Error(`Ya hay una base en ${ruta}; bórrala o elige otra carpeta`);

  const azar = new Azar(`${op.semilla}/identidad`);
  const propio = azar.uuid();
  const deviceId = op.equipo?.deviceId ?? propio;
  const otros: Record<string, OtroEquipo> =
    op.persona === 'p2'
      ? {
          OTRO: { deviceId: azar.uuid(), nombre: P2_EQUIPOS.OTRO, home: 'C:\\Users\\Probador' },
          BOLSILLO: {
            deviceId: azar.uuid(),
            nombre: P2_EQUIPOS.BOLSILLO,
            home: 'C:\\Users\\Probador',
          },
        }
      : { D2: { deviceId: azar.uuid(), nombre: 'OTRO-PC', home: 'C:\\Users\\Probador' } };

  const guion = new Guion();
  let resumen: string[] = [];
  if (op.persona === 'p2') {
    resumen = personaP2(guion, {
      hoy: op.hoy,
      semilla: op.semilla,
      sinRecientes: op.sinRecientes,
    }).resumen;
  } else {
    personaP3(guion, { hoy: op.hoy, semilla: op.semilla, volumen: op.volumen });
  }

  const resultado = ejecuta(guion, {
    destino: ruta,
    migraciones: join(RAIZ, 'drizzle-v2'),
    deviceId,
    nombreEquipo: op.equipo?.nombre ?? 'ESTE-PC',
    home: 'C:\\Users\\Probador',
    appVersion: versionApp(),
    semilla: op.semilla,
    // El reloj de pared se queda en hoy a las 00:00: ningún reloj de sync por
    // delante de la hora a la que se pondrá la máquina.
    tope: aLas(op.hoy, 0),
    otros,
  });

  // Sin el id de la máquina de destino, la base trae uno inventado: se deja el
  // machine-saves.json que lo acompaña (formato de e2e/sandbox.ts).
  const maquinaEscrita = op.equipo === null;
  if (maquinaEscrita) {
    writeFileSync(
      join(op.carpeta, MAQUINA),
      `${JSON.stringify(
        {
          version: 1,
          machineId: deviceId,
          machineName: 'ESTE-PC',
          home: 'C:/Users/Probador',
          identity: null,
          saveLocationOverrides: {},
        },
        null,
        2,
      )}\n`,
    );
  }

  return {
    ruta,
    deviceId,
    otros,
    ids: Object.fromEntries(resultado.ids),
    pasos: resultado.pasos,
    ms: resultado.ms,
    resumen: [
      ...resumen,
      `hoy: ${textoDia(op.hoy)} (${op.zona}); relojes de sync hasta ${textoLocal(aLas(op.hoy, 0))}`,
      `ayer: ${textoDia(masDias(op.hoy, -1))}`,
    ],
    maquinaEscrita,
  };
}
