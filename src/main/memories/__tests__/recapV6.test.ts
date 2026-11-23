import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isQuietRecap,
  isRecapV6,
  recapParagraphs,
  type RecapPayload,
} from '../../../shared/memory/payload';
import type { RecapFactSheet } from '../../../shared/memory/recapFacts';
import {
  MONTH_SCHEMA,
  QUIET_SYSTEM_PROMPT,
  VOICE_BLOCKS,
  monthSystemPrompt,
  yearSystemPrompt,
} from '../prompt';
import { costOfUsage, estimateRecapCost, recordRecapUsage, resetRecapUsage } from '../usage';
import { parseMonthResponse, parseQuietResponse, parseYearResponse } from '../validate';

// Sin red: la validación v6, la compatibilidad v5, las voces y el coste.

const MONTH_SHEET: RecapFactSheet = {
  scope: 'month',
  scopeKey: '2026-08',
  periodLabel: 'August 2026',
  featured: [
    { key: 'g1', gameId: 'game-pines', title: 'Hollow Pines' },
    { key: 'g2', gameId: 'game-nest', title: 'Iron Nest' },
  ],
  awards: [],
  defaultNumbers: ['period.hours', 'period.finishes', 'ach.total'],
  sections: [
    {
      title: 'The month',
      facts: [
        {
          id: 'period.hours',
          text: 'Time this month: tracked play 9 hours across 2 sessions.',
          figure: { value: '9 h', label: 'played' },
        },
        {
          id: 'period.finishes',
          text: 'Total finishes this month: 1.',
          figure: { value: '1', label: 'finish' },
        },
        { id: 'finish.1', text: 'Finished Hollow Pines on August 9, your 2nd finish of 2026.' },
      ],
    },
    {
      title: 'Achievements',
      facts: [
        {
          id: 'ach.total',
          text: 'Achievements unlocked this month: 14 total.',
          figure: { value: '14', label: 'achievements' },
        },
        {
          id: 'ach.1.rarest',
          text: 'Rarest in Hollow Pines: "Every hiker found", held by 6% of players.',
          figure: { value: '6%', label: 'of players' },
        },
      ],
    },
  ],
};

const goodMonth = {
  headline: 'Nine days in the pines',
  standfirst: 'One finish, 14 achievements and a mountain of clues.',
  narrative: [
    'You saw the credits of Hollow Pines on August 9, your 2nd finish of 2026.',
    'Along the way you found every missing hiker, a feat only 6% of players manage.',
    'This paragraph invents 37 things.',
  ],
  vignettes: [
    { gameId: 'g1', text: 'The folk-horror detective story clearly landed.' },
    { gameId: 'g9', text: 'Not a featured game.' },
    { gameId: 'g2', text: 'Started 99 times.' },
  ],
  moment: { factId: 'ach.1.rarest', text: 'Every hiker found.' },
  numbers: ['ach.total', 'finish.1', 'nope', 'ach.total'],
  closingLine: 'The pines will wait.',
  mood: 'triumphant',
};

