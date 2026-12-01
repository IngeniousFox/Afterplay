# Afterplay 2.0 — la prueba a fondo: hallazgos

Lo que la prueba encuentra: fallos, roces e ideas. El plan está en [`README.md`](README.md); la gravedad se define en su §7.5 y el formato de cada ficha en su §7.6.

Reglas de este fichero:

- Un hallazgo no se borra: se cierra. Su número no se reutiliza.
- Ni títulos de juegos reales ni datos personales (plan §2.3). Un juego real del catálogo se describe por su tipo o por su número de catálogo.
- Las capturas viven fuera de git, en `D:\AfterplayPlaytest\salida\`; aquí va la ruta relativa a esa carpeta.
- Las sospechas de causa se marcan como sospecha hasta que el arreglo las confirme.

## Cómo leer este índice

Este fichero reúne **todos** los hallazgos de la prueba, de todos los capítulos, con su estado real a fecha de 2026-12-01. Cada hallazgo tiene un solo estado, y son cuatro los que cuentan:

- **arreglado y comprobado**: hay un commit que lo arregla y un fichero de resultados que registra una pasada real, con la app instalada en una máquina de pruebas, en una compilación que lleva ese arreglo.
- **arreglado, sin comprobar**: el commit existe, pero ninguna pasada con la app instalada lo ha repetido todavía. Las pruebas unitarias o e2e de la máquina de desarrollo no cuentan como comprobación.
- **en curso**: el dueño lo aprobó o un agente lo está arreglando ahora y aún no hay commit.
- **abierto**: sin arreglo ni encargo.

Además hay tres estados que cierran un hallazgo sin arreglo: **aceptado** (el dueño decidió dejarlo como está), **aplazado** (se decide después de la pasada entera) e **informe** (solo se describe, no se arregla).

**Un hallazgo no está cerrado hasta que se ha comprobado en la app instalada.**

Los ids son los de cada capítulo: `H-nnn` y `N-1` (seguimiento), `ARM-Hn`, `ALT-n`, `ESC-Hn`, `BIB-Hn` y `DUE-1`. Los de los capítulos 11 a 14 son provisionales (su ficha está en `resultados/`) y no tienen `H-nnn`. Las compilaciones se escriben `.N` por `2.0.0-playtest.N`; según el encargo, `.2` = `0a10d44`, `.4` = `e8d4ade`, `.5` = `9212314`, `.6` = `93a2a59a`, `.7` = `171e3b6b` y `.8` = `2686f49c`, y `.3` (`eea367d`) se deduce del orden. La bitácora instala la `.4` sobre la `.1`: la `.2` y la `.3` no pasaron por la máquina de pruebas, así que lo de `0a10d44` y `eea367d` se comprobó por primera vez en la `.4`.

### Recuento por capítulo

| Capítulo       | Total | Arreglados en `v2` | De ellos, comprobados en la app instalada | En curso | Abiertos | Aceptado, aplazado o informe |
| -------------- | ----- | ------------------ | ----------------------------------------- | -------- | -------- | ---------------------------- |
| 11 Armazón     | 19    | 17                 | 0                                         | 2        | 0        | 0                            |
| 12 Alta        | 33    | 25                 | 24                                        | 6        | 1        | 1                            |
| 13 Escaneo     | 6     | 0                  | 0                                         | 5        | 0        | 1                            |
| 14 Biblioteca  | 21    | 0                  | 0                                         | 19       | 1        | 1                            |
| 15 Home        | 1     | 0                  | 0                                         | 1        | 0        | 0                            |
| 16 Seguimiento | 15    | 14                 | 13                                        | 0        | 0        | 1                            |
| **Total**      | 95    | 56                 | 37                                        | 33       | 2        | 4                            |

Por estado: 37 arreglados y comprobados, 19 arreglados sin comprobar, 33 en curso, 2 abiertos, 1 aceptado, 2 aplazados y 1 informe.

### Decisiones del dueño del 2026-12-01

| Decisión                                                                                         | Hallazgos que toca                   | Estado                 |
| ------------------------------------------------------------------------------------------------ | ------------------------------------ | ---------------------- |
| Se acepta tal cual: un proceso huérfano de la carpeta del juego cuenta como el juego             | H-014                                | aceptado               |
| Un juego En pausa (On Hold) que se vuelve a jugar pasa a Playing: es lo previsto                 | nota de `16-seguimiento-v5.md`       | sin ficha, no es fallo |
| Se aplazan hasta acabar la pasada entera los hallazgos de vocabulario                            | ALT-19, BIB-H23                      | aplazado               |
| Aprobado, se está implementando: ningún borrador perdido al cerrar un diálogo                    | ALT-10, BIB-H4                       | en curso               |
| Aprobado, se está implementando: búsqueda por palabras en cualquier orden                        | ALT-12                               | en curso               |
| Aprobado, se está implementando: carga y reintento de la búsqueda del catálogo                   | ALT-2, ALT-13                        | en curso               |
| Aprobado, se está implementando: un solo formato de fecha                                        | ALT-29 (el resto), BIB-H22           | en curso               |
| Aprobado, se está implementando: la etiqueta de la carátula fuera de la imagen                   | ALT-32                               | en curso               |
| Aprobado, se está implementando: la coma como separador decimal                                  | sin ficha propia; roza ALT-33        | en curso               |
| Aprobado, se está implementando: Deshacer tras Beaten o Dropped desde el toast                   | ARM-H8                               | en curso               |
| Aprobado, se está implementando: mensaje de texto largo en «Ask your library»                    | ARM-H14                              | en curso               |
| Aprobado, se está implementando: cerrar la sesión si se edita un juego en marcha a terminado hoy | sin ficha (pendiente de la bitácora) | en curso               |
| Fallo que encontró el dueño: en Home, «Set it down» deja en Resting un juego que no es endless   | DUE-1                                | en curso               |

## Índice de todos los hallazgos

Ordenado por capítulo, después por gravedad (G1 primero) y después por id. Columna «Ficha»: `HALLAZGOS` = este fichero, más abajo; `11-hallazgos` = `resultados/11-armazon-hallazgos.md`; `12-hallazgos` = `resultados/12-alta-hallazgos.md`; `12-v6` y `12-v7` = `resultados/12-alta-v6.md` y `12-alta-v7.md`; `13-hallazgos` = `resultados/13-escaneo-hallazgos.md`; `14-hallazgos` = `resultados/14-biblioteca-hallazgos.md`; `16-v5` = `resultados/16-seguimiento-v5.md`. En «Arreglo» va el commit y la primera compilación que lo lleva. En «Comprobado» va la compilación y el caso o la carpeta de evidencia, o «no» con el motivo.

| Id      | Capítulo       | G   | Título                                                                                       | Estado                   | Arreglo                                   | Comprobado en la app                                                                             | Ficha                               |
| ------- | -------------- | --- | -------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------- |
| ARM-H1  | 11 Armazón     | G1  | La clave de Steam sale en la consola del proceso principal cuando falla la red               | arreglado, sin comprobar | `2686f49c` · .8                           | no: hace falta un fallo de red real en la `.8` (ver lista de abajo)                              | 11-hallazgos                        |
| ARM-H2  | 11 Armazón     | G3  | Una ruta desconocida o una excepción de pintado deja la app sin navegación y sin salida      | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H3  | 11 Armazón     | G3  | Ningún control tiene foco visible con el teclado                                             | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H6  | 11 Armazón     | G3  | Con tres juegos vivos, el tercero no se puede ver ni parar desde «Now playing»               | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H7  | 11 Armazón     | G3  | El toast de sesión cerrada se va a los 15 s aunque estés escribiendo la nota                 | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H8  | 11 Armazón     | G3  | Marcar «Dropped» o «Beaten» desde el toast no tiene «Undo»                                   | en curso                 | — (no está en `2686f49c`)                 | no: sin arreglo todavía                                                                          | 11-hallazgos                        |
| ARM-H9  | 11 Armazón     | G3  | La tecla que despierta el modo ambiente también pulsa el botón enfocado                      | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H10 | 11 Armazón     | G3  | El modo ambiente entra encima de una confirmación («Delete game»)                            | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H11 | 11 Armazón     | G3  | El modo ambiente entra con una sesión de emulador viva                                       | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H13 | 11 Armazón     | G3  | Una consulta sin letras latinas o solo de signos lista toda la biblioteca en Ctrl K          | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H17 | 11 Armazón     | G3  | La nota «Where did you leave it?» de Home tapa el botón «Continue» de la estantería          | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H4  | 11 Armazón     | G4  | Las duraciones menores de una hora salen como «0h 6m»                                        | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H5  | 11 Armazón     | G4  | Una sesión de menos de un minuto se anuncia como «1m»                                        | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H12 | 11 Armazón     | G4  | Ctrl K abre la paleta encima de la confirmación «Delete game»                                | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H14 | 11 Armazón     | G4  | Una pregunta de más de 300 caracteres a «Ask your library» da «Couldn't reach Anthropic»     | en curso                 | — (no está en `2686f49c`)                 | no: sin arreglo todavía                                                                          | 11-hallazgos                        |
| ARM-H15 | 11 Armazón     | G4  | Con clave de Claude, un texto sin coincidencias solo ofrece «Ask your library»               | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H16 | 11 Armazón     | G4  | Volver a Sessions desde una ficha pierde el scroll                                           | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H18 | 11 Armazón     | G4  | «Open game» del toast de una sesión corta no deja ver el destello                            | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ARM-H19 | 11 Armazón     | G4  | El reloj de 12 h pone cero a la izquierda («05:54 PM»)                                       | arreglado, sin comprobar | `2686f49c` · .8                           | no: la `.8` aún no ha pasado por una máquina                                                     | 11-hallazgos                        |
| ALT-11  | 12 Alta        | G1  | «Change» tras elegir desde el escaneo deja la carpeta y el exe del juego anterior            | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt11-d…k` (la red de seguridad del guardado no se pudo provocar)                   | 12-hallazgos                        |
| ALT-7   | 12 Alta        | G2  | La nota de un alta «Unplayed» se pierde en silencio                                          | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt07-a…c` (el campo ya no se ofrece y avisa si hay nota)                           | 12-hallazgos                        |
| ALT-9   | 12 Alta        | G2  | Esc dentro de un desplegable cierra el diálogo y descarta lo escrito                         | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt09-b…d`                                                                          | 12-hallazgos                        |
| ALT-8   | 12 Alta        | G3  | Un doble clic en «Add to library» envía un segundo guardado que falla                        | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt08-14`                                                                           | 12-hallazgos                        |
| ALT-10  | 12 Alta        | G3  | Esc y clic fuera descartan el formulario escrito sin pedir confirmación                      | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 12-hallazgos                        |
| ALT-15  | 12 Alta        | G3  | Un fin anterior al inicio se guarda sin aviso                                                | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt15-a`, `-c`, `-d`                                                                | 12-hallazgos                        |
| ALT-17  | 12 Alta        | G3  | «Add to Plan» deshabilitado sin motivo visible tras un Steam App ID inválido                 | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt17`                                                                              | 12-hallazgos                        |
| ALT-20  | 12 Alta        | G3  | SteamGridDB ID: «-3» se guarda y «2.5» falla con un error técnico                            | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt20`                                                                              | 12-hallazgos                        |
| ALT-21  | 12 Alta        | G3  | Gasto y horas negativos se guardan sin aviso                                                 | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt21`, `m2-v7-alt21b`                                                              | 12-hallazgos                        |
| ALT-22  | 12 Alta        | G3  | El texto de «Add notes» se guarda aunque se desmarque                                        | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alta`, `m2-v7-ficha-dc`                                                             | 12-hallazgos                        |
| ALT-23  | 12 Alta        | G3  | Con la tienda de Steam caída, el respaldo dice «Nothing found»                               | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt23-control`, `m2-v7-alt23-bloqueo`                                               | 12-hallazgos                        |
| ALT-24  | 12 Alta        | G3  | Un acceso directo `.lnk` se acepta como ejecutable y nunca se detecta                        | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt24`, `-24b` (un `.lnk` a un `.exe` inexistente se acepta)                        | 12-hallazgos                        |
| ALT-25  | 12 Alta        | G3  | Con el diálogo abierto al pasar la medianoche, el día nuevo sale deshabilitado               | arreglado, sin comprobar | `171e3b6b` · .7                           | no: hace falta un cambio de reloj real (la `.7` lo dejó «no ejecutado: reloj»)                   | 12-hallazgos                        |
| ALT-1   | 12 Alta        | G4  | Los ejemplos del diálogo nombran juegos comerciales reales                                   | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt03`, `-alt17`, `-alt07-c`, `-alt16-edit`                                         | 12-hallazgos                        |
| ALT-2   | 12 Alta        | G4  | Hueco en blanco de unos 290 ms tras la primera tecla de la búsqueda                          | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 12-hallazgos                        |
| ALT-3   | 12 Alta        | G4  | «Clear search» deja el foco fuera del campo                                                  | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt03`                                                                              | 12-hallazgos                        |
| ALT-4   | 12 Alta        | G4  | En Ctrl K, la fila del catálogo dice «Add to Plan» pero Intro añade a la biblioteca          | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt04`                                                                              | 12-hallazgos                        |
| ALT-5   | 12 Alta        | G4  | En modo Plan la nota se llama «Note · saved to status history»                               | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt17`, `-alt07-c`                                                                  | 12-hallazgos                        |
| ALT-6   | 12 Alta        | G4  | El selector de día muestra el mes en español en una interfaz en inglés                       | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt06`, `-alt15-c`                                                                  | 12-hallazgos                        |
| ALT-12  | 12 Alta        | G4  | Ctrl K no encuentra un juego de la biblioteca por palabras sueltas del título                | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 12-hallazgos                        |
| ALT-13  | 12 Alta        | G4  | Unos 7 s de esqueletos antes del error del catálogo                                          | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 12-hallazgos                        |
| ALT-14  | 12 Alta        | G4  | Las tarjetas extra de «played before» sin fecha guardan la hora del alta con precisión «día» | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt08-14` (base)                                                                    | 12-hallazgos                        |
| ALT-16  | 12 Alta        | G4  | «Change» y «Choose hero» solo aparecen al pasar el ratón                                     | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt16-*` (deja ALT-32)                                                              | 12-hallazgos                        |
| ALT-18  | 12 Alta        | G4  | El aviso de «sin exe» sale en el escaneo pero no en el formulario                            | arreglado y comprobado   | `93a2a59a` · .6                           | `.6`: `m2-v6-alt18`                                                                              | 12-hallazgos                        |
| ALT-19  | 12 Alta        | G4  | Varias palabras para lo mismo en el diálogo                                                  | aplazado                 | —                                         | no: decisión del dueño, tras la pasada entera                                                    | 12-hallazgos                        |
| ALT-26  | 12 Alta        | G4  | El tamaño de la carpeta no se recalcula al escribir otra ruta                                | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt26`                                                                              | 12-hallazgos                        |
| ALT-27  | 12 Alta        | G4  | «Cancel» no se bloquea mientras el botón dice «Adding…»                                      | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alta`                                                                               | 12-hallazgos                        |
| ALT-28  | 12 Alta        | G4  | Los selectores de mes y de año bajan de 1970 sin límite                                      | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt28`, `-alt28c`                                                                   | 12-hallazgos                        |
| ALT-29  | 12 Alta        | G4  | La misma fecha se escribe de dos maneras («April 17, 2024» y «17 Apr 2024»)                  | en curso                 | parte: `171e3b6b` · .7                    | `.7` la parte del alta y la ficha (`m2-v7-alta`, `-ficha-dc`); el resto sigue en curso           | 12-hallazgos                        |
| ALT-30  | 12 Alta        | G4  | Las candidatas de «Choose cover» y «Choose hero image» no tienen nombre accesible            | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt30` (los nombres son ordinales)                                                  | 12-hallazgos                        |
| ALT-31  | 12 Alta        | G4  | «1e3» en el gasto se guarda como 1000                                                        | arreglado y comprobado   | `171e3b6b` · .7                           | `.7`: `m2-v7-alt21`, `-alt21b`                                                                   | 12-hallazgos                        |
| ALT-32  | 12 Alta        | G4  | La franja «Change» tapa la cuarta parte inferior de la carátula                              | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 12-v6                               |
| ALT-33  | 12 Alta        | G4  | Un número a medias («1e», «-») en gasto u horas se lee como vacío y no avisa                 | abierto                  | —                                         | no: sin arreglo ni encargo (la coma decimal aprobada roza esta ficha)                            | 12-v7                               |
| ESC-H2  | 13 Escaneo     | G3  | Las carpetas más allá de la 300.ª no se describen nunca y la pantalla no lo dice             | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 13-hallazgos                        |
| ESC-H1  | 13 Escaneo     | G4  | Con una raíz sin subcarpetas no sale el aviso «No subfolders found there…»                   | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 13-hallazgos                        |
| ESC-H3  | 13 Escaneo     | G4  | Abrir la pantalla de escaneo vincula juegos a carpetas sin avisar                            | en curso                 | —                                         | no: sin arreglo todavía (decisión de diseño)                                                     | 13-hallazgos                        |
| ESC-H4  | 13 Escaneo     | G4  | El catálogo propone como «match» juegos que no tienen que ver con el nombre de la carpeta    | informe                  | —                                         | —                                                                                                | 13-hallazgos                        |
| ESC-H5  | 13 Escaneo     | G4  | Con `C:\` como raíz se proponen `Windows`, `Program Files` y `Users` como juegos             | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 13-hallazgos                        |
| ESC-H6  | 13 Escaneo     | G4  | Con el disco de la raíz fuera, no se dice que la carpeta no se pudo leer                     | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 13-hallazgos                        |
| BIB-H13 | 14 Biblioteca  | G2  | Un juego que muere al instante deja su sesión abierta minutos                                | abierto                  | —                                         | no: se está volviendo a medir (visto 1 de 2; la repetición cerró bien en 6 s)                    | 14-hallazgos                        |
| BIB-H16 | 14 Biblioteca  | G2  | Un enlace de las notas navega la ventana principal fuera de la app                           | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H1  | 14 Biblioteca  | G3  | El buscador de Library enseña toda la biblioteca con consultas no latinas o de signos        | en curso                 | — (puede tocarlo `2686f49c`, `search.ts`) | no: sin arreglo propio; re-medir en la `.8`                                                      | 14-hallazgos                        |
| BIB-H3  | 14 Biblioteca  | G3  | «Finished / left» anterior a «Started» se acepta y el estado elegido no se aplica            | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H4  | 14 Biblioteca  | G3  | «Edit game» y «Edit notes» descartan lo escrito sin avisar (clic fuera, Esc)                 | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H6  | 14 Biblioteca  | G3  | El control «Status» del panel cambia otro playthrough que el elegido en «Which»              | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H9  | 14 Biblioteca  | G3  | La X de «Finished / left» en Edit game no borra la fecha                                     | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H2  | 14 Biblioteca  | G4  | «Edit game» con el título vacío guarda y se cierra sin avisar                                | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H5  | 14 Biblioteca  | G4  | Tooltip de «Save status» con gramática rota                                                  | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H7  | 14 Biblioteca  | G4  | Con 2 playthroughs y el actual vacío, el Overview oculta la tabla y «Your first time»        | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H10 | 14 Biblioteca  | G4  | La etiqueta de un playthrough no se puede vaciar                                             | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H11 | 14 Biblioteca  | G4  | La leyenda del edificio redondea las horas a mano y no cuadra con la placa                   | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H12 | 14 Biblioteca  | G4  | «Play» con el juego vivo lanza una segunda instancia                                         | en curso                 | —                                         | no: sin arreglo todavía (decisión de diseño en la ficha)                                         | 14-hallazgos                        |
| BIB-H14 | 14 Biblioteca  | G4  | El edificio de la ficha no crece con una sesión en vivo                                      | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H15 | 14 Biblioteca  | G4  | Al aterrizar en una sesión corta plegada no se despliega ni destella                         | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H17 | 14 Biblioteca  | G4  | «Add spend» sin importe no dice nada                                                         | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H18 | 14 Biblioteca  | G4  | Se aceptan importes de gasto por debajo del céntimo                                          | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H19 | 14 Biblioteca  | G4  | Con un título muy largo, el volver y la etiqueta del vecino se pisan con su banda            | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H20 | 14 Biblioteca  | G4  | La tarjeta dice «0h» para un juego que «Under 5h» cuenta como jugado                         | en curso                 | — (puede tocarlo `2686f49c`, `format.ts`) | no: sin arreglo propio; re-medir en la `.8`                                                      | 14-hallazgos                        |
| BIB-H22 | 14 Biblioteca  | G4  | Cinco formatos de fecha en una misma ficha                                                   | en curso                 | —                                         | no: sin arreglo todavía                                                                          | 14-hallazgos                        |
| BIB-H23 | 14 Biblioteca  | G4  | «Sitting» y «session» para lo mismo                                                          | aplazado                 | —                                         | no: decisión del dueño, tras la pasada entera                                                    | 14-hallazgos                        |
| DUE-1   | 15 Home        | G2  | En Home, «Set it down» deja en Resting un juego que no es endless                            | en curso                 | —                                         | no: sin arreglo todavía                                                                          | — (sin ficha; lo encontró el dueño) |
| H-002   | 16 Seguimiento | G1  | Un juego lanzado con ruta relativa, barras normales o unidad `subst` no se detecta           | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: SEG-38, 39 y 40 (`subst`); el nombre corto 8.3 pasó a H-012                                | HALLAZGOS                           |
| H-006   | 16 Seguimiento | G1  | Stop y Play otra vez con el juego abierto: la sesión nueva se cierra con 0 s                 | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: SEG-50 (`v4-a3/a3`); `.5`: SEG-50 (`v5-r`)                                                 | HALLAZGOS                           |
| H-009   | 16 Seguimiento | G1  | Un salto del reloj hacia delante entra entero en la sesión en curso: 2 h inventadas          | arreglado y comprobado   | `e8d4ade` · .4                            | `.4`: SEG-78 (`v4-d/d1`)                                                                         | HALLAZGOS                           |
| H-010   | 16 Seguimiento | G1  | Con el reloj hacia atrás la sesión no se cierra y el barrido no la recoge                    | arreglado y comprobado   | `e8d4ade` · .4                            | `.4`: SEG-79 y SEG-80 (`v4-d/d2`)                                                                | HALLAZGOS                           |
| H-003   | 16 Seguimiento | G3  | Vincular el lanzador en vez del juego deja el juego sin medir, y la app no avisa             | arreglado y comprobado   | `eea367d` · .3                            | `.4`: SEG-90 y SEG-92 (`v4-b`)                                                                   | HALLAZGOS                           |
| H-004   | 16 Seguimiento | G3  | Otro programa con el mismo nombre y la ruta del juego entre sus argumentos cuenta            | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: SEG-41 (`v4-a12/a2`)                                                                       | HALLAZGOS                           |
| H-005   | 16 Seguimiento | G3  | Con muchos procesos del mismo nombre, el inicio de la sesión llega tarde                     | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: SEG-85 (`v4-a4`)                                                                           | HALLAZGOS                           |
| H-008   | 16 Seguimiento | G3  | Lo jugado antes de abrir Afterplay no cuenta                                                 | arreglado y comprobado   | `eea367d` · .3                            | `.4`: SEG-43, 96, 97 y 98 (falta probar el tope de 12 h, la suspensión y el arranque de Windows) | HALLAZGOS                           |
| H-011   | 16 Seguimiento | G3  | El botón Stop no cierra la sesión si el reloj está por detrás de su inicio                   | arreglado y comprobado   | `a27bfe6` y `ca11cb4` · .5                | `.5`: SEG-99 (página nueva), SEG-99F y SEG-107 (`v5-f`, `v5-d`); con un Play previo falló: N-1   | HALLAZGOS                           |
| H-012   | 16 Seguimiento | G3  | Un juego lanzado por su nombre corto 8.3 sigue sin detectarse                                | arreglado y comprobado   | `9212314` · .5                            | `.5`: SEG-40 y SEG-40b (`v5-a`)                                                                  | HALLAZGOS                           |
| H-001   | 16 Seguimiento | G4  | Un fallo al buscar actualizaciones deja una promesa rechazada sin recoger                    | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: cuatro arranques con red (`v4-c/c1`, `v4-a12/a2`); `.5`: consolas de `v5-*`                | HALLAZGOS                           |
| H-007   | 16 Seguimiento | G4  | Dos clics seguidos en Play arrancan y paran la sesión                                        | arreglado y comprobado   | `0a10d44` · .2                            | `.4`: SEG-51 con doble clic real (`v4-e/e`); la guardia sin reloj de pared: N-1                  | HALLAZGOS                           |
| H-013   | 16 Seguimiento | G4  | Con un lanzador lento la sesión se parte en dos y se pierden hasta 5 s                       | arreglado y comprobado   | `9212314` · .5                            | `.5`: SEG-91 tres veces (`v5-b`)                                                                 | HALLAZGOS                           |
| H-014   | 16 Seguimiento | G4  | Otro programa de la carpeta del juego, lanzado por un padre que murió, cuenta como el juego  | aceptado                 | —                                         | — (el dueño lo acepta tal cual, 2026-12-01)                                                      | HALLAZGOS                           |
| N-1     | 16 Seguimiento | G4  | Con la página abierta desde un Play, Stop no hace nada si luego se atrasa el reloj           | arreglado, sin comprobar | `93a2a59a` · .6                           | no: hace falta un reloj atrasado real; SEG-99 no se repitió en la `.6`                           | 16-v5                               |

## Arreglado pero sin comprobar en la app

Agrupado por lo que hace falta para comprobarlo, para planear de ahí la próxima tanda. Son 19 hallazgos.

### Instalar la `.8` (`2686f49c`) y repetir el caso

Son 16 de Armazón que no necesitan reloj ni red cortada. Hay que instalar la `.8` en la máquina de pruebas y repetir el caso que los encontró:

| Hallazgo | Caso a repetir                          | Qué se necesita aparte                                              |
| -------- | --------------------------------------- | ------------------------------------------------------------------- |
| ARM-H2   | ARM-10 y ARM-11                         | una ruta inventada escrita a mano                                   |
| ARM-H3   | ARM-28                                  | Tab por la barra superior y por Stats                               |
| ARM-H4   | ARM-49, ARM-86, ARM-109, ARM-122        | un juego con pocos minutos jugados                                  |
| ARM-H5   | ARM-31, ARM-52, ARM-53, ARM-65          | sesiones de 9 a 20 s con la ventana oculta y visible                |
| ARM-H6   | ARM-48                                  | tres juegos falsos vivos a la vez                                   |
| ARM-H7   | ARM-54                                  | escribir una nota en el toast durante más de 15 s                   |
| ARM-H9   | ARM-74                                  | 3 min de espera hasta el ambiente y un Intro real                   |
| ARM-H10  | ARM-75                                  | 3 min de espera con «Delete game» abierto                           |
| ARM-H11  | ARM-78                                  | el emulador falso dado de alta y 3 min de espera                    |
| ARM-H12  | ARM-91                                  | «Delete game» abierto y Ctrl K                                      |
| ARM-H13  | ARM-113 y ARM-114                       | «夜明け» y «!!!» en Ctrl K (y, de paso, BIB-03 a BIB-05 en Library) |
| ARM-H15  | ARM-107                                 | clave de Claude puesta, un texto sin coincidencias                  |
| ARM-H16  | ARM-17                                  | Sessions con scroll y una ficha desde una fila                      |
| ARM-H17  | visto de paso en ARM-02 y ARM-26 (Home) | Home a 1000, 1280 y 1631 px con un juego reciente                   |
| ARM-H18  | ARM-62                                  | una sesión de menos de 2 minutos y «Open game» en su toast          |
| ARM-H19  | ARM-44 y ARM-85                         | Settings › General › Time format › 12 h                             |

### Un fallo de red real

- **ARM-H1** (la clave en la consola). En la `.8`, con las claves reales puestas, hay que provocar un fallo de red real (el DNS caído como en el arranque en que se vio, o la regla de salida del cortafuegos para `Afterplay.exe`), esperar a que la sincronización de Steam, RetroAchievements, IGDB y SteamGridDB falle, y **contar** dentro de la máquina, con una expresión regular, si el registro de consola contiene algún patrón de clave (`key=`, la cabecera de autorización, el valor de una clave). No se copia el registro ni se leen sus líneas (regla de `README.md`, §«La consola del proceso principal puede llevar una clave»). Los registros viejos de la máquina, con una clave real de Steam, siguen ahí y no salen.

### Un cambio de reloj real

Con el procedimiento que ya existe: desactivar la sincronización de hora, esperar al menos 70 s tras cada cambio y devolver el reloj al acabar.

- **N-1** (la guardia del clic en Play, arreglada en `.6`): repetir SEG-99 con la página abierta desde un Play (SEG-50), una sesión abierta, reloj −1 h, espera de 77 s y Stop con el juego vivo. Esperado: sesión cerrada con `closedBy='user'`. Conviene probar también el Stop de la tarjeta inferior «Now playing», que no usa esa guardia.
- **ALT-25** (el día nuevo en un diálogo abierto, arreglado en `.7`): reloj a las 23:57, «Add game», abrir el selector de «Purchased on», dejar pasar las 00:00 y reabrir el selector. Esperado: el día nuevo está habilitado (ALT-102 y ALT-103).

### Un segundo dispositivo o el hub

Ningún arreglo pendiente de comprobar depende de ello.

### Un juego real de una tienda

Ningún arreglo pendiente de comprobar depende de ello. Queda sin medir el cliente de una tienda como padre del juego (ver la lista siguiente).

### Partes sin comprobar de arreglos ya comprobados

- **H-008:** el tope de 12 h, la suspensión y el arranque de Windows. Lo dice su ficha.
- **Seguimiento (bitácora, 2026-12-01):** sin probar, quedan como filas de §16.3.9 la suspensión y el despertar, el tope de 12 h, un lanzador que sigue abierto tras el juego, las carpetas anidadas, un cliente de tienda como padre, el mismo hijo de dos lanzadores y dos sesiones seguidas sin Afterplay entre medias.
- **ALT-11:** la «red de seguridad» del guardado (rechazar un guardado que aún lleva la carpeta de otro juego) no se puede provocar desde la interfaz; solo se comprobó que no hace falta (`12-alta-v6.md`).
- **ALT-29:** solo está comprobado el formato del alta y de la ficha; el resto está en curso.

## Encontrado al arreglar, fuera de las fichas

Cosas que se vieron al arreglar o al comprobar y no tienen ficha propia. Cada una dice dónde está escrita.

- **Un playthrough extra en «Playing» se quedaba en «Playing»:** `171e3b6b` lo arregla («an extra playthrough set to Playing stays on Playing») y `12-alta-v7.md` lo confirma en `.7`, pero no tiene ficha ni id.
- **«Hoy» congelado al montar, en otras pantallas.** `171e3b6b` calcula «hoy» al abrir el selector de fecha (ALT-25). El mismo patrón figura como sospecha de lectura en otros capítulos y sigue sin arreglar: `BIB-174` y `BIB-175` (BIB-H14, el edificio y los días de la ficha), `SES-136` (`20-sessions.md`), el heatmap, el Journey, H3 y Backlog (`21-stats.md`, STA-166 a STA-169) y la hora de muestra del formato de hora (`25-settings.md`, AJU-18). Ninguna de esas pantallas se ha probado con un reloj movido.
- **Hecho de otra forma:** `171e3b6b` rechaza los importes imposibles también en el proceso principal, y `93a2a59a` hace que un guardado que aún lleva la carpeta de otro juego se rechace. Los dos van más allá de lo que describían las fichas.
- **Registros de consola con una clave real:** los registros que dejó la pasada de Armazón en la máquina de pruebas (`C:\Playtest\salida\consola\`) siguen conteniendo una clave de Steam. Se quedan dentro de la máquina (`11-armazon.md`, «Estado en que queda la máquina»).
- **Un `.lnk` a un `.exe` que no existe se acepta** como si se hubiera escrito la ruta a mano (detalle de ALT-24, `12-alta-v7.md`).
- **Esc cerró el diálogo entero** con el selector de fecha abierto desde una ejecución anterior del conductor, dos veces; no se reprodujo en la misma ejecución. Se anota por si alguien lo ve con teclado real (`12-alta-v7.md`, «Observación no reproducida»).
- **Un vínculo erróneo de ALT-11 sigue en `game_installs`** de la segunda máquina de pruebas, dejado a propósito para no tocar datos (`12-alta-v6.md`; también se menciona en `13-escaneo.md`).
- **Datos de prueba con fechas futuras:** la prueba de reloj dejó sesiones con fechas del 2 de diciembre y duraciones raras (`BITACORA.md`, 2026-12-01 tarde); cualquier estadística de esa máquina las arrastra.

## Incoherencias encontradas al armar el índice

- **Compilación de los arreglos de las `H-001` a `H-010`:** sus fichas dicen «arreglado en `2.0.0-playtest.4` (commit `0a10d44`)» y también para `eea367d`. Según el encargo, `0a10d44` es la `.2` y `e8d4ade` la `.4`. La bitácora instala la `.4` sobre la `.1`, así que la primera compilación que se midió es la `.4` y las confirmaciones valen. Las fichas se dejan como están.
- **`H-011`, `H-012` y `H-013` figuraban como «Abierto»** en el índice antiguo y en la bitácora (tabla de situación: «4 abiertos»), pero `a27bfe6`, `ca11cb4` y `9212314` los arreglan y `resultados/16-seguimiento-v5.md` los confirma en la `.5`. Se han corregido sus líneas «Estado» más abajo.
- **`N-1`** figura como «abierto» en su ficha (`resultados/16-seguimiento-v5.md`, que esta tanda no puede tocar), pero `93a2a59a` cambia `playClickGuard.ts` («the click guard on Play uses a monotonic clock», en su mensaje) y nunca se repitió. El mensaje del commit no nombra a `N-1`; la relación sale del encargo y de que el fichero tocado es el que su ficha señala.
- **Un arreglo sin ficha:** el playthrough extra en «Playing» (`171e3b6b`).
- **Fichas sin commit pero marcadas como en curso:** ARM-H8 y ARM-H14 (`2686f49c` no los toca, como dice el encargo).
- **`12-alta-hallazgos.md`** dice «31 fichas», pero hay dos más, ALT-32 (`12-alta-v6.md`) y ALT-33 (`12-alta-v7.md`), y su resumen sigue contando todo como abierto. `ALT-31` es a la vez el id de una ficha (el «1e3») y el de un caso del plan (que salió N/A).
- **`BIB-H1` y `BIB-H20`** se miden en la `.7`, pero `2686f49c` toca `search.ts` y `format.ts`, de los que parten; puede que ya estén medio arreglados en la `.8`. Hay que re-medir antes de dar el arreglo por hecho.
- **`ARM-H17`** pertenece al capítulo 15 (Home), pero su ficha está en el 11; aquí se deja en Armazón.
- **El resumen de `BITACORA.md`** (hallazgos abiertos: 4) está caducado. Esta tanda solo toca este fichero y `BLOQUEADOS.md`.
- **Decisión pendiente que ya está tomada:** la bitácora (2026-12-01 noche) deja pendiente qué hacer al editar un juego en marcha a un estado final con fecha de hoy; el dueño aprobó cerrar la sesión.

## Sospechas de lectura

Al leer el código para escribir el plan salieron unas 370 cosas que parecen frágiles. **No son hallazgos**: ninguna se ha visto fallar. Cada una está en la última sección de su capítulo (`§NN.4 Sospechas de lectura`) junto al caso que la comprueba, y solo pasa al índice de arriba si ese caso falla. Las veinte más serias están resumidas en el plan, §3.7.

Dos hechos que sí están comprobados leyendo el código y que el dueño tiene que decidir, no la prueba:

- La app llama a Claude sola en dos casos (plan §2.2, PA-08).
- La app no escribe ningún fichero de registro (plan §5.8). Para diagnosticar un problema en el PC de alguien no queda nada que mirar.

## Fichas

### H-001 · Un fallo al buscar actualizaciones deja una promesa rechazada sin recoger

- Tipo y gravedad: Fallo · G4
- Caso: visto de paso en el primer arranque del montaje (lo cubrirá INS-43)
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 20-app-instalada · Persona: P0, sin claves
- Pasos:
  1. Arrancar la app instalada con red y sin ninguna versión publicada que le corresponda.
- Esperado: el fallo de la comprobación se anota una vez (`[updater] fallo comprobando actualizaciones`) y nada más.
- Ocurre: además de esa línea, la consola saca `UnhandledPromiseRejectionWarning: Error: No published versions on GitHub`. La app sigue funcionando.
- Evidencia: `montaje/primer-arranque-app.log`
- Se repite: una vez visto; debería repetirse en cada arranque con esta compilación
- Sospecha de causa: `src/main/updater.ts` llama a `autoUpdater.checkForUpdates()` con `void` y solo escucha el evento `error`; la promesa que devuelve también se rechaza y nadie la recoge. Con una versión pública normal el caso equivalente sería un arranque sin red.
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`), confirmado con cuatro arranques con red (el de `playtest4` y tres reinicios de las pasadas C): cada consola trae una sola línea `[updater] fallo comprobando actualizaciones` y ninguna `UnhandledPromiseRejection`; las consolas de `playtest.1` (en la máquina, `C:\Playtest\salida\consola\seg-43-…`, `seg-58-…` y `seg-59-…`) la traen, dos veces cada una. Evidencia: `2026-12-01/v4-c/c1/consola/` y `v4-a12/a2/consola/`.

