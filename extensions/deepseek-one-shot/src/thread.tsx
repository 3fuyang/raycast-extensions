import { Action, ActionPanel, Detail, Form, getPreferenceValues, Icon, useNavigation } from "@raycast/api";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { defaultReasoningEffort, intents } from "./conversation";
import type { ChatRequest, Intent, Session, ThinkingEffort } from "./conversation";
import { requestReply } from "./deepseek";
import type { ReplyProgress } from "./deepseek";
import { keyIcon } from "./icons";
import { KeyManager, useKeyList } from "./key-manager";
import { keys, reportError, sessions } from "./services";
import { UsageMetadata } from "./usage-metadata";

interface Props {
  initial?: Session;
  intent: Intent;
  seed?: string;
  initialShowUsage?: boolean;
}

export function Thread({ initial, intent, seed = "", initialShowUsage = false }: Props) {
  const { push } = useNavigation();
  const [session, setSession] = useState(initial);
  const [messageFocused, setMessageFocused] = useState(true);
  const focusMessage = useCallback(() => setMessageFocused(true), []);
  const blurMessage = useCallback(() => setMessageFocused(false), []);
  const { profiles, reload } = useKeyList();
  const activeName = useMemo(() => profiles?.find((p) => p.active)?.name, [profiles]);
  const [busy, setBusy] = useState(false);
  const [showUsage, setShowUsage] = useState(initialShowUsage);
  const toggleUsage = useCallback(() => setShowUsage((visible) => !visible), []);
  const [progress, setProgress] = useState<ReplyProgress>();
  const visibleProgress = useDeferredValue(progress);
  const request = useRef<AbortController | null>(null);
  const defaults = useMemo(() => initial ?? getPreferenceValues<Preferences>(), [initial]);
  const [model, setModel] = useState<string>(defaults.model ?? "deepseek-flash");
  const [liveSources, setLiveSources] = useState(false);
  const startingEffort = defaultReasoningEffort(model, defaults.reasoningEffort);
  const [thinkingOverride, setThinking] = useState<boolean>();
  const [effortOverride, setEffort] = useState<ThinkingEffort>();
  const thinking = thinkingOverride ?? startingEffort !== "none";
  const effort = effortOverride ?? (startingEffort === "none" ? "high" : startingEffort);
  const chooseModel = useCallback((value: string) => {
    setModel(value);
    if (value !== "deepseek-flash") {
      setLiveSources(false);
    }
  }, []);
  const chooseEffort = useCallback((value: string) => {
    if (value === "low" || value === "high" || value === "max") {
      setEffort(value);
    }
  }, []);
  const last = session?.turns.at(-1);

  useEffect(() => {
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);
  const openKeys = useCallback(() => push(<KeyManager />, () => void reload()), [push, reload]);
  const stop = useCallback(() => request.current?.abort(), []);

  const submit = useCallback(
    async ({ message }: { message: string }) => {
      if (session || request.current) {
        return;
      }
      if (!message.trim()) {
        await reportError("Enter a message", "Type or paste the text you want to send.");
        return;
      }
      const controller = new AbortController();
      request.current = controller;
      setBusy(true);
      try {
        const profile = await keys.active();
        if (controller.signal.aborted) {
          return;
        }
        if (!profile) {
          openKeys();
          return;
        }
        const db = sessions();
        const input: ChatRequest = {
          intent,
          model,
          reasoningEffort: thinking ? effort : "none",
          prompt: message,
          liveSources,
        };
        const id = db.create(input);
        setSession(db.get(id));
        const reply = await requestReply(profile.secret, input, controller.signal, (update) => {
          if (update.phase === "usage") {
            db.recordUsage(id, update.usage);
            if (!controller.signal.aborted) {
              setSession(db.get(id));
            }
          } else if (!controller.signal.aborted) {
            setProgress(update);
          }
        });
        if (controller.signal.aborted) {
          return;
        }
        db.finish(id, reply.text, reply.finish);
        setSession(db.get(id));
      } catch (error) {
        if (!controller.signal.aborted) {
          await reportError("Couldn’t complete the reply", error);
        }
      } finally {
        if (request.current === controller) {
          request.current = null;
          setBusy(false);
          setProgress(undefined);
        }
      }
    },
    [intent, model, thinking, effort, liveSources, openKeys, session],
  );
  const pendingText =
    visibleProgress?.phase === "answer"
      ? visibleProgress.text
      : visibleProgress?.phase === "thinking"
        ? "Thinking…"
        : visibleProgress?.phase === "searching"
          ? "Checking public sources…"
          : "Waiting for DeepSeek…";
  const markdown = useMemo(
    () =>
      session?.turns
        .slice()
        .reverse()
        .map((turn) => {
          const reply = turn.answer ?? (busy ? pendingText : "_No completed response._");
          const note = turn.finish === "length" ? "\n\n_Output limit reached._" : "";
          return `## DeepSeek\n\n${reply}${note}\n\n## You\n\n${turn.prompt.replaceAll(/^/gm, "    ")}`;
        })
        .join("\n\n---\n\n"),
    [busy, pendingText, session],
  );
  if (!session) {
    return (
      <Form
        navigationTitle={intents[intent].title}
        isLoading={busy}
        actions={
          <ActionPanel>
            <Action.SubmitForm
              title="Send to DeepSeek"
              icon={Icon.ArrowUpCircleFilled}
              shortcut={messageFocused ? { modifiers: [], key: "return" } : undefined}
              onSubmit={submit}
            />
            <Action title="Manage API Keys" icon={keyIcon} onAction={openKeys} />
          </ActionPanel>
        }
      >
        <Form.TextArea
          id="message"
          title={intent === "chat" ? "Message" : intent === "validate" ? "Claim" : "Text"}
          placeholder={
            intent === "chat"
              ? "Ask DeepSeek…"
              : intent === "validate"
                ? "Enter a claim or ask whether something is true…"
                : `Text to ${intent}…`
          }
          defaultValue={seed}
          onFocus={focusMessage}
          onBlur={blurMessage}
          info="Press Return to send or Shift+Return for a new line."
          autoFocus
        />
        <Form.Description
          title="API Key"
          text={
            profiles === undefined
              ? "Loading API keys…"
              : activeName
                ? activeName
                : "Add an API key to send your message."
          }
        />
        <Form.Dropdown id="model" title="Model" value={model} onChange={chooseModel}>
          <Form.Dropdown.Item title="DeepSeek Flash" value="deepseek-flash" />
          <Form.Dropdown.Item title="DeepSeek V4 Pro" value="deepseek-v4-pro" />
        </Form.Dropdown>
        {intent === "validate" &&
          (model === "deepseek-flash" ? (
            <Form.Checkbox
              id="liveSources"
              title="Live Sources"
              label="Search public sources"
              value={liveSources}
              onChange={setLiveSources}
              info="Allow DeepSeek to use this claim in web searches and return source links."
            />
          ) : (
            <Form.Description title="Live Sources" text="Choose DeepSeek Flash to search public sources." />
          ))}
        <Form.Checkbox id="thinking" title="Thinking" label="Enable thinking" value={thinking} onChange={setThinking} />
        {thinking && (
          <Form.Dropdown id="reasoningEffort" title="Reasoning Effort" value={effort} onChange={chooseEffort}>
            <Form.Dropdown.Item title="Low" value="low" />
            <Form.Dropdown.Item title="High" value="high" />
            <Form.Dropdown.Item title="Max" value="max" />
          </Form.Dropdown>
        )}
      </Form>
    );
  }

  return (
    <Detail
      navigationTitle={session.title}
      markdown={markdown}
      metadata={showUsage ? <UsageMetadata stats={session} /> : undefined}
      isLoading={busy}
      actions={
        <ActionPanel>
          {busy && <Action title="Stop Reply" icon={Icon.Stop} onAction={stop} />}
          {last?.answer && <Action.CopyToClipboard title="Copy Reply" content={last.answer} />}
          {last && <Action.CopyToClipboard title="Copy Prompt" content={last.prompt} />}
          <Action
            title={showUsage ? "Hide Token Usage" : "View Token Usage"}
            icon={Icon.BarChart}
            onAction={toggleUsage}
          />
          <Action title="Manage API Keys" icon={keyIcon} onAction={openKeys} />
        </ActionPanel>
      }
    />
  );
}
