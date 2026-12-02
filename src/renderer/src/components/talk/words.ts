import {
  CLAUDE_IMAGES_MIN_VERSION,
  type LocalClaudeState,
  type NotebookCall,
  type NotebookNote,
  type NotebookSection,
  type TalkEngine,
  type TalkErrorReason,
} from '../../../../shared/companion';
import { formatDayMonth, formatDayMonthYear } from '../../../../shared/format';
import { lastPlayedDayOf } from '../../../../shared/playDay';

/**
 * «Last played …» de la fila de un juego en Talk: el día de juego (una noche
 * que pasa de medianoche es del día en que empezó, como en Sessions; V13-5),
 * «19 Nov», con el año si no es el de juego de ahora.
 */
export const lastPlayedShort = (at: Date, now: Date): string => {
  const day = lastPlayedDayOf(at);
  return day.getFullYear() === lastPlayedDayOf(now).getFullYear()
    ? formatDayMonth(day)
    : formatDayMonthYear(day);
};

// Las palabras del compañero en la interfaz (§15.10, fase 3): fechas como las
// dice una persona, de dónde sale cada nota, cómo acabó cada pronóstico, qué
// miró en cada respuesta y qué hacer ante cada fallo. Puro: se prueba solo.

export const SECTION_TITLES: Record<NotebookSection, string> = {
  pulls_you_in: 'What pulls you in',
  wears_you_out: 'What wears you out',
  where_you_are: 'Where you are right now',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** «14 September», o «14 September 2025» si no es de este año. */
export function longDay(date: Date, now: Date = new Date()): string {
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** «Today», «Yesterday» o la fecha larga: la lista de conversaciones. */
export function relativeDay(date: Date, now: Date = new Date()): string {
  const start = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(now) - start(date)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return longDay(date, now);
}

/** De dónde sale una nota, en una línea. */
export function noteOrigin(note: NotebookNote, now: Date = new Date()): string {
  const day = longDay(note.originAt, now);
  switch (note.originKind) {
    case 'talk':
      return note.originDetail
        ? `From our talk on ${day}: ${note.originDetail}`
        : `From our talk on ${day}`;
    case 'sessions':
      return note.originDetail
        ? `From your sessions: ${note.originDetail}`
        : `From your sessions, ${day}`;
    case 'user':
      return `You wrote this one yourself, ${day}`;
  }
}

/** Los días sin cambiar ni confirmarse tras los que una nota pregunta si sigue valiendo. */
export const NOTE_STALE_DAYS = 30;

/** Lleva más de NOTE_STALE_DAYS sin cambiar ni confirmarse: se pregunta «Still true?». */
export const noteIsStale = (note: NotebookNote, now: Date = new Date()): boolean =>
  now.getTime() - (note.confirmedAt ?? note.updatedAt).getTime() > NOTE_STALE_DAYS * DAY_MS;

/** «Before 9 November it said:»: la línea de la nota reescrita (sin las comillas). */
export function noteBefore(note: NotebookNote, now: Date = new Date()): string | null {
  if (!note.previousText || !note.replacedAt) return null;
  return `Before ${longDay(note.replacedAt, now)} it said:`;
}

/**
 * El titular del veredicto grande de una respuesta: la postura en palabras
 * fijas y cortas, que caben en una línea de letra grande incluso a 1000 px.
 * La frase del pronóstico va debajo, a tamaño de entradilla.
 */
export const VERDICT_HEADLINES: Record<NotebookCall['stance'], string> = {
  will_like: "You'll like this one.",
  wont_like: 'Probably not for you.',
  unsure: 'Could go either way.',
};

const lowerFirst = (text: string): string =>
  text.length > 1 && /^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;

/**
 * Lo que miró en una respuesta, en una frase: «Searched the library for
 * "x", looked at A and read the notebook.» Sin repetir y con tope.
 */
/**
 * Un resumen de herramienta (lo escribe el main) con las palabras de la
 * orilla: lo que sabe de ti son «its notes», no «the notebook».
 */
export const rewordSummary = (summary: string): string =>
  summary.replace(/\bthe notebook\b/g, 'its notes').replace(/\bThe notebook\b/g, 'Its notes');

const joinSummaries = (summaries: readonly string[], max: number): string | null => {
  const unique = [...new Set(summaries.filter((s) => s.trim() !== '').map(rewordSummary))];
  if (unique.length === 0) return null;
  const shown = unique.slice(0, max);
  const rest = unique.length - shown.length;
  const parts = shown.map((s, index) => (index === 0 ? s : lowerFirst(s)));
  if (rest > 0) parts.push(`${rest} more ${rest === 1 ? 'thing' : 'things'}`);
  return parts.length === 1
    ? parts[0]!
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`;
};

export function lookedAtLine(summaries: readonly string[], max = 6): string | null {
  const sentence = joinSummaries(summaries, max);
  return sentence ? `${sentence}.` : null;
}

/** Páginas de la web como mucho bajo una respuesta. */
export const WEB_SOURCES_SHOWN = 8;

/**
 * Las páginas de la web de una respuesta, para enseñar: sin repetir, solo
 * http/https (lo guardado ya viene saneado; se vuelve a mirar por si acaso),
 * con su sitio y con tope.
 */
export function webSourcesOf(
  sources: readonly { title: string; url: string }[],
  max = WEB_SOURCES_SHOWN,
): { title: string; url: string; site: string }[] {
  const out: { title: string; url: string; site: string }[] = [];
  const seen = new Set<string>();
  for (const source of sources) {
    if (out.length >= max) break;
    let url: URL;
    try {
      url = new URL(source.url);
    } catch {
      continue;
    }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || seen.has(url.href)) continue;
    seen.add(url.href);
    const site = url.hostname.replace(/^www\./, '');
    out.push({ title: source.title.trim() || site, url: url.href, site });
  }
  return out;
}

/** Cuántas páginas distintas leyó una respuesta, dicho como en su chip. */
export const pagesReadLine = (count: number): string =>
  `${count} ${count === 1 ? 'page' : 'pages'} read, listed on the sand`;

/** Los verbos de los resúmenes de herramientas, en presente: «Looked at» → «Looking at». */
const PRESENT: Record<string, string> = {
  Searched: 'Searching',
  Looked: 'Looking',
  Checked: 'Checking',
  Read: 'Reading',
  Wrote: 'Writing',
  Rewrote: 'Rewriting',
  Confirmed: 'Confirming',
  Removed: 'Removing',
  Recorded: 'Recording',
  Marked: 'Marking',
  Noted: 'Noting',
  Showed: 'Showing',
  Used: 'Using',
};

export function presentTense(summary: string): string {
  const [first, ...rest] = summary.split(' ');
  const verb = first ? PRESENT[first] : undefined;
  return verb ? [verb, ...rest].join(' ') : summary;
}

/** Lo que se sabe del turno mientras aún no escribe. */
export type ActivityState = {
  /** El motor que contesta: el del turno si ya empezó, si no el del ajuste. */
  readonly engine: 'api-key' | 'local-claude' | null;
  /** Si el motor ya dijo algo (su modelo) o el turno ya empezó en el main. */
  readonly modelKnown: boolean;
  /** El resumen de la última herramienta, si hubo. */
  readonly lastTool: string | null;
};

/**
 * Lo que está haciendo AHORA mientras aún no escribe, en una frase corta:
 * arrancando, pensando o el paso en curso en presente («Searching the
 * library…»). Las del cuaderno se dicen como lo que son. Cuando llega el
 * texto pasa a `lookedAtLine`.
 */
export function activityPhrase(state: ActivityState): string {
  if (state.lastTool) {
    const tool = rewordSummary(state.lastTool.replace(/ \(failed\)$/, ''));
    if (/^(Wrote|Rewrote) a note$/.test(tool)) return 'Writing a note…';
    if (/^Recorded a call\b/.test(tool)) return 'Writing down its call…';
    return `${presentTense(tool)}…`;
  }
  if (state.modelKnown) return 'Thinking…';
  if (state.engine === 'local-claude') return 'Starting Claude Code on this PC…';
  if (state.engine === 'api-key') return 'Reaching Claude…';
  return 'Thinking…';
}

/** El nombre de un modelo para la persona: «Claude Opus 5.5»; uno desconocido, tal cual. */
export function modelName(id: string): string {
  const known: Record<string, string> = {
    'claude-opus-5-5': 'Claude Opus 5.5',
    'claude-fable-5-2': 'Claude Fable 5.2',
    'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  };
  return known[id] ?? id;
}

export type ErrorAction = 'settings_talk' | 'settings_keys' | 'retry' | 'new_talk' | null;

/** El Claude Code de este PC no puede recibir imágenes (o no está comprobado que pueda). */
export const CLAUDE_IMAGES_UNSUPPORTED = "This Claude Code version can't take pictures.";

/**
 * Si al adjuntar hay que decir que el Claude Code de este PC no puede con
 * imágenes: la frase entera, o null si se puede (o si contesta la API).
 */
export function picturesBlockedLine(
  engine: 'api-key' | 'local-claude' | null,
  state: LocalClaudeState | null,
): string | null {
  if (engine !== 'local-claude' || !state || state.state !== 'found') return null;
  const parts = (version: string): number[] =>
    version.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const have = parts(state.version);
  const need = parts(CLAUDE_IMAGES_MIN_VERSION);
  for (let i = 0; i < Math.max(have.length, need.length); i++) {
    const diff = (have[i] ?? 0) - (need[i] ?? 0);
    if (diff > 0) return null;
    if (diff < 0) {
      return `${CLAUDE_IMAGES_UNSUPPORTED} Pictures need Claude Code ${CLAUDE_IMAGES_MIN_VERSION} or later (this PC has ${state.version}): run \`claude update\` in a terminal, or switch Talk to your API key.`;
    }
  }
  return null;
}

