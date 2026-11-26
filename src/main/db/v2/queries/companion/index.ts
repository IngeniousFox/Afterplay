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
  getCall,
  listCalls,
  recordCall,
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
  countMessages,
  createConversation,
  updateConversationEngine,
  deleteConversation,
  getConversation,
  listConversations,
  type AppendMessageInput,
  type CreateConversationInput,
  type TalkConversation,
  type TalkMessage,
} from './conversations';
