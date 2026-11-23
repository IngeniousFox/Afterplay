import { invoke } from '../ipc';
import type { UpcomingFeed, UpcomingPlatform, UpcomingStatus } from '../../shared/upcoming';

// Plan > Upcoming: el calendario de lanzamientos guardado en este PC.
export const upcomingApi = {
  getFeed: (): Promise<UpcomingFeed> => invoke('upcoming:getFeed'),
  getStatus: (): Promise<UpcomingStatus> => invoke('upcoming:getStatus'),
  // Pide una pasada nueva; contesta al momento con el estado (running).
  refresh: (): Promise<UpcomingStatus> => invoke('upcoming:refresh'),
  getPlatforms: (): Promise<UpcomingPlatform[]> => invoke('upcoming:getPlatforms'),
  setPlatforms: (platforms: UpcomingPlatform[]): Promise<void> =>
    invoke('upcoming:setPlatforms', platforms),
};
