# Resultados del capítulo 25 · Settings (`AJU`)

Fecha: 2026-12-01 · Compilación: `2.0.0-playtest.9` · Máquina: `afterplay-playtest-2` · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-01\m2-aju-*`

**Estado: parcial.** Se ejecutó una parte pequeña del capítulo; el resto queda para una segunda pasada que empiece en `AJU-05`.

## Cuentas

| Concepto           | Casos                  |
| ------------------ | ---------------------- |
| Casos del capítulo | 153                    |
| Ejecutados         | 32                     |
| OK                 | 28                     |
| FALLA              | 2 (`AJU-34`, `AJU-62`) |
| ROCE               | 2 (`AJU-54`, `AJU-63`) |
| BLOQ               | 0                      |
| N/A                | 0                      |
| No ejecutados      | 121                    |

Nota de método: `config.json` y `credentials.json` de la máquina no se leen (regla de la prueba), así que las comprobaciones «`config.json` guarda…» se hicieron solo por la pantalla y por reabrir la sección.

## Resultados

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                  | Evidencia                          |
| --------- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `AJU-01`  | 2   | OK           | El engranaje abre `#/settings/general`; h1 «Settings», h2 «General».                                                                                          | `m2-aju-01-nav`                    |
| `AJU-02`  | 2   | OK           | `#/settings` pasa a `#/settings/general`. («Atrás» no se probó.)                                                                                              | `m2-aju-01-nav`                    |
| `AJU-03`  | 3   | OK           | `#/settings/xyz` enseña General; consola del conductor vacía.                                                                                                 | `m2-aju-01-nav`                    |
| `AJU-04`  | 2   | OK           | Las diez secciones pintan su h2 y su frase literal, en orden. (La píldora del índice no se miró.)                                                             | `m2-aju-01-nav`                    |
| `AJU-06`  | 3   | OK           | Pie: «Afterplay 2.0.0-playtest.9» y «AP-PLAYTEST-2 · this PC».                                                                                                | `m2-aju-01-nav`                    |
| `AJU-15`  | 1   | OK           | «24 h» elegido; muestra 21:33.                                                                                                                                | `m2-aju-03-general`                |
| `AJU-16`  | 1   | OK           | Con «12 h» la muestra pasa a 9:33 PM y Sessions enseña horas AM/PM sin recargar. (Home, ficha y heatmap no se miraron.)                                       | `m2-aju-03-general`                |
| `AJU-19`  | 2   | OK           | Desplegable: Never, After 1 minute, After 2 minutes, After 3 minutes, After 5 minutes, After 10 minutes, After 30 minutes.                                    | `m2-aju-05-ambient`                |
| `AJU-24`  | 2   | OK           | «After 1 minute» se queda al elegirlo.                                                                                                                        | `m2-aju-04-ambient`                |
| `AJU-27`  | 1   | OK           | Con el interruptor apagado no hay fila «Shortcut».                                                                                                            | `m2-aju-06-overlay`                |
| `AJU-28`  | 2   | OK           | Al encender sale «Shortcut», el texto «Works only while a game is running. Click the combo and press a new one to change it.» y «Ctrl + Shift + Space».       | `m2-aju-06-overlay`                |
| `AJU-29`  | 2   | OK           | Pulsar el botón lo pone en «Press a combo…».                                                                                                                  | `m2-aju-06-overlay`                |
| `AJU-30`  | 2   | OK           | Ctrl+Alt+O deja «Ctrl + Alt + O».                                                                                                                             | `m2-aju-06-overlay`                |
| `AJU-31`  | 2   | OK           | Esc mientras graba vuelve al atajo anterior.                                                                                                                  | `m2-aju-06-overlay`                |
| `AJU-34`  | 2   | FALLA AJU-H1 | Shift+A se acepta como atajo global («Shift + A») sin aviso.                                                                                                  | `m2-aju-06-overlay`                |
| `AJU-48`  | 2   | OK           | «Ratings 36 of 45», «Summaries 44 of 45», «Release dates 43 of 45», «Steam tags 36 of 38», «HowLongToBeat times 37 of 45» (45 = biblioteca más Plan).         | `m2-aju-02-paginas`                |
| `AJU-52`  | 2   | OK           | «255 MB across 2,014 files», barra Covers/Heroes/Achievements/Screenshots y «246 MB reclaimable».                                                             | `m2-aju-08-imagenes`               |
| `AJU-54`  | 2   | ROCE AJU-H3  | «Clean up» borra sin preguntar; sale «Freed 246 MB» y a los pocos segundos «All in use»; el total baja a 9 MB. No se midió la carpeta en disco.               | `m2-aju-08-imagenes`               |
| `AJU-55`  | 1   | OK           | Tras la limpieza, Home (42 imágenes) y Library (38 tarjetas) no tienen ninguna imagen rota.                                                                   | `m2-aju-09-portadas`, `m2-aju-10b` |
| `AJU-59`  | 2   | OK           | «No emulators yet. Add the first one with the form.» y el formulario con «Name» y «Executable».                                                               | `m2-aju-02-paginas`                |
| `AJU-60`  | 2   | OK           | «Add emulator» deshabilitado con el formulario vacío.                                                                                                         | `m2-aju-11-emu`                    |
| `AJU-61`  | 1   | OK           | Con un ejecutable del banco aparece la fila con nombre y ruta. (No se lanzó el emulador.)                                                                     | `m2-aju-13-emu`                    |
| `AJU-62`  | 2   | FALLA AJU-H2 | Una ruta inexistente se acepta y se lista sin ningún aviso.                                                                                                   | `m2-aju-13-emu`                    |
| `AJU-63`  | 2   | ROCE AJU-H3  | «Remove …» quita la fila al instante, sin confirmación ni «Undo».                                                                                             | `m2-aju-14-emu`                    |
| `AJU-109` | 2   | OK           | «Not paired.», su texto y «Pair this PC…»; el formulario está plegado.                                                                                        | `m2-aju-02-paginas`                |
| `AJU-110` | 2   | OK           | Al abrir salen «Hub address», «Pairing code», «Pair» y «Cancel».                                                                                              | `m2-aju-17-sync`                   |
| `AJU-116` | 3   | OK           | «Cancel» pliega el formulario.                                                                                                                                | `m2-aju-18-sync`                   |
| `AJU-122` | 2   | OK           | Narrador: Friend / Chronicler / Deadpan con su frase de ejemplo y «Changes how new stories sound. Stories already written keep their voice.». (No se cambió.) | `m2-aju-02-paginas`                |
| `AJU-128` | 2   | OK           | `#/settings/talk` enseña su frase.                                                                                                                            | `m2-aju-01-nav`                    |
| `AJU-129` | 1   | OK           | «Keep 5» y «Every day».                                                                                                                                       | `m2-aju-15-copias`                 |
| `AJU-139` | 2   | OK           | «Keep 20» y «Every 6 hours» siguen tras ir a About y volver.                                                                                                  | `m2-aju-16-copias`                 |
| `AJU-142` | 3   | OK           | «Afterplay», versión, «Your games, your time, on every PC.», «Version», «This PC», «Data folder» y «Open».                                                    | `m2-aju-18-sync`                   |

