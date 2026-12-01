import { useLayoutEffect, useRef } from 'react';

// Esc cierra SOLO lo más interior que esté abierto (ALT-9).
//
// Los desplegables propios (plataforma, estado, mes/año del calendario) viven
// dentro de un diálogo de Base UI, que escucha Esc en el `document` para
// cerrarse. Ese diálogo no sabe nada de estos paneles, así que un Esc con el
// desplegable abierto cerraba el diálogo entero y se perdía todo lo escrito.
//
// La escucha va en la fase de CAPTURA de `window`, el primer punto del
// recorrido del evento: llega antes que el `document` (el diálogo, un popover)
// y antes que React. Ahí se cierra el panel y el evento no sigue: nadie más
// lo ve. Solo escucha mientras el panel está abierto.
//
// `yieldTo` (opcional): algo más interior que este panel no conoce (un
// diálogo, un menú abierto encima). Si lo hay, este Esc no es suyo y el
// evento sigue su camino hasta quien lo tenga que cerrar. Se mira en el
// momento de la tecla, no antes.
export const useCloseOnEscape = (
  open: boolean,
  close: () => void,
  yieldTo?: () => boolean,
): void => {
  const latestClose = useRef(close);
  const latestYield = useRef(yieldTo);
  useLayoutEffect(() => {
    latestClose.current = close;
    latestYield.current = yieldTo;
  });

  useLayoutEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.isComposing) return;
      if (latestYield.current?.()) return;
      event.preventDefault();
      event.stopPropagation();
      latestClose.current();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open]);
};
