# Afterplay 2.0 — la prueba a fondo

Estado: **plan escrito, sin ejecutar** · Fecha: 2026-11-30 · Sobre: rama `v2` · 2487 casos en 23 capítulos

## §0. Cómo leer este documento y cómo retomarlo

Este documento describe una prueba completa de Afterplay 2.0 hecha **usando la app como una persona**: instalarla en un Windows limpio, añadir juegos, jugar, cerrar, mirar las estadísticas, hablar con Talk, romper cosas a propósito. Dice qué se prueba, cómo, con qué datos, en qué orden y cómo se apunta lo que salga.

Está escrito para poder seguirlo **sin recordar nada**: quien llegue (otra sesión, otro día, tras un corte) tiene aquí todo lo necesario.

### §0.1 Los ficheros

Todo está en `docs/prueba-a-fondo/`. Es un solo documento partido en ficheros porque entero pesa casi un megabyte; la numeración de secciones (`§16.3`) es única y sigue de un fichero a otro.

| Fichero                      | Qué es                                                                                                                             | Cuándo cambia                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `README.md` (este)           | El plan: reglas, mapa de la app, entorno, datos, método, rondas y humo (§0 a §9), el índice de capítulos y los apéndices A, B y D. | Poco.                                  |
| `10-…md` a `32-…md`          | Un capítulo por zona de la app: análisis, riesgos, casos y sospechas (§10 a §32).                                                  | Cuando se añade o corrige un caso.     |
| `apendice-c-trazabilidad.md` | Qué escenario de `AFTERPLAY-2.0.md` cubre cada capítulo.                                                                           | Poco.                                  |
| `BITACORA.md`                | El estado: qué está montado, qué ronda va, qué caso toca, cuánto se ha gastado.                                                    | En cada tanda de trabajo.              |
| `HALLAZGOS.md`               | Lo encontrado: fallos, roces e ideas, con pasos y evidencia.                                                                       | Cada vez que aparece o se cierra algo. |

Para trabajar una ronda no hace falta leerlo todo: este fichero y los capítulos de esa ronda (§8).

### §0.2 Si acabas de llegar

1. Lee §2 (reglas firmes). No son negociables y varias no se deducen del código.
2. Abre la **última entrada** de la bitácora: dice el estado de la máquina virtual, la compilación instalada, el punto de control vigente, la ronda y el siguiente caso.
3. Comprueba que la realidad coincide con la bitácora antes de tocar nada (§4.11, «comprobación de estado»). Si no coincide, lo primero es apuntar la diferencia en la bitácora.
4. Sigue por el caso que toca. Los casos se ejecutan como dice §7.3.
5. Al parar, **siempre**: entrada nueva en la bitácora, hallazgos al día, commit (§2.3).

Si la máquina virtual no existe o está rota, se reconstruye con §4 y §5 desde cero: nada de valor vive solo dentro de ella salvo las claves (§2.2), que vuelve a teclear el dueño.

### §0.3 Identificadores y grados de certeza

- Las secciones van numeradas (`§16.3`) para citarlas, como en `AFTERPLAY-2.0.md`.
- **Caso**: `ZONA-nn`, por ejemplo `SEG-07`. Los prefijos están en §7.2. Un caso no cambia de número; si deja de tener sentido se marca _retirado_, no se reutiliza.
- **Hallazgo**: `H-nnn`, correlativo, en el fichero de hallazgos.
- **Decisión o permiso del dueño**: `DP-nn`, en el Apéndice A, con fecha y sus palabras.
- **Pregunta abierta**: `PA-nn`, en el Apéndice B.
- Grado de certeza de lo que este documento afirma sobre la app o sobre el entorno:
  - **VERIFICADO**: leído en el código (con fichero) o comprobado ejecutándolo.
  - **DEDUCIDO**: se sigue del código o de la documentación de una herramienta, sin haberlo ejecutado.
  - **SOSPECHA**: plausible, sin comprobar. Las sospechas sobre la app son casos de prueba, no hechos.
- Lo que el entorno promete y aún no se ha montado lleva la marca **(sin montar)**. Cuando se monte y funcione, se quita la marca aquí y se apunta en la bitácora.

### §0.4 Dónde vive cada cosa

