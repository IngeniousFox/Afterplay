import axios from 'axios';
import {
  sanitizeUpcomingPlatforms,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingStatus,
} from '../../shared/upcoming';
import { getConfigValue, setConfigValue } from '../config/store';
import { igdbRequest } from '../igdb/client';
import { isE2E } from '../lib/e2e';
import { readUpcomingCache, writeUpcomingCache } from './cache';
import { createUpcomingPass } from './pass';
import type { UpcomingTransport } from './sources';
import { describeError } from '../lib/safeLog';

// UPCOMING (Plan > Upcoming): lo que contesta el main al renderer. El
// calendario se arma en una pasada de fondo (IGDB + tienda de Steam, ver
// pass.ts) y se guarda en userData/upcoming.json; estas funciones solo leen
// esa caché y su estado. Abrir la pestaña NUNCA sale a la red.
//
// Cuándo corre la pasada: al arrancar la app, con un retraso para no pisar
// las pasadas de arranque, y en el tic horario de backgroundJobs.ts, siempre
// que la última carga buena tenga más de 20 horas (isUpcomingPassDue). Y con
// el botón Refresh, que la lanza si no hay otra en marcha.
//
// En E2E no corre NUNCA ni toca la red: el sandbox puede tener claves de
// verdad (.env.test) y el resultado dependería de lo que IGDB diga ese día.
// La pantalla pinta lo que haya en el upcoming.json del sandbox (formato en
// cacheFormat.ts) y Refresh solo lo vuelve a leer.

// Espacio entre dos llamadas seguidas a la misma tienda (~3 por segundo,
// por debajo de las 4 que admite IGDB).
const CALL_SPACING_MS = 350;
// El buscador de la tienda de Steam corta mucho antes: una página cada segundo
// y medio (las 33 de una primera pasada tardan unos 50 s, en segundo plano).
const SEARCH_SPACING_MS = 1500;
// El retraso de la pasada de arranque: después del sync inicial y de las
// pasadas de IGDB del arranque (backfill de appids, radar), que no comparten
// cola con esta.
const STARTUP_DELAY_MS = 3 * 60 * 1000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const transport: UpcomingTransport = {
  igdb: igdbRequest,
  steam: async (url, params) => (await axios.get<unknown>(url, { params, timeout: 15_000 })).data,
  pause: () => sleep(CALL_SPACING_MS),
  searchPause: () => sleep(SEARCH_SPACING_MS),
};

const upcomingPass = createUpcomingPass({
  transport,
  readCache: readUpcomingCache,
  writeCache: writeUpcomingCache,
  now: () => Date.now(),
  hasCredentials: () => Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET),
  // Solo ASCII en consola, misma convención que el resto del main.
  log: (message, error) =>
    error === undefined ? console.log(message) : console.warn(message, describeError(error)),
});

export const getUpcomingFeed = async (): Promise<UpcomingFeed> => upcomingPass.getFeed();

export const getUpcomingStatus = async (): Promise<UpcomingStatus> => {
  const status = upcomingPass.getStatus();
  if (!isE2E()) return status;
  // En e2e la pasada no corre: el estado sale del fichero sembrado.
  const seeded = upcomingPass.getCache().e2eStatus ?? {};
  return {
    state: seeded.state ?? 'idle',
    lastSuccessAt: status.lastSuccessAt,
    error: seeded.error ?? null,
    missingCredentials: seeded.missingCredentials ?? false,
  };
};

/** Lanza la pasada si no hay una en marcha y contesta el estado al momento. */
export const refreshUpcoming = async (): Promise<UpcomingStatus> => {
  if (isE2E()) {
    upcomingPass.reload();
  } else {
    void upcomingPass.run();
  }
  return getUpcomingStatus();
};

/** El tic horario: corre la pasada solo si toca. Nunca en e2e. */
export const runUpcomingTick = async (): Promise<void> => {
  if (isE2E()) return;
  await upcomingPass.runIfDue();
};

/** La pasada del arranque, con su retraso. Nunca en e2e. */
export const scheduleUpcomingStartupPass = (): void => {
  if (isE2E()) return;
  setTimeout(() => void runUpcomingTick(), STARTUP_DELAY_MS).unref?.();
};

/** Las plataformas que este PC quiere ver (todas de serie). */
export const getUpcomingPlatforms = async (): Promise<UpcomingPlatform[]> =>
  sanitizeUpcomingPlatforms(getConfigValue('upcomingPlatforms'));

export const setUpcomingPlatforms = async (platforms: UpcomingPlatform[]): Promise<void> => {
  setConfigValue('upcomingPlatforms', sanitizeUpcomingPlatforms(platforms));
};
