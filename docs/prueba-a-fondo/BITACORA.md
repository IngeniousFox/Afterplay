# Afterplay 2.0 — la prueba a fondo: bitácora

El estado de la prueba. El plan está en [`README.md`](README.md); lo encontrado, en [`HALLAZGOS.md`](HALLAZGOS.md).

**Quien retome la prueba empieza por «Estado actual» y por la última entrada del diario.** Después comprueba que la realidad coincide (plan §4.11) antes de tocar nada.

## Estado actual

|                        |                                                                                                                                                                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ronda                  | **R1 · El primer mes**, empezada. R0 acabada salvo el generador de datos                                                                                                                                                                                                                      |
| Siguiente paso         | Seguir §16: repetir SEG-46 y la mitad 8.3 de SEG-40; bloqueo de pantalla (SEG-66 a 70), reloj (SEG-74 a 80), estados y edición (SEG-08 a 14), Quit por la bandeja (SEG-63). Después §12 y, sobre `20-app-instalada`, §10. En paralelo se monta una máquina de desarrollo aparte (ver diario). |
| Bloquea el montaje     | Nada.                                                                                                                                                                                                                                                                                         |
| Máquina virtual        | `afterplay-playtest`, en marcha, más allá de `30-con-claves`: 16 juegos y 52 sesiones, sin punto de control propio                                                                                                                                                                            |
| Puntos de control      | `00-windows-limpio`, `10-banco`, `20-app-instalada`, `30-con-claves` (2026-12-01 09:31)                                                                                                                                                                                                       |
| Compilación instalada  | `2.0.0-playtest.1`, instalada en silencio, **sin abrir** en el punto vigente                                                                                                                                                                                                                  |
| Claves en la máquina   | **Sí**, tecleadas por el dueño el 2026-12-01: IGDB, SteamGridDB, S3 genérico, Claude, Steam y RetroAchievements. Comprobado solo por los nombres de los sellos de `config.json`; los valores no se han leído                                                                                  |
| Reloj de la máquina    | —                                                                                                                                                                                                                                                                                             |
| Persona cargada        | —                                                                                                                                                                                                                                                                                             |
| Gasto de API de Claude | 6,39 $ de 100 $ (todo anterior a esta prueba)                                                                                                                                                                                                                                                 |
| Hallazgos abiertos     | 8: H-002 y H-006 (G1), H-003, H-004, H-005 y H-008 (G3), H-001 y H-007 (G4)                                                                                                                                                                                                                   |
| Casos ejecutados       | 36 de 2487 (todos de §16)                                                                                                                                                                                                                                                                     |

## Qué está montado

