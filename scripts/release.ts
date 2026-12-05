import axios from 'axios';
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Publica una release de Afterplay en GitHub con changelog automático — sin
// esto, electron-builder sube los artefactos pero deja la release como
// BORRADOR y sin notas (su comportamiento por defecto). Este script hace
// las tres cosas que ese flujo no cubre solo: (1) genera el changelog desde
// los commits desde la última release, (2) manda a electron-builder a
// compilar y subir, (3) rellena las notas y quita el borrador — todo con
// GH_TOKEN, sin depender de tener el CLI de `gh` instalado.
//
// Uso: npm run release:win  (con GH_TOKEN en el entorno — el mismo que ya
// usa electron-builder para publicar). También lo lanza el workflow
// .github/workflows/release.yml, en una máquina Windows de GitHub.
//
// AFTERPLAY_RELEASE_DRAFT=1 la deja en borrador (con sus notas), que el
// actualizador no ve: para probar el instalador antes de publicarlo.
// AFTERPLAY_RELEASE_TAG, si viene, tiene que ser el tag de la versión de
// package.json (el workflow lo pasa al publicar desde un tag).

const OWNER = 'IngeniousFox';
const REPO = 'Afterplay';

const projectRoot = resolve(fileURLToPath(import.meta.url), '../..');

const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
if (!token) {
  console.error('[release] falta GH_TOKEN (o GITHUB_TOKEN) en el entorno.');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8')) as {
  version: string;
};
// vPrefixedTagName es true por defecto en electron-builder — mismo formato
// de tag que la release que va a crear, para poder encontrarla después.
const tag = `v${pkg.version}`;
const keepDraft = process.env.AFTERPLAY_RELEASE_DRAFT === '1';

const expectedTag = process.env.AFTERPLAY_RELEASE_TAG?.trim();
if (expectedTag && expectedTag !== tag) {
  console.error(
    `[release] el tag ${expectedTag} no es el de package.json (${tag}). Sube la versión o corrige el tag.`,
  );
  process.exit(1);
}

// Changelog = mensajes de commit desde el último tag (sin merges). Primera
// release (sin tags todavía) — se listan todos. Sin contar el de esta
// release: publicando desde su tag, ese tag ya está en HEAD.
const previousTag = (() => {
  try {
    return execSync(`git describe --tags --abbrev=0 --exclude ${tag}`, { cwd: projectRoot })
      .toString()
      .trim();
  } catch {
    return null;
  }
})();

const range = previousTag ? `${previousTag}..HEAD` : '';
const commitLog = execSync(`git log ${range} --pretty=format:%s --no-merges`, {
  cwd: projectRoot,
})
  .toString()
  .trim();

// GitHub no admite notas de más de 125.000 caracteres, y una versión mayor
// trae cientos de commits: si no caben, las últimas se resumen en una línea.
const NOTES_MAX = 120_000;
const changelog = (() => {
  if (!commitLog) return '_No changes recorded since the last release._';
  const lines = commitLog.split('\n').map((line) => `- ${line}`);
  const kept: string[] = [];
  let length = 0;
  for (const line of lines) {
    if (length + line.length + 1 > NOTES_MAX - 200) break;
    kept.push(line);
    length += line.length + 1;
  }
  const left = lines.length - kept.length;
  if (left > 0) kept.push(`- …and ${left} more commits since ${previousTag ?? 'the start'}.`);
  return kept.join('\n');
})();

