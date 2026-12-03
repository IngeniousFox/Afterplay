# Styling

- The desktop renderer and mobile web app already use Tailwind CSS v4 through
  `@tailwindcss/vite`. The desktop entry is `src/renderer/src/assets/main.css`;
  the mobile entry is `web/src/index.css`. Theme tokens are declared with `@theme`.
- Use Tailwind utilities in JSX for layout, spacing, sizing, typography and simple
  states. Reuse existing components and theme tokens before adding custom classes.
  Keep class names literal so Tailwind can detect them.
- Check text at its rendered size, including SVG scaling. Make room for readable
  labels by wrapping or reflowing cards instead of truncating informational summaries.
- Keep `main.css` limited to theme tokens, application-wide base/native controls,
  custom keyframes and necessary third-party overrides. Component gradients,
  shadows, SVG effects, pseudo-elements, interaction states and responsive styles
  belong in JSX using Tailwind utilities, arbitrary values and scoped variants.
  Shared editor typography belongs in `notesProseClass`.
- Do not recreate utilities in component CSS, move those rules to another CSS
  file, or hide the same duplication in long `@apply` blocks. Put child styles on
  their JSX where practical; group long class lists by intent with `cn` and reuse
  actual shared components. Justify any new global CSS exception explicitly.
- Preserve the current design during styling refactors: check all consumers,
  responsive rules, hover/focus states and reduced motion. Existing unlayered CSS
  overrides Tailwind utilities; reconcile conflicting utilities when moving a
  declaration into JSX. Keep pixel and em values when their units matter.
- Styling hooks may also be used by descendant selectors or end-to-end tests.
  Check references before removing or renaming them.
- Build before visual checks: Electron tests launch `out/`, not the source tree.
  Run `npm run build` and the affected Playwright suites using their disposable
  fixtures; never use personal data for automated UI tests.

# End-to-end tests

- Run Electron end-to-end suites inside the `afterplay-dev` Hyper-V machine, not
  on the owner's desktop: the windows steal focus while they work. From the
  PowerShell tool (not Git Bash) in the repository or worktree being tested:
  `. .\scripts\playtest\vm\Dev.ps1; Invoke-DevE2E -Spec e2e/<suite>.spec.ts`
- That command sends the working tree as git sees it (uncommitted and new files
  included, ignored files never), runs `npm ci` where a lockfile changed, builds
  and runs the suites with one worker and no retries. Output, including failure
  screenshots, lands in `D:\AfterplayPlaytest\salida\dev\<run>\`. Add `-NoBuild`
  to rerun without rebuilding, `-Grep` to narrow, and use
  `Invoke-DevCommand '<command>'` for anything else inside the copy.
- Runs queue: the machine holds one copy of the code and one desktop, so a second
  caller waits for its turn (it prints how long). Several agents may call it at
  once from different worktrees; each run tests the caller's own tree. Do not
  work around the queue.
- `.env.test` does not travel, so tests that need a key skip themselves there.
  Say so when a skipped test matters to the change.
- The dev profile `banco` inside `afterplay-dev` (`AFTERPLAY_DEV_PROFILE=banco`)
  holds the owner's test keys, imported at his request through the app's own
  Export/Import (test bucket, no hub). The e2e sandboxes never see them. Never
  read or print them, and never copy `credentials.json` or a keys export out.
- The machine has checkpoints `00-activada`, `05-debloat` and `10-entorno`; never
  delete them. `afterplay-playtest` is a different machine with the owner's keys:
  do not use it for development runs.
- If `afterplay-dev` is missing or broken, say so instead of running the suites
  on the desktop.

# Linux

- The Linux port is tried in the `afterplay-linux` Hyper-V machine (Ubuntu 24.04
  with the GNOME desktop, account `jugador`, signed in automatically). From the
  PowerShell tool: `. .\scripts\playtest\vm\Linux.ps1`, then `Invoke-LinuxBuild`
  (sends the working tree, `npm ci` where a lockfile changed, builds),
  `Invoke-LinuxE2E -Spec e2e/<suite>.spec.ts` (windows open on the machine's
  desktop), `Invoke-LinuxCommand '<bash>' [-Desktop]`, `Get-LinuxScreen` and
  `Stop-LinuxVm`. Output lands in `D:\AfterplayPlaytest\salida\linux\`.
- It is reached over SSH with a key kept outside git in
  `D:\AfterplayPlaytest\linux`; watch the desktop with
  `vmconnect localhost afterplay-linux`. Its checkpoint `10-entorno` is the clean
  environment; never delete it. Leave the machine off when done.
- The dev profile `banco` in that machine holds the owner's test keys (imported
  at his request through the app's own Export/Import; test bucket, no hub).
  `10-entorno` has none. Never add other keys, never read or print the ones
  there, and never copy `credentials.json` or a keys export out of the machine.
- Windows remains the reference: a suite failing only on Linux is port work to
  note, not a reason to change the Windows behaviour.
