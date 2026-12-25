/** One usage window: which one, how much is used (0 to 100), when it resets. */
export type Window = { kind: string; percentUsed: number; resetsAt?: string }

/** How long the prompt cache lives after a request. */
export type Ttl = '5m' | '1h'

/**
 * The prompt cache as the band last saw it. The optional fields are absent from
 * what a version before 0.3.0 stored.
 */
export type CacheFacts = {
  /** When the main thread last sent a request, clock milliseconds. */
  lastAt: number
  /** How much context the next request re-sends. */
  tokens: number
  /** The model's context window. */
  window: number
  /** The model the next message runs on. */
  model: string | null
  /** The model whose request last wrote or read the cache. */
  heldBy?: string | null
  /** The cache's lifetime; an hour until something says otherwise. */
  ttl?: Ttl
  /** When the engine says the cache expires, 0 when it holds nothing; absent until it has said, and `lastAt` plus `ttl` stands in. */
  expiresAt?: number
  /** The tokens the engine says a cold cache writes again. */
  rewrite?: number
  /** The tokens the last request left in the cache: what the next one should read. */
  cached?: number
  /** The latest miss: the turn it was in, and why. */
  miss?: { turnId: string; why: string }
}

/** The last main-thread turn's input split, in tokens: served by the cache, written to it, uncached; and why it missed the cache, if it did. */
export type LastTurn = { read: number; write: number; input: number; miss?: string }

/**
 * The session's spend: dollars from the engine's own ledger (null where the
 * host keeps none), and the estimated cost of writing again what the cache had held.
 */
export type Spend = { usd: number | null; cold: number }

/** Whether the cache card is open, remembered only for the state it was set in. */
export type Fold = { mode: 'warm' | 'cold'; open: boolean }

/** Which Calm Utility canvas the band draws on, from the person's theme setting. */
export type Tone = 'light' | 'dark'

declare module 'claude-code' {
  interface PluginState {
    usage: { windows: Window[]; cache: CacheFacts | null; last: LastTurn | null; spend: Spend; fold: Fold | null; tone: Tone }
  }
}
