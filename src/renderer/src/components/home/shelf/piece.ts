import type {
  Shelf,
  ShelfCartridge,
  ShelfDust,
  ShelfHand,
  ShelfOrder,
  ShelfParcel,
  ShelfSlab,
  ShelfSpine,
} from '../../../../../shared/domain/home/shelf';
import { dayMonth, daysAgo, forYou, hm, span, usualWord, weekdayDayMonth } from './words';

// UNA PIEZA DEL MUEBLE (un juego en su sitio) y lo poco que se dice de ella sin
// abrir la caja: la línea de su Tip y las de la página de notas. Lo que dice la
// caja abierta está en describe.ts, que se carga al abrirla.

export type ShelfPiece =
  | { place: 'hands'; item: ShelfHand }
  | { place: 'plugged'; item: ShelfCartridge }
  | { place: 'pile'; item: ShelfSlab; index: number }
  | { place: 'door'; item: ShelfParcel }
  | { place: 'order'; item: ShelfOrder }
  | { place: 'dust'; item: ShelfDust }
  | { place: 'shelf'; item: ShelfSpine };

export type ShelfPlace = ShelfPiece['place'];

/** Lo que se puede hacer con una pieza (un botón del diálogo o un arrastre). */
export type ShelfVerb =
  | 'continue'
  | 'hero'
  | 'finish'
  | 'rest'
  | 'start'
  | 'top'
  | 'unpin'
  | 'pin'
  | 'reorder'
  | 'resume'
  | 'leave';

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

/** «About 4 hours for you: two evenings.» (sin semanas ni tardes, solo las horas). */
export const howLong = (hours: number, shelf: Shelf, joiner = ': '): string => {
  const time = span(hours, shelf.pace);
  const lead = forYou(hours, shelf.pace.ratioKnown);
  return time.startsWith('about ') ? lead : `${lead}${joiner}${time}`;
};

/** La primera línea de la página de notas y de la caja: la última tarde. */
export const lastEveningLine = (hand: ShelfHand): { label: string; text: string } => {
  if (hand.lastEvening) {
    return {
      label: 'Your last evening',
      text: `${weekdayDayMonth(hand.lastEvening.day)}, ${hm(hand.lastEvening.seconds / 3600)}`,
    };
  }
  if (hand.hours <= 0 && (hand.heldDays ?? 0) <= 1) {
    return { label: 'No evenings yet', text: 'Just off the pile. The first page is blank.' };
  }
  return {
    label: 'Nothing measured yet',
    text:
      hand.heldDays === null
        ? `${hm(hand.hours)} in it, none of it timed by Afterplay.`
        : `In your hands for ${hand.heldDays} days.`,
  };
};

/** «62% of the usual 4 hours. About one evening to the credits.» */
export const progressLine = (hand: ShelfHand, shelf: Shelf): string | null => {
  if (hand.hltb === null || hand.progress === null) return null;
  if (hand.progress < 1) {
    return `${Math.round(hand.progress * 100)}% of the usual ${usualWord(hand.hltb)}. About ${span(hand.toCredits ?? 0, shelf.pace)} to the credits.`;
  }
  return `${hm(hand.hours - hand.hltb)} past the usual credits at ${usualWord(hand.hltb)}.`;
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
      return `${Math.round(piece.item.hours)}h, last on ${dayMonth(piece.item.lastSessionAt)}`;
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
    case 'dust':
      return piece.item.missing > 0 ? `${hm(piece.item.missing)} from the credits` : 'set down';
    case 'shelf':
      return `${hm(piece.item.hours)}, finished ${dayMonth(piece.item.day)}`;
  }
};

/** La clave con la que «Leave it for good» saca del rincón un juego ya abandonado. */
export const dustKeyOf = (gameId: string, setDownDay: number): string => `${gameId}:${setDownDay}`;
