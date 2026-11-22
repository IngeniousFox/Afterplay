import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StatsSessionRow } from '../../../shared/domain/sessionStats';
import { formatPlayerDnaValue } from '../../../shared/playerDna';
import { parsePlayerDnaCache, serializePlayerDnaCache } from '../cacheFormat';
import { stalenessOf } from '../staleness';
import {
  MIN_PLAYED_GAMES,
  buildPlayerDnaSummary,
  renderFactsForPrompt,
  type PlayerDnaGame,
  type PlayerDnaInput,
} from '../summary';
import { MIN_TRAITS, parsePlayerDnaResponse } from '../validate';

// «Tu ADN de jugador», sin red y sin base: el resumen que lee el modelo, la
// validación de lo que contesta (forma y fidelidad a los hechos) y el aviso de
// desactualizado.

const game = (
  id: string,
  title: string,
  overrides: Partial<PlayerDnaGame> = {},
): PlayerDnaGame => ({
  id,
  title,
  genres: ['Role-playing (RPG)'],
  releaseYear: 2020,
  totalHours: 10,
  hltbMain: null,
  currentState: null,
  manualIterations: [],
  ...overrides,
});

let sessionSeq = 0;
// Una sesión medida y cerrada, a la hora local indicada.
const session = (
  gameId: string,
  title: string,
  at: Date,
  hours: number,
  iterationId = `it-${gameId}`,
): StatsSessionRow<string> => {
  sessionSeq += 1;
  return {
    id: `s-${sessionSeq}` as StatsSessionRow<string>['id'],
    gameId: gameId as StatsSessionRow<string>['gameId'],
    iterationId: iterationId as StatsSessionRow<string>['iterationId'],
    gameTitle: title,
    startedAt: at,
    endedAt: new Date(at.getTime() + hours * 3600_000),
    durationSec: Math.round(hours * 3600),
    isManual: false,
  };
};

// Una biblioteca pequeña pero con de todo: dos RPG terminados (uno más
// rápido que HLTB, otro más lento), un shooter abandonado pronto, otro
// abandonado a mitad, un puzle en marcha y sesiones de noche y en sábado.
const library = (): PlayerDnaInput => {
  const games: PlayerDnaGame[] = [
    game('g1', 'Elden Ring', {
      totalHours: 60,
      hltbMain: 50,
      currentState: 'completed',
      releaseYear: 2022,
    }),
    game('g2', 'Hades', {
      totalHours: 20,
      hltbMain: 25,
      currentState: 'completed',
      genres: ['Role-playing (RPG)'],
      releaseYear: 2020,
    }),
    game('g3', 'Doom', {
      totalHours: 2,
      hltbMain: 12,
      currentState: 'dropped',
      genres: ['Shooter'],
      releaseYear: 2016,
    }),
    game('g4', 'Halo', {
      totalHours: 6,
      hltbMain: 10,
      currentState: 'dropped',
      genres: ['Shooter'],
      releaseYear: 2001,
    }),
    game('g5', 'Tetris', {
      totalHours: 4,
      currentState: 'started',
      genres: ['Puzzle'],
      releaseYear: 1989,
    }),
    game('g6', 'Unplayed', { totalHours: 0, genres: null }),
  ];
  const sessions: StatsSessionRow<string>[] = [];
  // 12 sesiones de Elden Ring: sábados a las 23:00 de 2024 (5 h cada una).
  for (let week = 0; week < 12; week += 1) {
    sessions.push(session('g1', 'Elden Ring', new Date(2024, 0, 6 + week * 7, 23, 0), 5));
  }
  // Hades: cuatro tardes seguidas.
  for (let day = 0; day < 4; day += 1) {
    sessions.push(session('g2', 'Hades', new Date(2024, 2, 4 + day, 17, 0), 5));
  }
  sessions.push(session('g3', 'Doom', new Date(2024, 3, 1, 2, 0), 2));
  sessions.push(session('g4', 'Halo', new Date(2024, 3, 2, 10, 0), 6));
  sessions.push(session('g5', 'Tetris', new Date(2024, 3, 3, 8, 0), 4));
  const stateEvents: PlayerDnaInput['stateEvents'] = [
    { gameId: 'g1', iterationId: 'it-g1', type: 'completed', occurredAt: new Date(2024, 4, 1) },
    { gameId: 'g2', iterationId: 'it-g2', type: 'completed', occurredAt: new Date(2024, 4, 2) },
    { gameId: 'g3', iterationId: 'it-g3', type: 'dropped', occurredAt: new Date(2024, 4, 3) },
    { gameId: 'g4', iterationId: 'it-g4', type: 'dropped', occurredAt: new Date(2024, 4, 4) },
  ] as PlayerDnaInput['stateEvents'];
  return { games, sessions, stateEvents, spend: [{ amount: 45 }, { amount: 15.5 }] };
};