| Qué                                                                     | Dónde                                          | Entra en git |
| ----------------------------------------------------------------------- | ---------------------------------------------- | ------------ |
| Este plan, la bitácora y los hallazgos                                  | `docs/prueba-a-fondo/`                         | Sí           |
| Herramientas de la prueba (juego falso, ayudante, conductor, generador) | `scripts/playtest/`                            | Sí           |
| Máquina virtual, imagen de Windows, instaladores compilados             | `D:\AfterplayPlaytest\vm\` y `...\builds\`     | No           |
| Capturas, registros y bases copiadas de cada ejecución                  | `D:\AfterplayPlaytest\salida\<fecha>-<ronda>\` | No           |
| Inventarios de lectura del código con los que se escribió este plan     | carpeta de trabajo local de la sesión          | No           |

El idioma: el documento, la bitácora y los hallazgos en español; los textos de la interfaz, literales en inglés; los mensajes de commit en inglés.

---

## §1. Qué es esta prueba y qué no es

### §1.1 Objetivo

Encontrar, antes que el dueño:

- **Fallos**: la app hace algo distinto de lo que promete (cuenta mal el tiempo, pierde un dato, un botón no hace nada, una pantalla se rompe).
- **Roces**: funciona, pero cuesta (no se sabe dónde pulsar, una palabra confunde, hay que dar un rodeo, algo tarda sin avisar, un texto se corta).
- **Ideas**: lo que se echa en falta al usarla de verdad.

La diferencia con las pruebas que ya existen (4181 unitarias, más de sesenta specs de interfaz) es de enfoque, no de cantidad. Aquellas comprueban piezas con dobles y bases de juguete. Esta comprueba **la app empaquetada entera**, en un Windows que no ha visto nunca Afterplay, con procesos de verdad arrancando y muriendo, con los servicios reales contestando y con un historial de años.

### §1.2 Alcance

- La app de escritorio instalada con su instalador (NSIS), de principio a fin: instalación, primer arranque, uso diario, cierre, reinicio de Windows, actualización, desinstalación.
- Todas las pantallas: Home, Games, la página de un juego, Plan, Sessions, Stats, Talk, Settings, el modo TV, el overlay, la bandeja del sistema.
- El seguimiento del juego con procesos reales (ejecutables falsos propios, §5.1).
- Los servicios reales: catálogo (IGDB), imágenes (SteamGridDB), Claude para Talk, almacenamiento S3 para las partidas guardadas. Steam, solo si el dueño lo decide (PA-02).
- Las estadísticas con datos de volumen y con un conjunto pequeño de valores calculados a mano (§6.4).
- Resistencia: cortes de red, cierres bruscos, reloj cambiado, disco que desaparece, bloqueo de pantalla.
- El sync entre dispositivos y la web móvil, **solo contra un hub de pruebas** y solo si el dueño lo aprueba (PA-03).

### §1.3 Fuera de alcance

- El hub real del dueño y sus datos reales. Nunca (§2.1).
- Un teléfono físico. La web móvil, si se prueba, es en un navegador de escritorio con tamaño de móvil.
- Juegos comerciales de verdad, anti-trampas, pantalla completa exclusiva, mando físico. Se apunta qué queda sin cubrir por eso (§4.10).
- macOS y Linux.
- Auditoría de seguridad y pruebas de carga del hub.

### §1.4 Cuándo se da por terminada

- Todos los casos están ejecutados, o marcados _bloqueado_ con su motivo.
- Todo hallazgo de gravedad G1 o G2 (§7.5) está arreglado y vuelto a comprobar en la máquina, o aceptado por el dueño por escrito en el Apéndice A.
- La tanda de humo (§9) pasa entera sobre la última compilación.
- La bitácora tiene un resumen final: qué se probó, qué no, qué queda abierto.

---

## §2. Reglas firmes

Vienen de decisiones del dueño. Valen para cualquiera que ejecute este plan.

### §2.1 Lo que no se toca nunca

- **Los datos reales del dueño.** No se abre su base, ni su carpeta de datos de Afterplay, ni su perfil de desarrollo. En su PC, fuera de la máquina virtual, la app solo se arranca con `npm run dev:v2`.
- **Su hub real.** La app de la máquina virtual no se empareja jamás con él: lo que la prueba borre o invente acabaría en sus datos de verdad. El hub solo se conecta si alguien empareja (VERIFICADO: `src/main/sync/runtime.ts`), así que basta con no hacerlo.
- **Nada se publica.** Ni instaladores, ni releases, ni despliegues del hub, ni `git push`. La compilación de pruebas vive solo en `D:\AfterplayPlaytest\builds\` y dentro de la máquina.
- **Las listas de deseados de nadie.** Afterplay no las lee, y la prueba tampoco lo intenta.

### §2.2 Claves y dinero

- **Las claves reales las teclea el dueño**, una vez, dentro de la máquina virtual, en Settings de Afterplay. Quien ejecute la prueba no las escribe, no las copia, no las mueve con un guion, no las imprime ni las pega en ningún fichero. Después se guarda un punto de control (§4.6) para no repetirlo.
- Si una captura enseña una clave, se descarta y se repite tapándola. Las claves no aparecen en la bitácora ni en los hallazgos.
- **La consola del proceso principal puede llevar una clave** (pasó el 2026-12-01: al fallar una petición a Steam, la app imprimía el error entero con la clave en la dirección; hallazgo `ARM-H1`). Por eso los registros de consola que guarda el banco (`C:\Playtest\salida\consola\*.log`, dentro de la máquina) **no se copian al anfitrión, no se leen enteros y no se pegan en ningún resultado**. Si un caso necesita ese registro, se traen solo las líneas que hagan falta con un filtro ejecutado dentro de la máquina, por prefijo (por ejemplo las que empiezan por `[watcher]`), y descartando toda línea que contenga `key=`, `token`, `secret`, `Authorization` o `Bearer`. La consola de la ventana (`consola.json` del conductor) sí se puede leer. Cortar toda la red de la app para simular «sin conexión» es justo lo que provoca esas líneas: se hace solo cuando el caso lo exige y se dice.
- **La regla del dueño: nada llama a Claude sin que una persona escriba un mensaje o pulse un botón, y los resúmenes y el Player DNA no se regeneran solos.** El código no la cumple entera, y eso está VERIFICADO leyéndolo: los resúmenes de los periodos **recién cerrados** (hasta 92 días atrás) se encolan solos al arrancar y una vez al día (`src/main/memories/detect.ts`), y las curiosidades de un juego se generan solas al añadirlo a la biblioteca (`src/main/ipc/games.ts`). Lo que nunca se regenera solo es lo ya escrito que quedó desfasado. Es una decisión antigua del diseño, no un descuido; si sigue valiendo lo decide el dueño (PA-08). Para la prueba tiene dos consecuencias: es un caso (§22), y **con la clave real puesta la app gasta sin que nadie pulse nada**, sobre todo al cargar un historial de años. Ese gasto cuenta para el techo.
- **Techo de gasto de la API de Claude: 100 $ en total** (DP-03), contando los 6,39 $ gastados antes de esta prueba. Cada charla real se apunta en la bitácora con su coste. Es un techo, no un objetivo: se gasta lo que la comprobación pida y se para cuando otra tanda ya no enseña nada.
- **La app no guarda ni enseña lo que cuesta cada llamada.** La cuenta se lleva desde fuera: el dueño lee el consumo de su clave antes y después de cada tanda que gaste, y se apunta en la bitácora. Lo más seguro es una clave de Claude creada solo para esta prueba, con su propio límite de gasto (PA-11). Los casos que gastan llevan la marca **(gasta)**; se para al llegar a 85 $.
- IGDB, SteamGridDB y el S3 desechable no cuestan dinero, pero tienen límites de peticiones: no se martillean (§23).

### §2.3 Git

- Commits sin atribución a ninguna IA: sin `Co-Authored-By` y sin mencionarla como autora.
- Sin `push` ni PR salvo que el dueño lo pida, y cada permiso vale una vez.
- El trabajo va en la rama de trabajo y `v2` avanza con `merge --ff-only`.
- El repositorio es público: **ni títulos de juegos reales ni datos personales** en nada que entre en git. En los hallazgos, un juego real del catálogo se describe por su tipo («un juego con dos ediciones», «uno sin portada») y, si hace falta, por su número de catálogo; nunca por su nombre.

### §2.4 Quién escribe qué

- El código de la app y de sus tests lo escriben agentes Opus en su propio árbol de trabajo; quien dirige revisa capturas, diffs y tests antes de fusionar. Las herramientas pequeñas de la prueba, este plan, la bitácora y los hallazgos son de quien dirige.
- Los tests de interfaz automáticos se ejecutan por specs concretas, con un solo trabajador y sin reintentos; un test inestable se arregla o se marca, no se reintenta. Corren sobre `out/` tras `npm run build`.

### §2.5 Reglas de diseño que sirven de vara de medir

Son decisiones ya tomadas. Si la app las incumple, es un hallazgo aunque «funcione»:

- Solo modo oscuro («Fósforo»).
- **Una puerta para añadir un juego**: el diálogo «Add game». **Ctrl K lo encuentra todo.** **Una palabra por cosa** en toda la app.
- Las acciones de una fila están siempre a la vista: nada que solo aparezca al pasar el ratón. Sin tooltips nativos (`title`).
- Un solo formato de duración: `2h 30m`, `45m`, `12h`.
- El texto informativo no se trunca: la tarjeta se recoloca o el texto baja de línea.
- Bonito **y** práctico: cifras, listas y acciones a la vista.
- La app nunca recomienda ni filtra juegos por el tiempo que tengas esa noche.
- En Home no hay nada «abandonado»; sin letra pixelada.
- Talk hace directamente lo que solo añade, con «Undo»; lo que cambia el historial lo propone con un botón; nunca borra.
- Se respeta «reducir movimiento» del sistema.

---

## §3. Mapa de la app

Antes de escribir un solo caso se leyó la app entera, zona a zona, y de cada lectura salió un inventario: pantallas, acciones, reglas, tiempos, lo que cuentan los comentarios del código sobre fallos pasados, lo que cubren los tests y lo que al leer pareció frágil. Esta sección resume lo que vale para todas las zonas; el detalle está al abrir cada capítulo (§10 en adelante). Todo lo que aquí se afirma de la app sale de leer el código, no de ejecutarla.

### §3.1 Zonas y dónde se prueban

| Zona                          | Qué es para la persona                                                             | Capítulo | Prefijo |
| ----------------------------- | ---------------------------------------------------------------------------------- | -------- | ------- |
| Instalación y arranque        | Instalar, abrir por primera vez, que arranque con Windows, actualizar, desinstalar | §10      | `INS`   |
| Armazón                       | La ventana, la navegación, Ctrl K, los avisos                                      | §11      | `ARM`   |
| Alta                          | Añadir un juego a la biblioteca o al Plan                                          | §12      | `ALT`   |
| Escaneo de carpetas           | Que la app encuentre sola los juegos instalados                                    | §13      | `ESC`   |
| Games y la página de un juego | Tu biblioteca y todo lo que sabes de un juego                                      | §14      | `BIB`   |
| Home                          | La estantería                                                                      | §15      | `HOM`   |
| Seguimiento                   | Que la app note sola cuándo juegas y cuánto                                        | §16      | `SEG`   |
| Emuladores                    | Sesiones de un emulador y a qué juego pertenecen                                   | §17      | `EMU`   |
| Overlay, bandeja y avisos     | Lo que la app enseña fuera de su ventana                                           | §18      | `OVL`   |
| Plan                          | Lo que quieres jugar                                                               | §19      | `PLN`   |
| Sessions                      | Tu historial de partidas                                                           | §20      | `SES`   |
| Stats                         | Lo que dicen tus datos                                                             | §21      | `STA`   |
| Talk e IA                     | El compañero y todo lo que usa Claude                                              | §22      | `TLK`   |
| Catálogo, imágenes y logros   | IGDB, SteamGridDB, Steam, RetroAchievements, duraciones                            | §23      | `INT`   |
| Partidas guardadas            | Copias de tus partidas, en local y en S3                                           | §24      | `PAR`   |
| Settings                      | Todos los ajustes                                                                  | §25      | `AJU`   |
| Modo TV y mando               | La app desde el sofá                                                               | §26      | `TVM`   |
| Sync, dispositivos y móvil    | Varios PCs y el teléfono                                                           | §27      | `SYN`   |
| Datos                         | Copia, exportar, migración desde la 1.x                                            | §28      | `DAT`   |
| Resistencia                   | Qué pasa cuando algo va mal                                                        | §29      | `RES`   |
| Rendimiento                   | Que vaya suelta con años de datos                                                  | §30      | `REN`   |
| Transversales                 | Teclado, accesibilidad, tamaños, textos, coherencia                                | §31      | `TRA`   |
| Recorridos                    | Tareas completas con un objetivo de persona                                        | §32      | `REC`   |

### §3.2 Lo que la persona tiene delante

| Dónde                   | Qué es                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `/home`                 | La estantería: dónde está cada juego según su estado, con arrastre entre cajas.                                                         |
| `/games` y `/games/:id` | La biblioteca y la página de un juego (resumen, sesiones, notas, logros, partidas guardadas, gasto).                                    |
| `/plan` y `/plan/:id`   | Lo que quieres jugar: «Up next», la cola, los lanzamientos que vienen y el radar de sagas.                                              |
| `/sessions`             | El historial de partidas, el diario y la bandeja de sesiones de emulador sin asignar.                                                   |
| `/stats`                | Cuatro pestañas de cifras, el Player DNA y el Journey.                                                                                  |
| `/talk`                 | El compañero. Viene **apagado** de serie.                                                                                               |
| `/settings/:section`    | Los ajustes.                                                                                                                            |
| `/tv`                   | El modo TV: su propio inicio, biblioteca, ficha y Journey.                                                                              |
| Ctrl K                  | La paleta: juegos tuyos, juegos del catálogo, pantallas, acciones y «Ask your library».                                                 |
| «Add game»              | El único diálogo para añadir o planear un juego.                                                                                        |
| Fuera de la ventana     | La bandeja del sistema, los avisos de Windows, el overlay sobre el juego (apagado de serie, Ctrl+Mayús+Espacio) y la pantalla de carga. |

### §3.3 Lo que corre sin que nadie mire

En los tests automáticos **todo esto está apagado**. La máquina de esta prueba es el primer sitio donde corre de verdad, con claves reales.

| Qué                                                                          | Cuándo                                                                  |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Seguimiento de procesos                                                      | Cada 5 s, desde que arranca la app.                                     |
| Vigilancia de las carpetas de juegos                                         | Al cambiar una carpeta (con 20 s de espera) y cada 5 min.               |
| Copia de partidas guardadas                                                  | 8 s después de cerrarse una sesión.                                     |
| Logros de Steam y de RetroAchievements                                       | Al arrancar, mientras juegas y al cerrar un juego.                      |
| Resúmenes de periodos recién cerrados (**llama a Claude**)                   | Al arrancar y una vez al día (§2.2).                                    |
| Curiosidades de un juego (**llama a Claude**)                                | Al añadirlo a la biblioteca (§2.2).                                     |
| Radar de sagas, lanzamientos, reindexado de partidas, copia local de la base | Al arrancar y cada hora (cada uno decide si le toca).                   |
| Sync con el hub                                                              | Solo si hay hub emparejado: al arrancar, 2 s tras un cambio, cada 60 s. |
| Actualizador                                                                 | Al arrancar y cada 6 h.                                                 |
| Modo ambiente                                                                | A los 3 min sin tocar la app.                                           |

### §3.4 Los servicios de fuera

| Servicio                                  | Para qué                                                         | Clave                                       | Sin ella                                      | Trae datos del dueño                               |
| ----------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------- | -------------------------------------------------- |
| IGDB                                      | Catálogo: buscar un juego, lanzamientos, radar, catálogo de Talk | `Twitch client ID` y `Twitch client secret` | No se puede buscar en «Add game» ni en Ctrl K | No                                                 |
| SteamGridDB                               | Más portadas donde elegir                                        | `API key`                                   | Menos portadas; el alta sigue                 | No                                                 |
| HowLongToBeat, tienda de Steam, Wikipedia | Duraciones, reseñas, etiquetas, contexto                         | Ninguna                                     | —                                             | No                                                 |
| Steam                                     | Logros                                                           | `API key` y `SteamID64`                     | Sin logros de Steam                           | **Sí**: su biblioteca y sus logros                 |
| RetroAchievements                         | Logros de juegos emulados                                        | `Username` y `Web API key`                  | Sin logros retro                              | **Sí**                                             |
| Claude (API)                              | Talk, «Ask your library», Player DNA, resúmenes, curiosidades    | `API key`                                   | Nada de eso                                   | Lo que la app le mande de la biblioteca de pruebas |
| Claude Code local                         | El otro motor de Talk                                            | La sesión de Claude Code del PC             | Sin ese motor                                 | —                                                  |
| S3 o R2                                   | Copia de partidas guardadas en la nube                           | Dirección, región, bucket y dos claves      | Solo copia local                              | No                                                 |
| Hub                                       | Sync entre PCs y móvil                                           | Dirección y código                          | La app funciona igual                         | **Nunca el real** (§2.1)                           |
| GitHub                                    | Versiones nuevas de la app                                       | Ninguna                                     | —                                             | No                                                 |

Dos hechos que condicionan cómo se prueban las claves: **ninguna se valida al guardarla** (no hay «probar conexión», tampoco para el S3; una clave mala se descubre en el primer uso, a veces en silencio), y todas quedan en un fichero cifrado para el usuario de Windows de la máquina.

### §3.5 Lo que la app deja en el disco

- **El programa**: en la carpeta de programas del usuario, con acceso directo en el escritorio y en el menú Inicio, y su entrada de desinstalación.
- **El registro de Windows**: una entrada de inicio solo si se activa «Start with Windows» (arranca oculta).
- **La carpeta de datos de Afterplay** (`%APPDATA%\Afterplay`): la base (`Afterplay2.db` y sus dos ficheros auxiliares), los ajustes (`config.json`), las claves cifradas (`credentials.json`), la identidad de la máquina para las partidas, las cachés de imágenes, las copias locales de la base (una al día, cinco guardadas, de serie), las copias de partidas, las imágenes de Talk y varias cachés pequeñas.
- **Ningún fichero de registro** (§5.8).

Qué queda tras desinstalar es un caso (§10).

### §3.6 Lo que los tests automáticos no han tocado nunca

De aquí sale dónde poner más casos:

- Ningún test de interfaz lanza un proceso de verdad. El seguimiento, la bandeja, cerrar con la X, la instancia única, el bloqueo de pantalla, el overlay, los avisos de Windows y el actualizador solo tienen tests unitarios o ninguno.
- Talk se prueba con un motor que sigue un guion; «Ask your library», con respuestas simuladas; el S3, con un servidor falso en local. **Ningún test llama a Claude.**
- Solo una spec sale a la red, y solo contra el catálogo, las imágenes, las duraciones y Steam.
- Las pasadas de fondo de §3.3 no corren en los tests.
- El instalador, el primer arranque en un Windows limpio, actualizar encima y desinstalar no se han probado nunca de forma automática.

### §3.7 Lo más serio que salió al leer

Son sospechas: ninguna está comprobada. Cada una tiene su caso en el capítulo que se cita, y la lista completa está al final de cada capítulo.

| Sospecha                                                                                                                                                                    | Capítulo      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Un juego lanzado con ruta relativa, con barras normales o por otra letra de unidad no se detecta nunca: el seguimiento compara la línea de órdenes, no la ruta del proceso. | §16           |
| Play, Stop con el juego abierto y Play otra vez: la segunda sesión acabaría con duración 0.                                                                                 | §16           |
| Play y bloquear la pantalla antes de 5 s: el tiempo bloqueado contaría como jugado.                                                                                         | §16           |
| Al apagar Windows no correría el cierre ordenado de la app.                                                                                                                 | §10, §29      |
| Vincular un acceso directo o un lanzador como ejecutable: Play funciona y el tiempo no se mide.                                                                             | §12, §16      |
| «Add game» puede heredar la carpeta o el ejecutable de otro juego, y las sesiones irían al juego equivocado.                                                                | §12           |
| El control de estado preselecciona «Mark as Beaten» en un juego sin jugar.                                                                                                  | §14           |
| Una ruta desconocida o un error de pantalla deja la app sin navegación hasta reiniciarla.                                                                                   | §11           |
| Un enlace en una nota puede sacar la ventana principal de la app.                                                                                                           | §14           |
| Marcar un estado con fecha de día o pasada mientras hay una sesión abierta: la sesión quedaría abierta o recortada.                                                         | §28           |
| Editar o borrar eventos de estado puede dejar dos playthroughs activos a la vez.                                                                                            | §28           |
| La misma cifra se cuenta distinto según la pantalla (sesiones de 0 s, horas a mano, la sesión abierta).                                                                     | §21, §31      |
| Las cifras de dinero usan siempre € y suman monedas distintas.                                                                                                              | §21           |
| Hay tres o cuatro definiciones de «hoy» entre Sessions, Stats, Plan y Talk.                                                                                                 | §19 a §22     |
| Un S3 mal escrito sale como configurado; un servidor que no contesta podría bloquear las copias sin fin.                                                                    | §24           |
| En Talk, parar o cerrar a mitad puede dejar una acción hecha sin su tarjeta ni su «Undo».                                                                                   | §22           |
| Talk no guarda ni enseña lo que cuesta cada charla.                                                                                                                         | §22           |
| Las claves de Steam y de RetroAchievements pueden salir en la consola dentro de un error.                                                                                   | §23           |
| No existe restaurar una copia de la base desde la app.                                                                                                                      | §28           |
| Mensajes de error en español en una interfaz en inglés.                                                                                                                     | §11, §27, §31 |

---

## §4. El entorno: la máquina virtual

Todo se prueba dentro de una máquina virtual (DP-01). Motivos: es un Windows que no conoce Afterplay; se puede instalar, reiniciar, bloquear y romper sin tocar el PC del dueño; se vuelve a un estado conocido en segundos; y el reloj y la red se pueden manipular.

### §4.1 El anfitrión

VERIFICADO el 2026-11-30:

- Windows 11 Pro, compilación 26200, en español. 32 GB de RAM, 24 hilos, más de 1 TB libre en `D:`.
- Hyper-V instalado (servicio y cmdlets presentes). Windows Sandbox no está instalado y no se usa: no conserva estado entre arranques y las claves habría que teclearlas cada vez.
- La terminal desde la que se trabaja **no es de administrador**. Para crear y manejar máquinas hace falta que el usuario pertenezca a «Administradores de Hyper-V» (SID `S-1-5-32-578`). El dueño dice haberlo añadido (DP-02); surte efecto tras cerrar sesión de Windows y volver a entrar. Se comprueba con `Get-VM` (§4.11).

Nada de lo que sigue necesita elevar la terminal del anfitrión. Si un paso lo pidiera, se para y se le pide al dueño que lo ejecute él.

### §4.2 La máquina

| Propiedad        | Valor                                                     | Por qué                                                                                                                    |
| ---------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Nombre           | `afterplay-playtest`                                      |                                                                                                                            |
| Generación       | 2 (UEFI, arranque seguro)                                 | Lo que pide Windows 11                                                                                                     |
| Procesador       | 4 núcleos virtuales                                       | Un PC de juego modesto                                                                                                     |
| Memoria          | 8 GB fijos (sin memoria dinámica)                         | Que las medidas de rendimiento sean repetibles                                                                             |
| Disco de sistema | 80 GB, crece solo, en `D:\AfterplayPlaytest\vm\`          |                                                                                                                            |
| Segundo disco    | 20 GB, letra `G:` dentro de la máquina                    | Juegos en otra unidad; se puede **desconectar en caliente** desde el anfitrión para probar «el disco del juego ya no está» |
| Red              | Conmutador predeterminado de Hyper-V (NAT)                | Internet y la red local sin configurar nada en el anfitrión                                                                |
| Pantalla         | 1920×1080 al 100 % por defecto                            | Variantes en §31                                                                                                           |
| Windows          | 11 Pro, en español, región España, zona horaria de Madrid | Lo mismo que usa el dueño: formatos de fecha y número reales                                                               |

### §4.3 Instalar Windows **(sin montar)**

Permiso: DP-04. Instalar Windows implica aceptar su licencia en nombre del dueño; se le avisó al pedir el permiso.

La instalación es desatendida, sin clics:

1. **La imagen.** Una ISO oficial de Windows 11 en español. Si el dueño tiene una, se usa esa; si no, se descarga de microsoft.com (unos 6 GB) a `D:\AfterplayPlaytest\vm\`.
2. **El fichero de respuestas** (`autounattend.xml`), que va en la raíz de una segunda ISO pequeña (el «kit», §5.6). Windows Setup lo busca solo en las unidades extraíbles. Contiene:
   - particionado UEFI del disco de sistema y elección de la edición Pro;
   - idioma, teclado y región de España;
   - saltarse las pantallas de bienvenida y la cuenta en línea;
   - una **cuenta local `jugador`, administradora, sin contraseña, que entra sola** (DP-05). Sin contraseña a propósito: quien ejecuta la prueba no maneja ninguna;
   - al primer inicio de sesión: instalar el ayudante (§5.5) y dejar la máquina sin suspensión, sin apagado de pantalla, sin salvapantallas y sin bloqueo automático por inactividad. Un bloqueo que nadie ha pedido pausa el seguimiento y cierra las sesiones (VERIFICADO: `pause()` en `watcher.ts`), y estropearía cualquier caso que estuviera en marcha.
3. **El arranque.** Una máquina de generación 2 pide pulsar una tecla para arrancar desde el DVD. Se inyecta desde el anfitrión (§4.4, canal C).
4. **TPM.** Se intenta el TPM virtual (`Set-VMKeyProtector -NewLocalKeyProtector` y `Enable-VMTPM`). Si pidiera elevación, el fichero de respuestas desactiva la comprobación de requisitos del instalador.

Nada de esto está probado todavía. Plan B, por orden: que el dueño complete a mano las pantallas del instalador en la ventana de la máquina (diez minutos); o crear la máquina con «Creación rápida» de Hyper-V.

Al terminar: punto de control `00-windows-limpio` (§4.6).

### §4.4 Cómo se maneja la máquina

Cuatro canales. Se usa siempre el más preciso que sirva para el caso.

| Canal                     | Qué es                                                                                                                                                                                                 | Para qué                                                                                                                                                    | Estado       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **A. Ayudante**           | Un servicio pequeño dentro de la máquina, en la sesión de escritorio de `jugador`, que recibe órdenes por HTTP desde el anfitrión: ejecutar algo, lanzar un proceso, traer o llevar un fichero (§5.5). | Todo lo que no es interfaz: lanzar y matar juegos falsos, copiar bases, leer registros, instalar la compilación.                                            | (sin montar) |
| **B. Conductor**          | Un guion de Playwright que corre **dentro** de la máquina y maneja la ventana de Afterplay: clics, teclas, lecturas del DOM, capturas, errores de consola (§5.7).                                      | El grueso de los casos de pantalla.                                                                                                                         | (sin montar) |
| **C. Desde el anfitrión** | Hyper-V deja capturar la pantalla entera de la máquina e inyectarle teclas y ratón sin pasar por la red ni por una cuenta.                                                                             | Lo que ocurre fuera de la ventana de la app o sin sesión: instalador de Windows, pantalla de bloqueo, UAC, bandeja del sistema, overlay, avisos de Windows. | (sin montar) |
| **D. A mano**             | La ventana de la máquina (`vmconnect`) manejada con el ratón de verdad.                                                                                                                                | Último recurso, y la visita del dueño para teclear las claves.                                                                                              | Disponible   |

Dos modos de usar la app, que cada caso declara (§7.2):

- **Pinzas**: la app la arranca el conductor (canal B). Rápido y preciso. No vale para lo que dependa de cómo arranca una persona la app.
- **Manos**: la app arranca como la arrancaría una persona (acceso directo, inicio de Windows) y se maneja desde fuera con el canal C. Lento y fiel. Obligatorio para instalación, primer arranque, bandeja, overlay, inicio con Windows y bloqueo.

Tres cosas que no se hacen nunca en la máquina, porque cambian lo que se quiere probar:

- **Sesión mejorada o escritorio remoto.** La ventana de la máquina se usa en modo básico. Desconectar una sesión remota bloquea la sesión de Windows, y eso pausa el seguimiento.
- **Definir `AFTERPLAY_E2E_USER_DATA`.** La app empaquetada la respeta (VERIFICADO: `src/main/lib/e2e.ts`) y con ella cambia de carpeta de datos y apaga el cierre ordenado, las pasadas de fondo y el inicio con Windows.
- **Dejarla con red y una versión baja.** El actualizador mira las versiones públicas al arrancar y cada 6 horas, descarga sola la más nueva y la instala al salir (VERIFICADO: `src/main/updater.ts`). Por eso la compilación de pruebas lleva un número de versión propio y mayor (§10).

Entre los dos hay un modo intermedio: arrancar la app con su acceso directo más el indicador `--remote-debugging-port`, y que el conductor se enganche a la ventana ya abierta (DEDUCIDO: la compilación no desactiva esa opción; `electron-builder.yml` no configura «fuses»).

### §4.5 Acciones con privilegios dentro de la máquina

El ayudante corre sin elevar, como la app de una persona. Para lo que sí pide privilegios (cambiar el reloj, reglas del cortafuegos, parar un servicio) hay una tarea programada elevada, registrada en el primer inicio de sesión, que ejecuta las órdenes que el ayudante le deja en una carpeta. **(sin montar)**

Regla de fidelidad: **Afterplay y los juegos falsos nunca se lanzan elevados**, salvo en los casos que prueban justo eso (§16).

### §4.6 Puntos de control

Hyper-V guarda el estado completo de la máquina y vuelve a él en segundos.

| Punto de control    | Contiene                                                                                                                                                                                                          | Se crea                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `00-windows-limpio` | Windows recién instalado, cuenta `jugador`, ayudante                                                                                                                                                              | Tras §4.3                |
| `10-banco`          | Más las carpetas de juegos falsos, el emulador falso y el conductor                                                                                                                                               | Tras §5                  |
| `20-app-instalada`  | Más Afterplay instalada y **sin abrir nunca**. El instalador abre la app al terminar (DEDUCIDO: es lo que hace por defecto y `electron-builder.yml` no lo cambia), así que para este punto se instala en silencio | Tras INS-01              |
| `30-con-claves`     | Más la app abierta una vez y las claves tecleadas por el dueño                                                                                                                                                    | Tras la visita del dueño |
| `40-primer-mes`     | Más la persona P1 (§6.2)                                                                                                                                                                                          | Al acabar la ronda R1    |
| `50-veterana`       | Más la persona P2 cargada                                                                                                                                                                                         | Al empezar la ronda R3   |

Reglas:

- Volver a un punto anterior a `30-con-claves` **pierde las claves**. Se puede (para repetir la instalación), pero después hay que volver a `30` o superior, no seguir desde ahí.
- Tras instalar una compilación nueva sobre `30-con-claves` se crea `31-…`, `32-…`; el nombre lleva el número de compilación.
- Cada creación y cada vuelta a un punto de control se apunta en la bitácora.
- Antes de volver a un punto, se saca de la máquina todo lo que haga falta conservar (capturas, registros, bases).
- **Volver a un punto no devuelve atrás lo de fuera.** El S3 conserva lo subido después de ese punto, y la máquina vuelve con la misma identidad y un índice más viejo. Tras cada vuelta se vacía el bucket de pruebas o se cambia de prefijo, salvo en el caso que comprueba justo ese choque (§24).
- Los casos que **borran o cambian una clave real** van al final de su tanda, y después se vuelve al último punto de control con claves: una clave real borrada solo la puede volver a teclear el dueño.

### §4.7 El reloj

Una máquina virtual toma la hora del anfitrión. Desactivando ese servicio de integración, el reloj de dentro se puede mover a voluntad. **(sin montar)**

Sirve para lo que de otro modo llevaría días o no se puede esperar: una sesión que cruza la medianoche, el cambio de mes y de año, los dos cambios de hora de 2026 y 2027, «hace tres semanas que no juegas a esto», un cronómetro del móvil que lleva 24 horas mudo, un mes entero de vida en una tarde.

Límites:

- Con el reloj lejos de la hora real fallan las conexiones seguras (los certificados «no valen»). Los viajes largos se hacen **sin red**; los cortos (hasta unos días) aguantan.
- Mover el reloj **no adelanta los temporizadores internos** de la app: lo que corre «cada hora» o «cada 6 horas» cuenta tiempo real. Para esos casos hay que esperar de verdad o reiniciar la app, que es cuando hace su primera pasada.
- El reloj nunca se mueve con Afterplay a medio escribir, salvo en los casos de §29 que prueban eso.
- Al acabar un viaje se vuelve a la hora real y se reactiva la sincronización; se apunta en la bitácora.

### §4.8 La red

- **Sin red**: una regla de cortafuegos dentro de la máquina que corta todo lo saliente menos el canal del ayudante. Se pone y se quita en un segundo (§4.5). **(sin montar)**
- **Un solo servicio caído**: la misma regla, por dirección, o una entrada en el fichero `hosts` de la máquina.
- **Red lenta**: no hay forma limpia prevista. Se apunta como hueco (§4.10) y se simula en parte con servicios concretos caídos a mitad de operación.

### §4.9 La visita del dueño

Es el único paso que no puede hacer quien ejecuta la prueba (§2.2). Con la app instalada y la máquina en `20-app-instalada`:

1. El dueño abre la ventana de la máquina.
2. Abre Afterplay y va a Settings › Integrations.
3. Teclea o pega las claves que quiera probar: IGDB, SteamGridDB, Claude y, en la sección de almacenamiento de partidas, los datos del S3 desechable. Steam solo si decide que sí (PA-02).
4. Avisa. Se crea `30-con-claves`.

Las claves quedan cifradas para ese usuario de Windows de la máquina (VERIFICADO: `credentials.json`, cifrado con DPAPI), así que viajan con los puntos de control y no sirven fuera de ella. Settings tiene además exportar e importar claves; si el dueño prefiere esa vía a teclearlas, el fichero lo mueve él.

Ese primer arranque lo hace el dueño, así que **antes** de la visita se ejecutan los casos de primer arranque sin claves (§10) sobre `20-app-instalada`, y se vuelve al punto de control para dejarle la app sin estrenar.

### §4.10 Lo que esta máquina no puede probar

Se apunta para no dar por probado lo que no lo está:

- **Suspensión real del equipo.** Una máquina virtual no duerme como un portátil. Se prueba el bloqueo de pantalla y el guardado de estado de la máquina, que no es lo mismo.
- **Mando físico.** Sin un mando virtual (que exige instalar un controlador), el modo TV se prueba con teclado.
- **Juegos de verdad**: pantalla completa exclusiva, anti-trampas que ocultan la ruta del proceso, lanzadores comerciales. Los juegos falsos imitan los patrones (lanzador que abre el juego, proceso que tarda en nacer), no las rarezas de cada tienda.
- **Gráfica real.** El overlay se prueba sobre ventanas normales y sin bordes.
- **Red lenta o inestable** de forma controlada.
- **Un teléfono.**

### §4.11 Comprobación de estado

Antes de empezar una tanda, desde el anfitrión:

1. `Get-VM afterplay-playtest`: existe y en qué estado está.
2. `Get-VMCheckpoint`: qué puntos de control hay.
3. Dirección de la máquina y saludo al ayudante (devuelve versión del ayudante, usuario, hora de dentro y si Afterplay está en marcha).
4. Versión de Afterplay instalada (la dice el ayudante leyendo el ejecutable).
5. Hora de dentro frente a hora real: si difieren, alguien dejó un viaje de reloj a medias.

Si algo no coincide con la última entrada de la bitácora, se apunta antes de seguir.

### §4.12 Reinicios: quién vuelve a coger el mando **(sin montar)**

La prueba reinicia muchas cosas a propósito. La idea que lo sostiene: **el mando no vive dentro de la máquina**. Hyper-V la enciende, la apaga, la mira y le pulsa teclas desde fuera, esté como esté por dentro; y dentro, lo que hace falta arranca solo.

| Qué se reinicia                                                                       | Quién lo ordena                                                                                | Cómo se recupera el control                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Windows de la máquina, por las buenas                                                 | El ayudante (`shutdown /r`) o Hyper-V (`Restart-VM`)                                           | La cuenta `jugador` entra sola porque no tiene contraseña, y el ayudante arranca con la sesión. Desde el anfitrión se espera a que vuelva a contestar a `/hola`; su dirección puede haber cambiado y se le pregunta a Hyper-V. |
| «Corte de luz»                                                                        | Hyper-V: apagar la máquina en seco y volver a encenderla                                       | Igual.                                                                                                                                                                                                                         |
| Volver a un punto de control                                                          | Hyper-V                                                                                        | Igual: el punto de control incluye al ayudante.                                                                                                                                                                                |
| La pantalla bloqueada                                                                 | Una tecla inyectada desde Hyper-V (sin contraseña basta Intro)                                 | El ayudante sigue vivo detrás del bloqueo; lo que no hay es escritorio que manejar hasta desbloquear.                                                                                                                          |
| La máquina no arranca, se queda en una pantalla de Windows, o el ayudante no contesta | —                                                                                              | Canal C (§4.4): captura de pantalla desde Hyper-V para ver qué hay, y teclas o ratón inyectados para salir. Si no hay forma, se vuelve al último punto de control y se apunta.                                                 |
| Afterplay                                                                             | El ayudante (cerrarla, abrirla con la consola a un fichero) o, en modo manos, como una persona | No hay nada que recuperar: el ayudante no depende de la app.                                                                                                                                                                   |
| El anfitrión (el PC del dueño)                                                        | El dueño                                                                                       | Hyper-V guarda el estado de la máquina al apagarse el anfitrión (DEDUCIDO: es su comportamiento por defecto) y esta bitácora dice por dónde se iba. Al volver, §4.11.                                                          |
| La sesión de quien ejecuta la prueba                                                  | —                                                                                              | §0.2.                                                                                                                                                                                                                          |

Tras **cada** reinicio de Windows, antes de seguir con el caso: saludo al ayudante, hora de dentro, y si Afterplay arrancó sola o no. Esto último no lo provoca la prueba: el ayudante nunca abre la app al iniciar sesión, así que si aparece es por su ajuste «Start with Windows», y eso es un dato de §10.

Lo que no cubre este esquema: una cuenta **con** contraseña (no la hay), y una máquina que no llegue a encender (se vuelve al punto de control).

---

## §5. El banco de pruebas

### §5.1 El juego falso

`scripts/playtest/fake-game/FakeGame.cs`. Un programa de ventana de 200 líneas que se compila con el compilador que trae cualquier Windows y hace de juego. VERIFICADO en el anfitrión el 2026-11-30: lanzador que abre el juego, juego que se cierra solo, partida guardada y registro.

Se copia el `.exe` con el nombre que se quiera a la carpeta que se quiera, y eso es «un juego». Sus opciones vienen de un fichero `<nombre del exe>.ini` al lado (una `clave=valor` por línea) o de la línea de órdenes (`--clave=valor`), que manda:

| Opción             | Efecto                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `title=`           | Título de la ventana (por defecto, el nombre del `.exe`)                                          |
| `exitAfter=N`      | Se cierra limpiamente a los N segundos                                                            |
| `crashAfter=N`     | Muere a los N segundos con código de salida de violación de acceso                                |
| `spawn=ruta`       | Lanza otro `.exe` (ruta relativa a su carpeta)                                                    |
| `spawnDelay=N`     | … N segundos después de arrancar                                                                  |
| `spawnArgs=`       | … con estos argumentos                                                                            |
| `exitAfterSpawn=1` | … y se va nada más lanzarlo: un **lanzador**                                                      |
| `saveFile=ruta`    | Una «partida»: un contador que reescribe en cada salida limpia. Admite variables como `%APPDATA%` |
| `fullscreen=1`     | Sin bordes, ocupando la pantalla                                                                  |
| `log=ruta`         | Dónde apunta sus horas (por defecto, `<nombre del exe>.log`)                                      |

**El registro es la verdad.** Cada juego falso apunta en UTC cuándo arrancó y cuándo paró. La sesión que Afterplay registre se compara con eso. El seguimiento mira los procesos cada 5 segundos (VERIFICADO: `POLL_INTERVAL_MS`, `src/main/watcher/watcher.ts`), así que la tolerancia de partida es de **hasta 5 s tarde en el inicio y hasta 5 s tarde en el fin**; una diferencia de duración mayor de 10 s es un hallazgo. Es provisional: confirmar cada proceso candidato le cuesta al seguimiento lanzar un PowerShell (entre medio segundo y dos en una máquina virtual), así que en la ronda R0 se mide el retraso real con veinte lanzamientos y se fija la tolerancia con ese dato. **Medido el 2026-12-01** con ocho partidas de 30 s: inicio entre 1,1 y 4,9 s tarde, fin entre 0,1 y 3,8 s tarde, y la duración apuntada se queda 1 s corta. La tolerancia de partida vale.

Un proceso al que se mata no puede escribir su línea de fin. Por eso el juego falso reescribe además, una vez por segundo, un fichero `<nombre del exe>.alive` con la hora: tras matarlo, ese fichero dice su último instante con vida, con un segundo de margen (VERIFICADO en el anfitrión).

Por qué no el Bloc de notas: en Windows 11 es una app de la Tienda y no es seguro que el proceso que queda en marcha tenga la ruta que se vinculó.

### §5.2 Cómo detecta Afterplay un juego (lo que el banco tiene que respetar)

VERIFICADO en `src/main/watcher/watcher.ts`:

1. Cada 5 s lista los procesos y se queda con los que se llaman igual (en minúsculas) que el `.exe` de algún juego o emulador vigilado.
2. De esos, lee la línea de órdenes y comprueba que **contiene la ruta completa** configurada. Si la contiene, el juego está en marcha.
3. Solo si no pudo leer la línea de órdenes, mira si el fichero `.exe` configurado está bloqueado por estar ejecutándose.

Consecuencias para el banco: los juegos falsos se lanzan siempre **con su ruta completa**, como hace el Explorador al hacer doble clic. Lanzarlos con ruta relativa es un caso de prueba aparte (SOSPECHA: no se detectaría; §16).

### §5.3 Las carpetas de juegos **(sin montar)**

Dentro de la máquina:

```
C:\Juegos\                      biblioteca principal
  Lantern Hollow\LanternHollow.exe
  Saltmarsh Tales\Saltmarsh.exe          + Saltmarsh.ini (partida en %APPDATA%)
  Brassline\Launcher.exe                 lanzador → bin\Brassline-Win64.exe
  …
