import {
  EMPTY_UPCOMING_FEED,
  UPCOMING_PLATFORMS,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingStatus,
} from '../../shared/upcoming';

// UPCOMING (Plan > Upcoming): lo que contesta el main al renderer. El
// calendario se arma en una pasada de fondo (IGDB + tienda de Steam) y se
// guarda en una caché local; estas funciones solo leen esa caché y su estado.
//
// ESQUELETO: la pasada, la caché y la preferencia de plataformas aún no están
// implementadas. Las firmas son el contrato con `ipc/upcoming.ts`.

let enabledPlatforms: UpcomingPlatform[] = [...UPCOMING_PLATFORMS];

export const getUpcomingFeed = async (): Promise<UpcomingFeed> => EMPTY_UPCOMING_FEED;

export const getUpcomingStatus = async (): Promise<UpcomingStatus> => ({
  state: 'idle',
  lastSuccessAt: null,
  error: null,
  missingCredentials: false,
});

/** Lanza la pasada si no hay una en marcha y contesta el estado al momento. */
export const refreshUpcoming = async (): Promise<UpcomingStatus> => getUpcomingStatus();

/** Las plataformas que este PC quiere ver (todas de serie). */
export const getUpcomingPlatforms = async (): Promise<UpcomingPlatform[]> => enabledPlatforms;

export const setUpcomingPlatforms = async (platforms: UpcomingPlatform[]): Promise<void> => {
  enabledPlatforms = UPCOMING_PLATFORMS.filter((platform) => platforms.includes(platform));
};
