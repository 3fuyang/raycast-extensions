import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

import { intents } from "./conversation";
import type { ChatRequest, Session, SessionSummary, Turn } from "./conversation";
import { isRecord } from "./records";
import type { TokenUsage } from "./usage";

const sessionWithUsage = `
  SELECT s.*, COUNT(u.attempt) AS requests, COUNT(u.input_tokens) AS reports,
    COALESCE(SUM(u.input_tokens), 0) AS inputTokens, COALESCE(SUM(u.output_tokens), 0) AS outputTokens,
    SUM(u.cached_input_tokens) AS cachedInputTokens, COUNT(u.cached_input_tokens) AS cacheReports,
    SUM(u.reasoning_tokens) AS reasoningTokens, COUNT(u.reasoning_tokens) AS reasoningReports
  FROM sessions s LEFT JOIN request_usage u ON u.session_id = s.id`;

function isSessionSummary(row: unknown): row is SessionSummary {
  return (
    isRecord(row) &&
    typeof row.id === "string" &&
    typeof row.title === "string" &&
    typeof row.model === "string" &&
    typeof row.intent === "string" &&
    Object.hasOwn(intents, row.intent) &&
    (row.reasoningEffort === "none" ||
      row.reasoningEffort === "low" ||
      row.reasoningEffort === "high" ||
      row.reasoningEffort === "max") &&
    ["updated", "requests", "reports", "inputTokens", "outputTokens", "cacheReports", "reasoningReports"].every(
      (key) => typeof row[key] === "number",
    ) &&
    [row.cachedInputTokens, row.reasoningTokens].every((count) => count === null || typeof count === "number")
  );
}

function readSummary(row: unknown): SessionSummary {
  if (!isSessionSummary(row)) {
    throw new Error("Could not read stored session details.");
  }
  return row;
}

function readTurn(row: unknown): Turn {
  if (
    !isRecord(row) ||
    typeof row.id !== "number" ||
    typeof row.prompt !== "string" ||
    (row.answer !== null && typeof row.answer !== "string") ||
    (row.finish !== null && typeof row.finish !== "string")
  ) {
    throw new Error("Could not read stored exchange.");
  }
  return { id: row.id, prompt: row.prompt, answer: row.answer, finish: row.finish };
}

export class Sessions {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout = 3000;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, intent TEXT NOT NULL, model TEXT NOT NULL, updated INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS turns (
        id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        prompt TEXT NOT NULL, answer TEXT, finish TEXT, attempt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS turns_by_session ON turns(session_id, id);
      CREATE UNIQUE INDEX IF NOT EXISTS one_open_turn ON turns(session_id) WHERE answer IS NULL;
      CREATE TRIGGER IF NOT EXISTS single_exchange BEFORE INSERT ON turns
      WHEN EXISTS (SELECT 1 FROM turns WHERE session_id = NEW.session_id)
      BEGIN SELECT RAISE(ABORT, 'This session already has a prompt.'); END;
    `);
    this.transaction(() => {
      const version = Number(this.db.prepare("PRAGMA user_version").get()?.user_version);
      if (version === 0) {
        this.db.exec(`
          ALTER TABLE sessions ADD COLUMN reasoningEffort TEXT NOT NULL DEFAULT 'none'
            CHECK (reasoningEffort IN ('none', 'low', 'high', 'max'));
          PRAGMA user_version = 1;
        `);
      }
      if (version < 2) {
        this.db.exec(`
          CREATE TABLE request_usage (
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, attempt TEXT NOT NULL,
            input_tokens INTEGER, output_tokens INTEGER, cached_input_tokens INTEGER, reasoning_tokens INTEGER,
            PRIMARY KEY (session_id, attempt)
          );
          INSERT INTO request_usage (session_id, attempt) SELECT session_id, attempt FROM turns;
          PRAGMA user_version = 2;
        `);
      }
    });
  }

  list(): Array<SessionSummary> {
    return this.db
      .prepare(`${sessionWithUsage} GROUP BY s.id ORDER BY s.updated DESC, s.rowid DESC`)
      .all()
      .map(readSummary);
  }

  get(id: string): Session {
    const summary = this.db.prepare(`${sessionWithUsage} WHERE s.id = ? GROUP BY s.id`).get(id);
    if (!summary) {
      throw new Error("This chat no longer exists.");
    }
    const turns = this.db
      .prepare("SELECT id, prompt, answer, finish FROM turns WHERE session_id = ? ORDER BY id")
      .all(id)
      .map(readTurn);
    return { ...readSummary(summary), turns };
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Creates a fresh session and saves its only prompt before sending it. */
  create({ intent, model, reasoningEffort, prompt }: ChatRequest): string {
    if (!prompt.trim()) {
      throw new Error("Enter a message first.");
    }
    return this.transaction(() => {
      const id = randomUUID();
      const excerpt = Array.from(prompt.trim().replaceAll(/\s+/g, " ")).slice(0, 72).join("");
      const title = intent === "chat" ? excerpt : `${intents[intent].title} · ${excerpt}`;
      this.db
        .prepare("INSERT INTO sessions (id, title, intent, model, reasoningEffort, updated) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, title, intent, model, reasoningEffort, Date.now());
      // New sessions use their own ID as the request ID. Older chats keep their original attempt IDs.
      this.db.prepare("INSERT INTO turns (session_id, prompt, attempt) VALUES (?, ?, ?)").run(id, prompt, id);
      this.db.prepare("INSERT INTO request_usage (session_id, attempt) VALUES (?, ?)").run(id, id);
      return id;
    });
  }

  /** A repeated usage event replaces the counts for the same request. */
  recordUsage(id: string, usage: TokenUsage) {
    this.db
      .prepare(`UPDATE request_usage SET input_tokens = ?, output_tokens = ?, cached_input_tokens = ?, reasoning_tokens = ?
                     WHERE session_id = ? AND attempt = session_id`)
      .run(usage.inputTokens, usage.outputTokens, usage.cachedInputTokens, usage.reasoningTokens, id);
  }

  /** Writes the response once, even if completion is delivered twice. */
  finish(id: string, answer: string, reason: string) {
    this.transaction(() => {
      const row = this.db
        .prepare(
          "UPDATE turns SET answer = ?, finish = ? WHERE session_id = ? AND attempt = session_id AND answer IS NULL",
        )
        .run(answer, reason, id);
      if (!row.changes) {
        throw new Error("The chat changed while DeepSeek was replying.");
      }
      this.db.prepare("UPDATE sessions SET updated = ? WHERE id = ?").run(Date.now(), id);
    });
  }

  rename(id: string, title: string) {
    if (!title.trim()) {
      throw new Error("Enter a chat name.");
    }
    this.db.prepare("UPDATE sessions SET title = ? WHERE id = ?").run(title.trim(), id);
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
  }
  close() {
    this.db.close();
  }
}