C:\Juegos con espacios y acentos\Cañón Ñandú\Cañón.exe
C:\Juegos\Dos iguales A\game.exe         mismo nombre de .exe
C:\Juegos\Dos iguales B\game.exe         en dos carpetas
G:\Biblioteca\…                          la segunda unidad (§4.2)
C:\Emuladores\EmuFalso\EmuFalso.exe      el emulador falso (§5.4)
C:\Roms\<consola>\<juego>.rom            ficheros vacíos con nombre de juego inventado
```

La lista completa de juegos del banco y qué patrón imita cada uno está en §6.3.

### §5.4 El emulador falso **(sin montar)**

Una copia del juego falso con otro nombre. Para Afterplay un emulador es un `.exe` vigilado que abre una sesión **sin juego asignado** (VERIFICADO: `createEmulatorSession`, `watcher.ts`); a qué juego pertenece se decide después, en la bandeja Pending. El detalle de qué necesita para parecer un emulador concreto se fija en §17.

### §5.5 El ayudante **(sin montar)**

Un guion de Node que arranca con la sesión de `jugador` (sin elevar) y escucha en un puerto de la máquina. El anfitrión le habla por HTTP con un testigo aleatorio generado al montar el banco. Órdenes:

| Orden                          | Hace                                                                        |
| ------------------------------ | --------------------------------------------------------------------------- |
| `GET /hola`                    | Versión, usuario, hora de dentro, si Afterplay corre                        |
| `POST /ejecuta`                | Ejecuta una orden y devuelve salida y código                                |
| `POST /lanza`                  | Arranca un proceso sin esperarlo (un juego falso, la app) y devuelve su pid |
| `POST /mata`                   | Mata un proceso por pid o por nombre                                        |
| `PUT /fichero`, `GET /fichero` | Lleva o trae un fichero                                                     |
| `POST /elevado`                | Deja una orden a la tarea elevada (§4.5) y espera su resultado              |

Node no se instala: se copia el ejecutable del anfitrión dentro del kit. La dirección de la máquina cambia cada vez que se reinicia el anfitrión; se pregunta a Hyper-V cada vez (§4.11).

### §5.6 El kit **(sin montar)**

Una ISO pequeña que se monta como segunda unidad de DVD de la máquina. Lleva el fichero de respuestas (§4.3), Node, el ayudante, el conductor con `playwright-core`, el juego falso compilado y el guion que crea las carpetas de §5.3. Se genera en el anfitrión con un guion de `scripts/playtest/`; no se guarda en git.

Lo que cambia a menudo (una compilación nueva de Afterplay, una base generada) no va en el kit: lo lleva el ayudante.

### §5.7 El conductor **(sin montar)**

Guiones de Playwright que corren dentro de la máquina. Cada guion recibe un caso o un recorrido y deja en una carpeta de salida: capturas numeradas, el texto visible de cada pantalla, los errores de la consola de la ventana y un resumen en JSON. El ayudante trae esa carpeta al anfitrión.

Reglas del conductor:

- Busca los controles **como una persona**: por su texto visible o su nombre accesible. Si un control solo se puede encontrar por un identificador interno, eso ya es un dato sobre accesibilidad (§31).
- No toca la base ni llama a la API interna de la app para «preparar» un caso que una persona prepararía con la interfaz. Los datos de volumen entran por §6.5, con la app cerrada.
- Tras cada acción espera a lo que una persona vería (el aviso, la fila nueva), no un tiempo fijo.
- Cada error de consola y cada petición fallida se guarda aunque el caso «pase»: son hallazgos candidatos.

### §5.8 Dónde mirar además de la pantalla

| Fuente                         | Qué dice                                                                                                           | Cómo                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registro de cada juego falso   | Horas reales de inicio y fin                                                                                       | Fichero `.log` junto al `.exe`                                                                                                                                                                                                                                                                                                                              |
| La base de Afterplay           | Qué quedó guardado de verdad                                                                                       | **Una copia**, sacada con la app cerrada, leída en el anfitrión en solo lectura. Nunca se abre la base viva                                                                                                                                                                                                                                                 |
| Salida de consola de Afterplay | Qué camino tomó el seguimiento (`[watcher] [start]`, `[adopt]`, `[stop]`…) y cualquier error del proceso principal | **La app no escribe ningún fichero de registro** (VERIFICADO: solo `console.*` en `src/main`). Arrancada desde su acceso directo, esa salida se pierde. Para tenerla, el ayudante arranca el mismo ejecutable, sin elevar y sin más argumentos, con la salida redirigida a un fichero (DEDUCIDO, sin probar). Los casos en modo manos no tienen esta fuente |
| Consola de la ventana          | Errores de interfaz                                                                                                | El conductor                                                                                                                                                                                                                                                                                                                                                |
| Visor de eventos de Windows    | Cierres inesperados de la app                                                                                      | Ayudante                                                                                                                                                                                                                                                                                                                                                    |
| Procesos                       | Memoria y CPU de Afterplay, procesos huérfanos tras cerrar                                                         | Ayudante                                                                                                                                                                                                                                                                                                                                                    |
| Disco                          | Qué ficheros crea y cuánto ocupan; qué deja al desinstalar                                                         | Ayudante                                                                                                                                                                                                                                                                                                                                                    |
| Registro de Windows            | Inicio con Windows, desinstalador                                                                                  | Ayudante                                                                                                                                                                                                                                                                                                                                                    |

---

## §6. Los datos

### §6.1 Principios

- **Todo lo generado y todo lo que entra en git usa títulos inventados.** El catálogo real solo se toca en vivo, buscando dentro de la app, y lo que salga no se escribe en el repositorio (§2.3).
- **Cada número que se comprueba tiene que poder calcularse por otro camino.** Por eso hay un conjunto pequeño con los valores esperados hechos a mano (§6.4) y un conjunto grande cuyo generador calcula sus propios totales por un camino distinto al de la app (§6.5).
- **Los datos entran como entrarían de verdad siempre que sea práctico**: con la interfaz y jugando. Solo el volumen entra por fichero.

### §6.2 Las cuatro personas

| Persona                 | Quién es                                                                                                          | Cómo se construye                                                                                                                                                                                                                                                                                  | Para qué                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **P0 · Recién llegada** | Acaba de instalar. No tiene nada.                                                                                 | No se construye: es el punto de control `30-con-claves` (o `20` sin claves).                                                                                                                                                                                                                       | Primer arranque, pantallas vacías, la primera alta, la primera sesión.     |
| **P1 · Primer mes**     | Lleva cuatro semanas. Unos 25 juegos, 40 sesiones, 8 en el Plan, dos acabados y uno abandonado.                   | **A mano**, con la interfaz y jugando a los juegos falsos, a lo largo de la ronda R1. Sesiones cortas reales, horas apuntadas a mano donde la app lo permita (en la 2.0 no se pueden crear sesiones a mano) y viajes de reloj entre días y, para las sesiones largas, con el juego abierto (§4.7). | Uso diario normal. Es la persona con la que se hacen los recorridos (§32). |
| **P2 · Veterana**       | Seis años (2021 a 2026), unos 420 juegos en la biblioteca y 60 en el Plan, unas 6000 sesiones, varios emuladores. | **Generada** con semilla fija y copiada a la máquina con la app cerrada (§6.5).                                                                                                                                                                                                                    | Stats, Sessions, Home y búsquedas con volumen; rendimiento.                |
| **P3 · Límites**        | Treinta juegos, cada uno elegido para tocar un borde.                                                             | Generada, con cada fila escrita a propósito.                                                                                                                                                                                                                                                       | Comprobar cifras exactas y casos raros (§6.4).                             |

P2 incluye a propósito temporadas sin jugar, semanas de atracón, juegos rejugados, juegos del Plan que llevan años esperando y un reparto realista de horas (pocos juegos con muchas horas, muchos con pocas).

### §6.3 Los juegos del banco

Cada fila es una carpeta de §5.3. La columna «Imita» es el motivo de que exista.

| #   | Título inventado          | Carpeta y `.exe`                                                                                                                                         | Imita                                                                                                                                                      |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Lantern Hollow            | `C:\Juegos\Lantern Hollow\LanternHollow.exe`                                                                                                             | Un juego normal. El caso base de todo.                                                                                                                     |
| 2   | Saltmarsh Tales           | `…\Saltmarsh Tales\Saltmarsh.exe`, partida en `%APPDATA%\Saltmarsh Tales\slot1.sav`                                                                      | Juego que guarda en la carpeta de datos del usuario.                                                                                                       |
| 3   | Tidewatch                 | `…\Tidewatch\Tidewatch.exe`, partida en `…\Tidewatch\saves\`                                                                                             | Juego que guarda junto al ejecutable.                                                                                                                      |
| 4   | Brassline                 | `…\Brassline\Launcher.exe` → `bin\Brassline-Win64.exe`                                                                                                   | Lanzador que abre el juego y se va. Se vincula el de dentro…                                                                                               |
| 5   | Brassline (mal vinculado) | el mismo, vinculando `Launcher.exe`                                                                                                                      | …o lo que haría alguien que no lo sabe: vincular el lanzador.                                                                                              |
| 6   | Hearthline                | lanzador con `spawnDelay=40`                                                                                                                             | Lanzador lento: el juego de verdad tarda 40 s en nacer.                                                                                                    |
| 7   | Hearthline (muy lento)    | el mismo con `spawnDelay=150`                                                                                                                            | El juego nace después de cualquier periodo de gracia.                                                                                                      |
| 8   | Pinwheel                  | `exitAfter=2`                                                                                                                                            | Se cierra antes del primer sondeo.                                                                                                                         |
| 9   | Cinder and Oak            | `crashAfter=3`                                                                                                                                           | Revienta al arrancar.                                                                                                                                      |
| 10  | Dos iguales A y B         | `…\Dos iguales A\game.exe` y `…\Dos iguales B\game.exe`                                                                                                  | Mismo nombre de `.exe` en dos juegos.                                                                                                                      |
| 11  | Cañón Ñandú               | `C:\Juegos con espacios y acentos\Cañón Ñandú\Cañón.exe`                                                                                                 | Espacios, acentos y eñes en la ruta y en el nombre.                                                                                                        |
| 12  | 夜明けの塔                | carpeta y `.exe` con esos caracteres                                                                                                                     | Fuera del alfabeto latino.                                                                                                                                 |
| 13  | QUILLFALL                 | `C:\JUEGOS\QUILLFALL\QUILLFALL.EXE`, lanzado en minúsculas y al revés                                                                                    | Mayúsculas y minúsculas en la ruta.                                                                                                                        |
| 14  | Ruta larga                | una ruta de más de 260 caracteres                                                                                                                        | El límite clásico de Windows.                                                                                                                              |
| 15  | Glasswork                 | `G:\Biblioteca\Glasswork\Glasswork.exe`                                                                                                                  | Segunda unidad, que se puede desconectar.                                                                                                                  |
| 16  | Mothlight                 | `fullscreen=1`                                                                                                                                           | Ventana sin bordes a pantalla completa (overlay).                                                                                                          |
| 17  | Ember Atlas               | `EmberAtlas.exe` y `EmberAtlas-Editor.exe`                                                                                                               | Un juego con dos ejecutables.                                                                                                                              |
| 18  | Acceso directo            | un `.lnk` que apunta a Lantern Hollow                                                                                                                    | Alguien vincula el acceso directo en vez del `.exe`.                                                                                                       |
| 19  | Elevado                   | Lantern Hollow lanzado «como administrador»                                                                                                              | Proceso al que una app sin elevar quizá no puede leerle la ruta.                                                                                           |
| 20  | De 32 bits                | el juego falso compilado para x86                                                                                                                        | Proceso de 32 bits.                                                                                                                                        |
| 21  | Con argumentos            | lanzado con `-windowed -skipintro "ruta con espacios"`                                                                                                   | Línea de órdenes con argumentos y comillas.                                                                                                                |
| 22  | Ruta relativa             | lanzado desde su carpeta como `.\LanternHollow.exe`, **desde `cmd.exe`** (PowerShell pondría la ruta completa)                                           | La línea de órdenes no lleva la ruta completa (§5.2).                                                                                                      |
| 23  | Relanzador                | el `.exe` vinculado lanza `Launcher.exe` y se va; el lanzador, a los 40 s, vuelve a lanzar el `.exe` vinculado con `--spawn=` para que esta vez se quede | Lo que hacen las tiendas: el juego que pulsas se cierra y vuelve a nacer más tarde. Es la única forma de ejercitar el periodo de gracia con el botón Play. |

### §6.4 El conjunto de límites y sus valores esperados (P3)

P3 es una base generada (§6.6) con 35 juegos y unas 930 sesiones: 29 en la biblioteca, 6 en el Plan y 1 borrado. Cada fila está escrita a propósito para tocar un borde. Las cifras esperadas (tabla C) se calcularon **fuera de la app**, con un guion propio (`scripts/playtest/p3-oracle/p3oracle.py`; se ejecuta con `python -X utf8` y reproduce estas cifras) que reimplementa cada fórmula leída en el código y una zona Europe/Madrid escrita a mano. Así, una diferencia con la pantalla es un hallazgo o un error de este oráculo; nunca se da por buena la pantalla.

**Reloj para comprobar.** La máquina tiene que estar en **2026-12-10 12:00 hora de Madrid (CET, +01:00)**, sin red (§4.7), antes de abrir Stats, Sessions o Games. Algunas cifras dependen de «hoy»: la racha actual, la ventana de 12 meses, el ritmo de 90 días y la sesión en vivo. Las demás no.

**Notación**

- Horas «Xh Ym» = `formatHours`: minutos redondeados, «0h» si el total es ≤ 0 (`src/shared/format.ts`).
- Dinero «€x.xx» = `formatMoney`: siempre «€» y dos decimales (mismo fichero).
- Las horas de las sesiones son locales de Madrid, con su desfase.
- D1 = este PC (el de la máquina). D2 = «OTRO-PC», un segundo dispositivo.

#### Tabla A. Los juegos

| Id  | Título (exacto)                                  | Dónde       | Borde que toca                                                                                  |
| --- | ------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------- |
| G01 | `Lanternfall`                                    | Biblioteca  | 2000 h en 900 sesiones, una al día durante 900 días seguidos (racha de 900). Líder de todo.     |
| G02 | `Q`                                              | Biblioteca  | Título de 1 carácter. Una sola sesión, de **0 s**.                                              |
| G03 | `20482048`                                       | Biblioteca  | Título solo dígitos. Sesiones de **1 s, 59 s y 60 s**. Abandonado y retomado: Playthrough 2.    |
| G04 | `Marathon of Ash`                                | Biblioteca  | Sesión de **40 h** que cruza dos medianoches.                                                   |
| G05 | título de **150 caracteres** (abajo)             | Biblioteca  | Sesión que cruza la **medianoche**.                                                             |
| G06 | `Pixel Garden 🌱🎮`                              | Biblioteca  | Emoji. Sesión que cruza el **fin de mes**. **Acabado dos veces.** Gasto en **USD**.             |
| G07 | `"Quote" / Back\slash`                           | Biblioteca  | Comillas y barras. Sesión que cruza el **fin de año**. On Hold.                                 |
| G08 | `حكاية الرمال`                                   | Biblioteca  | Árabe (derecha a izquierda). Sesión en el **cambio a horario de verano**.                       |
| G09 | `Twin Harbor`                                    | Biblioteca  | Título repetido (A). Sesión en el **cambio a horario de invierno**.                             |
| G10 | `Twin Harbor`                                    | Biblioteca  | Título repetido (B). **Sin sesiones ni estado**: Unplayed.                                      |
| G11 | `  Spaced Out  ` (dos espacios delante y detrás) | Biblioteca  | Espacios al principio y al final. Solapada con G12.                                             |
| G12 | `Ironwake`                                       | Biblioteca  | **Solapada** con G11 (juegos distintos a la vez).                                               |
| G13 | `Doubletap`                                      | Biblioteca  | Dos sesiones **pegadas** con 1 s de hueco.                                                      |
| G14 | `Elsewhere Saga`                                 | Biblioteca  | **Acabado sin sesiones** (se jugó en otro sitio): 35 h a mano, fechas con precisión de **mes**. |
| G15 | `Year Only`                                      | Biblioteca  | Fechas con precisión de **año**; 12 h a mano.                                                   |
| G16 | `Free Orbit`                                     | Biblioteca  | **Gratis** (gasto 0) con muchas horas: coste por hora €0.00.                                    |
| G17 | `Gilded Shelf`                                   | Biblioteca  | **Caro con 0 h**: coste por hora «—». Unplayed.                                                 |
| G18 | `Cent Store`                                     | Biblioteca  | Gasto de **céntimos** (0.01).                                                                   |
| G19 | `Whale Tower`                                    | Biblioteca  | Gasto **enorme** (999999.99) y un **negativo** (−59.99).                                        |
| G20 | `Neverending Fields`                             | Biblioteca  | **Endless**, 300 h a mano (sin año), Resting.                                                   |
| G21 | `Negative Hours`                                 | Biblioteca  | Horas a mano **negativas** (−10), Dropped.                                                      |
| G22 | `Undated Legacy`                                 | Biblioteca  | 20 h a mano **sin ninguna fecha**, sin estado.                                                  |
| G23 | `Future Ending`                                  | Biblioteca  | «Beaten» con fecha **futura** (2030).                                                           |
| G24 | `Two Fronts`                                     | Biblioteca  | **Dos playthroughs activos** a la vez.                                                          |
| G25 | `Ghost Entry`                                    | **Borrado** | Juego con lápida, con una sesión y un gasto: no debe contar en nada.                            |
| G26 | `Lost Second`                                    | Biblioteca  | Tres playthroughs con el **2 borrado**: etiquetas 1 y 3.                                        |
| G27 | `Cartridge Kid`                                  | Biblioteca  | **Emulado** (plataforma A, emulador E1), sesión asignada.                                       |
| G28 | `Disc Runner`                                    | Biblioteca  | **Emulado** (plataforma B, emulador E2), sesión asignada.                                       |
| G29 | `Elsewhere Live`                                 | Biblioteca  | Sesión **abierta en D2** (otro PC) desde hoy a las 10:00.                                       |
| G36 | `Paperwork Beaten`                               | Biblioteca  | «Beaten» con precisión **`unknown`** (alta sin fechas) y 8 h a mano.                            |
| P30 | `Someday Spire`                                  | Plan        | Planeado normal, sin fijar, sin nota.                                                           |
| P31 | `Pinned Peak`                                    | Plan        | Fijado en «Up next», con nota.                                                                  |
| P32 | `Unreleased Utopia`                              | Plan        | **Aún no ha salido** (salida 2027-03-17, precisión día, en `game_metadata`).                    |
| P33 | `Bought Not Played`                              | Plan        | Planeado **con compra** (19.99): cuenta en «Total spent».                                       |
| P34 | `Round Tripper`                                  | Plan        | Fue **Plan → biblioteca → Plan**; conserva un playthrough vacío.                                |
| P35 | `Long Wait`                                      | Plan        | Lleva **casi tres años** esperando (planeado el 2024-01-02).                                    |

Título de G05, exacto, 150 caracteres:

`The Extraordinarily Long and Winding Chronicle of the Lighthouse Keeper Who Mapped Every Tide, Storm, Gull and Shipwreck Along the Coast Forever xxxx`

(Lo que hay antes de las «x» mide 146 caracteres; las 4 «x» lo completan a 150.)

**Emuladores**: E1 `EmuFalso A` y E2 `EmuFalso B`, con una sesión de E1 **sin asignar** (2025-07-09 19:00–19:45 +02:00, 2700 s). No suma en ninguna cifra de juego.

#### Tabla B. Las filas

**B.1 Playthroughs, eventos, horas a mano y gastos**

Todos los eventos los escribe D1. «dt» es precisión `datetime`.

| Juego         | Playthrough                | Horas a mano | Eventos (tipo · hora local · precisión)                                                                     | Gastos (importe · moneda · tipo · fecha, precisión día)                           |
| ------------- | -------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| G01           | P1                         | —            | started · 2024-01-01 10:00:00 · dt; completed · 2026-06-18 12:13:20 · dt                                    | 40.00 · EUR · purchase · 2024-01-01                                               |
| G02           | P1                         | —            | started · 2025-03-03 20:00:00 · dt                                                                          | —                                                                                 |
| G03           | P1                         | —            | started · 2025-03-04 20:00:00 · dt; dropped · 2025-03-10 00:00 · day                                        | —                                                                                 |
| G03           | P2                         | —            | started · 2025-09-01 18:00:00 · dt                                                                          | —                                                                                 |
| G04           | P1                         | —            | started · 2025-11-14 18:00:00 · dt; completed · 2025-11-16 10:00:00 · dt                                    | —                                                                                 |
| G05           | P1                         | —            | started · 2024-05-10 23:30:00 · dt                                                                          | —                                                                                 |
| G06           | P1                         | —            | started · 2024-08-31 22:00:00 · dt; completed · 2024-09-01 02:00:00 · dt                                    | 15.00 · **USD** · purchase · 2024-08-31                                           |
| G06           | P2                         | —            | started · 2025-12-20 21:00:00 · dt; completed · 2025-12-20 23:00:00 · dt                                    | —                                                                                 |
| G07           | P1                         | —            | started · 2025-12-31 22:00:00 · dt; on_hold · 2026-01-05 00:00 · day                                        | —                                                                                 |
| G08           | P1                         | —            | started · 2026-03-29 01:30:00 · dt                                                                          | —                                                                                 |
| G09           | P1                         | —            | started · 2026-10-25 01:30:00 (+02:00) · dt                                                                 | —                                                                                 |
| G10           | P1                         | —            | —                                                                                                           | —                                                                                 |
| G11           | P1                         | —            | started · 2026-04-10 20:00:00 · dt                                                                          | —                                                                                 |
| G12           | P1                         | —            | started · 2026-04-10 21:00:00 · dt                                                                          | —                                                                                 |
| G13           | P1                         | —            | started · 2026-05-02 18:00:00 · dt                                                                          | —                                                                                 |
| G14           | P1                         | 35           | started · 2024-02-01 00:00 · **month**; completed · 2024-06-01 00:00 · **month**                            | —                                                                                 |
| G15           | P1                         | 12           | started · 2025-01-01 00:00 · **year**; completed · 2025-01-01 00:00 · **year** (creado después del started) | —                                                                                 |
| G16           | P1                         | 150          | started · 2024-03-01 20:00:00 · dt                                                                          | 0 · EUR · purchase · 2024-03-01                                                   |
| G17           | P1                         | —            | —                                                                                                           | 249.99 · EUR · purchase · 2025-06-01                                              |
| G18           | P1                         | —            | started · 2026-02-02 20:00:00 · dt                                                                          | 0.01 · EUR · purchase · 2026-02-02                                                |
| G19           | P1                         | —            | started · 2026-03-01 20:00:00 · dt                                                                          | 999999.99 · EUR · purchase · 2026-03-01; −59.99 · EUR · ingame_spend · 2026-03-02 |
| G20 (endless) | P1                         | 300          | started · 2024-01-15 20:00:00 · dt; resting · 2026-07-01 00:00 · day                                        | —                                                                                 |
| G21           | P1                         | −10          | started · 2026-01-10 00:00 · day; dropped · 2026-01-20 00:00 · day                                          | —                                                                                 |
| G22           | P1                         | 20           | —                                                                                                           | —                                                                                 |
| G23           | P1                         | —            | started · 2026-09-01 20:00:00 · dt; completed · **2030-01-01** 00:00 · day                                  | —                                                                                 |
| G24           | P1                         | —            | started · 2026-08-01 00:00 · day                                                                            | —                                                                                 |
| G24           | P2 (creado después)        | —            | started · 2026-07-01 00:00 · day                                                                            | —                                                                                 |
| G25 (borrado) | P1                         | —            | started · 2025-05-05 20:00:00 · dt                                                                          | 50.00 · EUR · purchase · 2025-05-05                                               |
| G26           | P1                         | —            | started · 2024-10-01 20:00:00 · dt; completed · 2024-10-05 00:00 · day                                      | —                                                                                 |
| G26           | P2 (**borrado**)           | —            | —                                                                                                           | —                                                                                 |
| G26           | P3                         | —            | started · 2025-10-01 20:00:00 · dt                                                                          | —                                                                                 |
| G27           | P1 (plataforma `Emulated`) | —            | started · 2025-07-07 19:00:00 · dt                                                                          | —                                                                                 |
| G28           | P1 (plataforma `Emulated`) | —            | started · 2025-07-08 19:00:00 · dt                                                                          | —                                                                                 |
| G29           | P1                         | —            | started · 2026-11-20 20:00:00 · dt                                                                          | —                                                                                 |
| G36           | P1                         | 8            | completed · 2025-02-14 12:00:00 · **unknown**                                                               | —                                                                                 |
| P33           | (ninguno)                  | —            | —                                                                                                           | 19.99 · EUR · purchase · 2025-11-11                                               |
| P34           | P1 vacío                   | —            | —                                                                                                           | —                                                                                 |

**B.2 Plan** (`plan_entries`; los `addedAt` de `games` van a las 12:00 del mismo día)

| Juego | `plannedAt`          | `pinnedAt`       | Nota             | Historia                                                                                                                                                                       |
| ----- | -------------------- | ---------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P30   | 2025-02-01 12:00     | —                | —                | —                                                                                                                                                                              |
| P31   | 2025-05-01 12:00     | 2025-05-02 12:00 | `para el verano` | —                                                                                                                                                                              |
| P32   | 2026-06-01 12:00     | —                | —                | `game_metadata.releaseDate` = 2027-03-17, precisión day                                                                                                                        |
| P33   | 2025-11-11 12:00     | —                | —                | —                                                                                                                                                                              |
| P34   | **2024-07-01** 12:00 | —                | `ida y vuelta`   | Planeado el 2024-04-01. Promocionado el 2024-06-01 (entrada con lápida, `promotedAt`, P1 creado sin eventos). Devuelto el 2024-07-01: entrada resucitada, `promotedAt` = null. |
| P35   | 2024-01-02 12:00     | —                | —                | —                                                                                                                                                                              |

**B.3 Sesiones**

Todas cerradas por su dueño (`closedBy='owner'`), `startedBy='watcher'`, `source='measured'`, precisión `datetime`.

| Juego / PT                   | Inicio (Madrid)                                                     | Fin (Madrid)                                        | `durationSec`                              | Dispositivo |
| ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------ | ----------- |
| G01 / P1                     | **cada día** del 2024-01-01 al 2026-06-18 a las 10:00:00 (900 días) | el mismo día a las 12:13:20                         | **8000** cada una (900 × 8000 = 7 200 000) | D1          |
| G02 / P1                     | 2025-03-03 20:00:00 +01:00                                          | 2025-03-03 20:00:00 +01:00                          | **0**                                      | D1          |
| G03 / P1                     | 2025-03-04 20:00:00 +01:00                                          | 2025-03-04 20:00:01 +01:00                          | **1**                                      | D1          |
| G03 / P1                     | 2025-03-05 20:00:00 +01:00                                          | 2025-03-05 20:00:59 +01:00                          | **59**                                     | D1          |
| G03 / P1                     | 2025-03-06 20:00:00 +01:00                                          | 2025-03-06 20:01:00 +01:00                          | **60**                                     | D1          |
| G03 / P2                     | 2025-09-01 18:00:00 +02:00                                          | 2025-09-01 19:30:00 +02:00                          | 5400                                       | D1          |
| G04 / P1                     | 2025-11-14 18:00:00 +01:00 (viernes)                                | 2025-11-16 10:00:00 +01:00                          | **144000** (40 h)                          | D1          |
| G05 / P1                     | 2024-05-10 23:30:00 +02:00                                          | 2024-05-11 01:30:00 +02:00                          | 7200                                       | D1          |
| G06 / P1                     | 2024-08-31 22:00:00 +02:00                                          | 2024-09-01 02:00:00 +02:00                          | 14400                                      | D1          |
| G06 / P2                     | 2025-12-20 21:00:00 +01:00                                          | 2025-12-20 23:00:00 +01:00                          | 7200                                       | D1          |
| G07 / P1                     | 2025-12-31 22:00:00 +01:00                                          | 2026-01-01 04:00:00 +01:00                          | 21600                                      | D1          |
| G08 / P1                     | 2026-03-29 01:30:00 **+01:00**                                      | 2026-03-29 03:30:00 **+02:00**                      | **3600** (las 02:00 no existen)            | D1          |
| G09 / P1                     | 2026-10-25 01:30:00 **+02:00**                                      | 2026-10-25 03:30:00 **+01:00**                      | **10800** (las 02:00 pasan dos veces)      | D1          |
| G11 / P1                     | 2026-04-10 20:00:00 +02:00                                          | 2026-04-10 22:00:00 +02:00                          | 7200                                       | D1          |
| G12 / P1                     | 2026-04-10 21:00:00 +02:00                                          | 2026-04-10 23:00:00 +02:00                          | 7200                                       | D1          |
| G13 / P1                     | 2026-05-02 18:00:00 +02:00                                          | 2026-05-02 19:00:00 +02:00                          | 3600                                       | D1          |
| G13 / P1                     | 2026-05-02 19:00:01 +02:00                                          | 2026-05-02 20:00:00 +02:00                          | 3599                                       | D1          |
| G16 / P1                     | 2024-03-01 20:00:00 +01:00                                          | 2024-03-01 23:00:00 +01:00                          | 10800                                      | D1          |
| G18 / P1                     | 2026-02-02 20:00:00 +01:00                                          | 2026-02-02 20:30:00 +01:00                          | 1800                                       | D1          |
| G19 / P1                     | 2026-03-01 20:00:00 +01:00                                          | 2026-03-01 21:00:00 +01:00                          | 3600                                       | D1          |
| G20 / P1                     | 2026-06-30 20:00:00 +02:00                                          | 2026-06-30 22:00:00 +02:00                          | 7200                                       | D1          |
| G23 / P1                     | 2026-09-01 20:00:00 +02:00                                          | 2026-09-01 21:00:00 +02:00                          | 3600                                       | D1          |
| G24 / P1                     | 2026-08-02 20:00:00 +02:00                                          | 2026-08-02 21:00:00 +02:00                          | 3600                                       | D1          |
| G25 / P1 (**juego borrado**) | 2025-05-05 20:00:00 +02:00                                          | 2025-05-05 22:00:00 +02:00                          | 7200                                       | D1          |
| G26 / P1                     | 2024-10-01 20:00:00 +02:00                                          | 2024-10-01 21:00:00 +02:00                          | 3600                                       | D1          |
| G26 / P3                     | 2025-10-01 20:00:00 +02:00                                          | 2025-10-01 21:00:00 +02:00                          | 3600                                       | D1          |
| G27 / P1 (emulador E1)       | 2025-07-07 19:00:00 +02:00                                          | 2025-07-07 20:30:00 +02:00                          | 5400                                       | D1          |
| G28 / P1 (emulador E2)       | 2025-07-08 19:00:00 +02:00                                          | 2025-07-08 20:00:00 +02:00                          | 3600                                       | D1          |
| E1 sin asignar               | 2025-07-09 19:00:00 +02:00                                          | 2025-07-09 19:45:00 +02:00                          | 2700                                       | D1          |
| G29 / P1                     | 2026-11-20 20:00:00 +01:00                                          | 2026-11-20 21:00:00 +01:00                          | 3600                                       | **D2**      |
| G29 / P1                     | 2026-12-10 10:00:00 +01:00                                          | **abierta** (`endedAt` null, `lastSeenAt` = inicio) | null                                       | **D2**      |

**Cobertura de la lista mínima de §6.4**

| Requisito                                                                                   | Dónde está                                   |
| ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Sesiones de 0 / 1 / 59 / 60 s y de 40 h                                                     | G02, G03, G04                                |
| Cruces de medianoche, fin de mes, fin de año, horario de verano y de invierno               | G05, G06, G07, G08, G09                      |
| Sesiones solapadas de juegos distintos; pegadas del mismo con 1 s de hueco                  | G11 + G12; G13                               |
| Juego sin sesiones; con una; con 2000 h en 900 sesiones                                     | G10; G02; G01                                |
| Acabado dos veces; abandonado y retomado; acabado sin sesiones                              | G06; G03; G14                                |
| Precisión de día, mes y año                                                                 | G03, G21, G24; G14; G15                      |
| Títulos: 1 carácter, 150, dígitos, emoji, comillas y barras, árabe, dos idénticos, espacios | G02, G05, G03, G06, G07, G08, G09 + G10, G11 |
| Gastos: 0, céntimos, enorme, gratis con horas, caro con 0 h                                 | G16, G18, G19, G16, G17                      |
| Plan en cada situación; Plan → biblioteca → Plan                                            | P30–P35; P34                                 |
| Emulados en dos plataformas, asignadas y una sin asignar                                    | G27, G28, E1                                 |

Además cubre los datos raros del inventario: D11 (G36), D13 (G24), D14 (G26), D15 (G25), D17 y D18 (G19), D20 (G21), D21 (G20), D23 (G29) y D26 (G23).

#### Tabla C. Valores esperados

Fórmulas comprobadas línea a línea en el código.

**Fuentes de las fórmulas**

- Cabecera de Overview (el «hero»):
  - `src/renderer/src/components/stats/tabs/OverviewTab.tsx`;
  - `src/renderer/src/lib/statsTotals.ts`;
  - `src/renderer/src/components/stats/chapters/OverviewHero.tsx`.
- Horas:
  - `src/shared/domain/hours.ts`;
  - `src/shared/domain/library.ts`;
  - `src/shared/playthroughState.ts` (`manualHoursAnchor`).
- Sesiones:
  - `src/shared/domain/sessionStats.ts`;
  - `src/main/db/v2/queries/stats/sessionStats.ts`.
- Gráficas:
  - `MostPlayedList.tsx`, `src/renderer/src/lib/playedEntries.ts`;
  - `StatusBreakdown.tsx`;
  - `SessionLengthHistogram.tsx`;
  - `HoursByMonthChart.tsx`;
  - `WhenDoYouPlayChart.tsx` + `CategoryBarChart.tsx` (pico = primer índice con el máximo).
- Ficha: `src/shared/domain/gameDetail.ts`, `src/shared/domain/spend.ts`.

**Reglas que entran en todas las cifras**

- Una sesión cuenta **entera** en el año, mes, día y día de la semana **en que empieza** (hora local).
- La abierta cuenta como sesión pero aporta 0 s.
- El juego borrado (G25), la sesión sin asignar y los juegos del Plan no aportan horas.
- El **gasto** de los juegos del Plan (P33) **sí** entra en «Total spent», porque `spend:getAll` no filtra los planeados.

##### C.1 Overview › cabecera, por periodo

| Cifra (rótulo)                     | All time                                       | 2024                            | 2025        | 2026           | Fórmula en una línea                                                                                                                           |
| ---------------------------------- | ---------------------------------------------- | ------------------------------- | ----------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Horas totales (cifra grande)       | **2594h 32m**                                  | **1008h 20m**                   | **876h 9m** | **382h 3m**    | All: Σ `totalHours` de la biblioteca. Año: Σ por juego (segundos de las sesiones que **empezaron** ese año / 3600 + horas a mano con ese año). |
| «… measured by Afterplay»          | 2079h 32m                                      | 823h 20m                        | 864h 9m     | **392h 3m**    | Σ segundos de las sesiones cerradas medidas, por año de su día de inicio / 3600 (`measuredHoursIn`).                                           |
| «… logged by hand or imported»     | 515h                                           | 185h                            | 12h         | **no aparece** | `max(0, total − medido)`; la línea solo sale si es > 0.                                                                                        |
| «Games tracked» / «Games played»   | **29** («Games tracked»)                       | 6                               | 9           | 12             | All: número de juegos de la biblioteca. Año: juegos con horas > 0 ese año.                                                                     |
| «Games finished» / «Game finished» | **8**                                          | 3                               | **3**       | 1              | Eventos `completed` con precisión ≠ `unknown`, por `getFullYear()` local (incluye el de 2030 en All).                                          |
| «Total spent» / «Spent in YYYY»    | **€1000264.99**                                | €55.00                          | €269.98     | €999940.01     | Σ `amount` de todos los gastos vivos, por año local, **sin mirar la moneda** e incluidos los del Plan.                                         |
| «Average cost per hour»            | €385.53                                        | €0.05                           | €0.31       | €2617.27       | gasto / horas totales del periodo; «—» si las horas son ≤ 0.                                                                                   |
| Titular                            | «Lanternfall leads your archive.»              | «A deep dive into Lanternfall.» | igual       | igual          | All: «… leads your archive.». Año: «A deep dive into …» si la cuota es ≥ 0,45.                                                                 |
| Anillo de cuota del líder          | 77%                                            | 81%                             | 93%         | **98%**        | `round(horas del líder / horas totales del periodo × 100)`.                                                                                    |
| Horas del líder                    | 2000h                                          | 813h 20m                        | 811h 7m     | 375h 33m       | Horas de G01 en el periodo.                                                                                                                    |
| Nota de horas sin fecha            | «328h of the hand-logged time have no date, …» | no sale                         | no sale     | no sale        | Σ horas a mano con año null (G20 300 + G22 20 + G36 8). Solo en All time y sin dispositivo.                                                    |

Comprobaciones de la cabecera:

- 2026, horas: 375h 33m de G01 + 16h 30m de sesiones de otros juegos − 10 h de G21 = **382h 3m**. Lo medido es **392h 3m**, mayor que el total. Ver C.6.
- 2025, «Games finished»: G04, G06 (P2) y G15. G36 queda fuera por precisión `unknown`. Ver C.6.

##### C.2 Overview › «What you played» y «When you played»

| Cifra                                                                | Periodo  | Valor esperado                                                                                                             | Fórmula                                                                                                                         |
| -------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| «Most played», cabecera                                              | All time | «Top 6 of 25, by hours»                                                                                                    | Juegos con horas > 0. G21 (−10 h) y los Unplayed sin horas quedan fuera.                                                        |
| «Most played», orden                                                 | All time | G01 2000h · G20 302h · G16 153h · G04 40h · G14 35h · G22 20h                                                              | Por horas, de mayor a menor (`topPlayedEntries`).                                                                               |
| «Most played», cuota del líder                                       | All time | «77% of all your hours»                                                                                                    | horas del líder / Σ horas **positivas**.                                                                                        |
| «Most played», cabecera y orden                                      | 2024     | «Top 6 of 6» · G01 813h 20m · G16 153h · G14 35h · G06 4h · G05 2h · G26 1h                                                | ídem                                                                                                                            |
| «Most played», cabecera y orden                                      | 2025     | «Top 6 of 9» · G01 811h 7m · G04 40h · G15 12h · G07 6h · G06 2h · G03 1h 32m                                              | ídem                                                                                                                            |
| «Most played», cabecera                                              | 2026     | «Top 6 of 12» · G01 375h 33m · G09 3h · luego tres juegos con 2h exactas (G11, G12, G20) y G13 «2h» (1h 59m 59s)           | ídem. El orden de los empates en 2h **no está definido** (orden de entrada estable): no se compara.                             |
| «Most played», cuota del líder                                       | 2026     | «**96%** of your 2026 hours»                                                                                               | 375.556 / 392.055 (solo positivas).                                                                                             |
| «Status breakdown»                                                   | All time | Unplayed **3** · Playing **16** · Beaten **7** · On Hold **1** · Dropped **1** (total 28)                                  | Por `currentState` del juego. **Resting no tiene fila**: G20 no sale.                                                           |
| «Status changes»                                                     | 2024     | Started 7 · Beaten 3 · Dropped 0 · Put on Hold 0                                                                           | Eventos de ese tipo con `getFullYear()` = año. Incluye `unknown`.                                                               |
| «Status changes»                                                     | 2025     | Started 10 · Beaten **4** · Dropped 1 · Put on Hold 0                                                                      | ídem (Beaten incluye G36 `unknown`)                                                                                             |
| «Status changes»                                                     | 2026     | Started 12 · Beaten 1 · Dropped 1 · Put on Hold 1                                                                          | ídem                                                                                                                            |
| «Session length», tramos `<30m` · `30m–1h` · `1–2h` · `2–4h` · `4h+` | All time | 4 · 2 · 11 · 907 · 3 (927 sesiones)                                                                                        | Sesiones medidas y cerradas; límites exclusivos 1800 / 3600 / 7200 / 14400 s. La de 0 s cae en `<30m`; la de 3600 s, en `1–2h`. |
| «Median» · «Under an hour» · «Longest»                               | All time | 2h 13m · 1% · 40h                                                                                                          | Mediana de 8000 s; `round(6 / 927 × 100)`; la más larga, 144000 s.                                                              |
| Tramos                                                               | 2024     | 0 · 0 · 1 · 368 · 1 (370)                                                                                                  | ídem                                                                                                                            |
| «Median» · «Under an hour» · «Longest»                               | 2024     | 2h 13m · 0% · 4h                                                                                                           | ídem                                                                                                                            |
| Tramos                                                               | 2025     | 4 · 0 · 4 · 366 · 2 (376)                                                                                                  | ídem                                                                                                                            |
| «Median» · «Under an hour» · «Longest»                               | 2025     | 2h 13m · 1% · 40h                                                                                                          | ídem                                                                                                                            |
| Tramos                                                               | 2026     | 0 · 2 · 6 · 173 · 0 (181)                                                                                                  | La abierta de G29 no entra.                                                                                                     |
| «Median» · «Under an hour» · «Longest»                               | 2026     | 2h 13m · 1% · 3h                                                                                                           | ídem                                                                                                                            |
| «Hours per month in 2024», total                                     | 2024     | **823h 20m** «2024 total»                                                                                                  | Σ segundos medidos y cerrados por mes del día de inicio. Las horas a mano no tienen mes.                                        |
| Meses de 2024, enero a diciembre                                     | 2024     | 68h 53m · 64h 27m · 71h 53m · 66h 40m · 70h 53m · 66h 40m · 68h 53m · 72h 53m · 66h 40m · 69h 53m · 66h 40m · 68h 53m      | ídem                                                                                                                            |
| «Hours per month in 2025», total                                     | 2025     | **864h 9m**                                                                                                                | ídem                                                                                                                            |
| Meses de 2025, enero a diciembre                                     | 2025     | 68h 53m · 62h 13m · 68h 55m · 66h 40m · 68h 53m · 66h 40m · 71h 23m · 68h 53m · 68h 10m · 69h 53m · **106h 40m** · 76h 53m | ídem                                                                                                                            |
| «Hours per month in 2026», total                                     | 2026     | **392h 3m**                                                                                                                | ídem                                                                                                                            |
| Meses de 2026, enero a diciembre                                     | 2026     | 68h 53m · 62h 43m · 70h 53m · 70h 40m · 70h 53m · 42h · 0h · 1h · 1h · 3h · 1h · 0h                                        | ídem                                                                                                                            |
| «When do you play?», día con más horas                               | All time | **Fri**                                                                                                                    | Σ segundos medidos por día de la semana del inicio; en empate, el primero desde el lunes.                                       |
| «When do you play?», segundos de lunes a domingo                     | All time | 1044600 · 1050001 · 1057259 · 1032060 · **1204000** · 1052799 · 1045600                                                    | ídem                                                                                                                            |
| «When do you play?»                                                  | 2024     | **Fri** (434000 s)                                                                                                         | ídem                                                                                                                            |
| «When do you play?»                                                  | 2025     | **Fri** (560000 s, por la sesión de 40 h)                                                                                  | ídem                                                                                                                            |
| «When do you play?»                                                  | 2026     | **Sun** (213600 s)                                                                                                         | ídem                                                                                                                            |

##### C.3 Sessions: resumen sin filtro

Las cifras de `sessions:getSummary` sin filtro (`src/shared/domain/sessionsSummary.ts`). El cálculo está verificado; en qué rótulo de «Your numbers» se pinta cada cifra **no** lo está (ver C.7).

| Campo            | Valor esperado        | Fórmula                                                                                              |
| ---------------- | --------------------- | ---------------------------------------------------------------------------------------------------- |
| `seconds`        | 7486319 s (2079h 32m) | Σ de las cerradas, medidas o importadas                                                              |
| `sessions`       | **928**               | Todas las asignadas y vivas, **la abierta de G29 incluida**                                          |
| `games`          | 22                    | Juegos con alguna sesión                                                                             |
| `longest`        | 144000 s, G04         | La medida y cerrada más larga                                                                        |
| `avgSec`         | 8075.86 s             | Σ medidas cerradas / 927 (la de **0 s cuenta** en el divisor)                                        |
| `medianSec`      | 8000 s                | Mediana de las medidas cerradas                                                                      |
| `streak.longest` | **900**               | Días seguidos con alguna sesión abierta o cerrada (G01, del 2024-01-01 al 2026-06-18)                |
| `streak.current` | **1**                 | Hoy (2026-12-10) hay sesión (la abierta de G29) y ayer no. Depende del reloj real, no del de la app. |

##### C.4 Ficha y Games, por juego

Datos de `games:getAll` y `games:getById`. Horas = horas a mano + Σ sesiones cerradas / 3600. Sesiones = todas, la abierta incluida. Gasto = Σ de todos sus gastos. Coste por hora = gasto / horas, o null si las horas son ≤ 0.

| Juego | Horas                                                                      | Sesiones | Estado                      | Gasto           | €/h        | Last played                |
| ----- | -------------------------------------------------------------------------- | -------- | --------------------------- | --------------- | ---------- | -------------------------- |
| G01   | 2000h                                                                      | 900      | Beaten                      | €40.00          | €0.02      | 2026-06-18 12:13           |
| G02   | 0h                                                                         | 1        | Playing                     | €0.00           | —          | 2025-03-03 20:00           |
| G03   | 1h 32m                                                                     | 4        | Playing                     | €0.00           | €0.00      | 2025-09-01 19:30           |
| G04   | 40h                                                                        | 1        | Beaten                      | €0.00           | €0.00      | 2025-11-16 10:00           |
| G05   | 2h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2024-05-11 01:30           |
| G06   | 6h                                                                         | 2        | Beaten                      | €15.00 (es USD) | €2.50      | 2025-12-20 23:00           |
| G07   | 6h                                                                         | 1        | On Hold                     | €0.00           | €0.00      | 2026-01-05 00:00           |
| G08   | 1h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2026-03-29 03:30           |
| G09   | 3h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2026-10-25 03:30           |
| G10   | 0h                                                                         | 0        | Unplayed                    | €0.00           | —          | — (al final)               |
| G11   | 2h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2026-04-10 22:00           |
| G12   | 2h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2026-04-10 23:00           |
| G13   | 2h (1h 59m 59s)                                                            | 2        | Playing                     | €0.00           | €0.00      | 2026-05-02 20:00           |
| G14   | 35h                                                                        | 0        | Beaten                      | €0.00           | €0.00      | 2024-06-01 00:00           |
| G15   | 12h                                                                        | 0        | Beaten                      | €0.00           | €0.00      | 2025-01-01 00:00           |
| G16   | 153h                                                                       | 1        | Playing                     | €0.00           | **€0.00**  | 2024-03-01 23:00           |
| G17   | 0h                                                                         | 0        | Unplayed                    | €249.99         | **—**      | —                          |
| G18   | **0h 30m** (así lo escribe `formatHours`; §2.5 pide «30m»: roce candidato) | 1        | Playing                     | €0.01           | €0.02      | 2026-02-02 20:30           |
| G19   | 1h                                                                         | 1        | Playing                     | €999940.00      | €999940.00 | 2026-03-01 21:00           |
| G20   | 302h                                                                       | 1        | Resting                     | €0.00           | €0.00      | 2026-07-01 00:00           |
| G21   | **0h** (−10)                                                               | 0        | Dropped                     | €0.00           | —          | 2026-01-20 00:00           |
| G22   | 20h                                                                        | 0        | **Unplayed**                | €0.00           | €0.00      | —                          |
| G23   | 1h                                                                         | 1        | Beaten                      | €0.00           | €0.00      | **2030-01-01 00:00**       |
| G24   | 1h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2026-08-02 21:00           |
| G26   | 2h                                                                         | 2        | Playing                     | €0.00           | €0.00      | 2025-10-01 21:00           |
| G27   | 1h 30m                                                                     | 1        | Playing                     | €0.00           | €0.00      | 2025-07-07 20:30           |
| G28   | 1h                                                                         | 1        | Playing                     | €0.00           | €0.00      | 2025-07-08 20:00           |
| G29   | 1h                                                                         | **2**    | Playing, en vivo en OTRO-PC | €0.00           | €0.00      | 2026-12-10 10:00           |
| G36   | 8h                                                                         | 0        | Beaten                      | €0.00           | €0.00      | — (el `unknown` no cuenta) |

Cómo se ordena «Last played» (`lastPlayedAt`, `library.ts`):

- Se toma la más reciente de dos fechas: el fin de la última sesión (su inicio si sigue abierta) y el último evento con fecha propia.
- Los eventos de precisión `unknown` no cuentan.
- Ordenado de más reciente a más antiguo, G23 va **primero**.

Más cifras de las fichas:

- **Ficha de G24:** aviso de dos playthroughs en curso (`iterations:concurrent` = 2). El vigente es P2, el creado después.
- **Ficha de G26:** etiquetas «Playthrough 1» y «Playthrough 3».
- **Ficha de P34:** al promocionarlo de nuevo, «Playthrough 1».

##### C.5 Otras cifras exactas

| Cifra                                               | Valor esperado                                                                                                                | Fórmula y fichero                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Récords de sesiones (`recordsFor`), All time        | Sesión más larga 40h (G04); día más cargado 2025-11-14 con 42h 13m (152000 s); mes más cargado noviembre de 2025 con 106h 40m | `sessionStats.ts`. La sesión de 40 h cuenta entera en su día de inicio. En qué tarjeta se pinta: ver C.7. |
| Ritmo de los últimos 90 días (`pace.recentSeconds`) | 14400 s (G09 10800 + G29 3600)                                                                                                | Ventana: 2026-09-11 13:00 hora de Madrid en adelante (90 × 86 400 000 ms, `sessionStats.ts`)              |
| Status de G15 (dos eventos en el mismo instante)    | Beaten                                                                                                                        | Gana el creado después (`latestRealStateEvent`)                                                           |
| Juegos en el Plan                                   | 6                                                                                                                             | `plan_entries` vivas                                                                                      |

##### C.6 Dos definiciones de la misma cifra (hallazgos candidatos)

| Cifra                        | Pantalla A                                            | Pantalla B                                            | Por qué difieren                                                                                |
| ---------------------------- | ----------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Terminados en 2025           | Cabecera «Games finished» = **3**                     | «Status changes» › Beaten = **4**                     | La cabecera excluye la precisión `unknown`; el desglose no (G36)                                |
| Cuota del líder en 2026      | Anillo del hero = **98%**                             | «Most played» = **96% of your 2026 hours**            | El hero divide por un total que incluye las −10 h de G21; «Most played» solo suma las positivas |
| Horas de 2026                | Cifra grande = **382h 3m**                            | «392h 3m measured by Afterplay»                       | Las horas a mano negativas hacen que lo medido supere al total; «logged» se queda en 0          |
| Juegos por estado (All time) | «Games tracked» = **29**                              | «Status breakdown» suma **28**                        | «Resting» no tiene fila en el desglose (G20 no sale)                                            |
| Sesiones de G29              | Ficha: 2 sesiones                                     | Duración media o gráficas: 1                          | La abierta cuenta como sesión y no como duración                                                |
| Media de duración            | `sessions:getSummary.avgSec` = 8075.86 s (0 s cuenta) | Tarjetas de hábitos de Stats que descartan las de 0 s | Denominadores distintos                                                                         |
| Moneda                       | «Total spent» suma 15 USD como €15.00                 | El Journey pinta «$»                                  | `formatMoney` fija «€»                                                                          |

##### C.7 Sin valor esperado (no verificado o no calculable a mano con seguridad)

- **Comparaciones con el año anterior** («N more than Y»…): no he leído `YearMetricComparison`. Las diferencias en bruto (2025 frente a 2024) son:
  - juegos: +3;
  - horas: −132h 11m;
  - gasto: +€214.98;
  - coste por hora: +€0.25.
- **Rótulos de «Your numbers» en Sessions** (`MostPlayed`, `WhenYouPlay`, `HowLongYouSit` con `facts`/`periodFacts`): no he seguido de dónde sale `facts`. Los campos de C.3 son la base, sin asegurar el rótulo.
- **«Spent per year» y «Spent per month»**: el cálculo por año debería coincidir con «Spent in YYYY» de C.1, pero no he leído `SpendByMonthChart`.
- **Heatmap «Activity»**: horas por día, ventana de 52 semanas y escala.
- **Pestaña You** y todas las tarjetas `insights` / `dh` (A1 a H5, D1, H2, H3, la vitrina…). P3 está por debajo del mínimo de muestra de la mayoría (§21.1), así que lo esperado es la línea «Needs N more…»; el umbral exacto de cada una lo prueba §21.
- **Journey, Player DNA, Compare, Home** (grosor y posición en la estantería), **GameStats** (`/stats?game=`).
- **Orden de los empates** (G11, G12 y G20 con 2h exactas en 2026; los títulos repetidos «Twin Harbor»): no se compara el orden, solo que estén los dos.
- **Pestañas de año**: si aparece una pestaña 2030 por el evento futuro de G23 lo decide `screens/Stats.tsx`, que no he leído; se apunta lo que salga.

### §6.5 Cómo entran los datos

Tres vías, de la más fiel a la más rápida:

1. **Jugando.** Se lanza un juego falso y se cierra. Es la única vía que prueba el seguimiento, y la que produce las sesiones de P1.
2. **Con la interfaz.** Altas, estados, notas, gastos, sesiones manuales. Es la vía de P1 y la de todos los casos de formularios.
3. **Por fichero**, solo para P2 y P3: un generador (`scripts/playtest/`, **sin montar**) escribe una base 2.0 válida usando el propio esquema de la app, y un manifiesto con los totales calculados por su cuenta. Con Afterplay **cerrada**, el ayudante guarda la base que hubiera, copia la generada a la carpeta de datos y arranca la app.

Reglas de la vía 3:

- Nunca se escribe en una base que la app tenga abierta.
- La base generada lleva la misma versión de esquema que la compilación instalada; el generador y la compilación salen del mismo commit, y eso se apunta en la bitácora.
- Las claves no viajan en la base: siguen en la máquina (el detalle de dónde se guardan, en §23).
- Los invariantes que el generador debe respetar (identificadores, dispositivo dueño, una sola sesión abierta por juego, orden de eventos de estado) se listan en §28.
- Lo que la app calcula y guarda en caché no se genera: se deja que lo regenere, y **que lo regenere bien es un caso** (§28).

### §6.6 Receta e invariantes del generador

El generador (`scripts/playtest/`, **sin montar**) escribe una base 2.0 válida para P2 (volumen, con semilla) y para P3 (las tablas de §6.4). Esta sección dice cómo, con qué piezas del repo y qué reglas no puede saltarse.

Todo lo que se afirma aquí está VERIFICADO leyendo el código, salvo lo marcado DEDUCIDO. Nada se ha ejecutado.

#### §6.6.1 Por qué no SQL a mano

Una fila de una tabla sincronizada lleva relojes:

- `syncCreated`, `syncUpdated`, `syncFields` en forma compacta;
- `syncDeleted` y `syncDirty`.

El formato de los relojes es fijo (`^\d{13}-\d{4}-[0-9a-z]{6}$`, `src/shared/sync/clock.ts`) y se reparte por columna (`src/shared/sync/fieldClocks.ts`). Un reloj mal formado hace fallar la apertura de la base (`maxStoredClock`, `src/main/db/v2/connection.ts`).

Además, las enumeraciones no tienen `CHECK` en SQL: un valor inválido entraría sin aviso. Por eso el generador escribe **por la puerta**, como la app y como `e2e/sandbox.ts`.

#### §6.6.2 Las piezas y su orden

1. **Mismo commit que la compilación instalada.** El generador se ejecuta con `tsx` desde la raíz del repo, en el commit del que sale la compilación. Así las migraciones de `drizzle-v2/` son las mismas (§6.5). El commit se apunta en la bitácora y en el manifiesto.
2. **Identidad.**
   - `deviceId` = un UUID en minúsculas, generado con la semilla. No puede llevar `:` ni ir vacío (`connection.ts`).
   - Es el **dueño** de todas las sesiones, instalaciones y copias que se escriban como «de este PC».
3. **Reloj de pared falso.**
   - `fakeWall` de `src/main/db/v2/__tests__/helpers.ts` (o uno igual), empezando en la fecha del primer hecho.
   - Antes de escribir cada hecho se pone en su fecha (`wall.set`). Así los UUIDv7 y `syncCreated` quedan en el pasado y en orden cronológico.
   - **Nunca por delante de la hora real**: la app arranca por encima del mayor reloj guardado y el hub rechaza relojes con más de 10 min de adelanto (`clock.ts`).
4. **Abrir la base.** `openLocalDatabase({ path: '<tmp>/Afterplay2.db', deviceId, migrationsFolder: 'drizzle-v2', wall })` (`src/main/db/v2/connection.ts`).
   - La carpeta tiene que existir.
   - Aplica las migraciones de verdad, activa WAL, `synchronous=FULL`, claves foráneas, y sortea el id corto del dispositivo en `local_sync_state`.
5. **Contexto.** `createQueryContext(local, { now: () => new Date(wall.wall()) })` (`queries/common/context.ts`). `now` es la fecha de dominio por defecto de los helpers; conviene que vaya con el mismo reloj.
6. **El dispositivo propio.** `ensureThisDevice(ctx, { name, home, appVersion, schemaVersion: APP_SCHEMA_VERSION, now })` (`queries/common/device.ts`; `APP_SCHEMA_VERSION` = 4 en `src/main/db/v2/schemaVersion.ts`). Crea la fila `devices` que piden las claves foráneas de sesiones e instalaciones.
7. **Los datos, en orden cronológico**, con los `seed*` de `src/main/db/v2/queries/common/__tests__/fixtures.ts`. `e2e/sandbox.ts` ya los usa desde fuera de `src`. Todos escriben por `ctx.store`:

   | Pieza                                                                                                         | Para qué                                                            | Nota                                                                                                                                        |
   | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
   | `seedGame(ctx, { title, igdbId?, addedAt, endless, isEmulated, promotedAt?, planned?, metadata?, install? })` | Juego                                                               | Con `igdbId`, el id es determinista. Para P2/P3, **sin** `igdbId` (títulos inventados): id UUIDv7.                                          |
   | `seedPlanEntry`                                                                                               | Entrada del Plan                                                    | id = gameId                                                                                                                                 |
   | `seedPlaythrough`                                                                                             | Playthrough                                                         | En el orden en que «se crearon»: de ahí sale «Playthrough N»                                                                                |
   | `seedStateEvent`                                                                                              | Evento de estado                                                    | En orden de creación; a igual `occurredAt` gana el escrito después                                                                          |
   | `seedSession(ctx, { playthroughId                                                                             | emulatorId, startedAt, endedAt, startedBy, closedBy, lastSeenAt })` | Sesión de este PC                                                                                                                           | Calcula `durationSec = max(0, round((fin − inicio)/1000))`; `endedAt: null` = abierta |
   | `seedSpendEvent`                                                                                              | Gasto                                                               | `currency` por defecto la de la app; se puede forzar `'USD'` para el borde de moneda                                                        |
   | `seedEmulator`                                                                                                | Emulador                                                            | Y sus sesiones sin asignar con `seedSession({ emulatorId })`                                                                                |
   | `asOtherDevice(ctx, { deviceId, name })`                                                                      | Segundo PC                                                          | Crea su `devices` y escribe sus filas «como llegadas por sync», sin la regla del dueño. Es la única forma de tener sesiones de **otro** PC. |
   | `ctx.store.remove(tabla, id)`                                                                                 | Borrar                                                              | Con cascada, como la app. `tombstoneOnly` es solo para probar la regla de lectura F-11.                                                     |
   | `seedCheck`, `seedCuriosities`, `seedCatalog`, `seedUnlock`, `seedRadarGame`                                  | Cachés y logros                                                     | Opcionales; ver §6.6.4                                                                                                                      |

   Cuando haga falta exactamente lo que hace la app (promocionar, devolver al Plan, fusionar), es mejor llamar a la consulta real: `promotePlannedGame`, `moveToPlan`, `mergePlaythroughs`, `deleteIteration`.

8. **Cerrar y compactar.** `local.close()`, y después `VACUUM INTO` a un fichero nuevo (como `src/main/db/backupCore.ts`). Así sale **un solo fichero** sin `-wal`.
9. **Manifiesto.** Un JSON junto a la base: commit, semilla, `deviceId`, recuentos por tabla y los totales de §6.6.6, calculados por el generador **por su cuenta**, sin llamar a las funciones de `src/shared/domain`.

#### §6.6.3 Qué se copia a la máquina y qué no

Siempre con Afterplay **cerrada** («Quit» en la bandeja y ningún proceso vivo), lo hace el ayudante.

| Fichero                                                            | Va                                                                                              | Por qué                                                                                                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Afterplay2.db` (compactada)                                       | **Sí**, a la carpeta de datos de Afterplay, sustituyendo la que haya (antes se guarda la vieja) | Es la base                                                                                                                                                                   |
| `machine-saves.json` con `machineId` = el `deviceId` del generador | **Sí** (formato: `e2e/sandbox.ts`)                                                              | Si la máquina ya tiene uno con otro id, todo lo sembrado pasa a ser «de otro PC» (DAT-98). Si falta, la app recupera el id de la base (`src/main/saves/machine.ts`; DAT-97). |
| `credentials.json`                                                 | **No**                                                                                          | Va cifrado para el usuario de la máquina (§4.9). Se conserva el que ya hay.                                                                                                  |
| `config.json`                                                      | No hace falta                                                                                   | Tiene valores por defecto                                                                                                                                                    |
| `Afterplay.db` (1.x)                                               | **No puede estar**                                                                              | Su presencia sin marca hace saltar la migración                                                                                                                              |
| `cutover-progress.json`                                            | **No puede estar**                                                                              | Hace saltar la migración                                                                                                                                                     |
| `Afterplay2.db.importing`                                          | **No puede estar**                                                                              | La app borraría la base al arrancar (`src/main/db/v2/runtime.ts`)                                                                                                            |
| `Afterplay2.db-wal`, `-shm` viejos                                 | **Se borran** antes de copiar                                                                   | Un `-wal` ajeno junto a otra base la estropea                                                                                                                                |