### H-002 · Un juego lanzado con ruta relativa o con barras normales no se detecta

- Tipo y gravedad: Fallo · G1 (tiempo jugado que no se cuenta)
- Caso: SEG-38, SEG-39 y SEG-40 (unidad `subst` y nombre corto 8.3)
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Un juego de la biblioteca vinculado a `C:\Juegos\Lantern Hollow\LanternHollow.exe`, con Afterplay abierta.
  2. En `cmd.exe`, desde esa carpeta: `.\LanternHollow.exe`. Dejarlo 25 s y cerrarlo.
  3. Lo mismo lanzándolo como `"C:/Juegos/Lantern Hollow/LanternHollow.exe"`.
  4. Lo mismo por otra letra de unidad: `subst Z: C:\Juegos` y `Z:\Lantern Hollow\LanternHollow.exe`.
  5. Lo mismo por el nombre corto 8.3: `C:\Juegos\LANTER~1\LANTER~1.EXE` (el 8.3 está activo en `C:`).
- Esperado: una sesión de unos 25 s en cada caso.
- Ocurre: ninguna sesión. El mismo ejecutable lanzado con su ruta completa y barras invertidas se detecta siempre (SEG-01, SEG-37).
- Evidencia: `2026-12-01/seg-patrones/` (`diario-3.json`, `sesiones.json`, `juegos.log`) y `2026-12-01/seg-extra/seg-40/` (nombre corto)
- Se repite: una vez cada variante; el mecanismo es determinista
- Sospecha de causa: `src/main/watcher/watcher.ts`, en `scan`, compara la ruta vigilada con la **línea de órdenes** del proceso, no con la ruta de su ejecutable. Si la línea no contiene esa ruta tal cual, el proceso se descarta y ni se mira si el fichero está en uso. `find-process` ya devuelve también la ruta del ejecutable.
- A quién le pasa: a cualquier juego cuyo lanzador lo arranque con una ruta relativa a su carpeta, que es habitual. Los juegos del banco no lo imitan todavía a través de un lanzador; conviene añadir ese patrón para ver el caso real.
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`) para tres de las cuatro variantes, confirmado con `SEG-38` (ruta relativa: sesión de 27 s para 25 s de juego, inicio a 0,0 s), `SEG-39` (barras normales: 28 s) y `SEG-40` (unidad `subst`: 26 s). **El nombre corto 8.3 sigue sin detectarse** (`SEG-40` 8.3: el juego corrió 25 s y no se apuntó nada): ficha aparte, H-012. Evidencia: `2026-12-01/v4-a12/a2/`, `2026-12-01/v4-a3/a2b/`.

### H-003 · Vincular el lanzador en vez del juego deja el juego sin medir, y la app no avisa

- Tipo y gravedad: Roce · G3
- Caso: SEG-16
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Añadir un juego y poner en «Executable path» el lanzador (`C:\Juegos\Brassline\Launcher.exe`), que abre el juego de verdad en otra carpeta y se cierra.
  2. Lanzarlo y jugar 40 s al juego de dentro.
- Esperado: que esos 40 s cuenten para el juego, o que la app avise al vincular o después de que el ejecutable vinculado vive unos segundos y deja otro proceso en su lugar.
- Ocurre: una vez se apuntó una sesión de 5 s (lo que vivió el lanzador) y otra vez ninguna. Nada en la interfaz dice que algo va mal.
- Evidencia: `2026-12-01/seg-patrones/` (`diario-1.json` y `diario-3.json`)
- Se repite: 2 de 2
- Nota: es lo primero que haría alguien que no sabe cuál es el ejecutable de verdad. «Find in my game folders» quizá lo resuelve; está por probar (§13).
- Estado: arreglado en `2.0.0-playtest.4` (commit `eea367d`), confirmado con `SEG-90` (lanzador de «Hearthline lento» que sale a los 3 s y deja un hijo de 40 s en su carpeta: una sola sesión de 41 s, del nacimiento del hijo hasta su cierre) y con `SEG-92` (solo el editor, padre vivo: ninguna sesión). No es perfecto: con un lanzador lento la sesión se parte en dos (`SEG-91`, H-013) y un programa de la carpeta con el padre muerto cuenta (`SEG-93`, H-014). Los 3 s del propio lanzador no entran (el inicio es el del hijo: 3,2 s tarde, dentro de la tolerancia). Evidencia: `2026-12-01/v4-b/`.

### H-004 · Otro programa con el mismo nombre y la ruta del juego entre sus argumentos cuenta como el juego

- Tipo y gravedad: Fallo · G3 (tiempo apuntado que no se jugó; hace falta una coincidencia rara)
- Caso: SEG-41
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Un juego vinculado a `C:\Juegos\Lantern Hollow\LanternHollow.exe`, cerrado.
  2. Lanzar otro ejecutable con el mismo nombre desde otra carpeta, con esa ruta como argumento: `C:\Otros\LanternHollow.exe "C:\Juegos\Lantern Hollow\LanternHollow.exe"`. 25 s.
- Esperado: ninguna sesión.
- Ocurre: una sesión de 24 s para el juego vinculado.
- Evidencia: `2026-12-01/seg-patrones-4/`
- Se repite: 1 de 1; determinista
- Sospecha de causa: la misma de H-002. `scan` busca la ruta vigilada como subcadena de la línea de órdenes. Comparar con la ruta del ejecutable arregla los dos.
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`), confirmado con `SEG-41`: la copia en `C:\Otros` con la ruta vigilada como argumento corrió 25 s y no abrió ninguna sesión. Evidencia: `2026-12-01/v4-a12/a2/`.

