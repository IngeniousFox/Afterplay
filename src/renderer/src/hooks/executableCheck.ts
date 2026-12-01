import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { ExecutableCheck } from '../../../shared/types';
import {
  executableCheckProblem,
  executableCheckWarning,
  looksLikeShortcut,
} from '../lib/executableCheck';

// LA RUTA DEL EJECUTABLE, COMPROBADA (ALT-24). Un acceso directo de Windows
// (.lnk) no se puede vigilar: el main lo cambia por su destino o dice por qué
// no vale (main/lib/executableShortcut.ts). Solo se pregunta por las rutas que
// acaban en .lnk; el resto vale tal cual, sin viaje al main.
//
// La comparten el campo (que cambia la ruta por el destino y lo dice) y el
// diálogo que guarda (que no guarda mientras haya un acceso directo sin
// resolver): misma clave, así que es una sola pregunta.
export type ExecutablePathCheck = {
  // Lo que dijo el main de ESTA ruta (undefined mientras no hay respuesta, o si
  // la ruta no es un acceso directo).
  check: ExecutableCheck | undefined;
  // Qué decir junto al campo; null si nada.
  problem: string | null;
  // Un aviso que NO bloquea: la ruta no existe ahora mismo en este PC (puede
  // ser un disco desenchufado). null si nada.
  warning: string | null;
  // Si guardar ahora llevaría un acceso directo.
  blocks: boolean;
};

export const useExecutablePathCheck = (path: string): ExecutablePathCheck => {
  const trimmed = path.trim();
  const shortcut = looksLikeShortcut(trimmed);
  // Toda ruta escrita se pregunta (no solo los .lnk): también se dice si no
  // existe. Es un existsSync en el main, barato.
  const { data } = useQuery({
    queryKey: ['executable-check', trimmed],
    queryFn: () => window.api.dialog.checkExecutable(trimmed),
    enabled: trimmed !== '',
    // El destino de un acceso directo puede cambiar si lo editas fuera, y un
    // disco puede volver: se vuelve a leer cada vez que la ruta vuelve a
    // escribirse.
    staleTime: 0,
    gcTime: 0,
  });
  const check = trimmed === '' ? undefined : data;
  return {
    check,
    problem: executableCheckProblem(check),
    warning: executableCheckWarning(check),
    blocks: shortcut && (check === undefined || check.kind !== 'ok'),
  };
};

// Cambia un acceso directo por su destino en cuanto aparece en el campo (escrito,
// pegado, elegido con Browse o ya guardado así de antes): pregunta al main y, si
// el destino es un .exe y la ruta sigue siendo la misma, llama a `replace`.
// La respuesta llega en un callback (no en el cuerpo del efecto) y una ruta que
// ya cambió descarta la respuesta vieja.
export const useResolveShortcut = (
  path: string,
  replace: (shortcut: string, target: string) => void,
): void => {
  const latestReplace = useRef(replace);
  useEffect(() => {
    latestReplace.current = replace;
  });
  const typed = path.trim();
  useEffect(() => {
    if (!looksLikeShortcut(typed)) return;
    let current = true;
    window.api.dialog.checkExecutable(typed).then(
      (check) => {
        if (current && check.kind === 'shortcut') latestReplace.current(typed, check.target);
      },
      // Sin respuesta, el aviso de useExecutablePathCheck se queda y no se guarda.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [typed]);
};
