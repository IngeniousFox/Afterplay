import { useEffect, useState } from 'react';
import type { RemoteOpen } from '../../../src/shared/liveSession';
import { isRemoteOnWeb, remoteOpenOnWeb, type OpenSessionInfo } from '../lib/liveSession';

// Una sesión abierta de un PC vista desde la web (SYN-H10, `lib/liveSession`):
// su frase y su tiempo hasta la última señal, puestos en hora cada 15 s (la
// frase cambia por minutos). Null si corre aquí (el cronómetro del móvil) o no
// hay sesión: entonces no arranca ningún reloj.
export const useRemoteOpen = (info: OpenSessionInfo | null): RemoteOpen | null => {
  const remote = info !== null && isRemoteOnWeb(info);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!remote) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [remote]);

  if (info === null || !remote) return null;
  return remoteOpenOnWeb(info, now);
};