### H-005 · Con muchos procesos del mismo nombre, el inicio de la sesión llega tarde

- Tipo y gravedad: Fallo · G3
- Caso: SEG-85
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Diez instancias de `C:\Juegos\Dos iguales B\game.exe` (no vinculado) abiertas.
  2. Lanzar `C:\Juegos\Dos iguales A\game.exe` (vinculado) 40 s.
- Esperado: inicio como mucho 5 s tarde y unos 39 s apuntados.
- Ocurre: inicio 12,5 s tarde, fin 2,3 s tarde, 30 s apuntados de 40. Con un solo gemelo abierto (SEG-22) el inicio llega a los 3,9 s.
- Evidencia: `2026-12-01/seg-patrones-4/`
- Se repite: 1 de 1
- Sospecha de causa: `scan` pregunta la línea de órdenes de cada candidato de uno en uno, lanzando un `powershell.exe` por proceso (se vieron 1 o 2 vivos a la vez); once candidatos alargan el ciclo más allá de los 5 s. Una sola consulta para todos los candidatos lo quitaría.
- A quién le pasa: juegos cuyo ejecutable se llama igual que algo muy repetido (`game.exe`, `launcher.exe`, ayudantes de un motor con muchos procesos hijos).
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`), confirmado con `SEG-85` repetido: con diez gemelos abiertos el inicio de «A» sale a 0,0 s del suyo (era 12,5 s tarde), el fin 2,1 s tarde y 42 s apuntados de 40,2 (eran 30 de 40). Evidencia: `2026-12-01/v4-a4/`.

### H-006 · Stop y Play otra vez con el juego abierto: la sesión nueva se cierra con 0 s y no se mide nada

- Tipo y gravedad: Fallo · G1 (tiempo jugado que no se cuenta)
- Caso: SEG-50
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. En la página de un juego vinculado, Play. Jugar 20 s.
  2. Stop, sin cerrar el juego. Play otra vez.
  3. Jugar 40 s y cerrar el juego.
- Esperado: una segunda sesión de unos 40 s.
- Ocurre: la segunda sesión (`play`/`owner`) empieza y acaba en el mismo instante, `durationSec = 0`. Los 40 s no se apuntan en ningún sitio y queda una fila de 0 s en el historial.
- Evidencia: `2026-12-01/seg-play-2/` (`diario-play.json`, `sesiones.json`) y `seg-play-04`
- Se repite: 1 de 1
- Sospecha de causa: tras Stop el vigilante sigue teniendo el proceso por seguido con la sesión vieja; al ver una sesión nueva que no es la suya la da por cerrada. Mirar en `src/main/watcher/watcher.ts` el camino de Stop con el proceso vivo.
- Sin comprobar: cuántas instancias del juego quedan abiertas tras el segundo Play (el contador del guion dio 1 con dos arranques en el registro).
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`), confirmado con `SEG-50` repetido: tras Stop y Play, la segunda sesión (`play`/`owner`) nace en el clic y mide 44 s hasta matar el juego; la consola dice `[adopt] … (sustituye a …, cerrada)`. Sigue sin aclarar el número de instancias: el contador de entonces confundía «ninguna» con «una» y dio 1 con dos arranques en el registro del juego. Evidencia: `2026-12-01/v4-a3/a3/`.