#### §6.6.4 Qué se deja vacío para que la app lo regenere

| Tabla                                                                                            | P2                                                                                             | P3                           | Motivo                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `local_session_beats`, `local_emu_state`, `local_legacy_ids`, `local_save_state`, `local_talk_*` | vacías                                                                                         | vacías                       | Son de este PC y de su uso                                                                                                                                                                                                                       |
| `local_sync_state`                                                                               | la crea la conexión                                                                            | ídem                         | `hubId` null = sin emparejar. No se toca.                                                                                                                                                                                                        |
| `local_job_state`                                                                                | vacía                                                                                          | vacía                        | **No** marcar `saves_reindex_after_import`                                                                                                                                                                                                       |
| `game_metadata`                                                                                  | solo lo necesario (géneros, año, HLTB) para que las tarjetas tengan muestra                    | **solo** P32 (`releaseDate`) | El resto lo pide la app a la red                                                                                                                                                                                                                 |
| `external_checks`                                                                                | sembrar `steam_appid`, `igdb_ratings` y `steam_store` como respondidos (como `e2e/sandbox.ts`) | **vacías**                   | P2: que 480 juegos inventados no martilleen IGDB (§2.2). P3: probar la regeneración (DAT-93).                                                                                                                                                    |
| `game_curiosities`                                                                               | una fila con `items: []` por juego                                                             | vacías                       | Una lista vacía es una respuesta y evita pagar curiosidades (`schema.ts`). En P3 se apunta el gasto (DAT-94).                                                                                                                                    |
| `generated_memories`                                                                             | vacía                                                                                          | vacía                        | Se regeneran solo con acción, salvo los periodos de los últimos 92 días, que se encolan solos y **gastan** (§2.2). Para no gastar: que la última sesión de P2 sea más de 92 días anterior a la hora de la máquina, o probar sin clave de Claude. |
| `achievement_catalogs` / `achievement_unlocks`                                                   | opcionales; **si hay desbloqueos, sembrar su catálogo**                                        | vacías                       | Un desbloqueo sin su logro en el catálogo queda huérfano                                                                                                                                                                                         |
| `save_backups`                                                                                   | vacía                                                                                          | vacía                        | Es el índice del bucket; no se inventa                                                                                                                                                                                                           |
| `radar_games`, `notebook_*`                                                                      | vacías                                                                                         | vacías                       | —                                                                                                                                                                                                                                                |

