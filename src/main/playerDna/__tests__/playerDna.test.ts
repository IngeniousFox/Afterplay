import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StatsSessionRow } from '../../../shared/domain/sessionStats';
import { formatPlayerDnaValue } from '../../../shared/playerDna';
import {
  computeAttributes,
  computeLevel,
  effectiveGenres,
  hoursForLevel,
  levelForHours,
} from '../attributes';
import { parsePlayerDnaCache, serializePlayerDnaCache, toPreviousReading } from '../cacheFormat';
import { stalenessOf } from '../staleness';
import {
  MAX_PLAN_CANDIDATES,
  MIN_PLAYED_GAMES,
  buildPlayerDnaSummary,
  renderFactsForPrompt,
  renderPlanForPrompt,
  type PlayerDnaGame,
  type PlayerDnaInput,
  type PlayerDnaPlannedGame,
} from '../summary';
import { MIN_TRAITS, parsePlayerDnaResponse, type PlayerDnaSheetContext } from '../validate';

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
      previous: null,
    };
    assert.deepEqual(parsePlayerDnaCache(serializePlayerDnaCache(entry)), entry);
    assert.equal(parsePlayerDnaCache('{broken'), null);
    assert.equal(
      parsePlayerDnaCache(serializePlayerDnaCache(entry).replace('"version": 2', '"version": 9')),
      null,
    );
    // Un fichero v1 (sin ficha ni lectura anterior) se sigue leyendo.
    const v1 = JSON.parse(serializePlayerDnaCache(entry)) as Record<string, unknown>;
    v1.version = 1;
    delete v1.previous;
    assert.deepEqual(parsePlayerDnaCache(JSON.stringify(v1)), entry);
  });

  it('guarda la ficha y la lectura anterior, con sus fechas', () => {
    const summary = buildPlayerDnaSummary(library());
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
        attributes: { focus: 'All in.' },
      }),
      summary.facts,
      sheetContext(summary),
    );
    assert.ok(profile?.sheet);
    const older = {
      generatedAt: new Date('2026-10-01T10:00:00Z'),
      model: 'claude-sonnet-5-5',
      promptVersion: 2,
      fingerprint: { sessionCount: 10, finishedCount: 1, droppedCount: 1 },
      profile: { ...profile, archetype: 'The Old Guard' },
      previous: null,
    };
    const entry = {
      ...older,
      generatedAt: new Date('2026-11-20T10:00:00Z'),
      profile,
      previous: toPreviousReading(older),
    };
    const roundTrip = parsePlayerDnaCache(serializePlayerDnaCache(entry));
    assert.deepEqual(roundTrip, entry);
    assert.equal(roundTrip?.previous?.archetype, 'The Old Guard');
    assert.equal(roundTrip?.previous?.level, 26);
    assert.equal(roundTrip?.previous?.attributes?.find((a) => a.id === 'focus')?.score, 93);
  });
});

// El contexto de la ficha tal y como lo monta service.ts.
const sheetContext = (
  summary: ReturnType<typeof buildPlayerDnaSummary>,
): PlayerDnaSheetContext => ({
  details: summary.details,
  signature: summary.signature,
  nemesis: summary.nemesis,
  soulmate: summary.soulmate,
  planCandidates: summary.planCandidates,
  attributes: computeAttributes(summary.metrics, summary.facts),
  level: computeLevel(summary.metrics.totalHours),
});

const planned = (
  id: string,
  title: string,
  overrides: Partial<PlayerDnaPlannedGame> = {},
): PlayerDnaPlannedGame => ({
  id,
  title,
  genres: ['Puzzle'],
  hltbMain: 12,
  coverUrl: null,
  planPinnedAt: null,
  ...overrides,
});