| Pieza                              | Plan                                                                                                               | Estado                                                       | Notas                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Juego falso                        | §5.1                                                                                                               | **Hecho y probado en el anfitrión** (2026-11-30)             | Fuente en `scripts/playtest/fake-game/FakeGame.cs`. Se compila con `csc /nologo /target:winexe /out:FakeGame.exe FakeGame.cs` (el `csc` de `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319`). Probado: lanzador que abre el juego, cierre solo, partida guardada, registro, y fichero `.alive` tras matarlo (menos de 1 s de margen). |
| Guion de valores esperados de P3   | §6.4                                                                                                               | **Hecho y ejecutado** (2026-11-30)                           | `scripts/playtest/p3-oracle/p3oracle.py`. Con `python -X utf8` reproduce las cifras de la tabla C.                                                                                                                                                                                                                                   |
| Carpeta `D:\AfterplayPlaytest\`    | §0.4                                                                                                               | Sin crear                                                    |                                                                                                                                                                                                                                                                                                                                      |
| Imagen de Windows 11               | §4.3                                                                                                               | **Descargada y comprobada** (2026-11-30)                     | `D:\AfterplayPlaytest\vm\iso\Windows11_Client_x64_es-es_26300_9457.iso`, 9 057 716 224 bytes. SHA-256 igual al que publica Microsoft. Varias ediciones, en español, versión 26H2.                                                                                                                                                    |
| Máquina virtual                    | `afterplay-playtest`, en marcha, más allá de `30-con-claves`: 16 juegos y 52 sesiones, sin punto de control propio |
| Instalación desatendida            | §4.3                                                                                                               | **Funciona** (2026-12-01)                                    | `scripts/playtest/vm/autounattend.xml`. Unos 12 minutos del arranque al escritorio, sin ninguna pregunta. La máquina queda sin activar. Ojo: para arrancar del DVD basta UNA pulsación; las de más caen sobre el instalador.                                                                                                         |
| Kit                                | §5.6                                                                                                               | **Hecho** (2026-12-01)                                       | `New-PlaytestKit`: 84 MB, en `D:AfterplayPlaytestmkit.iso`. El testigo del ayudante está en `D:AfterplayPlaytest	estigo.txt`, fuera de git.                                                                                                                                                                                           |
| Ayudante                           | §5.5                                                                                                               | **Funciona dentro de la máquina** (2026-12-01)               | `scripts/playtest/helper/ayudante.mjs`. Catorce comprobaciones pasadas en el anfitrión (solo `127.0.0.1`) y, dentro, `/hola`, `/ejecuta`, `/lanza` y `/elevado`. Corre con integridad media (sin elevar). Se le habla con `Invoke-PlaytestHelper`.                                                                                   |
| Tarea elevada                      | §4.5                                                                                                               | **Funciona** (2026-12-01)                                    | Integridad alta comprobada. Con ella se formateó `G:`.                                                                                                                                                                                                                                                                               |
| Conductor                          | §5.7                                                                                                               | **Funciona** (2026-12-01)                                    | `scripts/playtest/helper/conductor.mjs`, con `playwright-core` dentro de la máquina. Se engancha a la app arrancada con `Start-PlaytestApp` y se le mandan pasos con `Invoke-PlaytestSteps`. La base se lee con `consulta.mjs` (una copia, nunca la viva).                                                                           |
| Carpetas de juegos del banco       | §5.3, §6.3                                                                                                         | **Hechas** (2026-12-01)                                      | `scripts/playtest/vm/monta-banco.ps1`: 45 ejecutables en `C:\Juegos`, `G:\Biblioteca` y `C:\Emuladores`. Falta el patrón 14 (ruta de más de 260 caracteres): PowerShell no pudo crearla; hay que hacerlo con el prefijo de ruta larga. Comprobado: un juego con eñes y acentos arranca con su ruta completa en la línea de órdenes.  |
| Emulador falso                     | §5.4                                                                                                               | **Hecho** (2026-12-01)                                       | `C:\Emuladores\EmuFalso\EmuFalso.exe` y tres ROM vacías en `C:\Roms`. Sin probar con la app.                                                                                                                                                                                                                                         |
| Generador de P2 y P3               | §6.5, §6.6                                                                                                         | Sin hacer                                                    | La receta y los 18 invariantes están escritos. Toca código de la app: lo escribe un agente.                                                                                                                                                                                                                                          |
| Compilación de pruebas             | §10                                                                                                                | **Hecha** (2026-11-30): `2.0.0-playtest.1`, commit `6ba59bf` | En `D:\AfterplayPlaytest\builds\2.0.0-playtest.1\`. Sin instalar ni ejecutar todavía.                                                                                                                                                                                                                                                |
| Tolerancia del seguimiento         | §5.1                                                                                                               | **Medida** (2026-12-01)                                      | Ocho partidas de 30 s: las ocho detectadas. Inicio entre 1,1 y 4,9 s tarde; fin entre 0,1 y 3,8 s tarde; duración apuntada 29 s frente a 30,1 s reales. La tolerancia de 5 s por extremo y 10 s de duración vale. Datos en `salida6-12-01	olerancia`.                                                                                 |
| Canal C: ver y tocar desde Hyper-V | §4.4                                                                                                               | **Funciona** (2026-12-01)                                    | `Get-PlaytestScreen` (captura a PNG) y `Send-PlaytestKey`. El ratón no está probado.                                                                                                                                                                                                                                                 |
| Reinicio de Windows                | §4.12                                                                                                              | **Probado** (2026-12-01)                                     | Ordenado por el ayudante: la cuenta entra sola y el ayudante vuelve a contestar a los 31 s.                                                                                                                                                                                                                                          |
| Captura de la consola de la app    | §5.8                                                                                                               | **Funciona** (2026-12-01)                                    | Lanzando el ejecutable instalado con `/lanza` y `stdoutFile`: salen las marcas `[startup]`, `[watcher]`, `[backup]` y los errores.                                                                                                                                                                                                   |

## Resultados por capítulo

Una línea por caso ejecutado: resultado (plan §7.4), compilación y fecha. Los casos sin línea están pendientes.

### §16 Seguimiento

Compilación `2.0.0-playtest.1`, 2026-12-01, sobre `30-con-claves` más 16 juegos del catálogo real vinculados a juegos del banco. Evidencia en `salida\2026-12-01\`: `seg-patrones`, `tolerancia`, `seg-patrones-4`, `seg-reinicios`, `seg-play` y `seg-play-2`. Se lanzaron con el ayudante y se compararon con una copia de la base; la consola de la app quedó capturada.

| Caso     | Resultado               | Lo medido                                                                                                                                                      |
| -------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SEG-01` | OK                      | Ocho partidas de 30 s: ocho sesiones `watcher`/`owner` de 29 s.                                                                                                |
| `SEG-04` | OK                      | Matado a los 30 s: sesión de 29 s, cerrada 2,6 s después de matarlo.                                                                                           |
| `SEG-06` | OK                      | Dos juegos a la vez: 68 s (real 70,2) y 39 s (real 40,2).                                                                                                      |
| `SEG-07` | OK                      | Dos instancias: una sola sesión de 64 s (real 65,4 de la primera a la última).                                                                                 |
| `SEG-15` | OK                      | Lanzador y juego de dentro: sesión de 39 s desde que nace el juego (1,3 s tarde), cerrada al matarlo.                                                          |
| `SEG-16` | ROCE H-003              | Vinculado el lanzador: una vez una sesión de 5 s, otra vez ninguna; el juego de dentro no cuenta para ese juego.                                               |
| `SEG-17` | OK                      | Lanzador lento: nada durante los 40 s de espera; sesión de 34 s desde que nace el juego.                                                                       |
| `SEG-19` | OK                      | Tres veces un juego que vive 2 s: ninguna sesión, ninguna abierta.                                                                                             |
| `SEG-20` | OK                      | Tres veces un juego que revienta a los 3 s: igual.                                                                                                             |
| `SEG-21` | OK                      | Mismo nombre de `.exe` en otra carpeta: ninguna sesión.                                                                                                        |
| `SEG-24` | OK                      | Ruta con eñes y espacios: 24 s (real 25,2). Una vez, no diez.                                                                                                  |
| `SEG-25` | OK                      | Ruta con kanji, en limpio: 24 s (real 25,1), inicio 2,8 s tarde.                                                                                               |
| `SEG-26` | OK                      | Mayúsculas distintas, en limpio: 24 s (real 25,1), inicio 4,4 s tarde.                                                                                         |
| `SEG-29` | OK                      | Segunda unidad: 24 s.                                                                                                                                          |
| `SEG-31` | OK                      | Solo el editor: ninguna sesión.                                                                                                                                |
| `SEG-36` | OK                      | 32 bits, en limpio: 24 s (real 25,1), inicio 1,1 s tarde.                                                                                                      |
| `SEG-37` | OK                      | Argumentos y comillas: detectado; 5,4 s tarde, 20 s de 25. En el límite de la tolerancia.                                                                      |
| `SEG-38` | **FALLA H-002**         | Ruta relativa desde `cmd.exe`: el juego corrió 25 s y no se apuntó nada.                                                                                       |
| `SEG-39` | **FALLA H-002**         | Barras normales: igual, nada.                                                                                                                                  |
| `SEG-41` | **FALLA H-004**         | Una copia en `C:\Otros` con la ruta vigilada como argumento: se apuntó una sesión de 24 s al juego vigilado, que no estaba abierto.                            |
| `SEG-22` | OK                      | Con el gemelo no vinculado abierto, el vinculado: 29 s (real 30,2), inicio 3,9 s tarde.                                                                        |
| `SEG-30` | OK                      | Pantalla completa sin bordes: 24 s (real 25,2).                                                                                                                |
| `SEG-32` | OK                      | Editor y juego a la vez: una sesión de 39 s, del juego (real 40).                                                                                              |
| `SEG-40` | **FALLA H-002** (mitad) | Lanzado por una unidad `subst`: nada apuntado. La mitad del nombre corto 8.3 falló por el guion y queda por repetir.                                           |
| `SEG-43` | ROCE H-008              | Juego abierto 42 s antes que Afterplay: la sesión empieza cuando Afterplay lo ve; esos 42 s no cuentan.                                                        |
| `SEG-44` | OK                      | Play en la página: sesión `play` abierta en 0,1 s, en vivo en pantalla, cerrada 3,2 s después de matar el juego; 45 s.                                         |
| `SEG-46` | BLOQ                    | El guion no llegó a renombrar el ejecutable y el juego arrancó. Repetir.                                                                                       |
| `SEG-49` | OK                      | Stop con el juego abierto: sesión `play`/`user` de 33 s; en los 40 s siguientes no se abre otra, ni al cerrar el juego.                                        |
| `SEG-50` | **FALLA H-006**         | Stop y Play otra vez con el juego aún abierto: la sesión nueva nace y se cierra en el acto con 0 s; los 40 s jugados después no cuentan.                       |
| `SEG-51` | ROCE H-007              | Dos clics seguidos en Play: el segundo cae en Stop. Queda una sesión de 0 s y, 2 s después, otra del vigilante (14 s).                                         |
| `SEG-54` | OK                      | Play en un juego que se cierra a los 2 s: sesión de 5 s cerrada sola; nada queda en vivo. Mejor que lo que temía el plan (120 s en vivo).                      |
| `SEG-55` | OK                      | Play en un juego que revienta a los 3 s: sesión de 6 s cerrada sola.                                                                                           |
| `SEG-58` | OK                      | Afterplay matada con el juego abierto y el juego cerrado después: al reabrir, la sesión queda cerrada en su último latido (1,9 s antes de la muerte), 40 s.    |
| `SEG-59` | OK                      | Afterplay matada y reabierta con el juego vivo: se adopta la misma sesión; 100 s de los 100,6 reales.                                                          |
| `SEG-60` | OK                      | Tras reconciliar no queda latido de la sesión cerrada.                                                                                                         |
| `SEG-61` | OK                      | Con la app muerta: `endedAt` nulo, último latido 1,9 s antes de la muerte.                                                                                     |
| `SEG-85` | **FALLA H-005**         | Diez procesos con el mismo nombre que un juego vigilado: el inicio se apunta 12,5 s tarde y quedan 30 s de 40. Solo se vieron 1 o 2 `powershell.exe` a la vez. |