const run = (command: string, args: string[]): void => {
  const result = spawnSync(command, args, { cwd: projectRoot, stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

// tsx compila este archivo como CJS (el proyecto no es "type": "module"),
// que no admite await a nivel superior — de ahí la función envolvente, igual
// que scripts/push-migrations-to-turso.ts.
type GitHubRelease = { id: number; tag_name: string; name: string | null; draft: boolean };

// Una release de esta versión: con su tag, o un borrador con su nombre (un
// borrador editado sin reenviar el tag se queda como «untagged-…»).
const isThisVersion = (release: GitHubRelease): boolean =>
  release.tag_name === tag || (release.draft && release.name === pkg.version);

const main = async (): Promise<void> => {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  const api = `https://api.github.com/repos/${OWNER}/${REPO}/releases`;

  console.log(`[release] compilando y publicando ${tag}...`);
  // Antes que nada: el binario de ludusavi verificado por hash y pasando su
  // prueba de humo (PARTIDAS-GUARDADAS.md §6.2). Está en 0.x y ha roto la
  // CLI ~1 vez al año, así que publicar sin comprobar que sigue hablando el
  // mismo JSON es cómo se cuela una release con las partidas rotas.
  run('npm', ['run', 'ludusavi:fetch', '--', '--smoke']);
  run('npm', ['run', 'build']);

  // EL BORRADOR, ANTES DE COMPILAR. electron-builder sube el instalador y el
  // blockmap con dos publicadores, y cada uno busca por su cuenta una release
  // con este tag y la crea si no la encuentra: van a la vez, así que crean
  // DOS, y el instalador queda en una y el blockmap en otra (pasó con la
  // 1.8.0 y en GitHub Actions). Con la release ya creada, los dos la
  // encuentran (gitHubPublisher toma el primer borrador con el tag) y suben
  // a la misma.
  //
  // NO se puede usar GET /releases/tags/{tag}: solo devuelve releases YA
  // PUBLICADAS. El listado incluye los borradores para quien puede escribir.
  const { data: releases } = await axios.get<GitHubRelease[]>(api, {
    headers,
    params: { per_page: 100 },
  });
  const ofThisTag = releases.filter(isThisVersion);
  if (ofThisTag.some((candidate) => !candidate.draft)) {
    console.error(`[release] ${tag} ya está publicada: sube la versión de package.json.`);
    process.exit(1);
  }
  // Los borradores de este tag son restos de intentos anteriores (una
  // compilación que falló, o los dos de la carrera de arriba): se borran para
  // empezar de cero. Nunca se toca una release publicada.
  for (const stale of ofThisTag) {
    console.log(`[release] borrando un borrador anterior de ${tag} (id ${stale.id})...`);
    await axios.delete(`${api}/${stale.id}`, { headers });
  }
  // Apuntado al commit que se compila: al publicar el borrador, GitHub crea
  // el tag ahí y no en lo que tenga main en ese momento.
  const commit = execSync('git rev-parse HEAD', { cwd: projectRoot }).toString().trim();
  const { data: release } = await axios.post<{ id: number }>(
    api,
    { tag_name: tag, name: pkg.version, target_commitish: commit, body: changelog, draft: true },
    { headers },
  );
  console.log(`[release] borrador de ${tag} creado sobre ${commit.slice(0, 8)} (id ${release.id})`);

  // --publish always: sube el instalador, latest.yml y el blockmap a ese
  // borrador.
  run('npx', ['electron-builder', '--win', '--publish', 'always']);

  // Lo que el actualizador necesita tiene que estar subido antes de publicar
  // (la 1.8.0 salió sin instalador): el instalador, latest.yml y el blockmap.
  const { data: assets } = await axios.get<{ name: string; size: number }[]>(
    `${api}/${release.id}/assets`,
    { headers, params: { per_page: 100 } },
  );
  const setup = `Afterplay-${pkg.version}-setup.exe`;
  const missing = [setup, `${setup}.blockmap`, 'latest.yml'].filter(
    (name) => !assets.some((asset) => asset.name === name && asset.size > 0),
  );
  if (missing.length > 0) {
    console.error(
      `[release] a la release ${tag} le faltan ${missing.join(', ')}: se queda en borrador.`,
    );
    process.exit(1);
  }

  // electron-builder no ha creado otra por su cuenta.
  const { data: after } = await axios.get<GitHubRelease[]>(api, {
    headers,
    params: { per_page: 100 },
  });
  const extra = after.filter((other) => isThisVersion(other) && other.id !== release.id);
  if (extra.length > 0) {
    console.error(
      `[release] electron-builder creó otra release de ${tag} (id ${extra.map((other) => other.id).join(', ')}): se queda en borrador.`,
    );
    process.exit(1);
  }

  // El tag y el commit van otra vez: GitHub le quita el tag a un borrador que
  // se edita sin ellos (queda «untagged-…»), y publicado así no sería v2.x.
  await axios.patch(
    `${api}/${release.id}`,
    { tag_name: tag, target_commitish: commit, body: changelog, draft: keepDraft },
    { headers },
  );

  console.log(
    keepDraft
      ? `[release] ${tag} subida como BORRADOR (el actualizador no la ve). Publícala desde GitHub cuando la hayas probado.`
      : `[release] ${tag} publicada.`,
  );
  console.log(changelog);
};

main();
