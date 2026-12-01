# Confirmaciones sobre 2.0.0-playtest.9 (máquina 2)

Fecha: 2026-12-01 · Compilación instalada: `2.0.0-playtest.9` · Máquina: `afterplay-playtest-2` · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-01\m2-v9-*`

Estado: **parcial**. Ver las filas «no ejecutado» y «BLOQ». La galería del dueño (`m2-v9-galeria`) no se produjo.

| Hallazgo                         | Resultado            | Lo observado                                                                                                                                                                                                                                                                | Evidencia                                                      |
| -------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| HOM-H3 (DUE-1)                   | confirmado arreglado | «Set it down» sobre un juego normal en mano lo deja en On Hold; la línea de estado dice «… is On Hold. It leaves the shelf and stays in your library.»; el último evento de estado en la base es `on_hold`. Devuelto a Playing desde su ficha.                              | `m2-v9-03d-setdown`, `m2-v9-03h-status`                        |
| ALT-10                           | confirmado arreglado | Con «watch tide» escrito, Esc, clic fuera, «Cancel» y la X («Close») cierran el diálogo y al reabrir el texto sigue. «Start over» lo vacía y tras cerrar y reabrir sigue vacío.                                                                                             | `m2-v9-05-alta10`, `m2-v9-05b`, `m2-v9-05c`, `m2-v9-06-alta12` |
| ALT-12                           | confirmado arreglado | Con las palabras al revés de un juego de la biblioteca (dos palabras), Ctrl K lo encuentra (también en «Not in Afterplay yet» con su versión del catálogo) y el filtro de Library deja 1 tarjeta.                                                                           | `m2-v9-06-alta12`                                              |
| ALT-2                            | confirmado arreglado | Con el catálogo cortado, tras la primera pulsación el diálogo ya tiene 4 marcas de esqueleto.                                                                                                                                                                               | `m2-v9-07-alta13`                                              |
| ALT-13                           | confirmado arreglado | Con una regla de cortafuegos que bloquea la salida de la app, «Couldn't reach the catalog — check your connection and try again.» aparece 2,0 s después de empezar a teclear.                                                                                               | `m2-v9-07-alta13`                                              |
| ALT-32                           | confirmado arreglado | Tamaño de serie y 1000×700: la etiqueta «Change» de la carátula queda debajo de la miniatura, y «Choose hero» debajo del hueco del héroe.                                                                                                                                   | `m2-v9-20-form`, `m2-v9-21-minimo`                             |
| ALT-33                           | confirmado arreglado | «1e», «-» y «.» en el gasto muestran «Enter the amount as a plain number, like 19.99.», el campo queda `aria-invalid` y «Add to library» deshabilitado.                                                                                                                     | `m2-v9-22-gasto`, `m2-v9-23-gasto`, `m2-v9-23b-gasto`          |
| ALT: «12,5»                      | confirmado arreglado | Sin mensaje; al añadir, `spend_events` guarda 12.5 EUR (juego añadido A).                                                                                                                                                                                                   | `m2-v9-25-anadir`                                              |
| ALT: `.lnk` roto / ruta tecleada | confirmado arreglado | Un `.lnk` cuyo destino no existe: «This shortcut opens …, which isn’t on this PC any more. Choose the game’s .exe instead.» y el botón de añadir queda deshabilitado. Una ruta tecleada inexistente solo avisa («Afterplay can’t find this file right now…») y deja añadir. | `m2-v9-24-lnk`                                                 |
| ARM-H14                          | confirmado arreglado | 320 caracteres + Tab + Enter: «That’s too long to ask — keep it under 300 characters.», sin llamada a la IA.                                                                                                                                                                | `m2-v9-28-ask`                                                 |
| PLN-H1                           | confirmado arreglado | La lente «Shortest» lleva la explicación «how long is each one?» y no hay «tonight» en ningún punto del DOM de Plan. (El globo no se pudo hacer aparecer con el ratón del conductor: se leyó en el DOM.)                                                                    | `m2-v9-13d`                                                    |
| PLN-H2                           | confirmado arreglado | Con «Best rated» elegida, abrir una entrada y volver con Atrás deja «Best rated»; ir a Home y volver deja «Just added» (la última elegida).                                                                                                                                 | `m2-v9-14-lente3`                                              |
| PLN-H5                           | confirmado arreglado | En Upcoming, con una sola plataforma encendida, ese chip queda `aria-disabled` y se ve «At least one platform stays on». Se volvieron a encender todas.                                                                                                                     | `m2-v9-18-plat`                                                |
| PLN-H6                           | confirmado arreglado | En la ficha de una entrada del Plan, Esc cierra el visor de tráiler.                                                                                                                                                                                                        | `m2-v9-16-trailer`                                             |
| PLN-H12 / ARM-H20                | confirmado arreglado | Con la red cortada, «Refresh data» enseña «Couldn’t refresh — data kept as it was. No connection — couldn’t reach IGDB or Steam. Check your connection and try again.»: una frase, sin IP ni código.                                                                        | `m2-v9-09-refresco`                                            |
| BIB-H24                          | confirmado arreglado | El control de estado de un juego Unplayed se abre sin nada elegido, con «Pick the new status to save it.» y «Save status» deshabilitado.                                                                                                                                    | `m2-v9-26-estado`                                              |
| BIB-H31                          | confirmado arreglado | `#/games/<id de una entrada del Plan>` pasa a `#/plan/<id>` y `#/plan/<id de un juego de la biblioteca>` pasa a `#/games/<id>`.                                                                                                                                             | `m2-v9-27-redir`                                               |

