import {
  seedCatalog,
  seedCheck,
  seedEmulator,
  seedGame,
  seedInstall,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  seedUnlock,
} from '../../../src/main/db/v2/queries/common/__tests__/fixtures';
import { deleteGame } from '../../../src/main/db/v2/queries/games/deleteGame';
import { moveToPlan } from '../../../src/main/db/v2/queries/games/moveToPlan';
import { setPlanPinned } from '../../../src/main/db/v2/queries/games/planPins';
import { promotePlannedGame } from '../../../src/main/db/v2/queries/games/promotePlannedGame';
import { deleteIteration } from '../../../src/main/db/v2/queries/playthroughs/playthroughs';
import type {
  DatePrecision,
  ExternalCheckSource,
  ReleaseDatePrecision,
  SpendType,
  StateEventDatePrecision,
  StateEventType,
} from '../../../src/main/db/v2/schema';
import type { Guion } from './motor';

// Las piezas con las que se escribe una persona: cada una programa un paso en
// el guion, a su fecha, con la consulta de la app que le corresponde. Las
// claves (`g:…`, `pt:…`, `emu:…`, `ses:…`) atan los pasos entre sí.

export interface Metadatos {
  readonly genres?: string[] | null;
  readonly releaseYear?: number | null;
  readonly releaseDate?: Date | null;
  readonly releaseDatePrecision?: ReleaseDatePrecision | null;
  readonly hltbMain?: number | null;
  readonly hltbMainExtras?: number | null;
  readonly hltbCompletionist?: number | null;
  readonly developer?: string | null;
}

export interface JuegoOpciones {
  readonly anadido: Date;
  readonly endless?: boolean;
  readonly emulado?: boolean;
  readonly notas?: string | null;
  readonly metadatos?: Metadatos;
  /** Planeado: entrada del Plan con esa fecha (y nota). */
  readonly plan?: { readonly plannedAt: Date; readonly nota?: string | null };
  /** Un appid inventado (fuera del rango de Steam) para los juegos con logros. */
  readonly steamAppId?: number | null;
  /** Comprobaciones externas que se dan por respondidas (sin red). */
  readonly respondidas?: readonly ExternalCheckSource[];
  /** Instalación en ESTE PC. */
  readonly exe?: string | null;
}

export interface PtOpciones {
  readonly creado?: Date;
  readonly manual?: number | null;
  readonly plataforma?: string;
  readonly origen?: string;
  readonly formato?: 'digital' | 'physical';
  readonly etiqueta?: string | null;
  readonly nota?: number;
  readonly valoracion?: 1 | 2 | 3 | 4 | 5 | null;
}

export interface SesionOpciones {
  /** Clave de un equipo de `OpcionesMotor.otros`; sin ella, este PC. */
  readonly equipo?: string;
  readonly emulador?: string;
  readonly nota?: string | null;
  readonly mandoSec?: number | null;
  readonly startedBy?: 'watcher' | 'play' | 'timer';
  /** Clave con la que guardar el id de la sesión (para colgarle logros). */
  readonly clave?: string;
}

export class Constructor {
  private n = 0;

  constructor(readonly guion: Guion) {}

  juego(clave: string, titulo: string, op: JuegoOpciones): void {
    const k = `g:${clave}`;
    this.guion.nace(k, op.anadido);
    this.guion.en(op.anadido, `alta ${clave}`, (m) => {
      const id = seedGame(m.ctx, {
        title: titulo,
        addedAt: op.anadido,
        endless: op.endless ?? false,
        isEmulated: op.emulado ?? false,
        notes: op.notas ?? null,
        steamAppId: op.steamAppId ?? null,
        ...(op.steamAppId ? { steamAppIdSource: 'manual' as const } : {}),
        ...(op.metadatos ? { metadata: { ...op.metadatos } } : {}),
        ...(op.plan
          ? { planned: { plannedAt: op.plan.plannedAt, note: op.plan.nota ?? null } }
          : {}),
        ...(op.exe ? { install: { executablePath: op.exe } } : {}),
      });
      m.guarda(k, id);
      for (const source of op.respondidas ?? []) {
        seedCheck(m.ctx, {
          gameId: id,
          source,
          status: source === 'steam_appid' && !op.steamAppId ? 'empty' : 'ok',
          checkedAt: m.ctx.now(),
        });
      }
    });
  }