### H-007 · Dos clics seguidos en Play arrancan y paran la sesión

- Tipo y gravedad: Roce · G4
- Caso: SEG-51
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Dos clics seguidos en Play en la página de un juego.
- Esperado: una sola sesión; el segundo clic no hace nada mientras el juego arranca.
- Ocurre: el botón ya es Stop cuando llega el segundo clic. Queda una sesión `play`/`user` de 0 s y, 2 s después, el vigilante abre otra, que es la que mide (14 s de 14).
- Nota: el tiempo no se pierde, pero queda una fila de 0 s. Además, aquí el vigilante sí reabre sesión después de un Stop, al contrario que en SEG-49: depende de si había adoptado ya el proceso.
- Evidencia: `2026-12-01/seg-play-2/`
- Se repite: 1 de 1
- Estado: arreglado en `2.0.0-playtest.4` (commit `0a10d44`), confirmado con `SEG-51` repetido con un doble clic de verdad (dos pulsaciones con 2 ms de diferencia sobre el mismo botón, vistas por la página): una sola sesión `play`/`owner` de 32 s, un solo arranque en el registro del juego, una instancia viva y la página en «Playing now … Stop» a los 15 s. Evidencia: `2026-12-01/v4-e/e/` y `v4-pulsa-e-01/`.

