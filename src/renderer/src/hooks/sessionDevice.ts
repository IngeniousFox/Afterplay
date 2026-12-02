import { useDeviceContext } from './devices';
import { useTimeFormat } from './settings';
import { useNow } from './useNow';
import {
  isOwnLiveSession,
  remoteOpenOf,
  type LiveSessionSignal,
  type RemoteOpen,
} from '../../../shared/liveSession';

// Los hooks de "una sesión en vivo en otro dispositivo" (§10.8). Lo que se pinta
// con ellos vive en components/sessions/RemoteLive.tsx.

/**
 * Una sesión abierta de OTRO dispositivo con la regla de `shared/liveSession`
 * (SYN-H10): la frase («Playing on PC-A now, since 18:01» o «Still open on
 * PC-A, last seen at 18:40»), si calla, y su tiempo hasta la última señal, que
 * no corre con el reloj de este PC. Con `null` no hace nada ni arranca ningún
 * reloj; con una sesión de este PC, tampoco: devuelve null.
 */
export const useRemoteOpen = (
  session: (LiveSessionSignal & { readonly deviceId: string }) | null,
  deviceName?: string,
): RemoteOpen | null => {
  const { thisDeviceId, nameOf } = useDeviceContext();
  const { data: timeFormat = '24h' } = useTimeFormat();
  const remote = session !== null && !isOwnLiveSession(session, thisDeviceId);
  const now = useNow(remote);
  if (!remote) return null;
  return remoteOpenOf(session, deviceName ?? nameOf(session.deviceId), now, timeFormat);
};

// Lo que una fila de sesión necesita saber de su dispositivo (§10.8): si está
// abierta en OTRO PC (entonces se pinta "Playing on PC-A" y no "Live now"), cómo
// se dice y hasta dónde cuenta (`open`), y el nombre para la lista (solo con más
// de un dispositivo conocido, para no ensuciar la vista de quien tiene un solo
// PC; y no en las manuales de la 1.x, que no se jugaron en ningún PC concreto).
export type SessionDeviceInfo = {
  readonly remote: boolean;
  readonly deviceName: string;
  /** Abierta en otro dispositivo: su frase y su tiempo; si no, null. */
  readonly open: RemoteOpen | null;
  readonly deviceTag: string | null;
};

export const useSessionDevice = (session: {
  readonly deviceId: string;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly lastHeartbeatAt: Date | null;
  readonly isManual: boolean;
}): SessionDeviceInfo => {
  const { thisDeviceId, hasSeveral, nameOf } = useDeviceContext();
  const remote = session.endedAt === null && !isOwnLiveSession(session, thisDeviceId);
  const deviceName = nameOf(session.deviceId);
  const open = useRemoteOpen(remote ? session : null, deviceName);
  return {
    remote,
    deviceName,
    open,
    deviceTag: hasSeveral && !session.isManual ? deviceName : null,
  };
};