  pt(juego: string, clave: string, op: PtOpciones = {}): void {
    const k = `pt:${clave}`;
    const en = this.guion.despuesDe(op.creado ?? this.guion.nacido(`g:${juego}`), `g:${juego}`);
    this.guion.nace(k, en);
    this.guion.en(en, `playthrough ${clave}`, (m) => {
      m.guarda(
        k,
        seedPlaythrough(m.ctx, {
          gameId: m.id(`g:${juego}`),
          playedPlatform: op.plataforma ?? 'PC',
          origin: op.origen ?? 'Purchased',
          format: op.formato ?? 'digital',
          manualHours: op.manual ?? null,
          customLabel: op.etiqueta ?? null,
          rating: op.valoracion ?? null,
        }),
      );
    });
  }

  ev(
    pt: string,
    tipo: StateEventType,
    fecha: Date,
    precision: StateEventDatePrecision = 'datetime',
    op: { escrito?: Date; nota?: string | null } = {},
  ): void {
    const en = this.guion.despuesDe(op.escrito ?? fecha, `pt:${pt}`);
    this.guion.en(en, `${tipo} ${pt}`, (m) => {
      seedStateEvent(m.ctx, {
        playthroughId: m.id(`pt:${pt}`),
        type: tipo,
        occurredAt: fecha,
        datePrecision: precision,
        note: op.nota ?? null,
      });
    });
  }

  ses(pt: string | null, inicio: Date, fin: Date | null, op: SesionOpciones = {}): void {
    const padres = [pt ? `pt:${pt}` : null, op.emulador ? `emu:${op.emulador}` : null].filter(
      (x): x is string => x !== null,
    );
    if (padres.length === 0) throw new Error('una sesión necesita playthrough o emulador');
    const en = this.guion.despuesDe(inicio, ...padres);
    if (op.clave) this.guion.nace(`ses:${op.clave}`, en);
    this.guion.en(en, `sesión ${pt ?? op.emulador}`, (m) => {
      const valores = {
        playthroughId: pt ? m.id(`pt:${pt}`) : null,
        emulatorId: op.emulador ? m.id(`emu:${op.emulador}`) : null,
        startedAt: inicio,
        endedAt: fin,
        startedBy: op.startedBy ?? 'watcher',
        note: op.nota ?? null,
        ...(op.mandoSec !== undefined ? { controllerSec: op.mandoSec } : {}),
      };
      const id = op.equipo ? m.otro(op.equipo).seedSession(valores) : seedSession(m.ctx, valores);
      if (op.clave) m.guarda(`ses:${op.clave}`, id);
    });
  }

  gasto(
    juego: string,
    importe: number,
    fecha: Date,
    op: {
      moneda?: string;
      tipo?: SpendType;
      escrito?: Date;
      nota?: string | null;
      precision?: DatePrecision;
    } = {},
  ): void {
    const en = this.guion.despuesDe(op.escrito ?? fecha, `g:${juego}`);
    this.guion.en(en, `gasto ${juego}`, (m) => {
      seedSpendEvent(m.ctx, {
        gameId: m.id(`g:${juego}`),
        amount: importe,
        currency: op.moneda ?? 'EUR',
        type: op.tipo ?? 'purchase',
        occurredAt: fecha,
        datePrecision: op.precision ?? 'day',
        note: op.nota ?? null,
      });
    });
  }

  emulador(clave: string, nombre: string, en: Date, exe: string | null): void {
    const k = `emu:${clave}`;
    this.guion.nace(k, en);
    this.guion.en(en, `emulador ${clave}`, (m) => {
      m.guarda(k, seedEmulator(m.ctx, { name: nombre, executablePath: exe }));
    });
  }

