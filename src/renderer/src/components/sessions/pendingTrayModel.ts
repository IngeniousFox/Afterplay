// LA BANDEJA DE PENDIENTES CON AÑOS DE EMULADOR (P2-H3, P2-H11).
//
// · De qué PC es cada pendiente: del que la grabó. El filtro de dispositivo de
//   Sessions deja las de ese PC (antes, cualquier filtro las quitaba todas, y
//   con «this PC» desaparecían las once de este mismo PC con su bandeja).
// · Cuántas filas se ven: unas pocas, con la cuenta en la cabecera y «Show all»
//   a la vista; once filas empujaban el marcador y el edificio fuera del primer
//   pantallazo.

/** Filas de la bandeja que se ven sin pedir más. */
export const TRAY_ROWS = 3;

/**
 * Las pendientes que van con el filtro de dispositivo: todas sin filtro; con
 * uno, las grabadas en ese PC. Una sin PC conocido (la lectura de la 1.x) se
 * queda con este PC, que es donde vive su emulador.
 */
export const pendingForDevice = <T extends { deviceId?: string | null }>(
  pending: readonly T[],
  deviceId: string | null,
  thisDeviceId: string | null,
): T[] =>
  deviceId === null
    ? [...pending]
    : pending.filter((session) => (session.deviceId ?? thisDeviceId) === deviceId);

/** Las filas a la vista y las que esperan tras «Show all». */
export const trayRows = <T>(
  pending: readonly T[],
  expanded: boolean,
  cap: number = TRAY_ROWS,
): { shown: T[]; hidden: number } => {
  // Una sola de más no merece su botón: se enseña.
  if (expanded || pending.length <= cap + 1) return { shown: [...pending], hidden: 0 };
  return { shown: pending.slice(0, cap), hidden: pending.length - cap };
};
