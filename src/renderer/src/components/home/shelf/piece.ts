import type {
  Shelf,
  ShelfCartridge,
  ShelfHand,
  ShelfOrder,
  ShelfParcel,
  ShelfSlab,
  ShelfSpine,
} from '../../../../../shared/domain/home/shelf';
import { playDayMsOf } from '../../../../../shared/playDay';
import {
  aboutSpan,
  cap,
  dayMonth,
  daysAgo,
  finishedWhen,
  forYou,
  hm,
  shortDay,
  span,
  usualWord,
} from './words';

// UNA PIEZA DEL MUEBLE (un juego en su sitio) y lo poco que se dice de ella sin
// abrir la caja: la línea de su Tip y las de la página de notas. Lo que dice la
// caja abierta está en describe.ts, que se carga al abrirla.

export type ShelfPiece =
  | { place: 'hands'; item: ShelfHand }
  | { place: 'plugged'; item: ShelfCartridge }
  | { place: 'pile'; item: ShelfSlab; index: number }
  | { place: 'door'; item: ShelfParcel }
  | { place: 'order'; item: ShelfOrder }
  | { place: 'shelf'; item: ShelfSpine };

export type ShelfPlace = ShelfPiece['place'];

/** Lo que se puede hacer con una pieza (un botón del diálogo o un arrastre). */
export type ShelfVerb =
  'continue' | 'hero' | 'finish' | 'rest' | 'start' | 'top' | 'unpin' | 'pin' | 'reorder';

export type BoxSpec = { label: string; value: string };
export type BoxQuote = { text: string; day: string };

export type BoxDescription = {
  where: string;
  blurb: string[];
  quotes: BoxQuote[];
  specs: BoxSpec[];
  odds: { percent: number; text: string } | null;
  verbs: { verb: ShelfVerb; label: string; primary?: boolean }[];
  link: { label: string; to: string };
};

export const idOfPiece = (piece: ShelfPiece): string =>
  piece.place === 'shelf' ? piece.item.gameId : piece.item.id;

/** El juego traído delante a mano, y cuál iba delante solo cuando se trajo. */
export type HeroPick = { id: string; over: string | null };

/**
 * El juego de delante en «In your hands»: el de una sesión en vivo; si no, el
 * traído a mano mientras el de delante siga siendo el mismo que cuando se
 * trajo; si no, el jugado más recientemente (el primero). REC-H15: lo traído
 * a mano se quedaba delante para siempre, también después de jugar a otro, y
 * Home no decía nada de lo que se acababa de jugar.
 */
export const heroOf = (
  hands: readonly Pick<ShelfHand, 'id' | 'live'>[],
  pick: HeroPick | null,
): string | null => {
  const first = hands[0] ?? null;
  if (!first) return null;
  if (first.live || !pick) return first.id;
  if (pick.over !== first.id) return first.id;
  return hands.some((hand) => hand.id === pick.id) ? pick.id : first.id;
};

/** «About 4 hours for you: two evenings.» (sin semanas ni tardes, solo las horas). */
export const howLong = (hours: number, shelf: Shelf, joiner = ': '): string => {
  const time = span(hours, shelf.pace);
  const lead = forYou(hours, shelf.pace.ratioKnown);
  return time.startsWith('about ') ? lead : `${lead}${joiner}${time}`;
};

/**
 * La primera línea de la tira de papel: «Last evening: Fri 13 Nov, 1h 33m», o
 * lo que se sabe si no hay tardes medidas.
 */
export const lastEveningLine = (hand: ShelfHand): string => {
  if (hand.lastEvening) {
    const day = new Date(hand.lastEvening.day).toLocaleDateString('en-GB', { weekday: 'short' });
    // La duración no se parte en dos líneas («11h» / «4m»): espacio duro (ARM-H17).
    const evening = hm(hand.lastEvening.seconds / 3600).replace(/ /g, '\u00a0');
    return `Last evening: ${day} ${shortDay(hand.lastEvening.day)}, ${evening}`;
  }
  // Horas apuntadas a mano y ninguna medida: se dicen, empezara cuando
  // empezara (HOM-H2: con el juego empezado hoy salía «0 days in your hands»).
  if (hand.hours > 0) return `${hm(hand.hours)} in it, none of it timed by Afterplay.`;
  if ((hand.heldDays ?? 0) <= 1) return 'Just off the pile. No evenings yet.';
  return `Nothing measured here. ${hand.heldDays} days in your hands.`;
};

/** «62% of the usual 4 hours. About one evening to the credits.» */
export const progressLine = (hand: ShelfHand, shelf: Shelf): string | null => {
  if (hand.hltb === null || hand.progress === null) return null;
  if (hand.progress < 1) {
    return `${Math.round(hand.progress * 100)}% of the usual ${usualWord(hand.hltb)}. ${cap(aboutSpan(hand.toCredits ?? 0, shelf.pace))} to the credits.`;
  }
  return `${hm(hand.hours - hand.hltb)} past the usual credits, which come at ${usualWord(hand.hltb)}.`;
};

/** La línea de un Tip: lo que dice un juego cuando lo señalas. */
export const subOf = (piece: ShelfPiece, shelf: Shelf): string => {
  switch (piece.place) {
    case 'hands': {
      const hand = piece.item;
      if (hand.live) return hand.live.remote ? 'playing on another device' : 'playing now';
      if (hand.daysSinceLast !== null) return `last played ${daysAgo(hand.daysSinceLast)}`;
      return hand.heldDays === null ? 'not played yet' : `in your hands for ${hand.heldDays} days`;
    }
    case 'plugged':
      // El día de juego de su última sesión (de 06:00 a 06:00, `shared/playDay`).
      return `${hm(piece.item.hours)}, last on ${dayMonth(playDayMsOf(piece.item.lastSessionAt))}`;
    case 'pile': {
      const slab = piece.item;
      if (slab.kind === 'unreleased') {
        return slab.releaseDay === null ? 'not out yet' : `out on ${dayMonth(slab.releaseDay)}`;
      }
      if (slab.yours === null) return 'nobody has timed it yet';
      return howLong(slab.yours, shelf, ', ');
    }
    case 'door':
      return piece.item.daysOut === 0 ? 'out today' : `out ${piece.item.daysOut} days ago`;
    case 'order':
      return `${dayMonth(piece.item.releaseDay)}, in ${piece.item.daysLeft} days`;
    case 'shelf':
      return `${hm(piece.item.hours)}, finished ${finishedWhen(piece.item.day, piece.item.precision)}`;
  }
};
