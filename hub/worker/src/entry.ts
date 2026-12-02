// Lo que hace el `fetch` del Worker (index.ts), sin los Durable Objects: la
// guarda del modo desarrollo (SYN-H4, devGuard.ts) y después el router. Aparte
// para poder probar la puerta entera con un `Backend` de prueba: index.ts
// importa `cloudflare:workers`, que no existe fuera del Worker.

import { devModeRefusal, type DevGuardEnv } from './devGuard';
import { handleRequest, type Backend } from './router';

/** La respuesta del Worker a una petición: 403 si el modo desarrollo no la atiende. */
export function handleWorkerRequest(
  request: Request,
  env: DevGuardEnv,
  backend: () => Backend,
): Promise<Response> {
  // En modo desarrollo, solo la propia máquina (o la red local si se pidió
  // con DANGEROUSLY_OPEN_DEV_MODE_TO_LAN=1).
  const refusal = devModeRefusal(request, env);
  if (refusal) return Promise.resolve(refusal);
  return handleRequest(request, backend());
}
