import { isRecord } from "./records";

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number | null;
  reasoningTokens: number | null;
}

export interface SessionUsage extends TokenUsage {
  requests: number;
  reports: number;
  cacheReports: number;
  reasoningReports: number;
}

function tokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Cache hits are part of the input count, and reasoning is part of the output count. */
export function parseUsage(raw: unknown): TokenUsage | undefined {
  if (!isRecord(raw)) {
    return;
  }
  const inputTokens = tokenCount(raw.prompt_tokens);
  const outputTokens = tokenCount(raw.completion_tokens);
  if (inputTokens === null || outputTokens === null) {
    return;
  }
  return {
    inputTokens,
    outputTokens,
    cachedInputTokens:
      tokenCount(raw.prompt_cache_hit_tokens) ??
      (isRecord(raw.prompt_tokens_details) ? tokenCount(raw.prompt_tokens_details.cached_tokens) : null),
    reasoningTokens: isRecord(raw.completion_tokens_details)
      ? tokenCount(raw.completion_tokens_details.reasoning_tokens)
      : null,
  };
}

export function sessionTokensLabel(stats: SessionUsage) {
  if (!stats.reports) {
    return "Usage unavailable";
  }
  const total = (stats.inputTokens + stats.outputTokens).toLocaleString();
  return stats.reports === stats.requests ? `${total} tokens` : `${total} tokens (partial)`;
}
