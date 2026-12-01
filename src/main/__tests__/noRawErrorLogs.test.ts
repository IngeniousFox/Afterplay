import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

// NINGÚN ERROR CRUDO A LA CONSOLA DEL MAIN (ARM-H1).
//
// Un error de un cliente de red (Steam, RetroAchievements, IGDB/Twitch,
// SteamGridDB, Anthropic, S3/R2, el hub, el actualizador) lleva dentro la
// petición, y en ella la clave. `console.warn('…', error)` lo volcaba entero.
// El camino es `describeError(error)` (lib/safeLog.ts). Este test recorre el
// código del proceso principal y falla si una llamada a `console.*` recibe
// tal cual un valor con nombre de error (`error`, `err`, `e`, `caught`,
// `cause`, `reason`, `result.error`…). Mira el árbol sintáctico, no el texto:
// un error citado en un mensaje o pasado por `describeError(…)` no cuenta.
//
// La consola del main además tapa cualquier argumento (installSafeConsole),
// pero eso es la red de debajo: el código tiene que ir por el camino seguro.

const ROOT = process.cwd();
const MAIN = join(ROOT, 'src', 'main');
const ERROR_NAME = /^(e|err|error|errors|caught|cause|reason|lastError|failure|ex|exception)$/;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

const isRawError = (node: ts.Expression): boolean => {
  if (ts.isIdentifier(node)) return ERROR_NAME.test(node.text);
  if (ts.isPropertyAccessExpression(node)) return ERROR_NAME.test(node.name.text);
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) {
    return isRawError(node.expression);
  }
  return false;
};

/** Las llamadas `console.x(…, <error crudo>)` de un texto, como `línea: argumento`. */
export const findRawErrorLogs = (fileName: string, text: string): string[] => {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'console'
    ) {
      for (const argument of node.arguments) {
        if (!isRawError(argument)) continue;
        const line = source.getLineAndCharacterOfPosition(argument.getStart(source)).line + 1;
        found.push(`${line}: ${argument.getText(source)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

describe('el main no pasa errores crudos a console.* (ARM-H1)', () => {
  it('ninguna llamada a console.* recibe un error sin describir', () => {
    const offenders = sourceFiles(MAIN).flatMap((file) =>
      findRawErrorLogs(file, readFileSync(file, 'utf8')).map(
        (hit) => `${relative(ROOT, file).split(sep).join('/')}:${hit}`,
      ),
    );
    assert.deepEqual(offenders, [], 'usa describeError(error) de src/main/lib/safeLog.ts');
  });

  it('el recorrido encuentra el código del main (si no, no vería nada)', () => {
    assert.ok(sourceFiles(MAIN).length > 100);
  });
});

describe('qué cuenta como error crudo', () => {
  const hits = (code: string): string[] => findRawErrorLogs('x.ts', code);

  it('detecta el error suelto, su propiedad y el de varias líneas', () => {
    assert.equal(hits("console.error('[steam] fallo:', error);").length, 1);
    assert.equal(hits("console.warn('x', result.error);").length, 1);
    assert.equal(hits("console.warn(\n  'x',\n  caught,\n);").length, 1);
    assert.equal(hits('console.log(e)').length, 1);
    assert.equal(hits("console.warn('x', error as Error)").length, 1);
  });

  it('deja pasar el camino seguro y los textos', () => {
    assert.deepEqual(hits("console.error('x', describeError(error));"), []);
    assert.deepEqual(hits('console.warn(`[x] ${error.message}`);'), []);
    assert.deepEqual(hits("console.log('[x] hecho', count);"), []);
    assert.deepEqual(hits("logger.warn('x', error);"), []);
  });
});
