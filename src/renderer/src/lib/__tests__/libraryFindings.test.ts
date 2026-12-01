import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { IterationDetail } from '../../../../shared/types';
import { spendAmountProblem } from '../../components/library/detail/spendChecks';
import { alreadyStatusTip, isStatusTarget } from '../../components/library/detail/statusScope';
import { isUntouched } from '../gameFilters';
import { driveRootWarning, linkedNotice, unreadableRootsProblem } from '../scanNotices';

// Los arreglos de la Library y del escaneo que son lógica pura: lo que dice
// cada aviso y a qué playthrough va un cambio de estado.

const iteration = (id: string, currentState: IterationDetail['currentState']): IterationDetail =>
  ({ id, currentState }) as unknown as IterationDetail;

describe('isStatusTarget (BIB-H6)', () => {
  const finished = iteration('pt1', 'completed');
  const current = iteration('pt2', 'started');

  it('el control de estado es del playthrough activo', () => {
    assert.equal(isStatusTarget([finished, current], current), true);
    assert.equal(isStatusTarget([finished, current], finished), false);
  });

  it('sin activo, del último', () => {
    const paused = iteration('pt2', 'on_hold');
    assert.equal(isStatusTarget([finished, paused], paused), true);
    assert.equal(isStatusTarget([finished, paused], finished), false);
  });

  it('con el #1 retomado, el #1 aunque el #2 sea el último', () => {
    const resumed = iteration('pt1', 'started');
    const paused = iteration('pt2', 'on_hold');
    assert.equal(isStatusTarget([resumed, paused], resumed), true);
    assert.equal(isStatusTarget([resumed, paused], paused), false);
  });
});
describe('alreadyStatusTip (BIB-H5)', () => {
  it('dice el estado, no la etiqueta del botón', () => {
    assert.equal(alreadyStatusTip('playing'), 'It’s already Playing — add a note to log it again.');
    assert.equal(alreadyStatusTip('on_hold'), 'It’s already On Hold — add a note to log it again.');
  });
});

describe('spendAmountProblem (BIB-H17, BIB-H18)', () => {
  it('vacío solo es problema al intentar guardar', () => {
    assert.equal(spendAmountProblem('', false), null);
    assert.equal(spendAmountProblem('', true), 'Enter the amount, like 19.99.');
  });

  it('nada por debajo del céntimo ni a cero', () => {
    assert.equal(spendAmountProblem('0.001', false), 'Use at most two decimals, like 19.99.');
    assert.equal(spendAmountProblem('0', true), 'The amount has to be more than 0.');
    assert.equal(spendAmountProblem('-5', true), 'The amount can’t be negative.');
  });

  it('un importe normal vale', () => {
    assert.equal(spendAmountProblem('12.5', true), null);
    assert.equal(spendAmountProblem('0.01', true), null);
  });
});

describe('isUntouched (BIB-H20)', () => {
  it('lo que la tarjeta escribe «0m» es lo que el filtro llama «Untouched»', () => {
    assert.equal(isUntouched(0), true);
    assert.equal(isUntouched(0.5 / 3600), true);
    // 14 s: la tarjeta dice «under 1m» y el filtro lo cuenta como jugado.
    assert.equal(isUntouched(14 / 3600), false);
  });
});

describe('scan notices (ESC-H3, ESC-H5, ESC-H6)', () => {
  it('dice qué juegos se han vinculado', () => {
    assert.equal(linkedNotice([]), null);
    assert.equal(
      linkedNotice(['Tidewatch']),
      'Linked Tidewatch to its folder on this PC. Play now launches it from there.',
    );
    assert.equal(
      linkedNotice(['A', 'B', 'C', 'D', 'E']),
      'Linked A, B, C and 2 more to their folders on this PC. Play now launches them from there.',
    );
  });

  it('dice qué raíz no se pudo leer', () => {
    assert.equal(unreadableRootsProblem([]), null);
    assert.equal(
      unreadableRootsProblem(['G:\\Biblioteca']),
      'G:\\Biblioteca couldn’t be read (is the drive connected?). What was found there before is kept.',
    );
  });

  it('avisa al añadir la raíz de un disco, no otra carpeta', () => {
    assert.equal(driveRootWarning(['C:\\Juegos']), null);
    assert.match(
      driveRootWarning(['C:\\']) ?? '',
      /^C:\\ is a whole drive\. Windows, Program Files/,
    );
  });
});
