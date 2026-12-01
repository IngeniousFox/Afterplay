[← El plan](../README.md) · [Capítulo 13](../13-escaneo-de-carpetas.md) · [Resultados de este capítulo](13-escaneo.md)

## Hallazgos del capítulo 13 · Escaneo de carpetas e instalaciones

Ids provisionales `ESC-Hn`; la bitácora les dará su `H-nnn`. Todos: compilación 2.0.0-playtest.6, máquina `afterplay-playtest-2`, fecha 2026-12-01, persona P0. Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\<carpeta>`. Los juegos del catálogo se describen por tipo.

Resumen por gravedad: 1 de G3 (ESC-H2, fallo) y 5 de G4 (ESC-H1, fallo; ESC-H3, ESC-H4, ESC-H5 y ESC-H6, roces). En total 6 fichas.

### ESC-H2 · Las carpetas más allá de la 300.ª no se describen nunca y la pantalla no lo dice

- Tipo y gravedad: Fallo · G3
- Caso: ESC-26
- Pasos:
  1. «Add game», «Scan your folders», raíz `C:\Juegos` (31 carpetas) y una segunda raíz con 320 carpetas `Carpeta 001` a `Carpeta 320`, cada una con un `.exe`.
  2. Esperar unos 6 min mirando la lista.
- Esperado: las 351 carpetas se procesan, o la pantalla avisa de las que se dejan.
- Ocurre: se procesan 300 por tandas de 25 cada unos 28 s (no cada 15 como dice el plan), sin bloquear la app. En pantalla salen 298 de las 320 (de `Carpeta 001` a `Carpeta 298`); de la 299 a la 320 no salen nunca. En ningún sitio de la pantalla aparece el 300 ni un aviso (se buscó el texto). Solo el registro lo cuenta: «351 carpetas encontradas; se procesan las 300 primeras». Durante las tandas, la cabecera dice «Updated just now» y no hay indicio de que falte trabajo.
- Evidencia: m2-esc-26f, m2-esc-26g, m2-esc-26h (`faltan.txt` en `resultado.json`) y las líneas `[scan]` filtradas dentro de la máquina.
- Se repite: una vez (completa).
- Sospecha de causa: `MAX_FOLDERS` en `src/main/scan/watcher.ts`, la del plan; no verificada leyendo.
- Estado: abierto

### ESC-H1 · Con una raíz sin subcarpetas no sale el aviso «No subfolders found there…»

- Tipo y gravedad: Fallo · G4
- Caso: ESC-07
- Pasos:
  1. «Add game», «Scan your folders»; quitar las raíces.
  2. «Choose a games folder» y elegir `C:\Juegos\Lantern Hollow` (una carpeta de juego, sin subcarpetas).
  3. Pulsar «Scan» y esperar 15 s; repetir.
- Esperado: «No subfolders found there. Point at the folder that CONTAINS your games, not at one game.».
- Ocurre: el chip de la ruta aparece y «Scan» no deja ningún aviso: la pantalla sigue con la bienvenida «Add games from your disk» y sus párrafos, igual que antes de pulsar. Tampoco sale «Updated just now…».
- Evidencia: m2-esc-07c, m2-esc-07d, m2-esc-07e.
- Se repite: siempre (3 de 3).
- Sospecha de causa: el aviso solo se pinta si el informe trae `scannedAt` (`FolderScanStep.tsx`), y `scannedAt` sale de las entradas de la caché (`getLastScanAt`, `src/main/ipc/scan.ts`); sin subcarpetas no hay entradas, así que `scannedAt` es nulo y se pinta la bienvenida. Leído en el código, no probado con un cambio.
- Estado: abierto

### ESC-H3 · Abrir la pantalla de escaneo vincula juegos a carpetas sin avisar

- Tipo y gravedad: Roce · G4
- Caso: ESC-30 (visto también en ESC-28, ESC-36 y de paso con una carpeta de prueba cuyo nombre coincidía con un juego de la biblioteca)
- Pasos:
  1. Con la app idle, una carpeta nueva en `C:\Juegos` con el nombre exacto de un juego de la biblioteca sin ruta en este PC y un `.exe`. Esperar 45 s a que el vigilante la procese.
  2. Instantánea de todas las tablas (cuenta y último `syncUpdated`). Abrir «Add game», «Scan your folders». Segunda instantánea.
- Esperado (según el diseño): se vincula al abrir; el roce es si la persona no lo espera.
- Ocurre: antes de abrir la pantalla, nada cambia aunque la carpeta ya está en la caché. Al abrirla, cambia solo `game_installs` (una fila nueva de este PC con la ruta, la carpeta y el tamaño) y el juego sale en «Already in your library» con la etiqueta «Linked on this PC». Sin pregunta ni aviso. Con una carpeta con «Complete Edition» detrás del nombre ocurre igual. Un juego que ya tiene ruta en este PC no se toca (ESC-32) y los títulos repetidos o parecidos tampoco se vinculan (ESC-31, ESC-33).
- Evidencia: m2-esc-28-pre (`S0`, `S1`, `S2`), m2-esc-30-pre (`A.csv`, `B.csv`), m2-esc-30-abrir.
- Se repite: 4 de 4.
- Estado: abierto (decisión de diseño; se apunta como roce por la regla «bonito y práctico» y porque el vínculo se sincroniza)

### ESC-H4 · El catálogo propone como «match» juegos que no tienen nada que ver con el nombre de la carpeta

- Tipo y gravedad: Roce · G4
- Caso: ESC-06, ESC-08, ESC-22 (visto en varias pantallas)
- Pasos: con claves reales puestas, escanear carpetas del banco con nombres inventados o genéricos.
- Esperado: sin parecido, «No match found»; con parecido flojo, que se note.
- Ocurre: una carpeta vacía llamada «A medias» sale con la portada de un juego de estrategia sin parentesco; «De 32 bits» con un juego de carreras de 1988; «Cañón Ñandú» con un juego de lucha de arcade; «Cinder and Oak» con un juego de rol que solo comparte una palabra; en `C:\` (ESC-08), «Recovery» con un juego de aventuras, «Roms» con un juego de rol, «Users» con un juego de aviones y «Windows» con un juego que lleva esa palabra en el título. Salen entre los «games to add» con carátula, año y géneros, igual que un acierto, y las carpetas sin `.exe` («A medias» vacía, «Recovery», «Roms») también. «Not this one? Pick from 5 other matches» está siempre.
- Evidencia: m2-esc-06c, m2-esc-08e, m2-esc-22, m2-esc-26b (`estado.png`).
- Se repite: siempre con claves reales.
- Estado: abierto

### ESC-H5 · Con `C:\` como raíz se proponen como juegos `Windows`, `Program Files` y `Users`

- Tipo y gravedad: Roce · G4
- Caso: ESC-08
- Pasos: añadir `C:\Juegos` y `C:\` como raíces; esperar 1 min.
- Esperado: ninguna carpeta repetida y las `$` fuera (se cumple); y, de paso, no tratar carpetas del sistema como juegos.
- Ocurre: la lista llega a 30 carpetas en unos 32 s. Las carpetas `Windows`, `Windows.old`, `Program Files`, `Program Files (x86)` (4,5 GB), `ProgramData`, `Users` (1,6 GB, con `Afterplay.exe` como `.exe`), `System Volume Information`, `inetpub`, `PerfLogs`, `Playtest` (866 MB, `node.exe`) y las propias `Juegos` y `Juegos con espacios y acentos` salen como carpetas de juego (con `explorer.exe` propuesto para `Windows`). No hay aviso de que la raíz es un disco entero.
- Evidencia: m2-esc-08e (`lista.txt`).
- Se repite: una vez.
- Estado: abierto

### ESC-H6 · Con el disco de la raíz fuera, no se dice que la carpeta no se pudo leer

- Tipo y gravedad: Roce · G4
- Caso: ESC-24
- Pasos: raíz `G:\Biblioteca` (con una carpeta de juego); poner `G:` fuera de línea; «Rescan».
- Esperado (según el caso): sin error visible o con un error claro.
- Ocurre: «Rescan» termina en 19 s sin error ni aviso; la carpeta sigue en la lista con su candidato y «Updated just now · watching 2 folders for new games», como si se hubiera mirado. Cumple lo que pide el caso (la carpeta se conserva), pero la persona no puede saber que esa raíz no estaba accesible.
- Evidencia: m2-esc-24d.
- Se repite: una vez.
- Estado: abierto

## Casos que están mal planteados

- **ESC-01, ESC-02, ESC-03:** «Parte de 20 (sin claves)»: la máquina tiene las claves reales. Lo que se comprueba no cambia, pero el emparejado con el catálogo sí se produce (ESC-H4). Conviene indicar qué esperar con claves.
- **ESC-02:** pide mirar `scanFolders` en `config.json`, que la prueba no puede leer; hay que mirarlo en pantalla («watching N folders») o por otra vía.
- **ESC-07:** el esperado «No subfolders found…» asume algo que la app no hace (ESC-H1): cuando se arregle, el caso vale tal cual.
- **ESC-13:** supone que `bin\Brassline-Win64.exe` es más grande que `Launcher.exe`; en el banco miden lo mismo (9216), así que no se puede distinguir «por tamaño» de «por nombre».
- **ESC-26:** dice «tandas de 25 cada ~15 s»; lo observado son ~28 s por tanda (el tiempo de las consultas al catálogo de las 25 más el ciclo).
- **ESC-28 y ESC-37:** dicen «Tidewatch», que en esta máquina ya estaba vinculado a un juego de la biblioteca; hay que usar otro nombre o crear el juego.
- **ESC-39 y ESC-44:** piden cerrar con «Quit» (bandeja) y matar la app; el banco solo mata. ESC-44, además, da por hecho que la caché podría quedar a medias: la app no reescribe `scan-cache.json` durante el escaneo largo (se vio el mismo fichero antes y después de matarla), así que el caso solo se cumple trivialmente salvo que se mate justo al escribir.
- **ESC-24:** «sigue sin repetir consultas al catálogo»: el banco no puede ver las consultas del proceso principal; solo se puede ver que la fila no vuelve a «Searching…».
- **ESC-27:** sin un servidor de red real solo se puede usar una compartición de la propia máquina (`\\localhost\…`), que no ejercita de verdad lo que falla en red.
- **ESC-41:** el plazo «≤ 5 min tras los 10 min» depende de la última vez que se miró la carpeta (un «Rescan» a mitad lo reinicia): conviene decirlo.
