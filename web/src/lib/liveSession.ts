import { WEB_DEVICE_ID } from '../../../src/shared/devices';
import { remoteOpenOf, type RemoteOpen } from '../../../src/shared/liveSession';

// Una sesión abierta vista desde la web (SYN-H10), con la regla y la frase del
// escritorio (`src/shared/liveSession.ts`): la del cronómetro del móvil (el
// dispositivo `web`) corre aquí; la de un PC no corre con el reloj del móvil,
// cuenta hasta su última señal y se dice «Playing on PC-A now, since 18:01» o,
// con más de 3 minutos sin señal, «Still open on PC-A, last seen at 18:40».
// La web va en 24 h, como el resto de sus horas (lib/format.ts).

export type OpenSessionInfo = {
  readonly since: number;
  /** Ausente con un hub anterior a 2.0.0-playtest.18: entonces corre como siempre. */
  readonly deviceId?: string | null;
  readonly deviceName?: string | null;
  readonly lastSeenAt?: number | null;
};

/** La sesión abierta de una ficha, si la hay. */
export const liveInfoOf = (game: {
  readonly isLive: boolean;
  readonly liveSince: number | null;
  readonly liveDeviceId?: string | null;
  readonly liveDeviceName?: string | null;
  readonly liveLastSeenAt?: number | null;
}): OpenSessionInfo | null =>
  game.isLive && game.liveSince !== null
    ? {
        since: game.liveSince,
        deviceId: game.liveDeviceId,
        deviceName: game.liveDeviceName,
        lastSeenAt: game.liveLastSeenAt,
      }
    : null;

/** ¿Es de un PC? No si es el cronómetro del móvil, ni con un hub viejo que no dice de quién es. */
export const isRemoteOnWeb = (info: OpenSessionInfo): boolean =>
  info.deviceId !== undefined && info.deviceId !== null && info.deviceId !== WEB_DEVICE_ID;

/** Null si corre aquí (el cronómetro del móvil, o un hub viejo que no dice de quién es). */
export const remoteOpenOnWeb = (info: OpenSessionInfo, now: number): RemoteOpen | null => {
  if (!isRemoteOnWeb(info)) return null;
  return remoteOpenOf(
    {
      startedAt: new Date(info.since),
      lastHeartbeatAt:
        info.lastSeenAt === undefined || info.lastSeenAt === null
          ? null
          : new Date(info.lastSeenAt),
    },
    info.deviceName ?? 'another device',
    now,
    '24h',
  );
};
