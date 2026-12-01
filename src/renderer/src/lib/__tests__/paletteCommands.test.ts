// QUE BLINDA: lo que la paleta de Ctrl K encuentra además de juegos. Que
// busca por palabras en cualquier orden, sin mayúsculas ni acentos, también
// por sus claves («want» → Plan a game, «sky» → What it knows about you,
// «calendar» → Upcoming, «igdb» → Settings › Integrations); que Talk solo sale
// encendido; el orden de los grupos (fuerte antes que los juegos, en Stats y
// Sessions los juegos primero); y lo que se ofrece sin escribir nada.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras); las secciones de
// Ajustes, dos a mano.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  matchCommand,
  type PaletteCommand,
  paletteCommands,
  restingCommands,
  searchCommands,
  sectionOrder,
} from '../paletteCommands';

const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'integrations', label: 'Integrations' },
];
const withTalk = paletteCommands({ talk: true, settingsSections: SECTIONS });
const noTalk = paletteCommands({ talk: false, settingsSections: SECTIONS });
const byId = (id: string): PaletteCommand => {
  const command = withTalk.find((one) => one.id === id);
  assert.ok(command, id);
  return command;
};
const labels = (query: string): string[] => {
  const found = searchCommands(withTalk, query);
  return [...found.actions, ...found.places].map((command) => command.label);
};

describe('paletteCommands', () => {
  it('offers Talk, its notes and New talk only when Talk is on', () => {
    for (const id of ['talk', 'notebook', 'new-talk']) {
      assert.ok(
        withTalk.some((command) => command.id === id),
        id,
      );
      assert.ok(!noTalk.some((command) => command.id === id), id);
    }
  });

  it('every place says where it goes, and Settings has one entry per section', () => {
    assert.equal(byId('upcoming').path, 'Plan › Upcoming');
    assert.deepEqual(byId('upcoming').target, { kind: 'go', to: '/plan?tab=upcoming' });
    assert.deepEqual(byId('journey').target, { kind: 'go', to: '/stats?tab=journey' });
    assert.deepEqual(byId('settings-integrations').target, {
      kind: 'go',
      to: '/settings/integrations',
    });
    assert.equal(byId('settings-integrations').path, 'Settings › Integrations');
    assert.deepEqual(byId('plan-game').target, { kind: 'add', mode: 'plan' });
  });

  it('the three stops of Step back take Home to that distance, with the words of the dial', () => {
    assert.deepEqual(byId('home-shelves').target, { kind: 'home', distance: 'shelves' });
    assert.deepEqual(byId('home-towers').target, { kind: 'home', distance: 'towers' });
    assert.deepEqual(byId('home-tonight').target, { kind: 'home', distance: 'tonight' });
    assert.equal(byId('home-shelves').label, 'Step back: on the shelves');
    assert.equal(byId('home-towers').label, 'Step back: in towers');
    assert.equal(byId('home-tonight').label, 'Back to tonight');
    // Sin Talk también: Home está siempre.
    for (const id of ['home-shelves', 'home-towers', 'home-tonight']) {
      assert.ok(
        noTalk.some((command) => command.id === id),
        id,
      );
    }
  });
});

describe('matchCommand', () => {
  it('matches words in any order, ignoring case and accents', () => {
    assert.ok(matchCommand(byId('plan-game'), 'GAME plan').matches);
    assert.ok(matchCommand(byId('upcoming'), 'úpcom').matches);
    assert.ok(matchCommand(byId('notebook'), 'knows you').matches);
    assert.ok(!matchCommand(byId('upcoming'), 'stats').matches);
  });

  it('a word has to start a word: "an" does not find "Plan"', () => {
    assert.ok(!matchCommand(byId('plan'), 'an').matches);
  });

  it('is strong when the text starts the label, the path or a keyword', () => {
    assert.deepEqual(matchCommand(byId('plan-game'), 'plan'), { matches: true, strong: true });
    assert.deepEqual(matchCommand(byId('plan-game'), 'wish'), { matches: true, strong: true });
    assert.deepEqual(matchCommand(byId('upcoming'), 'plan'), { matches: true, strong: true });
    // Casa, pero por una palabra de en medio: no es fuerte.
    assert.deepEqual(matchCommand(byId('plan-game'), 'game'), { matches: true, strong: false });
  });
});

describe('searchCommands', () => {
  it('finds through keywords', () => {
    for (const word of ['want', 'wishlist', 'backlog']) {
      assert.equal(labels(word)[0], 'Plan a game', word);
    }
    for (const word of ['notes', 'notebook', 'sky']) {
      assert.ok(labels(word).includes('What it knows about you'), word);
    }
    assert.ok(labels('story').includes('Journey'));
    for (const word of ['calendar', 'releases']) assert.ok(labels(word).includes('Upcoming'), word);
    for (const word of ['keys', 'igdb', 'steam']) {
      assert.ok(labels(word).includes('Integrations'), word);
    }
  });

  it('finds the stops of Step back by their words and by the bookcase', () => {
    assert.deepEqual(labels('step back'), ['Step back: on the shelves', 'Step back: in towers']);
    assert.deepEqual(labels('towers'), ['Step back: in towers']);
    for (const word of ['bookcase', 'finished']) {
      assert.deepEqual(labels(word), ['Step back: on the shelves', 'Step back: in towers'], word);
    }
    assert.ok(labels('tonight').includes('Back to tonight'));
    assert.ok(labels('back').includes('Back to tonight'));
  });

  it('typing "plan" puts Plan a game first', () => {
    const found = searchCommands(withTalk, 'plan');
    assert.equal(found.actions[0]?.label, 'Plan a game');
    assert.ok(found.actionsStrong);
    assert.ok(found.places.some((command) => command.label === 'Upcoming'));
  });
});

describe('sectionOrder', () => {
  it('strong groups go before the games, actions first', () => {
    assert.deepEqual(sectionOrder(searchCommands(withTalk, 'plan'), false), [
      'actions',
      'places',
      'games',
    ]);
    assert.deepEqual(sectionOrder(searchCommands(withTalk, 'journey'), false), [
      'places',
      'games',
      'actions',
    ]);
  });

  it('with no strong match, games first', () => {
    assert.deepEqual(sectionOrder(searchCommands(withTalk, 'soon'), false), [
      'games',
      'actions',
      'places',
    ]);
  });

  it('in Stats and Sessions the games always come first', () => {
    assert.deepEqual(sectionOrder(searchCommands(withTalk, 'plan'), true), [
      'games',
      'actions',
      'places',
    ]);
  });
});

describe('restingCommands', () => {
  it('without typing: every action, and only the places with no tab in the bar', () => {
    const resting = restingCommands(withTalk);
    assert.deepEqual(
      resting.actions.map((command) => command.label),
      ['Add game', 'Plan a game', 'New talk'],
    );
    assert.deepEqual(
      resting.places.map((command) => command.label),
      ['Upcoming', 'Journey', 'What it knows about you', 'Settings', 'Big Picture'],
    );
  });
});
