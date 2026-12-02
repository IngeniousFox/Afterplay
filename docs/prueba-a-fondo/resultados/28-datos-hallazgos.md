# Hallazgos del capítulo 28 · Datos

Compilación `2.0.0-playtest.10` · 2026-12-02 · Resultados en `28-datos.md` (pasada parcial).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                        |
| -------- | -------- | ------------------------------------------------------------------------------ |
| `DAT-H1` | I        | No hay forma de restaurar una copia ni una explicación de cómo hacerlo a mano. |
| `DAT-H2` | G4       | Un título de 5000 caracteres desborda la ficha y la tarjeta de Library.        |
| `DAT-H3` | G4       | Al volver a añadir un juego borrado no vuelve su ejecutable vinculado.         |
| `DAT-H4` | G4       | Las horas a mano «1e3» se rechazan sin ningún mensaje.                         |

Los sospechosos de §28.4 sobre importes negativos, horas negativas, título vacío y fecha con sesión abierta **no se dan** en la `.10` (ver `28-datos.md`).

## DAT-H1 · No hay forma de restaurar una copia

- Tipo y gravedad: Idea
- Caso: `DAT-76` (y `AJU-141`, que lo vio sin darle importancia)
- Pasos: Settings › Backups; Ctrl K con «restore backup».
- Esperado: un camino visible, aunque sea un texto con «Open» de la carpeta de datos.
- Ocurre: solo «Back up now», «Keep» y «How often». Restaurar a mano funciona (`DAT-77`: cerrar con «Quit», sustituir `Afterplay2.db`, borrar `-wal` y `-shm`, abrir) y Windows deja sustituir el fichero con la app abierta (`DAT-78`), pero la app no lo cuenta.
- Evidencia: `m2-dat-76`, `m2-dat-77`, `m2-dat-78`
- Se repite: siempre
- Estado: abierto

## DAT-H2 · Un título de 5000 caracteres rompe la ficha y la tarjeta

- Tipo y gravedad: Roce · G4
- Caso: `DAT-59`
- Pasos: «Edit», título de 5000 caracteres, «Save changes»; mirar la ficha y Library.
- Esperado: el título baja de línea o se acorta con criterio (§2.5), y los botones siguen a la vista.
- Ocurre: se guarda entero. En la ficha la cabecera ocupa más de una pantalla y deja los botones («Play», «Edit»…) fuera de la vista. En Library, el título mide 3528 px de alto dentro de una tarjeta de 154 px de ancho (`overflow` visible, `text-overflow` en `clip`), lo que estira la fila de la rejilla.
- Evidencia: `m2-dat-59` (`ficha.png`)
- Se repite: 1 de 1
- Estado: abierto

## DAT-H3 · Volver a añadir un juego borrado no recupera su ejecutable

- Tipo y gravedad: Roce · G4
- Caso: `DAT-44`
- Pasos: borrar el juego vinculado a un `.exe` («Delete game», teclear el nombre); volver a añadirlo desde el catálogo; abrir su ficha y lanzar el juego.
- Esperado: vuelve «con notas y arte» (§28); no se dice del ejecutable, pero la persona espera que el juego se siga midiendo.
- Ocurre: mismo id y sin imágenes rotas, pero sin ejecutable. Lanzar el juego no abre ninguna sesión hasta que se vincula otra vez en «Edit». No hay aviso.
- Evidencia: `m2-dat-44`, `m2-dat-06`
- Se repite: 1 de 1
- Estado: abierto

## DAT-H4 · Las horas a mano «1e3» se rechazan sin avisar

- Tipo y gravedad: Roce · G4
- Caso: `DAT-64`
- Pasos: «Edit», «Hours played · outside the app» = `1e3`, «Save changes».
- Esperado: guardar 1000 o decir por qué no.
- Ocurre: el diálogo se queda abierto y no sale ningún texto; el valor sigue en 0. (Con `-10` sí sale «Hours can’t be negative.».)
- Evidencia: `m2-dat-64`
- Se repite: 2 de 2
- Estado: abierto

## Observación (no es un hallazgo)

- La duración de una sesión no sigue el reloj de pared: con el reloj movido 107 min con el juego abierto, la sesión salió de 34 s (`m2-ovl-43`). Es lo correcto para el tiempo jugado; impide probar con viajes de reloj los casos que piden sesiones muy largas (`OVL-43`, `DAT-07`).

## Casos mal especificados

Ver la sección homónima de `28-datos.md`.
