import type { ElectronApplication } from '@playwright/test';
import {
  EMPTY_LIBRARY_QUERY,
  type AskLibraryResult,
  type LibraryQuery,
} from '../src/shared/askLibrary';

// «ASK YOUR LIBRARY» SIN API.
//
// El sandbox de e2e no tiene clave de Anthropic, y ningún test debe salir a
// la API. Para probar la paleta con un filtro interpretado se sustituyen en el
// MAIN los dos manejadores del canal (askLibrary:status y :interpret) por unos
// que responden lo que diga el test. El renderer, el preload y el contrato son
// los de verdad; solo cambia quién contesta al otro lado.
//
// Cada llamada a :interpret queda apuntada (lo que mandó el renderer) para
// que el test compruebe que solo viajan la frase y los géneros.

export type AskCall = { text: string; genres: string[] };

export const askQuery = (overrides: Partial<LibraryQuery>): LibraryQuery => ({
  ...EMPTY_LIBRARY_QUERY,
  ...overrides,
});

export const simulateAskLibrary = async (
  app: ElectronApplication,
  { result, delayMs = 0 }: { result: AskLibraryResult; delayMs?: number },
): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, { result: reply, delayMs: delay }) => {
      const store = globalThis as typeof globalThis & { __askLibraryCalls?: unknown[] };
      store.__askLibraryCalls = [];
      ipcMain.removeHandler('askLibrary:status');
      ipcMain.handle('askLibrary:status', () => ({ available: true }));
      ipcMain.removeHandler('askLibrary:interpret');
      ipcMain.handle('askLibrary:interpret', async (_event, request: unknown) => {
        store.__askLibraryCalls?.push(request);
        if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
        return reply;
      });
    },
    { result, delayMs },
  );
};

export const askCalls = (app: ElectronApplication): Promise<AskCall[]> =>
  app.evaluate(
    () =>
      ((globalThis as typeof globalThis & { __askLibraryCalls?: AskCall[] }).__askLibraryCalls ??
        []) as AskCall[],
  );
