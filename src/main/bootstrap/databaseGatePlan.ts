import { join } from 'node:path';
import { compareVersions, type DatabaseInspection } from '../db/v2/startupCheck';
import { isLinuxPlatform } from '../../shared/platformWords';

// QUÉ SE LE DICE A LA PERSONA SEGÚN EL ESTADO DE LA BASE AL ARRANCAR.
//
// Puro (sin Electron) para poder probar cada texto y cada botón. El diálogo
// nativo y lo que hace cada botón viven en databaseGate.ts.
//
// Reglas (RES-H2, RES-H4, RES-H5, RES-H10):
//   - Todo en inglés, en frases; sin SQL ni el texto de una excepción.
//   - Siempre se dice que no se ha cambiado nada todavía, dónde están las
//     copias y la fecha de la más nueva.
//   - Solo un primer arranque de verdad (sin base, sin config, sin copias)
//     empieza vacío sin preguntar.

export type GateAction = 'use-backup' | 'start-empty' | 'retry' | 'quit';

export interface GatePrompt {
  readonly type: 'warning' | 'error';
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly { readonly label: string; readonly action: GateAction }[];
  /** El botón de Intro. */
  readonly defaultIndex: number;
  /** El de Esc o cerrar la ventana: siempre «Quit». */
  readonly cancelIndex: number;
}

export interface GateContext {
  readonly inspection: DatabaseInspection;
  readonly userDataDir: string;
  /** La copia automática más reciente que se puede ofrecer, si hay alguna. */
  readonly newestBackup: { readonly path: string; readonly date: Date } | null;
  /** ¿Se ha usado Afterplay aquí antes? (config.json, machine-saves.json o copias). */
  readonly usedBefore: boolean;
  /** Hay una `Afterplay.db` 1.x al lado. */
  readonly legacyPresent: boolean;
  /** La versión de este build. */
  readonly appVersion: string;
}

export type GatePlan =
  { readonly kind: 'proceed' } | { readonly kind: 'ask'; readonly prompt: GatePrompt };

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const pad = (n: number): string => String(n).padStart(2, '0');

/** «December 2, 2026 at 05:14», en la hora local (la del nombre de la copia). */
export const backupDateText = (date: Date): string =>
  `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()} at ` +
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const backupsFolderOf = (userDataDir: string): string => join(userDataDir, 'backups');
export const databaseFileOf = (userDataDir: string): string => join(userDataDir, 'Afterplay2.db');

const backupLine = (ctx: GateContext): string =>
  ctx.newestBackup
    ? `Your newest automatic backup is from ${backupDateText(ctx.newestBackup.date)}. ` +
      `Backups are in ${backupsFolderOf(ctx.userDataDir)}.`
    : `There are no automatic backups in ${backupsFolderOf(ctx.userDataDir)}.`;

const QUIT = { label: 'Quit', action: 'quit' } as const;

// Las tres salidas de una base que no se puede usar: la copia más nueva (si la
// hay, y es la recomendada), empezar vacía y salir.
const recoveryButtons = (ctx: GateContext): GatePrompt['buttons'] => [
  ...(ctx.newestBackup
    ? [
        {
          label: `Use the backup from ${backupDateText(ctx.newestBackup.date)}`,
          action: 'use-backup' as const,
        },
      ]
    : []),
  {
    // Con una 1.x al lado, «empezar» es volver a importarla (el camino de
    // siempre); sin ella, una biblioteca vacía.
    label: ctx.legacyPresent ? 'Import from Afterplay 1.x again' : 'Start with an empty library',
    action: 'start-empty' as const,
  },
  QUIT,
];

const ask = (prompt: Omit<GatePrompt, 'defaultIndex' | 'cancelIndex'>): GatePlan => ({
  kind: 'ask',
  prompt: { ...prompt, defaultIndex: 0, cancelIndex: prompt.buttons.length - 1 },
});

