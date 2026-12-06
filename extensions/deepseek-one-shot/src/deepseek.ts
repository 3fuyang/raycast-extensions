import { clearTimeout, setTimeout } from "node:timers";
import { TextDecoder } from "node:util";
import { isUint8Array } from "node:util/types";

import { withLiveSources } from "./citations";
import { systemPromptFor } from "./conversation";
import type { ChatRequest } from "./conversation";
import { isList, isRecord } from "./records";
import { parseUsage } from "./usage";
import type { TokenUsage } from "./usage";

export type ReplyProgress = { phase: "thinking" } | { phase: "searching" } | { phase: "answer"; text: string };
export type ReplyEvent = ReplyProgress | { phase: "usage"; usage: TokenUsage };

const endpoint = "https://api.deepseek.com/chat/completions";
const statusMessages = new Map([
  [400, "DeepSeek rejected this request. Check the prompt length."],
  [401, "DeepSeek rejected the active API key. Edit it or select another key."],
  [402, "The active DeepSeek account has insufficient balance."],
  [403, "The active key cannot access this model."],
  [429, "DeepSeek is rate limiting this key."],
]);

/** DeepSeek emits one JSON event per data line. Network chunks can split a line or a UTF-8 character. */
async function* dataLines(body: NonNullable<Response["body"]>, onChunk: () => void) {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of body) {
    onChunk();
    if (!isUint8Array(chunk)) {
      throw new Error("DeepSeek sent an unreadable response.");
    }
    const lines = (pending + decoder.decode(chunk, { stream: true })).split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("data:")) {
        yield line.slice(5).trim();
      }
    }
  }
  pending += decoder.decode();
  if (pending.startsWith("data:")) {
    yield pending.slice(5).trim();
  }
}

async function readReply(
  lines: AsyncIterable<string>,
  thinking: boolean,
  liveSources: boolean,
  onEvent: (event: ReplyEvent) => void,
) {
  let text = "";
  let finish: string | undefined;
  let announcedThinking = false;
  const annotations: Array<unknown> = [];
  for await (const data of lines) {
    if (!data) {
      continue;
    }
    if (data === "[DONE]") {
      if (!text.trim()) {
        throw new Error("DeepSeek returned no reply.");
      }
      if (finish !== "stop" && finish !== "length") {
        break;
      }
      return { text: liveSources ? withLiveSources(text, annotations) : text, finish };
    }
    let event: unknown;
    try {
      event = JSON.parse(data);
    } catch {
      throw new Error("DeepSeek sent an unreadable response.");
    }
    if (!isRecord(event)) {
      throw new Error("DeepSeek sent an unreadable response.");
    }
    if (event.error) {
      throw new Error("DeepSeek reported an error during the reply.");
    }
    const usage = parseUsage(event.usage);
    if (usage) {
      onEvent({ phase: "usage", usage });
    }
    const choice = isList(event.choices) ? event.choices[0] : undefined;
    if (!isRecord(choice)) {
      continue;
    }
    const delta = isRecord(choice.delta) ? choice.delta : undefined;
    if (liveSources && isList(delta?.annotations)) {
      for (const annotation of delta.annotations) {
        annotations.push(annotation);
      }
    }
    if (thinking && !announcedThinking && !text && delta?.reasoning_content) {
      announcedThinking = true;
      onEvent({ phase: "thinking" });
    }
    if (
      liveSources &&
      !text &&
      isRecord(choice.server_tool_event) &&
      choice.server_tool_event.type === "call_started"
    ) {
      onEvent({ phase: "searching" });
    }
    if (typeof delta?.content === "string" && delta.content) {
      text += delta.content;
      onEvent({ phase: "answer", text });
    }
    if (typeof choice.finish_reason === "string" && choice.finish_reason) {
      finish = choice.finish_reason;
    }
  }
  throw new Error("The reply was interrupted before it finished.");
}

/** Streams the visible answer. Incoming bytes, including DeepSeek keep-alives, reset the idle timeout. */
export async function requestReply(
  key: string,
  { model, reasoningEffort, intent, prompt, liveSources = false }: ChatRequest,
  signal: AbortSignal,
  onEvent: (event: ReplyEvent) => void,
  send: typeof fetch = fetch,
) {
  if (liveSources && (intent !== "validate" || model !== "deepseek-flash")) {
    throw new Error("Live sources require Fact Check with DeepSeek Flash.");
  }
  const thinking = reasoningEffort !== "none";
  const idle = new AbortController();
  const timer = setTimeout(() => idle.abort(new Error("DeepSeek stopped responding.")), 180_000);
  try {
    const response = await send(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPromptFor(intent, liveSources) },
          { role: "user", content: prompt },
        ],
        stream: true,
        stream_options: { include_usage: true },
        ...(liveSources && { tools: [{ type: "deepseek_web_search" }] }),
        thinking: { type: thinking ? "enabled" : "disabled" },
        ...(thinking && { reasoning_effort: reasoningEffort }),
      }),
      signal: AbortSignal.any([signal, idle.signal]),
    });
    if (!response.ok) {
      throw new Error(statusMessages.get(response.status) ?? `DeepSeek returned HTTP ${response.status}. Try again.`);
    }
    if (!response.body) {
      throw new Error("DeepSeek returned an empty response.");
    }
    return await readReply(
      dataLines(response.body, () => timer.refresh()),
      thinking,
      liveSources,
      onEvent,
    );
  } finally {
    clearTimeout(timer);
  }
}
