/**
 * Shared server utilities for the Maverick OS backend.
 * Consolidates duplicated patterns: API key validation, model cascade execution,
 * LLM response parsing, and journal score calculation.
 */

// ---------------------------------------------------------------------------
// API Key Validation
// ---------------------------------------------------------------------------

const PLACEHOLDER_KEYS = [
  "MY_NVIDIA_API_KEY",
  "MY_RAG_LLM_API_KEY",
  "MY_RAG_API_KEY",
  "MY_SPEECH_TO_TEXT_API_KEY",
  "MY_SYNTHETIC_DATA_API_KEY",
  "MY_RAG_SYSTEM_2_API_KEY",
  "MY_RAG_SYSTEM_3_API_KEY",
];

/** Returns the resolved NVIDIA/LLM API key or `null` if none is configured. */
export function getNvidiaApiKey(): string | null {
  const key = process.env.NVIDIA_API_KEY || process.env.RAG_LLM_API_KEY || "";
  if (!key || PLACEHOLDER_KEYS.includes(key)) return null;
  return key;
}

/** Returns the resolved RAG LLM key (same sources, different lookup order). */
export function getRagLlmKey(): string | null {
  const key = process.env.RAG_LLM_API_KEY || process.env.NVIDIA_API_KEY || "";
  if (!key || PLACEHOLDER_KEYS.includes(key)) return null;
  return key;
}

/** Generic helper: returns `true` if the given key is valid (non-empty, not a placeholder). */
export function isApiKeyActive(key: string | undefined | null): boolean {
  if (!key || key === "") return false;
  return !PLACEHOLDER_KEYS.includes(key);
}

// ---------------------------------------------------------------------------
// Model Cascade Execution
// ---------------------------------------------------------------------------

export interface ModelCascadeOptions {
  messages: { role: string; content: string }[];
  apiKey: string;
  models: string[];
  temperature?: number;
  maxTokens?: number;
  responseFormat?: string;
  logPrefix?: string;
}

/**
 * Iterates through a list of models and returns the first successful response.
 * Uses `callNvidiaChatModel` internally.
 * Returns `{ content, model }` on success, or `null` if all models fail.
 */
