# Hallazgos del capítulo 25 · Settings

Compilación `2.0.0-playtest.9` · 2026-12-01 · Resultados en `25-settings.md` (pasada parcial).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                              |
| -------- | -------- | ------------------------------------------------------------------------------------ |
| `AJU-H1` | G3       | Shift+A se acepta como atajo global del overlay.                                     |
| `AJU-H2` | G4       | Un emulador con una ruta que no existe se añade sin aviso.                           |
| `AJU-H3` | G4       | Quitar un emulador y «Clean up» de imágenes actúan sin confirmar ni «Undo».          |
| `AJU-H4` | G4       | El filtro de título de Library sigue puesto al volver a la pantalla (visto de paso). |

## AJU-H1 · Shift+A se acepta como atajo global

- Tipo y gravedad: Fallo · G3
- Caso: `AJU-34`
- Pasos: 1. Settings › General, encender «Show the overlay in games». 2. Pulsar el botón del atajo y teclear Shift+A.
- Esperado: rechazarlo o avisar, porque escribir una mayúscula abriría el overlay en cualquier programa.
- Ocurre: el botón pasa a «Shift + A» sin ningún aviso. Se devolvió a Ctrl + Shift + Space.
- Evidencia: `m2-aju-06-overlay`
- Se repite: una vez
- Estado: abierto

## AJU-H2 · Un emulador con ruta inexistente se añade sin aviso

- Tipo y gravedad: Roce · G4
- Caso: `AJU-62`
- Pasos: Settings › Emulators, nombre cualquiera y ejecutable `C:\NoExiste\Nada.exe`, «Add emulator».
- Esperado: avisar de que el fichero no existe (como hace «Add game» con una ruta tecleada).
- Ocurre: la fila se añade tal cual.
- Evidencia: `m2-aju-13-emu`
- Estado: abierto

## AJU-H3 · Acciones destructivas sin confirmar

- Tipo y gravedad: Roce · G4
- Casos: `AJU-63`, `AJU-54`
- Ocurre: «Remove {emulador}» quita la fila al instante (sin diálogo ni «Undo»); «Clean up» de Images borra 246 MB de caché sin preguntar y enseña «Freed 246 MB». En la caché no se pierde nada (se vuelve a bajar) y todas las portadas siguieron bien, así que la gravedad es baja.
- Evidencia: `m2-aju-14-emu`, `m2-aju-08-imagenes`
- Estado: abierto

## AJU-H4 · El filtro de Library se queda puesto

- Tipo y gravedad: Roce · G4 (visto de paso durante `AJU-55`)
- Pasos: en Library escribir un texto en el filtro de título, ir a otra pantalla y volver.
- Ocurre: Library vuelve con el filtro puesto («1 of 38 games») y sin que se vea por qué la lista está casi vacía.
- Evidencia: `m2-aju-09-portadas/01-library.png`
- Estado: abierto

## AJU-H5 · Tras «Clean up» de Images, las imágenes que faltan no se vuelven a bajar

- Tipo y gravedad: Fallo · G2
- Caso: `AJU-54` / `AJU-55` (la segunda se dio por buena mirando solo Home y Library).
- Ocurre: Plan › Upcoming (casi todas las carátulas), el visor de capturas de una ficha (5 de 5) y la carátula del escaneo de carpetas salen como imagen rota; el fichero de `covers` al que apunta cada una no existe. «Refresh» no lo arregla. Detalle y evidencia: V9-3 en `v9-confirmaciones-m2.md`.
- Estado: abierto

## Casos mal especificados

Ninguno detectado en lo ejecutado. `AJU-48` dice «los juegos de P1»: en esta máquina el total de cada barra cuenta biblioteca más Plan (45).
