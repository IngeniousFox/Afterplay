[← El plan](../README.md) · [Capítulo 20](../20-sessions.md) · [Resultados de este capítulo](20-sessions.md)

## Hallazgos del capítulo 20 · Sessions (`SES`)

Ids provisionales (`SES-Hn`); los definitivos los pone quien los pase a `HALLAZGOS.md`. Compilación 2.0.0-playtest.8, máquina `afterplay-playtest`, 2026-12-01. Las evidencias están en `D:\AfterplayPlaytest\salida\2026-12-01\ses-*`. Los juegos se describen por su ejecutable del banco.

### Resumen por gravedad

| Gravedad                 | Cuántos | Hallazgos                                                                                                                                                                                   |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1 (pierde o cuenta mal) | 0       | —                                                                                                                                                                                           |
| G2 (función sin rodeo)   | 0       | —                                                                                                                                                                                           |
| G3 (rodeo o confunde)    | 5       | SES-H1 (números sobre el Diary), SES-H12 (horas a mano sin huella), SES-H16 (marcador y Diary cuentan distinto), SES-H17 (sesión viva fuera de la semana), SES-H18 (pantalla que no avanza) |
| G4 (roce o pulido)       | 15      | SES-H2, SES-H3, SES-H4, SES-H5, SES-H6, SES-H7, SES-H8, SES-H9, SES-H10, SES-H11, SES-H13, SES-H14, SES-H15, SES-H19, SES-H20                                                               |
| I (idea)                 | 1       | SES-H21                                                                                                                                                                                     |

Total: 21 (5 G3, 15 G4, 1 idea).

Visto de paso, sin caso propio: con sesiones fechadas en el futuro (las 3 del 2 de diciembre que dejaron pruebas de reloj anteriores) el Diary las lista, el edificio no les pinta piso y el marcador no las cuenta (Diary «165 sessions» frente a marcador «162»). Son datos ya conocidos de la máquina; lo apunto como parte de SES-H16.

---

### SES-H1 · A 1500 px y menos, la banda «Your numbers» se pinta encima de las filas del Diary

- Tipo y gravedad: Fallo · G3
- Caso: SES-09 y SES-10
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno (máquina en marcha) · Persona: estado de partida (un día, 165 sesiones)
- Pasos:
  1. Con Afterplay en `#/sessions`, mover la ventana a 1500×1040 (`win.ps1 move 0 0 1500 1040`).
  2. Bajar con el desplazamiento de la página hasta la banda de abajo («Most played», «When you play», «How long you sit», «What the lights say»).
  3. Repetir a 1200×1040.
- Esperado: el edificio y el Diary arriba, y los números en una banda debajo, sin tapar nada (SES-09).
- Ocurre: el Diary es una columna más alta que el edificio y se queda con su propio desplazamiento; la banda de números empieza justo debajo del edificio y se pinta encima de las filas del Diary. «When you play» tapa una fila, «How long you sit» y «What the lights say» quedan encima de otra y no se leen. A 1920 px no pasa.
- Evidencia: `ses-08/m700.png`, `ses-08/n1500.png`, `ses-08/w1200.png`
- Se repite: siempre (a 1484 y a 1184 px de ancho útil)
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H2 · El cartel «Finished <título>» del piso se sale del edificio y tapa luces

- Tipo y gravedad: Fallo · G4
- Caso: SES-10 (visto también en SES-31)
- Compilación: 2.0.0-playtest.8 · Persona: estado de partida
- Pasos:
  1. Dar a un juego terminado ese día un título de 147 caracteres (Edit, «Title»).
  2. Abrir Sessions a 1920 px y a 1184 px.
