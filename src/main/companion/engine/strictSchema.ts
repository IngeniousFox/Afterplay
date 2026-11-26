// Los esquemas de las herramientas en la forma que admite el «strict tool use»
// de la API (structured outputs). Según su documentación, con `strict: true`
// NO se admiten restricciones de longitud ni numéricas (`minLength`,
// `maxLength`, `minimum`, `maximum`…) y los objetos llevan
// `additionalProperties: false`; las expresiones regulares sencillas sí, pero
// por prudencia también se quitan. La página no dice si una propiedad puede
// faltar de `required`, así que aquí TODAS van en `required` y las opcionales
// admiten además `null`; quien ejecuta la herramienta quita los null antes de
// validar con zod (`dropNulls`), que vuelve a imponer todos los límites.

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
      const converted = convert(child) as Schema;
      properties[name] = required.has(name) ? converted : { anyOf: [converted, { type: 'null' }] };
    }
    out.properties = properties;
    out.required = Object.keys(properties);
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
