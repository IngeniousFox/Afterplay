import { useCallback, useState } from 'react';

// UN SOLO PUNTO DE TABULACIÓN PARA CIENTOS DE CAJAS (foco itinerante). Cada
// caja lleva `data-rove="<clave>"`; solo la activa tiene tabIndex 0 y las
// flechas mueven el foco:
//
//   - 'flow' (las baldas): ← → la anterior y la siguiente en la tira; ↑ ↓ la
//     más cercana en la balda de encima o de debajo.
//   - 'towers': ↑ ↓ el piso de encima o de debajo en la misma torre
//     (`data-col`); ← → la torre de al lado, al piso más cercano en altura.
//
// Inicio y Fin, la primera y la última.

export type RovingMode = 'flow' | 'towers';

const centerX = (rect: DOMRect): number => rect.left + rect.width / 2;
const centerY = (rect: DOMRect): number => rect.top + rect.height / 2;

/** La más cercana a `x` de las que están en la balda siguiente (hacia `dir`). */
const nextRow = (items: HTMLElement[], current: HTMLElement, dir: 1 | -1): HTMLElement | null => {
  const here = current.getBoundingClientRect();
  const rects = items.map((item) => ({ item, rect: item.getBoundingClientRect() }));
  const beyond = rects.filter(({ rect }) =>
    dir === 1 ? rect.top >= here.bottom - 2 : rect.bottom <= here.top + 2,
  );
  if (beyond.length === 0) return null;
  const rowEdge =
    dir === 1
      ? Math.min(...beyond.map(({ rect }) => rect.bottom))
      : Math.max(...beyond.map(({ rect }) => rect.top));
  // La balda más próxima: las que comparten su borde con la primera encontrada.
  const row = beyond.filter(({ rect }) => (dir === 1 ? rect.top < rowEdge : rect.bottom > rowEdge));
  const x = centerX(here);
  return row.reduce((a, b) =>
    Math.abs(centerX(b.rect) - x) < Math.abs(centerX(a.rect) - x) ? b : a,
  ).item;
};

const towerStep = (items: HTMLElement[], current: HTMLElement, key: string): HTMLElement | null => {
  const col = Number(current.dataset.col);
  const sameCol = items.filter((item) => Number(item.dataset.col) === col);
  const at = sameCol.indexOf(current);
  // Los pisos van en el DOM de abajo arriba (la torre es una columna invertida).
  if (key === 'ArrowUp') return sameCol[at + 1] ?? null;
  if (key === 'ArrowDown') return sameCol[at - 1] ?? null;
  const dir = key === 'ArrowRight' ? 1 : -1;
  const cols = [...new Set(items.map((item) => Number(item.dataset.col)))].sort((a, b) => a - b);
  const target = cols[cols.indexOf(col) + dir];
  if (target === undefined) return null;
  const y = centerY(current.getBoundingClientRect());
  const there = items.filter((item) => Number(item.dataset.col) === target);
  return there.reduce((a, b) =>
    Math.abs(centerY(b.getBoundingClientRect()) - y) <
    Math.abs(centerY(a.getBoundingClientRect()) - y)
      ? b
      : a,
  );
};

export const useRoving = (
  mode: RovingMode,
  fallback: string | null,
): {
  tabIndexOf: (key: string) => 0 | -1;
  focusKey: (container: HTMLElement | null, key: string) => void;
  containerProps: {
    onFocus: (event: React.FocusEvent<HTMLElement>) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  };
} => {
  const [active, setActive] = useState<string | null>(null);
  const current = active ?? fallback;

  const focusKey = useCallback((container: HTMLElement | null, key: string): void => {
    setActive(key);
    container
      ?.querySelector<HTMLElement>(`[data-rove="${CSS.escape(key)}"]`)
      ?.focus({ preventScroll: false });
  }, []);

  const onFocus = (event: React.FocusEvent<HTMLElement>): void => {
    const key = (event.target as HTMLElement).dataset.rove;
    if (key !== undefined && key !== current) setActive(key);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    const target = event.target as HTMLElement;
    if (target.dataset.rove === undefined) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-rove]')];
    const at = items.indexOf(target);
    let next: HTMLElement | null | undefined;
    switch (event.key) {
      case 'Home':
        next = items[0];
        break;
      case 'End':
        next = items[items.length - 1];
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        next =
          mode === 'flow'
            ? items[at + (event.key === 'ArrowRight' ? 1 : -1)]
            : towerStep(items, target, event.key);
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        next =
          mode === 'flow'
            ? nextRow(items, target, event.key === 'ArrowDown' ? 1 : -1)
            : towerStep(items, target, event.key);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (!next) return;
    setActive(next.dataset.rove ?? null);
    next.focus();
  };

  return {
    tabIndexOf: (key) => (key === current ? 0 : -1),
    focusKey,
    containerProps: { onFocus, onKeyDown },
  };
};
