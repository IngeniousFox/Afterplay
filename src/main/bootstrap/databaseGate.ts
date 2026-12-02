import { app } from 'electron';
import { showStartupMessageBoxSync } from '../lib/startupDialog';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { lastUsableStamp, listAutomaticBackups } from '../db/dailyBackup';
import {
  canWriteFolder,
  inspectDatabaseFile,
  inspectLocalDatabase,
  isPermissionError,
  readKnownMigrations,
  restoreBackup,
  setAside,
  type DatabaseInspection,
  type KnownMigrations,
} from '../db/v2/startupCheck';
import { describeError } from '../lib/safeLog';
import { closeSplashWindow } from '../windows/mainWindow';
import {
  deniedPrompt,
  openFailedPrompt,
  planDatabaseGate,
  type GateAction,
  type GateContext,
  type GatePrompt,
} from './databaseGatePlan';

// LA PUERTA DE LA BASE AL ARRANCAR (RES-H2, RES-H4, RES-H5, RES-H10).
//
// Corre ANTES de abrir la base (y antes de decidir el corte 1.x → 2.0): mira la
// carpeta y el fichero en solo lectura y, si algo no está bien, se lo dice a la
// persona y hace SOLO lo que ella elige. Lo único que puede cambiar en disco:
//   - «Use the backup…»: la base que hubiera (dañada, vacía, sus -wal/-shm) se
//     MUEVE a un lado con fecha y la copia se copia en su sitio vacío;
//   - «Start with an empty library» / «Import from Afterplay 1.x again»: lo que
//     hubiera se mueve a un lado con fecha y la app sigue por su camino normal.
// Nunca se borra ni se pisa una base. Ante cualquier fallo de esas dos
// operaciones: se dice y se sale, sin seguir.

const MIGRATIONS_FOLDER = join(__dirname, '../../drizzle-v2');

const showPrompt = (
  prompt: Omit<GatePrompt, 'defaultIndex' | 'cancelIndex'> | GatePrompt,
): GateAction => {
  const cancelIndex = prompt.buttons.length - 1;
  // V15-3: the splash (on top of everything) is closed before asking, but
  // only once the dialog's own window holds the focus (startupDialog.ts).
  // Por el hueco del splash (V15-1): cerrarlo aquí a mano dejaba la referencia
  // viva y el reveal, al abrir la copia, volvía a cerrarlo y reventaba.
  const index = showStartupMessageBoxSync(
    {
      type: prompt.type,
      title: 'Afterplay',
      message: prompt.message,
      detail: prompt.detail,
      buttons: prompt.buttons.map((button) => button.label),
      defaultId: 'defaultIndex' in prompt ? prompt.defaultIndex : 0,
      cancelId: 'cancelIndex' in prompt ? prompt.cancelIndex : cancelIndex,
      noLink: true,
    },
    { closeSplash: closeSplashWindow },
  );
  return prompt.buttons[index]?.action ?? 'quit';
};

/** Avisa con una frase, sin el error, y deja la decisión de salir a quien llama. */
export const tellOpenFailed = (error: unknown): void => {
  const userDataDir = app.getPath('userData');
  console.error('[v2] no se pudo abrir la base:', describeError(error));
  showPrompt(
    isPermissionError(error)
      ? deniedPrompt(userDataDir)
      : openFailedPrompt(userDataDir, newestUsableBackup(userDataDir, null)),
  );
};

/**
 * La copia automática más nueva que se puede usar: sin fecha imposible (la
 * misma regla que la copia diaria, RES-H12) y que se lee entera. Con `known`
 * null no se abre ninguna (solo para dar la fecha en un texto).
 */
function newestUsableBackup(
  userDataDir: string,
  known: KnownMigrations | null,
): GateContext['newestBackup'] {
  const now = new Date();
  for (const backup of listAutomaticBackups(userDataDir)) {
    const name = backup.path.slice(backup.path.lastIndexOf('Afterplay2-'));
    if (lastUsableStamp([name], now) === null) continue;
    if (known && inspectDatabaseFile(backup.path, known).kind !== 'healthy') {
      console.warn(`[v2] la copia ${name} no se puede usar: se mira la anterior`);
      continue;
    }
    return backup;
  }
  return null;
}

const usedBefore = (userDataDir: string): boolean =>
  ['config.json', 'machine-saves.json', 'machine-saves.json.bak'].some((name) =>
    existsSync(join(userDataDir, name)),
  ) || listAutomaticBackups(userDataDir).length > 0;

/**
 * Devuelve true si el arranque puede seguir (abrir la base, o el corte); false
 * si la persona eligió salir o no se pudo hacer lo que eligió (ya avisada).
 */
export function runDatabaseGate(): boolean {
  const userDataDir = app.getPath('userData');

  // RES-H10: sin permiso de escritura en la carpeta de datos nada de lo que
  // sigue puede funcionar. Se dice dónde y se sale.
  try {
    mkdirSync(userDataDir, { recursive: true });
  } catch {
    // Lo cuenta la prueba de escritura de abajo.
  }
  const writable = canWriteFolder(userDataDir);
  if (!writable.ok) {
    console.error('[v2] la carpeta de datos no deja escribir:', describeError(writable.error));
    showPrompt(deniedPrompt(userDataDir));
    return false;
  }

  let known: KnownMigrations;
  try {
    known = readKnownMigrations(MIGRATIONS_FOLDER);
  } catch (error) {
    // Sin la lista de migraciones del propio build no se puede decidir nada:
    // se deja pasar y que la apertura normal hable (no debería pasar nunca).
    console.error('[v2] no se pudieron leer las migraciones del build:', describeError(error));
    return true;
  }

  for (;;) {
    const inspection = inspectLocalDatabase(userDataDir, known);
    if (inspection.kind === 'healthy') return true;
    console.warn(`[v2] la base al arrancar: ${describeInspection(inspection)}`);

    const newestBackup =
      inspection.kind === 'absent' || inspection.kind === 'damaged'
        ? newestUsableBackup(userDataDir, known)
        : null;
    const plan = planDatabaseGate({
      inspection,
      userDataDir,
      newestBackup,
      usedBefore: usedBefore(userDataDir),
      legacyPresent: existsSync(join(userDataDir, 'Afterplay.db')),
      appVersion: app.getVersion(),
    });
    if (plan.kind === 'proceed') return true;

    const action = showPrompt(plan.prompt);
    if (action === 'retry') continue;
    if (action === 'quit') return false;

    const label = inspection.kind === 'damaged' ? 'damaged' : 'replaced';
    try {
      const aside = setAside(userDataDir, label, new Date());
      if (aside) console.warn(`[v2] la base anterior queda apartada en ${aside}`);
      if (action === 'use-backup' && newestBackup) {
        restoreBackup(userDataDir, newestBackup.path);
        console.warn(`[v2] base restaurada desde ${newestBackup.path}`);
      }
    } catch (error) {
      tellOpenFailed(error);
      return false;
    }
    // Se vuelve a mirar: lo restaurado tiene que pasar la misma inspección.
    if (action === 'use-backup') continue;
    return true;
  }
}

// Para el log: el estado sin la ruta de nadie.
const describeInspection = (inspection: DatabaseInspection): string => {
  switch (inspection.kind) {
    case 'absent':
      return inspection.detail === 'missing' ? 'no está' : 'vacía';
    case 'newer':
      return `de una versión más nueva (${inspection.unknownMigrations.join(', ')})`;
    case 'healthy':
      return 'bien';
    default:
      return `${inspection.kind}: ${inspection.reason}`;
  }
};
