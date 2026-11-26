import { asc, desc, eq } from 'drizzle-orm';
import type { TalkMessageRole } from '../../../../../shared/companion';
import {
  buildSnippet,
  countWords,
  findRanges,
  foldText,
  plainText,
  queryWords,
  type TextRange,
} from '../../../../../shared/talkSearch';
import { localTalkConversations, localTalkMessages } from '../../schema';
import type { QueryContext } from '../common/context';
import type { TalkConversation } from './conversations';

// Buscar en las conversaciones de este PC (Talk). Son pocas (cientos), así que
// no hay índice de texto: se recorren de la más reciente a la más antigua, se
// pliega en JS (sin mayúsculas ni tildes: «cancion» encuentra «canción») y se
// para en cuanto hay bastantes. Una conversación casa si TODAS las palabras
// aparecen en ella, cada una en el título o en cualquier mensaje.

/** Resultados como mucho. */
export const SEARCH_RESULTS_MAX = 50;
/** Conversaciones recorridas como mucho (las más recientes). */
export const SEARCH_SCAN_MAX = 500;

export interface ConversationSearchHit {
  readonly conversation: TalkConversation;
  /** Dónde está la mejor coincidencia: el título si las tiene todas; si no, el mensaje. */
  readonly matchIn: 'title' | TalkMessageRole;
  /** El mensaje con la mejor coincidencia (más palabras; a igualdad, el primero). */
  readonly messageId: string | null;
  /** Texto plano alrededor de la primera coincidencia de ese mensaje ('' si ninguno casa). */
  readonly snippet: string;
  readonly snippetRanges: TextRange[];
  readonly titleRanges: TextRange[];
  /** Mensajes que contienen al menos una de las palabras. */
  readonly messageMatches: number;
}

export function searchConversations(
  ctx: QueryContext,
  query: string,
  options: { readonly limit?: number; readonly scan?: number } = {},
): ConversationSearchHit[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const limit = options.limit ?? SEARCH_RESULTS_MAX;
  const candidates = ctx.db
    .select()
    .from(localTalkConversations)
    .orderBy(desc(localTalkConversations.lastActivityAt), desc(localTalkConversations.id))
    .limit(options.scan ?? SEARCH_SCAN_MAX)
    .all();

  const hits: ConversationSearchHit[] = [];
  for (const conversation of candidates) {
    if (hits.length >= limit) break;
    const titleFolded = foldText(conversation.title);
    const found = new Set(words.filter((word) => titleFolded.includes(word)));
    const messages = ctx.db
      .select({
        id: localTalkMessages.id,
        role: localTalkMessages.role,
        text: localTalkMessages.text,
      })
      .from(localTalkMessages)
      .where(eq(localTalkMessages.conversationId, conversation.id))
      .orderBy(asc(localTalkMessages.position))
      .all();

    let best: { id: string; role: TalkMessageRole; plain: string; count: number } | null = null;
    let messageMatches = 0;
    for (const message of messages) {
      const plain = plainText(message.text);
      const folded = foldText(plain);
      const count = countWords(folded, words);
      if (count === 0) continue;
      messageMatches += 1;
      for (const word of words) if (folded.includes(word)) found.add(word);
      if (!best || count > best.count) best = { id: message.id, role: message.role, plain, count };
    }
    if (found.size < words.length) continue;

    const titleRanges = findRanges(conversation.title, words);
    const titleHasAll = countWords(titleFolded, words) === words.length;
    const snippet = best
      ? buildSnippet(best.plain, findRanges(best.plain, words))
      : { text: '', ranges: [] };
    hits.push({
      conversation,
      matchIn: titleHasAll || !best ? 'title' : best.role,
      messageId: best?.id ?? null,
      snippet: snippet.text,
      snippetRanges: snippet.ranges,
      titleRanges,
      messageMatches,
    });
  }
  return hits;
}
