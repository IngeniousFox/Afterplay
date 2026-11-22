import { useEffect, useState } from 'react';
import {
  LIBRARY_COVER_SIZE_DEFAULT,
  clampLibraryCoverSize,
} from '../../../../shared/libraryCoverSize';
import { useLibraryCoverSize, useSetLibraryCoverSize } from '../../hooks/settings';

// El tamaño de portada de Library: el valor en vivo mientras se arrastra y,
// medio segundo después de soltar, guardado en la configuración de este PC
// (config/store.ts), para que la próxima vez se abra igual.
export const useCoverSize = (): [number, (next: number) => void] => {
  const { data: saved } = useLibraryCoverSize();
  const save = useSetLibraryCoverSize();
  const [draft, setDraft] = useState<number | null>(null);
  const size = draft ?? saved ?? LIBRARY_COVER_SIZE_DEFAULT;

  useEffect(() => {
    if (draft === null || draft === saved) return undefined;
    const timer = window.setTimeout(() => save.mutate(draft), 500);
    return () => window.clearTimeout(timer);
    // save.mutate es estable; solo importa el valor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, saved]);

  return [size, (next) => setDraft(clampLibraryCoverSize(next))];
};
