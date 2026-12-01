import { useState } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import { useLaunchExecutable } from '../../../hooks/games';
import { useStartGameSession } from '../../../hooks/sessions';
import { createPlayClickGuard } from '../../../lib/playClickGuard';

// CONTINUE / START / PLAY: lo mismo que el botón Play de la ficha (y el del
// televisor que había antes). Lanzar el .exe y, solo si arrancó, abrir la
// sesión con la misma función que el watcher. Los errores, con sus textos.

export type PlayState = {
  play: (gameId: string) => Promise<void>;
  busy: boolean;
  launching: boolean;
  error: { gameId: string; message: string } | null;
};

export const usePlay = (): PlayState => {
  const launchExecutable = useLaunchExecutable();
  const startGameSession = useStartGameSession();
  const [error, setError] = useState<PlayState['error']>(null);
  // Un segundo clic con el Play en curso o justo después no relanza el .exe
  // (H-007; el mismo guardia que el Play de la ficha).
  const [playGuard] = useState(createPlayClickGuard);

  const play = async (gameId: string): Promise<void> => {
    if (playGuard.ignores()) return;
    await playGuard.run(() => launchAndStart(gameId));
  };

  const launchAndStart = async (gameId: string): Promise<void> => {
    setError(null);
    const result = await launchExecutable.mutateAsync(gameId as GameId);
    if (!result.ok) {
      setError({
        gameId,
        message:
          result.reason === 'missing'
            ? 'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.'
            : result.reason === 'not_installed'
              ? 'Not installed on this PC.'
              : `Couldn't launch the game: ${result.message}`,
      });
      return;
    }
    await startGameSession.mutateAsync(gameId as GameId);
  };

  return {
    play,
    busy: launchExecutable.isPending || startGameSession.isPending,
    launching: launchExecutable.isPending,
    error,
  };
};
