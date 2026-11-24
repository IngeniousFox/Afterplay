// Versión del esquema 2.0 que escribe este build (§8.7). Sube con cada
// migración que afecte a tablas sincronizadas. Vive aparte de appDb.ts (que
// importa Electron) para que la usen también el hub y los tests.
//
// Historial (una línea por versión; el hub acepta de `minSchema` a esta):
//   1 — esquema inicial (`20261115084304_inicial`).
//   2 — `sessions.controllerSec` (`20261124113635_controller_sec`).
export const APP_SCHEMA_VERSION = 2;
