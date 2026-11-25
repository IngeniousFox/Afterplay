import { finishOdds, type Shelf } from '../../../../../shared/domain/home/shelf';
import {
  howLong,
  idOfPiece,
  lastEveningLine,
  type BoxDescription,
  type BoxSpec,
  type ShelfPiece,
} from './piece';
import {
  cap,
  dayMaybeYear,
  dayMonth,
  daysAgo,
  forYou,
  hm,
  hoursWord,
  listWords,
  num,
  oddsSentence,
  ordinal,
  span,
  usualWord,
  weekdayDayMonth,
} from './words';

// LA CARA TRASERA DE LA CAJA: qué se dice de un juego según dónde esté. Puro
// (los textos de `describe()` de la maqueta sobre el modelo de `buildShelf`),
// para probarlo sin pintar nada. El diálogo (BoxDialog) solo lo enseña.

const oddsOf = (
  shelf: Shelf,
  game: { hltbMain: number | null; hours: number },
): BoxDescription['odds'] => {
  const odds = finishOdds(game, shelf.odds);
  return odds ? { percent: odds.percent, text: oddsSentence(odds) } : null;
};

const usualSpec = (hours: number | null): BoxSpec[] =>
  hours === null ? [] : [{ label: 'Usual length', value: usualWord(hours) }];

const openGame = (id: string): BoxDescription['link'] => ({
  label: 'Open game',
  to: `/games/${id}`,
});
const openPlan = (id: string): BoxDescription['link'] => ({
  label: 'Open in Plan',
  to: `/plan/${id}`,
});

