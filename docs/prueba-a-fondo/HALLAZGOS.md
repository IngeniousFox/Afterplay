# Afterplay 2.0 — la prueba a fondo: hallazgos

Lo que la prueba encuentra: fallos, roces e ideas. El plan está en [`README.md`](README.md); la gravedad se define en su §7.5 y el formato de cada ficha en su §7.6.

Reglas de este fichero:

- Un hallazgo no se borra: se cierra. Su número no se reutiliza.
- Ni títulos de juegos reales ni datos personales (plan §2.3). Un juego real del catálogo se describe por su tipo o por su número de catálogo.
- Las capturas viven fuera de git, en `D:\AfterplayPlaytest\salida\`; aquí va la ruta relativa a esa carpeta.
- Las sospechas de causa se marcan como sospecha hasta que el arreglo las confirme.

## Resumen

|       | Abiertos | En arreglo | Cerrados |
| ----- | -------- | ---------- | -------- |
| G1    | 4        | 0          | 0        |
| G2    | 0        | 0          | 0        |
| G3    | 4        | 0          | 0        |
| G4    | 2        | 0          | 0        |
| Ideas | 0        | —          | 0        |

## Índice

| Hallazgo | Tipo   | G   | Zona              | Título                                                                                              | Estado  |
| -------- | ------ | --- | ----------------- | --------------------------------------------------------------------------------------------------- | ------- |
| H-002    | Fallo  | G1  | Seguimiento       | Un juego lanzado con ruta relativa o con barras normales no se detecta: su tiempo no se apunta      | Abierto |
| H-003    | Roce   | G3  | Seguimiento, alta | Vincular el lanzador en vez del juego deja el juego sin medir, y la app no avisa                    | Abierto |
| H-009    | Fallo  | G1  | Seguimiento       | Un salto del reloj hacia delante entra entero en la sesión en curso: 2 h inventadas                 | Abierto |
| H-010    | Fallo  | G1  | Seguimiento       | Con el reloj hacia atrás la sesión no se cierra, el registro dice que sí, y el barrido no la recoge | Abierto |
| H-006    | Fallo  | G1  | Seguimiento       | Stop y Play otra vez con el juego abierto: la sesión nueva se cierra con 0 s y no se mide nada      | Abierto |
| H-004    | Fallo  | G3  | Seguimiento       | Otro programa con el mismo nombre y la ruta del juego entre sus argumentos cuenta como el juego     | Abierto |
| H-005    | Fallo  | G3  | Seguimiento       | Con muchos procesos del mismo nombre, el inicio de la sesión llega tarde                            | Abierto |
| H-008    | Mejora | G3  | Seguimiento       | Lo jugado antes de abrir Afterplay no cuenta                                                        | Abierto |
| H-007    | Roce   | G4  | Seguimiento       | Dos clics seguidos en Play arrancan y paran la sesión                                               | Abierto |
| H-001    | Fallo  | G4  | Actualizador      | Un fallo al buscar actualizaciones deja una promesa rechazada sin recoger                           | Abierto |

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto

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
- Estado: abierto