  /** Instalación del juego en OTRO equipo (filas O de otro dueño, como llegadas por sync). */
  instalaEn(juego: string, equipo: string, exe: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `instalación ${juego}`, (m) => {
      m.otro(equipo).seedInstall({ gameId: m.id(`g:${juego}`), executablePath: exe });
    });
  }

  /** Instalación en ESTE PC después del alta. */
  instala(juego: string, exe: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `instalación ${juego}`, (m) => {
      seedInstall(m.ctx, { gameId: m.id(`g:${juego}`), executablePath: exe });
    });
  }

  borraJuego(juego: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `borrar ${juego}`, (m) => {
      if (!deleteGame(m.ctx, m.id(`g:${juego}`))) throw new Error('deleteGame no borró');
    });
  }

  borraPt(pt: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `pt:${pt}`), `borrar ${pt}`, (m) => {
      if (!deleteIteration(m.ctx, m.id(`pt:${pt}`))) throw new Error('deleteIteration no borró');
    });
  }

  fija(juego: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `fijar ${juego}`, (m) => {
      if (!setPlanPinned(m.ctx, m.id(`g:${juego}`), true, en)) throw new Error('no se fijó');
    });
  }

  /**
   * Promociona un planeado con la consulta de la app (sin estado, sin horas ni
   * gasto: el playthrough vacío) y guarda su playthrough como `pt:<clavePt>`.
   */
  promociona(juego: string, clavePt: string, en: Date): void {
    const k = `pt:${clavePt}`;
    const momento = this.guion.despuesDe(en, `g:${juego}`);
    this.guion.nace(k, momento);
    this.guion.en(momento, `promocionar ${juego}`, (m) => {
      const gameId = m.id(`g:${juego}`);
      promotePlannedGame(m.ctx, {
        gameId,
        endless: false,
        isEmulated: false,
        iteration: { playedPlatform: 'PC', origin: 'Purchased', format: 'digital' },
        hoursPlayed: null,
        started: null,
        finished: null,
        initialStatus: null,
        note: null,
        gameNotes: null,
        moneySpent: null,
        moneySpentDate: null,
        executablePath: null,
        coverUrl: null,
        heroUrl: null,
        steamGridDbId: null,
        installDirectory: null,
        installSizeBytes: null,
      });
      const fila = m.ctx.db.$client
        .prepare(
          'SELECT id FROM playthroughs WHERE gameId = ? AND syncDeleted IS NULL ORDER BY syncCreated',
        )
        .get(gameId) as { id: string } | undefined;
      if (!fila) throw new Error('la promoción no dejó playthrough');
      m.guarda(k, fila.id);
    });
  }

  /** Devuelve un juego al Plan con la consulta de la app (`plannedAt` = ahora). */
  devuelveAlPlan(juego: string, en: Date): void {
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `devolver ${juego}`, (m) => {
      moveToPlan(m.ctx, m.id(`g:${juego}`));
    });
  }

  /**
   * Catálogo de logros inventado (`total` logros) y sus desbloqueos, cada uno
   * a su fecha. `en` es cuando se "descargó" el catálogo.
   */
  logros(
    juego: string,
    total: number,
    en: Date,
    desbloqueos: readonly { indice: number; fecha: Date; sesion?: string; pt?: string }[],
    op: { ocultoConDescripcion?: number[]; mismoNombre?: [number, number] } = {},
  ): void {
    const nombre = (i: number): string => `GEN_ACH_${String(i + 1).padStart(3, '0')}`;
    this.guion.en(this.guion.despuesDe(en, `g:${juego}`), `catálogo ${juego}`, (m) => {
      seedCatalog(m.ctx, {
        gameId: m.id(`g:${juego}`),
        source: 'steam',
        fetchedAt: en,
        items: Array.from({ length: total }, (_, i) => ({
          apiName: nombre(i),
          displayName:
            op.mismoNombre && op.mismoNombre.includes(i) ? 'Twin Medal' : `Hito ${i + 1}`,
          description: `Descripción inventada del hito ${i + 1}.`,
          hidden: op.ocultoConDescripcion?.includes(i) ?? false,
          globalPercent: Math.min(98, 1 + ((i * 7) % 90)),
        })),
      });
    });
    for (const d of desbloqueos) {
      const padres = [`g:${juego}`, ...(d.sesion ? [`ses:${d.sesion}`] : [])];
      this.guion.en(this.guion.despuesDe(d.fecha, ...padres), `logro ${juego}`, (m) => {
        seedUnlock(m.ctx, {
          gameId: m.id(`g:${juego}`),
          apiName: nombre(d.indice),
          source: 'steam',
          unlockedAt: d.fecha,
          sessionId: d.sesion ? m.id(`ses:${d.sesion}`) : null,
          playthroughId: d.pt ? m.id(`pt:${d.pt}`) : null,
        });
      });
    }
  }

  /** Un número para claves únicas. */
  siguiente(): number {
    return ++this.n;
  }
}
