import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import { Sessions } from "../src/sessions";
import { sessionTokensLabel } from "../src/usage";

const question = { intent: "chat", model: "deepseek-flash", reasoningEffort: "none", prompt: "Hello" } as const;
const usage = { inputTokens: 7, outputTokens: 2, cachedInputTokens: 3, reasoningTokens: null };

describe.concurrent("chat sessions", () => {
  it("stores each submission separately and accepts only one answer per session", () => {
    const dir = mkdtempSync(join(tmpdir(), "deepseek-session-test-"));
    const path = join(dir, "chats.sqlite");
    let db = new Sessions(path);
    try {
      const first = db.create({ ...question, intent: "summarize", prompt: "A long report." });
      db.finish(first, "A summary.", "stop");
      expect(() => db.finish(first, "Another answer", "length")).toThrow(/changed/);
      db.recordUsage(first, usage);
      db.recordUsage(first, usage);
      db.rename(first, "Weekly report");
      const second = db.create(question);
      expect(second).not.toBe(first);
      db.close();
      db = new Sessions(path);
      expect(db.get(first)).toMatchObject({
        title: "Weekly report",
        intent: "summarize",
        requests: 1,
        reports: 1,
        turns: [{ prompt: "A long report.", answer: "A summary.", finish: "stop" }],
      });
      expect(sessionTokensLabel(db.get(first))).toBe("9 tokens");
      expect(db.get(second)).toMatchObject({ requests: 1, reports: 0, turns: [{ prompt: "Hello", answer: null }] });
      expect(sessionTokensLabel(db.get(second))).toBe("Usage unavailable");
      const writer = new DatabaseSync(path);
      try {
        const insert = writer.prepare(
          "INSERT INTO turns (session_id, prompt, attempt) VALUES (?, 'Follow-up', 'another')",
        );
        for (const id of [first, second]) {
          expect(() => insert.run(id)).toThrow(/already has a prompt/);
        }
      } finally {
        writer.close();
      }
      db.remove(first);
      db.recordUsage(first, usage);
      expect(db.list().map((s) => s.id)).toEqual([second]);
    } finally {
      db.close();
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("keeps a stopped request separate when the same prompt is sent in a new session", () => {
    const db = new Sessions(":memory:");
    try {
      const stopped = db.create(question);
      const next = db.create(question);
      db.finish(next, "Hi!", "length");
      db.recordUsage(stopped, { ...usage, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 });
      expect(sessionTokensLabel(db.get(stopped))).toBe("0 tokens");
      expect(db.get(stopped)).toMatchObject({ requests: 1, turns: [{ answer: null }] });
      expect(sessionTokensLabel(db.get(next))).toBe("Usage unavailable");
      expect(db.get(next)).toMatchObject({ requests: 1, turns: [{ answer: "Hi!", finish: "length" }] });
    } finally {
      db.close();
    }
  });

  it("leaves no session for an empty prompt", () => {
    const db = new Sessions(":memory:");
    try {
      expect(() => db.create({ ...question, prompt: "  " })).toThrow(/enter a message/i);
      expect(db.list()).toEqual([]);
    } finally {
      db.close();
    }
  });

  it.each([0, 1, 2])("preserves multi-turn history and recorded usage from version %i", (version) => {
    const dir = mkdtempSync(join(tmpdir(), "deepseek-migration-"));
    const path = join(dir, "chats.sqlite");
    try {
      const legacy = new DatabaseSync(path);
      try {
        legacy.exec(`
          CREATE TABLE sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, intent TEXT NOT NULL, model TEXT NOT NULL, updated INTEGER NOT NULL);
          CREATE TABLE turns (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, prompt TEXT NOT NULL, answer TEXT, finish TEXT, attempt TEXT NOT NULL);
          INSERT INTO sessions VALUES ('legacy', 'Old chat', 'chat', 'deepseek-v4-pro', 123);
          INSERT INTO turns VALUES (1, 'legacy', 'Hello', 'Hi', 'stop', 'first'), (2, 'legacy', 'One more', NULL, NULL, 'second');
        `);
        if (version >= 1) {
          legacy.exec(
            "ALTER TABLE sessions ADD COLUMN reasoningEffort TEXT NOT NULL DEFAULT 'high'; PRAGMA user_version = 1",
          );
        }
        if (version === 2) {
          legacy.exec(`
          CREATE TABLE request_usage (
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, attempt TEXT NOT NULL,
            input_tokens INTEGER, output_tokens INTEGER, cached_input_tokens INTEGER, reasoning_tokens INTEGER,
            PRIMARY KEY (session_id, attempt)
          );
          INSERT INTO request_usage VALUES ('legacy','first',7,2,3,NULL), ('legacy','second',NULL,NULL,NULL,NULL);
          PRAGMA user_version = 2;
        `);
        }
      } finally {
        legacy.close();
      }
      const db = new Sessions(path);
      try {
        const archived = db.get("legacy");
        expect(archived).toMatchObject({
          title: "Old chat",
          model: "deepseek-v4-pro",
          reasoningEffort: version === 0 ? "none" : "high",
          requests: 2,
          reports: version === 2 ? 1 : 0,
          turns: [
            { prompt: "Hello", answer: "Hi" },
            { prompt: "One more", answer: null },
          ],
        });
        expect(sessionTokensLabel(archived)).toBe(version === 2 ? "9 tokens (partial)" : "Usage unavailable");
        expect(() => db.finish("legacy", "Late reply", "stop")).toThrow(/changed/);
        db.recordUsage("legacy", usage);
        db.create(question);
        expect(db.get("legacy")).toEqual(archived);
      } finally {
        db.close();
      }
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