| BIB-H13 | **sigue fallando** (V9-1) | Cinco partidas de un juego del banco que se cierra solo a los 2 s (registro del juego falso: 2,1 s cada una). Solo la primera cerró su sesión sola (sesión de 3,1 s; «Playing now» desapareció a los 3,3 s). En las otras cuatro la sesión siguió abierta (cronómetro corriendo, «Stop» visible) hasta que la cerré a mano a los 23 s, 25 s, 25 s y 105 s. | `m2-v9-30-play1`, `m2-v9-30-play2`, `m2-v9-32-play3`…`5`, `m2-v9-31` |
| BIB-H33 | confirmado arreglado (parcial) | En el visor de capturas de la ficha de una entrada del Plan, Esc lo cierra y las flechas cambian de captura (3/6 y 2/6). No se repitió en la ficha de un juego de la biblioteca. | `m2-v9-16-trailer` |
| ESC-H4 | confirmado arreglado | En «Scan your folders», las carpetas que no se parecen a nada del catálogo (dos del banco) dicen «No match found — did you mean one of these? Open to see them» en vez de un acierto confiado. | `m2-v9-36-scan` |
| BIB-H16 | no ejecutado | No se llegó a esta tanda (se priorizó la parte de Settings). | — |
| ARM-H8 | BLOQ | El aviso de sesión cerrada no apareció tras cerrarse sesiones de 8 s y 23 s lanzadas desde fuera (el aviso solo sale para sesiones que llegan a cierto mínimo; no se localizó cuál). Sin aviso no hay «Beaten» que deshacer. | `m2-v9-34-toast`, `m2-v9-35-toast` |
| ESC-H1, H2, H3, H5, H6 | BLOQ | Añadir o quitar raíces de escaneo pasa por el selector de carpetas nativo de Windows, que el conductor no maneja. | — |
| PLN-H7, H11, H13 | no ejecutado | Sin tiempo en esta tanda. (En Plan se vio «49 hours ahead · across 7 games on your Plan · 3 without an estimate»: el contador dice qué cuenta.) | — |
| Galería para el dueño | no ejecutado | Ver el final. | — |
| ARM-H8 (segunda pasada) | confirmado arreglado | Tidewatch (juego del banco) en Playing, lanzado desde fuera con `--exitAfter=15`: el aviso «Session ended» sale al cerrarse la sesión (cerrada por `owner`, `startedBy` `watcher`). «Beaten» → «Marked as Beaten» + «Undo»; «Undo» → el aviso vuelve a «How did it end? Beaten Dropped», el evento `completed` queda con `syncDeleted` puesto, el estado de la ficha sigue en «Playing since 1 Dec» y la sesión sigue cerrada (`endedAt` puesto; no hay sesión abierta nueva). | `m2-v9g-10`, `m2-v9-galeria/12-aviso-sesion-undo-*` |
| Aviso de sesión cerrada: cuándo sale | respuesta (ver «Cuándo sale el aviso» abajo) | Sale siempre que el vigilante cierra la sesión porque el proceso del juego terminó, sea cual sea la duración (de 8 s a 223 s), con la ventana a la vista. No sale al cerrar con el botón «Stop» (cierra el usuario). Con la ventana minimizada sale una notificación de Windows. | `m2-v9g-t`, `m2-v9g-t2`, `m2-v9g-t3` |
| BIB-H16 (segunda pasada) | confirmado arreglado | Un enlace dentro de la nota de un juego (`https://example.com/`, creado con el botón de enlace del editor) se pinta como `<a target="_blank" rel="noreferrer noopener">`. Al pulsarlo se abre Edge en la máquina con esa página; la ventana de Afterplay conserva su ruta (`#/games/<id>`) y su título «Afterplay», y solo tiene su página. Edge se cerró después y la nota se vació. | `m2-v9g-21` (`vm-navegador.png`, `vm-navegador2.png`) |
| PLN-H11 | confirmado arreglado | Se recorrieron las 45 fichas (38 de la biblioteca y 7 del Plan): en ninguna sale «About N weeks…». Las tres fichas que dicen «week» lo hacen dentro del resumen del juego. (Aparte, en Home sale «About 390 and a half weeks to the credits» y «About 228 weeks to the credits» bajo el título del juego en mano: ver V9-2.) | `m2-v9g-22` |
| PLN-H13 | no reproducible | Ningún juego de la biblioteca ni del Plan guarda un id de SteamGridDB inválido (los 43 que lo tienen son enteros positivos). Lo más cercano: en «Change cover / hero» de un juego, «12ab» saca «Enter the ID as a whole number above 0, like 5219.», «Save changes» queda apagado; «Clear» vacía el campo y «Save changes» vuelve a estar activo; «Cancel» no toca el id guardado. | `m2-v9g-23` |
| BIB-H33 (juego de la biblioteca) | confirmado arreglado | En el visor de capturas de la ficha de un juego de la biblioteca: se abre en «1 / 5», ArrowRight pasa a «2 / 5» y «3 / 5», ArrowLeft vuelve a «2 / 5» y Esc lo cierra (la ruta no cambia). Ver V9-3: las cinco capturas salen como imagen rota. | `m2-v9g-24` |

