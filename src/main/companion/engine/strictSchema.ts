// Los esquemas de las herramientas en la forma que admite el «strict tool use»
// de la API (structured outputs). Según su documentación, con `strict: true`
// NO se admiten restricciones de longitud ni numéricas (`minLength`,
// `maxLength`, `minimum`, `maximum`…) y los objetos llevan
// `additionalProperties: false`; las expresiones regulares sencillas sí, pero
// por prudencia también se quitan. Las opcionales se quedan FUERA de
// `required` (la sección «Schema complexity limits» lo admite: como mucho 24
// opcionales, 16 parámetros con `anyOf` o tipos en lista y 20 herramientas
// estrictas por petición, sumando todas). Antes eran obligatorias y admitían
// `null`, y una petición real con Claude Opus 5.5 lo rechazó con un 400: 22
// parámetros con uniones, más de 16. Zod vuelve a imponer todos los límites
// al ejecutar; `dropNulls` sigue quitando los null por si llegara alguno.

type Schema = Record<string, unknown>;

const DROPPED = new Set([
  '$schema',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'pattern',
  'format',
  'maxItems',
]);

const CONSTRAINT_WORDS: Record<string, (value: unknown) => string> = {
  minLength: (v) => `at least ${String(v)} characters`,
  maxLength: (v) => `at most ${String(v)} characters`,
  minimum: (v) => `minimum ${String(v)}`,
  maximum: (v) => `maximum ${String(v)}`,
  pattern: (v) => `pattern ${String(v)}`,
};

function convert(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(convert);
  if (typeof node !== 'object' || node === null) return node;
  const source = node as Schema;
  const out: Schema = {};
  const notes: string[] = [];
  for (const [key, value] of Object.entries(source)) {
    if (DROPPED.has(key)) {
      const word = CONSTRAINT_WORDS[key];
      if (word) notes.push(word(value));
      continue;
    }
    out[key] = key === 'properties' ? value : convert(value);
  }
  if (notes.length > 0) {
    const base = typeof out.description === 'string' ? `${out.description} ` : '';
    out.description = `${base}(${notes.join(', ')})`;
  }
  if (out.type === 'object' && typeof out.properties === 'object' && out.properties !== null) {
    const required = new Set(Array.isArray(source.required) ? (source.required as string[]) : []);
    const properties: Schema = {};
    for (const [name, child] of Object.entries(out.properties as Schema)) {
      properties[name] = convert(child);
    }
    out.properties = properties;
    out.required = Object.keys(properties).filter((name) => required.has(name));
    out.additionalProperties = false;
  }
  return out;
}

/** El esquema estricto de una herramienta, a partir del de `listCompanionTools`. */
export function toStrictSchema(schema: Schema): Schema & { type: 'object' } {
  return { ...(convert(schema) as Schema), type: 'object' };
}

/** Quita las claves a null del primer nivel (las opcionales que el modelo dejó vacías). */
export function dropNulls(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input;
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null));
}
