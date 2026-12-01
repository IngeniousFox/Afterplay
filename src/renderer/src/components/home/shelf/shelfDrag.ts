import type { ShelfPiece, ShelfPlace, ShelfVerb } from './piece';
import type { MoveRequest } from './useShelfMoves';

// EL ARRASTRE DE LA ESTANTERÍA, con eventos de puntero y sin librería: pasados
// 7 px, un fantasma de la pieza sigue al puntero, los sitios donde se puede
// soltar llevan contorno discontinuo (`data-can`) y el de debajo, un velo
// (`data-over`); sobre la pila, una marca dice dónde entrará; la línea de
// estado dice qué pasará al soltar. Escape lo devuelve a su sitio.

type Zone = 'hands' | 'shelf' | 'pile' | 'door';

/** De dónde a dónde se puede llevar cada cosa, y qué significa. */
const MOVES: Partial<Record<ShelfPlace, Partial<Record<Zone, ShelfVerb>>>> = {
  pile: { hands: 'start', pile: 'reorder', door: 'unpin' },
  door: { pile: 'pin', hands: 'start' },
  order: { pile: 'pin' },
  hands: { shelf: 'finish' },
};

const HINT: Partial<Record<ShelfVerb, string>> = {
  start: 'Let go here to start it.',
  reorder: 'Let go where it should sit in the pile.',
  pin: 'Let go where it should sit in the pile.',
  unpin: 'Let go here to take it off the pile.',
  finish: 'Let go on the shelf: finished.',
};

/** Un juego sin salir no se puede empezar. */
const allowed = (piece: ShelfPiece, zone: string | undefined): ShelfVerb | null => {
  const verb = MOVES[piece.place]?.[zone as Zone] ?? null;
  if (verb === 'start' && piece.place === 'pile' && piece.item.kind === 'unreleased') return null;
  return verb;
};

type Mark = { top: number; left: number; width: number };

export type DragHost = {
  scene: HTMLElement;
  el: HTMLElement;
  piece: ShelfPiece;
  x: number;
  y: number;
  say: (text: string, sticky?: boolean) => void;
  setMark: (mark: Mark | null) => void;
  onDrop: (request: MoveRequest) => void;
  /** Al acabar; `dragged` es false si no llegó a arrastrarse (fue un clic). */
  onEnd: (dragged: boolean) => void;
};

/**
 * Dónde entraría en la pila lo que llevas en (`x`, `y`), sin contarlo a él. La
 * pila va en columnas (PileTower): manda la columna bajo el puntero (o la más
 * cercana) y, dentro, la altura. Cada losa lleva su sitio en la pila entera
 * (`data-pile-index`), también con columnas detrás que no se ven.
 */
const pileSlot = (
  scene: HTMLElement,
  x: number,
  y: number,
  dragged: HTMLElement,
): (Mark & { at: number }) | null => {
  const wrap = scene.querySelector<HTMLElement>('[data-pile-wrap]');
  const columns = [...(wrap?.querySelectorAll<HTMLElement>('[data-pile-column]') ?? [])];
  if (!wrap || columns.length === 0) return null;
  const gapTo = (el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    return x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
  };
  const column = columns.reduce((best, el) => (gapTo(el) < gapTo(best) ? el : best));
  const stack = column.querySelector<HTMLElement>('[data-pile-stack]') ?? column;
  const slabs = [...stack.querySelectorAll<HTMLElement>('[data-slab]')].filter(
    (slab) => slab !== dragged,
  );
  const indexOf = (el: HTMLElement): number => Number(el.dataset.pileIndex);
  const own = dragged.hasAttribute('data-pile-index') ? indexOf(dragged) : null;
  const s = stack.getBoundingClientRect();
  const w = wrap.getBoundingClientRect();
  const before = slabs.find((slab) => {
    const rect = slab.getBoundingClientRect();
    return y < rect.top + rect.height / 2;
  });
  const lastSlab = slabs[slabs.length - 1];
  let index: number;
  let top: number;
  if (before) {
    index = indexOf(before);
    top = before.getBoundingClientRect().top;
  } else if (lastSlab) {
    index = indexOf(lastSlab) + 1;
    top = lastSlab.getBoundingClientRect().bottom;
  } else {
    // La columna solo tenía lo que llevas (o la pila está vacía).
    index = Number(column.dataset.pileFirst ?? 0);
    top = s.bottom;
  }
  return {
    at: own !== null && own < index ? index - 1 : index,
    top: Math.round(top - w.top),
    left: Math.round(s.left - w.left - 8),
    width: Math.round(s.width + 16),
  };
};