## V9-1 · Una sesión de un juego que se cierra a los 2 s no se cierra sola

- Tipo y gravedad: Fallo · G1 (cuenta mal el tiempo: 23 s, 25 s, 105 s en vez de 2 s).
- Caso: BIB-H13 sobre `2.0.0-playtest.9`.
- Pasos: 1. En la ficha de un juego vinculado a un ejecutable del banco que se cierra a los 2 s (fichero `.ini` junto al `.exe` con `exitAfter=2`), pulsar Play. 2. Esperar 15 s mirando «Playing now» y el cronómetro.
- Esperado: «Playing now» desaparece en ~5 s y la sesión dura lo que vivió el juego.
- Ocurre: 4 de 5 veces la sesión queda abierta hasta pulsar «Stop». El filtro de `[watcher]` en la consola del proceso principal solo muestra `[adopt]`/`[stop]` de la primera y de una partida lanzada desde fuera; de las otras cuatro no hay ninguna línea.
- Evidencia: `m2-v9-32-play3`…`5`, `m2-v9-31` (captura con el cronómetro en marcha y el juego ya cerrado).
- Se repite: 4 de 5.
- Estado: abierto.

## Cuándo sale el aviso de sesión cerrada (2.0.0-playtest.9)

Medido con Tidewatch, Mothlight y los otros dos juegos del banco, con la ventana de Afterplay a la vista y sin otra instancia del mismo ejecutable en marcha:

| Condición                                                    | ¿Aviso?                                          | Detalle                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Juego en Playing, lanzado desde fuera, cierra solo a los 8 s | sí                                               | A los 9 s de lanzarlo.                                                                                                   |
| Lo mismo a 10, 12, 15, 20, 25 s                              | sí                                               | Siempre en cuanto el vigilante cierra la sesión (≤ 5 s tras salir el proceso).                                           |
| Tres juegos a la vez, de 200 a 220 s                         | sí                                               | Tres avisos seguidos; cada uno retira al anterior (solo se ve el último). Salió «Your longest session ever» en los tres. |
| Sesión empezada con «Play» de la ficha y el proceso termina  | sí                                               | Cerrada por `owner`, aviso a los 0,8 s de matar el juego.                                                                |
| Juego en Unplayed, lanzado desde fuera (12 s)                | sí                                               | El vigilante lo pasó a Playing él solo (se devolvió a Unplayed borrando esa entrada del historial).                      |
| Sesión empezada con «Play» y cerrada con el botón «Stop»     | no                                               | Cierra el usuario (`closedBy` = `user`); tampoco sale cuando el proceso muere después.                                   |
| Ventana minimizada                                           | no en la ventana; sí una notificación de Windows | «Tidewatch · under 1m played», vista en la pantalla de la máquina. Al restaurar la ventana no hay aviso.                 |
| Ventana con o sin foco                                       | sí                                               | El juego falso abre su propia ventana, así que Afterplay perdía el foco mientras jugaba.                                 |

