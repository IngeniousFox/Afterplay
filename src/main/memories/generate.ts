import Anthropic from '@anthropic-ai/sdk';
import { anthropicKeyFetch } from '../config/anthropicKeyFetch';
import type { Chapter, ChapterScope } from '../../shared/memory/chapters';
import type { RecapVoice } from '../../shared/memory/payload';
import {
  buildMonthFacts,
  buildQuietFacts,
  buildYearFacts,
  renderFactSheet,
} from '../../shared/memory/recapFacts';
import { getConfigValue } from '../config/store';
import { appCtx } from '../db/v2/appDb';
import { insertMemory } from '../db/v2/queries/loop';
import { chapterHash } from './hash';
import {
  MONTH_SCHEMA,
  QUIET_SCHEMA,
  QUIET_SYSTEM_PROMPT,
  YEAR_SCHEMA,
  monthSystemPrompt,
  yearSystemPrompt,
} from './prompt';
import { quietHash, quietKeyOf, type QuietScope } from './quiet';
import type { FactsSnapshot } from './status';
import { recordRecapUsage, type RecapCallKind } from './usage';
import { parseMonthResponse, parseQuietResponse, parseYearResponse } from './validate';

// La llamada al modelo: los hechos de un periodo cerrado → su recap. Una por
// mes y otra por año en régimen normal (~13 al año, céntimos) — el resultado
// se guarda en la DB (sincroniza por Turso) y se lee de ahí para siempre.
//
// Sonnet 5.5 y sin herramientas. La lección de costes de las curiosidades
// sigue cocinada — sin búsqueda web (no hay nada que buscar, los hechos
// vienen ya calculados) y prompt pequeño — y eso es justo lo que hace a
// Sonnet asequible AQUÍ: lo que arruinó las curiosidades fue la búsqueda
// metiendo decenas de miles de tokens por juego, no la tarifa del modelo.
// Con el prompt v6 (~3k de entrada y ~2k de salida con el pensamiento) el
// recap de mes sale a ~3 céntimos y el de año a ~4 (ver usage.ts). Se cambió desde Haiku porque Haiku
// fallaba en fidelidad: derivaba ordinales mal y corría fechas un día.
//
// OJO al contrato de la API de Sonnet 5.5 (distinto del de Haiku 4.5):
//   · `temperature` no-default devuelve 400 — se omite y se gobierna con el
//     prompt (las reglas de exactitud del system prompt).
//   · El thinking va ACTIVADO por defecto (adaptativo) y en Sonnet 5.5 ya no
//     se puede apagar con `disabled` (400). Se deja adaptativo y se gobierna
//     con el esfuerzo, que es justo lo que ya se hacía.
//   · Forzar una herramienta (`tool_choice` any/tool) devuelve 400. Aquí no
//     hay herramientas, pero quien las añada tiene que saberlo.
//   · La respuesta puede empezar por bloques `thinking` vacíos: se lee por
//     tipo de bloque, nunca por posición.
//
// Sonnet 5.5 desde noviembre de 2026 (antes Sonnet 5): misma familia, mismo
// precio y mismo tokenizador, así que ni el coste ni el tamaño del prompt
// cambian. Lo que sí cambia es que los niveles de esfuerzo están
// RECALIBRADOS: 'medium' aquí no piensa lo mismo que 'medium' en Sonnet 5.
export const MODEL = 'claude-sonnet-5-5';

// Modelos de la misma familia cuyos recaps se siguen dando por buenos.
//
// status.ts marca como desactualizado un recap escrito con OTRO modelo, y
// tiene sentido cuando el cambio es de familia (Haiku -> Sonnet cambió la
// fidelidad, que era el motivo del cambio). Subir de versión dentro de la
// misma familia no es eso: el prompt es el mismo y la prosa ya escrita sigue
// siendo correcta. Sin esta lista, el cambio a Sonnet 5.5 habría marcado de
// golpe TODOS los recaps existentes como desactualizados — más de cien
// regeneraciones de pago ofrecidas para reescribir textos que ya se han
// leído. Los recaps nuevos se escriben siempre con MODEL.
export const CURRENT_FAMILY_MODELS: readonly string[] = [MODEL, 'claude-sonnet-5'];

// Con hueco para el thinking adaptativo (comparte tope con la respuesta): de
// 'medium' en adelante Sonnet 5.5 piensa un poco antes de casi cualquier
// respuesta. Es un tope, no un gasto: solo se paga lo generado.
const MAX_TOKENS = 8_192;

