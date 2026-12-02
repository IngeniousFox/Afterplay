# Hallazgos del capítulo 26 · Modo TV y mando

Compilación `2.0.0-playtest.13` · 2026-12-02 · Resultados en `26-tv.md` (pasada parcial con la biblioteca real de la máquina; el mando fue simulado en la página, ver el método de ese fichero). Ids `TV-H*`: no existía ninguno en `HALLAZGOS.md`.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                        |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `TV-H1`  | G4       | En Library (y en el teclado en pantalla) la leyenda anuncia «M · Start menu» y la `M` se escribe.                              |
| `TV-H2`  | G4       | Al volver de una ficha el foco va al primer ejemplar del juego repetido en otra estantería, no al que se abrió.                |
| `TV-H3`  | G3       | La página de un mes del Journey cuenta «24 games» y repite un juego una vez por playthrough, mientras la del año dice 19.      |
| `TV-H4`  | G4       | «1 days played» en el mapa de actividad del Journey (leído en el código, sin ver en pantalla).                                 |
| `TV-H6`  | G3       | Una nota de sesión larga no se puede leer entera con teclado ni mando.                                                         |
| `TV-H7`  | G4       | En «How long to beat» las etiquetas «+ Extras» y «100%» se pisan.                                                              |
| `TV-H8`  | G4       | Con un juego en marcha el hero dice «113 sessions» y la ficha «Sessions 112».                                                  |
| `TV-H9`  | G4       | Con el panel «Session ended» abierto, `M` abre el menú Start detrás del panel y se lleva el foco.                              |
| `TV-H10` | G4       | «Play» de TV y «Play» de escritorio no se ven ni cuentan igual (hero sin «Playing now» 2,5 s; un juego de 2 s no deja sesión). |
| `TV-H11` | G3       | El panel de otra sesión hereda «Marked as Beaten» del anterior sin que ese juego haya cambiado.                                |
| `TV-H16` | G3       | «Quit Afterplay» cierra la app sin confirmar, con un juego en marcha.                                                          |
| `TV-H17` | I        | No hay ningún ajuste para quitar o bajar el sonido de TV.                                                                      |
| `TV-H12` | G4       | El aviso de TV («That executable is gone…») sale pequeño y tapa el botón «Start menu» del pie.                                 |
| `TV-H13` | G4       | Un mando sin mapping estándar se ignora sin decirlo en pantalla.                                                               |
| `TV-H14` | G4       | Tras marcar un estado en el panel «Session ended», ningún botón queda enfocado.                                                |
| `TV-H15` | G4       | «Played today» y «{Mes} so far» no se actualizan al cruzar las 06:00 hasta salir de la pantalla y volver.                      |

## TV-H1 · La leyenda dice «M · Start menu» y la `M` se escribe en Library

- Tipo y gravedad: Roce · G4
- Caso: `TVM-69` y `TVM-77`
- Compilación: 2.0.0-playtest.13 · Punto de control: biblioteca real de la máquina · Persona: —
- Pasos:
  1. Modo TV › Library (o abrir el teclado en pantalla con `Y`).
  2. Mirar el pie y pulsar `M`.
- Esperado: que el pie no prometa una tecla que no funciona ahí, o que `M` abra el menú.
- Ocurre: el pie dice «M · Start menu» (con el teclado como último dispositivo). La `M` se escribe en la búsqueda («tem», «queme») y el menú no se abre, ni con la búsqueda vacía. Con el teclado solo se llega al menú con `←` contra el borde o con el botón del pie. Parecido en el teclado en pantalla (quedó «abcdefm»). También: en Library `E`, `Q` y `F` se escriben (no cambian el filtro ni abren el teclado en pantalla), así que con teclado los filtros solo se alcanzan moviendo el foco a las píldoras; la leyenda no los anuncia, y con mando sí.
- Evidencia: `m1-tv-63-69\m-typed.png`, `m1-tv-74-78-osk` (campo con «abcdefm»)
- Se repite: siempre
- Estado: abierto

## TV-H2 · El foco vuelve al primer ejemplar del juego repetido

- Tipo y gravedad: Roce · G4
- Caso: `TVM-45`
- Pasos:
  1. Home de TV, bajar a la estantería «Your library» y abrir «Marsh» (el juego sale también en «Playing», más arriba).
  2. `Esc`.
