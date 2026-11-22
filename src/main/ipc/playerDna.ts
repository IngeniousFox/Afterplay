import { generatePlayerDna, getPlayerDnaState } from '../playerDna/service';
import { handle } from './contractHandlers';

// «Tu ADN de jugador» (Stats > Overview): leer el perfil guardado con su
// estado, y generarlo a petición. `generate` espera a la llamada al modelo y
// devuelve el estado nuevo; mientras tanto `get` contesta running: true.
export const registerPlayerDnaHandlers = (): void => {
  handle('playerDna:get', () => getPlayerDnaState());
  handle('playerDna:generate', () => generatePlayerDna());
};