/** Un fallo en una frase llana y la única acción que lo arregla. */
export function errorCopy(reason: TalkErrorReason): { text: string; action: ErrorAction } {
  switch (reason) {
    case 'no_key':
      return { text: "There's no Anthropic API key on this PC yet.", action: 'settings_keys' };
    case 'bad_key':
      return { text: 'Anthropic turned the API key down.', action: 'settings_keys' };
    case 'rate_limited':
      return { text: 'Anthropic asked to slow down for a moment.', action: 'retry' };
    case 'overloaded':
      return { text: 'Claude is busy right now.', action: 'retry' };
    case 'network':
      return { text: "Couldn't reach Anthropic. Check the connection.", action: 'retry' };
    case 'refused':
      return { text: 'Claude declined to answer this one.', action: null };
    case 'too_long':
      return { text: 'This talk has grown too long to continue.', action: 'new_talk' };
    case 'claude_missing':
      return { text: "Claude Code isn't installed on this PC.", action: 'settings_talk' };
    case 'claude_too_old':
      return {
        text: 'Claude Code on this PC is too old. Run `claude update` in a terminal.',
        action: 'retry',
      };
    case 'claude_unsupported':
      return {
        text: "This PC's Claude Code can't be started from Afterplay.",
        action: 'settings_talk',
      };
    case 'claude_signed_out':
      return {
        text: 'Claude Code on this PC is signed out. Run `claude` in a terminal and sign in.',
        action: 'retry',
      };
    case 'claude_model_rejected':
      return {
        text: "Claude Code couldn't use the model chosen in Talk settings. Your Claude plan may not include it: pick another one, or let Claude Code choose.",
        action: 'settings_talk',
      };
    case 'claude_images_unsupported':
      return {
        text: `${CLAUDE_IMAGES_UNSUPPORTED} Run \`claude update\` in a terminal, or switch Talk to your API key to send pictures.`,
        action: 'settings_talk',
      };
    case 'too_many_images':
      return {
        text: 'This talk has as many pictures as Claude can take in one message. Start a new talk to show more.',
        action: 'new_talk',
      };
    case 'image_missing':
      return { text: 'A picture is no longer there. Add it again.', action: null };
    case 'connector_failed':
      return { text: "Claude Code couldn't reach Afterplay's library tools.", action: 'retry' };
    case 'talk_off':
      return { text: 'Talk is turned off on this PC.', action: 'settings_talk' };
    case 'busy':
      return { text: 'Wait for the answer before saying more.', action: null };
    case 'not_found':
      return { text: 'That talk is gone.', action: 'new_talk' };
    case 'empty':
      return { text: 'Say something first.', action: null };
    case 'rejected':
    case 'engine_failed':
      return { text: 'The answer failed partway.', action: 'retry' };
  }
}

