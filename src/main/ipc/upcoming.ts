import {
  getUpcomingFeed,
  getUpcomingPlatforms,
  getUpcomingStatus,
  refreshUpcoming,
  setUpcomingPlatforms,
} from '../upcoming/service';
import { handle } from './contractHandlers';

// Plan > Upcoming: leer el calendario guardado y su estado, pedir una pasada
// nueva y recordar qué plataformas quiere ver este PC. Todo de solo lectura
// salvo esa preferencia local.
export const registerUpcomingHandlers = (): void => {
  handle('upcoming:getFeed', () => getUpcomingFeed());
  handle('upcoming:getStatus', () => getUpcomingStatus());
  handle('upcoming:refresh', () => refreshUpcoming());
  handle('upcoming:getPlatforms', () => getUpcomingPlatforms());
  handle('upcoming:setPlatforms', (_event, platforms) => setUpcomingPlatforms(platforms));
};
