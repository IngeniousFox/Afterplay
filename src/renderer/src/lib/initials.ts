// LAS INICIALES DE UN JUEGO SIN CARÁTULA: la placa que Library pinta en lugar
// de la carátula (GameCard), y Home en las cajas de las manos de un juego dado
// de alta a mano, sin datos de catálogo (antes, un rectángulo oscuro vacío).
//
// Las dos primeras palabras que empiezan por letra o número latinos; si no hay
// ninguna («夜明け», «¡Ñu!»), la primera letra o cifra de cualquier escritura.
export const initialsOf = (title: string): string => {
  const latin = title
    .split(/\s+/)
    .filter((word) => /[a-z0-9]/i.test(word[0] ?? ''))
    .slice(0, 2)
    .map((word) => (word[0] as string).toUpperCase())
    .join('');
  if (latin) return latin;
  const first = /[\p{L}\p{N}]/u.exec(title)?.[0];
  return (first ?? [...title.trim()][0] ?? '').toUpperCase();
};
