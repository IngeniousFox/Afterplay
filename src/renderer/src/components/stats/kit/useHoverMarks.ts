import { useCallback, useRef, useState } from 'react';
import { nearestIndex, nearestPoint, pointerIn, type MarkBox } from './chartHoverMath';

// El hover común de Stats (chartHover) para las gráficas HTML: barras,
// columnas, tiras, filas y mosaicos hechos con <div> y no con SVG. Cada marca
// lleva `data-hover-mark={índice}`; el contenedor escucha el ratón y señala la
// marca más cercana midiendo las cajas reales (sirve igual con columnas de
// flex-grow, filas que se parten o rejillas). Las coordenadas que devuelve son
// píxeles del propio contenedor, que debe ser `relative` para llevar la ficha.
//
//   · 'x': la columna más cercana en horizontal (toda la franja vertical la señala).
//   · 'y': la fila más cercana en vertical.
//   · 'xy': la marca más cercana en el plano, dentro de `radius`.

export type HoverMarks = {
  index: number | null;
  /** La caja de la marca señalada, en px del contenedor. */
  mark: MarkBox | null;
  /** El tamaño del contenedor cuando se señaló. */
  box: { width: number; height: number };
  bind: {
    ref: (node: HTMLElement | null) => void;
    onMouseMove: (event: React.MouseEvent<HTMLElement>) => void;
    onMouseLeave: () => void;
  };
  /** Para las marcas enfocables: el foco señala igual que el ratón. */
  focus: (index: number) => void;
  clear: () => void;
};

type State = { index: number; mark: MarkBox; box: { width: number; height: number } } | null;

const marksOf = (container: HTMLElement): { index: number; box: MarkBox }[] => {
  const origin = container.getBoundingClientRect();
  return [...container.querySelectorAll<HTMLElement>('[data-hover-mark]')].map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      index: Number(element.dataset.hoverMark),
      box: {
        x: rect.left - origin.left,
        y: rect.top - origin.top,
        width: rect.width,
        height: rect.height,
      },
    };
  });
};

export const useHoverMarks = (mode: 'x' | 'y' | 'xy', radius = 40): HoverMarks => {
  const node = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<State>(null);

  const select = useCallback((index: number | null) => {
    const container = node.current;
    if (!container || index === null) {
      setState(null);
      return;
    }
    const found = marksOf(container).find((mark) => mark.index === index);
    if (!found) {
      setState(null);
      return;
    }
    const origin = container.getBoundingClientRect();
    setState((current) =>
      current?.index === index
        ? current
        : { index, mark: found.box, box: { width: origin.width, height: origin.height } },
    );
  }, []);

  const onMouseMove = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      const container = node.current;
      if (!container) return;
      const pointer = pointerIn(event);
      const marks = marksOf(container);
      if (mode === 'xy') {
        const nearest = nearestPoint(
          marks,
          ({ box }) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 }),
          pointer.x,
          pointer.y,
          radius,
        );
        select(nearest?.index ?? null);
        return;
      }
      const centers = marks.map(({ box }) =>
        mode === 'x' ? box.x + box.width / 2 : box.y + box.height / 2,
      );
      const at = nearestIndex(centers, mode === 'x' ? pointer.x : pointer.y);
      select(at === null ? null : marks[at].index);
    },
    [mode, radius, select],
  );

  const ref = useCallback((element: HTMLElement | null) => {
    node.current = element;
  }, []);

  return {
    index: state?.index ?? null,
    mark: state?.mark ?? null,
    box: state?.box ?? { width: 0, height: 0 },
    bind: { ref, onMouseMove, onMouseLeave: () => setState(null) },
    focus: select,
    clear: () => setState(null),
  };
};
