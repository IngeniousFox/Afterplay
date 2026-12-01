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
| G1 | 0 | 0 | 0 |
| G2 | 0 | 0 | 0 |
| G3 | 0 | 0 | 0 |
| G4 | 1 | 0 | 0 |
| Ideas | 0 | — | 0 |

## Índice

| Hallazgo | Tipo | G | Zona | Título | Estado |
| --- | --- | --- | --- | --- | --- |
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

