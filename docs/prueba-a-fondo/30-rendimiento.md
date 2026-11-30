[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §30. Rendimiento (`REN`)

### §30.1 Análisis

Afterplay es una app de bandeja que vive días abierta y mira los procesos cada 5 segundos. Lo que importa medir es, por este orden: que **no gaste nada cuando no se mira**, que **arranque rápido**, y que **no se arrastre con años de datos**.

Los umbrales de esta sección no son requisitos del dueño: son **niveles de alerta** puestos para esta prueba. Pasarlos es un roce (G4) que se le enseña con la medida; multiplicarlos por tres es un fallo (G3).

Todas las medidas se toman en la máquina de §4.2 (4 núcleos, 8 GB), tres veces, y se apunta la mediana. La máquina virtual es más lenta que el PC del dueño, así que las cifras sirven para comparar entre compilaciones y entre personas (P1 frente a P2), no como valor absoluto.

### §30.2 Riesgos

- El sondeo de procesos con 420 juegos vigilados: cada ciclo lee los objetivos de la base y lista los procesos del sistema (VERIFICADO: `poll()` y `scan()` en `watcher.ts`). Si un ciclo tarda más de 5 s, el siguiente se salta.
- Listas largas con imágenes: Games con cientos de portadas, Sessions con miles de filas.
- Stats se calcula en el proceso principal sobre todo el historial.
- La caché de imágenes en disco crece con cada juego visto.
- Fugas: una ventana que se abre y se cierra a la bandeja durante días.

### §30.3 Casos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `REN-01` | 2 | M | `40·P1` | Arranque en frío tras reiniciar Windows: del doble clic a ventana con contenido. | ≤ 4 s. Sin pantalla en blanco: se ve la de carga. | Captura cada 250 ms desde el anfitrión |
| `REN-02` | 2 | M | `50·P2` | Lo mismo con la veterana. | ≤ 6 s y no más del doble que REN-01. | Igual |
| `REN-03` | 2 | M | `50·P2` | Arranque en caliente (segunda vez). | ≤ 3 s. | Igual |
| `REN-04` | 1 | A | `50·P2` | App en la bandeja, sin juegos en marcha, 30 minutos. Mido CPU cada 5 s. | Media de CPU de todos los procesos de Afterplay ≤ 1 % de un núcleo; ningún pico sostenido. | Contadores de proceso |
| `REN-05` | 1 | A | `50·P2` | Lo mismo con un juego falso en marcha. | Media ≤ 2 %. | Contadores |
| `REN-06` | 1 | A | `50·P2` | Duración de cada ciclo de sondeo con 420 juegos vigilados. | Siempre muy por debajo de 5 s; ningún ciclo saltado. | Registro de la app; diferencia entre el inicio real del juego falso y el de la sesión |
| `REN-07` | 2 | A | `50·P2` | Memoria al arrancar, tras 1 h en la bandeja y tras 8 h (con viaje de reloj no vale: tiempo real, de noche). | No crece más de un 20 % entre 1 h y 8 h. | Contadores |
| `REN-08` | 2 | Z | `50·P2` | Voy 200 veces de Home a Games, a un juego, a Stats y vuelta. | La memoria de la ventana se estabiliza; la última vuelta tarda lo mismo que la primera. | Contadores y tiempos del conductor |
| `REN-09` | 2 | Z | `50·P2` | Tiempo de cada pantalla: de pulsar en la navegación a contenido pintado. | ≤ 300 ms en Home, Games, Plan, Sessions y Settings; ≤ 1 s en Stats; siempre con algo que diga que está cargando si pasa de 300 ms. | Conductor |
| `REN-10` | 2 | Z | `50·P2` | Bajo Games entera con la rueda, deprisa. | Sin huecos en blanco de más de 200 ms; las portadas llegan sin mover las filas. | Capturas seguidas |
| `REN-11` | 2 | Z | `50·P2` | Lo mismo en Sessions (6000 sesiones). | Igual; se puede llegar a la sesión más antigua. | Capturas |
| `REN-12` | 1 | Z | `50·P2` | Ctrl K y escribo deprisa el nombre de un juego. | Cada letra pinta resultados en ≤ 100 ms; no se pierde ninguna pulsación. | Conductor |
| `REN-13` | 2 | Z | `50·P2` | Filtro y ordeno Games por cada criterio. | ≤ 200 ms cada cambio. | Conductor |
| `REN-14` | 2 | A | `50·P2` | Tamaño en disco: base, caché de imágenes, registros, copias. | Se apunta cada uno. La caché y los registros tienen techo o limpieza (si no, hallazgo). | Disco |
| `REN-15` | 2 | Z | `50·P2` | Abro la página del juego con 900 sesiones. | ≤ 1 s; su lista de sesiones se puede recorrer. | Conductor |
| `REN-16` | 3 | Z | `50·P2` | Redimensiono la ventana arrastrando durante 10 s en Stats. | No se congela; las gráficas se recolocan sin parpadeo fuerte. | Capturas |
| `REN-17` | 2 | A | `50·P2` | Cierro con «Quit». | El proceso termina en ≤ 5 s y no deja procesos hijos. | Procesos |
| `REN-18` | 2 | A | `40·P1` | Tamaño del instalador y de la app instalada. | Se apunta; se compara entre compilaciones (una subida de más del 10 % se explica). | Disco |