### H-008 · Lo jugado antes de abrir Afterplay no cuenta

- Tipo y gravedad: Mejora · G3
- Caso: SEG-43
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Con Afterplay cerrada, abrir un juego vinculado.
  2. 42 s después, abrir Afterplay. Jugar 30 s más y cerrar el juego.
- Esperado (lo deseable): una sesión de unos 72 s, desde que nació el proceso.
- Ocurre: una sesión de 29 s que empieza cuando Afterplay lo ve por primera vez.
- Nota: le pasa a quien no tenga Afterplay arrancando con Windows (la instalación no la deja puesta, ver bitácora) o a quien la cierre del todo. La hora de creación del proceso está disponible en Windows.
- Evidencia: `2026-12-01/seg-reinicios/`
- Se repite: 1 de 1; determinista
- Estado: arreglado en `2.0.0-playtest.4` (commit `eea367d`), confirmado con `SEG-43` (juego abierto 45 s antes que la app: sesión de 76 s con inicio a 0,0 s del nacimiento del juego; la consola dice `fechada 48s antes`) y con `SEG-96`, `SEG-97` y `SEG-98` (la sesión no retrocede sobre un bloqueo ni sobre un Stop). **Sin probar:** el tope de 12 h, la suspensión y el arranque de Windows. Evidencia: `2026-12-01/v4-c/`.