#### §6.6.5 Invariantes que el generador debe respetar

1. **Escribir solo por la puerta** (`ctx.store` o los `seed*`), nunca con SQL a las tablas sincronizadas. Lo exige `src/main/db/v2/store/store.ts`; `__tests__/writeBarrier.test.ts` vigila los escritores crudos.
2. **Ids aleatorios**: UUID en **minúsculas**. Si se dan a mano, que sean UUIDv7 coherentes con la fecha (`store/ids.ts`).
3. **Ids deterministas o compuestos** (`game_metadata`, `plan_entries`, `game_curiosities` = gameId; `external_checks` = `gameId:source`; `game_installs` = `gameId:deviceId`…): no se indican, los calcula la puerta. Si se indican distintos, el error es `id_mismatch` (`store/ids.ts`, `registry.ts`).
4. **Juegos con `igdbId`**: un `igdbId` real da un id determinista y la app lo ligaría al catálogo real. P2/P3 van **sin** `igdbId` (`registry.ts`).
5. **Dueño**: toda fila de clase O (`sessions`, `game_installs`, `emulator_installs`, `save_backups`) del `deviceId` del generador. Las de otro PC, solo con `asOtherDevice` (`store/owner.ts`).
6. **Como mucho una sesión abierta por juego y PC**, y por emulador sin asignar. Mejor: ninguna abierta de este PC, porque el watcher la cerraría al arrancar (C1) (`store.ts`, `assertSingleOpenSession`).
7. **Toda sesión con objetivo**: `playthroughId` o `emulatorId` (CHECK `sessions_target_check`, `schema.ts`).
8. **Sesión cerrada coherente**:
   - `durationSec = max(0, round((endedAt − startedAt)/1000))`;
   - `endedAt ≥ startedAt`;
   - `closedBy` puesto;
   - `controllerSec` null o entre 0 y `durationSec`.

   Ficheros: `queries/common/sessionsClose.ts`, `schema.ts`.