// Versionado del prompt (§3.4). No es solo trazabilidad: un recap escrito
// con una versión anterior cuenta como desactualizado en Ajustes (status.ts)
// — la prosa se escribiría distinta hoy, y regenerarla sigue siendo decisión
// manual, como todo lo que cuesta dinero.
//
// v2 (2026-07-31): registrar juegos del pasado sin sesiones trackeadas es lo
// NORMAL en esta app, y la v1 lo trataba como noticia — titulares tipo "Two
// finishes, no playtime". Ahora el prompt lo explica de serie, no se le
// enseñan ceros al modelo, y las horas manuales van nombradas como "logged
// by hand" en vez de desaparecer.
//
// v3 (2026-07-31): Haiku derivaba ordinales por su cuenta sobre listas
// largas y fallaba — llamó "your last 2025 finish" a un juego de noviembre
// con tres finales de diciembre delante. La regla del diseño es que la IA
// nunca deriva, solo redacta: ahora el "último final del periodo" va YA
// CALCULADO y etiquetado en los hechos, y el prompt prohíbe inventarse
// primeros/últimos/rachas sin etiqueta. (En esta misma tanda el modelo pasó
// de Haiku a Sonnet 5 — ver MODEL; el cambio de FAMILIA de modelo también
// cuenta como desactualización, ver status.ts y CURRENT_FAMILY_MODELS.)
//
// v4 (2026-07-31): con Sonnet 5 a effort 'low', el mismo año de 19 finales
// volvió a fallar — esta vez CONTANDO la lista mal ("eighteen" en vez de
// 19). El total ahora también va precalculado (§ "Total finishes"), y el
// esfuerzo sube a 'medium' (ver la llamada más abajo).
//
// v5 (2026-08-03): los LOGROS entran al guion (LOGROS-IDEAS.md §2.3), y con
// ellos el color narrativo que faltaba: hasta ahora el recap no tenía ni un
// hecho verificado sobre qué pasa DENTRO de los juegos — solo cifras — y no
// podía decir "pasaste el mes escalando la montaña" sin inventar. El nombre
// y la descripción de un logro desbloqueado son exactamente ese hecho. Van
// CURADOS en código (totales precalculados + un puñado de citables, jamás la
// lista entera — las lecciones v3/v4 sobre listas largas), y las dos mejoras
// entran JUNTAS en una sola versión a propósito: una tanda de regeneración,
// no dos.
//
// v6 (2026-11-23): el Journey rehecho (cada mes, una página). El recap pasa a
// recibir HECHOS CON ID calculados en código (shared/memory/recapFacts.ts):
// premisa, géneros y etiquetas, salida y saga de cada juego destacado, horas
// frente a HLTB, compras, logros agrupados por juego y el contexto del
// periodo (frente al mes anterior, al mismo mes del año anterior, puesto en
// el año, primer final del año…) ya etiquetado. Devuelve titular,
// subtítulo, 2-3 párrafos, viñetas por juego, un momento citado por id, tres
// cifras que pinta la app, cierre y mood; el año, actos y premios elegidos
// por la app. La validación es la del ADN (validate.ts): ids existentes,
// números presentes, piezas que caen solas. Los recaps v5 NO pasan a
// obsoletos por esto: status.ts los cuenta como «se pueden reescribir».
export const PROMPT_VERSION = 6;

// Haiku para los meses tranquilos (J3): una o dos frases sobre un puñado de
// logros o una compra no necesitan Sonnet. Mismo contrato que
// curiosities/generate.ts (sin temperature, piensa por defecto, effort 'low').
export const QUIET_MODEL = 'claude-haiku-5-5';
const QUIET_MAX_TOKENS = 2_048;

// Mismo truco de cliente reutilizado que curiosities/generate.ts: el backfill
// encadena decenas de llamadas y renegociar TLS en cada una es tirar tiempo.
let cachedClient: { apiKey: string; client: Anthropic } | null = null;

const getClient = (apiKey: string): Anthropic => {
  if (cachedClient?.apiKey !== apiKey) {
    cachedClient = { apiKey, client: new Anthropic({ apiKey, fetch: anthropicKeyFetch }) };
  }
  return cachedClient.client;
};

// "June 2026" para meses, "2026" para años — como se lee en el prompt y en las
// etiquetas de progreso. Acepta también los meses tranquilos de la cola.
export const scopeLabel = (scope: ChapterScope | QuietScope): string =>
  scope.type === 'year'
    ? String(scope.year)
    : new Date(scope.year, scope.month, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });

const currentVoice = (): RecapVoice => {
  try {
    return getConfigValue('recapVoice');
  } catch {
    return 'friend';
  }
};

type ModelCall = {
  kind: RecapCallKind;
  model: string;
  system: string;
  user: string;
  schema: Record<string, unknown>;
  effort: 'low' | 'medium';
  maxTokens: number;
};

type ModelResult = { text: string; stopReason: string | null };

