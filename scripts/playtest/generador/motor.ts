import { existsSync, rmSync } from 'node:fs';
import { openLocalDatabase } from '../../../src/main/db/v2/connection';
import {
  createQueryContext,
  type QueryContext,
} from '../../../src/main/db/v2/queries/common/context';
import { ensureThisDevice } from '../../../src/main/db/v2/queries/common/device';
import {
  asOtherDevice,
  type OtherDevice,
} from '../../../src/main/db/v2/queries/common/__tests__/fixtures';
import { fakeWall } from '../../../src/main/db/v2/__tests__/helpers';
import { APP_SCHEMA_VERSION } from '../../../src/main/db/v2/schemaVersion';
import { Azar } from './azar';

// EL MOTOR: escribe una lista de hechos fechados POR LA PUERTA de la app, en
// orden cronológico, con un reloj de pared falso (README §6.6.2).
//
// - La base se crea con las migraciones reales (`drizzle-v2/`) y se abre con
//   `openLocalDatabase`, la misma función que usa la app.
// - Cada hecho se escribe con el reloj puesto en su fecha de escritura (nunca
//   por delante de `tope`): así los UUIDv7, `syncCreated` y el orden de
//   creación cuentan la misma historia que las fechas.
// - Las filas se escriben con las consultas de la app (`ctx.store`, los `seed*`
//   de los tests de consultas, `promotePlannedGame`, `moveToPlan`,
//   `deleteGame`…): ids, relojes y columnas derivadas son los de la app.
// - Mientras escribe, el azar del sistema (`crypto.getRandomValues`, del que
//   salen los UUIDv7 y el id corto del dispositivo) se sustituye por uno
//   sembrado: con la misma semilla, la misma base. Se restaura al terminar.
// - Al final, `VACUUM INTO` a un solo fichero sin `-wal` (como backupCore.ts).

export type Paso = (mundo: Mundo) => void;

export interface Mundo {
  readonly ctx: QueryContext;
  readonly deviceId: string;
  /** El id que guardó un paso anterior con esa clave. Lanza si no existe. */
  id(clave: string): string;
  tiene(clave: string): boolean;
  guarda(clave: string, id: string): void;
  /** Otro dispositivo declarado en las opciones (se crea su fila la primera vez). */
  otro(clave: string): OtherDevice;
}

interface PasoFechado {
  readonly en: number;
  readonly n: number;
  readonly que: string;
  readonly hacer: Paso;
}

/** La lista de hechos de una persona. Se ordena por fecha de escritura, estable. */
export class Guion {
  private readonly pasos: PasoFechado[] = [];
  private readonly creado = new Map<string, number>();

  /** Un paso a escribir en `en`. */
  en(en: Date, que: string, hacer: Paso): void {
    if (!Number.isFinite(en.getTime())) throw new Error(`fecha inválida en el paso ${que}`);
    this.pasos.push({ en: en.getTime(), n: this.pasos.length, que, hacer });
  }

  /** Apunta cuándo se crea una clave (para que sus hijos no se escriban antes). */
  nace(clave: string, en: Date): void {
    if (this.creado.has(clave)) throw new Error(`clave repetida: ${clave}`);
    this.creado.set(clave, en.getTime());
  }

  /** El momento de escritura de un hijo: su fecha, pero nunca antes que sus padres. */
  despuesDe(en: Date, ...padres: string[]): Date {
    let ms = en.getTime();
    for (const padre of padres) {
      const nacido = this.creado.get(padre);
      if (nacido === undefined) throw new Error(`padre sin declarar: ${padre}`);
      ms = Math.max(ms, nacido);
    }
    return new Date(ms);
  }

  nacido(clave: string): Date {
    const ms = this.creado.get(clave);
    if (ms === undefined) throw new Error(`sin declarar: ${clave}`);
    return new Date(ms);
  }

  get tamano(): number {
    return this.pasos.length;
  }

  ordenados(): readonly PasoFechado[] {
    return [...this.pasos].sort((a, b) => a.en - b.en || a.n - b.n);
  }
}

export interface OtroEquipo {
  readonly deviceId: string;
  readonly nombre: string;
  readonly home: string;
}

