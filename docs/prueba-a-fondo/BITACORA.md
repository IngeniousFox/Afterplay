# Afterplay 2.0 — la prueba a fondo: bitácora

El estado de la prueba. El plan está en [`README.md`](README.md); lo encontrado, en [`HALLAZGOS.md`](HALLAZGOS.md).

**Quien retome la prueba empieza por «Estado actual» y por la última entrada del diario.** Después comprueba que la realidad coincide (plan §4.11) antes de tocar nada.

## Estado actual

| | |
| --- | --- |
| Ronda | **R0 · Montaje**, empezada: compilación hecha e imagen de Windows descargada y comprobada |
| Siguiente paso | **Al volver el dueño a entrar en Windows:** 1) comprobar que `Get-VM` funciona sin elevar; 2) acabar de probar el ayudante (ver diario) y pasarle el lint; 3) plan §4.3: fichero de respuestas, kit y máquina. |
| Bloquea el montaje | Que el dueño cierre sesión de Windows y vuelva a entrar: hasta entonces esta sesión no puede usar Hyper-V. |
| Máquina virtual | No existe |
| Puntos de control | Ninguno |
| Compilación instalada | Ninguna |
| Claves en la máquina | No |
| Reloj de la máquina | — |
| Persona cargada | — |
| Gasto de API de Claude | 6,39 $ de 100 $ (todo anterior a esta prueba) |
| Hallazgos abiertos | 0 |
| Casos ejecutados | 0 de 2487 |

## Qué está montado

| Pieza | Plan | Estado | Notas |
| --- | --- | --- | --- |
| Juego falso | §5.1 | **Hecho y probado en el anfitrión** (2026-11-30) | Fuente en `scripts/playtest/fake-game/FakeGame.cs`. Se compila con `csc /nologo /target:winexe /out:FakeGame.exe FakeGame.cs` (el `csc` de `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319`). Probado: lanzador que abre el juego, cierre solo, partida guardada, registro, y fichero `.alive` tras matarlo (menos de 1 s de margen). |
| Guion de valores esperados de P3 | §6.4 | **Hecho y ejecutado** (2026-11-30) | `scripts/playtest/p3-oracle/p3oracle.py`. Con `python -X utf8` reproduce las cifras de la tabla C. |
| Carpeta `D:\AfterplayPlaytest\` | §0.4 | Sin crear | |
| Imagen de Windows 11 | §4.3 | **Descargada y comprobada** (2026-11-30) | `D:\AfterplayPlaytest\vm\iso\Windows11_Client_x64_es-es_26300_9457.iso`, 9 057 716 224 bytes. SHA-256 igual al que publica Microsoft. Varias ediciones, en español, versión 26H2. |
| Máquina virtual | §4.2 | Sin crear | |
| Instalación desatendida | §4.3 | Sin probar | Es la pieza con más riesgo del montaje. |
| Kit | §5.6 | Sin hacer | |
| Ayudante | §5.5 | **Escrito, a medio probar, sin guardar en git** (2026-11-30) | `scripts/playtest/helper/ayudante.mjs`, en el árbol de trabajo. Probado en el anfitrión, solo en `127.0.0.1`: rechaza sin testigo (401), `/hola` y `/ejecuta` contestan bien. `/lanza`, `/fichero` y `/mata` **no están probados**: la orden de prueba tenía mal las comillas, no es un fallo visto del ayudante. `/elevado` no se puede probar sin la tarea elevada. Falta pasarle el lint (da errores) antes de guardarlo. |
| Tarea elevada | §4.5 | Sin hacer | |
| Conductor | §5.7 | Sin hacer | |
| Carpetas de juegos del banco | §5.3, §6.3 | Sin hacer | 23 patrones. |
| Emulador falso | §5.4 | Sin hacer | |
| Generador de P2 y P3 | §6.5, §6.6 | Sin hacer | La receta y los 18 invariantes están escritos. Toca código de la app: lo escribe un agente. |
| Compilación de pruebas | §10 | **Hecha** (2026-11-30): `2.0.0-playtest.1`, commit `6ba59bf` | En `D:\AfterplayPlaytest\builds\2.0.0-playtest.1\`. Sin instalar ni ejecutar todavía. |
| Tolerancia del seguimiento | §5.1 | Sin medir | Provisional: 5 s por extremo. Se mide en R0 con veinte lanzamientos. |
| Captura de la consola de la app | §5.8 | Sin probar | La app no escribe registro en fichero. |

## Resultados por capítulo

Una línea por caso ejecutado: resultado (plan §7.4), compilación y fecha. Los casos sin línea están pendientes.

> Vacío: no se ha ejecutado ningún caso.

## Gasto de la API de Claude

Techo: 100 $ en total (DP-03); se para al llegar a 85 $. La app no guarda ni enseña el coste: el dueño lee el consumo de su clave antes y después de cada tanda que gaste (plan §2.2, PA-11). Ojo: con la clave puesta, la app llama a Claude sola al arrancar y al añadir juegos (PA-08).

| Fecha | Qué | Coste | Acumulado |
| --- | --- | --- | --- |
| antes de la prueba | Afinado de Talk (sesiones anteriores) | 6,39 $ | 6,39 $ |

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
