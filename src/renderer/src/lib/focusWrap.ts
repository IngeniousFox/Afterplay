// TAB DA LA VUELTA DENTRO DE UN MODAL, en el acto.
//
// Los diálogos de Base UI atrapan el foco con dos «guardas» (un `span`
// enfocable a cada lado del contenido): Tab desde el último control cae en la
// guarda, y la guarda manda el foco al primero en el SIGUIENTE fotograma
// (requestAnimationFrame). Si llega otro Tab antes de ese fotograma (dos
// pulsaciones seguidas, o una ventana tapada que no pinta fotogramas), el foco
// sale de la guarda hacia lo que siga en el documento: en una de tres pasadas
// por «Add game», a «Big Picture mode» de la barra de título (ARM-H3). Aquí se
// decide la vuelta en el mismo keydown, sin esperar a ningún fotograma.

/**
 * A qué control mandar el foco con este Tab, o null si el navegador (o la
 * guarda) lo hace bien sin ayuda. `activeIndex` es la posición del foco en la
 * lista de enfocables del modal (-1 si no está en ninguno), y `onGuard`, si el
 * foco está en una de sus guardas.
 */
export const wrapTarget = <T>(
  tabbables: readonly T[],
  activeIndex: number,
  shift: boolean,
  onGuard: boolean,
): T | null => {
  const first = tabbables[0];
  const last = tabbables[tabbables.length - 1];
  if (first === undefined || last === undefined) return null;
  if (onGuard) return shift ? last : first;
  if (!shift && activeIndex === tabbables.length - 1) return first;
  if (shift && activeIndex === 0) return last;
  return null;
};

const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]';

/** Los controles a los que llega Tab dentro de `root`, en orden de documento. */
export const tabbablesIn = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.hasAttribute('disabled') &&
      !element.hasAttribute('data-base-ui-focus-guard') &&
      !(element instanceof HTMLInputElement && element.type === 'hidden') &&
      element.closest('[inert]') === null &&
      element.getClientRects().length > 0,
  );

/**
 * El keydown de Tab de un modal (ModalShell): si el foco está en su último
 * control (o en una guarda), lo lleva al primero (o al revés con Mayúsculas)
 * en el acto. El modal es el último `[data-modal-shell]` del documento: el de
 * más arriba si hay dos.
 */
export const wrapTabInModal = (event: KeyboardEvent): void => {
  if (event.key !== 'Tab' || event.defaultPrevented || event.altKey || event.ctrlKey) return;
  const shells = document.querySelectorAll<HTMLElement>('[data-modal-shell]');
  const popup = shells[shells.length - 1];
  if (!popup) return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  const onGuard =
    active.hasAttribute('data-base-ui-focus-guard') &&
    (popup.parentElement?.contains(active) ?? false);
  const tabbables = tabbablesIn(popup);
  const target = wrapTarget(tabbables, tabbables.indexOf(active), event.shiftKey, onGuard);
  if (!target) return;
  event.preventDefault();
  target.focus();
};
