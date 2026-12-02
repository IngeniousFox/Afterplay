// OVL-H3: Tab and Shift+Tab reach the overlay as global shortcuts (the main
// process holds them while it is open), so the overlay moves its own focus.
// Wraps around like the browser's Tab inside a dialog.

export type FocusMove = 'next' | 'previous';

/** The index to focus next among `count` controls; `current` -1 = none focused yet. */
export const nextFocusIndex = (count: number, current: number, direction: FocusMove): number => {
  if (count <= 0) return -1;
  if (current < 0) return direction === 'next' ? 0 : count - 1;
  return direction === 'next' ? (current + 1) % count : (current - 1 + count) % count;
};

export const FOCUSABLE_SELECTOR =
  'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Moves the focus inside `root` one step; returns the element focused, if any. */
export const moveFocusWithin = (root: ParentNode, direction: FocusMove): HTMLElement | null => {
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (element) => element.getClientRects().length > 0,
  );
  const active = document.activeElement as HTMLElement | null;
  const index = nextFocusIndex(items.length, active ? items.indexOf(active) : -1, direction);
  const target = index >= 0 ? items[index] : null;
  target?.focus({ preventScroll: false });
  return target;
};
