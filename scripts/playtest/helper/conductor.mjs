/* eslint-disable @typescript-eslint/explicit-function-return-type -- JavaScript sin tipos: corre con el Node suelto del kit */
// El conductor de la prueba a fondo (docs/prueba-a-fondo/README.md §5.7).
//
// Corre DENTRO de la máquina. Se engancha a la ventana de Afterplay ya abierta
// (arrancada con --remote-debugging-port) y ejecuta una lista de pasos, buscando
// los controles como una persona: por su papel y su nombre, o por su texto.
//
//   node conductor.mjs <pasos.json> <carpeta de salida> [puerto]
//
// Pasos (uno por objeto):
//   { "do": "goto", "hash": "#/games" }
//   { "do": "click", "role": "button", "name": "Add game" }      nombre exacto o /regex/i
//   { "do": "click", "text": "Lantern Hollow" }
//   { "do": "fill", "role": "textbox", "name": "…", "value": "…" }   o { "placeholder": "…" }
//   { "do": "type", "text": "…" }      teclea en lo que tenga el foco
//   { "do": "press", "keys": "Control+K" }
//   { "do": "wait", "ms": 500 }  |  { "do": "wait", "text": "…", "timeout": 8000 }  |  { "do": "wait", "gone": "…" }
//   { "do": "shot", "name": "01-inicio" }
//   { "do": "text", "name": "inicio" }          guarda el texto visible
//   { "do": "tree", "name": "inicio" }          guarda el árbol de accesibilidad
//   { "do": "count", "role": "…", "name": "…", "as": "filas" }
//   { "do": "eval", "js": "location.hash", "as": "ruta" }
// Cualquier paso admite "optional": true para no parar si falla.
//
// Deja en la carpeta: las capturas, los textos, `resultado.json` (cada paso con su
// hora y su resultado), `consola.json` (errores y avisos de la ventana) y
// `red.json` (peticiones fallidas).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [stepsFile, outDir, port = '9222'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const steps = JSON.parse(
  readFileSync(stepsFile, 'utf8').replace(new RegExp('^' + String.fromCharCode(0xfeff)), ''),
);

const asName = (value) => {
  const regex = typeof value === 'string' ? /^\/(.*)\/([a-z]*)$/.exec(value) : null;
  return regex ? new RegExp(regex[1], regex[2]) : value;
};

const locate = (page, step) => {
  let locator;
  if (step.role)
    locator = page.getByRole(
      step.role,
      step.name === undefined ? {} : { name: asName(step.name), exact: step.exact ?? false },
    );
  else if (step.placeholder) locator = page.getByPlaceholder(asName(step.placeholder));
  else if (step.label) locator = page.getByLabel(asName(step.label));
  else if (step.text) locator = page.getByText(asName(step.text), { exact: step.exact ?? false });
  else if (step.selector) locator = page.locator(step.selector);
  else throw new Error('el paso no dice qué buscar');
  return step.nth === undefined ? locator.first() : locator.nth(step.nth);
};

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const pages = browser.contexts().flatMap((context) => context.pages());
const page =
  pages.find(
    (candidate) =>
      !candidate.url().startsWith('devtools://') && !/overlay|splash/i.test(candidate.url()),
  ) ?? pages[0];
if (!page) throw new Error('no hay ninguna ventana de Afterplay a la que engancharse');
page.setDefaultTimeout(8000);

const consoleLog = [];
const network = [];
page.on('console', (message) => {
  if (['error', 'warning'].includes(message.type()))
    consoleLog.push({
      at: new Date().toISOString(),
      type: message.type(),
      text: message.text().slice(0, 2000),
    });
});
page.on('pageerror', (error) =>
  consoleLog.push({
    at: new Date().toISOString(),
    type: 'pageerror',
    text: String(error.stack ?? error).slice(0, 2000),
  }),
);
page.on('requestfailed', (request) =>
  network.push({
    at: new Date().toISOString(),
    url: request.url().slice(0, 300),
    failure: request.failure()?.errorText,
  }),
);
page.on('response', (response) => {
  if (response.status() >= 400)
    network.push({
      at: new Date().toISOString(),
      url: response.url().slice(0, 300),
      status: response.status(),
    });
});

const results = [];
const values = {};
let failed = false;
for (const [index, step] of steps.entries()) {
  const record = { n: index + 1, step, at: new Date().toISOString() };
  try {
    switch (step.do) {
      case 'goto':
        await page.evaluate((hash) => {
          location.hash = hash;
        }, step.hash);
        await page.waitForTimeout(step.ms ?? 600);
        break;
      case 'click':
        await locate(page, step).click({
          button: step.button ?? 'left',
          clickCount: step.clicks ?? 1,
        });
        break;
      case 'hover':
        await locate(page, step).hover();
        break;
      case 'fill':
        await locate(page, step).fill(step.value);
        break;
      case 'type':
        await page.keyboard.type(step.text, { delay: step.delay ?? 20 });
        break;
      case 'press':
        await page.keyboard.press(step.keys);
        break;
      case 'wait':
        if (step.text)
          await page
            .getByText(asName(step.text))
            .first()
            .waitFor({ state: 'visible', timeout: step.timeout ?? 8000 });
        else if (step.gone)
          await page
            .getByText(asName(step.gone))
            .first()
            .waitFor({ state: 'hidden', timeout: step.timeout ?? 8000 });
        else await page.waitForTimeout(step.ms ?? 500);
        break;
      case 'shot':
        await page.screenshot({ path: join(outDir, `${step.name}.png`) });
        break;
      case 'text':
        writeFileSync(
          join(outDir, `${step.name}.txt`),
          await page.evaluate(() => document.body.innerText),
          'utf8',
        );
        break;
      case 'tree':
        writeFileSync(
          join(outDir, `${step.name}.aria.txt`),
          await page.locator('body').ariaSnapshot(),
          'utf8',
        );
        break;
      case 'count':
        values[step.as] = await (
          step.role
            ? page.getByRole(step.role, step.name === undefined ? {} : { name: asName(step.name) })
            : page.locator(step.selector)
        ).count();
        record.value = values[step.as];
        break;
      case 'eval':
        values[step.as ?? `eval${index + 1}`] = await page.evaluate(step.js);
        record.value = values[step.as ?? `eval${index + 1}`];
        break;
      default:
        throw new Error(`paso desconocido: ${step.do}`);
    }
    record.ok = true;
  } catch (error) {
    record.ok = false;
    record.error = String(error.message ?? error)
      .split('\n')
      .slice(0, 4)
      .join(' | ');
    if (!step.optional) {
      failed = true;
      await page.screenshot({ path: join(outDir, `fallo-paso-${index + 1}.png`) }).catch(() => {});
    }
  }
  record.ms = Date.now() - Date.parse(record.at);
  results.push(record);
  if (failed) break;
}

writeFileSync(
  join(outDir, 'resultado.json'),
  JSON.stringify({ ok: !failed, url: page.url(), values, results }, null, 1),
  'utf8',
);
writeFileSync(join(outDir, 'consola.json'), JSON.stringify(consoleLog, null, 1), 'utf8');
writeFileSync(join(outDir, 'red.json'), JSON.stringify(network, null, 1), 'utf8');
await browser.close();
console.log(
  JSON.stringify({
    ok: !failed,
    steps: results.length,
    of: steps.length,
    consoleErrors: consoleLog.length,
    failedRequests: network.length,
    values,
  }),
);
process.exit(failed ? 1 : 0);
