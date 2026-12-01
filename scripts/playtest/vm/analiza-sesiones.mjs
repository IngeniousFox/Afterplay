/* eslint-disable @typescript-eslint/explicit-function-return-type -- JavaScript sin tipos: herramienta suelta de la prueba */
// Pone lado a lado, por escenario, las sesiones que apuntó Afterplay y lo que
// dicen los registros de los juegos falsos (docs/prueba-a-fondo/README.md §5.1).
//
//   node analiza-sesiones.mjs <carpeta> <diario.json> [más diarios]
//
// En la carpeta tienen que estar `sesiones.json` y `juegos.log`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, ...diaries] = process.argv.slice(2);
const load = (name) =>
  readFileSync(join(dir, name), 'utf8').replace(new RegExp('^' + String.fromCharCode(0xfeff)), '');
const marks = diaries.flatMap((name) => JSON.parse(load(name)));
const sessions = JSON.parse(load('sesiones.json'));
const logs = load('juegos.log')
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => {
    const [file, rest] = line.split('|');
    const [time, what] = rest.split(' ');
    return {
      file: file.replace(/\.(log|alive)$/, ''),
      alive: /\.alive$/.test(file),
      at: Date.parse(time),
      what,
    };
  });
const short = (path) => path.split(/[\\/]/).slice(-2).join('/');
const seconds = (ms) => (ms / 1000).toFixed(1);

for (let i = 0; i < marks.length - 1; i += 1) {
  const mark = marks[i];
  if (i > 0 && marks[i - 1].case === mark.case && !/vez/.test(mark.what)) {
    console.log(`   · ${mark.what} +${seconds(mark.at - marks[i - 1].at)}`);
    continue;
  }
  const next = /vez/.test(mark.what)
    ? marks[i + 1]
    : (marks.slice(i + 1).find((other) => other.case !== mark.case) ?? marks.at(-1));
  console.log(`\n${mark.case} · ${mark.what}`);
  for (const session of sessions.filter(
    (row) => row.startedAt >= mark.at - 2000 && row.startedAt < next.at,
  )) {
    const end = session.endedAt ? `+${seconds(session.endedAt - mark.at)}` : 'ABIERTA';
    console.log(
      `   sesión ${short(session.exe)} · empieza +${seconds(session.startedAt - mark.at)} · acaba ${end} · dura ${session.durationSec} s · ${session.startedBy}/${session.closedBy}`,
    );
  }
  for (const line of logs.filter(
    (row) => !row.alive && row.at >= mark.at - 2000 && row.at < next.at,
  )) {
    console.log(`   juego  ${short(line.file)} ${line.what} +${seconds(line.at - mark.at)}`);
  }
}
