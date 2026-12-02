# Hallazgos del capítulo 10 · instalación y primer arranque

Compilación `2.0.0-playtest.14` (commit `63790b45`) · 2026-12-02 · Resultados en `10-instalacion.md` · Máquina `afterplay-playtest` desde `10-banco` (sin Afterplay, sin claves)

Comprobado antes de numerar: ningún `INS-H*` existía en `HALLAZGOS.md` ni en los demás ficheros de hallazgos. El actualizador que falla con «No published versions on GitHub» ya es `H-001` (arreglado y comprobado), y no se repite aquí.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                  |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `INS-H1` | G4       | La entrada de «Aplicaciones instaladas» sale con editor `example.com` y enlaces a `electron-vite.org`.                   |
| `INS-H2` | G4       | En un primer arranque en frío la tarjeta de carga es un cuadrado blanco liso durante ~1,4 s antes de pintar su logotipo. |

| `INS-H3` | G3 | Con la ventana de Afterplay a la vista, el aviso del instalador «Afterplay está activa…» sale detrás de ella y el instalador espera sin fin. |
| `INS-H4` | G4 | Desinstalar deja la entrada de inicio `com.afterplay.app` apuntando a un ejecutable que ya no existe, y 159 MB de `afterplay-updater\installer.exe`. |

## INS-H1 · La entrada de «Aplicaciones instaladas» sale con editor `example.com` y enlaces a `electron-vite.org`

- Tipo y gravedad: Roce · G4
- Caso: `INS-05`, `INS-06`
- Compilación: 2.0.0-playtest.14 (commit 63790b45) · Punto de control: `10-banco` + instalación en silencio · Persona: ninguna
- Pasos:
  1. Instalar `Afterplay-2.0.0-playtest.14-setup.exe` con `/S`.
  2. Leer `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\037a9b0b-7789-5178-8d8b-134c9a46d858`.
  3. Abrir Inicio › Configuración › Aplicaciones › Aplicaciones instaladas.
- Esperado: editor y enlaces de la app (o ninguno); nada de la plantilla del proyecto.
- Ocurre: `Publisher=example.com`, `Comments=An Electron application with React and TypeScript`, y `HelpLink`, `URLInfoAbout`, `URLUpdateInfo` y `Readme` = `https://electron-vite.org`. Windows enseña «Afterplay · 2.0.0-playtest.14 · example.com · 599 MB». También el `FileDescription`/`CompanyName` del ejecutable dice `example.com`.
- Evidencia: `m1-ins-01\estado-estatico.txt`, `m1-ins-06\00-apps.png`
- Se repite: siempre
- Sospecha de causa (leída, no probada): `package.json` trae `"author": "example.com"`, `"description": "An Electron application with React and TypeScript"` y `"homepage": "https://electron-vite.org"`, que electron-builder copia a la ficha del desinstalador y al ejecutable.
- Estado: abierto

## INS-H2 · En un primer arranque en frío la tarjeta de carga es un cuadrado blanco liso antes de pintar su logotipo

- Tipo y gravedad: Roce · G4
- Caso: `INS-07`
- Compilación: 2.0.0-playtest.14 · Punto de control: `10-banco` + instalación en silencio, primer arranque tras restaurar el punto (disco frío)
- Pasos:
  1. Doble clic en el acceso directo del escritorio recién creado.
  2. Miniaturas de pantalla cada 0,3 s.
- Esperado: la tarjeta de carga aparece ya con su fondo oscuro y su logotipo (o no aparece hasta poder pintarse); nunca una ventana en blanco.
- Ocurre: a los 6,95 s de pulsar aparece un cuadrado blanco de 396×348 (el tamaño de la tarjeta) que dura unos 1,4 s; a los 8,4 s se pinta el logotipo y a los 8,7 s sale la ventana principal. En un arranque en caliente (disco ya caliente) la tarjeta nace translúcida y clara y se funde a oscuro en menos de 0,5 s.
- Evidencia: `m1-ins-07\hoja.png`, `m1-ins-07\ventanas.txt`, `m1-ins-19\hoja.png`
- Se repite: el cuadrado blanco opaco, una vez (la única vez que el disco estaba frío); el fundido claro, siempre
- Sospecha de causa: la ventana de la tarjeta se crea con fondo blanco por defecto y se enseña antes de que cargue su página (no mirado el código).
- Estado: abierto

