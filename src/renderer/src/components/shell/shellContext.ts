import { createContext, useContext } from 'react';
import type { GameId } from '../../../../shared/entityIds';
import type { IgdbSearchResult, SelectedGame } from '../../../../shared/types';
import type { AddDestination } from '../../lib/addGame';
import type { TrailPlace } from '../../lib/backLink';
import { EMPTY_FILTERS, type GameFilters } from '../../lib/gameFilters';
import type { SettingsSectionId } from '../layout/SettingsSections';

// Lo que el armazón de escritorio (RootLayout) ofrece a las pantallas que
// monta: ir a Ajustes, abrir el alta de juegos o la paleta de Ctrl K sin que
// cada pantalla tenga su propia copia de esos modales, y la vista de la
// biblioteca.
//
// La vista de Library (búsqueda, filtros y el último juego abierto) vive aquí y
// no en la pantalla: antes la columna de juegos sobrevivía a la ficha porque
// estaba montada al lado, y ahora Library se desmonta al abrir un juego. Sin
// esto, volver de una ficha te devolvería la lista sin filtros.

export type LibraryView = {
  search: string;
  filters: GameFilters;
  // El juego que se abrió desde la rejilla por última vez: al volver, su
  // portada sale seleccionada y con el foco, como la fila de la columna.
  lastOpenedId: GameId | null;
};

// La biblioteca se ordena por lo último jugado (Fósforo): el último juego es
// el que manda, igual que en Home.
export const INITIAL_LIBRARY_VIEW: LibraryView = {
  search: '',
  filters: { ...EMPTY_FILTERS, sort: 'last-played' },
  lastOpenedId: null,
};

export type AddGameOptions = {
  mode?: AddDestination;
  preselected?: SelectedGame;
  initialQuery?: string;
};

export type ShellActions = {
  // Navega a la página de Ajustes (/settings/<section>, General por defecto).
  // credentials: abre Integrations con el aviso de bienvenida y el grupo de
  // IGDB desplegado (lo que hacía el rail en el primer arranque).
  openSettings: (options?: { section?: SettingsSectionId; credentials?: boolean }) => void;
  // Abre EL alta (la única: «Add game»). `mode` es el destino de serie; sin
  // él, el de la pantalla (lib/addGame.ts: el Plan en las del Plan).
  // `preselected`: abre ya en el formulario con ese juego (Ctrl K, un juego
  // del catálogo); `initialQuery`: abre el buscador con ese texto escrito.
  openAddGame: (options?: AddGameOptions) => void;
  // Apunta un juego del catálogo en el Plan sin abrir el alta (Ctrl K), con
  // su aviso y su «Undo». Vive en el armazón y no en la paleta: la paleta se
  // cierra (y su cuerpo se desmonta) antes de que el alta termine.
  addToPlan: (result: IgdbSearchResult) => void;
  openPalette: () => void;
  library: LibraryView;
  // El sitio desde el que se llegó a la pantalla de ahora (null: no se sabe).
  // Lo usa el «volver» de la página de un juego (lib/backLink.ts).
  cameFrom: TrailPlace | null;
  updateLibrary: (patch: Partial<LibraryView>) => void;
};

export const ShellContext = createContext<ShellActions | null>(null);

export const useShell = (): ShellActions => {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('useShell needs RootLayout above it');
  return shell;
};
