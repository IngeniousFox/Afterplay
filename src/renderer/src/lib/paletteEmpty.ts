import { IGDB_KEYS_NEEDED } from './addGame';

// Lo que el vacío de Ctrl K dice, en el orden en que la persona puede actuar
// (SCK-H3): sin claves, primero que añadir un juego las necesita y la puerta
// para ponerlas; nada de «Nothing matches» ni de un «Add game» que no puede
// añadir nada. Aparte de lib/addGame: solo lo usa la paleta, que se carga sola.
export type PaletteEmptyText = {
  title: string;
  detail: string;
  /** La salida a Integrations va justo debajo, antes que nada más. */
  keysFirst: boolean;
  /** «Add game» solo cuando el alta puede añadir algo. */
  offerAddGame: boolean;
};

export const paletteEmptyText = ({
  query,
  libraryEmpty,
  keysMissing,
}: {
  query: string;
  libraryEmpty: boolean;
  keysMissing: boolean;
}): PaletteEmptyText => {
  if (keysMissing) {
    return {
      title: IGDB_KEYS_NEEDED,
      detail: libraryEmpty
        ? 'Without them the catalog can’t be searched, so no game can be added yet. Screens such as Plan or Settings still open from here.'
        : `Without them the catalog can’t be searched, and nothing of yours matches “${query}”.`,
      keysFirst: true,
      offerAddGame: false,
    };
  }
  return {
    title: `Nothing matches “${query}”.`,
    detail: libraryEmpty
      ? 'Your library is empty. Add a game, or try a screen such as Plan or Settings.'
      : 'No game, screen or action by that name. Check the spelling, or add the game.',
    keysFirst: false,
    offerAddGame: true,
  };
};
