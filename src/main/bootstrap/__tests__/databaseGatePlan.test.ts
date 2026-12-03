import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  backupDateText,
  deniedPrompt,
  openFailedPrompt,
  planDatabaseGate,
  type GateContext,
  type GatePrompt,
} from '../databaseGatePlan';

// Qué se dice y qué se ofrece en cada estado de la base al arrancar (RES-H2,
// RES-H4, RES-H5, RES-H10). Fechas construidas en hora local, como el nombre
// de las copias: no dependen de la hora a la que corre el test.
//   npx tsx --test src/main/bootstrap/__tests__/databaseGatePlan.test.ts

const DIR = join('C:', 'Users', 'prueba', 'AppData', 'Roaming', 'Afterplay');
const BACKUP = {
  path: join(DIR, 'backups', 'Afterplay2-2026-11-30_21-05.db'),
  date: new Date(2026, 10, 30, 21, 5),
};

const ctx = (over: Partial<GateContext>): GateContext => ({
  inspection: { kind: 'healthy' },
  userDataDir: DIR,
  newestBackup: BACKUP,
  usedBefore: true,
  legacyPresent: false,
  appVersion: '2.0.0',
  ...over,
});

const prompt = (context: GateContext): GatePrompt => {
  const plan = planDatabaseGate(context);
  assert.equal(plan.kind, 'ask');
  return (plan as { prompt: GatePrompt }).prompt;
};

const labels = (p: GatePrompt): string[] => p.buttons.map((button) => button.label);

const NO_JARGON = /SQL|select |sqlite|malformed|Failed query|Error:|EPERM|errno/i;

describe('la puerta de la base', () => {
  it('una base buena sigue sin preguntar', () => {
    assert.deepEqual(planDatabaseGate(ctx({})), { kind: 'proceed' });
  });

  it('primer arranque de verdad (sin config ni copias): empieza vacía sin preguntar', () => {
    assert.deepEqual(
      planDatabaseGate(
        ctx({
          inspection: { kind: 'absent', detail: 'missing' },
          usedBefore: false,
          newestBackup: null,
        }),
      ),
      { kind: 'proceed' },
    );
  });

  it('sin base pero con copias: pregunta, nombra la fecha y ofrece copia, vacía o salir (RES-H5)', () => {
    const p = prompt(ctx({ inspection: { kind: 'absent', detail: 'missing' } }));
    assert.equal(p.message, 'Afterplay couldn’t find your library.');
    assert.match(p.detail, /is missing/);
    assert.match(p.detail, /Nothing has been changed yet/);
    assert.ok(p.detail.includes(backupDateText(BACKUP.date)));
    assert.ok(p.detail.includes(join(DIR, 'backups')));
    assert.deepEqual(labels(p), [
      'Use the backup from November 30, 2026 at 21:05',
      'Start with an empty library',
      'Quit',
    ]);
    assert.equal(p.defaultIndex, 0);
    assert.equal(p.cancelIndex, 2, 'Esc o cerrar = Quit');
  });

  it('una base de 0 bytes con copias también pregunta (RES-H5)', () => {
    const p = prompt(ctx({ inspection: { kind: 'absent', detail: 'empty' } }));
    assert.match(p.detail, /is empty/);
  });

  it('sin base y sin copias, pero usada antes: pregunta igual, sin ofrecer copia', () => {
    const p = prompt(
      ctx({ inspection: { kind: 'absent', detail: 'missing' }, newestBackup: null }),
    );
    assert.deepEqual(labels(p), ['Start with an empty library', 'Quit']);
    assert.match(p.detail, /There are no automatic backups in/);
  });

  it('dañada: dice que no se ha tocado, dónde están las copias y la fecha, sin SQL (RES-H2)', () => {
    const p = prompt(
      ctx({
        inspection: {
          kind: 'damaged',
          reason: 'Failed query: select max("syncUpdated") from "games"',
        },
      }),
    );
    assert.equal(p.message, 'Your Afterplay library file is damaged.');
    assert.match(p.detail, /It has been left untouched/);
    assert.ok(p.detail.includes(join(DIR, 'Afterplay2.db')));
    assert.ok(p.detail.includes(backupDateText(BACKUP.date)));
    assert.doesNotMatch(`${p.message}\n${p.detail}`, NO_JARGON);
    assert.deepEqual(labels(p), [
      'Use the backup from November 30, 2026 at 21:05',
      'Start with an empty library',
      'Quit',
    ]);
  });

  it('con una 1.x al lado, «empezar» es volver a importarla', () => {
    const p = prompt(ctx({ inspection: { kind: 'damaged', reason: 'x' }, legacyPresent: true }));
    assert.equal(labels(p)[1], 'Import from Afterplay 1.x again');
  });

  it('de una versión más nueva: la frase pedida, solo Quit (RES-H4)', () => {
    const p = prompt(
      ctx({
        inspection: { kind: 'newer', unknownMigrations: ['20290101000000_x'], writtenBy: '2.3.1' },
      }),
    );
    assert.equal(
      p.message,
      'This data was written by a newer Afterplay (2.3.1). Update Afterplay to open it.',
    );
    assert.match(p.detail, /nothing has been changed/);
    assert.deepEqual(labels(p), ['Quit']);
  });

  it('una versión apuntada que no es más nueva no se nombra', () => {
    const p = prompt(
      ctx({
        inspection: { kind: 'newer', unknownMigrations: ['1900000000000'], writtenBy: '2.0.0' },
      }),
    );
    assert.equal(
      p.message,
      'This data was written by a newer Afterplay. Update Afterplay to open it.',
    );
  });

  it('bloqueada por otro programa: Try again o Quit, en inglés', () => {
    const p = prompt(ctx({ inspection: { kind: 'busy', reason: 'database is locked' } }));
    assert.deepEqual(labels(p), ['Try again', 'Quit']);
    assert.doesNotMatch(p.detail, /database is locked/);
  });

  it('sin permisos: dice dónde, solo Quit (RES-H10)', () => {
    const p = prompt(ctx({ inspection: { kind: 'denied', reason: 'EPERM' } }));
    assert.ok(p.detail.includes(DIR));
    assert.deepEqual(labels(p), ['Quit']);
    assert.deepEqual(deniedPrompt(DIR).buttons, p.buttons);
  });

  it('Windows is named only on Windows (Linux port)', () => {
    assert.match(deniedPrompt(DIR, 'win32').detail, /^Windows denied access to .*Security tab/);
    assert.match(openFailedPrompt(DIR, BACKUP, 'win32').detail, /restart Windows first\.$/);
    const denied = deniedPrompt(DIR, 'linux').detail;
    assert.ok(denied.startsWith(`This PC denied access to ${DIR}.`));
    assert.doesNotMatch(denied, /Windows|Security tab/);
    const failed = openFailedPrompt(DIR, BACKUP, 'linux').detail;
    assert.match(failed, /restart this PC first\.$/);
    assert.doesNotMatch(failed, /Windows/);
  });

  it('el fallo inesperado al abrir: una frase, la fecha de la copia y sin el error', () => {
    const p = openFailedPrompt(DIR, BACKUP);
    assert.equal(p.message, 'Afterplay couldn’t open your library.');
    assert.ok(p.detail.includes(backupDateText(BACKUP.date)));
    assert.doesNotMatch(p.detail, NO_JARGON);
  });
});
