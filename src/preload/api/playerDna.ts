import { invoke } from '../ipc';
import type { PlayerDnaState } from '../../shared/playerDna';

// «Tu ADN de jugador»: el perfil guardado y su generación bajo demanda.
export const playerDnaApi = {
  get: (): Promise<PlayerDnaState> => invoke('playerDna:get'),
  // Espera a que el modelo conteste y devuelve el estado nuevo.
  generate: (): Promise<PlayerDnaState> => invoke('playerDna:generate'),
};
