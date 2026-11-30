import type { TalkAction, TalkToolRecord } from '../../../../shared/companion';

// Lo que hizo Talk en Afterplay (sus «manos»), en palabras: lo comparten la
// línea bajo la respuesta (`TalkActions`) y la arena («Done in this talk»).

/** Una acción con su sitio en el registro de la respuesta (lo que pide el main). */
export type ActionEntry = { index: number; action: TalkAction };

/** Las acciones de un registro de herramientas, con su posición. */
export const actionsOf = (tools: readonly TalkToolRecord[] | null | undefined): ActionEntry[] =>
  (tools ?? []).flatMap((tool, index) => (tool.action ? [{ index, action: tool.action }] : []));

/** La frase de lo hecho, en pasado. */
export const actionLine = (action: TalkAction): string => {
  switch (action.kind) {
    case 'add_to_plan':
      return `Added ${action.title} to your Plan`;
    case 'pin':
      return `Pinned ${action.title} to Up next`;
    case 'unpin':
      return `Took ${action.title} out of Up next`;
    case 'order':
      return action.detail ? `Put Up next in this order: ${action.detail}` : 'Reordered Up next';
    case 'note':
      return `Added to your notes on ${action.title}`;
    case 'status':
      return `Marked ${action.title} as ${action.detail ?? 'a new status'}`;
  }
};
