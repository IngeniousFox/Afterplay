import { createHash } from 'node:crypto';
import {
  KEY_SERVICES,
  keyRejectedErrorName,
  keyRejectedMessage,
  type KeyHealth,
  type KeyService,
  type KeyState,
} from '../../shared/keyHealth';

// LO QUE SE SABE DE CADA CLAVE GUARDADA (V19-7, V19-8; ver shared/keyHealth.ts).
// Un mecanismo para todos los servicios: quien usa una clave apunta aquí si el
// servicio la aceptó o la rechazó, y lo apuntado vale para ESA clave —se guarda
// una huella (sha-256) de lo que hay en process.env, nunca la clave—: con otra
// clave, el estado vuelve a «sin probar». Guardar las claves (invalidate en
// config/credentialsInvalidate.ts) olvida los rechazos, para que se puedan
// volver a probar; lo que funcionó se queda. En memoria, como el token de IGDB
// y la comprobación del almacenamiento.

const KEY_MATERIAL: Record<KeyService, readonly string[]> = {
  igdb: ['TWITCH_CLIENT_ID', 'TWITCH_CLIENT_SECRET'],
  sgdb: ['STEAMGRIDDB_API_KEY'],
  anthropic: ['ANTHROPIC_API_KEY'],
  steam: ['STEAM_API_KEY'],
  ra: ['RA_USERNAME', 'RA_API_KEY'],
};

/** La huella de la clave guardada ahora, o null si falta alguna parte. */
const fingerprintOf = (service: KeyService): string | null => {
  const parts = KEY_MATERIAL[service].map((name) => process.env[name] ?? '');
  if (parts.some((part) => part === '')) return null;
  return createHash('sha256').update(parts.join('\u0000')).digest('hex');
};

const known = new Map<KeyService, { fingerprint: string; state: Exclude<KeyState, 'unchecked'> }>();

const note = (service: KeyService, state: Exclude<KeyState, 'unchecked'>): void => {
  const fingerprint = fingerprintOf(service);
  if (fingerprint === null) return;
  known.set(service, { fingerprint, state });
};

/** El servicio aceptó la clave (una respuesta buena a una petición que la llevaba). */
export const noteKeyWorked = (service: KeyService): void => note(service, 'working');

/** El servicio rechazó la clave (401/403 o su propio «clave inválida»). */
export const noteKeyRejected = (service: KeyService): void => note(service, 'rejected');

/** Lo que se sabe de la clave guardada ahora mismo; 'unchecked' si no se ha usado. */
export const keyStateOf = (service: KeyService): KeyState => {
  const entry = known.get(service);
  const fingerprint = fingerprintOf(service);
  return entry && fingerprint !== null && entry.fingerprint === fingerprint
    ? entry.state
    : 'unchecked';
};

export const isKeyRejected = (service: KeyService): boolean => keyStateOf(service) === 'rejected';

/** settings:getKeyHealth — una entrada por servicio (con la clave sin guardar, 'unchecked'). */
export const getKeyHealth = (): KeyHealth =>
  Object.fromEntries(KEY_SERVICES.map((service) => [service, keyStateOf(service)])) as KeyHealth;

/**
 * Al guardar claves (o al pedir «Check now»): los rechazos se olvidan para
 * poder volver a probarlas. Sin servicio, los de todos.
 */
export const forgetRejectedKeys = (only?: KeyService): void => {
  for (const [service, entry] of known) {
    if (entry.state === 'rejected' && (only === undefined || only === service)) {
      known.delete(service);
    }
  }
};

/** Una clave rechazada, dicha con su nombre de servicio (cruza el IPC por su `name`). */
export class KeyRejectedError extends Error {
  readonly service: KeyService;
  constructor(service: KeyService) {
    super(keyRejectedMessage(service));
    this.name = keyRejectedErrorName(service);
    this.service = service;
  }
}

/** Para los tests: el estado de partida. */
export const resetKeyHealthForTests = (): void => {
  known.clear();
};