export const describe = (
  piece: ShelfPiece,
  shelf: Shelf,
  heroId: string | null,
): BoxDescription => {
  const { pace } = shelf;
  const out: BoxDescription = {
    where: '',
    blurb: [],
    quotes: [],
    specs: [],
    odds: null,
    verbs: [],
    link: openGame(idOfPiece(piece)),
  };

  switch (piece.place) {
    case 'hands': {
      const hand = piece.item;
      out.where = 'In your hands';
      if (hand.live) {
        out.blurb.push(
          hand.live.remote
            ? `Playing on ${hand.live.deviceName ?? 'another device'} right now.`
            : 'Playing right now.',
        );
      } else if (hand.lastEvening) {
        out.blurb.push(
          `${cap(num(hand.evenings))} evening${hand.evenings === 1 ? '' : 's'} in, the last on ${weekdayDayMonth(hand.lastEvening.day)} for ${hm(hand.lastEvening.seconds / 3600)}.`,
        );
      } else {
        out.blurb.push(lastEveningLine(hand).text);
      }
      if (hand.hltb !== null && hand.progress !== null && hand.hours > 0) {
        out.blurb.push(
          hand.progress < 1
            ? `You are ${Math.round(hand.progress * 100)}% of the way through the usual ${usualWord(hand.hltb)}, about ${span(hand.toCredits ?? 0, pace)} from the credits.`
            : `The usual credits come at ${usualWord(hand.hltb)} and you are ${hm(hand.hours - hand.hltb)} past them.`,
        );
      }
      if (!hand.canLaunch) out.blurb.push('It is not installed on this PC.');
      out.quotes = hand.notes.map((note) => ({ text: note.text, day: dayMonth(note.at) }));
      if (hand.hours > 0) out.specs.push({ label: 'Played', value: hm(hand.hours) });
      out.specs.push(...usualSpec(hand.hltb));
      out.odds = oddsOf(shelf, { hltbMain: hand.hltb, hours: hand.hours });
      if (hand.canLaunch && !hand.live) {
        out.verbs.push({
          verb: 'continue',
          label: hand.hours > 0 ? 'Continue' : 'Start',
          primary: true,
        });
      }
      if (hand.id !== heroId) out.verbs.push({ verb: 'hero', label: 'Bring it to the front' });
      out.verbs.push(
        { verb: 'finish', label: 'Finished it' },
        { verb: 'rest', label: 'Set it down' },
      );
      return out;
    }
    case 'plugged': {
      const cart = piece.item;
      out.where = 'Plugged in';
      const stretch = cart.stretch;
      let when = '';
      if (stretch) {
        const where = stretch.thisDevice ? 'On this PC' : 'Lately';
        when =
          stretch.evenings === 1
            ? ` ${where}, one evening, on ${dayMonth(stretch.to)}.`
            : ` ${where}, ${num(stretch.evenings)} evenings, from ${dayMonth(stretch.from)} to ${dayMonth(stretch.to)}.`;
      }
      out.blurb.push(
        `${hm(cart.hours)} in total.${when} There are no credits to reach, so it takes no room on the shelf.`,
      );
      out.specs.push(
        { label: 'Played', value: hm(cart.hours) },
        {
          label: 'Last time',
          value: `${dayMonth(cart.lastSessionAt)}, ${daysAgo(cart.daysSinceLast)}`,
        },
      );
      if (cart.canLaunch && !cart.live)
        out.verbs.push({ verb: 'continue', label: 'Play', primary: true });
      return out;
    }
    case 'pile': {
      const slab = piece.item;
      out.link = openPlan(slab.id);
      out.where = `On the pile, ${ordinal(piece.index + 1)} from the top`;
      if (slab.kind === 'unreleased') {
        out.blurb.push(
          slab.releaseDay === null
            ? 'Pinned, with no release date yet. It takes no room until it is out.'
            : `Pinned, out on ${dayMonth(slab.releaseDay)}. It takes no room until it is out.`,
        );
      } else if (slab.yours === null) {
        out.blurb.push('Nobody has timed this one yet, so the shelf cannot draw how thick it is.');
      } else {
        const y = slab.yours;
        const time = span(y, pace);
        if (/evenings?$/.test(time) || pace.weekHours === null) {
          out.blurb.push(`${cap(howLong(y, shelf))}.`);
        } else {
          const lead = cap(forYou(y, pace.ratioKnown));
          const days = (y / pace.weekHours) * 7;
          const credits = new Date(shelf.now);
          credits.setDate(credits.getDate() + Math.round(days));
          out.blurb.push(
            `${lead}: ${time}, at the ${Math.round(pace.weekHours)} hours a week you give the game you are on.`,
            `Started tonight, the credits would come around ${dayMonth(credits.getTime())}.`,
          );
          const before = shelf.order.filter((order) => order.daysLeft <= days).map((o) => o.title);
          if (before.length) {
            out.blurb.push(`${listWords(before)} would land before that.`);
          }
        }
      }
      if (slab.yours !== null && slab.usual !== null) {
        if (pace.ratioKnown)
          out.specs.push({ label: 'For you', value: `about ${hoursWord(slab.yours)}` });
        out.specs.push(...usualSpec(slab.usual));
      }
      out.specs.push({ label: 'Pinned', value: daysAgo(slab.pinnedDays) });
      if (slab.kind !== 'unreleased') {
        out.odds = oddsOf(shelf, { hltbMain: slab.usual, hours: 0 });
        out.verbs.push({ verb: 'start', label: 'Start it', primary: true });
      }
      if (piece.index > 0) out.verbs.push({ verb: 'top', label: 'Move it to the top' });
      out.verbs.push({ verb: 'unpin', label: 'Take it off the pile' });
      return out;
    }
    case 'door': {
      const parcel = piece.item;
      out.link = openPlan(parcel.id);
      out.where = 'At the door';
      out.blurb.push(
        `Out since ${dayMonth(parcel.releaseDay)}, ${daysAgo(parcel.daysOut)}. It has been in your Plan for ${parcel.planDays} days.`,
        parcel.yours === null
          ? 'Nobody has timed it yet.'
          : `${cap(howLong(parcel.yours, shelf))}.`,
      );
      out.specs.push({ label: 'Out since', value: dayMaybeYear(parcel.releaseDay, shelf.now) });
      out.specs.push(...usualSpec(parcel.usual));
      out.odds = oddsOf(shelf, { hltbMain: parcel.usual, hours: 0 });
      out.verbs.push(
        { verb: 'pin', label: 'Put it on the pile', primary: true },
        { verb: 'start', label: 'Start it' },
      );
      return out;
    }
    case 'order': {
      const order = piece.item;
      out.link = openPlan(order.id);
      out.where = 'On order';
      out.blurb.push(
        `Out on ${dayMonth(order.releaseDay)}, in ${order.daysLeft} days. It will be at the door that morning.`,
      );
      out.specs.push({ label: 'Out on', value: dayMaybeYear(order.releaseDay, shelf.now) });
      out.verbs.push({ verb: 'pin', label: 'Put it on the pile' });
      return out;
    }
    case 'dust': {
      const dust = piece.item;
      out.where = 'Gathering dust';
      out.blurb.push(
        `${dust.dropped ? 'Dropped' : 'Set down'} on ${dayMonth(dust.setDownDay)}, ${daysAgo(dust.daysAgo)}, with ${hm(dust.hours)} in it.`,
      );
      if (dust.missing > 0) {
        out.blurb.push(
          `That is ${Math.round((dust.hours / dust.hltb) * 100)}% of the usual ${usualWord(dust.hltb)}: about ${hm(dust.missing)} from the credits.`,
        );
      }
      if (dust.canLaunch) out.blurb.push('It is still installed on this PC.');
      out.specs.push({ label: 'Played', value: hm(dust.hours) }, ...usualSpec(dust.hltb));
      out.odds = oddsOf(shelf, { hltbMain: dust.hltb, hours: dust.hours });
      out.verbs.push(
        { verb: 'resume', label: 'Pick it back up', primary: true },
        { verb: 'leave', label: 'Leave it for good' },
      );
      return out;
    }
    case 'shelf': {
      const spine = piece.item;
      out.where = `Finished in ${new Date(spine.day).getFullYear()}`;
      const ratio = spine.hltb !== null && spine.hours > 0 ? spine.hours / spine.hltb : null;
      const versus =
        ratio === null || spine.hltb === null
          ? ''
          : ratio >= 1.8
            ? `, about twice the usual ${Math.round(spine.hltb)}`
            : ratio >= 1.2
              ? `, longer than the usual ${Math.round(spine.hltb)}`
              : ratio <= 0.8
                ? `, quicker than the usual ${Math.round(spine.hltb)}`
                : `, close to the usual ${Math.round(spine.hltb)}`;
      out.blurb.push(
        spine.hours > 0
          ? `Finished on ${dayMonth(spine.day)}. It took you ${hm(spine.hours)}${versus}.`
          : `Finished on ${dayMonth(spine.day)}, with no hours recorded for this playthrough.`,
      );
      if (spine.hours > 0) out.specs.push({ label: 'Played', value: hm(spine.hours) });
      out.specs.push(...usualSpec(spine.hltb));
      return out;
    }
  }
};
