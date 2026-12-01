/* eslint-disable @typescript-eslint/explicit-function-return-type -- JavaScript sin tipos: corre con el Node suelto del kit */
// El ayudante de la prueba a fondo (docs/prueba-a-fondo/README.md §5.5).
//
// Corre DENTRO de la máquina virtual, en la sesión de escritorio de la cuenta
// de pruebas y sin elevar, y ejecuta lo que el anfitrión le pide por HTTP:
// lanzar un juego falso, abrir o cerrar Afterplay, traer o llevar un fichero.
// No sabe nada de Afterplay: solo ejecuta.
//
//   node ayudante.mjs [puerto] [fichero del testigo] [carpeta de la cola elevada]
//
// Cada petición lleva la cabecera `x-playtest-token` con el testigo que se
// generó al montar el kit. Sin dependencias: solo Node.
import { spawn, execFile } from 'node:child_process';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { hostname, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const VERSION = '1';
const port = Number(process.argv[2] ?? 8765);
const tokenFile = process.argv[3] ?? 'C:\\Playtest\\testigo.txt';
const elevatedQueue = process.argv[4] ?? 'C:\\Playtest\\elevado';
// En la máquina escucha en todas las interfaces (el anfitrión llega por la red
// de Hyper-V). Para probarlo en un PC de verdad, pásale 127.0.0.1.
const bind = process.argv[5] ?? '0.0.0.0';
const token = readFileSync(tokenFile, 'utf8').trim();
if (token.length < 24) throw new Error('el testigo es demasiado corto');

const readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const readJson = async (request) => {
  const body = await readBody(request);
  return body.length === 0 ? {} : JSON.parse(body.toString('utf8'));
};

const send = (response, status, value) => {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
  });
  response.end(body);
};

// Ejecuta y espera. `shell: true` pasa por cmd.exe (para `cd` y rutas relativas).
const run = ({ cmd, args = [], cwd, timeoutMs = 60_000, shell = false }) =>
  new Promise((resolve) => {
    const startedAt = new Date().toISOString();
    execFile(
      cmd,
      args,
      {
        cwd,
        timeout: timeoutMs,
        windowsHide: true,
        shell,
        maxBuffer: 32 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        resolve({
          code: error ? (typeof error.code === 'number' ? error.code : -1) : 0,
          timedOut: Boolean(error?.killed),
          error: error && typeof error.code !== 'number' ? String(error.message) : null,
          stdout,
          stderr,
          startedAt,
          endedAt: new Date().toISOString(),
        });
      },
    );
  });

// Lanza sin esperar, como quien hace doble clic: el proceso queda suelto en el
// escritorio. Con `stdoutFile`, su consola acaba en ese fichero (así se captura
// la salida de Afterplay, que no escribe registro propio).
const launch = ({ file, args = [], cwd, stdoutFile, shell = false }) => {
  let stdio = 'ignore';
  if (stdoutFile) {
    mkdirSync(dirname(stdoutFile), { recursive: true });
    const handle = openSync(stdoutFile, 'a');
    stdio = ['ignore', handle, handle];
  }
  const child = spawn(file, args, { cwd, detached: true, stdio, shell, windowsHide: false });
  child.unref();
  return new Promise((resolve) => {
    child.once('error', (error) => resolve({ pid: null, error: String(error.message) }));
    child.once('spawn', () => resolve({ pid: child.pid, launchedAt: new Date().toISOString() }));
  });
};

const tasklist = async (imageName) => {
  const result = await run({
    cmd: 'tasklist',
    args: ['/FI', `IMAGENAME eq ${imageName}`, '/FO', 'CSV', '/NH'],
  });
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.split('","').map((cell) => cell.replace(/^"|"$/g, '')))
    .filter((cells) => cells.length > 1 && /^\d+$/.test(cells[1]))
    .map((cells) => ({ name: cells[0], pid: Number(cells[1]) }));
};

// Lo que pide privilegios (reloj, cortafuegos) no lo hace el ayudante: deja un
// guion en la cola y espera a que la tarea elevada lo ejecute y deje su salida.
const elevated = async ({ script, timeoutMs = 60_000 }) => {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const queue = join(elevatedQueue, 'cola');
  mkdirSync(queue, { recursive: true });
  const outFile = join(elevatedQueue, 'hecho', `${id}.json`);
  writeFileSync(join(queue, `${id}.ps1.tmp`), script, 'utf8');
  // Renombrar es lo que la tarea vigila: nunca ve un guion a medio escribir.
  await run({ cmd: 'cmd', args: ['/c', 'ren', join(queue, `${id}.ps1.tmp`), `${id}.ps1`] });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (existsSync(outFile))
      return JSON.parse(readFileSync(outFile, 'utf8').replace(/^\uFEFF/, ''));
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return { code: -1, timedOut: true, stdout: '', stderr: 'la tarea elevada no contestó' };
};

const routes = {
  'GET /hola': async () => ({
    ayudante: VERSION,
    user: userInfo().username,
    host: hostname(),
    now: new Date().toISOString(),
    localTime: new Date().toString(),
    node: process.version,
    afterplay: await tasklist('Afterplay.exe'),
  }),
  'POST /ejecuta': async (request) => run(await readJson(request)),
  'POST /lanza': async (request) => launch(await readJson(request)),
  'POST /mata': async (request) => {
    const { pid, name } = await readJson(request);
    const target = pid ? ['/PID', String(pid)] : ['/IM', String(name)];
    return {
      ...(await run({ cmd: 'taskkill', args: [...target, '/F', '/T'] })),
      killedAt: new Date().toISOString(),
    };
  },
  'POST /procesos': async (request) => tasklist((await readJson(request)).name),
  'POST /elevado': async (request) => elevated(await readJson(request)),
  'GET /lista': async (_request, url) => {
    const path = url.searchParams.get('path');
    return readdirSync(path, { withFileTypes: true }).map((entry) => {
      const full = join(path, entry.name);
      const stats = entry.isFile() ? statSync(full) : null;
      return {
        name: entry.name,
        dir: entry.isDirectory(),
        size: stats?.size ?? null,
        modified: stats?.mtime.toISOString() ?? null,
      };
    });
  },
};

const server = createServer(async (request, response) => {
  try {
    if (request.headers['x-playtest-token'] !== token)
      return send(response, 401, { error: 'testigo' });
    const url = new URL(request.url, 'http://ayudante');
    const key = `${request.method} ${url.pathname}`;

    if (key === 'PUT /fichero') {
      const path = url.searchParams.get('path');
      mkdirSync(dirname(path), { recursive: true });
      await pipeline(request, createWriteStream(path));
      return send(response, 200, { path, size: statSync(path).size });
    }
    if (key === 'GET /fichero') {
      const path = url.searchParams.get('path');
      if (!existsSync(path)) return send(response, 404, { error: 'no existe', path });
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': statSync(path).size,
      });
      return void (await pipeline(createReadStream(path), response));
    }

    const handler = routes[key];
    if (!handler) return send(response, 404, { error: 'ruta desconocida', key });
    return send(response, 200, await handler(request, url));
  } catch (error) {
    return send(response, 500, { error: String(error?.message ?? error) });
  }
});

server.listen(port, bind, () => {
  console.log(`[ayudante] v${VERSION} escuchando en ${bind}:${port} como ${userInfo().username}`);
});
