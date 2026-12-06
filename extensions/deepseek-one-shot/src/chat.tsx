import {
  Action,
  ActionPanel,
  Alert,
  confirmAlert,
  Form,
  getSelectedText,
  Icon,
  List,
  useNavigation,
} from "@raycast/api";
import { useCallback, useMemo, useState } from "react";

import { intents } from "./conversation";
import type { Intent, SessionSummary } from "./conversation";
import { intentIcons, keyIcon } from "./icons";
import { KeyManager } from "./key-manager";
import { reportError, sessions } from "./services";
import { Thread } from "./thread";
import { sessionTokensLabel } from "./usage";

const quickActions = ["summarize", "explain", "validate"] as const;

function RenameChat({ session }: { session: SessionSummary }) {
  const { pop } = useNavigation();
  const rename = useCallback(
    async ({ title }: { title: string }) => {
      try {
        sessions().rename(session.id, title);
        pop();
      } catch (error) {
        await reportError("Couldn’t rename chat", error);
      }
    },
    [pop, session.id],
  );
  return (
    <Form
      navigationTitle="Rename Chat"
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Name" onSubmit={rename} />
        </ActionPanel>
      }
    >
      <Form.TextField id="title" title="Name" defaultValue={session.title} autoFocus />
    </Form>
  );
}

export default function Command() {
  const { push } = useNavigation();
  const [history, setHistory] = useState(() => sessions().list());
  const reload = useCallback(() => setHistory(sessions().list()), []);
  const newChat = useCallback(
    async (intent: Intent) => {
      let seed = "";
      if (intent !== "chat") {
        try {
          seed = await getSelectedText();
        } catch {
          /* The form also accepts pasted text. */
        }
      }
      push(<Thread intent={intent} seed={seed} />, reload);
    },
    [push, reload],
  );
  const start = useCallback(() => newChat("chat"), [newChat]);
  const openKeys = useCallback(() => push(<KeyManager />), [push]);
  const openChat = useCallback(
    async (id: string, showUsage = false) => {
      try {
        const session = sessions().get(id);
        push(<Thread intent={session.intent} initial={session} initialShowUsage={showUsage} />, reload);
      } catch (error) {
        await reportError("Couldn’t open chat", error);
        reload();
      }
    },
    [push, reload],
  );
  const rename = useCallback(
    (session: SessionSummary) => push(<RenameChat session={session} />, reload),
    [push, reload],
  );
  const remove = useCallback(
    async (session: SessionSummary) => {
      if (
        !(await confirmAlert({
          title: `Delete “${session.title}”?`,
          message: "This removes the conversation and its messages from this Mac.",
          primaryAction: { title: "Delete Chat", style: Alert.ActionStyle.Destructive },
        }))
      ) {
        return;
      }
      try {
        sessions().remove(session.id);
        reload();
      } catch (error) {
        await reportError("Couldn’t delete chat", error);
      }
    },
    [reload],
  );
  const shortcuts = useMemo(
    () =>
      quickActions.map((intent) => (
        <List.Item
          key={intent}
          title={intents[intent].title}
          keywords={intent === "validate" ? ["verify", "validate", "claim", "is it true"] : undefined}
          icon={intentIcons[intent]}
          actions={
            <ActionPanel>
              <Action
                title={intent === "validate" ? "Check Claim" : `${intents[intent].title} Text`}
                icon={intentIcons[intent]}
                onAction={() => newChat(intent)}
              />
            </ActionPanel>
          }
        />
      )),
    [newChat],
  );
  const rows = useMemo(
    () =>
      history.map((session) => (
        <List.Item
          key={session.id}
          id={session.id}
          title={session.title}
          icon={intentIcons[session.intent]}
          accessories={[
            {
              text: sessionTokensLabel(session),
              tooltip: `Usage reported for ${session.reports} of ${session.requests} requests`,
            },
            { date: new Date(session.updated) },
          ]}
          actions={
            <ActionPanel>
              <Action title="View Chat" icon={intentIcons[session.intent]} onAction={() => openChat(session.id)} />
              <Action title="View Token Usage" icon={Icon.BarChart} onAction={() => openChat(session.id, true)} />
              <Action title="Rename Chat" icon={Icon.Pencil} onAction={() => rename(session)} />
              <Action
                title="Delete Chat"
                icon={Icon.Trash}
                style={Action.Style.Destructive}
                onAction={() => remove(session)}
              />
            </ActionPanel>
          }
        />
      )),
    [history, remove, rename, openChat],
  );
  return (
    <List navigationTitle="DeepSeek One-Shot" searchBarPlaceholder="Find a chat or action…">
      <List.Item
        title="New Chat"
        icon={intentIcons.chat}
        actions={
          <ActionPanel>
            <Action title="Start Chat" icon={intentIcons.chat} onAction={start} />
          </ActionPanel>
        }
      />
      <List.Section title="Quick Actions">{shortcuts}</List.Section>
      <List.Section title="Chats">{rows}</List.Section>
      <List.Section title="Settings">
        <List.Item
          title="Manage API Keys"
          icon={keyIcon}
          actions={
            <ActionPanel>
              <Action title="Manage API Keys" icon={keyIcon} onAction={openKeys} />
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}
