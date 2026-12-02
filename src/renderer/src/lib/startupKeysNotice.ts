import { toast } from 'sonner';
import type { StartupKeysImport } from '../../../shared/types';

// The words of the startup keys notice (hooks/useKeysImportToast.ts). Apart,
// and loaded only when there is something to say: the hook is part of the
// startup bundle, these sentences are not needed on almost every start.

const TOAST_DURATION_MS = 10_000;

/** What happened to the file, and what was left out (CLV-H1, CLV-H7). */
export const startupImportDetail = (result: Extract<StartupKeysImport, { ok: true }>): string => {
  const file = result.removed
    ? `Read from ${result.fileName} in the app folder, then deleted: it held your keys in clear text.`
    : `Read from ${result.fileName} in the app folder. Afterplay couldn't delete it: delete it yourself, it holds your keys in clear text.`;
  const skipped = result.skipped.map(
    ({ part, reason }) =>
      ` Not imported: ${part}. ${reason}${reason.includes('Integrations') ? '' : ' Enter it in Settings › Integrations.'}`,
  );
  return file + skipped.join('');
};

// CLV-H7: el `.env` de la 1.x avisa igual que afterplay-keys.json, y los dos
// dicen qué pasó con el fichero, que llevaba las claves en claro.
export const announceStartupKeysImports = (results: readonly StartupKeysImport[]): void => {
  for (const result of results) {
    if (result.ok) {
      toast.success(`Imported ${result.imported} API ${result.imported === 1 ? 'key' : 'keys'}`, {
        description: startupImportDetail(result),
        duration: TOAST_DURATION_MS,
      });
    } else {
      // El fichero sigue donde lo dejaste: el main no lo retira cuando falla,
      // justo para que se pueda corregir y reintentar.
      toast.error(`Couldn't import ${result.fileName}`, {
        description: `${result.message} Fix it and restart Afterplay, or delete it: it holds your keys in clear text.`,
        duration: TOAST_DURATION_MS,
      });
    }
  }
};