describe('atributos de la ficha', () => {
  it('salen del resumen con sus fórmulas y citan su hecho', () => {
    const summary = buildPlayerDnaSummary(library());
    const attributes = new Map(
      computeAttributes(summary.metrics, summary.facts).map((attribute) => [
        attribute.id,
        attribute,
      ]),
    );
    // Top 3: (60 + 20 + 6) / 92 = 93 %.
    assert.equal(attributes.get('focus')?.score, 93);
    assert.equal(attributes.get('focus')?.fact?.id, 'focus.top3_share');
    // 2 terminados de 5 jugados.
    assert.equal(attributes.get('finisher')?.score, 40);
    // 62 de 92 h medidas empiezan de 22:00 a 6:00 (67 %) × 2 → tope 100.
    assert.equal(attributes.get('night_owl')?.score, 100);
    assert.equal(attributes.get('night_owl')?.fact?.id, 'time.late_share');
    // RPG 80 h, Shooter 8 h, Puzzle 4 h: e^H ≈ 1,6 géneros efectivos → 9.
    assert.equal(attributes.get('explorer')?.score, 9);
    assert.equal(attributes.get('explorer')?.fact?.value, 3);
    // Mediana 1,0 frente a HLTB → justo en medio.
    assert.equal(attributes.get('patience')?.score, 50);
    // Racha de 4 días de 30 → 13; sin rejugados.
    assert.equal(attributes.get('loyalty')?.score, 13);
    assert.equal(attributes.get('loyalty')?.fact?.id, 'streak.longest');
  });

  it('los rejugados mandan en LOYALTY cuando pesan más que la racha', () => {
    const input = library();
    const stateEvents = [
      ...input.stateEvents,
      { gameId: 'g1', iterationId: 'it-g1b', type: 'completed', occurredAt: new Date(2024, 6, 1) },
      { gameId: 'g2', iterationId: 'it-g2b', type: 'completed', occurredAt: new Date(2024, 6, 2) },
    ] as PlayerDnaInput['stateEvents'];
    const summary = buildPlayerDnaSummary({ ...input, stateEvents });
    const loyalty = computeAttributes(summary.metrics, summary.facts).find(
      (attribute) => attribute.id === 'loyalty',
    );
    assert.equal(loyalty?.score, 50);
    assert.equal(loyalty?.fact?.id, 'library.replayed');
  });

  it('sin base, cada atributo es null (nunca cero inventado)', () => {
    const summary = buildPlayerDnaSummary({ games: [], sessions: [], stateEvents: [], spend: [] });
    const attributes = computeAttributes(summary.metrics, summary.facts);
    assert.equal(attributes.length, 6);
    for (const attribute of attributes) {
      assert.equal(attribute.score, null);
      assert.equal(attribute.fact, null);
    }
  });

  it('PATIENCE sube con el ritmo lento y baja con el rápido, entre 0 y 100', () => {
    const summary = buildPlayerDnaSummary(library());
    const patience = (hltbRatio: number): number | null | undefined =>
      computeAttributes({ ...summary.metrics, hltbRatio }, summary.facts).find(
        (attribute) => attribute.id === 'patience',
      )?.score;
    assert.equal(patience(2), 100);
    assert.equal(patience(4), 100);
    assert.equal(patience(0.5), 0);
    assert.equal(patience(1.5), 79);
  });

  it('el número efectivo de géneros: uno solo → 1, ocho iguales → 8', () => {
    assert.equal(effectiveGenres([]), 0);
    assert.equal(effectiveGenres([40]), 1);
    assert.ok(Math.abs(effectiveGenres(Array.from({ length: 8 }, () => 5)) - 8) < 1e-9);
  });
});

describe('nivel de la ficha', () => {
  it('sigue la curva logarítmica documentada', () => {
    assert.equal(levelForHours(0), 1);
    assert.equal(levelForHours(10), 8);
    assert.equal(levelForHours(100), 27);
    assert.equal(levelForHours(1000), 51);
    assert.equal(levelForHours(10_000), 76);
    assert.equal(levelForHours(10 ** 9), 99);
    assert.equal(levelForHours(Number.NaN), 1);
  });

  it('la barra de XP va del inicio de tu nivel al del siguiente', () => {
    for (const hours of [0, 0.5, 3, 9.05, 42, 92, 777, 2500, 12_345]) {
      const level = computeLevel(hours);
      assert.ok(hoursForLevel(level.level) <= hours + 1e-9, `inicio ≤ ${hours}`);
      assert.ok(hoursForLevel(level.level + 1) > hours, `siguiente > ${hours}`);
      assert.ok(level.nextLevelHours > level.levelStartHours);
    }
    assert.deepEqual(computeLevel(92), {
      level: 26,
      totalHours: 92,
      levelStartHours: Math.round(hoursForLevel(26) * 10) / 10,
      nextLevelHours: Math.round(hoursForLevel(27) * 10) / 10,
    });
  });
});