const factById = (input: PlayerDnaInput): Map<string, { value: number; label: string }> =>
  new Map(buildPlayerDnaSummary(input).facts.map((fact) => [fact.id, fact]));

describe('buildPlayerDnaSummary', () => {
  it('agrega horas, géneros, abandonos y ritmo frente a HLTB sin listar la biblioteca', () => {
    const summary = buildPlayerDnaSummary(library());
    const facts = new Map(summary.facts.map((fact) => [fact.id, fact]));

    assert.equal(summary.playedGames, 5);
    assert.deepEqual(summary.fingerprint, { sessionCount: 19, finishedCount: 2, droppedCount: 2 });
    assert.equal(facts.get('library.hours')?.value, 92);
    assert.equal(facts.get('library.finished')?.value, 2);

    // Géneros por su principal: RPG 80 h de 92.
    assert.equal(facts.get('genre.role_playing_rpg.hours')?.value, 80);
    assert.equal(Math.round(facts.get('genre.role_playing_rpg.share')?.value ?? 0), 87);
    assert.equal(facts.get('genre.shooter.drop_rate')?.value, 100);
    assert.match(facts.get('genre.role_playing_rpg.share')?.label ?? '', /RPG/);

    // Abandono: mediana de 4 h, y del 17 % y el 60 % de HLTB → 38,3 %.
    assert.equal(facts.get('drop.median_hours')?.value, 4);
    assert.equal(Math.round(facts.get('drop.median_hltb_share')?.value ?? 0), 38);
    assert.equal(facts.get('drop.early_count')?.value, 1);

    // Terminar: 60/50 = 1.2 y 20/25 = 0.8 → mediana 1.0; uno más rápido.
    assert.equal(facts.get('finish.hltb_ratio')?.value, 1);
    assert.equal(facts.get('finish.faster_count')?.value, 1);

    // Top 10: solo los jugados, por horas, con su estado.
    assert.equal(facts.get('top.1')?.value, 60);
    assert.match(facts.get('top.1')?.label ?? '', /Elden Ring.*finished/);
    assert.equal(facts.has('top.6'), false);

    // Gasto.
    assert.equal(facts.get('spend.total')?.value, 60.5);
  });

  it('calcula franjas horarias, día de la semana, rachas y antigüedad', () => {
    const facts = factById(library());
    // 60 h de 92 medidas empiezan a las 23:00 → franja de noche-tarde.
    assert.equal(facts.get('time.peak_hour')?.value, 23);
    assert.equal(Math.round(facts.get('time.evening_share')?.value ?? 0), 65);
    assert.match(facts.get('week.top_day_share')?.label ?? '', /Saturdays/);
    assert.equal(facts.get('streak.longest')?.value, 4);
    assert.equal(facts.get('sessions.median_minutes')?.value, 300);
    assert.match(facts.get('sessions.longest_hours')?.label ?? '', /\(/);
    // Tetris (1989) jugado en 2024 cuenta como retro.
    assert.ok((facts.get('age.retro_share')?.value ?? 0) > 0);
  });

  it('cada hecho tiene un id único y el prompt no lleva nada fuera del resumen', () => {
    const input = library();
    const { facts } = buildPlayerDnaSummary(input);
    assert.equal(new Set(facts.map((fact) => fact.id)).size, facts.length);
    const prompt = renderFactsForPrompt(facts);
    // Ni el juego sin horas ni ninguna ruta.
    assert.equal(prompt.includes('Unplayed'), false);
    assert.equal(/[A-Z]:\\|\/Users\//.test(prompt), false);
    // Cada línea: [id] cifra significado.
    for (const line of prompt.split('\n')) assert.match(line, /^\[[a-z0-9_.]+\] \S+/);
    assert.ok(
      prompt.includes(`[library.hours] ${formatPlayerDnaValue('hours', 92)} played in total`),
    );
  });

  it('con una biblioteca vacía no hay perfil posible ni porcentajes sin base', () => {
    const summary = buildPlayerDnaSummary({ games: [], sessions: [], stateEvents: [], spend: [] });
    assert.ok(summary.playedGames < MIN_PLAYED_GAMES);
    const ids = summary.facts.map((fact) => fact.id);
    assert.equal(
      ids.some((id) => id.startsWith('time.') || id.endsWith('_rate')),
      false,
    );
    assert.equal(ids.includes('spend.total'), false);
  });
});

describe('parsePlayerDnaResponse', () => {
  const { facts } = buildPlayerDnaSummary(library());

  type TraitInput = { title: string; body: string; factId: string; icon: string };
  const trait = (
    factId: string,
    body = 'You stay up for the long ones.',
    title = 'Night owl',
  ): TraitInput => ({
    title,
    body,
    factId,
    icon: 'moon',
  });

  const response = (overrides: Record<string, unknown> = {}): string =>
    JSON.stringify({
      archetype: 'The Midnight Completionist',
      tagline: 'You start late and you see things through.',
      traits: [
        trait('time.peak_hour'),
        trait('genre.role_playing_rpg.share', 'RPGs own your evenings.', 'Party leader'),
        trait(
          'drop.median_hours',
          'You know quickly when a game is not for you.',
          'Quick verdicts',
        ),
        trait('finish.hltb_ratio', 'Right on the HowLongToBeat line.', 'Metronome'),
      ],
      closingLine: 'Insert coin to continue.',
      didYouKnow: { text: 'Saturday is your real weekday.', factId: 'week.top_day_share' },
      ...overrides,
    });

  it('acepta una respuesta válida y pinta la cifra del hecho, no la del modelo', () => {
    const profile = parsePlayerDnaResponse(response(), facts);
    assert.ok(profile);
    assert.equal(profile.archetype, 'The Midnight Completionist');
    assert.equal(profile.traits.length, 4);
    const peak = profile.traits[0].fact;
    assert.equal(peak.id, 'time.peak_hour');
    assert.equal(peak.value, 23);
    assert.equal(profile.didYouKnow?.fact.id, 'week.top_day_share');
  });

  it('tolera texto alrededor del JSON', () => {
    assert.ok(parsePlayerDnaResponse(`Here you go:\n${response()}\nEnjoy`, facts));
  });

  it('descarta el rasgo que cita un hecho inexistente o repetido', () => {
    const profile = parsePlayerDnaResponse(
      response({
        traits: [
          trait('time.peak_hour'),
          trait('genre.made_up.hours'),
          trait('time.peak_hour', 'Again the night.'),
          trait('drop.median_hours'),
          trait('finish.hltb_ratio'),
        ],
      }),
      facts,
    );
    assert.ok(profile);
    assert.deepEqual(
      profile.traits.map((item) => item.fact.id),
      ['time.peak_hour', 'drop.median_hours', 'finish.hltb_ratio'],
    );
  });

  it('descarta el rasgo que escribe un número que no está en el resumen', () => {
    const profile = parsePlayerDnaResponse(
      response({
        traits: [
          trait('time.peak_hour', 'Most of your play starts at 23:00.'),
          trait('genre.role_playing_rpg.share', 'You have logged 999 hours of RPGs.'),
          trait('drop.median_hours', 'You give a game 4h before deciding.'),
          trait('finish.hltb_ratio'),
        ],
      }),
      facts,
    );
    assert.ok(profile);
    assert.deepEqual(
      profile.traits.map((item) => item.fact.id),
      ['time.peak_hour', 'drop.median_hours', 'finish.hltb_ratio'],
    );
  });

  it(`sin al menos ${MIN_TRAITS} rasgos válidos no hay perfil`, () => {
    const profile = parsePlayerDnaResponse(
      response({
        traits: [trait('time.peak_hour'), trait('nope'), trait('drop.median_hours', '77 times')],
      }),
      facts,
    );
    assert.equal(profile, null);
  });

  it('rechaza lo que no tiene la forma pedida', () => {
    assert.equal(parsePlayerDnaResponse('not json at all', facts), null);
    assert.equal(parsePlayerDnaResponse('{"archetype": 3}', facts), null);
    assert.equal(parsePlayerDnaResponse(response({ archetype: '   ' }), facts), null);
  });

  it('el dato que no sabías y el cierre se caen si no cuadran; el icono desconocido se sustituye', () => {
    const profile = parsePlayerDnaResponse(
      response({
        didYouKnow: { text: 'You played 4242 hours of Tetris.', factId: 'top.5' },
        closingLine: 'See you in 3000.',
        traits: [
          { ...trait('time.peak_hour'), icon: 'rocket' },
          trait('drop.median_hours'),
          trait('finish.hltb_ratio'),
        ],
      }),
      facts,
    );
    assert.ok(profile);
    assert.equal(profile.didYouKnow, null);
    assert.equal(profile.closingLine, '');
    assert.equal(profile.traits[0].icon, 'sparkles');
  });

  it('quita etiquetas y limita a seis rasgos', () => {
    const ids = [
      'time.peak_hour',
      'drop.median_hours',
      'finish.hltb_ratio',
      'library.finished',
      'streak.longest',
      'week.weekend_share',
      'genre.shooter.drop_rate',
    ];
    const profile = parsePlayerDnaResponse(
      response({ traits: ids.map((id) => trait(id, 'You <b>really</b> commit.')) }),
      facts,
    );
    assert.ok(profile);
    assert.equal(profile.traits.length, 6);
    assert.equal(profile.traits[0].body, 'You really commit.');
  });
});

describe('stalenessOf', () => {
  const saved = {
    promptVersion: 1,
    fingerprint: { sessionCount: 100, finishedCount: 5, droppedCount: 2 },
  };

  it('vigente con pocos cambios', () => {
    assert.equal(
      stalenessOf(saved, { sessionCount: 109, finishedCount: 5, droppedCount: 2 }, 1),
      null,
    );
  });

  it('desactualizado con diez sesiones más, un juego terminado o abandonado, o un prompt nuevo', () => {
    assert.match(
      stalenessOf(saved, { sessionCount: 110, finishedCount: 5, droppedCount: 2 }, 1) ?? '',
      /10 new sessions/,
    );
    assert.match(
      stalenessOf(saved, { sessionCount: 100, finishedCount: 6, droppedCount: 2 }, 1) ?? '',
      /finished a game/,
    );
    assert.match(
      stalenessOf(saved, { sessionCount: 100, finishedCount: 5, droppedCount: 3 }, 1) ?? '',
      /dropped/,
    );
    assert.match(stalenessOf(saved, saved.fingerprint, 2) ?? '', /differently/);
  });
});

describe('caché del perfil', () => {
  it('ida y vuelta, y un fichero roto o de otra versión se ignora', () => {
    const { facts } = buildPlayerDnaSummary(library());
    const profile = parsePlayerDnaResponse(
      JSON.stringify({
        archetype: 'The Weekend Wanderer',
        tagline: 'Saturdays are sacred.',
        traits: ['time.peak_hour', 'drop.median_hours', 'finish.hltb_ratio'].map((factId) => ({
          title: 'Trait',
          body: 'Body.',
          factId,
          icon: 'clock',
        })),
        closingLine: 'Bye.',
        didYouKnow: null,
      }),
      facts,
    );
    assert.ok(profile);
    const entry = {
      generatedAt: new Date('2026-11-20T10:00:00Z'),
      model: 'claude-sonnet-5-5',
      promptVersion: 1,
      fingerprint: { sessionCount: 19, finishedCount: 2, droppedCount: 2 },
      profile,
    };
    assert.deepEqual(parsePlayerDnaCache(serializePlayerDnaCache(entry)), entry);
    assert.equal(parsePlayerDnaCache('{broken'), null);
    assert.equal(
      parsePlayerDnaCache(serializePlayerDnaCache(entry).replace('"version": 1', '"version": 9')),
      null,
    );
  });
});