/** Empieza a vigilar un arrastre desde `pointerdown`; devuelve cómo pararlo. */
export const startDrag = (host: DragHost): (() => void) => {
  const { scene, el, piece, say, setMark } = host;
  let on = false;
  let ghost: HTMLElement | null = null;
  let dx = 0;
  let dy = 0;
  let zone: HTMLElement | null = null;
  let verb: ShelfVerb | null = null;
  let at: number | undefined;
  let mark: Mark | null = null;

  const zones = (): HTMLElement[] => [...scene.querySelectorAll<HTMLElement>('[data-zone]')];
  const putMark = (next: Mark | null): void => {
    const same =
      mark === next ||
      (mark !== null &&
        next !== null &&
        mark.top === next.top &&
        mark.left === next.left &&
        mark.width === next.width);
    if (same) return;
    mark = next;
    setMark(next);
  };

  const onMove = (event: PointerEvent): void => {
    if (!on) {
      if (Math.hypot(event.clientX - host.x, event.clientY - host.y) < 7) return;
      const rect = el.getBoundingClientRect();
      ghost = el.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-piece');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.dataset.ghost = '';
      Object.assign(ghost.style, {
        position: 'fixed',
        zIndex: '60',
        margin: '0',
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        pointerEvents: 'none',
        opacity: '0.94',
        rotate: '3deg',
        transition: 'none',
        translate: 'none',
        filter: 'drop-shadow(0 16px 18px rgb(0 0 0 / 0.65))',
      });
      document.body.append(ghost);
      dx = host.x - rect.left;
      dy = host.y - rect.top;
      on = true;
      el.style.opacity = '0.25';
      // Mientras se arrastra, la ciudad no enseña fichas ni coge el ratón.
      scene.setAttribute('data-dragging', '');
      for (const item of zones()) {
        if (allowed(piece, item.dataset.zone)) item.setAttribute('data-can', '');
      }
    }
    if (ghost) {
      ghost.style.left = `${event.clientX - dx}px`;
      ghost.style.top = `${event.clientY - dy}px`;
    }
    const under =
      document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-zone]') ?? null;
    const next = under ? allowed(piece, under.dataset.zone) : null;
    // Un sitio puede ser varias piezas (en tus manos: la balda y toda la
    // ventana; la pila: la torre y la pared de debajo): se encienden juntas.
    if (under !== zone || next !== verb) {
      for (const item of zones()) {
        if (under && next && item.dataset.zone === under.dataset.zone) {
          item.setAttribute('data-over', '');
        } else {
          item.removeAttribute('data-over');
        }
      }
    }
    zone = under;
    verb = next;
    at = undefined;
    if (verb && zone?.dataset.zone === 'pile') {
      const slot = pileSlot(scene, event.clientX, event.clientY, el);
      if (slot) {
        at = slot.at;
        putMark({ top: slot.top, left: slot.left, width: slot.width });
      }
    } else {
      putMark(null);
    }
    say((verb && HINT[verb]) ?? 'Carry it to a place with a dashed outline.', true);
  };

  const clean = (): void => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey, true);
    ghost?.remove();
    el.style.opacity = '';
    scene.removeAttribute('data-dragging');
    for (const item of zones()) {
      item.removeAttribute('data-can');
      item.removeAttribute('data-over');
    }
    putMark(null);
  };

  function onUp(): void {
    clean();
    host.onEnd(on);
    if (!on) return;
    if (verb) {
      say(HINT[verb] ?? '', false);
      host.onDrop({ verb, piece, at, origin: zone });
    } else {
      say('It went back where it was.');
    }
  }

  function onCancel(): void {
    clean();
    host.onEnd(on);
    if (on) say('It went back where it was.');
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !on) return;
    event.preventDefault();
    event.stopPropagation();
    onCancel();
  }

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey, true);
  return onCancel;
};