Nota: en la primera pasada, SEG-25, 26 y 36 se apuntaron entre 6 y 8 s tarde porque tres juegos vigilados se habían quedado abiertos por un fallo del guion. Repetidos en limpio pasan. El retraso con muchos procesos del mismo nombre sí es real (SEG-85, H-005). Todos los casos se pasaron con partidas de 25 a 100 s, no con los minutos que dice el plan.

## Gasto de la API de Claude

Techo: 100 $ en total (DP-03); se para al llegar a 85 $. La app no guarda ni enseña el coste: el dueño lee el consumo de su clave antes y después de cada tanda que gaste (plan §2.2, PA-11). Ojo: con la clave puesta, la app llama a Claude sola al arrancar y al añadir juegos (PA-08).

| Fecha              | Qué                                   | Coste  | Acumulado |
| ------------------ | ------------------------------------- | ------ | --------- |
| antes de la prueba | Afinado de Talk (sesiones anteriores) | 6,39 $ | 6,39 $    |

## Diario

### 2026-11-30 · Se escribe el plan

- El dueño pide una prueba a fondo haciendo de usuario, decide que sea entera en una máquina virtual con sus claves reales y un S3 desechable (DP-01), y da los permisos DP-02 a DP-05. Pide este documento antes de montar nada (DP-06).
- Se comprueba el anfitrión (plan §4.1) y cómo detecta la app un juego (plan §5.2).
- Se escribe y se prueba el juego falso.
- Se lee la app entera en seis zonas (solo lectura) y, con esos inventarios, se escriben los 23 capítulos: 2487 casos, unas 370 sospechas de lectura, cada una con su caso. Unos 50 casos están marcados `BLOQ por entorno` y 96 llevan la marca **(gasta)**.
- Se escribe el conjunto de límites P3 con sus valores esperados y el guion que los calcula.
- **No se ha montado nada en Hyper-V ni se ha ejecutado ningún caso.** Nada de lo que el plan dice de la app está comprobado ejecutándola: sale de leer el código.
- Lo que se revisó del plan: la parte maestra (§0 a §9) entera; de los capítulos de zona, la estructura y el formato de todos con un guion (siete columnas, numeración sin huecos, sin datos privados, referencias cruzadas), el análisis y parte de los casos de §16 y §27 leídos a mano, y las cifras de cabecera de §6.4 contra la salida del guion. **El resto de los casos no se ha leído uno a uno**: un caso mal planteado se corrige al ejecutarlo y se apunta aquí.
- Pendiente del dueño: PA-01 a PA-11 (plan, Apéndice B). Bloquean el montaje PA-01 y PA-04.

