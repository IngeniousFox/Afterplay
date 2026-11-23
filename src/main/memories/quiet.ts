import { createHash } from 'node:crypto';
import { quietSignature, type RecapWorld } from '../../shared/memory/recapFacts';

// Los meses tranquilos (J3): logros o compras sin capítulo narrable. Se
// guardan en la misma fila que tendría su recap de mes (scopeType 'month'),
// con payload `kind: 'quiet'`. En módulo propio porque status.ts (comparar) y
// generate.ts (sellar) lo necesitan y entre ellos ya hay dependencia.

export type QuietScope = { type: 'quiet'; year: number; month: number };

export const quietKeyOf = (scope: QuietScope): string =>
  `${scope.year}-${String(scope.month + 1).padStart(2, '0')}`;

export const quietHash = (world: RecapWorld, scope: QuietScope): string =>
  createHash('sha256')
    .update(quietSignature(scope.year, scope.month, world))
    .digest('hex');
