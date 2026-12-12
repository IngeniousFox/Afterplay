import axios from 'axios';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { buildInstallers, buildableTargets, projectRoot } from './lib/installers';

// Publica una versión de Afterplay en GitHub desde ESTE PC: compila los
// instaladores (Windows y, desde Linux, también los de Linux), los sube con el
// changelog y la publica. El actualizador de cada instalación la ve sola.
//
// Uso, con la versión ya subida en package.json y el commit en GitHub:
//
//   npm run release
//
// El token sale de GH_TOKEN (o GITHUB_TOKEN) y, si no está, de la sesión de
// `gh`. AFTERPLAY_RELEASE_DRAFT=1 la deja en borrador, que el actualizador no
// ve: para probar los instaladores antes de publicarlos.
//
// Nada llega a GitHub hasta que todo está compilado y comprobado. Los ficheros
// los sube este script y no electron-builder: sus publicadores iban a la vez,
// cada uno creaba su release, y la 1.8.0 salió sin instalador.

const OWNER = 'IngeniousFox';
const REPO = 'Afterplay';

const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: projectRoot, maxBuffer: 64 * 1024 * 1024 })
    .toString()
    .trim();

const fail: (message: string) => never = (message) => {
  console.error(`[release] ${message}`);
  process.exit(1);
};

const findToken = (): string => {
  const fromEnv = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  try {
    return execFileSync('gh', ['auth', 'token'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return fail('falta el token de GitHub: entra con `gh auth login` o define GH_TOKEN.');
  }
};

const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8')) as {
  version: string;
};
const tag = `v${pkg.version}`;
const keepDraft = process.env.AFTERPLAY_RELEASE_DRAFT === '1';

// Changelog = mensajes de commit desde el último tag (sin merges). Primera
// release (sin tags todavía) — se listan todos. Sin contar el de esta
// release: publicando desde su tag, ese tag ya está en HEAD.
const previousTag = (() => {
  try {
    // Los tags los crea GitHub al publicar: aquí pueden faltar los últimos.
    git('fetch', '--quiet', '--tags', 'origin');
    return git('describe', '--tags', '--abbrev=0', '--exclude', tag);
  } catch {
    return null;
  }
})();

const range = previousTag ? [`${previousTag}..HEAD`] : [];
const commitLog = git('log', ...range, '--pretty=format:%s', '--no-merges');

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

type GitHubRelease = { id: number; tag_name: string; name: string | null; draft: boolean };
type GitHubAsset = { name: string; size: number; state: string; digest: string | null };

// Una release de esta versión: con su tag, o un borrador con su nombre (un
// borrador editado sin reenviar el tag se queda como «untagged-…»).
const isThisVersion = (release: GitHubRelease): boolean =>
  release.tag_name === tag || (release.draft && release.name === pkg.version);

const api = `https://api.github.com/repos/${OWNER}/${REPO}/releases`;

const sha256 = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
};

/** El commit que se publica: sin cambios a medias y ya en GitHub. */
const commitToRelease = (): string => {
  if (git('status', '--porcelain')) fail('hay cambios sin commitear: no se sabría qué se publica.');
  const commit = git('rev-parse', 'HEAD');
  git('fetch', '--quiet', 'origin');
  if (!git('branch', '--remotes', '--contains', commit)) {
    fail(`el commit ${commit.slice(0, 8)} no está en GitHub: súbelo antes (git push).`);
  }
  return commit;
};

// tsx compila este archivo como CJS (el proyecto no es "type": "module"), que no
// admite await a nivel superior: de ahí la función envolvente.
const main = async (): Promise<void> => {
  const headers = {
    Authorization: `Bearer ${findToken()}`,
    Accept: 'application/vnd.github+json',
  };
  // NO se puede usar GET /releases/tags/{tag}: solo devuelve releases YA
  // PUBLICADAS. El listado incluye los borradores para quien puede escribir.
  const releasesOfThisVersion = async (): Promise<GitHubRelease[]> => {
    const { data } = await axios.get<GitHubRelease[]>(api, { headers, params: { per_page: 100 } });
    const found = data.filter(isThisVersion);
    if (found.some((release) => !release.draft)) {
      fail(`${tag} ya está publicada: sube la versión de package.json.`);
    }
    return found;
  };

  // Lo que puede fallar sin compilar, antes de compilar.
  await releasesOfThisVersion();
  const commit = commitToRelease();

  const targets = buildableTargets();
  console.log(`[release] compilando ${tag} (${targets.join(', ')})...`);
  const files = await buildInstallers(targets);

  // Los borradores de esta versión son restos de intentos anteriores: se borran
  // para empezar de cero. Nunca se toca una release publicada.
  for (const stale of await releasesOfThisVersion()) {
    console.log(`[release] borrando un borrador anterior de ${tag} (id ${stale.id})...`);
    await axios.delete(`${api}/${stale.id}`, { headers });
  }
  // Apuntado al commit que se compila: al publicar el borrador, GitHub crea el
  // tag ahí y no en lo que tenga main en ese momento.
  const { data: release } = await axios.post<{ id: number }>(
    api,
    { tag_name: tag, name: pkg.version, target_commitish: commit, body: changelog, draft: true },
    { headers },
  );
  console.log(`[release] borrador de ${tag} creado sobre ${commit.slice(0, 8)} (id ${release.id})`);

  for (const path of files) {
    const name = basename(path);
    const { size } = statSync(path);
    console.log(`[release] subiendo ${name} (${(size / 1e6).toFixed(1)} MB)...`);
    const { data: asset } = await axios.post<GitHubAsset>(
      `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${release.id}/assets`,
      createReadStream(path),
      {
        headers: {
          ...headers,
          'Content-Type': 'application/octet-stream',
          'Content-Length': size,
        },
        params: { name },
        maxBodyLength: Infinity,
        // Con redirecciones, axios guardaría el fichero entero en memoria.
        maxRedirects: 0,
      },
    );
    // GitHub cambia los caracteres raros del nombre, y el actualizador busca el
    // que dice su yml.
    const intact =
      asset.state === 'uploaded' &&
      asset.name === name &&
      asset.size === size &&
      (!asset.digest || asset.digest === `sha256:${await sha256(path)}`);
    if (!intact) fail(`${name} no llegó bien a GitHub: ${tag} se queda en borrador.`);
  }

  // El tag y el commit van otra vez: GitHub le quita el tag a un borrador que
  // se edita sin ellos (queda «untagged-…»), y publicado así no sería v2.x.
  await axios.patch(
    `${api}/${release.id}`,
    { tag_name: tag, target_commitish: commit, body: changelog, draft: keepDraft },
    { headers },
  );
  console.log(changelog);
  console.log(
    keepDraft
      ? `[release] ${tag} subida como BORRADOR (el actualizador no la ve). Publícala desde GitHub cuando la hayas probado.`
      : `[release] ${tag} publicada.`,
  );
};

main().catch((error: unknown) => {
  // Sin volcar el error de axios entero: lleva el token en sus cabeceras.
  const detail = axios.isAxiosError(error)
    ? `${error.message} ${JSON.stringify(error.response?.data ?? '')}`
    : String(error);
  fail(detail);
});