export async function executeModelCascade(
  options: ModelCascadeOptions,
  callFn: (model: string, messages: any[], apiKey: string, opts: any) => Promise<string>
): Promise<{ content: string; model: string } | null> {
  const prefix = options.logPrefix || "CASCADE";
  for (const model of options.models) {
    try {
      console.log(`${prefix} // Attempting model: ${model}...`);
      const content = await callFn(model, options.messages, options.apiKey, {
        temperature: options.temperature ?? 0.4,
        responseFormat: options.responseFormat,
      });
      if (content && content.trim().length > 0) {
        console.log(`${prefix} // Model [${model}] succeeded.`);
        return { content, model };
      }
    } catch (err: any) {
      console.warn(`${prefix} // Model [${model}] failed: ${err?.message || err}. Trying next...`);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// LLM Response Parsing
// ---------------------------------------------------------------------------

/**
 * Strips markdown code-block wrappers from LLM responses and returns clean text.
 * Handles ```json, ```typescript, etc.
 */
export function stripMarkdownCodeBlock(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    // Remove opening fence (with optional language tag)
    cleaned = cleaned.replace(/^```[a-zA-Z]*\n?/, "");
    // Remove closing fence
    cleaned = cleaned.replace(/\n?```$/, "");
  }
  return cleaned.trim();
}

/**
 * Parses a JSON string from an LLM response, stripping code blocks first.
 * Throws if parsing fails.
 */
export function parseLlmJsonResponse<T = any>(text: string): T {
  const cleaned = stripMarkdownCodeBlock(text);
  return JSON.parse(cleaned);
}

// ---------------------------------------------------------------------------
// Journal Fallback Score Calculation
// ---------------------------------------------------------------------------

export interface JournalSections {
  section1?: string[];
  section2?: string[];
  section3?: string[];
  section4?: string[];
  section5?: string[];
  section6?: string[];
  section7?: string[];
}

export interface JournalEvaluation {
  performanceScore: number;
  procrastinationLevel: string;
  behaviorPatternTag: string;
  keyWeakness: string;
  keyStrength: string;
  tomorrowFocusRule: string;
  structuredBehaviorParagraph: string;
  terminalOutputText: string;
}

/** Computes a deterministic journal evaluation from section data (used as LLM fallback). */
export function computeJournalFallbackEvaluation(sections: JournalSections): JournalEvaluation {
  const winsCount = sections.section1?.length || 0;
  const procrastinationsCount = sections.section2?.length || 0;
  const mistakesCount = sections.section3?.length || 0;

  let score = 65;
  score += winsCount * 4;
  score -= procrastinationsCount * 8;
  score -= mistakesCount * 10;
  score = Math.max(5, Math.min(100, score));

  const procLevel = procrastinationsCount >= 3 ? "high" : procrastinationsCount >= 2 ? "medium" : "low";
  const patternTags = ["DISCIPLINED_BUILDER", "HIGH_VELOCITY_OPERATOR", "CONTEXT_SWITCHER", "COGNITIVE_DRIFTER", "ACQUISITIVE_STUDENT"];
  const tag = winsCount >= 4 && procrastinationsCount <= 1 ? patternTags[0] : patternTags[2];

  const firstWin = (sections.section1 || []).find((e: string) => e?.trim() !== "") || "Consistent focal progress";
  const firstProc = (sections.section2 || []).find((e: string) => e?.trim() !== "") || "None explicitly tracked";
  const firstMistake = (sections.section3 || []).find((e: string) => e?.trim() !== "") || "no critical errors logged";

  let outputLevel = "Moderate";
  if (winsCount >= 4) outputLevel = "High";
  else if (winsCount <= 1) outputLevel = "Sub-optimal";

  let focusQuality = "Segmented";
  if (procrastinationsCount === 0 && mistakesCount === 0) focusQuality = "Concentrated";
  else if (procrastinationsCount > 2 || mistakesCount > 2) focusQuality = "Intermittent";

  let overallPerformance = "Satisfactory";
  if (score < 50) overallPerformance = "Deficient";
  else if (score < 70) overallPerformance = "Marginal";
  else if (score > 85) overallPerformance = "Exceptional";

  const structuredBehaviorParagraph = `DAILY EVALUATOR REPORT: Daily output level is determined to be ${outputLevel} with ${focusQuality} focus quality. Procrastination is rated ${procLevel.toUpperCase()} due to deferrals on "${firstProc}". Mistakes include "${firstMistake}". The key failure cause is identified as the tendency to delay complex execution segments, which restricted optimal session continuity. The overall performance level is graded as ${overallPerformance} based on these specific behavioral metrics.`;

  return {
    performanceScore: score,
    procrastinationLevel: procLevel,
    behaviorPatternTag: tag,
    keyWeakness: firstProc,
    keyStrength: firstWin,
    tomorrowFocusRule: sections.section5?.[0]
      ? `Attack Tomorrow's primary target with zero warm-up overhead: ${sections.section5[0]}`
      : "Execute early focus blocks blockaded from distractions.",
    structuredBehaviorParagraph,
    terminalOutputText: "Journal completed for today."
  };
}

// ---------------------------------------------------------------------------
// Regex-based Task Type Classification (shared fallback router)
// ---------------------------------------------------------------------------

export type TaskType = "CHAT" | "LEARNING" | "EXECUTION" | "PLANNING" | "CODING" | "RESEARCH" | "CREATIVE";

/** Classifies a user query into a task type using regex patterns (LLM fallback). */
export function classifyTaskTypeByRegex(query: string): { taskType: TaskType; complexity: number } {
  const lower = query.toLowerCase();
  const isCode = /code|programming|bug|write|js|ts|python|css|html|react|svg|logo|build|function|compiler|error|syntax/i.test(lower);
  const isPlan = /plan|brainstorm|strategy|schedule|sequence|design|project|roadmap/i.test(lower);
  const isJournal = /journal|reflect|feeling|mood|thought|diary|review|log/i.test(lower);
  const isStudy = /explain|understand|learn|concept|theory|academic|tutorial/i.test(lower);

  if (isCode) return { taskType: "CODING", complexity: 75 };
  if (isPlan) return { taskType: "PLANNING", complexity: 65 };
  if (isJournal) return { taskType: "EXECUTION", complexity: 40 };
  if (isStudy) return { taskType: "LEARNING", complexity: 55 };
  return { taskType: "CHAT", complexity: 30 };
}

/** Maps a backend TaskType to the client-facing mode string. */
export function taskTypeToClientMode(taskType: TaskType): "learn" | "code" | "brainstorm" | "journal" {
  if (taskType === "CODING" || taskType === "CREATIVE") return "code";
  if (taskType === "PLANNING") return "brainstorm";
  if (taskType === "EXECUTION") return "journal";
  return "learn";
}
