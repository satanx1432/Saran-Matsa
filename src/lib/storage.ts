/**
 * Shared localStorage utilities for the Maverick frontend.
 * Consolidates duplicated storage access patterns, thread management,
 * and trait persistence logic.
 */

// ---------------------------------------------------------------------------
// Storage Keys
// ---------------------------------------------------------------------------

export const STORAGE_KEYS = {
  THREADS_UNIFIED: "maverick_chat_threads_unified",
  THREADS_LEGACY: "maverick_chat_threads",
  ACTIVE_THREAD_ID: "maverick_unified_active_thread_id",
  TRAITS: "maverick_adaptive_traits",
  TRAITS_LEGACY: "hasex_adaptive_traits",
  JOURNAL_HISTORY: "maverick_journal_history",
  EVALUATION: "hasex_evaluation",
  RAG_EMBEDDING_KEY: "rag_embedding_key",
  RAG_VECTOR_DB_KEY: "rag_vector_db_key",
  RAG_LLM_KEY: "rag_llm_key",
} as const;

// ---------------------------------------------------------------------------
// Generic Safe Accessors
// ---------------------------------------------------------------------------

/** Safely reads and parses JSON from localStorage. Returns `null` on failure. */
export function getStorageJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Writes a value as JSON to localStorage. */
export function setStorageJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

// ---------------------------------------------------------------------------
// Traits
// ---------------------------------------------------------------------------

export interface Traits {
  action: number;
  persistence: number;
  discipline: number;
  awareness: number;
  courage: number;
  learning: number;
}

export const DEFAULT_TRAITS: Traits = {
  action: 0.50,
  persistence: 0.50,
  discipline: 0.50,
  awareness: 0.50,
  courage: 0.50,
  learning: 0.50,
};

/** Clamps a trait value to [0, 1]. */
export function clampTrait(value: number): number {
  return Math.max(0.0, Math.min(1.0, value));
}

/** Applies partial trait updates to a traits object, clamping each result. */
export function applyTraitUpdates(base: Traits, updates: Partial<Traits>): Traits {
  const result = { ...base };
  for (const [key, delta] of Object.entries(updates)) {
    const k = key as keyof Traits;
    if (result[k] !== undefined && typeof delta === "number") {
      result[k] = clampTrait(result[k] + delta);
    }
  }
  return result;
}

/** Loads traits from localStorage (checks both current and legacy keys). */
export function loadTraits(): Traits {
  const saved = getStorageJson<Traits>(STORAGE_KEYS.TRAITS)
    || getStorageJson<Traits>(STORAGE_KEYS.TRAITS_LEGACY);
  return saved || DEFAULT_TRAITS;
}

/** Persists traits to both current and legacy localStorage keys. */
export function saveTraits(traits: Traits): void {
  setStorageJson(STORAGE_KEYS.TRAITS, traits);
  setStorageJson(STORAGE_KEYS.TRAITS_LEGACY, traits);
}

// ---------------------------------------------------------------------------
// Chat Threads
// ---------------------------------------------------------------------------

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  logoSvg?: string;
  image?: string;
  engineResult?: any;
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string;
  channel: "diagnostic" | "cascade";
  mode: "learn" | "code" | "brainstorm" | "journal";
  messages: ChatMessage[];
}

/** Loads threads from localStorage (checks both unified and legacy keys). */
export function loadThreads(): ChatThread[] {
  const threads = getStorageJson<ChatThread[]>(STORAGE_KEYS.THREADS_UNIFIED)
    || getStorageJson<ChatThread[]>(STORAGE_KEYS.THREADS_LEGACY);
  return threads || [];
}

/** Loads the previously active thread ID. */
export function loadActiveThreadId(): string | null {
  return localStorage.getItem(STORAGE_KEYS.ACTIVE_THREAD_ID);
}

/** Persists threads and active thread ID to localStorage. */
export function saveThreads(threads: ChatThread[], activeId: string): void {
  setStorageJson(STORAGE_KEYS.THREADS_UNIFIED, threads);
  setStorageJson(STORAGE_KEYS.THREADS_LEGACY, threads);
  localStorage.setItem(STORAGE_KEYS.ACTIVE_THREAD_ID, activeId);
}

/**
 * Resolves which thread should be active from a loaded thread list.
 * Returns `{ threads, activeId, channel, mode }` ready to set in state.
 */
export function resolveActiveThread(threads: ChatThread[]): {
  activeId: string;
  channel: "diagnostic" | "cascade";
  mode: "learn" | "code" | "brainstorm" | "journal";
} | null {
  if (threads.length === 0) return null;

  const savedActiveId = loadActiveThreadId();
  if (savedActiveId) {
    const found = threads.find(t => t.id === savedActiveId);
    if (found) {
      return {
        activeId: savedActiveId,
        channel: found.channel || "cascade",
        mode: found.mode || "learn",
      };
    }
  }

  // Default to first thread
  return {
    activeId: threads[0].id,
    channel: threads[0].channel || "cascade",
    mode: threads[0].mode || "learn",
  };
}

// ---------------------------------------------------------------------------
// Timer Formatting
// ---------------------------------------------------------------------------

/** Formats seconds into MM:SS display string. */
export function formatTimer(secs: number): string {
  const mins = Math.floor(secs / 60);
  const remainder = secs % 60;
  return `${mins.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`;
}
