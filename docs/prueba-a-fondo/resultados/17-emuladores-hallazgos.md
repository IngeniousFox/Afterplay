[← Resultados §17](17-emuladores.md) · [Capítulo §17](../17-emuladores.md) · [Hallazgos](../HALLAZGOS.md)

# Hallazgos §17 · Emuladores y bandeja Pending (`EMU-H…`)

Compilación `2.0.0-playtest.10`, máquina `afterplay-playtest`, 2026-12-01. Evidencia en `D:\AfterplayPlaytest\salida\2026-12-01\emu-…` y en la consola de la app (`[watcher]`).

## Resumen por gravedad

| Gravedad | Tarjetas                                                                                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G2       | `EMU-H2` (quitar un emulador borra sus pendientes sin preguntar en la compilación instalada), `EMU-H3` (misma ruta como juego y como emulador cuenta el rato dos veces) |
| G3       | `EMU-H1` (ruta inexistente aceptada)                                                                                                                                    |
| G4       | `EMU-H4` (roces sueltos)                                                                                                                                                |

Sin G1. No se refilan hallazgos de `HALLAZGOS.md`.

---

## EMU-H1 · Se registra un emulador con una ruta que no existe, sin avisar

- **Tipo:** validación que falta.
- **Gravedad:** G3 (el emulador nunca se detectará y la persona no se entera).
- **Pasos exactos:** Settings › Emulators; «Name» `RutaFalsa`; «Executable» escrito a mano `C:\NoExiste\Falso.exe`; «Add emulator».
- **Esperado:** aviso de que el fichero no existe (o botón apagado).
- **Observado:** el botón se habilita y crea el emulador sin ningún aviso; sale en la lista con la ruta falsa y hay fila en `emulators` y `emulator_installs`.
- **Evidencia:** `emu-03-a`.
- **Sospecha de causa:** sin verificar (el capítulo ya apunta a `createEmulator` en `src/main/db/v2/queries/sessions/emulators.ts`, que no se leyó).

## EMU-H2 · «Remove emulator» borra las sesiones pendientes al instante, sin confirmar ni decirlo (compilación instalada)

- **Tipo:** acción destructiva sin confirmación.
- **Gravedad:** G2 (tiempo seguido que se pierde de forma irreversible).
- **Pasos exactos:**
  1. `EmuFalso` registrado; 2 pendientes cerradas (24 s cada una) y 2 sesiones ya asignadas a un juego emulado.
  2. Settings › Emulators: pulsar la «x» de su fila («Remove EmuFalso»).