### H-009 · Un salto del reloj hacia delante entra entero en la sesión en curso

- Tipo y gravedad: Fallo · G1 (tiempo jugado inventado)
- Caso: SEG-78
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Con el reloj de la máquina estable, lanzar el juego vinculado (Lantern Hollow) y dejarlo 40 s.
  2. Adelantar el reloj 2 h (`Set-Date`, elevado).
  3. Esperar 75 s (la app tarda hasta un minuto en ver el reloj nuevo) y matar el juego.
- Esperado: una sesión de unos 2 min (117 s reales).
- Ocurre: una sesión `watcher`/`owner` de 7314 s, 2 h 1 min 54 s: las dos horas del salto cuentan como jugadas.
- Evidencia: `2026-12-01/seg-reloj/seg-78.txt`
- Se repite: 1 de 1 (el primer intento de SEG-74, sin querer, mostró el mismo mecanismo: una sesión de 9 h 59 min)
- Sospecha de causa: `src/main/watcher/watcher.ts`, en `poll` (sección de cierres), cierra con `new Date()`, y `computeDurationSec` (`src/main/db/v2/queries/common/sessionsClose.ts`) resta las horas de pared de inicio y fin. Verificado leyendo el código; no hay ningún reloj monótono por medio.
- A quién le pasa: a quien cambia la hora a mano o a quien se despierta de una suspensión con la hora corregida por red; menos común que otros, pero el efecto es de horas, no de segundos.
- Estado: arreglado en `2.0.0-playtest.4` (commit `e8d4ade`), confirmado con `SEG-78` repetido: reloj +2 h a los 41 s y juego matado a los 118,5 s reales: sesión de 120 s (eran 7314), con `endedAt` en hora real; la consola dice `[reloj] la hora del sistema se ha movido 7200s … cuento 101s medidos`. Evidencia: `2026-12-01/v4-d/d1/`.

