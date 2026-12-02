// REPARAR DOS PLAYTHROUGHS EN CURSO (AFTERPLAY-2.0.md §10.7).
//
// Dos PCs sin red pueden abrir cada uno su playthrough del mismo juego. La
// ficha lo detecta (`iterations:concurrent`) y ofrece fusionarlos
// (`iterations:merge`). Estos son los tipos que cruzan el IPC, sin nada del
// esquema.

// Un playthrough activo cuando hay más de uno. `current` es el vigente: el de
// `syncCreated` más reciente, el que se queda por defecto.
export type ConcurrentPlaythrough = {
  readonly id: string;
  /** La etiqueta que enseña la app ("Playthrough 2" o la del usuario). */
  readonly label: string;
  readonly current: boolean;
  /** El dispositivo del `started` que lo tiene en curso (null: no consta). */
  readonly startedOn: string | null;
  /**
   * SYN-H11: no está en curso sino VACÍA, como todas las del juego (el mismo
   * juego añadido en dos PCs sin conexión). Se ofrece la misma fusión.
   */
  readonly empty?: boolean;
};

/** ¿Son partidas vacías y no en curso (SYN-H11)? */
export const allEmpty = (active: readonly ConcurrentPlaythrough[]): boolean =>
  active.length > 0 && active.every((playthrough) => playthrough.empty === true);

/**
 * Por qué hay más de un playthrough en curso, con lo que de verdad se sabe
 * (REC-H4). Solo cuando los `started` vienen de dispositivos distintos se
 * puede decir «dos PCs»; si son del mismo, lo normal es que uno se reabriera
 * (p. ej. al borrar su final del historial). Antes decía siempre «Probably
 * started on two PCs at once», también con un solo PC.
 */
export const concurrentCause = (active: readonly ConcurrentPlaythrough[]): string => {
  if (allEmpty(active)) {
    return `This game was added on ${active.length === 2 ? 'two' : active.length} PCs, so it has ${active.length === 2 ? 'two' : active.length} empty playthroughs. Merge them?`;
  }
  const devices = new Set(active.map((playthrough) => playthrough.startedOn).filter(Boolean));
  if (devices.size > 1) return 'They were started on different PCs before those PCs synced.';
  return 'Both were left open on the same PC, usually because an ending was removed from one. Merge them if they are one run.';
};

export type MergePlaythroughsRequest = {
  /** El que se queda: recibe todo lo del otro. */
  readonly keepId: string;
  /** El sobrante: se borra tras mover todo. */
  readonly dropId: string;
};

export type MergePlaythroughsFailure =
  /** Alguno de los dos ya no existe (borrado aquí o en otro PC). */
  'not_found' | 'same_playthrough' | 'different_game';

export type MergePlaythroughsOutcome =
  | {
      readonly ok: true;
      readonly moved: {
        readonly sessions: number;
        readonly stateEvents: number;
        readonly spendEvents: number;
        readonly achievementUnlocks: number;
      };
    }
  | { readonly ok: false; readonly reason: MergePlaythroughsFailure; readonly message: string };
