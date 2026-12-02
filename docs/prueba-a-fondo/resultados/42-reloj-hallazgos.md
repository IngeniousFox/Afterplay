# Hallazgos de la segunda pasada · el reloj

Compilación `2.0.0-playtest.14` · 2026-12-02 · Resultados en `42-reloj.md` · Punto de control previo `92-antes-del-reloj`

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                     |
| -------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `REL-H1` | G4       | La pantalla Plan abierta no se actualiza al cambiar el día: la chapa «Out …», los días de espera y «OUT NOW» quedan viejos. |
| `REL-H2` | G4       | Stats › Journey abierta al cerrarse el mes sigue enseñando el mes viejo como «So far, live».                                |
| `REL-H3` | G4       | En el cambio a horario de invierno una sesión se escribe «02:58 to 02:01» (fin antes que inicio).                           |

## REL-H1 · La pantalla Plan abierta no se actualiza al cambiar el día

- Tipo y gravedad: Fallo · G4 (se arregla saliendo y volviendo; el dato es correcto)
- Casos: `PLN-77`, `PLN-78`, `PLN-123`
- Compilación: 2.0.0-playtest.14 · Persona: la de la máquina 2 (Plan con 11 entradas; «Guns of Eschaton» con salida el 8 dic y «Rayman Legends Retold» el 3 dic)
- Pasos: 1. Reloj a las 23:57 del 3 dic con el Plan abierto («Rayman… Out today!», «Guns… Out in 5 days»). 2. Esperar sin tocar nada hasta las 00:02 del 4. 3. Mirar el Plan sin salir. 4. Salir a Home y volver al Plan.
- Esperado: pasada la medianoche (como mucho en un minuto) «Rayman… OUT NOW» y «Guns… Out in 4 days».
- Ocurre: a las 00:02 sigue «Out today!» y «Out in 5 days», y sin salir no cambia. Al volver al Plan sale «OUT NOW» y «Out in 4 days». El mismo fallo entre 29 y 30 dic: sin salir del Plan seguía «OUT NOW» y «waiting 27 days» cuando debía ser «waiting 28 days» y sin chapa. Con la medianoche del 2 al 3 dic, la cabecera del horizonte se actualizó tras abrir y cerrar un diálogo encima, pero las filas no.
- Evidencia: `m2-rel-pln78-viva3`, `m2-rel-pln78-reabre`, `m2-rel-plan-d29`, `m2-rel-plan-d30`, `m2-rel-plan-d30b`
- Se repite: siempre
- Sospecha de causa: la pantalla calcula «hoy» al pintarse y no tiene un reloj que la repinte (a diferencia de Sessions, que ya avanza sola a las 06:00, SES-H18 arreglado).
- Estado: abierto

## REL-H2 · Stats › Journey abierta no pasa al mes nuevo

- Tipo y gravedad: Fallo · G4
- Caso: `STA-167` (también `STA-168`)
- Compilación: 2.0.0-playtest.14
- Pasos: 1. Reloj a las 05:56 del 1 ene 2027 con Stats › Journey abierto («December · So far, live · The written story arrives when Dec closes»). 2. Dejar pasar las 06:00 (día de juego nuevo). 3. Mirar a las 06:02 sin recargar. 4. Salir y volver.
- Esperado: diciembre pasa a cerrado (con su relato) y aparece el mes nuevo; el año 2026 pasa a «The story of 2026».
- Ocurre: a las 06:01:57 sigue «December · So far, live». Al reabrir sí enseña «The story of 2026». (Home, reabierto a las 06:03, ya dice «Finished in 2027».)
- Evidencia: `m2-rel-sta167-pre`, `m2-rel-sta167-post`, `m2-rel-sta167-reopen`
- Se repite: siempre
- Estado: abierto

## REL-H3 · «02:58 to 02:01» en el cambio de hora de otoño

- Tipo y gravedad: Roce · G4
- Casos: `SES-H19`, `STA-171`
- Compilación: 2.0.0-playtest.14
- Pasos: 1. 31 oct 2027, reloj a las 02:57 (+02:00). 2. Lanzar un juego vinculado y dejarlo 2 min 40 s mientras el sistema pasa de las 03:00 a las 02:00. 3. Abrir la ficha del juego.
- Esperado: la duración es la real (3 min) y la hoja no parece incoherente.
- Ocurre: la cuenta es correcta (164 s) y la sesión va al día 30, pero «Its last sessions» escribe «Sat 30 Oct · 02:58 to 02:01», con el fin antes que el inicio. En primavera, «01:59 to 03:00» sí se lee bien.
- Evidencia: `m2-rel-rec10/ficha.png`
- Se repite: siempre
- Estado: abierto

## Observaciones sin id (no son hallazgos)

- El hueco de la balda en Home cuenta los días que quedan del año con el día de calendario («28 days left» a las 00:01 del 3 dic, cuando «Played today» aún es del 2): puede ser lo querido; se deja a la decisión del dueño.
- Confirmado, y ya documentado (PA-08): al reiniciar la app con un periodo recién cerrado y red, la app genera sola los resúmenes del mes y del año (2 llamadas en este cruce) sin que nadie pulse nada.
