import type { SteamAppIdLookup } from '../../shared/types';
import { describeError } from '../lib/safeLog';
import { getSteamStoreDetails, type SteamStoreDetails } from './store';

// V19-5: guardar un «Steam App ID» a mano con la red de Steam cortada decía
// «Steam App ID saved» y nada más, mientras la búsqueda de detrás fallaba. El
// id se guarda siempre; luego se busca en la tienda y el editor dice lo que se
// sabe: que la tienda lo conoce, que no tiene ficha (un número mal tecleado) o
// que no se pudo preguntar. Con tope: guardar no espera a un DNS colgado.

export const STEAM_APP_ID_LOOKUP_LIMIT_MS = 8000;

export const lookUpSteamAppId = async (
  appId: number,
  details: (appId: number) => Promise<SteamStoreDetails | null> = getSteamStoreDetails,
  limitMs: number = STEAM_APP_ID_LOOKUP_LIMIT_MS,
): Promise<SteamAppIdLookup> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), limitMs);
  });
  try {
    const answer = await Promise.race([details(appId), late]);
    if (answer === 'late') {
      console.warn(`[steam] la tienda no contesto a tiempo por el appid ${appId}`);
      return 'unreachable';
    }
    return answer ? 'found' : 'not_found';
  } catch (error) {
    console.warn(`[steam] no se pudo buscar el appid ${appId}: ${describeError(error)}`);
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
};