export function planDatabaseGate(ctx: GateContext): GatePlan {
  const { inspection } = ctx;
  const file = databaseFileOf(ctx.userDataDir);
  switch (inspection.kind) {
    case 'healthy':
      return { kind: 'proceed' };

    case 'absent': {
      // Primer arranque de verdad, o una 1.x que importar por el camino de
      // siempre: nada que perder, nada que preguntar.
      if (!ctx.usedBefore && !ctx.newestBackup) return { kind: 'proceed' };
      if (ctx.legacyPresent && !ctx.newestBackup) return { kind: 'proceed' };
      const what = inspection.detail === 'missing' ? 'is missing' : 'is empty';
      return ask({
        type: 'warning',
        message: 'Afterplay couldn’t find your library.',
        detail:
          `The library file ${file} ${what}, but Afterplay has been used on this PC before. ` +
          'Nothing has been changed yet.\n\n' +
          `${backupLine(ctx)}\n\n` +
          'Whatever you choose, anything left of the old file is kept next to it with ' +
          'today’s date, so nothing is deleted.',
        buttons: recoveryButtons(ctx),
      });
    }

    case 'damaged':
      return ask({
        type: 'error',
        message: 'Your Afterplay library file is damaged.',
        detail:
          `Afterplay can’t read ${file}. It has been left untouched.\n\n` +
          `${backupLine(ctx)}\n\n` +
          'If you use a backup or start again, the damaged file is kept next to it as ' +
          '“Afterplay2.db.damaged-” plus today’s date, so nothing is deleted.',
        buttons: recoveryButtons(ctx),
      });

    case 'busy':
      return ask({
        type: 'warning',
        message: 'Your Afterplay library is in use by another program.',
        detail:
          `Another program has ${file} open, for example a backup tool or a database viewer. ` +
          'Close it and try again. Nothing has been changed.',
        buttons: [{ label: 'Try again', action: 'retry' }, QUIT],
      });

    case 'denied':
      return ask(deniedPrompt(ctx.userDataDir));

    case 'newer': {
      const version =
        inspection.writtenBy && compareVersions(inspection.writtenBy, ctx.appVersion) > 0
          ? ` (${inspection.writtenBy})`
          : '';
      return ask({
        type: 'error',
        message: `This data was written by a newer Afterplay${version}. Update Afterplay to open it.`,
        detail:
          `Your library in ${ctx.userDataDir} has changes that this version ` +
          `(${ctx.appVersion}) doesn’t know, so it hasn’t been opened and nothing has been changed.`,
        buttons: [QUIT],
      });
    }
  }
}

/** Sin permiso de escritura (o lectura) en la carpeta de datos (RES-H10). */
export const deniedPrompt = (
  userDataDir: string,
  platform: string = process.platform,
): Omit<GatePrompt, 'defaultIndex' | 'cancelIndex'> => ({
  type: 'error',
  message: 'Afterplay can’t use its data folder.',
  detail: isLinuxPlatform(platform)
    ? `This PC denied access to ${userDataDir}. Check that your user account owns that folder ` +
      'and can read and write it, then open Afterplay again. Nothing has been changed.'
    : `Windows denied access to ${userDataDir}. Check that your Windows account can read and ` +
      'write that folder (its Properties › Security tab), then open Afterplay again. ' +
      'Nothing has been changed.',
  buttons: [QUIT],
});

/** Un fallo al abrir que la inspección no vio venir: frase, sin el error. */
export const openFailedPrompt = (
  userDataDir: string,
  newestBackup: GateContext['newestBackup'],
  platform: string = process.platform,
): Omit<GatePrompt, 'defaultIndex' | 'cancelIndex'> => ({
  type: 'error',
  message: 'Afterplay couldn’t open your library.',
  detail:
    `Nothing has been changed in ${databaseFileOf(userDataDir)}.\n\n` +
    (newestBackup
      ? `Your newest automatic backup is from ${backupDateText(newestBackup.date)}. ` +
        `Backups are in ${backupsFolderOf(userDataDir)}.`
      : `There are no automatic backups in ${backupsFolderOf(userDataDir)}.`) +
    (isLinuxPlatform(platform)
      ? '\n\nTry opening Afterplay again. If this keeps happening, restart this PC first.'
      : '\n\nTry opening Afterplay again. If this keeps happening, restart Windows first.'),
  buttons: [QUIT],
});
