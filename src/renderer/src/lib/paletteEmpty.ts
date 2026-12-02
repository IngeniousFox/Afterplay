import { IGDB_KEYS_NEEDED } from './addGame';

// Lo que el vacío de Ctrl K dice, en el orden en que la persona puede actuar
// (SCK-H3): sin claves, primero que buscar en el catálogo las necesita y la
// puerta para ponerlas, y luego «Add game», que sin ellas añade a mano
// (2026-12-02). Aparte de lib/addGame: solo lo usa la paleta, que se carga sola.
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
    // Since 2026-12-02 «Add game» works without the keys too, by hand.
    return {
      title: IGDB_KEYS_NEEDED,
      detail: libraryEmpty
        ? 'Until they are in, Add game takes a game by hand: its title and your details, without a cover. Screens such as Plan or Settings still open from here.'
        : `Nothing of yours matches “${query}”. Until the keys are in, Add game takes it by hand, without a cover.`,
      keysFirst: true,
      offerAddGame: true,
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