Con un juego en Playing, el aviso ofrece «Beaten» y «Dropped» (nada más).

Por qué no salió en la tanda anterior: las dos sesiones de 8 s y 23 s de esa tanda fueron `startedBy` = `play` y `closedBy` = `user` (se cerraron con «Stop»), no por la salida del proceso; no era cuestión de duración. Además, en esta tanda había un proceso de Tidewatch vivo desde las 20:29 (de la tanda anterior), sin sesión abierta: mientras un proceso del mismo ejecutable siga vivo, otra partida lanzada desde fuera no abre sesión nueva. Tras pulsar «Stop» con el juego aún vivo, el vigilante tampoco abrió una sesión nueva para ese proceso (tres sesiones seguidas, ninguna de más). Esto puede explicar parte de V9-1 (cuatro de cinco partidas que no se cerraron solas), pero no se pudo comprobar con las cinco partidas originales, así que V9-1 se deja como estaba.

## V9-2 · «About N weeks to the credits» sale en Home con cifras absurdas

- Tipo y gravedad: Roce · G3 (lo que PLN-H11 quería evitar en las fichas sigue saliendo en Home).
- Pasos: 1. Con un juego en mano que tenga muy pocas horas jugadas, abrir Home. 2. Leer la frase bajo el título del juego.
- Esperado: una cifra razonable o ninguna.
- Ocurre: «1% of the usual 9 hours. About 228 weeks to the credits.» (juego del banco vinculado a Lantern Hollow) y «0% of the usual 16 hours. About 390 and a half weeks to the credits.» (juego del banco vinculado a Saltmarsh Tales).
- Evidencia: `m2-v9-galeria/12-aviso-sesion-undo-normal.png`, `m2-v9g-12/multi.png`.
- Se repite: dos veces, con dos juegos.
- Estado: abierto.

## V9-3 · Capturas y carátulas faltan tras «Clean up» de Images y no se vuelven a bajar

- Tipo y gravedad: Fallo · G2.
- Caso: `AJU-54`/`AJU-55` de `25-settings.md` (ahí se dio por bien porque solo se miraron Home y Library).
- Pasos: 1. Con la caché ya limpiada por «Clean up» (tanda anterior), abrir Plan › Upcoming. 2. Abrir una ficha de la biblioteca y su visor de capturas. 3. Abrir Add game › Scan your folders.
- Esperado: las imágenes que faltan se vuelven a bajar al verlas (lo dice el propio caso).
- Ocurre: 72 de las 75 imágenes de Upcoming salen rotas, las cinco capturas del visor de una ficha salen rotas (`1 / 5` con cinco miniaturas vacías) y la carátula del juego propuesto por el escaneo sale rota. Las peticiones `afterplay-image://…/covers/<hash>.webp` fallan porque el fichero ya no está en la carpeta `covers` (comprobado con `dir` en la máquina). Pulsar «Refresh» en Upcoming («loaded just now») y volver a la pantalla no lo arregla. La consola del renderizador saca un `Failed to load resource: net::ERR_UNEXPECTED` por imagen.
- Evidencia: `m2-v9g-17/u3.png`, `m2-v9g-24/v1.png`, `m2-v9g-16/s.png`.
- Se repite: todas las pantallas probadas.
- Estado: abierto. (La causa «Clean up» es una deducción: los ficheros no existen y la limpieza de la tanda anterior borró 246 MB «reclaimable»; no se probó con otra máquina.)

## Estado en que queda esta tanda

Tidewatch (juego del banco) restaurado a Playing y su `.ini` a su contenido original; el juego añadido A (con 12,5 € de gasto) queda en la biblioteca. Sin reglas de cortafuegos. Ventana a su tamaño de serie.