- Esperado: Home con el mismo scroll y el foco en la misma carátula (la de «Your library»).
- Ocurre: el scroll se conserva (266 px) pero el foco queda en el «Marsh» de la estantería «Playing» (y = 259 en lugar de y = 702).
- Evidencia: `m1-tv-45-47` (registro de foco en el resultado)
- Se repite: una vez
- Sospecha de causa: `screenMemory.ts` guarda el id del juego, no la estantería.
- Estado: abierto

## TV-H3 · «24 games» en diciembre y un juego repetido cinco veces

- Tipo y gravedad: Fallo · G3
- Caso: `TVM-96` (visto de paso)
- Pasos: modo TV › Journey › `E` hasta la página «December 2026».
- Esperado: la cifra de «games» cuenta juegos distintos (la página del año, justo antes, dice 19) y cada juego sale una vez.
- Ocurre: la página dice «18h 35m played · 24 games» y enseña 24 carátulas: Marsh cinco veces (2h, 11m, 6m, 3m y «Playing») y Celeste 64 dos veces, una por playthrough. Los juegos distintos son 19. Además las horas (18h 35m) no son las de «December so far» de Home de TV (15h 35m, solo lo medido): la página del mes suma 3 h escritas a mano de «Celeste» sin decirlo.
- Evidencia: `m1-tv-96-journey-pages\p3.png`
- Se repite: siempre
- Estado: abierto

## TV-H4 · «1 days played» (leído en el código)

- Tipo y gravedad: Roce · G4
- Caso: `TVM-98` (bloqueado por datos; no visto en pantalla)
- Ocurre: `src/renderer/src/tv/TvActivityHeatmap.tsx` línea 143 pinta `{activeDays} days played` sin singular: un año con un solo día jugado diría «1 days played».
- Estado: abierto (sin comprobar en pantalla)

## TV-H6 · Una nota de sesión larga no se puede leer entera con teclado ni mando

- Tipo y gravedad: Fallo · G3
- Caso: `TVM-89`
- Pasos: Ficha de TV de «Marsh» › `E` hasta «Notes» › `↓` hasta la nota de sesión del 1 Dec 20:30.
- Esperado: poder leerla entera sin ratón.
- Ocurre: la nota mide 1176 px en un panel de 571 px; la fila se enfoca pero el panel no baja más (scroll 102) y la mitad final se queda cortada. Con la rueda del ratón sí se desplaza. Con mando no hay rodeo.
- Evidencia: `m1-tv-79-81-ficha\t5.png`, `m1-tv-89c\long-focus.png`
- Se repite: siempre
- Estado: abierto

## TV-H7 · «+ Extras» y «100%» se pisan en «How long to beat»

- Tipo y gravedad: Roce · G4
- Caso: visto de paso en `TVM-82` y `TVM-53`
- Pasos: ficha de TV de «Twin» (Story 4 h, Extras 8 h, completista 8 h) › Overview.
- Esperado: las etiquetas no se solapan.
- Ocurre: bajo la barra, «+ Extras» y «100%» salen una encima de la otra al final de la barra (se lee «+ Ekoo%»). Con «Brass» (5 h y 7 h) no pasa.
- Evidencia: `m1-tv-53b-toast\twin-a900.png`
- Se repite: siempre con esos valores
- Estado: abierto

## TV-H8 · «113 sessions» en el hero y «Sessions 112» en la ficha

- Tipo y gravedad: Roce · G4
- Caso: `TVM-56`
- Pasos: Lantern en marcha (sesión abierta), mirar el hero de Home y su ficha de TV.
- Esperado: la misma cifra.
- Ocurre: el hero cuenta la sesión abierta (113) y la ficha no (112). Al cerrarse la sesión la ficha pasa a 113.
- Evidencia: `m1-tv-56-running-ficha`
- Se repite: siempre mientras hay una sesión abierta
- Estado: abierto

## TV-H9 · El menú Start se abre detrás del panel «Session ended»

- Tipo y gravedad: Fallo · G4
- Caso: `TVM-112`
- Pasos: cerrar un juego con TV abierto (sale «Session ended») › pulsar `M`.
- Esperado: el menú encima y visible, o que no se abra.
- Ocurre: el menú se abre atenuado detrás del panel y se lleva el foco («Home» resaltada); «Continue» sigue a la vista pero ya no tiene el foco. `Esc` cierra el menú y devuelve el foco. El botón «Start menu» del pie, con el ratón, cerró el panel en lugar de abrir el menú.
- Evidencia: `m1-tv-112-panel-menu\after-M.png`
- Se repite: siempre
- Estado: abierto