- Esperado: texto informativo sin cortar; el cartel baja de línea o se recoloca (§2.5).
- Ocurre: el cartel del piso es de una sola línea y mide más que el edificio: se sale por la izquierda de la ventana y solo se lee el final del título («…rned Back Home Again»). Además cualquier cartel «Finished» se pinta encima del piso y tapa sus luces (la luz con nota de SES-31 no se pudo ver) y, al ser el objetivo del puntero, impide pulsar el piso en esa zona con un clic de Playwright.
- Evidencia: `ses-08/w1200top.png`, `ses-20/now.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H3 · La cornisa del mes ignora el juego elegido y enseña el total de todos

- Tipo y gravedad: Fallo · G4
- Caso: visto de paso durante SES-03 y SES-45
- Compilación: 2.0.0-playtest.8 · Persona: estado de partida
- Pasos:
  1. Elegir el juego vinculado a un ejecutable que solo tenga 2 minutos medidos (por ejemplo en `?game=<id>`).
  2. Mirar la cornisa «December» y el total del piso.
- Esperado: la cornisa suma lo mismo que el piso de abajo cuando hay un juego elegido (marcador y piso dicen «2m»).
- Ocurre: la cornisa dice «12h 25m across 1 day» (todos los juegos) mientras el piso y el marcador dicen «2m». Con Lantern Hollow elegido: cornisa 12h 25m, piso y marcador 11h 30m.
- Evidencia: `ses-44/game.png`
- Se repite: siempre
- Sospecha de causa: `Sessions.tsx`, `monthDetail`, usa `month.seconds`, que no se filtra por juego, mientras `floorRow` sí calcula `own` por juego (leído, sin ejecutar con depurador).
- Estado: abierto

### SES-H4 · Mientras carga, la calle dice «The street is quiet. Nothing has been timed yet.»

- Tipo y gravedad: Fallo · G4
- Caso: SES-06
- Compilación: 2.0.0-playtest.8 · Persona: estado de partida
- Pasos: `page.reload()` en `#/sessions` y leer el texto cada 60 ms.
- Esperado: no afirmar que no hay nada mientras se carga.
- Ocurre: entre 453 y 580 ms después de la recarga coexisten «Turning the lights on», «Loading your diary…» y «The street is quiet. Nothing has been timed yet.» con 165 sesiones en la base.
- Evidencia: `ses-06/`
- Se repite: siempre (una recarga)
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H5 · Esc en una luz con el foco hace falta pulsarlo dos veces para volver al piso

- Tipo y gravedad: Roce · G4
- Caso: SES-24
- Compilación: 2.0.0-playtest.8
- Pasos: foco en el piso, → (entra en la primera luz y sale su tooltip), Esc, y otra vez Esc.
- Esperado: Esc devuelve el foco al piso (así lo dice el comentario de `onTowerKeyDown`).
- Ocurre: la primera Esc solo cierra el tooltip y el foco sigue en la luz; la segunda sí vuelve al piso. ↑ y Enter van a la primera.
- Evidencia: `ses-20/`
- Se repite: siempre (3 de 3)
- Sospecha de causa: el tooltip consume la primera Esc; no verificado en el código.
- Estado: abierto

### SES-H6 · Un dispositivo, un juego o un día inexistentes en la URL se aceptan en silencio

- Tipo y gravedad: Fallo · G4
- Caso: SES-52, SES-53 y SES-57
- Compilación: 2.0.0-playtest.8
- Pasos: abrir `#/sessions?device=<inexistente>`, `#/sessions?game=00000000-…` y `#/sessions?day=2026-02-31`.
- Esperado: ignorar el id o decir que no existe; una fecha imposible no se convierte en otra.
- Ocurre: el chip dice «All devices» pero el edificio sale vacío («No lights yet», «The street is quiet…»); el de juego dice «All games» con la línea «Only A game’s lights are on.» y marcadores a 0 con «No sessions in this view.»; la fecha 31 de febrero se elige como «Tue, Mar 3» sin aviso. (El caso del juego se reprodujo con un id inventado porque no se podían borrar juegos.)
- Evidencia: `ses-52/dev.png`, `ses-52/game.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H7 · Ctrl K dentro de Sessions pierde el periodo y el día, y la acción «All games» no se encuentra tecleando

- Tipo y gravedad: Fallo · G4
- Caso: SES-61 y SES-62
- Compilación: 2.0.0-playtest.8
- Pasos:
  1. En `#/sessions?period=week&day=2026-12-01`, Ctrl K, «twin», Enter.
  2. En `#/sessions?period=week&game=<id>`, Ctrl K, Enter sobre «All games».
  3. En esa misma pantalla, Ctrl K y teclear «all games» o «clear».
- Esperado: cambiar solo el juego (o solo quitarlo).
- Ocurre: el paso 1 deja `?game=<id>` (sin `period` ni `day`); el paso 2 deja `#/sessions`. En el paso 3 la acción no aparece: solo sale «Ask your library: “…”», que llama a la IA. «All games» solo sale con la paleta vacía.
- Evidencia: `ses-61/`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H8 · Tres formatos de fecha en la misma pantalla