export const ERROR_ACTION_LABELS: Record<Exclude<ErrorAction, null>, string> = {
  settings_talk: 'Open Talk settings',
  settings_keys: 'Open Settings → Integrations',
  retry: 'Try again',
  new_talk: 'Start a new talk',
};

/** El estado del Claude Code de este PC, en una frase y su color. */
export function localClaudeLine(state: LocalClaudeState | null): {
  text: string;
  tone: 'ok' | 'warn';
  command?: string;
} {
  if (!state) return { text: 'Not checked yet.', tone: 'warn' };
  switch (state.state) {
    case 'found':
      return { text: `Claude Code ${state.version} found, signed in.`, tone: 'ok' };
    case 'signed_out':
      return {
        text: `Claude Code ${state.version} found, but signed out. Sign in from a terminal, then check again:`,
        tone: 'warn',
        command: 'claude',
      };
    case 'too_old':
      return {
        text: `Claude Code ${state.version} is too old (Afterplay needs ${state.minimum} or later). Update it from a terminal:`,
        tone: 'warn',
        command: 'claude update',
      };
    case 'missing':
      return { text: 'Claude Code was not found on this PC.', tone: 'warn' };
    case 'unsupported':
      return { text: state.detail, tone: 'warn' };
  }
}

/**
 * La marca del motor elegido en Settings → Talk (TLK-H19): «In use» solo si
 * puede contestar ya; elegido sin poder (Claude Code sin instalar, sin
 * clave), lo dice en vez de presumir.
 */