## TV-H10 · «Play» de TV y de escritorio no se ven ni cuentan igual

- Tipo y gravedad: Roce · G4
- Caso: `TVM-50`, `TVM-52`
- Pasos: Lantern con «Play» de TV y luego con «Play» de la ficha de escritorio; Quill (`exitAfter=2`) con «Play» de TV.
- Esperado: la misma regla en los dos sitios (el caso lo da como sospecha).
- Ocurre: la hora de inicio guardada es la misma (décimas de segundo: el seguimiento la fecha con el nacimiento del proceso), pero (a) en TV, «Launching…» dura de 1,0 a 3,5 s, el hero vuelve a «Play» hasta los 6,0 s y solo entonces dice «Playing now»; en escritorio se ve «Playing now for 00:00:08» al instante; (b) un juego que vive 2 s lanzado desde TV no deja ninguna sesión (con «Play» de escritorio se abre una al pulsar; no se repitió con ese juego).
- Evidencia: `m1-tv-48-launch`, `m1-tv-50-desktop-play`, `m1-tv-52-pinwheel`
- Se repite: siempre
- Estado: abierto

## TV-H11 · El panel de la segunda sesión dice «Marked as Beaten» sin haberlo marcado

- Tipo y gravedad: Fallo · G3
- Caso: `TVM-111` (comprobado con `TVM-107`)
- Pasos:
  1. Con TV abierto, lanzar Quill (`exitAfter=40`) y, 15 s después, Lantern (`exitAfter=100`).
  2. Cuando sale «Session ended» de Quill, pulsar «Beaten» (sale «Marked as Beaten»).
  3. Dejar que Lantern se cierre con el panel todavía abierto.
- Esperado: el panel de Lantern arranca sin marcar, con «Beaten», «Dropped» y «Continue».
- Ocurre: el panel pasa a «Lantern · 2m · 14h 36m total» pero conserva «Marked as Beaten» y ya no ofrece los botones. En la base solo Quill tiene un evento `completed`; el último evento de Lantern sigue siendo `started`. El panel afirma algo que no pasó y no se puede marcar Lantern desde él.
- Evidencia: `m1-tv-107-111\marked-beaten.png`, `m1-tv-107-111\panel-B.png`
- Se repite: una vez
- Sospecha de causa: el panel no se reinicia con un segundo evento (`BigPictureLayout.tsx`, sin `key` por sesión).
- Estado: abierto

## TV-H12 · El aviso «That executable is gone…» sale pequeño y tapa «Start menu»

- Tipo y gravedad: Roce · G4
- Caso: `TVM-53`
- Pasos: renombrar el `.exe` de un juego vinculado › ficha de TV › `Intro` en «Play».
- Esperado: un aviso legible a 3 metros y que no tape las pistas del pie (el caso lo describe «escalado»).
- Ocurre: aparece abajo a la derecha con letra de unos 17 px (en una pantalla de 1080 la letra del resto de la TV va de 28 a 90 px) y cubre el botón «Start menu» del pie.
- Evidencia: `m1-tv-53b-toast\twin-b1800.png`
- Se repite: siempre
- Estado: abierto

## TV-H13 · Un mando sin mapping estándar se ignora en silencio

- Tipo y gravedad: Roce · G4
- Caso: `TVM-137` (con mando simulado)
- Ocurre: un mando con `mapping` vacío no hace nada y solo deja un aviso en la consola de la ventana; en pantalla no hay nada que diga que el mando no es compatible.
- Evidencia: `m1-tv-134-137-pad`
- Estado: abierto

## TV-H14 · Tras marcar un estado en el panel «Session ended», nada tiene el foco

- Tipo y gravedad: Roce · G4
- Caso: `TVM-107`
- Pasos: panel «Session ended» › mover a «Beaten» con la cruceta › `A`.
- Esperado: «Continue» sigue a la vista y enfocado (el caso lo pide «enfocable»).
- Ocurre: sale «Marked as Beaten» y «Continue», pero ningún elemento lleva `data-tv-fx-focus`: no hay nada resaltado. Con un mando hay que pulsar `A` una vez para que el foco aterrice en «Continue» (esa pulsación no hace nada más) y otra para cerrar.
- Evidencia: `m1-tv-107-continue` (foco vacío antes de la primera `A`)
- Se repite: 2 de 2
- Estado: abierto