9. **Fechas como `Date` de JavaScript** construidas en **hora local de Madrid**. Una fecha con precisión día, mes o año va a la **medianoche local** de su primer día, como hace la interfaz (`add-game/precisionDate.ts`). Construirla en UTC la mueve al día o año anterior (`src/shared/yearOf.ts`).
10. **Tipos de estado**: solo `started`, `completed`, `dropped`, `on_hold` y `resting`. `plan_to_play` no existe; el Plan es `plan_entries` (`schema.ts`).
11. **Precisiones**:
    - eventos: `year`, `month`, `day`, `datetime` o `unknown`;
    - sesiones y gastos: sin `unknown`.

    `unknown` solo para el papeleo del alta, con `occurredAt` = `addedAt` o `promotedAt` (`schema.ts`, `stateEvents.ts`).

12. **Orden de creación = orden de la historia.** Los playthroughs de un juego se crean en el orden de su numeración, y los eventos en el orden en que ocurrieron. A igual `occurredAt`, el escrito después manda (`playthroughState.ts`, `labels.ts`).
13. **Un juego del Plan no tiene playthroughs**, salvo el vacío que deja «devolver al Plan» (`queries/games/moveToPlan.ts`).
14. **Ningún hijo vivo bajo un padre con lápida**: borrar con `store.remove`, que arrastra a los hijos (`store.ts`, `assertParentsAlive`).
15. **Un solo `started` activo por juego** salvo en los casos que prueban lo contrario (G24). Si se escribe un `started` en otro playthrough, antes se escribe el `on_hold` del activo, como `addStateEvent` (`stateEvents.ts`).
16. **Sin carácter NUL** en ningún texto (`store/columns.ts`).
17. **Números**:
    - enteros donde la columna es entera (`durationSec`, `installSizeBytes`, `rating` de 1 a 5);
    - reales finitos en `amount` y `manualHours` (`store/columns.ts`).
