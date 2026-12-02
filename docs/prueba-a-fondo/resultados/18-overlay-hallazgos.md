# Hallazgos del capítulo 18 · Overlay, bandeja y avisos

Compilación `2.0.0-playtest.10` · 2026-12-02 · Resultados en `18-overlay.md`.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                        |
| -------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| `OVL-H1` | G3       | Un borrador de la nota rápida se pierde sin aviso al cerrar la capa con Esc.                                   |
| `OVL-H2` | G4       | Con dos juegos en marcha, el HUD enseña siempre el mismo, aunque el otro tenga el foco.                        |
| `OVL-H3` | G3       | Tras apagar y encender el overlay con un juego en marcha, la primera apertura no toma el foco y Esc no cierra. |
| `OVL-H4` | G3       | Asignar una sesión pendiente de emulador a un juego arma el overlay y lo abre encima del emulador.             |
| `OVL-H5` | G4       | La bandeja sigue diciendo el nombre del emulador cuando su sesión ya es de un juego.                           |
| `OVL-H6` | G3       | **Sin confirmar:** la app no sigue el «reducir movimiento» de Windows.                                         |

Cruces con hallazgos que ya existían: `OVL-18` confirma el efecto de `AJU-H1` (Shift+letra como atajo global: teclear una mayúscula abre la capa); `OVL-44` muestra que `ARM-H5` ya no se da (la notificación dice «under 1m played»); `OVL-25` es de la misma familia que `ARM-H7` (se pierde lo que se escribe en una nota al cerrarse la superficie).

## OVL-H1 · Un borrador de la nota rápida se pierde al cerrar con Esc

- Tipo y gravedad: Fallo · G3
- Caso: `OVL-25`
- Compilación: 2.0.0-playtest.10 · Punto de control: `40-identidad-propia-v5` (con ajustes de la tanda) · Persona: biblioteca real de la máquina (50 juegos)
- Pasos:
  1. Con el overlay encendido y un juego en marcha, abrir la capa con Ctrl+Mayús+Espacio.
  2. En «Quick note» escribir algo y **no** pulsar «Save note».
  3. Pulsar Esc y volver a abrir la capa.
- Esperado: el borrador sigue en la caja, o la capa avisa de que lo va a perder.
- Ocurre: la caja trae el último texto guardado; el borrador se ha ido sin ningún aviso. El texto de la capa dice «saved to this session», pero no que lo escrito sin guardar se descarta.
- Evidencia: `m2-ovl-25`
- Se repite: 2 de 2
- Sospecha de causa: la capa se destruye o se reinicia al cerrar; `src/renderer/src/overlay/OverlayHud.tsx` (sospecha, no leído a fondo).
- Estado: abierto

## OVL-H2 · El HUD enseña siempre el mismo juego cuando hay dos en marcha

- Tipo y gravedad: Roce · G4
- Caso: `OVL-27`
- Pasos:
  1. Lanzar el juego vinculado a `Tidewatch.exe` y, un segundo después, el vinculado a `LanternHollow.exe`.
  2. Poner en primer plano el segundo y abrir la capa; cerrarla, poner en primer plano el primero y abrirla otra vez.
- Esperado: el HUD enseña el juego que tiene el foco, o los dos.
- Ocurre: las dos veces enseña el vinculado a `LanternHollow.exe` («Session since» de ese juego), aunque el otro estuviera delante.
- Evidencia: `m2-ovl-27`
- Se repite: 2 de 2
- Sospecha de causa: «el primero en vivo de la lista» (`OverlayHud.tsx`), como dice §18.
- Estado: abierto

## OVL-H3 · Tras apagar y encender el overlay, la primera apertura no toma el foco

- Tipo y gravedad: Fallo · G3
- Caso: `OVL-13`
- Pasos:
  1. Con el juego vinculado a `LanternHollow.exe` en marcha y el overlay encendido, abrir Settings › General.
  2. Apagar «Show the overlay in games», esperar 2 s y volverlo a encender.
  3. Esperar 8 s, poner el juego en primer plano y pulsar Ctrl+Mayús+Espacio.
  4. Pulsar Esc.
