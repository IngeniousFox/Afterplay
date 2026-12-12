import { UninstallerReader } from 'app-builder-lib/out/targets/nsis/nsisUtil.js';
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { crc32 } from 'node:zlib';

// Hace de `wine` para electron-builder al compilar el instalador de Windows
// fuera de Windows (ver scripts/lib/installers.ts). electron-builder llama
// `wine <instalador a medias>` y espera que aparezca al lado el desinstalador,
// `<instalador sin "exe">__uninstaller.exe` (NsisTarget.js,
// computeScriptAndSignUninstaller). En vez de ejecutarlo, se saca leyéndolo.

const installer = process.argv[2];
if (!installer?.endsWith('-setup.exe')) {
  console.error(`[nsisUninstaller] no es el instalador de Afterplay: ${process.argv.slice(2)}`);
  process.exit(1);
}
const uninstaller = join(dirname(installer), `${basename(installer, 'exe')}__uninstaller.exe`);

// NSIS comprueba su propia suma al arrancar (CRC32 desde el byte 512, guardada
// en los 4 últimos) y, si no cuadra, el desinstalador se niega a funcionar.
const checkIntegrity = (): void => {
  const file = readFileSync(uninstaller);
  const end = file.length - 4;
  if (crc32(file.subarray(512, end)) !== file.readUInt32LE(end)) {
    throw new Error(`${uninstaller}: la suma de NSIS no cuadra`);
  }
};

UninstallerReader.exec(installer, uninstaller)
  .then(checkIntegrity)
  .catch((error: Error) => {
    console.error(`[nsisUninstaller] ${error.stack}`);
    process.exit(1);
  });