## Casos no ejecutados

| Casos                                                                               | Motivo                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AJU-05`, `07` a `14`, `17`, `18`, `20` a `23`, `25`, `26`, `32`, `33`, `35` a `37` | no ejecutado: no se llegó (`AJU-11` a `14` y `20` a `23` además piden canal C y reinicios).                                                                                                                                                |
| `AJU-38` a `47`, `49` a `51`, `53`, `56` a `58`                                     | no ejecutado: añadir o quitar carpetas pasa por el selector nativo de Windows (BLOQ para el conductor); el resto, no se llegó. `AJU-47` no aplica con las claves de IGDB puestas.                                                          |
| `AJU-64` a `108`                                                                    | no ejecutado: Saves y Integrations; los casos que tocan claves, proveedor de almacenamiento, exportar o importar claves son «no ejecutado: toca claves»; `AJU-72`, `80` a `82` piden preparar la máquina; `AJU-74` a `78` tocan el bucket. |
| `AJU-111` a `115`, `117`                                                            | no ejecutado: Sync; `AJU-115` es «no ejecutado: necesita hub». Los mensajes de dirección no se alcanzaron porque «Pair» sigue deshabilitado con un código corto.                                                                           |
| `AJU-118` a `121`, `123` a `127`                                                    | no ejecutado: logros e historias; `AJU-126` gasta (IA).                                                                                                                                                                                    |
| `AJU-130` a `138`, `140`, `141`                                                     | no ejecutado: copias de la base (la copia manual abre un selector nativo; las automáticas piden reloj o reinicios).                                                                                                                        |
| `AJU-143` a `153`                                                                   | no ejecutado: About, persistencia y bordes de reloj («no ejecutado: reloj» para `AJU-149` a `153`).                                                                                                                                        |

## Ajustes cambiados y devueltos a su valor

| Ajuste                     | Valor original       | Cambio                     | Restaurado                                                                              |
| -------------------------- | -------------------- | -------------------------- | --------------------------------------------------------------------------------------- |
| Time format                | 24 h                 | 12 h                       | Sí, 24 h (21:33).                                                                       |
| Ambient mode › Start after | After 3 minutes      | After 1 minute             | Sí, After 3 minutes.                                                                    |
| In-game overlay            | apagado              | encendido                  | Sí, apagado.                                                                            |
| Overlay shortcut           | Ctrl + Shift + Space | Ctrl + Alt + O y Shift + A | Sí, Ctrl + Shift + Space.                                                               |
| Emulators                  | 0                    | 2 emuladores               | Sí, 0.                                                                                  |
| Backups › Keep / How often | Keep 5 / Every day   | Keep 20 / Every 6 hours    | Sí, Keep 5 / Every day.                                                                 |
| Images (caché)             | 255 MB               | «Clean up»                 | No se puede devolver: es una caché; se rellena al ver las imágenes (9 MB tras limpiar). |

## Estado en que queda la máquina

- Afterplay `2.0.0-playtest.9` abierta con el puerto del conductor, en Settings › About, ventana a su tamaño de serie.
- Todos los ajustes de la tabla anterior en su valor original; ninguna clave tocada.
- Sin reglas de cortafuegos de la prueba. Raíz de escaneo: solo `C:\Juegos`. Sin carpetas temporales.
- 38 juegos en la biblioteca (37 más un juego añadido A), 7 en el Plan. Ningún juego del banco en marcha; el `.ini` de Tidewatch está como estaba.
- Primera pasada pendiente de completar: reanudar en `AJU-05`.