describe('parseMonthResponse (v6)', () => {
  it('valida ids y números, y deja caer solo las piezas que no cuadran', () => {
    const payload = parseMonthResponse(JSON.stringify(goodMonth), MONTH_SHEET, 'friend');
    assert.ok(payload && isRecapV6(payload) && payload.kind === 'month');
    // El párrafo con un 37 inventado cae; los otros dos quedan.
    assert.equal(payload.paragraphs.length, 2);
    assert.equal(payload.narrative, payload.paragraphs.join('\n\n'));
    // g9 no existe y la viñeta de g2 inventa un 99: solo queda g1, con su id real.
    assert.deepEqual(
      payload.vignettes.map((v) => v.gameId),
      ['game-pines'],
    );
    assert.deepEqual(payload.highlights, [
      'Hollow Pines: The folk-horror detective story clearly landed.',
    ]);
    assert.deepEqual(payload.moment, { factId: 'ach.1.rarest', text: 'Every hiker found.' });
    // finish.1 no tiene figura y 'nope' no existe: la app rellena con las suyas.
    assert.deepEqual(
      payload.numbers.map((n) => [n.factId, n.value]),
      [
        ['ach.total', '14'],
        ['period.hours', '9 h'],
        ['period.finishes', '1'],
      ],
    );
    assert.equal(payload.mood, 'triumphant');
    assert.equal(payload.voice, 'friend');
  });

  it('un titular con una cifra inventada tumba el recap (se reintenta otro día)', () => {
    const bad = { ...goodMonth, headline: 'Twelve days, 12 clues' };
    assert.equal(parseMonthResponse(JSON.stringify(bad), MONTH_SHEET, 'friend'), null);
  });

  it('sin párrafos válidos no hay recap; el mood fuera de la lista se descarta', () => {
    assert.equal(
      parseMonthResponse(
        JSON.stringify({ ...goodMonth, narrative: ['Played 400 hours.'] }),
        MONTH_SHEET,
        'friend',
      ),
      null,
    );
    const payload = parseMonthResponse(
      JSON.stringify({ ...goodMonth, mood: 'ecstatic' }),
      MONTH_SHEET,
      'deadpan',
    );
    assert.ok(payload && isRecapV6(payload) && payload.kind === 'month');
    assert.equal(payload.mood, null);
  });

  it('acepta el JSON envuelto en texto (camino sin salida estructurada)', () => {
    const payload = parseMonthResponse(
      `Here you go:\n${JSON.stringify(goodMonth)}\nThanks`,
      MONTH_SHEET,
      'friend',
    );
    assert.ok(payload);
  });
});

describe('parseYearResponse (v6)', () => {
  const sheet: RecapFactSheet = {
    scope: 'year',
    scopeKey: '2026',
    periodLabel: '2026',
    featured: [],
    defaultNumbers: ['year.hours', 'year.finishes'],
    awards: [
      {
        id: 'most_played',
        label: 'Most played',
        gameId: 'game-moss',
        subject: 'Moss Kingdom',
        value: '212 h',
        factId: 'award.most_played',
      },
      {
        id: 'fastest_finish',
        label: 'Fastest finish',
        gameId: 'game-pines',
        subject: 'Hollow Pines',
        value: '9 days',
        factId: 'award.fastest_finish',
      },
    ],
    sections: [
      {
        title: 'The year',
        facts: [
          {
            id: 'year.hours',
            text: 'Time this year: 212 hours.',
            figure: { value: '212 h', label: 'played' },
          },
          {
            id: 'year.finishes',
            text: 'Total finishes this year: 22.',
            figure: { value: '22', label: 'finishes' },
          },
        ],
      },
    ],
  };

  it('los premios los pone la app; la IA solo su línea', () => {
    const payload = parseYearResponse(
      JSON.stringify({
        headline: 'The year the backlog blinked',
        standfirst: '22 finishes.',
        acts: [
          { title: 'A slow winter', text: 'You started slowly.' },
          { title: 'Act with 3000', text: 'Invented 3000.' },
          { title: 'Clearing the shelf', text: 'By the end, 22 finishes.' },
        ],
        awards: [
          { id: 'most_played', line: 'Where 212 hours went.' },
          { id: 'invented', line: 'Not an award.' },
        ],
        closingLine: 'See you next year.',
        mood: 'grinding',
      }),
      sheet,
      'chronicler',
    );
    assert.ok(payload && isRecapV6(payload) && payload.kind === 'year');
    assert.deepEqual(
      payload.acts.map((act) => act.title),
      ['A slow winter', 'Clearing the shelf'],
    );
    assert.deepEqual(
      payload.awards.map((award) => [award.id, award.value, award.line]),
      [
        ['most_played', '212 h', 'Where 212 hours went.'],
        ['fastest_finish', '9 days', ''],
      ],
    );
    assert.deepEqual(
      payload.numbers.map((n) => n.factId),
      ['year.hours', 'year.finishes'],
    );
    assert.deepEqual(recapParagraphs(payload), ['You started slowly.', 'By the end, 22 finishes.']);
  });
});