18. **Fechas de dominio en el pasado** respecto a la hora a la que se pondrá la máquina, salvo los bordes de fecha futura (G23). Los relojes de sync nunca por delante de la hora real (`clock.ts`).

#### §6.6.6 P2: la forma de los datos

Semilla fija (por ejemplo `20261130`) y un generador de números propio y determinista. Con la misma semilla sale la misma base, byte a byte salvo los ids de sync.

| Rasgo            | Valor objetivo                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Periodo          | 2021-01-01 a 2026-08-31. La última sesión, más de 92 días antes de la hora de la máquina en R3, para no encolar recaps.                                                                                            |
| Juegos           | 420 en la biblioteca y 60 en el Plan                                                                                                                                                                               |
| Sesiones         | unas 6000, todas cerradas, de este PC salvo un 5 % de un segundo PC (`asOtherDevice`, para G1 y el filtro Device)                                                                                                  |
| Reparto de horas | Muy desigual: unos 10 juegos con más de 150 h, unos 60 con 20–150 h, el resto con menos de 10 h, y unos 80 sin sesiones. Duración de sesión log-normal, mediana unos 75 min, mínimo 2 min y algunas de más de 6 h. |
| Ritmo            | Hábito diario de tarde-noche entre semana y de mañana el fin de semana. **Temporadas sin jugar** de 3 a 8 semanas, una o dos al año. **Atracones** de 5 a 10 días seguidos con 4–8 h al día, dos al año.           |
| Estados          | Aproximadamente 35 % Beaten, 15 % Dropped, 8 % On Hold, 12 % Playing (con un solo activo por juego), 5 % Resting (endless), 25 % Unplayed                                                                          |
| Rejugados        | Unos 15 juegos con 2 o 3 playthroughs, cada uno acabado o abandonado                                                                                                                                               |
| Horas a mano     | Unos 40 playthroughs con horas a mano: la mitad con fechas, la otra mitad sin ninguna                                                                                                                              |
| Emulados         | Dos emuladores. Unos 30 juegos emulados con sus sesiones asignadas. Unas 10 sesiones sin asignar.                                                                                                                  |
| Plan             | 60 juegos. 8 fijados en «Up next». 15 con más de 2 años esperando. 10 con compra. 5 aún sin salir (con `releaseDate` en `game_metadata`).                                                                          |
| Gastos           | Compra en el 60 % de los juegos (5–70 €). Unos 30 gastos dentro del juego. Todo en EUR salvo 3 en USD (borde de moneda).                                                                                           |
| Títulos          | Inventados, con combinador de palabras propio y algunos con acentos, emoji o escritura no latina. Ninguno real (§2.3).                                                                                             |

**Totales del manifiesto.** El generador los calcula con su propia aritmética, la misma lista de reglas de §6.4 tabla C escrita aparte, para comparar con la app en R3:

- **Por año** (2021 a 2026) y en total:
  - horas totales;
  - horas medidas;
  - horas a mano con año;
  - horas a mano sin fecha;
  - juegos con horas;
  - terminados (sin `unknown`);
  - gasto (por moneda y sumado);
  - coste por hora.
- **Por juego**:
  - horas;
  - número de sesiones;
  - estado actual;
  - gasto;
  - «Last played».
- **Recuentos por estado** (los cinco, más Resting aparte).
- **Top 6 por horas**, en total y por año.
- **Sesiones**:
  - número;
  - segundos cerrados;
  - mediana;
  - la más larga;
  - tramos de duración (`<30m` … `4h+`);
  - segundos por mes y por día de la semana;
  - racha más larga.
- **Recuentos por tabla** (filas vivas y con lápida), para comprobar que no se pierde nada al abrir la base.

Una diferencia entre el manifiesto y la app se investiga antes de abrir hallazgo: o falla la app, o la regla del manifiesto no es la del código.

---

## §7. Método

### §7.1 Guiones y recorridos

La prueba tiene dos mitades y hacen falta las dos:

- **Guiones**: casos cerrados, uno por comportamiento, con resultado esperado. Encuentran fallos. Son los capítulos §10 a §31.
- **Recorridos**: una tarea de persona con un objetivo («me han recomendado un juego y quiero apuntarlo», «vuelvo de vacaciones, ¿a qué estaba jugando?») hecha sin mirar el guion, apuntando cada duda, cada rodeo y cada sorpresa. Encuentran roces. Son §32.

### §7.2 Formato de un caso

Cada capítulo de zona tiene tres partes: **análisis** (qué hace la zona y sus reglas, con fichero), **riesgos** (dónde es más probable el fallo y por qué) y **casos**, en tablas con estas columnas:

| Columna            | Contenido                                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Caso**           | `ZONA-nn`.                                                                                                                                                                                           |
| **P**              | Prioridad. **1**: si falla, la app no cumple lo central (cuenta mal el tiempo, pierde un dato, no deja añadir o encontrar un juego, no arranca). **2**: una función secundaria falla. **3**: pulido. |
| **Modo**           | **M** manos, **Z** pinzas, **A** solo ayudante (§4.4).                                                                                                                                               |
| **Parte de**       | Punto de control y persona: `20`, `30·P0`, `40·P1`, `50·P2`, `50·P3`.                                                                                                                                |
| **Qué hago**       | Los pasos, con los textos de la interfaz literales.                                                                                                                                                  |
| **Qué debe pasar** | Un resultado comprobable. Nunca «funciona». Si sale de una regla del código, se cita el fichero. Si es una sospecha, se marca **SOSPECHA** y el esperado es lo que sería correcto.                   |
| **Dónde lo miro**  | Pantalla, registro del juego falso, copia de la base, registro de la app… (§5.8).                                                                                                                    |

Dos tablas tienen formato propio: la de humo (§9), con tres columnas, y la de recorridos (§32), con cuatro. Un caso que no se puede ejecutar en esta máquina se escribe igual, con `BLOQ por entorno` y lo que haría falta, y lleva «—» en «Dónde lo miro».

Reglas para escribir casos:

- Un comportamiento por caso. Si el «qué hago» necesita un «y además», son dos casos.
- El caso se puede repetir: dice de dónde parte y no depende de que otro caso haya ido antes, salvo que lo declare («tras SEG-07»).
- Los casos negativos (lo que **no** debe pasar) valen tanto como los positivos y se escriben igual.
- Donde el código cuenta en un comentario el fallo real que motivó una regla, hay un caso que intenta reproducir ese fallo.

### §7.3 Cómo se ejecuta un caso

1. **Partir del estado que pide.** Si la máquina no está ahí, volver al punto de control o preparar la persona.
2. **Anotar la hora de dentro** y vaciar la carpeta de salida del caso.
3. **Hacer los pasos**, en el modo que diga.
4. **Mirar en los sitios que diga**, y además siempre: errores de consola y si la app sigue viva.
5. **Capturar** la pantalla en el momento que demuestra el resultado.
6. **Apuntar el resultado** en la bitácora (§7.4). Si no es OK, abrir hallazgo (§7.6) antes de pasar al siguiente.
7. **Dejar la máquina limpia** para el siguiente: juegos falsos cerrados, reloj en hora, red puesta.

Si durante un caso se ve **otra cosa rara**, se apunta como hallazgo aparte aunque no tenga que ver con el caso. La mitad de lo valioso sale así.

### §7.4 Resultados

| Resultado     | Significa                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `OK`          | Pasó lo esperado.                                                                                              |
| `FALLA H-nnn` | No pasó. Hay hallazgo.                                                                                         |
| `ROCE H-nnn`  | Pasó, pero costó o confunde. Hay hallazgo.                                                                     |
| `BLOQ`        | No se pudo ejecutar; se dice por qué (falta una clave, el entorno no lo permite, depende de un fallo abierto). |
| `N/A`         | El caso ya no aplica; se dice por qué.                                                                         |

La bitácora lleva, por capítulo, una línea por caso ejecutado con su resultado, la compilación y la fecha.

### §7.5 Gravedad

|        | Qué es                                                                                              | Ejemplos                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **G1** | Pierde, corrompe o inventa datos; **cuenta mal el tiempo**; la app no arranca; se filtra una clave. | Una sesión con horas que no se jugaron; un juego que desaparece; una estadística que no cuadra con sus sesiones. |
| **G2** | Una función no hace su trabajo y no hay rodeo.                                                      | No se puede vincular un ejecutable; Talk no contesta; la copia de partidas no sube.                              |
| **G3** | Una función falla con rodeo, o confunde hasta el punto de no saber seguir.                          | Un botón que no hace nada pero el menú sí; no se entiende cómo planear un juego.                                 |
| **G4** | Roce o pulido.                                                                                      | Un texto cortado, un salto de la página, una palabra distinta para lo mismo, una espera sin aviso.               |
| **I**  | Idea.                                                                                               | Algo que se echa en falta al usarla.                                                                             |

Contar bien el tiempo es para lo que existe la app: cualquier error ahí es G1 aunque sea de segundos, si es sistemático.

### §7.6 La ficha de un hallazgo

```
### H-nnn · <título en una línea, lo que pasa, no la causa>

- Tipo y gravedad: Fallo · G2
- Caso: SEG-14 (o «visto de paso durante SEG-14», o «recorrido REC-03»)
- Compilación: 2.0.0-playtest.3 (commit abc1234) · Punto de control: 40-primer-mes · Persona: P1
- Pasos:
  1. …
- Esperado: …
- Ocurre: …
- Evidencia: salida\2026-12-02-R2\SEG-14\03.png · registro del juego falso · consulta a la copia de la base
- Se repite: siempre / 3 de 5 / una vez
- Sospecha de causa: … (fichero, si se ha mirado; marcada como sospecha)
- Estado: abierto → en arreglo (commit …) → comprobado en 2.0.0-playtest.4 → cerrado
```

Un hallazgo que no se puede repetir se apunta igual, con «una vez» y todo lo que se sepa.

### §7.7 Qué cuenta como roce

Se apunta un roce cuando, haciendo de persona:

- No se sabe dónde pulsar, o se pulsa primero en el sitio equivocado.
- Una palabra no se entiende, o la misma cosa tiene dos nombres, o dos cosas tienen el mismo.
- Hay que dar más pasos de los que la tarea merece, o volver atrás.
- La app tarda más de un segundo sin decir que está trabajando, o no confirma lo que acaba de hacer.
- Algo se mueve, salta o cambia de sitio sin que se haya tocado.
- Un texto se corta, se pisa con otro o no se lee a su tamaño real.
- Una acción solo aparece al pasar el ratón, o no se alcanza con el teclado, o el foco se pierde.
- Un error no dice qué pasó ni qué hacer.
- Una pantalla vacía no invita a nada.
- Lo que se ve contradice lo que se ve en otra pantalla (una cifra, un estado, un nombre).
- Se incumple una regla de §2.5.

