# Hallazgos del capítulo 30 · Rendimiento

Compilación `2.0.0-playtest.10` · 2026-12-02 · Resultados en `30-rendimiento.md` (pasada con la biblioteca real, sin P2).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                          |
| -------- | -------- | ---------------------------------------------------------------- |
| `REN-H1` | G4       | El arranque en frío pasa de los 4 s de alerta en 2 de 3 medidas. |
| `REN-H2` | G4       | Una partida de 18 cerró 14 s tarde.                              |

Nada de lo medido llega al triple del umbral (G3), y nada del reposo ni de las pantallas se acerca a él. Las cifras absolutas son de una máquina virtual y sirven para comparar entre compilaciones.

## REN-H1 · El arranque en frío tarda unos 5 s

- Tipo y gravedad: Roce · G4
- Caso: `REN-01`
- Compilación: 2.0.0-playtest.10 · Persona: biblioteca real (53 juegos)
- Pasos: reiniciar Windows, esperar a que el ayudante conteste y 20 s más, abrir la app; leer `[startup] VENTANA A LA VISTA` en la consola del proceso principal (solo ese prefijo).
- Esperado: ≤ 4 s del doble clic a la ventana con contenido.
- Ocurre: 6256, 2182 y 4273 ms (mediana 4,3 s) en el proceso, más ~1 s hasta que el proceso arranca. Con la caché de disco fría (hora en la bandeja) un arranque «en caliente» tardó 6,5 s. Siempre se ve la pantalla de carga, nunca una ventana en blanco. El tiempo en el proceso se reparte en esperar al primer fotograma del renderer (hasta 5,2 s la peor vez) y a que los datos pinten (+0,5 a 1,3 s).
- Evidencia: `m2-ren-01` (texto de la pasada)
- Se repite: 2 de 3 por encima de 4 s
- Sospecha de causa: carga del renderer en frío (sin comprobar); la máquina virtual con memoria dinámica exagera los arranques fríos.
- Estado: abierto (repetir en el equipo del dueño antes de actuar)

## REN-H2 · Un cierre de sesión 14 s tarde

- Tipo y gravedad: Roce · G4 (si vuelve a pasar, sube: el tiempo de una sesión es lo que mide la app)
- Caso: `REN-06`
- Pasos: 8 partidas de 14 s de un juego falso lanzado y matado desde fuera, una detrás de otra con 9 s entre medias (53 juegos vigilados).
- Esperado: cierre ≤ 5 s tarde (tolerancia de §5.1; error de más de 10 s es hallazgo).
- Ocurre: siete cierres en 15 a 18 s de sesión para 14 s de partida; el octavo duró 28 s (14 s de más). En una segunda tanda de 10 partidas con la hora de matar medida, el retraso del cierre fue de 0,2 a 4,0 s (mediana 1,9 s): no se repitió. El inicio de la sesión coincide con el del proceso en todas (−0,02 s).
- Evidencia: `m2-ren-06` (consulta a la copia de la base y registro del juego falso)
- Se repite: 1 de 18
- Sospecha de causa: un ciclo de sondeo largo (la confirmación de procesos lanza un PowerShell, y la máquina virtual comparte CPU); sin comprobar porque la consola no imprime la duración de cada ciclo.
- Estado: abierto

## Casos mal especificados

- `REN-06`: pide «la duración de cada ciclo de sondeo» en el registro de la app, y la app no lo imprime; solo se puede medir desde fuera con el retraso de inicio y cierre.
- `REN-04` y `REN-07`: «en la bandeja» se hace cerrando la ventana con la X; Alt+F4 con el ayudante no la oculta.
- `REN-01`: «del doble clic a ventana con contenido» necesita ver la ventana desde fuera; la detección por ventana visible del ayudante no la encontró (título y proceso se ven desde el principio), así que se usó el proceso principal.
- `REN-02`, `REN-10`, `REN-11`, `REN-15`: piden P2 (6000 sesiones, 900 en un juego); no existe el generador (categoría `datos de varios años`).