describe('mes tranquilo (J3)', () => {
  const sheet: RecapFactSheet = {
    scope: 'quiet',
    scopeKey: '2019-02',
    periodLabel: 'February 2019',
    featured: [],
    awards: [],
    defaultNumbers: [],
    sections: [
      {
        title: 'Achievements',
        facts: [{ id: 'ach.1', text: 'In Moss Kingdom: 9 achievements over 1 day.' }],
      },
    ],
  };

  it('una línea con números conocidos, legible también como v5', () => {
    const payload = parseQuietResponse(
      JSON.stringify({ line: 'Nine trophies in Moss Kingdom: 9 in one sitting.' }),
      sheet,
    );
    assert.ok(payload && isQuietRecap(payload));
    assert.equal(payload.headline, payload.line);
    assert.equal(payload.narrative, payload.line);
    assert.equal(parseQuietResponse(JSON.stringify({ line: '12 achievements' }), sheet), null);
  });

  it('el prompt de Haiku prohíbe señalar que no se jugó', () => {
    assert.match(QUIET_SYSTEM_PROMPT, /Never point out that the player did not play/);
  });
});

describe('compatibilidad v5', () => {
  const v5: RecapPayload = {
    headline: 'A finish in the pines',
    narrative: 'You finished Hollow Pines on March 9.\n\nA steady month.',
    highlights: ['14 achievements'],
    closingLine: 'Quiet and good.',
  };

  it('un v5 se lee tal cual, no es v6 y sus párrafos salen de la cadena', () => {
    assert.equal(isRecapV6(v5), false);
    assert.equal(isQuietRecap(v5), false);
    assert.deepEqual(recapParagraphs(v5), [
      'You finished Hollow Pines on March 9.',
      'A steady month.',
    ]);
  });

  it('un v6 rellena la base v5 para TV, Home y clientes viejos', () => {
    const payload = parseMonthResponse(JSON.stringify(goodMonth), MONTH_SHEET, 'friend');
    assert.ok(payload);
    assert.equal(typeof payload.headline, 'string');
    assert.equal(typeof payload.narrative, 'string');
    assert.ok(Array.isArray(payload.highlights));
    assert.equal(typeof payload.closingLine, 'string');
  });
});

describe('voces (J8)', () => {
  it('cada voz cambia solo su bloque; reglas y formato son los mismos', () => {
    const friend = monthSystemPrompt('friend');
    const deadpan = monthSystemPrompt('deadpan');
    assert.notEqual(friend, deadpan);
    assert.equal(
      friend.replace(VOICE_BLOCKS.friend, ''),
      deadpan.replace(VOICE_BLOCKS.deadpan, ''),
    );
    assert.ok(yearSystemPrompt('chronicler').includes(VOICE_BLOCKS.chronicler));
    assert.match(friend, /only since mid-2026/);
    assert.match(friend, /Never point out missing, low or unmeasured play time/);
  });

  it('el esquema estructurado pide exactamente las piezas v6', () => {
    assert.deepEqual([...MONTH_SCHEMA.required].sort(), [
      'closingLine',
      'headline',
      'moment',
      'mood',
      'narrative',
      'numbers',
      'standfirst',
      'vignettes',
    ]);
  });
});

describe('coste estimado', () => {
  it('sin llamadas usa la estimación documentada; con llamadas, la media real', () => {
    resetRecapUsage();
    const estimated = estimateRecapCost('month');
    assert.equal(estimated.source, 'estimated');
    assert.ok(estimated.usd > 0.02 && estimated.usd < 0.04);
    recordRecapUsage('month', { input_tokens: 3_000, output_tokens: 1_000 });
    const measured = estimateRecapCost('month');
    assert.equal(measured.source, 'measured');
    assert.equal(measured.usd, costOfUsage('month', { input_tokens: 3_000, output_tokens: 1_000 }));
    assert.ok(estimateRecapCost('quiet').usd < 0.001);
    resetRecapUsage();
  });
});