## TV-H15 · «Played today» y «{Mes} so far» no se actualizan al cruzar las 06:00 sin salir de la pantalla

- Tipo y gravedad: Roce · G4
- Caso: `TVM-123`, `TVM-124`
- Pasos: con el reloj a 05:58:30 del día siguiente, ficha de TV de un juego jugado el día anterior (por la regla de 06:00 a 06:00) y esperar a las 06:00; lo mismo en Home el 1 de enero con el bloque «December so far».
- Esperado: las 06:01 dicen «Yesterday» y el bloque del mes nuevo (o ninguno), sin tener que salir.
- Ocurre: el texto viejo («Played today»; «December so far») sigue 160 s después. Al ir a otra pantalla y volver se corrige («Yesterday»; el bloque desaparece). La regla de 06:00 sí se cumple (a medianoche no cambia). Es el borde de día «con la app abierta» de §26.2.5.
- Evidencia: `m1-tv-128-ficha`, `m1-tv-128-after\ficha-after-nav.png`, `m1-tv-124c`
- Se repite: 2 de 2
- Estado: abierto

## TV-H16 · «Quit Afterplay» cierra la app sin confirmar, con un juego en marcha

- Tipo y gravedad: Roce · G3
- Caso: `TVM-105`
- Pasos: Lantern en marcha (sesión abierta) › menú Start (`Start` del mando) › «Quit Afterplay» › `A`.
- Esperado: una confirmación antes de cerrar (el caso lo pide sobre todo con un juego en marcha).
- Ocurre: la app se cierra con una sola pulsación y no queda ningún proceso `Afterplay`. La sesión se cierra a la hora de salir (21 s, `closedBy='owner'`), el juego sigue vivo sin que nadie lo mida y, al reabrir la app, se abre otra sesión que adopta el proceso: 20 s del juego sin medir. Está al lado de «Exit Big Picture» en la lista (a cuatro pulsaciones de `↓` desde «Home»).
- Evidencia: `m1-tv-105-quit` (captura con «Quit Afterplay» enfocado)
- Se repite: una vez
- Estado: abierto

## TV-H17 · No hay ningún ajuste para quitar o bajar el sonido de TV

- Tipo y gravedad: Idea · I
- Caso: `TVM-115`
- Ocurre: Settings (las diez secciones) y el menú Start de TV no tienen control de sonido ni de volumen; la música y los tics del mando solo se bajan con el volumen de Windows.
- Evidencia: `m1-tv-115-sound`
- Estado: abierto

## Casos mal especificados

- `TVM-60` (`Q`/`E` cambian el filtro de Library) y `TVM-72` (`F` abre el teclado en pantalla): con teclado, en Library las letras se escriben (es lo que dice `TVM-62`), así que esas teclas no actúan; son botones del mando (`LB`/`RB`, `Y`). Se hicieron con el mando simulado y se anota en el resultado.
- `TVM-01`: la cortina de entrada no dice «Big Picture» sola: es el logotipo «Afterplay» con «Big Picture» debajo (a veces apenas legible), y dura unos 1,4 s.
- `TVM-03`: la pestaña de la ficha no es parte de la URL; no se puede pedir que vuelva a la misma pestaña, solo a la misma URL.
- `TVM-19`: la ruta de vuelta por defecto no es `/games` (sospecha): con un arranque en frío pasa por `#/home` antes de entrar a TV y es esa la que se recuerda.
- `TVM-123`, `TVM-124` y `TVM-128`: se escribieron por calendario (a las 00:00 «Yesterday», el mes nuevo a las 00:00). La app sigue la regla de 06:00 a 06:00 y ahí es correcta: «Played today» y «December so far» duran hasta las 06:00. Lo que se mide es el cambio a las 06:00 (TV-H15).
- `TVM-45`: el caso dice «en la misma carátula»; con un juego repetido en varias estanterías hay que decir en cuál.
- `TVM-90`: pide un logro oculto con descripción; los de esta máquina no la tienen y no se pueden revelar.
- `TVM-50` y `TVM-51`: «la sesión empieza al primer sondeo» no es cierto para la base de datos (la hora de inicio es la del proceso); lo que se retrasa es lo que se ve.
