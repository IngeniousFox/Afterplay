// QUÉ JUEGO ENSEÑA EL HUD CON VARIOS EN MARCHA (OVL-H2). Enseñaba siempre el
// primero en vivo de la lista, tuviera o no el foco. El HUD no sabe qué
// ventana está delante, así que: el que la persona eligió en el propio HUD
// si sigue en marcha; si no, el que arrancó el último (el que se acaba de
// poner a jugar). Con dos o más, el HUD enseña los demás para cambiar. Puro.

type LiveGame = { readonly id: string; readonly liveSince: Date | null };

export function hudGameOf<G extends LiveGame>(
  liveGames: readonly G[],
  pickedId: string | null,
): G | null {
  const picked = pickedId === null ? undefined : liveGames.find((game) => game.id === pickedId);
  if (picked) return picked;
  let latest: G | null = null;
  for (const game of liveGames) {
    if (
      latest === null ||
      (game.liveSince?.getTime() ?? -Infinity) > (latest.liveSince?.getTime() ?? -Infinity)
    ) {
      latest = game;
    }
  }
  return latest;
}