### H-010 · Con el reloj hacia atrás la sesión no se cierra, el registro dice que sí, y el barrido no la recoge

- Tipo y gravedad: Fallo · G1 (tiempo jugado que no se cuenta; la sesión queda en vivo)
- Caso: SEG-79 y SEG-80
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Lanzar el juego vinculado y dejarlo 40 s.
  2. Atrasar el reloj 1 h. Esperar 75 s y matar el juego.
  3. Mirar la sesión durante más de 8 min y la página del juego.
  4. Devolver el reloj a la hora (+1 h, ya 7 min por delante del inicio de la sesión) y esperar 3 min.
- Esperado: la sesión se cierra al matar el juego, con su duración real; o, como mínimo, la cierra el barrido de 120 s cuando el reloj vuelve.
- Ocurre: la sesión no se cierra (`endedAt` y `durationSec` nulos), la página enseña «Playing now for 00:00:00» con el botón Stop, y la consola dice `[stop] … cerrado -> sesion … cerrada`. Tampoco se cierra 3 min 20 s después de devolver el reloj (en otra ocasión, con el reloj 22 h atrás por una sincronización y después adelantado, siguió abierta más de 6 min). Solo la cierra Stop (`closedBy = user`).
- Evidencia: `2026-12-01/seg-reloj/` (`seg-79.txt`, `seg-limpieza.txt`, `seg-79-pantalla`, `abierta-futura`)
- Se repite: 2 de 2
- Sospecha de causa: `closeOwnSession` (`src/main/db/v2/queries/common/sessionsClose.ts`) devuelve `ends_before_start` y deja la fila abierta; `ownerClose` en `src/main/watcher/watcher.ts` devuelve null, pero el camino de cierres de `poll` no mira el resultado: quita el juego de `active` y escribe `[stop] … cerrada` igualmente. Por qué el barrido `sweepUnseenWatchedSessions` no la recoge después **no se ha averiguado**.
- Estado: arreglado en `2.0.0-playtest.4` (commit `e8d4ade`), confirmado con `SEG-79` y `SEG-80` repetidos: reloj −1 h a los 42 s, juego matado a los 118,9 s reales: sesión cerrada con 119 s, ninguna abierta ni con el reloj atrasado ni al devolverlo; la consola dice `se ha movido -3600s … cuento 40s medidos` y `cerrada (119s)`, que es verdad. **Queda el botón Stop con el reloj atrasado: H-011.** Evidencia: `2026-12-01/v4-d/d2/`.

### H-011 · El botón Stop no cierra la sesión si el reloj está por detrás de su inicio

