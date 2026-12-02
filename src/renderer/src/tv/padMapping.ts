// QUÉ MANDOS SE LEEN (BIG-PICTURE.md §7.1). Solo los de mapping "standard"
// del W3C: los índices de botones de gamepad.ts solo significan algo ahí. Un
// mando con otro mapping (vacío, de fabricante) se ignora — pero ya no en
// silencio (TV-H13): la primera vez que aparece, el modo TV lo dice en
// pantalla. Puro para probarlo sin navegador; el bucle de gamepad.ts lo usa
// en cada frame.

/** Lo que hace falta de un `Gamepad` para decidir. */
export interface PadLike {
  readonly id: string;
  readonly connected: boolean;
  readonly mapping: string;
}

/**
 * Separa los mandos legibles de los que no, y devuelve los ids NO legibles
 * que aún no se habían visto (los apunta en `seen`, para avisar una sola vez
 * por mando aunque el bucle pase 60 veces por segundo).
 */
export function splitPads<P extends PadLike>(
  pads: Iterable<P | null>,
  seen: Set<string>,
): { standard: P[]; newlyUnsupported: string[] } {
  const standard: P[] = [];
  const newlyUnsupported: string[] = [];
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    if (pad.mapping === 'standard') {
      standard.push(pad);
      continue;
    }
    if (!seen.has(pad.id)) {
      seen.add(pad.id);
      newlyUnsupported.push(pad.id);
    }
  }
  return { standard, newlyUnsupported };
}

/** El aviso en pantalla: qué pasa y qué sí funciona. */
export const UNSUPPORTED_PAD_MESSAGE =
  "This controller isn't recognised, so Big Picture can't read it. The keyboard works: arrows to move, Enter to select, Esc to go back.";