- Tipo y gravedad: Fallo · G4
- Caso: SES-81
- Compilación: 2.0.0-playtest.8
- Pasos: elegir un piso y abrir «Delete session» en una de sus filas.
- Esperado: un solo formato («17 Apr 2024» según §2.5, o el del Diary).
- Ocurre: chip «Tue, Dec 1» (y su aria), diálogo «Dec 1, 2026 · 3m» y Diary «Tuesday 1 December».
- Evidencia: `ses-93/dlgA.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H9 · «Delete session» deshabilitado en la fila viva no explica por qué

- Tipo y gravedad: Roce · G4
- Caso: SES-97
- Compilación: 2.0.0-playtest.8
- Pasos: con un juego en marcha, pasar el ratón por el icono de borrar de su fila.
- Esperado: tooltip «A session in progress cannot be deleted».
- Ocurre: el botón está `disabled`, se pone rojizo y no sale ningún texto.
- Evidencia: `ses-118/deltip.png`
- Se repite: siempre
- Sospecha de causa: un botón `disabled` no recibe el ratón y el tooltip cuelga de él; no verificado en el código.
- Estado: abierto

### SES-H10 · Escape en la nota del aviso de cierre pierde lo escrito

- Tipo y gravedad: Fallo · G4
- Caso: SES-123
- Compilación: 2.0.0-playtest.8
- Pasos: cerrar una sesión, en el aviso «Add note», escribir «lost draft esc» y pulsar Escape.
- Esperado: guardar o avisar.
- Ocurre: el aviso entero se cierra y la nota no se guarda (0 filas con ese texto).
- Evidencia: `ses-123/after.png`
- Se repite: una vez
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H11 · Con «reducir movimiento» la barra de cuenta atrás del aviso sigue corriendo

- Tipo y gravedad: Roce · G4
- Caso: SES-125
- Compilación: 2.0.0-playtest.8
- Pasos: emular `prefers-reduced-motion: reduce` por el conductor y cerrar un juego.
- Esperado: sin movimiento o con una alternativa estática (§2.5).
- Ocurre: el aviso entra con un `fade-in` de 160 ms, pero la animación `afterplay-burn` de 15 s sigue.
- Evidencia: `ses-125/toast.png`
- Se repite: una vez
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H12 · Las horas apuntadas a mano en Edit no dejan huella en Sessions y la pantalla no dice dónde se apuntan

- Tipo y gravedad: Fallo · G3
- Caso: SES-129, SES-32, SES-126 (y SES-33, 34 y 74 bloqueados por esto)
- Compilación: 2.0.0-playtest.8 · Persona: estado de partida
- Pasos:
  1. En la ficha del juego vinculado a Saltmarsh, Edit, «Add manual playthrough», «Hours played · outside the app» = 5, «Finished / left» = 10 Nov 2026 (precisión día), Save changes.
  2. Repetir con 2 h y fin el 1 de diciembre.
  3. Abrir Sessions.
- Esperado: una marca rayada «written down by hand» en el piso del día 10 que suma en su total (SES-129), y que Sessions indique dónde se apuntan estas horas (SES-126).
- Ocurre: en el piso del 10 de noviembre solo está el cartel «Finished …»; no hay marca rayada, ni suma, ni «written down by hand». Las horas no son filas de `sessions`: la base solo tiene `manualHours` en el playthrough y un evento `completed` con precisión de día. Lo único que ve Sessions es la frase de la calle, que sube de «3h 30m across 2 games» a «10h 30m across 3 games» y sigue diciendo «Before it», aunque 2 h están fechadas el mismo 1 de diciembre y 5 h el 10 de noviembre (después del primer piso medido del momento). En Sessions no hay ningún enlace ni texto que lleve a Edit para apuntar horas. Con esta ruta nunca habrá marcas con precisión de mes o año (las notas «Also in March…», SES-33 a 35 y 74 solo pueden salir de una importación de la 1.x).
- Evidencia: `ses-129/hand.png`, `ses-129/sessions.png`
- Se repite: siempre
- Sospecha de causa: `Sessions.tsx` (`handWritten`) calcula lo escrito a mano como horas totales del juego menos las medidas, sin fecha, y `towerLights.ts` solo pinta marcas de filas de `sessions` con `isManual` (`legacy_manual`) (leído).
- Estado: abierto

### SES-H13 · Vaciar una nota la borra sin confirmación ni «Undo»

- Tipo y gravedad: Roce · G4
- Caso: SES-88
- Compilación: 2.0.0-playtest.8
- Pasos: «Edit note» en una sesión con nota, borrar todo el texto y Enter.
- Esperado: poder deshacerlo.
- Ocurre: la nota queda en null, sin aviso y sin «Undo».
- Evidencia: `ses-87/cleared.png`
- Se repite: siempre
- Sospecha de causa: no aplica.
- Estado: abierto

### SES-H14 · «Most played» con el juego elegido más allá del límite pierde «Show fewer»

- Tipo y gravedad: Fallo · G4
- Caso: SES-104
- Compilación: 2.0.0-playtest.8
- Pasos: a 1904 px elegir el juego que ocupa el puesto 12 de «Most played» (`?game=<id>`).
- Esperado: poder plegar igual a 9 filas.
- Ocurre: salen las 16 filas y no hay «Show fewer» ni «And N more games».
- Evidencia: `ses-44/game.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H15 · «How long you sit» enseña «average 0m» y «median 0m» cuando no hay sentadas de 5 minutos