### §7.8 Arreglos y regresión

- Los hallazgos se arreglan **por tandas**, no uno a uno: se agrupan por zona al final de cada ronda.
- Los fallos claros se arreglan sin preguntar. Lo que sea una decisión de diseño (cambiar un flujo, una palabra, quitar algo) se le lleva al dueño con la evidencia.
- Cada arreglo lleva su test (unitario o de interfaz) con datos inventados que reproduce el fallo.
- Tras una tanda: compilación nueva con el número siguiente (`2.0.0-playtest.N`), instalada **encima** de la anterior en la máquina (eso también prueba la actualización), humo (§9) y repetición de todos los casos que estaban en `FALLA` o `ROCE` de esa tanda.
- Un hallazgo se cierra solo cuando se ha vuelto a ejecutar su caso en la máquina y pasa.

### §7.9 Evidencias y privacidad

- Las capturas, registros y copias de la base viven en `D:\AfterplayPlaytest\salida\`, fuera de git.
- Si el dueño conecta Steam, las capturas enseñarán su biblioteca real: **esas no salen de esa carpeta** y en los hallazgos se describen, no se adjuntan.
- Una captura solo entra en el repositorio si enseña exclusivamente datos inventados y aporta algo que el texto no.

---

## §8. Las rondas

El orden importa: cada ronda deja montado lo que necesita la siguiente.

| Ronda                                | Qué se hace                                                                                                                                  | Capítulos                                   | Acaba cuando                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| **R0 · Montaje**                     | Máquina, Windows, banco, compilación, instalación. Los casos de instalación y primer arranque sin claves se ejecutan aquí. Visita del dueño. | §4, §5, §10                                 | Existe `30-con-claves` y la comprobación de estado (§4.11) pasa. |
| **R1 · El primer mes**               | Hacer de persona nueva durante «cuatro semanas»: añadir, planear, vincular, jugar, cerrar, anotar. Construye P1.                             | §11, §12, §13, §15, parte de §14 y §16, §32 | Existe `40-primer-mes` y los recorridos básicos están hechos.    |
| **R2 · El seguimiento, a fondo**     | Todos los patrones de proceso del banco, emuladores, overlay, bandeja, bloqueo de pantalla, reloj.                                           | §16, §17, §18                               | Todos los casos `SEG`, `EMU` y `OVL` tienen resultado.           |
| **R3 · La veterana**                 | Cargar P2 y P3. Biblioteca, Plan, Sessions y Stats con volumen y con cifras exactas. Rendimiento.                                            | §14, §19, §20, §21, §28, §30                | Todas las cifras de §6.4 están comprobadas.                      |
| **R4 · Los servicios de verdad**     | Catálogo, imágenes, logros, Talk con Claude, partidas guardadas contra el S3.                                                                | §22, §23, §24                               | Cada integración se ha visto funcionar y fallar.                 |
| **R5 · Ajustes, TV y transversales** | Cada ajuste, el modo TV, teclado, tamaños de ventana, escalado, textos.                                                                      | §25, §26, §31                               |                                                                  |
| **R6 · Resistencia**                 | Cortes de red, cierres bruscos, disco que desaparece, base dañada, reinicio de Windows, actualización, desinstalación.                       | §29, resto de §10                           |                                                                  |
| **R7 · Varios dispositivos**         | Solo si se aprueba el hub de pruebas (PA-03): emparejar, sincronizar, conflictos, móvil.                                                     | §27                                         |                                                                  |
| **R8 · Cierre**                      | Repetir todo lo que falló tras los arreglos, humo final, resumen.                                                                            | §9                                          | Se cumple §1.4.                                                  |

Al final de **cada** ronda: bitácora, hallazgos, commit, punto de control si el estado vale, y un resumen para el dueño de cinco líneas: qué se probó, qué se encontró de G1 y G2, qué sigue.

R2, R3 y R4 no dependen entre sí y se pueden reordenar si algo bloquea una (por ejemplo, si faltan las claves).

---

## §9. Humo

La tanda corta que se pasa **después de cada compilación nueva**, antes de cualquier otra cosa. Si falla un punto, la compilación no vale para seguir probando. Parte de `30-con-claves` o posterior, con P1.

| Caso     | Qué hago                                                               | Qué debe pasar                                                                                     |
| -------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `HUM-01` | Instalo la compilación encima de la anterior.                          | Instala sin preguntar nada raro; la versión nueva es la que arranca.                               |
| `HUM-02` | Abro Afterplay desde su acceso directo.                                | Ventana visible en menos de 5 s, sin errores de consola.                                           |
| `HUM-03` | Miro que mis datos siguen.                                             | Los mismos juegos, sesiones y Plan que antes de actualizar.                                        |
| `HUM-04` | Recorro Home, Games, Plan, Sessions, Stats, Talk y Settings.           | Cada pantalla pinta contenido y no hay errores de consola.                                         |
| `HUM-05` | Ctrl K, escribo tres letras de un juego mío, Enter.                    | Abre la página de ese juego.                                                                       |
| `HUM-06` | «Add game», busco un juego del catálogo, lo añado a la biblioteca.     | Aparece en Games con su portada.                                                                   |
| `HUM-07` | Añado otro al Plan desde Ctrl K con Ctrl Enter y pulso «Undo».         | Aparece en el Plan y desaparece al deshacer.                                                       |
| `HUM-08` | Vinculo el `.exe` de Lantern Hollow a un juego y lo lanzo desde fuera. | En 10 s el juego figura como en marcha.                                                            |
| `HUM-09` | Lo cierro a los 60 s.                                                  | En 10 s aparece una sesión de entre 55 s y 70 s en ese juego, y el aviso de sesión cerrada.        |
| `HUM-10` | Lanzo el mismo juego con el botón Play de su página y lo cierro.       | Una sola sesión nueva, no dos.                                                                     |
| `HUM-11` | Cambio el estado de un juego a acabado.                                | El cambio se ve en su página, en Games y en Home.                                                  |
| `HUM-12` | Escribo una nota en un juego y vuelvo a entrar.                        | La nota sigue.                                                                                     |
| `HUM-13` | Abro Stats.                                                            | El total de horas coincide con la suma de mis sesiones (se comprueba contra una copia de la base). |
| `HUM-14` | En Talk, pregunto «What should I play next?».                          | Contesta en menos de 60 s con juegos míos; el coste se apunta.                                     |
| `HUM-15` | Cierro la ventana con la X.                                            | La app sigue en la bandeja; lanzo un juego y lo detecta.                                           |
| `HUM-16` | «Quit» desde la bandeja con un juego en marcha.                        | La sesión queda cerrada a la hora de salir; no queda ningún proceso de Afterplay.                  |
| `HUM-17` | Vuelvo a abrirla.                                                      | Arranca, no hay sesiones abiertas fantasma y la última sesión tiene su duración.                   |
| `HUM-18` | Reinicio Windows.                                                      | La app hace lo que diga su ajuste de inicio con Windows y los datos siguen.                        |

---

## Índice de capítulos

Cada capítulo abre con el análisis de su zona y sus riesgos, sigue con los casos y acaba con las sospechas de lectura y el caso que comprueba cada una.

| Sección | Capítulo                                                                     | Prefijo | Casos    |
| ------- | ---------------------------------------------------------------------------- | ------- | -------- |
| §10     | [Instalación, primer arranque y actualización](10-instalacion-y-arranque.md) | `INS`   | 52       |
| §11     | [Armazón: ventana, navegación, Ctrl K y avisos](11-armazon.md)               | `ARM`   | 171      |
| §12     | [Añadir y planear un juego](12-alta.md)                                      | `ALT`   | 141      |
| §13     | [Escaneo de carpetas e instalaciones](13-escaneo-de-carpetas.md)             | `ESC`   | 44       |
| §14     | [Games y la página de un juego](14-biblioteca.md)                            | `BIB`   | 262      |
| §15     | [Home](15-home.md)                                                           | `HOM`   | 179      |
| §16     | [Seguimiento del juego](16-seguimiento.md)                                   | `SEG`   | 88       |
| §17     | [Emuladores y bandeja Pending](17-emuladores.md)                             | `EMU`   | 31       |
| §18     | [Overlay, bandeja del sistema y avisos](18-overlay-bandeja-avisos.md)        | `OVL`   | 51       |
| §19     | [Plan](19-plan.md)                                                           | `PLN`   | 157      |
| §20     | [Sessions](20-sessions.md)                                                   | `SES`   | 146      |
| §21     | [Stats](21-stats.md)                                                         | `STA`   | 175      |
| §22     | [Talk y todo lo que usa IA](22-talk-e-ia.md)                                 | `TLK`   | 150      |
| §23     | [Catálogo, imágenes y logros](23-catalogo-imagenes-logros.md)                | `INT`   | 110      |
| §24     | [Partidas guardadas](24-partidas-guardadas.md)                               | `PAR`   | 91       |
| §25     | [Settings](25-settings.md)                                                   | `AJU`   | 153      |
| §26     | [Modo TV y mando](26-modo-tv-y-mando.md)                                     | `TVM`   | 138      |
| §27     | [Sync, dispositivos y móvil](27-sync-dispositivos-movil.md)                  | `SYN`   | 141      |
| §28     | [Datos: reglas del historial, copias y migración](28-datos.md)               | `DAT`   | 98       |
| §29     | [Resistencia](29-resistencia.md)                                             | `RES`   | 42       |
| §30     | [Rendimiento](30-rendimiento.md)                                             | `REN`   | 18       |
| §31     | [Transversales](31-transversales.md)                                         | `TRA`   | 25       |
| §32     | [Recorridos](32-recorridos.md)                                               | `REC`   | 24       |
|         | **Total**                                                                    |         | **2487** |

Además, la tanda de humo de §9 tiene 18 comprobaciones. La trazabilidad con la especificación está en el [Apéndice C](apendice-c-trazabilidad.md).

---

## Apéndice A. Decisiones y permisos del dueño

Con fecha y con sus palabras. Un permiso vale para lo que dice y para esta prueba.

|         | Fecha      | Qué                                                                                                            | Sus palabras                                                                                                                                                                                       |
| ------- | ---------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DP-01` | 2026-11-30 | La prueba se hace **entera en una máquina virtual**, con sus claves reales y un S3 desechable suyo.            | «Creo que sería mejor hacer todo en la VM y pasarte mis claves para que puedas probar todo bien. Incluido un S3 desechable que ya tengo configurado en mi propio servidor.»                        |
| `DP-02` | 2026-11-30 | Ha añadido su usuario a Administradores de Hyper-V.                                                            | «Ya he hecho lo del usuario.»                                                                                                                                                                      |
| `DP-03` | 2026-11-30 | Talk se prueba con la API real de Claude, con el techo de 100 $ en total.                                      | «Tienes permiso para lo de la API también.»                                                                                                                                                        |
| `DP-04` | 2026-11-30 | Instalar Windows 11 en la máquina. Se le había propuesto descargar la imagen de microsoft.com si no tiene una. | «…e instalar Windows.»                                                                                                                                                                             |
| `DP-05` | 2026-11-30 | La cuenta local de la máquina, sin contraseña y con inicio automático.                                         | «…y la cuenta sin contraseña.»                                                                                                                                                                     |
| `DP-06` | 2026-11-30 | Este documento, antes de montar nada.                                                                          | «Monta un documento real y súper ultra detallado analizando la app entera, de lo que se va a probar, cómo y todo eso. Para que puedas seguirlo pase lo que pase.» «Pero primero haz el documento.» |
| `DP-07` | 2026-11-30 | Compilar un instalador local, solo para la máquina, sin publicarlo. Resuelve PA-01.                            | «Puedes compilar.»                                                                                                                                                                                 |
| `DP-08` | 2026-12-01 | Dentro de la máquina virtual se puede hacer cualquier cosa, también romperla.                                  | «Dentro de esa máquina tienes permiso para hacer lo que quieras. Como si la revientas entera.»                                                                                                     |

Alcance de DP-08: vale para lo que pase **dentro** de la máquina. No cambia las reglas de §2: las claves reales las sigue tecleando el dueño, la app no se empareja con su hub real y nada se publica.

Aclaración sobre DP-01: las claves **no se le pasan** a quien ejecuta la prueba. Las teclea el dueño dentro de la máquina (§2.2, §4.9).

Las reglas de §2 vienen de decisiones anteriores a esta prueba y siguen en vigor.

## Apéndice B. Preguntas abiertas

|         | Pregunta                                                                                                                                                                                                                                           | Qué bloquea                                                                                                                                                    | Propuesta                                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PA-01` | **Resuelta (DP-07): sí.** ¿Se puede compilar un instalador local, solo para la máquina, sin publicarlo?                                                                                                                                            | —                                                                                                                                                              | Sí. Con número de versión propio (`2.0.0-playtest.N`) para que el actualizador de la app no lo sustituya por la versión pública.                         |
| `PA-02` | **Resuelta el 2026-12-01: sí** (tecleó sus claves de Steam en la máquina). ¿Se conecta Steam?                                                                                                                                                      | Los casos de logros y de biblioteca de Steam (§23).                                                                                                            | Es la única integración que trae datos del dueño (su biblioteca real saldría en las capturas, que no entrarían en git). Decide él.                       |
| `PA-03` | ¿Se levanta un hub de pruebas en local para probar el sync y la web móvil?                                                                                                                                                                         | La ronda R7 (§27).                                                                                                                                             | Sí, al final, y nunca el hub real.                                                                                                                       |
| `PA-04` | **Resuelta: se descarga de microsoft.com** (permiso DP-04). ¿Hay una imagen de Windows 11 en algún disco, o se descarga?                                                                                                                           | —                                                                                                                                                              | Hecho: ver §4.3 y la bitácora.                                                                                                                           |
| `PA-05` | **Resuelta el 2026-12-01: sí.** ¿Se prueba RetroAchievements con su cuenta?                                                                                                                                                                        | Los casos de logros retro (§23).                                                                                                                               | Igual que Steam: decide él.                                                                                                                              |
| `PA-06` | Talk tiene dos motores. El de Claude Code local exige instalar Claude Code en la máquina y que el dueño inicie sesión en él. ¿Se prueba?                                                                                                           | Parte de §22.                                                                                                                                                  | Probar primero el motor de API; el otro, solo si el dueño quiere iniciar sesión dentro de la máquina.                                                    |
| `PA-07` | ¿Se instala un mando virtual en la máquina para el modo TV?                                                                                                                                                                                        | Parte de §26.                                                                                                                                                  | Empezar con teclado y decidir después.                                                                                                                   |
| `PA-11` | ¿Puede crear una clave de Claude solo para esta prueba, con un límite de gasto propio?                                                                                                                                                             | Nada. Sin ella, la cuenta del gasto depende de que lea el consumo antes y después de cada tanda.                                                               | Sí: es la única forma de que el techo de 100 $ lo haga cumplir el servicio y no una suma a mano.                                                         |
| `PA-09` | El hub de pruebas en el anfitrión necesita abrir un puerto en el cortafuegos de Windows del anfitrión, solo hacia la red de Hyper-V. Es un cambio de seguridad en su PC y pide administrador. ¿Lo hace él, o se monta el hub dentro de la máquina? | Cómo se monta R7 (§27.1).                                                                                                                                      | Montar el hub **dentro** de la máquina: no toca el anfitrión. Se pierde poder probar «reloj adelantado» con el hub fuera.                                |
| `PA-10` | Para tener un segundo PC en las pruebas de sync hace falta una segunda cuenta de Windows en la máquina (`jugador2`, también sin contraseña) o una segunda máquina virtual.                                                                         | Los casos de dos PCs de §27.                                                                                                                                   | Segunda cuenta en la misma máquina; segunda máquina solo si un caso lo exige.                                                                            |
| `PA-08` | La app llama a Claude sola en dos casos: los resúmenes de periodos recién cerrados (al arrancar y una vez al día) y las curiosidades al añadir un juego (§2.2). ¿Sigue queriéndolo así, o deben pasar a ser un botón?                              | Nada: se prueba lo que hay. Pero decide si el caso de §22 es «pasa» o «falla», y si se pone la clave de Claude antes o después de cargar el historial de años. | Poner la clave de Claude **después** de cargar la persona veterana, o cargarla sin red, para que el gasto automático sea una decisión y no una sorpresa. |

---

## Apéndice D. Glosario de la prueba

| Término               | Qué es                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------- |
| **Anfitrión**         | El PC del dueño, donde corre Hyper-V.                                                       |
| **Máquina**           | La máquina virtual `afterplay-playtest`.                                                    |
| **Punto de control**  | Un estado guardado de la máquina al que se puede volver (§4.6).                             |
| **Banco**             | Todo lo que se monta para probar: juegos falsos, emulador falso, ayudante, conductor.       |
| **Juego falso**       | El programa que hace de juego (§5.1).                                                       |
| **Ayudante**          | El servicio que ejecuta órdenes dentro de la máquina (§5.5).                                |
| **Conductor**         | Los guiones que manejan la ventana de Afterplay (§5.7).                                     |
| **Kit**               | La ISO con la que se lleva el banco a la máquina (§5.6).                                    |
| **Manos / pinzas**    | Las dos formas de manejar la app: como una persona, desde fuera, o con el conductor (§4.4). |
| **Persona**           | Un conjunto de datos con una historia: P0 a P3 (§6.2).                                      |
| **Guion / recorrido** | Caso cerrado con resultado esperado / tarea con objetivo hecha sin guion (§7.1).            |
| **Barrido**           | Un guion que recorre todas las pantallas recogiendo candidatos (§31.2).                     |
| **Humo**              | La tanda corta tras cada compilación (§9).                                                  |
| **Viaje de reloj**    | Mover la hora de la máquina (§4.7).                                                         |
| **Hallazgo**          | Un fallo, un roce o una idea, con su ficha (§7.6).                                          |
| **Roce**              | Algo que funciona pero cuesta (§7.7).                                                       |
