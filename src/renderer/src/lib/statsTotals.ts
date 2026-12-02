// Las cifras de cabecera de Stats viven en shared/domain/statsTotals.ts: son
// LA DEFINICIÓN de las cifras y Talk (`my_numbers`) las lee de ahí también
// (TLK-H4). Este módulo solo las reexporta para la pantalla.
export {
  deviceYearTotals,
  finishedGamesIn,
  gamesPlayedIn,
  measuredHoursIn,
  notLinkedNote,
  playedIn,
  spentIn,
  yearTotals,
} from '../../../shared/domain/statsTotals';
