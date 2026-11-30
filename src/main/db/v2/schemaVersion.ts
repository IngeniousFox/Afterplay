// Versión del esquema 2.0 que escribe este build (§8.7). Sube con cada
// migración que afecte a tablas sincronizadas. Vive aparte de appDb.ts (que
// importa Electron) para que la usen también el hub y los tests.
//
// Historial (una línea por versión; el hub acepta de `minSchema` a esta):
//   1 — esquema inicial (`20261115084304_inicial`).
//   2 — `sessions.controllerSec` (`20261124113635_controller_sec`).
//   3 — el cuaderno del compañero: `notebook_notes` y `notebook_calls`, más las
//       conversaciones locales `local_talk_*` (`20261126170036_companion_notebook`).
//   (sin versión) `20261126173036_talk_cli_session` solo añade columnas a una
//       tabla LOCAL (`local_talk_conversations`): no viaja, así que no sube.
//   (sin versión) `20261126174919_talk_message_end`: `local_talk_messages.endedAs`, local.
//   4 — `notebook_calls.resolvedBy` y `followedUpAt` (`20261126182146_call_check`):
//       quién resolvió un pronóstico y cuándo se habló de un fallo.
//   (sin versión) `20261130121733_talk_message_images`: `local_talk_messages.attachments`
//       (las imágenes de un mensaje de Talk), local.
export const APP_SCHEMA_VERSION = 4;