describe('ficha de personaje: resumen y validación', () => {
  const plan = [
    planned('p1', 'Baba Is You', { genres: ['Puzzle'], hltbMain: 12 }),
    planned('p2', 'Persona 5 Royal', { genres: ['Role-playing (RPG)'], hltbMain: 103.5 }),
    planned('p3', 'Celeste', { genres: ['Platform'], hltbMain: 8, planPinnedAt: new Date() }),
  ];
  const summary = buildPlayerDnaSummary({ ...library(), planned: plan });
  const context = sheetContext(summary);

  it('elige los candidatos del Plan: fijados, luego afinidad de género, sin notas', () => {
    assert.deepEqual(
      summary.planCandidates.map((candidate) => [candidate.key, candidate.title]),
      [
        ['plan.1', 'Celeste'],
        ['plan.2', 'Persona 5 Royal'],
        ['plan.3', 'Baba Is You'],
      ],
    );
    const prompt = renderPlanForPrompt(summary.planCandidates);
    assert.match(
      prompt,
      /^\[plan\.2\] Persona 5 Royal \| RPG \| HowLongToBeat main story 103h 30m$/m,
    );
    // Con un Plan enorme, el modelo ve una lista corta.
    const huge = Array.from({ length: 300 }, (_, index) => planned(`x${index}`, `Game ${index}`));
    assert.equal(
      buildPlayerDnaSummary({ ...library(), planned: huge }).planCandidates.length,
      MAX_PLAN_CANDIDATES,
    );
  });

  it('juegos firma, némesis y alma gemela salen del resumen, no del modelo', () => {
    assert.deepEqual(
      summary.signature.map((game) => [game.title, game.factId]),
      [
        ['Elden Ring', 'top.1'],
        ['Hades', 'top.2'],
        ['Halo', 'top.3'],
      ],
    );
    // Ningún género tiene tres juegos: la némesis es el abandonado con más horas.
    assert.equal(summary.nemesis?.kind, 'game');
    assert.equal(summary.nemesis?.name, 'Halo');
    assert.equal(summary.nemesis?.factId, 'drop.nemesis_hours');
    assert.equal(summary.facts.find((fact) => fact.id === 'drop.nemesis_hours')?.value, 6);
    assert.equal(summary.soulmate?.name, 'RPG');
    assert.equal(summary.soulmate?.factId, 'genre.role_playing_rpg.share');
    // Detalle para las mini gráficas: 24 horas, 7 días, cinco tramos de sesión.
    assert.equal(summary.details.byHour.length, 24);
    assert.equal(summary.details.byHour[23], 60);
    assert.equal(summary.details.byWeekday[5], 60);
    assert.deepEqual(summary.details.sessionBuckets, [0, 0, 0, 1, 18]);
    assert.equal(summary.details.libraryFinishRate, 40);
  });

  const fullResponse = (overrides: Record<string, unknown> = {}): string =>
    JSON.stringify({
      archetype: 'The Midnight Completionist',
      tagline: 'You start late and you see things through.',
      traits: ['time.peak_hour', 'drop.median_hours', 'finish.hltb_ratio'].map((factId) => ({
        title: 'Trait',
        body: 'Body.',
        factId,
        icon: 'moon',
      })),
      closingLine: 'Insert coin to continue.',
      didYouKnow: null,
      attributes: {
        focus: 'Three games, one obsession.',
        night_owl: 'The cabinet glows brightest after 22:00.',
        explorer: 'You have tried 999 genres.',
        made_up: 'Ignored.',
      },
      signatureGames: [
        { factId: 'top.1', caption: 'The Lands Between are your second home.' },
        { factId: 'top.3', caption: 'You played it 400 times.' },
        { factId: 'top.9', caption: 'Not in the list.' },
      ],
      nemesis: { title: 'The one that got away', text: 'Halo keeps calling you back.' },
      soulmate: { title: 'Party for life', text: 'RPGs hold most of your hours.' },
      nextQuest: {
        planId: 'plan.2',
        text: 'A long RPG at 103h 30m is exactly your kind of night.',
      },
      ...overrides,
    });

  it('monta la ficha: atributos con flavor, firma, rivales y misión validados', () => {
    const profile = parsePlayerDnaResponse(fullResponse(), summary.facts, context);
    const sheet = profile?.sheet;
    assert.ok(sheet);
    const flavor = new Map(sheet.attributes.map((attribute) => [attribute.id, attribute.flavor]));
    assert.equal(flavor.get('focus'), 'Three games, one obsession.');
    // 22:00 está en el resumen (la etiqueta de time.late_share).
    assert.equal(flavor.get('night_owl'), 'The cabinet glows brightest after 22:00.');
    // 999 no está en ningún sitio: el flavor se pierde, el atributo se queda.
    assert.equal(flavor.get('explorer'), '');
    assert.equal(sheet.attributes.find((a) => a.id === 'explorer')?.score, 9);
    assert.equal(sheet.level.level, 26);

    // Firma: siempre los tres del resumen; el rótulo solo si cuadra.
    assert.deepEqual(
      sheet.signatureGames.map((game) => [game.title, game.fact.value, game.caption]),
      [
        ['Elden Ring', 60, 'The Lands Between are your second home.'],
        ['Hades', 20, ''],
        ['Halo', 6, ''],
      ],
    );

    assert.equal(sheet.nemesis?.name, 'Halo');
    assert.equal(sheet.nemesis?.fact.value, 6);
    assert.equal(sheet.nemesis?.title, 'The one that got away');
    assert.equal(sheet.soulmate?.secondary?.id, 'genre.role_playing_rpg.finish_rate');

    // La misión: plan.2 está en la lista; 103h 30m es su HLTB (lo vio el modelo).
    assert.equal(sheet.nextQuest?.title, 'Persona 5 Royal');
    assert.equal(sheet.nextQuest?.gameId, 'p2');
    assert.equal(sheet.nextQuest?.hltbMain, 103.5);
  });

  it('la siguiente misión se cae si no está en la lista o inventa una cifra', () => {
    const outside = parsePlayerDnaResponse(
      fullResponse({ nextQuest: { planId: 'plan.99', text: 'Play it.' } }),
      summary.facts,
      context,
    );
    assert.equal(outside?.sheet?.nextQuest, null);
    const byTitle = parsePlayerDnaResponse(
      fullResponse({ nextQuest: { planId: 'Celeste', text: 'Play it.' } }),
      summary.facts,
      context,
    );
    assert.equal(byTitle?.sheet?.nextQuest, null);
    const invented = parsePlayerDnaResponse(
      fullResponse({ nextQuest: { planId: 'plan.1', text: 'Only 77h to the summit.' } }),
      summary.facts,
      context,
    );
    assert.equal(invented?.sheet?.nextQuest, null);
    // Sin Plan no hay nada que elegir.
    const noPlan = buildPlayerDnaSummary(library());
    const withoutPlan = parsePlayerDnaResponse(fullResponse(), noPlan.facts, sheetContext(noPlan));
    assert.equal(withoutPlan?.sheet?.nextQuest, null);
  });

  it('una pieza mal formada no tumba el perfil; sin contexto no hay ficha (prompt v1)', () => {
    const broken = parsePlayerDnaResponse(
      fullResponse({ attributes: 'nope', signatureGames: 7, nemesis: [], nextQuest: 'x' }),
      summary.facts,
      context,
    );
    assert.ok(broken?.sheet);
    assert.ok(broken.sheet.attributes.every((attribute) => attribute.flavor === ''));
    assert.equal(broken.sheet.signatureGames.length, 3);
    assert.equal(broken.sheet.nemesis?.title, '');
    assert.equal(broken.sheet.nemesis?.fact.id, 'drop.nemesis_hours');
    assert.equal(broken.sheet.nextQuest, null);

    const legacy = parsePlayerDnaResponse(fullResponse(), summary.facts);
    assert.ok(legacy);
    assert.equal('sheet' in legacy, false);
  });
});
