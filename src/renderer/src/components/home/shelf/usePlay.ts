import { useState } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import { useLaunchExecutable } from '../../../hooks/games';
import { useStartGameSession } from '../../../hooks/sessions';
import { launchFailureMessage } from '../../../lib/launchWords';
import { createPlayClickGuard, type PlayClickGuard } from '../../../lib/playClickGuard';

// CONTINUE / START / PLAY: lo mismo que el botón Play de la ficha, y el Play
// del modo TV (hero de Home y ficha). Lanzar el .exe y, solo si arrancó, abrir
// la sesión con la misma función que el watcher. Los errores, con los textos
// de la ficha (lib/launchWords.ts).
//
// TV-H10: la TV lanzaba el .exe y esperaba a que el watcher viera el proceso
// (de 3,5 a 6 s con el botón otra vez en «Play», y un juego de 2 s no dejaba
// sesión). Ahora pasa por aquí: la sesión se abre al pulsar, como en escritorio.
// La TV no tiene dónde pintar `error` junto al botón: lo recibe en `onError`.

export type PlayState = {
  /**
   * true si el juego arrancó (y su sesión se abrió); false si no, con el
   * motivo en `error`. Quien lo llama desde una caja la deja abierta para que
   * el motivo se lea (HOM-H5: la caja se cerraba y el error no salía en
   * ningún sitio si el juego no era el de delante).
   */
  play: (gameId: string) => Promise<boolean>;
  busy: boolean;
  launching: boolean;
  error: { gameId: string; message: string } | null;
};

export type PlayOptions = {
  /** El motivo de un Play que no arrancó, con las palabras de lib/launchWords. */
  onError?: (message: string) => void;
};

export const usePlay = ({ onError }: PlayOptions = {}): PlayState => {
  const launchExecutable = useLaunchExecutable();
  const startGameSession = useStartGameSession();
  const [error, setErrorState] = useState<PlayState['error']>(null);
  const setError = (next: PlayState['error']): void => {
    setErrorState(next);
    if (next) onError?.(next.message);
  };
  // Un segundo clic con el Play en curso o justo después no relanza el .exe
  // (H-007; el mismo guardia que el Play de la ficha). Uno por juego: en Home
  // hay varios botones de jugar, y el Play de OTRO juego un instante después
  // no es el segundo clic de un doble clic (se tragaba sin decir nada).
  const [guards] = useState(() => new Map<string, PlayClickGuard>());

  const play = async (gameId: string): Promise<boolean> => {
    let playGuard = guards.get(gameId);
    if (!playGuard) {
      playGuard = createPlayClickGuard();
      guards.set(gameId, playGuard);
    }
    if (playGuard.ignores()) return false;
    let launched = false;
    await playGuard.run(async () => {
      launched = await launchAndStart(gameId);
    });
    return launched;
  };

  const launchAndStart = async (gameId: string): Promise<boolean> => {
    setError(null);
    try {
      const result = await launchExecutable.mutateAsync(gameId as GameId);
      if (!result.ok) {
        setError({ gameId, message: launchFailureMessage(result) });
        return false;
      }
      await startGameSession.mutateAsync(gameId as GameId);
      return true;
    } catch (failure) {
      setError({
        gameId,
        message: launchFailureMessage({
          ok: false,
          reason: 'error',
          message: (failure as Error).message,
        }),
      });
      return false;
    }
  };

  return {
    play,
    busy: launchExecutable.isPending || startGameSession.isPending,
    launching: launchExecutable.isPending,
    error,
  };
};
