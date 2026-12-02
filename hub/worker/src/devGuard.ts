// El modo desarrollo solo para la propia máquina (SYN-H4, §18.6).
//
// En modo desarrollo (`ENVIRONMENT=development`, solo en `.dev.vars`, que
// `wrangler deploy` no sube) `/api/v2/*` no pide Access: entra cualquiera como
// `DEV_EMAIL`, con todo lo que eso abre (códigos de emparejado, la lista de
// dispositivos, revocar, invitar si es el anfitrión y toda la API de la web).
// `wrangler dev --ip 0.0.0.0` lo sirve a toda la red, y la prueba a fondo lo
// hacía así a propósito: cualquiera de la red podía emparejar un PC con la
// biblioteca y leerla.
//
// Desde ahora el Worker en modo desarrollo NO ATIENDE NADA que no venga de la
// propia máquina, salvo que una variable con nombre que asusta lo permita para
// la red local: `DANGEROUSLY_OPEN_DEV_MODE_TO_LAN=1` (también en `.dev.vars`).
//
// Qué cuenta como «de la propia máquina»: la dirección del cliente
// (`CF-Connecting-IP`) Y el nombre de la URL son de bucle local. En `wrangler
// dev`, miniflare pone `CF-Connecting-IP` con la dirección del socket cuando el
// cliente no la trae; en Cloudflare la pone el borde y no se puede falsear. Así
// que:
//   · Un Worker desplegado que acabara en modo desarrollo por error no atiende
//     a nadie: ninguna petición de internet llega con una dirección 127.x.
//   · En `wrangler dev` abierto a la red, un navegador o un `curl` normal de
//     otra máquina recibe un 403. Quien escriba A MANO las cabeceras
//     `CF-Connecting-IP: 127.0.0.1` y `Host: localhost` sí pasaría: miniflare
//     respeta la cabecera si ya viene. Contra eso no hay nada fiable dentro del
//     Worker; lo que lo cierra es no abrir `wrangler dev` a la red (por defecto
//     escucha solo en localhost).

/** La variable que abre el modo desarrollo a la red local. Solo vale `1`. */
export const DEV_LAN_OPT_IN = 'DANGEROUSLY_OPEN_DEV_MODE_TO_LAN';

export interface DevGuardEnv {
  ENVIRONMENT?: string;
  DANGEROUSLY_OPEN_DEV_MODE_TO_LAN?: string;
}

export const isDevelopment = (env: DevGuardEnv): boolean => env.ENVIRONMENT === 'development';

/** ¿Es una dirección de bucle local (127.0.0.0/8, ::1 o ::ffff:127.x)? */
export function isLoopbackAddress(address: string): boolean {
  const ip = address.trim().toLowerCase();
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') return true;
  const v4 = ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
  const parts = v4.split('.');
  return (
    parts.length === 4 &&
    parts[0] === '127' &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  );
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** ¿Viene la petición de la propia máquina? Sin dirección del cliente: no. */
export function isLoopbackRequest(request: Request): boolean {
  const client = request.headers.get('cf-connecting-ip');
  if (client === null || !isLoopbackAddress(client)) return false;
  let hostname: string;
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return LOOPBACK_HOSTS.has(hostname) || isLoopbackAddress(hostname);
}

/** ¿Puede el modo desarrollo atender esta petición? Fuera de él, siempre. */
export function devModeAllows(request: Request, env: DevGuardEnv): boolean {
  if (!isDevelopment(env)) return true;
  if (env.DANGEROUSLY_OPEN_DEV_MODE_TO_LAN === '1') return true;
  return isLoopbackRequest(request);
}

/** La respuesta para lo que el modo desarrollo no atiende, o null si puede atenderlo. */
export function devModeRefusal(request: Request, env: DevGuardEnv): Response | null {
  if (devModeAllows(request, env)) return null;
  return new Response(
    JSON.stringify({
      error: 'forbidden',
      message:
        'This hub is running in development mode and only answers this computer. ' +
        `To let other devices on the local network in, set ${DEV_LAN_OPT_IN}=1.`,
    }),
    {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    },
  );
}
