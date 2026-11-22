import { handle } from './contractHandlers';
import { askLibrary, isAskLibraryAvailable } from '../askLibrary/interpret';

// «Ask your library» de la paleta de Ctrl K. Dos canales: si hay clave (la
// paleta lo pregunta cada vez que se abre, por si se acaba de poner en
// Ajustes) y la traducción de una frase a filtro. Los fallos vuelven como
// respuesta, no como excepción: la paleta pinta uno u otro mensaje.
export const registerAskLibraryHandlers = (): void => {
  handle('askLibrary:status', async () => ({ available: isAskLibraryAvailable() }));
  handle('askLibrary:interpret', (_event, request) => askLibrary.interpret(request));
};