- **Esperado (encargo y `EMU-17`):** un diálogo que dice qué pasa con sus sesiones y pide confirmar.
- **Observado:** sin diálogo, sin texto, sin deshacer: la fila desaparece al instante; las 2 pendientes quedan con lápida y las 2 asignadas siguen en su juego. Settings había dicho antes «2 sessions waiting» y no lo vuelve a decir. Pasó igual con el emulador «Live» (`EMU-18`) y con tres emuladores quitados seguidos al final.
- **Evidencia:** `emu-17-a`, `emu-18-a`, `emu-fin-a`.
- **Sospecha de causa:** el árbol de trabajo **ya tiene la confirmación** (`src/renderer/src/components/layout/EmulatorsSection.tsx`, `AlertDialog` en la línea 240: «Remove <nombre>?», «Afterplay stops watching it on every PC. Sessions you already assigned to a game stay with that game.», «Its N session(s) still waiting for a game will be deleted.», «This can't be undone.»). La compilación `2.0.0-playtest.10` instalada es anterior a ese cambio. **Hay que repetir `EMU-17`/`EMU-18` con una compilación nueva** para ver ese diálogo; aquí solo se puede decir que lo que hay instalado no lo tiene.

## EMU-H3 · Una ruta registrada como juego y como emulador abre dos sesiones para el mismo proceso

- **Tipo:** doble contabilidad.
- **Gravedad:** G2 (el mismo rato cuenta dos veces y hay que borrar o asignar la sobrante a mano).
- **Pasos exactos:**
  1. `Tidewatch.exe` ya está vinculado a un juego de la biblioteca.
  2. Settings › Emulators: registrar un emulador con `C:\Juegos\Tidewatch\Tidewatch.exe` (se acepta sin aviso).
  3. En la ficha del juego, «Play» (el juego sale solo a los 45 s).
- **Esperado:** no dejar registrar como emulador una ruta ya vinculada a un juego, o una sola sesión.
- **Observado:** consola: `[watcher] [adopt] "<juego>" (pid 9496) -> sesion …bdd1` y `[watcher] [start] "<emulador>" (pid 9496) -> sesion …0948`: **el mismo pid**. En la base, una sesión del juego (46 s, `startedBy='play'`) y una pendiente del emulador (44 s) que queda en la bandeja hasta que alguien la asigne.
- **Evidencia:** consola `[watcher]` (líneas citadas).
- **Sospecha de causa:** sin verificar (el capítulo apunta a `src/main/watcher/watcher.ts`, `scan`).

## EMU-H4 · Roces sueltos

- **Tipo:** roces.
- **Gravedad:** G4.
- **Lista:**
  - **Papelera deshabilitada sin explicación** (`EMU-16`): con la pendiente «Live», «Delete pending session» está apagada y no hay texto visible que lo explique (el mensaje del plan, «A session in progress cannot be deleted», no aparece: un botón deshabilitado no recibe el hover). Es la regla «nada solo al pasar el ratón».
  - **Dos formatos de duración** (`EMU-13`): una sesión de 54 s sale «under 1m» en el aviso de sesión cerrada y «1m» en la tabla «Its last sessions» de la ficha.
  - **«x» sin texto** (`EMU-04`): el único control para quitar un emulador es una «x» con nombre accesible «Remove <nombre>»; no hay texto visible que diga «Remove».
  - **Botón apagado sin motivo** (`EMU-02`): «Add emulator» está deshabilitado con campos vacíos, sin ningún texto que diga qué falta.
  - **Intro en el modal** (`EMU-11`): sin mover el resaltado no hace nada (el selector de juegos sí elige el primero).
  - **Home** (`EMU-05`): el aviso dice «1 emulator session is waiting for its game» (singular correcto): el plan citaba «1 emulator sessions».

## Casos del plan mal especificados

| Caso                                                                           | Qué dice el plan                                                             | Qué pasa en esta compilación                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMU-05`                                                                       | «1 emulator sessions are waiting for their game».                            | El texto real es «1 emulator session is waiting for its game».                                                                                                                                                                               |
| `EMU-09`                                                                       | «Assign» sin ningún juego emulado.                                           | Exige quitar la marca a los juegos emulados existentes (cambia datos). Mejor un estado sin juegos emulados desde el principio.                                                                                                               |
| `EMU-17`, `EMU-18`                                                             | «Remove emulator» (botón con ese nombre) con pregunta.                       | El control se llama «Remove <nombre>»; en la compilación instalada no pregunta (`EMU-H2`).                                                                                                                                                   |
| `EMU-25`, `EMU-26`                                                             | Juego emulado con ruta `EmuFalso.exe` y Play.                                | Un juego emulado no admite ejecutable (solo carpeta de instalación) y su «Play» está deshabilitado: el caso no se puede dar. Si se quiere comprobar la doble contabilidad hay que usar `EMU-28` (juego normal + emulador con la misma ruta). |
| `EMU-27`                                                                       | Forzar la asignación a un juego no emulado «por otro camino, p. ej. Ctrl K». | No hay otro camino de interfaz; solo se llegaría con la API interna, que el conductor no usa.                                                                                                                                                |
| `EMU-29`                                                                       | Filtrar Sessions por dispositivo.                                            | Con un único dispositivo no hay ese filtro; se prueba con hub (§27).                                                                                                                                                                         |
| `EMU-30`                                                                       | Diferencia «1m» en la fila y «0h» en el modal.                               | Ya no existe: ambos dicen «under 1m».                                                                                                                                                                                                        |
| `EMU-06`, `EMU-13`, `EMU-18`, `EMU-19`, `EMU-21`, `EMU-22`, `EMU-23`, `EMU-28` | Duraciones de 2 a 5 min.                                                     | Las comprobaciones dependen del orden de los eventos, no de la duración: bastan 30-70 s.                                                                                                                                                     |