### 2026-11-30 (noche) · Empieza R0: compilación e imagen de Windows

- El dueño da permiso para compilar (DP-07).
- **Hyper-V sigue sin acceso desde esta sesión.** Su usuario ya figura en Administradores de Hyper-V, pero `Get-VM` sigue dando «no dispone del permiso»: la pertenencia al grupo no entra en vigor hasta que cierre sesión de Windows y vuelva a entrar. Es lo único que bloquea crear la máquina.
- Creada la carpeta `D:\AfterplayPlaytest\` (`builds\`, `vm\`, `salida\`).
- Lanzada la compilación `2.0.0-playtest.1` desde el commit `6ba59bf`: `npm run ludusavi:fetch`, `npm run build` y `electron-builder --win --publish never -c.extraMetadata.version=2.0.0-playtest.1 -c.directories.output=D:/AfterplayPlaytest/builds/2.0.0-playtest.1`. Registro en `D:\AfterplayPlaytest\builds\build-playtest.1.log`. **Resultado: compilada sin errores.** `Afterplay-2.0.0-playtest.1-setup.exe`, 159 294 250 bytes, SHA-256 `966260D58CEDB3442D07E5F2C4D0FF3CEAE1F44398D170FDE8956463575256FF`. Instalador de un clic y por usuario, sin firmar. La app desempaquetada ocupa 600 MB. **No se ha ejecutado**: en el anfitrión abriría la carpeta de datos real del dueño (plan §2.1), así que solo se abre dentro de la máquina.
- Lanzada la descarga de la imagen de Windows 11 en español desde microsoft.com: `Windows11_Client_x64_es-es_26300_9457.iso`, 9 057 716 224 bytes (8,4 GiB, más de los 6 GB que se le dijeron al dueño), a `D:\AfterplayPlaytest\vm\iso\`. SHA-256 que publica Microsoft para «Español 64-bit»: `9828703784880421E6602504DFD99064E4CB739CC9B20ABA22E3934372A14F9A`. **Resultado: descargada entera y comprobada.** El tamaño coincide y el SHA-256 calculado es idéntico al publicado.
- Empezado el ayudante (estado en la tabla «Qué está montado»).
- El dueño pide que se le cierre la sesión de Windows para que entre en vigor su pertenencia a Administradores de Hyper-V. Se programa el cierre (sin forzar: si una aplicación tiene algo sin guardar, Windows pregunta). **Con el cierre se acaba esta sesión de trabajo**; lo siguiente está en «Siguiente paso».

### 2026-12-01 · La máquina existe

- El dueño cierra sesión de Windows y vuelve: Hyper-V ya responde sin elevar.
- Ayudante terminado y probado; kit montado; máquina creada; Windows instalado solo con el fichero de respuestas. Capturas del montaje en `D:\AfterplayPlaytest\salida\montaje`.
- Comprobado dentro: Windows 11 Pro, `es-ES`, zona de Madrid, cuenta `jugador` con inicio automático, las dos tareas programadas en marcha (ayudante con integridad media, tarea elevada con integridad alta).
- Reinicio ordenado por el ayudante: vuelve solo en 31 s.
- Punto de control `00-windows-limpio`.
- El dueño da permiso para hacer cualquier cosa dentro de la máquina (DP-08).
- **Sin hacer todavía:** carpetas de juegos del banco, emulador falso, conductor, generador de datos, instalar Afterplay. Ningún caso ejecutado.

### 2026-12-01 (mañana) · Banco dentro, app instalada, primer arranque

- Banco montado dentro de la máquina; punto `10-banco`.
- Instalación en silencio (`/S`) de `2.0.0-playtest.1`: 27 s, código 0. Deja 599 MB en la carpeta de programas del usuario, acceso directo en el escritorio y en Inicio, **no** abre la app, **no** crea la carpeta de datos y **no** añade entrada de inicio con Windows. Punto `20-app-instalada`.
- Primer arranque sin claves, con la consola capturada (no cuenta como caso ejecutado: fue para comprobar el banco). Visto: ventana a la vista a los 2,0 s; abre en Settings › Integrations con el aviso «Welcome!»; la versión que enseña es `2.0.0-playtest.1`; crea la base, `config.json`, `machine-saves.json` y una copia local nada más arrancar; cuatro procesos, 483 MB en total.
- **El actualizador no sustituye la compilación** (lo que comprueba INS-43): busca en GitHub y falla con «No published versions on GitHub». De ahí sale H-001.
- Observación para §11: la navegación dice «Library» y la ruta es `/games`. Hay que mirar si el resto de la app la llama «Games» (regla de una palabra por cosa).
- Tras volver a un punto de control, el reloj de dentro marca la hora del punto hasta que se resincroniza: comprobarlo antes de cada caso que dependa de la hora.
- Capturas y registro en `D:\AfterplayPlaytest\salida\montaje`.

### 2026-12-01 · Las claves

- El dueño entra en la máquina y teclea sus claves: IGDB, SteamGridDB, el S3 desechable, Claude, Steam y RetroAchievements. Eso resuelve PA-02 y PA-05 con un sí.
- Punto de control `30-con-claves`, con la app cerrada.
- **A tener presente desde ahora:** con la clave de Claude puesta la app gasta sola al arrancar y al añadir juegos a la biblioteca (plan §2.2); con Steam y RetroAchievements, las capturas pueden enseñar la biblioteca y los logros reales del dueño y no salen de `D:\AfterplayPlaytest\salida`.

### 2026-12-01 · Conductor, primera alta y medida del seguimiento

- Conductor y lector de la base montados dentro de la máquina.
- Primera alta hecha como una persona, con el conductor: «Add game» › buscar en el catálogo real (25 resultados) › elegir con flecha e Intro › escribir la ruta de Lantern Hollow en «Executable path» › «Add to library». La app lleva a la página del juego, estado «Unplayed». En la base, `game_installs.executablePath` tiene la ruta. Sin errores de consola. (Dispara las curiosidades con Claude: gasto pequeño sin contabilizar todavía.)
- Medida del seguimiento: 8 de 8 partidas detectadas, `startedBy=watcher`, `closedBy=owner`, todas dentro de tolerancia (tabla de arriba). Es, en la práctica, SEG-01 pasado ocho veces; se apuntará como caso al ejecutar §16 en orden.
- Roces vistos de paso, pendientes de ficha: los textos de ejemplo del alta nombran juegos reales (la caja de búsqueda y la casilla de juego sin final); «Purchased on» viene con la fecha de hoy; la navegación no enseña Talk (apagado de serie).

### 2026-12-01 · Primeros casos de seguimiento

- Quince juegos más del catálogo real añadidos con la interfaz, cada uno vinculado a un juego del banco: quince altas sin un error de consola. (Cada alta dispara las curiosidades con Claude.)
- Patrones de proceso de §16 en tres pasadas (`scripts/playtest/vm/casos-seg-patrones.ps1`, comparadas con `analiza-sesiones.mjs`): 19 casos con resultado, tabla en «Resultados por capítulo».
- Dos hallazgos nuevos: H-002 (un juego lanzado con ruta relativa o con barras normales no se detecta) y H-003 (vincular el lanzador deja el juego sin medir y la app no avisa).
- Errores del banco, no de la app, ya corregidos: la función que mataba juegos no mataba; dos pasadas se perdieron por parches mal hechos al guion.
- Pendiente inmediato: repetir SEG-41; medir limpio el retraso con varios juegos abiertos; seguir con el resto de §16 (Play y Stop, reinicios de la app, bloqueo, reloj).

### 2026-12-01 (mediodía) · Más seguimiento: limpio, reinicios, Play y Stop

- Cuarta pasada de patrones, reinicios de la app (`casos-seg-patrones.ps1 -Part 4` y `-Part 5`) y Play/Stop con el conductor (`casos-seg-play.ps1`): 17 casos más, 36 en total.
- Las tres reservas de la mañana se levantan: en limpio, todo dentro de tolerancia.
- Cinco hallazgos nuevos: H-004 (otro ejecutable con la ruta vigilada como argumento cuenta como el juego), H-005 (diez procesos del mismo nombre retrasan el inicio 12,5 s), H-006 (Stop y Play otra vez deja una sesión de 0 s y no mide), H-007 (dos clics en Play arrancan y paran), H-008 (lo jugado antes de abrir Afterplay no cuenta). H-002 se amplía a las unidades `subst`.
- Reinicios: la reconciliación al arrancar funciona como dice el código (SEG-58 a 61).
- Errores del guion, no de la app: el nombre corto 8.3 y el renombrado del ejecutable se pasaron mal a `cmd` (comillas); `tar` desde Git Bash no entiende `D:` (los guiones del conductor se lanzan desde PowerShell). Quedan dos sesiones de 0 s en la base.
- El dueño pide una máquina aparte para pasar los e2e de desarrollo sin que le quiten el foco, clonada tal cual de `10-banco` para activar Windows en ella y guardarla como referencia. Exportación hecha en `D:\AfterplayPlaytest\dev-export`.

### 2026-12-01 (tarde) · La máquina de desarrollo

- Creada `afterplay-dev`: exportación del punto `10-banco` de la máquina de pruebas, importada como copia con identidad nueva en `D:\AfterplayPlaytest\dev\`, 6 GB de memoria fija. Arranca en frío (se descartó la memoria guardada del punto). Por dentro sigue llamándose igual que la otra; no se ha renombrado. No tiene Afterplay instalada ni ninguna clave.
- La máquina de pruebas no se ha tocado: sigue en marcha con sus cuatro puntos.
- El dueño activa Windows dentro. Comprobado con `slmgr /xpr`: activado de forma permanente. Punto `00-activada`, la referencia tal cual.
- Aligerado con `scripts/playtest/vm/debloat.ps1` (elevado): 27 aplicaciones fuera, OneDrive, telemetría, widgets, Copilot, anuncios, 12 servicios y varias tareas programadas. No toca Defender, ni las animaciones (cambiarían `prefers-reduced-motion`), ni Edge, la Tienda, Fotos, el Reproductor multimedia ni Recortes (el dueño pidió poder abrir imágenes y vídeos). Antes y después con la máquina recién arrancada: disco 23,2 → 21,6 GB, memoria en uso 3,6 → 3,3 GB, procesos 141 → 129. Registro en `D:\AfterplayPlaytest\salida\montaje\debloat-dev.log`. Punto `05-debloat`.
- Para hablar con ella desde el banco: cargar `Playtest.ps1` y poner `$script:PlaytestVm = 'afterplay-dev'`.
- Windows Sandbox (montar la carpeta real del anfitrión) no está activado en el anfitrión; queda como alternativa sin probar. Se sigue con git.
- Entorno de desarrollo montado dentro (`scripts/playtest/vm/Dev.ps1`): Node 22.23.1 en `C:/Dev/node`, el runtime de Visual C++ de Microsoft (sin él no carga un módulo nativo de la instalación de Electron), y el código en `C:/Dev/Afterplay` con sus tres `node_modules` (app, web móvil, worker del hub).
- El código viaja como árbol de git hecho con un índice aparte: todo lo no ignorado, con cambios sin commitear y ficheros nuevos; lo ignorado (`.env`, `.dev.vars`, `.env.test`) no sale del anfitrión. Primer envío entero: 6 s (157 MB). Después solo los ficheros que cambian.
- Probado de punta a punta con `Invoke-DevE2E -Spec e2e/arranque.spec.ts`: envío de cambios, `npm ci` de lo que faltaba, compilación en 41 s y 4 de 4 pruebas en verde en 27 s. Solo se ha pasado esa suite. Sin `.env.test` dentro, las pruebas que piden claves se saltan solas.
- Punto `10-entorno`.
