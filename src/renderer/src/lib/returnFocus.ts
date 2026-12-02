// A DÓNDE VUELVE EL FOCO AL CERRAR LA PALETA O «ADD GAME» (TRA-H2).
//
// Base UI devuelve el foco al cerrar un diálogo a lo que estaba enfocado
// cuando se abrió, pero lo apunta en un efecto que corre DESPUÉS del
// `autoFocus` del buscador de la paleta y del de «Add game»: lo que apunta es
// ese buscador, que al cerrar ya no existe, y el foco caía al `body` (el
// siguiente Tab empezaba otra vez desde arriba). «Edit» y «Add spend» no
// tienen autoFocus y por eso sí volvían. Aquí se apunta el control ANTES de
// abrir, y el diálogo lo pide al cerrarse (`finalFocus`).

/** Lo que hace falta de un elemento (HTMLElement en la app; un doble en los tests). */
export type FocusCandidate = {
  readonly isConnected: boolean;
  readonly tagName: string;
  closest: (selector: string) => unknown;
};

// Abrir un diálogo DESDE otro (la paleta que abre «Add game») no cambia a
// dónde se vuelve al final: al control que abrió el primero.
const INSIDE_A_DIALOG = '[role="dialog"], [role="alertdialog"]';

export type ReturnFocus<T extends FocusCandidate> = {
  /** Lo enfocado justo antes de abrir (`document.activeElement`). */
  remember: (active: T | null) => void;
  /**
   * El elemento al que volver, o `true` (lo que haga Base UI por defecto) si
   * no hay ninguno o ya no está en la página.
   */
  target: () => T | true;
};

export const createReturnFocus = <T extends FocusCandidate>(): ReturnFocus<T> => {
  let opener: T | null = null;
  return {
    remember: (active) => {
      if (active !== null && active.closest(INSIDE_A_DIALOG) !== null) return;
      opener = active !== null && active.tagName !== 'BODY' ? active : null;
    },
    target: () => (opener?.isConnected ? opener : true),
  };
};
