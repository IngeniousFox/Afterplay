import { Folder } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { formatBytes } from '../../../lib/format';
import { appPlatform, installFolderPlaceholder } from '../../../lib/platform';
import { fieldLabelClass, textInputClass } from './styles';

type InstallDirectoryFieldProps = {
  // El sufijo "· optional" tiene sentido en Add Game (el resto de campos de
  // esa sección también lo llevan) pero no en Edit Game, donde este campo va
  // suelto y ya se entiende que es opcional — true por defecto (Add), Edit
  // lo pasa a false.
  showOptionalHint?: boolean;
};

// Compartido por Add Game y Edit Game (mismo campo, dos formularios): el
// tipado solo pide el subconjunto de campos que de verdad toca, así sirve
// para AddGameFormValues y EditGameFormValues sin castear nada. Igual que
// ExecutablePathField (input + Browse), pero eligiendo una carpeta — y al
// elegirla, el main ya devuelve su tamaño calculado (ver
// dialog:pickDirectory), así que se guarda de la mano con la ruta.
export const InstallDirectoryField = ({
  showOptionalHint = true,
}: InstallDirectoryFieldProps): React.JSX.Element => {
  const { control, setValue, watch } = useFormContext<{
    installDirectory: string;
    installSizeBytes: number | null;
  }>();
  const [calculating, setCalculating] = useState(false);
  const sizeBytes = watch('installSizeBytes');

  const handleBrowse = async (): Promise<void> => {
    setCalculating(true);
    try {
      // REC-H9: abre en la carpeta ya escrita, si la hay.
      const result = await window.api.dialog.pickDirectory(
        watch('installDirectory').trim() || null,
      );
      if (result) {
        setValue('installDirectory', result.path);
        setValue('installSizeBytes', result.sizeBytes);
      }
    } finally {
      setCalculating(false);
    }
  };

  return (
    <div>
      <div className={fieldLabelClass}>
        Install directory (this PC)
        {showOptionalHint && (
          <>
            {' '}
            <span className="font-medium tracking-normal normal-case">· optional</span>
          </>
        )}
      </div>
      <div className="flex gap-2">
        <Controller
          control={control}
          name="installDirectory"
          render={({ field }) => (
            <input
              {...field}
              // El tamaño es el de la carpeta que se ELIGIÓ con Browse (o que
              // trajo el escaneo). Escribir otra ruta lo deja sin dueño, así que
              // se vacía (ALT-26): antes se guardaba el tamaño de la primera
              // carpeta con la ruta de la segunda. Browse lo vuelve a medir.
              onChange={(event) => {
                field.onChange(event);
                if (sizeBytes !== null) setValue('installSizeBytes', null);
              }}
              placeholder={installFolderPlaceholder(appPlatform())}
              aria-label="Install folder"
              className={`${textInputClass} min-w-0 flex-1 font-mono text-[12.5px]`}
            />
          )}
        />
        <button
          type="button"
          onClick={handleBrowse}
          disabled={calculating}
          className="flex flex-none items-center gap-1.75 rounded-sm border border-line-strong bg-raised px-3.5 py-2.5 text-[13px] font-semibold text-foreground hover:bg-raised-hover disabled:opacity-60"
        >
          <Folder size={15} />
          <span>{calculating ? 'Calculating…' : 'Browse'}</span>
        </button>
      </div>
      {sizeBytes !== null && !calculating && (
        <div className="mt-1.25 text-micro text-muted-foreground">
          {formatBytes(sizeBytes)} on disk
        </div>
      )}
    </div>
  );
};