- Tipo y gravedad: Fallo · G3 (la sesión queda abierta y la pantalla no avisa; hace falta un reloj atrasado)
- Caso: SEG-99 (se encontró leyendo el código y se reprodujo)
- Compilación: 2.0.0-playtest.4 (commit e8d4ade) · Punto de control: 30-con-claves más 17 juegos · Persona: P0
- Pasos:
  1. Lantern Hollow en marcha 40 s con su sesión abierta; atrasar el reloj de la máquina 1 h y esperar 76 s.
  2. En la página del juego, pulsar Stop (con el juego aún abierto).
- Esperado: la sesión se cierra con `closedBy='user'` y una duración razonable (el tiempo medido), o al menos un aviso de que no se pudo.
- Ocurre: ninguna señal. A los 8 s hay una sesión abierta (la misma) y la página sigue en «Playing now for … Stop». Al matar el juego 11 s después, el vigilante sí la cierra (`watcher`/`owner`, 132 s para 131,3 s reales), así que no queda colgada, pero Stop no hizo nada y la persona no lo sabe.
- Evidencia: `2026-12-01/v4-d/d2b/` y `2026-12-01/v4-pulsa-d2b-01/` (página tras Stop)
- Se repite: 1 de 1
- Sospecha de causa: `sessions:close` en `src/main/ipc/sessions.ts` usa `closeSession`, que con la hora del clic anterior al inicio devuelve la fila aún abierta (`ends_before_start`); el vigilante arregló su camino con un reloj monótono (H-010) y el de Stop no.
- Estado: arreglado en `2.0.0-playtest.5` (commit `a27bfe6`; el cambio de estado «ahora», `ca11cb4`), confirmado con `SEG-99` (página abierta de nuevo: sesión cerrada con `closedBy='user'`, 123 s), `SEG-99F` (reloj +2 h: 122 s) y `SEG-107` (cambio a On Hold con el reloj atrasado: 120 s). Con la página abierta desde un Play previo, Stop seguía sin hacer nada: ficha `N-1` (`resultados/16-seguimiento-v5.md`), arreglada en `93a2a59a` (`.6`) y sin comprobar. Evidencia: `2026-12-01/v5-f/s99/`, `v5-d/s99f/`, `v5-d/s107/`. (Línea corregida el 2026-12-01: decía «abierto».)

### H-012 · Un juego lanzado por su nombre corto 8.3 sigue sin detectarse

- Tipo y gravedad: Fallo · G3 (tiempo jugado que no se cuenta; hace falta un lanzador que use rutas cortas, raro)
- Caso: SEG-40 (8.3)
- Compilación: 2.0.0-playtest.4 (commit e8d4ade) · Punto de control: 30-con-claves más 17 juegos · Persona: P0
- Pasos:
  1. Lantern Hollow vinculado a `C:\Juegos\Lantern Hollow\LanternHollow.exe`, app abierta.
  2. Lanzarlo como `C:\Juegos\LANTER~1\LANTER~1.EXE` y dejarlo 25 s.
- Esperado: una sesión de unos 25 s (la ruta es la misma por identidad de fichero).
- Ocurre: ninguna sesión, ni línea `[start]` en la consola. Windows da al proceso el nombre `LANTER~1.EXE` (`Win32_Process`: `Name`, `ExecutablePath` y `CommandLine` en forma corta), y la primera criba del vigilante compara el nombre del proceso con el del `.exe` vinculado, así que (por lo que dice el código, sin arreglo que lo confirme) ni llega a mirar su ruta.
- Evidencia: `2026-12-01/v4-a3/a2b/` (`cim-8.3.txt`, `juegos.log`, `sesiones.json`)
- Se repite: 2 de 2 (también con `playtest.1`)
- Sospecha de causa: el filtro por nombre de la fase 1 (`processFollow.ts`/`watcher.ts`) se hace antes de leer la ruta; arreglarlo pide mirar también los nombres 8.3 o los procesos de la carpeta del juego.
- Estado: arreglado en `2.0.0-playtest.5` (commit `9212314`), confirmado con `SEG-40` (`C:\Juegos\LANTER~1\LANTER~1.EXE`: una sesión de 25 s con inicio a +0,0 s) y `SEG-40b` (copia de nombre corto fuera de la carpeta del juego: 20 s vivos y ninguna sesión). Evidencia: `2026-12-01/v5-a/`. (Línea corregida el 2026-12-01: decía «abierto».)

### H-013 · Con un lanzador lento la sesión se parte en dos y se pierden hasta 5 s

- Tipo y gravedad: Roce · G4 (el total cuadra por casualidad; quedan dos sesiones y un hueco)
- Caso: SEG-91
- Compilación: 2.0.0-playtest.4 (commit eea367d) · Punto de control: 30-con-claves más 17 juegos · Persona: P0
- Pasos:
  1. Un juego nuevo vinculado al lanzador de «Hearthline lento» (`C:\Juegos\Hearthline lento\Launcher.exe`), cuyo `.ini` lo hace esperar 40 s, lanzar `game\HearthlineLento.exe` (25 s de vida) y salir.
  2. Lanzar el lanzador.
- Esperado: una sesión continua de unos 65 s.
- Ocurre: dos sesiones del mismo juego: 41 s (del lanzador, −0,1 a +40,4 s) y 24 s (del hijo, +45,4 a +69,6 s, con el hijo vivo de +40,0 a +65,1 s). El hijo nace en el mismo ciclo en que el lanzador sale; sus datos llegan un ciclo después y la sesión nueva empieza en la detección (5,4 s tarde, sin fechar hacia atrás), con 5 s sin contar y el fin 4,5 s tarde. La suma da 65 s, casi la verdad, porque lo uno compensa lo otro.
- Evidencia: `2026-12-01/v4-b/b2/`
- Se repite: 1 de 1
- Estado: arreglado en `2.0.0-playtest.5` (commit `9212314`), confirmado con `SEG-91` repetido tres veces: una sola sesión cada vez (68, 66 y 69 s), sin hueco y sin segunda sesión. Evidencia: `2026-12-01/v5-b/`. (Línea corregida el 2026-12-01: decía «abierto».)

### H-014 · Otro programa de la carpeta del juego, lanzado por un padre que ya murió, cuenta como el juego

- Tipo y gravedad: Roce · G4 (los desarrolladores ya lo esperaban; mide el editor como si fuera el juego)
- Caso: SEG-93
- Compilación: 2.0.0-playtest.4 (commit eea367d) · Punto de control: 30-con-claves más 17 juegos · Persona: P0
- Pasos:
  1. Ember Atlas vinculado a `EmberAtlas.exe`; su carpeta tiene también `EmberAtlas-Editor.exe`, sin vincular.
  2. Desde un `.cmd` subido, `start "" "…\EmberAtlas-Editor.exe" --exitAfter=30` (el padre, `cmd.exe`, acaba al instante). Con el editor lanzado por el ayudante, con el padre vivo, no sale nada (SEG-92).
- Esperado: ninguna sesión, igual que en SEG-92.
- Ocurre: una sesión de 32 s para Ember Atlas (el editor vivió 30 s; fin 2,1 s tarde).
- Evidencia: `2026-12-01/v4-b/b4/` y `v4-b/b3/`
- Se repite: 1 de 1
- Nota: es el compromiso que eligió el arreglo (un proceso de la carpeta sin padre vivo se da por hijo del lanzador). Deducido del código, sin medir: un editor abierto desde el Explorador, que tiene a `explorer.exe` de padre vivo, no contaría; uno abierto por un intermediario que acaba (acceso directo, tienda), sí.
- Estado: aceptado por el dueño el 2026-12-01: un proceso huérfano de la carpeta del juego cuenta como el juego, y se queda como está. (Línea corregida: decía «abierto».)
