import { buildInstallers, buildableTargets, type InstallerTarget } from './lib/installers';

// Compila instaladores en dist/ sin subir nada, para probarlos.
//
//   npm run build:win      el de Windows (también desde Linux)
//   npm run build:linux    el .deb y el AppImage (solo desde Linux)
//   npm run build:installers   todos los que pueda este PC

const asked = process.argv
  .slice(2)
  .filter((arg): arg is InstallerTarget => arg === 'win' || arg === 'linux');

buildInstallers(asked.length > 0 ? asked : buildableTargets())
  .then((files) => console.log(`[installers] listo:\n${files.map((f) => `  ${f}`).join('\n')}`))
  .catch((error: unknown) => {
    console.error(`[installers] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