- Esperado: la capa abre con el foco (el foco pasa a la app) y Esc la cierra, como cualquier otra apertura.
- Ocurre: la capa se ve abierta, pero el foco de Windows se queda en el juego (`GetForegroundWindow` = el juego); Esc llega al juego y **la capa sigue abierta**. Se cierra solo con el atajo o con un clic. La siguiente apertura ya toma el foco y Esc la cierra.
- Evidencia: `m2-ovl-13` (`i-retest-crop.png`, `j-retest-esc-crop.png`)
- Se repite: 2 de 2 (la segunda con la secuencia limpia)
- Sospecha de causa: la ventana del overlay se recrea al volver a encender el ajuste y la primera apertura se salta el paso que le da el foco (sospecha, `src/main/windows/overlay.ts`).
- Estado: abierto

## OVL-H4 · Asignar una pendiente de emulador arma el overlay y lo abre sobre el emulador

- Tipo y gravedad: Fallo · G3
- Caso: `OVL-12`
- Pasos:
  1. Registrar `EmuFalso.exe` en Settings › Emulators y tener un juego marcado como emulado.
  2. Lanzar `EmuFalso.exe`: queda una pendiente «Live» en Sessions. Con ella sin asignar, la capa no abre (`OVL-11`).
  3. Pulsar «Assign» y elegir el juego emulado. Esperar 7 s y pulsar el atajo.
- Esperado (§18 y `ipc/sessions.ts`): el overlay no se arma para juegos emulados.
- Ocurre: aparece la página `#/overlay` y el atajo abre la capa encima del emulador, con el HUD del juego asignado («Session since 00:27», «Playing») y un cronómetro. La capa toma el foco y los clics del emulador.
- Evidencia: `m2-ovl-12`
- Se repite: 1 de 1
- Sospecha de causa: `getActiveGameIds` del vigilante cuenta la sesión asignada como de un juego (README §18.4).
- Estado: abierto

## OVL-H5 · La bandeja dice el emulador aunque la sesión ya sea del juego

- Tipo y gravedad: Roce · G4
- Caso: `OVL-35`
- Pasos: con `EmuFalso.exe` en marcha, pasar el ratón por el icono (dice «Afterplay — EmuFalso»); asignar la pendiente a un juego y volver a pasar el ratón.
- Esperado: el título del juego.
- Ocurre: sigue diciendo «Afterplay — EmuFalso». (Mientras la pendiente estaba sin asignar, esto era lo correcto.)
- Evidencia: `m2-ovl-35`
- Se repite: 1 de 1
- Estado: abierto

## OVL-H6 · Sin confirmar: la app no sigue «Animation effects» de Windows

- Tipo y gravedad: Fallo · G3 (sin confirmar)
- Caso: `OVL-30`
- Pasos:
  1. Apagar «Animation effects» de Windows (se hizo con `SystemParametersInfo(SPI_SETCLIENTAREAANIMATION, FALSE)`; `SPI_GETCLIENTAREAANIMATION` devuelve falso).
  2. Reiniciar la app y consultar desde la ventana `matchMedia('(prefers-reduced-motion: reduce)').matches`.
- Esperado: verdadero, y el overlay con su entrada corta (160 ms).
- Ocurre: falso, antes y después de reiniciar. Con eso el resto de §2.5 («se respeta reducir movimiento») no se puede comprobar con el ajuste real de Windows. Puede deberse a cómo esta versión de Electron lee el ajuste dentro de una máquina virtual, no a la app: por eso va «sin confirmar».
- Evidencia: `m2-ovl-30`
- Se repite: 2 de 2
- Estado: abierto (pedir comprobarlo en un Windows real con el ajuste cambiado desde Configuración › Accesibilidad)

## Casos mal especificados

Ver la sección homónima de `18-overlay.md`: `OVL-04`, `07`, `10`, `29`, `36`, `43`, `44` y `48`.
