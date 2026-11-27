import { useCallback, useState } from 'react';

/** El ancho de un elemento, al vuelo (para colocar los rótulos a su medida). */
export const useWidth = (): [(node: HTMLElement | null) => void, number] => {
  const [width, setWidth] = useState(0);
  const [observer] = useState(() =>
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(([entry]) => {
          if (entry) setWidth(Math.round(entry.contentRect.width));
        }),
  );
  const ref = useCallback(
    (node: HTMLElement | null): void => {
      observer?.disconnect();
      if (!node) return;
      setWidth(Math.round(node.getBoundingClientRect().width));
      observer?.observe(node);
    },
    [observer],
  );
  return [ref, width];
};