## INS-H3 · El aviso del instalador «Afterplay está activa» sale detrás de la ventana de Afterplay

- Tipo y gravedad: Roce · G3
- Caso: `INS-41`
- Compilación: 2.0.0-playtest.14 instalada; instalador de la `.13` y de la `.14` · Punto de control: `10-banco` + instalaciones
- Pasos:
  1. Con Afterplay abierta y su ventana a la vista, abrir el instalador de otra compilación (doble clic).
  2. Mirar la pantalla.
- Esperado: el aviso «Afterplay está activa. Haz clic en Aceptar para cerrarla…» aparece delante, o la barra de tareas lo marca.
- Ocurre: se ve la ventana de Afterplay y nada más; el aviso y la ventana del instalador están detrás de ella (solo un segundo botón de Afterplay en la barra de tareas). El instalador no avanza hasta que alguien pulsa Aceptar: pasaron 3 min hasta traerlo al frente con la barra de tareas. Con la app escondida en la bandeja, el aviso sí salió delante.
- Evidencia: `m1-ins-40\00-dialogo.png` (no se ve) y `m1-ins-40\03-taskbar.png` (tras traerlo al frente)
- Se repite: 1 de 2 (con la ventana a la vista); con la app escondida salió delante
- Sospecha de causa: el cuadro lo crea el instalador de NSIS sin ser el primer plano; la ventana de Electron, que tiene el foco, lo tapa (no mirado).
- Estado: abierto

## INS-H4 · Desinstalar deja la entrada de inicio con Windows y 159 MB de instalador

- Tipo y gravedad: Fallo · G4
- Caso: `INS-50` (y `INS-49`)
- Compilación: 2.0.0-playtest.14 · Punto de control: `10-banco` + instalaciones
- Pasos:
  1. Settings › General › «Start with Windows» encendido.
  2. Lanzar `Uninstall Afterplay.exe /currentuser`, Aceptar, Aceptar.
  3. Mirar `HKCU\…\CurrentVersion\Run` y `%LOCALAPPDATA%`.
- Esperado: el desinstalador quita la entrada de inicio y lo que la instalación dejó fuera de la carpeta de programas (con la carpeta de datos del usuario aparte).
- Ocurre: `com.afterplay.app = "…\Afterplay.exe" --hidden` sigue en `Run` sin ejecutable; `%LOCALAPPDATA%\afterplay-updater\installer.exe` (159 329 938 bytes, copia del instalador) y `%TEMP%\~nsu.tmp` también quedan. La pregunta del desinstalador («¿Seguro que quieres desinstalar Afterplay?») no dice que los datos se quedan.
- Evidencia: `m1-ins-49\restos.txt`
- Se repite: 1 de 1
- Sospecha de causa: el desinstalador de electron-builder no sabe de la entrada que escribe `app.setLoginItemSettings` ni de la carpeta de caché del actualizador.
- Estado: abierto

## Casos mal especificados

- `INS-43`: espera que «no hay carpeta de descarga del actualizador con contenido en `%LOCALAPPDATA%`». La carpeta `%LOCALAPPDATA%\afterplay-updater\` existe desde la instalación (fecha de la instalación) y contiene `installer.exe`, **idéntico byte a byte** al instalador que se ejecutó (mismo SHA-256): es la copia que el propio instalador deja para las actualizaciones diferenciales, no una descarga del actualizador. Lo que hay que comprobar es que no aparece nada nuevo ni cambia con el tiempo.
- `INS-01`: «menos de 2 min» no tiene en cuenta el primer arranque en frío tras restaurar un punto de control (164 s).
- `INS-32`: los 100×60 y 150×100 px visibles cuentan sobre el **área de trabajo** (sin la barra de tareas), no sobre la pantalla; el caso debería decirlo.
- `INS-25`: en un Windows recién instalado el icono de la bandeja queda en el desbordamiento («Mostrar iconos ocultos») y no a la vista; el caso debería decirlo para que quien lo ejecute lo busque ahí.