export interface OpcionesMotor {
  /** Fichero final (`…\Afterplay2.db`). Su carpeta tiene que existir. */
  readonly destino: string;
  readonly migraciones: string;
  /** El dispositivo «este PC»: dueño de todo lo que no se escriba como de otro. */
  readonly deviceId: string;
  readonly nombreEquipo: string;
  readonly home: string;
  readonly appVersion: string;
  readonly semilla: string;
  /** El reloj de pared nunca pasa de aquí (README §6.6.5, invariante 18). */
  readonly tope: Date;
  readonly otros: Readonly<Record<string, OtroEquipo>>;
}

export interface ResultadoMotor {
  readonly ids: ReadonlyMap<string, string>;
  readonly pasos: number;
  readonly ms: number;
}

const SIDECARS = ['', '-wal', '-shm', '-journal'];

const borraConSidecars = (ruta: string): void => {
  for (const sufijo of SIDECARS) rmSync(`${ruta}${sufijo}`, { force: true });
};

/** Sustituye el azar del sistema por uno sembrado mientras corre `fn`. */
function conAzarSembrado<T>(semilla: string, fn: () => T): T {
  const azar = new Azar(`${semilla}/puerta`);
  const cripto = globalThis.crypto;
  const propia = Object.getOwnPropertyDescriptor(cripto, 'getRandomValues');
  Object.defineProperty(cripto, 'getRandomValues', {
    configurable: true,
    writable: true,
    value: <A extends ArrayBufferView | null>(array: A): A => {
      if (array) azar.rellena(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
      return array;
    },
  });
  try {
    return fn();
  } finally {
    if (propia) Object.defineProperty(cripto, 'getRandomValues', propia);
    else delete (cripto as unknown as Record<string, unknown>).getRandomValues;
  }
}

export function ejecuta(guion: Guion, op: OpcionesMotor): ResultadoMotor {
  const inicio = performance.now();
  if (existsSync(op.destino)) throw new Error(`ya existe ${op.destino}`);
  const trabajo = `${op.destino}.generando`;
  borraConSidecars(trabajo);

  const pasos = guion.ordenados();
  const tope = op.tope.getTime();
  const primero = Math.min(pasos[0]?.en ?? tope, tope);
  const ids = new Map<string, string>();

  conAzarSembrado(op.semilla, () => {
    const wall = fakeWall(primero);
    const local = openLocalDatabase({
      path: trabajo,
      deviceId: op.deviceId,
      migrationsFolder: op.migraciones,
      wall: wall.wall,
    });
    try {
      const ctx = createQueryContext(local, { now: () => new Date(wall.wall()) });
      ensureThisDevice(ctx, {
        name: op.nombreEquipo,
        home: op.home,
        appVersion: op.appVersion,
        schemaVersion: APP_SCHEMA_VERSION,
        now: ctx.now(),
      });

      const otros = new Map<string, OtherDevice>();
      const mundo: Mundo = {
        ctx,
        deviceId: op.deviceId,
        id: (clave) => {
          const id = ids.get(clave);
          if (id === undefined) throw new Error(`id sin escribir todavía: ${clave}`);
          return id;
        },
        tiene: (clave) => ids.has(clave),
        guarda: (clave, id) => {
          if (ids.has(clave)) throw new Error(`clave repetida: ${clave}`);
          ids.set(clave, id);
        },
        otro: (clave) => {
          const hecho = otros.get(clave);
          if (hecho) return hecho;
          const equipo = op.otros[clave];
          if (!equipo) throw new Error(`equipo sin declarar: ${clave}`);
          const nuevo = asOtherDevice(ctx, {
            deviceId: equipo.deviceId,
            name: equipo.nombre,
            home: equipo.home,
          });
          otros.set(clave, nuevo);
          return nuevo;
        },
      };

      // Una sola transacción de la puerta: un fsync en vez de miles. Si un paso
      // falla, no queda media base.
      ctx.store.transaction(() => {
        for (const paso of pasos) {
          wall.set(Math.min(paso.en, tope));
          try {
            paso.hacer(mundo);
          } catch (error) {
            throw new Error(`paso «${paso.que}»: ${(error as Error).message}`, { cause: error });
          }
        }
      });

      const escapado = op.destino.replace(/'/g, "''");
      local.db.$client.exec(`VACUUM INTO '${escapado}'`);
    } finally {
      local.close();
      borraConSidecars(trabajo);
    }
  });

  return { ids, pasos: pasos.length, ms: performance.now() - inicio };
}
