# Hallazgos del capítulo 25 · Settings

Compilación `2.0.0-playtest.9` · 2026-12-01 · Resultados en `25-settings.md` (pasada parcial).

## Resumen por gravedad

| Id        | Gravedad | Resumen                                                                              |
| --------- | -------- | ------------------------------------------------------------------------------------ |
| `AJU-H1`  | G3       | Shift+A se acepta como atajo global del overlay.                                     |
| `AJU-H2`  | G4       | Un emulador con una ruta que no existe se añade sin aviso.                           |
| `AJU-H3`  | G4       | Quitar un emulador y «Clean up» de imágenes actúan sin confirmar ni «Undo».          |
| `AJU-H4`  | G4       | El filtro de título de Library sigue puesto al volver a la pantalla (visto de paso). |
| `AJU-H5`  | G2       | Tras «Clean up» de Images, las imágenes que faltan no se vuelven a bajar.            |
| `AJU-H6`  | G4       | La hora de muestra de «Time format» se queda parada y parece un reloj.               |
| `AJU-H7`  | G4       | Un atajo rechazado no dice por qué ni qué hace falta.                                |
| `AJU-H8`  | G3       | Shift+Espacio y Alt+F4 se aceptan como atajo global del overlay.                     |
| `AJU-H9`  | G4       | «How often» de Backups, con las copias apagadas, parece activo y no responde.        |
| `AJU-H10` | G4       | La copia manual de la base se llama con la hora en UTC y milisegundos.               |
| `AJU-H11` | G4       | El inventario del bucket desaparece al salir de Saves y enseña números internos.     |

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

## AJU-H6 · La hora de muestra de «Time format» se queda parada

- Tipo y gravedad: Roce · G4
- Caso: `AJU-18`
- Pasos: abrir Settings › General y dejarla abierta unos minutos.
- Esperado: que la muestra no parezca un reloj vivo, o que avance.
- Ocurre: la muestra (22:52) no se movió en unos 13 minutos mientras la barra del juego y el reloj de Windows iban por las 23:05. Junto a «12 h / 24 h» parece la hora actual y está equivocada.
- Evidencia: `m2-aju2-22a/t3.png`, `m2-aju2-21/t6.png`
- Se repite: siempre (se fija al abrir la sección)
- Estado: abierto

## AJU-H7 · Un atajo rechazado no dice por qué

- Tipo y gravedad: Roce · G4
- Caso: `AJU-33`
- Pasos: en «Shortcut», pulsar el botón y teclear «O», Ctrl solo y Ctrl+Flecha arriba.
- Esperado: un texto que diga qué hace falta (un modificador más una letra, un número, F1 a F24 o Espacio).
- Ocurre: el botón sigue en «Press a combo…» sin ningún mensaje; la persona no sabe si la tecla no llegó o si no vale.
- Evidencia: `m2-aju2-32`
- Estado: abierto

## AJU-H8 · Shift+Espacio y Alt+F4 se aceptan como atajo global

- Tipo y gravedad: Fallo · G3 (hermano de `AJU-H1`)
- Caso: `AJU-35` (y de paso `AJU-33`)
- Pasos: en «Shortcut», grabar Shift+Espacio y luego Alt+F4.
- Esperado: rechazar combos que solo llevan Shift y combos del sistema, o avisar.
- Ocurre: los dos se aceptan sin aviso («Shift + Space», «Alt + F4»). Shift+Espacio se escribe en cualquier campo de texto; Alt+F4 es el cierre de ventanas. En la prueba, con el juego en primer plano a los 15 s de lanzarlo, Alt+F4 cerró el juego: no se vio que el atajo lo secuestrara, pero tampoco hay garantía de que el atajo ya estuviera registrado.
- Evidencia: `m2-aju2-35`
- Estado: abierto

## AJU-H9 · «How often» parece activo cuando las copias están apagadas

- Tipo y gravedad: Roce · G4
- Caso: `AJU-138`
- Pasos: Settings › Backups, «Keep» en «Turned off».
- Esperado: «How often» atenuado y deshabilitado de verdad.
- Ocurre: se ve igual que antes (opacidad 1), no lleva `disabled`, sigue en el orden de Tab y no responde al ratón (`pointer-events: none`). No se probó si el teclado lo cambia.
- Evidencia: `m2-aju2-138`
- Estado: abierto

## AJU-H10 · La copia manual se llama con la hora en UTC y milisegundos

- Tipo y gravedad: Roce · G4
- Caso: `AJU-130`
- Pasos: Settings › Backups, «Back up now», elegir una carpeta.
- Esperado: un nombre como el de las copias automáticas (`Afterplay2-2026-12-01_09-27.db`), con la hora local.
- Ocurre: `Afterplay2-manual-2026-12-01T22-22-59-779Z.db`, con la hora en UTC (en la máquina eran las 23:22) y milisegundos. Largo, y con una hora que no es la de la persona.
- Evidencia: `m2-aju2-130`
- Estado: abierto

## AJU-H11 · El inventario del bucket desaparece y enseña números internos

- Tipo y gravedad: Roce · G4
- Casos: `AJU-79`, `AJU-75`
- Pasos: Settings › Saves, «Read the bucket», ir a Home y volver.
- Ocurre: el inventario se pierde y hay que volver a leer el bucket. Los juegos que la instalación no conoce salen como «Not in your library (save key NNNNNN)», con un número interno que no dice nada a la persona.
- Evidencia: `m2-aju2-75`
- Estado: abierto

## Casos mal especificados

- `AJU-48` dice «los juegos de P1»: en esta máquina el total de cada barra cuenta biblioteca más Plan (45).
- `AJU-67` espera que Saltmarsh Tales y Tidewatch salgan casados con «{n} files · {tamaño}»: ludusavi solo conoce juegos de su manifiesto y el banco no trae uno propio; salen «0 matched».
- `AJU-131` pide provocar «Ya existe una copia con ese nombre»: el nombre lleva milisegundos y no se puede repetir desde la pantalla.
- `AJU-83`, `AJU-118`, `AJU-121` y `AJU-47` parten de un estado sin claves; con las claves reales puestas no se pueden ejecutar tal cual (N/A).
