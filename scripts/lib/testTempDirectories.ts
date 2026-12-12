import { lstatSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Only families created with mkdtemp in the test harnesses. A new test
// family must be added here explicitly; unknown afterplay-* directories may
// contain backups or work snapshots and must never be inferred disposable.
const TEST_TEMP_PREFIXES = [
  'afterplay-test-', // db/__tests__/harness.ts
  'afterplay-test-localconn-', // db/__tests__/localConnection.test.ts
  'afterplay-test-goldberg-', // steam/__tests__/goldbergCatalog.test.ts
  'afterplay-e2e-', // e2e/sandbox.ts
  'afterplay-e2e-keys-', // e2e/plan-ajustes.spec.ts
  'afterplay-linux-home-', // e2e/linux-launch.spec.ts
  'afterplay-ficha-test-', // gameDetailParity.test.ts
  'afterplay-legacyenv-', // legacyEnv.test.ts
  'afterplay-keys-', // credentials.test.ts
  'afterplay-backups-', // dailyBackup.test.ts
  'afterplay-parsers-', // steam/__tests__/parsers.test.ts
  'afterplay-scancache-', // scan/__tests__/cache.test.ts
  'afterplay-saves-hash-', // saves/__tests__/contentHash.test.ts
  'afterplay-saves-exact-', // saves/__tests__/exactRestore.test.ts
  'afterplay-saves-identity-', // saves/__tests__/identity.test.ts
  'afterplay-saves-machine-', // saves/__tests__/machine.test.ts
  'afterplay-saves-orch-', // saves/__tests__/orchestrator.test.ts
  'afterplay-cutover-', // migration/__tests__/legacyCutover.test.ts, legacyPending.test.ts
  'afterplay-barrier-', // __tests__/noTursoInMain.test.ts
  'afterplay-local-engine-test-', // companion/engine/__tests__/localEngine.test.ts
  'afterplay-talk-images-test-', // companion/__tests__/talkImages.test.ts, engine/__tests__/apiEngine.test.ts
  'afterplay-watcher-test-', // watcher/__tests__/watcher.test.ts
  'afterplay-launch-', // lib/__tests__/openPath.test.ts
  'afterplay-test-protons-', // lib/__tests__/linuxLaunch.test.ts
  'afterplay-playtest-consulta-', // scripts/playtest/helper/consulta.mjs
] as const;

// Node's mkdtemp appends exactly six random alphanumeric characters. Full
// matching excludes similarly named archives, files, paths and nested names.
export const isTestTempDirectoryName = (name: string): boolean =>
  TEST_TEMP_PREFIXES.some(
    (prefix) =>
      name.length === prefix.length + 6 &&
      name.startsWith(prefix) &&
      /^[A-Za-z0-9]{6}$/.test(name.slice(prefix.length)),
  );

// Selection only: importing this helper never deletes anything. Resolve
// both paths before a caller may remove a directory, and reject junctions /
// symlinks instead of following them outside the supplied temporary root.
export const resolveTestTempDirectory = (tempRoot: string, name: string): string | null => {
  if (!isTestTempDirectoryName(name)) return null;
  const root = realpathSync(tempRoot);
  const candidate = resolve(root, name);
  if (dirname(candidate) !== root) return null;
  const entry = lstatSync(candidate);
  if (!entry.isDirectory() || entry.isSymbolicLink()) return null;
  const resolvedCandidate = realpathSync(candidate);
  return dirname(resolvedCandidate) === root ? resolvedCandidate : null;
};
