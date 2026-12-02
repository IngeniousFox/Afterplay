// QUÉ BLINDA (REC-H5): lo apuntado en el Plan desde la tarjeta de Talk (que
// abre el alta) tiene el mismo aviso con «Undo» que Ctrl K, y deshacer quita
// el juego solo si sigue siendo un planeado tal cual.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { offerPlanUndo } from '../quickPlan';

type Shown = { message: string; action?: { label: string; onClick: () => void } };

const fakeNotify = (shown: Shown[]): NonNullable<Parameters<typeof offerPlanUndo>[2]['notify']> =>
  Object.assign(
    (message: unknown, options?: unknown) => {
      shown.push({
        message: String(message),
        action: (options as { action?: Shown['action'] } | undefined)?.action,
      });
    },
    {
      error: (message: unknown) => {
        shown.push({ message: String(message) });
        return 0;
      },
    },
  ) as never;

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const planned = {
  planned: true,
  notes: null,
  iterations: [],
  stateHistory: [],
  spendHistory: [],
};

const depsFor = (
  game: unknown,
  shown: Shown[],
  deleted: string[],
): Parameters<typeof offerPlanUndo>[2] =>
  ({
    queryClient: { fetchQuery: async () => game },
    deleteGame: {
      mutateAsync: async (id: string) => {
        deleted.push(id);
      },
    },
    notify: fakeNotify(shown),
  }) as unknown as Parameters<typeof offerPlanUndo>[2];

describe('offerPlanUndo', () => {
  it('avisa con Undo y deshacer quita el juego recién apuntado (una vez)', async () => {
    const shown: Shown[] = [];
    const deleted: string[] = [];
    offerPlanUndo('g1' as never, 'Invented Lowtide', depsFor(planned, shown, deleted));
    assert.equal(shown[0]?.message, 'Invented Lowtide is on your Plan');
    assert.equal(shown[0]?.action?.label, 'Undo');
    shown[0]!.action!.onClick();
    shown[0]!.action!.onClick();
    await tick();
    await tick();
    assert.deepEqual(deleted, ['g1']);
    assert.equal(shown.at(-1)?.message, 'Invented Lowtide is off your Plan again.');
  });

  it('con algo puesto desde entonces, no lo quita y dice por qué', async () => {
    const shown: Shown[] = [];
    const deleted: string[] = [];
    offerPlanUndo('g2' as never, 'Hades', depsFor({ ...planned, notes: 'x' }, shown, deleted));
    shown[0]!.action!.onClick();
    await tick();
    await tick();
    assert.deepEqual(deleted, []);
    assert.equal(shown.at(-1)?.message, 'Hades stays on your Plan.');
  });
});
