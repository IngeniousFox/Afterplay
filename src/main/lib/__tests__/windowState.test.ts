import assert from 'node:assert/strict';
import { before, beforeEach, describe, it, mock } from 'node:test';

// TRA-H6: la ventana cabe en el área útil con el escalado de Windows al 125,
// 150 y 200 %. Las pantallas son de mentira (el `screen` de Electron doblado).
//   npx tsx --test --experimental-test-module-mocks src/main/lib/__tests__/windowState.test.ts

type Area = { x: number; y: number; width: number; height: number };
let workArea: Area = { x: 0, y: 0, width: 1920, height: 1040 };
const config: Record<string, unknown> = { windowBounds: null, windowMaximized: false };

mock.module('electron', {
  namedExports: {
    screen: {
      getAllDisplays: () => [{ workArea }],
      getDisplayMatching: () => ({ workArea }),
      getPrimaryDisplay: () => ({ workArea }),
      on: () => undefined,
      off: () => undefined,
    },
  },
});
mock.module('../../config/store', {
  namedExports: {
    getConfigValue: (key: string) => config[key],
    setConfigValue: (key: string, value: unknown) => {
      config[key] = value;
    },
  },
});

let state: typeof import('../windowState');
before(async () => {
  state = await import('../windowState');
});
beforeEach(() => {
  config.windowBounds = null;
  config.windowMaximized = false;
});

// Una pantalla de 1920 × 1080 con la barra de tareas (40 px físicos) a cada escala.
const AT_125: Area = { x: 0, y: 0, width: 1536, height: 832 };
const AT_150: Area = { x: 0, y: 0, width: 1280, height: 693 };
const AT_200: Area = { x: 0, y: 0, width: 960, height: 520 };

describe('la ventana guardada cabe en el área útil', () => {
  it('125 %: la ventana de 1300 × 820 en y = 113 ya no sobresale por abajo', () => {
    workArea = AT_125;
    config.windowBounds = { x: 100, y: 113, width: 1300, height: 1030 };
    const options = state.getSavedWindowOptions();
    assert.ok((options.y ?? 0) + options.height <= AT_125.height);
    assert.ok((options.x ?? 0) + options.width <= AT_125.width);
  });

  it('150 %: no se pierden los botones de la derecha', () => {
    workArea = AT_150;
    config.windowBounds = { x: 300, y: 50, width: 1300, height: 820 };
    const options = state.getSavedWindowOptions();
    assert.equal(options.width, 1280);
    assert.equal(options.x, 0);
    assert.ok((options.y ?? 0) + options.height <= AT_150.height);
    assert.equal(options.minWidth, 1000);
    assert.equal(options.minHeight, 693, 'el mínimo de 700 baja al área útil');
  });

  it('200 %: el mínimo de 1000 × 700 baja al área útil y la ventana cabe entera', () => {
    workArea = AT_200;
    config.windowBounds = { x: 0, y: 0, width: 1300, height: 820 };
    const options = state.getSavedWindowOptions();
    assert.deepEqual(
      { w: options.width, h: options.height, mw: options.minWidth, mh: options.minHeight },
      { w: 960, h: 520, mw: 960, mh: 520 },
    );
  });

  it('sin tamaño guardado, el de serie también se recorta', () => {
    workArea = AT_200;
    const options = state.getSavedWindowOptions();
    assert.equal(options.width, 960);
    assert.equal(options.height, 520);
  });

  it('a 100 % no cambia nada de lo que ya cabía', () => {
    workArea = { x: 0, y: 0, width: 1920, height: 1040 };
    config.windowBounds = { x: 200, y: 100, width: 1300, height: 820 };
    const options = state.getSavedWindowOptions();
    assert.deepEqual(
      { x: options.x, y: options.y, w: options.width, h: options.height },
      { x: 200, y: 100, w: 1300, h: 820 },
    );
    assert.equal(options.minWidth, 1000);
    assert.equal(options.minHeight, 700);
  });

  it('fitBoundsToArea respeta una pantalla secundaria con origen negativo', () => {
    const area = { x: -1280, y: 0, width: 1280, height: 693 };
    assert.deepEqual(state.fitBoundsToArea({ x: -1000, y: 10, width: 1300, height: 820 }, area), {
      x: -1280,
      y: 0,
      width: 1280,
      height: 693,
    });
  });
});
