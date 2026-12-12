import { Folder } from 'lucide-react';
import { useId } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { WINE_RUNNER } from '../../../../../shared/linuxLaunch';
import { useLinuxLaunchInfo } from '../../../hooks/games';
import { FieldProblem } from '../add-game/FieldProblem';
import { fieldLabelClass, textInputClass } from '../add-game/styles';
import { launchOptionsProblem } from './checks';
import type { EditGameFormValues } from './types';

const hintClass = 'm-0 mt-1.5 text-[12px] text-dust';
const optional = <span className="font-medium tracking-normal normal-case">· optional</span>;

// Linux only: what runs a Windows game on this PC, with which options and in
// which "Windows". A game Steam installed is started by Steam, with the choices
// made there, so these fields would do nothing for it and it says so instead.
export const LinuxLaunchFields = (): React.JSX.Element | null => {
  const { control, setValue, getValues } = useFormContext<EditGameFormValues>();
  const executablePath = useWatch({ control, name: 'executablePath' }).trim();
  const options = useWatch({ control, name: 'linuxLaunch.options' });
  const { data: info } = useLinuxLaunchInfo(executablePath);
  const runnerId = useId();
  const optionsId = useId();
  const problemId = useId();
  const hintId = useId();
  const prefixId = useId();

  if (!info) return null;
  if (info.kind === 'steam') {
    return (
      <p className="m-0 text-[12px] text-dust">
        Steam starts this game. Choose its Proton version and launch options in Steam, under
        Properties.
      </p>
    );
  }

  const problem = launchOptionsProblem(options);
  const handleBrowse = async (): Promise<void> => {
    const picked = await window.api.dialog.pickFolder();
    if (picked) setValue('linuxLaunch.prefix', picked, { shouldDirty: true });
  };
  // A Proton that was removed stays in the list, named, so it can be changed.
  const chosen = getValues('linuxLaunch.runner');
  const missing =
    chosen && !info.runners.some((runner) => runner.value === chosen)
      ? chosen === WINE_RUNNER
        ? 'Wine'
        : (chosen.split('/').pop() ?? chosen)
      : null;

  return (
    <>
      {info.kind === 'windows' && (
        <div>
          <label htmlFor={runnerId} className={`block ${fieldLabelClass}`}>
            Run with
          </label>
          <Controller
            control={control}
            name="linuxLaunch.runner"
            render={({ field }) => (
              <select {...field} id={runnerId} className={textInputClass}>
                <option value="">
                  {info.automatic ? `Automatic (${info.automatic})` : 'Automatic (nothing found)'}
                </option>
                {info.runners.map((runner) => (
                  <option key={runner.value} value={runner.value}>
                    {runner.label}
                  </option>
                ))}
                {missing && <option value={chosen}>{`${missing} (not on this PC)`}</option>}
              </select>
            )}
          />
        </div>
      )}

      <div>
        <label htmlFor={optionsId} className={`block ${fieldLabelClass}`}>
          Launch options {optional}
        </label>
        <Controller
          control={control}
          name="linuxLaunch.options"
          render={({ field }) => (
            <input
              {...field}
              id={optionsId}
              spellCheck={false}
              placeholder="PROTON_LOG=1 gamemoderun %command% -windowed"
              aria-invalid={problem !== null || undefined}
              aria-describedby={problem !== null ? problemId : hintId}
              className={`${textInputClass} font-mono text-[12.5px] aria-invalid:border-destructive`}
            />
          )}
        />
        <div className="mt-2 empty:hidden">
          <FieldProblem id={problemId} problem={problem} />
        </div>
        {problem === null && (
          <p id={hintId} className={hintClass}>
            Same format as in Steam: %command% stands for the game.
          </p>
        )}
      </div>

      {info.kind === 'windows' && (
        <div>
          <label htmlFor={prefixId} className={`block ${fieldLabelClass}`}>
            Windows folder (prefix) {optional}
          </label>
          <div className="flex gap-2">
            <Controller
              control={control}
              name="linuxLaunch.prefix"
              render={({ field }) => (
                <input
                  {...field}
                  id={prefixId}
                  spellCheck={false}
                  placeholder="Its own, kept by Afterplay"
                  className={`${textInputClass} min-w-0 flex-1 font-mono text-[12.5px]`}
                />
              )}
            />
            <button
              type="button"
              onClick={handleBrowse}
              className="flex flex-none items-center gap-1.75 rounded-sm border border-line-strong bg-raised px-3.5 py-2.5 text-[13px] font-semibold text-foreground hover:bg-raised-hover"
            >
              <Folder size={15} />
              <span>Browse</span>
            </button>
          </div>
          <p className={hintClass}>
            Where the game finds its saves and settings. To share them with a shortcut in Steam,
            choose that game’s folder in steamapps/compatdata.
          </p>
        </div>
      )}
    </>
  );
};
