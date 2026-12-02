import { and, asc, eq } from 'drizzle-orm';
import type { RecapGameInfo, RecapPurchase } from '../../../../../shared/memory/recapFacts';
import { gameMetadata, games, playthroughs, spendEvents } from '../../schema';
import { alive } from '../../store';
import { liveGame, livePlaythrough, liveSpendEvent, type QueryContext } from '../common';

// Lo que el prompt v6 de los recaps sabe de cada juego y de cada compra, más
// allá de los hechos del capítulo (`getMemoryFacts`). SOLO LECTURA: sinopsis,
// géneros, etiquetas, salida, saga, HLTB, origen y las compras fechadas.
//
// Las cachés (`game_metadata`) se leen con `alive()` a secas sobre el juego
// vivo: un juego borrado no aparece en ningún recap porque tampoco tiene
// hechos.

export type RecapContextRows = {
  games: Map<string, RecapGameInfo>;
  purchases: RecapPurchase[];
};

export function getRecapContext(ctx: QueryContext): RecapContextRows {
  const rows = ctx.db
    .select({
      id: games.id,
      title: games.title,
      endless: games.endless,
      genresOverride: games.genresOverride,
      genres: gameMetadata.genres,
      summary: gameMetadata.summary,
      steamTags: gameMetadata.steamTags,
      releaseDate: gameMetadata.releaseDate,
      releaseDatePrecision: gameMetadata.releaseDatePrecision,
      releaseYear: gameMetadata.releaseYear,
      igdbCollections: gameMetadata.igdbCollections,
      hltbMain: gameMetadata.hltbMain,
    })
    .from(games)
    .leftJoin(gameMetadata, and(eq(gameMetadata.gameId, games.id), alive(gameMetadata)))
    .where(liveGame())
    .all();

  // El origen del playthrough más reciente de cada juego (por creación).
  const originRows = ctx.db
    .select({ gameId: playthroughs.gameId, origin: playthroughs.origin })
    .from(playthroughs)
    .where(livePlaythrough())
    .orderBy(asc(playthroughs.syncCreated), asc(playthroughs.id))
    .all();
  const originByGame = new Map<string, string>();
  for (const row of originRows) originByGame.set(row.gameId, row.origin);

  const result = new Map<string, RecapGameInfo>();
  for (const row of rows) {
    const precision = row.releaseDatePrecision;
    let releaseDate: Date | null = row.releaseDate ?? null;
    let releasePrecision: RecapGameInfo['releasePrecision'] =
      releaseDate && (precision === 'day' || precision === 'month' || precision === 'year')
        ? precision
        : releaseDate
          ? 'day'
          : null;
    if (!releaseDate && row.releaseYear) {
      releaseDate = new Date(row.releaseYear, 0, 1);
      releasePrecision = 'year';
    }
    result.set(row.id, {
      gameId: row.id,
      title: row.title,
      summary: row.summary ?? null,
      genres: row.genresOverride ?? row.genres ?? [],
      tags: [...(row.steamTags ?? [])].sort((a, b) => b.votes - a.votes).map((tag) => tag.name),
      releaseDate,
      releasePrecision,
      collections: (row.igdbCollections ?? []).map((collection) => collection.name),
      hltbMain: row.hltbMain ?? null,
      endless: row.endless,
      origin: originByGame.get(row.id) ?? null,
    });
  }

  const purchases = ctx.db
    .select({
      gameId: spendEvents.gameId,
      amount: spendEvents.amount,
      currency: spendEvents.currency,
      occurredAt: spendEvents.occurredAt,
      // A «year» purchase goes in no month (2026-12-02, recapFacts).
      datePrecision: spendEvents.datePrecision,
      // P2-H14: in-game spending too. «Spent» is everything paid for a game;
      // the «Bought …» lines and purchase counts keep to `isPurchase`.
      type: spendEvents.type,
    })
    .from(spendEvents)
    .where(liveSpendEvent())
    .orderBy(asc(spendEvents.occurredAt), asc(spendEvents.id))
    .all();

  return { games: result, purchases };
}
