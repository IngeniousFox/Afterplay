import { Folder, Info } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { useExecutablePathCheck, useResolveShortcut } from '../../../hooks/executableCheck';
import { shortcutReplacedNote } from '../../../lib/executableCheck';
import { appPlatform, executablePlaceholder } from '../../../lib/platform';
import { FieldProblem } from './FieldProblem';
import { fieldLabelClass } from './styles';

// La ruta es la de la instalación de ESTE PC (§11.4): cada dispositivo tiene la
// suya, y por eso la etiqueta lo dice.
//
// Compartido por Add Game y Edit Game (mismo campo, dos formularios): el
// tipado solo pide el subconjunto de campos que de verdad toca, así sirve
// para AddGameFormValues y EditGameFormValues sin castear nada.
//
// Aquí no hay botón de "buscar el .exe por mí" a propósito: ese trabajo lo
// hace el autorrelleno de arriba (ScanAutofillRow), que ya trae carpeta,
// tamaño y ejecutable con su picker de candidatos — un segundo escáner en
// este campo enseñaba el mismo resultado dos veces, uno encima del otro.
//
// Un acceso directo (.lnk), venga del picker o escrito/pegado, se cambia aquí
// por el .exe al que apunta, diciéndolo; si no se puede, se dice por qué y el
// diálogo no guarda (ALT-24, useExecutablePathCheck).
export const ExecutablePathField = (): React.JSX.Element => {
  const { control, setValue, getValues } = useFormContext<{
    executablePath: string;
    installDirectory?: string;
  }>();
  const path = useWatch({ control, name: 'executablePath' });
  const { problem, warning } = useExecutablePathCheck(path);
  const problemId = useId();
  // El acceso directo que se acaba de cambiar por su destino, y ese destino:
  // la nota se ve mientras el campo siga diciendo ese destino.
  const [replaced, setReplaced] = useState<{ shortcut: string; target: string } | null>(null);

  useResolveShortcut(path, (shortcut, target) => {
    setReplaced({ shortcut, target });
    setValue('executablePath', target, { shouldDirty: true });
  });

  const handleBrowse = async (): Promise<void> => {
    // REC-H9: abre en lo que ya se sabe del juego (su .exe o su carpeta).
    const known =
      (getValues('executablePath') ?? '').trim() || (getValues('installDirectory') ?? '').trim();
    const picked = await window.api.dialog.pickExecutable(known || null);
    if (picked) setValue('executablePath', picked, { shouldDirty: true });
  };

  return (
    <div>
      <div className={fieldLabelClass}>
        Executable (this PC){' '}
        <span className="font-medium tracking-normal normal-case">· optional</span>
      </div>
      <div className="flex gap-2">
        <Controller
          control={control}
          name="executablePath"
          render={({ field }) => (
            <input
              {...field}
              placeholder={executablePlaceholder(appPlatform())}
              aria-label="Executable path"
              aria-invalid={problem !== null || undefined}
              aria-describedby={problem !== null ? problemId : undefined}
              className="min-w-0 flex-1 rounded-sm border border-edge bg-inset px-3.25 py-2.5 font-mono text-[12.5px] text-foreground outline-hidden transition-[border-color,box-shadow] duration-150 placeholder:text-dust focus:border-phosphor focus:shadow-focus-field aria-invalid:border-destructive"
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
      <div className="mt-2 flex flex-col gap-1 empty:hidden">
        <FieldProblem id={problemId} problem={problem} />
        {/* Una ruta que no existe ahora mismo se dice, pero se puede guardar:
            el juego puede estar en un disco desenchufado. */}
        {problem === null && warning !== null && (
          <p role="status" className="flex items-start gap-1.5 text-[12px] text-phosphor">
            <Info size={13} className="mt-0.5 flex-none" />
            {warning}
          </p>
        )}
        {problem === null && replaced !== null && replaced.target === path.trim() && (
          <p role="status" className="flex items-start gap-1.5 text-[12px] text-muted-foreground">
            <Info size={13} className="mt-0.5 flex-none" />
            {shortcutReplacedNote(replaced.shortcut)}
          </p>
        )}
      </div>
    </div>
  );
};