- Tipo y gravedad: Fallo · G4
- Caso: SES-108
- Compilación: 2.0.0-playtest.8
- Pasos: elegir un juego cuyas 4 sesiones duran menos de 5 min y leer «How long you sit».
- Esperado: no enseñar el bloque o decir que no hay sentadas largas.
- Ocurre: «average 0m», «median 0m» y el histograma cuenta 4 en `<30m` (el histograma sí cuenta las sesiones cortas, la media no).
- Evidencia: `ses-44/game.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H16 · El marcador y el Diary cuentan distinto las sesiones de 00:00 a 06:00 del primer día de un periodo

- Tipo y gravedad: Fallo · G3
- Caso: SES-134 y SES-135 (relacionado con SES-79, no ejecutado)
- Compilación: 2.0.0-playtest.8 · Persona: reloj movido
- Pasos:
  1. Con el reloj al 1 de noviembre de 2026 a las 02:58, lanzar Lantern Hollow con `exitAfter=150` (sesión 02:59 a 03:01).
  2. Abrir `#/sessions?period=month`.
  3. Repetir el 1 de enero de 2026 a las 01:58 con `period=year`.
- Esperado: un único criterio para marcador, edificio y Diary.
- Ocurre: el edificio la pone en el piso del 31 de octubre (regla de las 06:00). Con Month (noviembre) el marcador da «Played 0m, Sessions 0, Days lit 0», y el Diary, que filtra por medianoche, la lista bajo «Saturday 31 October» dentro del periodo. Igual con Year: la sesión del 1 de enero de 2026 sale en el Diary y el marcador de 2026 la deja fuera. Como parte del mismo problema, las 3 sesiones fechadas el 2 de diciembre (el futuro) salen en el Diary («165 sessions») y no en el marcador («162»).
- Evidencia: `ses-134/a.png`, `ses-135/a.png`
- Se repite: siempre
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H17 · Una sesión en marcha que empezó antes de la medianoche del domingo no cuenta en «Week» de la semana nueva y desaparece del Diary

- Tipo y gravedad: Fallo · G3
- Caso: SES-133
- Compilación: 2.0.0-playtest.8 · Persona: reloj movido
- Pasos:
  1. Reloj al domingo 29 de noviembre a las 23:56 (esperar 70 s), `?period=week`, lanzar Lantern Hollow sin `exitAfter` a las 23:57:51 y dejarlo abierto.
  2. Observar la pantalla cada 8 s hasta pasadas las 00:01.
- Esperado: que la partida en curso cuente en la semana que se enseña.
- Ocurre: a las 00:00:34 el periodo pasa a «30 November to 6 December» con «Played 0m», «Sessions 0», «Days lit 0», el piso del domingo atenuado (opacidad 0,45) y ya no hay ninguna fila viva (`[data-session][data-live]` = 0) en el Diary, con el juego en marcha. El piso de «hoy» sigue siendo el del domingo hasta las 06:00.
- Evidencia: `ses-132/mid2.png`
- Se repite: 2 de 2
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H18 · Sin sesión viva, la pantalla no avanza ni a las 06:00 ni a medianoche

- Tipo y gravedad: Fallo · G3
- Caso: SES-131 y SES-132
- Compilación: 2.0.0-playtest.8 · Persona: reloj movido
- Pasos:
  1. Reloj al 28 de octubre a las 05:56:40 (esperar 70 s), abrir Sessions sin ningún juego en marcha y esperar hasta las 06:03.
  2. Reloj al domingo 29 de noviembre a las 23:57 con `?period=week`, esperar hasta pasada la medianoche.
