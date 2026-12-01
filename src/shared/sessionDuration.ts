import { UNDER_A_MINUTE, formatDuration } from './format';

// "1h 47m" — cuánto duró una sesión recién cerrada, con la MISMA aritmética
// en todas las superficies que anuncian ese mismo evento
// (SessionClosedEvent.durationSec): el toast dentro de la app, el panel del
// modo TV y la notificación nativa de Windows que manda el main.
//
// CICATRIZ: la regla estaba copiada a mano tres veces (main/index.ts,
// SessionClosedToast y TvSessionPanel) y ninguna se referenciaba a las otras;
// el único comentario que justificaba una copia decía "son tres líneas" sin
// saber que ya eran tres. Tocar el redondeo o el formato en la superficie que
// tuvieras delante dejaba a las demás contando el mismo rato de otra manera,
// y nada lo habría cantado: la vía la elige el main según si la ventana está
// visible, así que las tres nunca se ven a la vez.
//
// Vive en src/shared y no en el lib/format del renderer porque el main no
// puede importar del renderer, y de shared ya importa (playthroughState,
// timerFreshness).

// Una sesión cerrada existió de verdad: por debajo del minuto se anuncia
// «under 1m», nunca «0m» (se lee como un fallo) ni «1m» (ARM-H5: la
// notificación decía «1m played» de una sesión de 9 s). El resto, con la
// duración de la casa (shared/format): «1h 47m», «25m», «2h».
export const formatSessionDuration = (seconds: number): string =>
  seconds < 60 ? UNDER_A_MINUTE : formatDuration(seconds);
