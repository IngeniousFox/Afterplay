# Afterplay 2.0 — la prueba a fondo: hallazgos

Lo que la prueba encuentra: fallos, roces e ideas. El plan está en [`README.md`](README.md); la gravedad se define en su §7.5 y el formato de cada ficha en su §7.6.

Reglas de este fichero:

- Un hallazgo no se borra: se cierra. Su número no se reutiliza.
- Ni títulos de juegos reales ni datos personales (plan §2.3). Un juego real del catálogo se describe por su tipo o por su número de catálogo.
- Las capturas viven fuera de git, en `D:\AfterplayPlaytest\salida\`; aquí va la ruta relativa a esa carpeta.
- Las sospechas de causa se marcan como sospecha hasta que el arreglo las confirme.

## Resumen

| | Abiertos | En arreglo | Cerrados |
| --- | --- | --- | --- |
| G1 | 1 | 0 | 0 |
| G2 | 0 | 0 | 0 |
| G3 | 1 | 0 | 0 |
| G4 | 1 | 0 | 0 |
| Ideas | 0 | — | 0 |

## Índice

| Hallazgo | Tipo | G | Zona | Título | Estado |
| --- | --- | --- | --- | --- | --- |
| H-002 | Fallo | G1 | Seguimiento | Un juego lanzado con ruta relativa o con barras normales no se detecta: su tiempo no se apunta | Abierto |
| H-003 | Roce | G3 | Seguimiento, alta | Vincular el lanzador en vez del juego deja el juego sin medir, y la app no avisa | Abierto |
| H-001 | Fallo | G4 | Actualizador | Un fallo al buscar actualizaciones deja una promesa rechazada sin recoger | Abierto |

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
- Estado: abierto


### H-002 · Un juego lanzado con ruta relativa o con barras normales no se detecta

- Tipo y gravedad: Fallo · G1 (tiempo jugado que no se cuenta)
- Caso: SEG-38 y SEG-39
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Un juego de la biblioteca vinculado a `C:JuegosLantern HollowLanternHollow.exe`, con Afterplay abierta.
  2. En `cmd.exe`, desde esa carpeta: `.LanternHollow.exe`. Dejarlo 25 s y cerrarlo.
  3. Lo mismo lanzándolo como `"C:/Juegos/Lantern Hollow/LanternHollow.exe"`.
- Esperado: una sesión de unos 25 s en cada caso.
- Ocurre: ninguna sesión. El mismo ejecutable lanzado con su ruta completa y barras invertidas se detecta siempre (SEG-01, SEG-37).
- Evidencia: `2026-12-01/seg-patrones/` (`diario-3.json`, `sesiones.json`, `juegos.log`)
- Se repite: una vez cada variante; el mecanismo es determinista
- Sospecha de causa: `src/main/watcher/watcher.ts`, en `scan`, compara la ruta vigilada con la **línea de órdenes** del proceso, no con la ruta de su ejecutable. Si la línea no contiene esa ruta tal cual, el proceso se descarta y ni se mira si el fichero está en uso. `find-process` ya devuelve también la ruta del ejecutable.
- A quién le pasa: a cualquier juego cuyo lanzador lo arranque con una ruta relativa a su carpeta, que es habitual. Los juegos del banco no lo imitan todavía a través de un lanzador; conviene añadir ese patrón para ver el caso real.
- Estado: abierto

### H-003 · Vincular el lanzador en vez del juego deja el juego sin medir, y la app no avisa

- Tipo y gravedad: Roce · G3
- Caso: SEG-16
- Compilación: 2.0.0-playtest.1 (commit 6ba59bf) · Punto de control: 30-con-claves más 16 juegos · Persona: P0
- Pasos:
  1. Añadir un juego y poner en «Executable path» el lanzador (`C:JuegosBrasslineLauncher.exe`), que abre el juego de verdad en otra carpeta y se cierra.
  2. Lanzarlo y jugar 40 s al juego de dentro.
- Esperado: que esos 40 s cuenten para el juego, o que la app avise al vincular o después de que el ejecutable vinculado vive unos segundos y deja otro proceso en su lugar.
- Ocurre: una vez se apuntó una sesión de 5 s (lo que vivió el lanzador) y otra vez ninguna. Nada en la interfaz dice que algo va mal.
- Evidencia: `2026-12-01/seg-patrones/` (`diario-1.json` y `diario-3.json`)
- Se repite: 2 de 2
- Nota: es lo primero que haría alguien que no sabe cuál es el ejecutable de verdad. «Find in my game folders» quizá lo resuelve; está por probar (§13).
- Estado: abierto
