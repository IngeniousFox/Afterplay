// Consultas 2.0 del compañero «Talk» (AFTERPLAY-2.0.md §7.4 «Compañero»): el
// cuaderno y los pronósticos (sincronizan) y las conversaciones (locales).

export {
  addNote,
  confirmNote,
  getNote,
  listNotes,
  removeNote,
  rewriteNote,
  type AddNoteInput,
  type RewriteNoteInput,
} from './notebook';
export {
  EXTERNAL_ID_PATTERN,
  applyRuleResolution,
  attachCallToGame,
  markCallsFollowedUp,
  mergeRepeatedOpenCalls,
  getCall,
  listCalls,
  recordCall,
  removeCall,
  resolveCall,
  type CallsPage,
  type ListCallsOptions,
  type RecordCallInput,
  type RecordCallResult,
  type ResolveCallInput,
  type ResolveCallResult,
} from './calls';
export {
  appendMessage,
  conversationExists,
  conversationImages,
  conversationTools,
  countMessages,
  createConversation,
  updateConversationEngine,
  deleteConversation,
  getConversation,
  getMessage,
  referencedImageFiles,
  listConversations,
  renameConversation,
  updateMessageTools,
  type AppendMessageInput,
  type CreateConversationInput,
  type TalkConversation,
  type TalkMessage,
} from './conversations';
export {
  SEARCH_RESULTS_MAX,
  SEARCH_SCAN_MAX,
  searchConversations,
  type ConversationSearchHit,
} from './search';
