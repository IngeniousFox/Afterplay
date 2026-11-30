[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §31. Transversales (`TRA`)

### §31.1 Análisis

Lo que no pertenece a una pantalla sino a todas: el teclado, lo que oye un lector de pantalla, los tamaños de ventana, los textos y la coherencia entre pantallas.

La mayor parte se comprueba con **barridos**: un guion del conductor que recorre todas las rutas de la app (con P1 y con P3) y, en cada una, recoge de forma automática lo que se lista abajo. Un barrido no decide: produce una lista de candidatos que después se mira una por una.

### §31.2 Los barridos

| Barrido | Qué recoge en cada pantalla | Qué se busca |
| --- | --- | --- |
| **Textos** | Todo el texto visible. | Duraciones que no sigan `2h 30m` / `45m` / `12h`; plurales rotos («1 sessions»); la misma cosa con dos palabras; español colándose en la interfaz; erratas; fechas en formatos distintos; números con el separador equivocado. |
| **Cortes** | Elementos de texto cuyo contenido no cabe en su caja. | Texto informativo truncado (§2.5). |
| **Tooltips** | Atributos `title`. | No debe haber ninguno. |
| **Solo con ratón** | Controles invisibles hasta pasar el ratón; controles que no reciben foco con el tabulador. | Acciones escondidas (§2.5). |
| **Nombres** | Botones, enlaces y campos sin nombre accesible; imágenes informativas sin texto alternativo. | Lo que un lector de pantalla no puede decir. |
| **Contraste** | Color de cada texto frente a su fondo. | Texto por debajo de 4,5:1 (3:1 si es grande). |
| **Consola** | Errores y avisos. | Cualquier error. |
| **Red** | Peticiones que salen de la ventana. | Peticiones a sitios inesperados; peticiones repetidas; imágenes que fallan. |
| **Movimiento** | Animaciones activas con «reducir movimiento» encendido en Windows. | Cualquier animación que no sea un fundido breve. |

### §31.3 Riesgos

- La app es densa en cifras y la regla de un solo formato de duración es reciente: es probable que queden restos (ya se conoce uno, `0h 38m` en el diálogo de asignar sesión).
- El rediseño cambió nombres («una palabra por cosa»): pueden quedar pantallas con el nombre viejo.
- El idioma de la interfaz es inglés y el sistema del dueño está en español: fechas, primer día de la semana y separadores decimales pueden salir mezclados.
- Los diálogos y la paleta atrapan el foco; al cerrarlos tiene que volver a donde estaba.

### §31.4 Casos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TRA-01` | 1 | Z | `40·P1` | Barrido completo con P1. | Informe con candidatos por pantalla. Cada candidato confirmado es un hallazgo. | Salida del conductor |
| `TRA-02` | 1 | Z | `50·P3` | Barrido completo con P3 (títulos larguísimos, cifras enormes, vacíos). | Igual. Aquí salen los cortes y los desbordes. | Salida del conductor |
| `TRA-03` | 1 | Z | `40·P1` | Sin ratón: recorro cada pantalla solo con Tab, Mayús Tab, flechas, Enter, Espacio y Esc. | Se llega a todos los controles, en un orden que sigue la lectura; el foco se ve siempre; ninguna trampa. | Capturas con el foco |
| `TRA-04` | 1 | Z | `40·P1` | Sin ratón: añado un juego, lo planeo, cambio su estado, escribo una nota y borro algo. | Las cinco tareas se completan. | Conductor |
| `TRA-05` | 2 | Z | `40·P1` | Abro y cierro con Esc cada diálogo, menú y la paleta. | El foco vuelve al control que lo abrió. | Conductor |
| `TRA-06` | 2 | Z | `40·P1` | Listo todos los atajos de teclado que la app anuncia y los pruebo desde cada pantalla y con un campo de texto enfocado. | Cada uno hace lo que dice; ninguno se dispara mientras se escribe en un campo; ninguno choca con uno del sistema. | Conductor |
| `TRA-07` | 2 | M | `40·P1` | Ventana a 1280×720, 1366×768, 1920×1080, 2560×1440 y 3440×1440. | Ninguna pantalla necesita barra horizontal, nada se pisa, nada informativo se corta. | Capturas de cada pantalla a cada tamaño |
| `TRA-08` | 2 | M | `40·P1` | Reduzco la ventana al mínimo que deja. | Hay un mínimo, y a ese tamaño todas las pantallas se pueden usar. | Capturas |
| `TRA-09` | 2 | M | `40·P1` | Media pantalla (Win + flecha) a 1920×1080. | Usable. | Capturas |
| `TRA-10` | 2 | M | `40·P1` | Escalado de Windows al 125 %, 150 % y 200 %. | Texto nítido, nada cortado, la ventana cabe en la pantalla. | Capturas |
| `TRA-11` | 2 | M | `40·P1` | Maximizo, restauro, cierro y vuelvo a abrir. | Recuerda tamaño y posición; nunca aparece fuera de la pantalla. | Capturas |
| `TRA-12` | 2 | M | `40·P1` | Cambio la resolución de la máquina a una menor con la app abierta y cerrada. | La ventana se recoloca dentro de la pantalla. | Capturas |
| `TRA-13` | 1 | Z | `50·P3` | La misma cifra en todos los sitios donde sale: horas de un juego (Games, su página, Sessions, Stats, Home, Talk), su estado, su número de sesiones. | Idénticas en todos. | Lectura cruzada del conductor y copia de la base |
| `TRA-14` | 2 | M | `40·P1` | Windows en inglés de Estados Unidos (región, formato de fecha, semana que empieza en domingo, reloj de 12 h). | La app es coherente consigo misma: o sigue al sistema en todo o en nada. Se apunta qué hace. | Capturas en las dos regiones |
| `TRA-15` | 1 | M | `40·P1` | Cambio la zona horaria de la máquina (Madrid → Tokio) con sesiones ya registradas. | Cada sesión conserva su instante; lo que cambie de día se apunta y se decide si es correcto. | Capturas y copia de la base |
| `TRA-16` | 2 | M | `40·P1` | «Reducir movimiento» encendido en Windows. | Sin deslizamientos ni rebotes; todo sigue siendo usable. | Barrido de movimiento |
| `TRA-17` | 2 | M | `40·P1` | Arranco la app y navego mirando si hay destellos claros. | Ninguno: ni al arrancar, ni al cambiar de pantalla, ni al abrir un diálogo. | Capturas cada 100 ms |
| `TRA-18` | 2 | Z | `40·P1` | Voy a un juego desde la mitad de Games y vuelvo atrás. | Vuelvo al mismo punto de la lista, con los mismos filtros. Igual en Plan, Sessions y Stats. | Conductor |
| `TRA-19` | 2 | Z | `40·P1` | Provoco cada error que sepa provocar (sin red, clave mala, fichero que no está). | Cada mensaje dice qué pasó y qué hacer, sin jerga y sin disculpas. | Capturas |
| `TRA-20` | 3 | Z | `30·P0` | Todas las pantallas vacías. | Cada una dice qué es y ofrece el primer paso con un botón. | Capturas |
| `TRA-21` | 2 | Z | `40·P1` | Todos los enlaces que salen de la app. | Abren en el navegador del sistema; solo `http` y `https`; ninguno navega dentro de la ventana de la app. | Conductor y procesos |
| `TRA-22` | 3 | Z | `40·P1` | Copiar y pegar en todos los campos; seleccionar texto en las pantallas de lectura. | Funciona donde tiene sentido. | Conductor |
| `TRA-23` | 2 | Z | `40·P1` | Hago doble clic deprisa en cada botón que crea o borra algo. | Ocurre una vez. | Copia de la base |
| `TRA-24` | 2 | Z | `40·P1` | Con un diálogo de edición a medio rellenar, cambio de pantalla, pulso Esc o cierro la ventana. | No se pierde lo escrito sin avisar, o se pierde siempre igual y está claro. | Conductor |
| `TRA-25` | 3 | M | `40·P1` | Zoom de la ventana (Ctrl + y Ctrl −), si la app lo permite. | O no hace nada, o escala sin romper y se puede volver. | Capturas |