export const engineBadge = (ready: boolean): string => (ready ? 'In use' : 'Chosen, not ready yet');

/**
 * Por qué contesta un motor que no es el elegido (REC-H12): el elegido no está
 * listo y el otro sí. Null si contesta el elegido.
 */
export const engineFallbackLine = (chosen: TalkEngine, inUse: TalkEngine): string | null => {
  if (chosen === inUse) return null;
  return inUse === 'api-key'
    ? 'Claude Code isn’t ready on this PC, so Talk uses your API key. It goes back to Claude Code by itself once that is ready.'
    : 'There is no API key yet, so Talk uses the Claude Code on this PC. It goes back to the API key by itself once you add one.';
};

/**
 * La línea bajo la caja: quién contestará AHORA (TLK-H19). El modelo de un
 * turno o de la charla solo vale si fue con el mismo motor que está elegido
 * ahora; si no, el del ajuste (o ninguno: «Claude Code's choice»). Antes
 * mezclaba el modelo guardado de una charla hecha con la API con el motor
 * local: «Claude Fable 5.2, through the Claude Code on this PC».
 */
export function engineLine(input: {
  engine: TalkEngine;
  apiModel: string;
  localModel: string;
  webSearch: boolean;
  turn: { engine: TalkEngine | null; model: string | null } | null;
  conversation: { engine: TalkEngine; model: string | null } | null;
}): string {
  const { engine } = input;
  const answering =
    (input.turn?.engine === engine ? input.turn.model : null) ??
    (input.conversation?.engine === engine ? input.conversation.model : null) ??
    (engine === 'api-key'
      ? input.apiModel
      : input.localModel !== 'default'
        ? input.localModel
        : null);
  const who = answering ? `${modelName(answering)}, ` : '';
  const reads = input.webSearch
    ? 'It reads your library and its notes, and can search the web.'
    : 'It reads your library and its notes, nothing else.';
  return engine === 'local-claude'
    ? `${who ? `${who}through` : 'Runs on'} the Claude Code on this PC. ${reads}`
    : `${who ? `${who}with` : 'Runs with'} your Anthropic API key. ${reads}`;
}