// Una llamada con salida estructurada (json_schema) y, si la API rechaza ESE
// formato (400), la misma petición en texto plano: la validación de después
// es idéntica en los dos caminos, así que el resultado vale igual.
//
// El system prompt va con cache_control: un backfill encadena decenas de
// recaps con el MISMO system (misma voz), y a partir del segundo la parte
// fija se lee de la caché a una fracción del precio. Si no llega al mínimo
// cacheable del modelo, simplemente no se cachea (sin error).
const callModel = async (apiKey: string, call: ModelCall): Promise<ModelResult> => {
  const client = getClient(apiKey);
  const base = {
    model: call.model,
    max_tokens: call.maxTokens,
    thinking: { type: 'adaptive' as const },
    system: [
      { type: 'text' as const, text: call.system, cache_control: { type: 'ephemeral' as const } },
    ],
    messages: [{ role: 'user' as const, content: call.user }],
  };
  let response: Anthropic.Message;
  try {
    response = await client.messages.create({
      ...base,
      output_config: {
        effort: call.effort,
        format: { type: 'json_schema', schema: call.schema },
      },
    });
  } catch (error) {
    if (!(error instanceof Anthropic.BadRequestError)) throw error;
    console.warn('[memories] la API rechazo la salida estructurada, se repite en texto plano');
    response = await client.messages.create({ ...base, output_config: { effort: call.effort } });
  }
  recordRecapUsage(call.kind, response.usage);
  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  return { text, stopReason: response.stop_reason };
};

// Genera y guarda el recap v6 de UN capítulo (mes o año). Lanza si algo
// impidió generar (sin clave, red, respuesta rota): el periodo queda
// pendiente y otra pasada lo recoge — solo un payload real lo marca contado.
//
// Devuelve si se escribió fila: true = hay recap guardado, false = el modelo
// rechazó y no hay nada que leer. Quien llama NO puede dar por hecho que
// "sin excepción" significa "hay recap" — anunciarlo era el toast mentiroso
// de "Your June story is ready" hacia un mes sin panel (ver el rechazo abajo).
export const generateMemoryForChapter = async (
  chapter: Chapter,
  snapshot: FactsSnapshot,
): Promise<boolean> => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('Anthropic API key not configured');

  const voice = currentVoice();
  const isYear = chapter.month === null;
  const sheet = isYear
    ? buildYearFacts(chapter, snapshot.world, snapshot.metrics)
    : buildMonthFacts(chapter, snapshot.world, snapshot.metrics);

  // Sin `temperature`: Sonnet 5.5 rechaza valores no-default (400). Esfuerzo
  // 'medium' por las lecciones v3/v4 (contar y ordenar bien es verificación).
  const result = await callModel(apiKey, {
    kind: isYear ? 'year' : 'month',
    model: MODEL,
    system: isYear ? yearSystemPrompt(voice) : monthSystemPrompt(voice),
    user: renderFactSheet(sheet),
    schema: isYear ? YEAR_SCHEMA : MONTH_SCHEMA,
    effort: 'medium',
    maxTokens: MAX_TOKENS,
  });

  // El modelo se niega a generar (rarísimo con un recap de tu propio
  // historial). NO es un error de parseo: se sale limpio y se devuelve false
  // para que la cola no anuncie un recap que no existe.
  if (result.stopReason === 'refusal') {
    console.warn('[memories] el modelo rechazo generar el recap, se omite este periodo');
    return false;
  }
  if (result.stopReason === 'max_tokens') {
    throw new Error('respuesta truncada por max_tokens');
  }

  const payload = isYear
    ? parseYearResponse(result.text, sheet, voice)
    : parseMonthResponse(result.text, sheet, voice);
  if (payload === null) {
    throw new Error('no se pudo interpretar la respuesta del modelo como payload de recap');
  }

  insertMemory(appCtx(), {
    scopeType: chapter.scopeType,
    scopeKey: chapter.scopeKey,
    payload,
    sourceHash: chapterHash(chapter),
    model: MODEL,
    promptVersion: PROMPT_VERSION,
  });
  return true;
};

// El mini resumen de un mes tranquilo (J3), con Haiku. Mismo contrato de
// retorno que generateMemoryForChapter.
export const generateQuietMemory = async (
  scope: QuietScope,
  snapshot: FactsSnapshot,
): Promise<boolean> => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('Anthropic API key not configured');
  const sheet = buildQuietFacts(scope.year, scope.month, snapshot.world);
  if (sheet.sections.length === 0) return false;

  const result = await callModel(apiKey, {
    kind: 'quiet',
    model: QUIET_MODEL,
    system: QUIET_SYSTEM_PROMPT,
    user: renderFactSheet(sheet),
    schema: QUIET_SCHEMA,
    effort: 'low',
    maxTokens: QUIET_MAX_TOKENS,
  });
  if (result.stopReason === 'refusal') return false;
  if (result.stopReason === 'max_tokens') throw new Error('respuesta truncada por max_tokens');
  const payload = parseQuietResponse(result.text, sheet);
  if (payload === null) {
    throw new Error('no se pudo interpretar la respuesta del modelo como mes tranquilo');
  }
  insertMemory(appCtx(), {
    scopeType: 'month',
    scopeKey: quietKeyOf(scope),
    payload,
    sourceHash: quietHash(snapshot.world, scope),
    model: QUIET_MODEL,
    promptVersion: PROMPT_VERSION,
  });
  return true;
};
