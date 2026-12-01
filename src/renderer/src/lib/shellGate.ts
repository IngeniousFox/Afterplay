// QUÉ PUEDE PONERSE ENCIMA DE LA APP, EN UN SOLO SITIO (ARM-H10, H11, H12).
//
// Dos cosas se ponen delante de lo que estás haciendo sin que las pidas del
// todo: el modo ambiente (entra solo tras unos minutos quieta) y la paleta de
// Ctrl K (un atajo que funciona desde cualquier sitio). Las dos tienen que
// respetar lo mismo: no taparte una confirmación a medias. Antes cada una lo
// miraba a su manera y las dos tenían un agujero: el ambiente no veía las
// confirmaciones (`role="alertdialog"`) ni las sesiones de emulador, y Ctrl K
// solo sabía del diálogo de Add game.
//
// Se mira el DOM y no un contador de modales: los diálogos de Base UI solo
// montan su portal mientras están abiertos, así que el DOM es la fuente de
// verdad sin estado que sincronizar.

/** Cualquier cosa abierta encima: diálogos, confirmaciones, popovers. */
const ANY_OVERLAY_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[aria-modal="true"]',
  '[data-slot="dialog-portal"]',
  '[data-slot="alert-dialog-portal"]',
].join(', ');

/**
 * Lo que bloquea la paleta: un diálogo MODAL o una confirmación. Un popover
 * (también `role="dialog"` en Base UI) no: Ctrl K desde un menú abierto sigue
 * valiendo, el menú se cierra solo al irse el foco.
 */
const MODAL_SELECTOR = [
  '[role="alertdialog"]',
  '[aria-modal="true"]',
  '[data-slot="dialog-content"]',
  '[data-slot="alert-dialog-content"]',
].join(', ');

type Queryable = Pick<Document, 'querySelector'>;

/** ¿Hay un diálogo, una confirmación o un popover abierto? */
export const isAnyOverlayOpen = (root: Queryable = document): boolean =>
  root.querySelector(ANY_OVERLAY_SELECTOR) !== null;

/** ¿Hay un diálogo modal o una confirmación abierta? */
export const isModalOpen = (root: Queryable = document): boolean =>
  root.querySelector(MODAL_SELECTOR) !== null;

export type AmbientConditions = {
  /** Minutos de Ajustes; 0 = apagado. */
  readonly idleMinutes: number;
  /** Juegos en marcha en ESTE PC (los de otro PC no cuentan, §10.8). */
  readonly liveGamesHere: number;
  /** Sesiones de emulador abiertas sin juego asignado (siempre de este PC). */
  readonly openEmulatorSessions: number;
  /** Juegos con carátula que enseñar. */
  readonly slides: number;
  readonly windowVisible: boolean;
  readonly pageVisible: boolean;
};

/**
 * ¿Puede EMPEZAR a contar el modo ambiente? Lo que cambia con el tiempo (un
 * diálogo que se abre) se mira aparte en cada sondeo con `isAnyOverlayOpen`.
 * Settings lo promete: «Never while a game is running or a dialog is open».
 */
export const mayAmbientStart = (conditions: AmbientConditions): boolean =>
  conditions.idleMinutes > 0 &&
  conditions.liveGamesHere === 0 &&
  conditions.openEmulatorSessions === 0 &&
  conditions.slides > 0 &&
  conditions.windowVisible &&
  conditions.pageVisible;

/** ¿Puede abrirse la paleta de Ctrl K ahora? Nunca encima de otro diálogo. */
export const mayOpenPalette = (state: {
  readonly addGameOpen: boolean;
  readonly modalOpen: boolean;
}): boolean => !state.addGameOpen && !state.modalOpen;
