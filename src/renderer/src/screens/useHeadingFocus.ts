import { useEffect, useRef } from 'react';

/**
 * El foco entra en el título y no en un botón: quien llega con el ratón no ve
 * un aro que no ha pedido, el lector de pantalla lee dónde está, y el primer
 * Tab ya lleva al primer botón (con su aro, porque ahí sí se usa el teclado).
 */
export const useHeadingFocus = (): React.RefObject<HTMLHeadingElement | null> => {
  const ref = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
};