- Esperado: a las 06:00 aparece el piso de hoy; a medianoche el periodo cambia a la semana nueva.
- Ocurre: a las 06:02:37 la primera fila del edificio sigue siendo el 27 de octubre; al salir de Sessions y volver sale el 28. En el segundo caso, a las 00:01:02 sigue «23 to 29 November», «Played 12m». Con una sesión viva sí avanza (cada 30 s).
- Evidencia: `ses-131/`, `ses-132/nolive2.png`
- Se repite: 3 de 3
- Sospecha de causa: `Sessions.tsx`, `useNow(hasLive, 30_000)`: el reloj solo corre con sesión viva (leído).
- Estado: abierto

### SES-H19 · En el cambio de hora de otoño el tooltip dice «02:58 to 02:02, 3m»

- Tipo y gravedad: Roce · G4
- Caso: SES-140 (y SES-139)
- Compilación: 2.0.0-playtest.8 · Persona: reloj movido
- Pasos: reloj al 25 de octubre de 2026 a las 02:57:30 (CEST), lanzar Lantern Hollow con `exitAfter=200` a las 02:58:42 y esperar a que pase de las 03:00 CEST a las 02:00 CET.
- Esperado: duración 3m (sí) y un tooltip que no parezca un error.
- Ocurre: duración 199 s correcta, pero la luz y la fila dicen «02:58 to 02:02, 3m» (fin anterior al inicio). En el cambio de primavera la luz de una sesión de 3 minutos mide 20,6 px (el edificio pinta la hora saltada).
- Evidencia: base (`startedAt`/`endedAt` en UTC con 199 s)
- Se repite: una vez en cada cambio
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H20 · Pulsar un piso fuera del periodo no mueve el Diary ni dice nada

- Tipo y gravedad: Roce · G4
- Caso: SES-80
- Compilación: 2.0.0-playtest.8
- Pasos: elegir «Week» y pulsar el piso del 31 de octubre (atenuado).
- Esperado: ir al día o explicar que está fuera del periodo.
- Ocurre: `day=2026-10-31` se añade a la URL y el Diary no se desplaza (delta 0); no sale ningún texto.
- Evidencia: —
- Se repite: una vez
- Sospecha de causa: no mirada.
- Estado: abierto

### SES-H21 · Una partida con bloqueo de pantalla de por medio se ve como dos luces

- Tipo y gravedad: Idea
- Caso: SES-119
- Compilación: 2.0.0-playtest.8
- Pasos: Lantern Hollow en marcha, bloquear el PC 3 min, desbloquear, cerrar el juego 2 min después.
- Esperado (plan): dos sesiones, el tiempo bloqueado no cuenta; se apunta el roce de ver dos luces.
- Ocurre: dos sesiones (21 s y 159 s), el tiempo bloqueado no cuenta; el Diary las enseña como dos partidas sin pista de que son la misma. Idea: unir o marcar «after a lock».
- Evidencia: `ses-119/`
- Se repite: una vez
- Estado: abierto

---

### Casos mal especificados en el plan

- **SES-13 y SES-14:** adelantar el reloj con el juego abierto cierra la sesión en el último latido (34 s en la prueba); el caso debe hacerse con un cruce natural (lanzar a las 23:58 y esperar) o decir que la sesión se cierra por el salto.
- **SES-15:** un recorte de la luz a 06:00 no se ve con sesiones de pocos minutos (la luz mide 3 px como mínimo); el caso necesita una sesión larga.
- **SES-32 a SES-36 y SES-74, SES-129:** suponen que «Hours played · outside the app» crea una marca por día, mes o año en Sessions. En la 2.0 esas horas viven en el playthrough (`manualHours`), no como sesiones; solo una importación de la 1.x crea filas con precisión de mes o año. Hay que reescribirlos (SES-H12) y dar a SES-129 otra fecha de partida.
- **SES-12:** pide `exitAfter=30` y el juego falso de la prueba salió a los 45 s; el tooltip es el mismo («under a minute»).
- **SES-141:** dice que una sesión del 1 de noviembre a las 01:00 cae en el mes de inicio; por la regla de las 06:00 cae en el 31 de octubre.
- **SES-59:** «con datos de un solo año, un chip por mes» no se cumple con un mes de datos (solo «Today» y el mes); falta decir qué se espera con un solo mes.
- **SES-03:** la ficha no tiene un «enlace a Sessions» con ese nombre; es «See it in your building (N sessions)» en la pestaña Sessions.
- **SES-77, SES-97:** el tooltip está pensado como texto de `title`; en la 2.0 no hay `title` y el botón deshabilitado no lo enseña (SES-H9).
