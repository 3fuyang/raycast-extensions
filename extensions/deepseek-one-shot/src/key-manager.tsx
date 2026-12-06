import { Action, ActionPanel, Alert, Color, confirmAlert, Form, Icon, List, useNavigation } from "@raycast/api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { keyIcon } from "./icons";
import type { KeyInfo } from "./keys";
import { keys, reportError } from "./services";

const portal = "https://platform.deepseek.com/api_keys";

function KeyForm({ profile }: { profile?: KeyInfo }) {
  const { pop } = useNavigation();
  const saving = useRef(false);
  const save = useCallback(
    async ({ name, secret }: { name: string; secret: string }) => {
      if (saving.current) {
        return;
      }
      saving.current = true;
      try {
        await keys.save(profile?.id, name, secret);
        pop();
      } catch (error) {
        await reportError("Couldn't save API key", error);
      } finally {
        saving.current = false;
      }
    },
    [profile, pop],
  );
  return (
    <Form
      navigationTitle={profile ? "Edit API Key" : "Add API Key"}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save API Key" onSubmit={save} icon={Icon.Key} />
          <Action.OpenInBrowser title="Create Key on DeepSeek" url={portal} />
        </ActionPanel>
      }
    >
      <Form.TextField id="name" title="Name" placeholder="Personal" defaultValue={profile?.name} autoFocus />
      <Form.PasswordField
        id="secret"
        title={profile ? "Replacement Key" : "API Key"}
        placeholder={profile ? "Leave blank to keep the current key" : "Paste a DeepSeek API key"}
      />
    </Form>
  );
}

export function useKeyList() {
  const [profiles, setProfiles] = useState<Array<KeyInfo>>();
  const reload = useCallback(
    () =>
      keys
        .list()
        .then(setProfiles)
        .catch(async (error: unknown) => {
          setProfiles([]);
          await reportError("Couldn't load API keys", error);
        }),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { profiles, reload };
}

export function KeyManager() {
  const { push } = useNavigation();
  const { profiles, reload } = useKeyList();
  const edit = useCallback(
    (profile?: KeyInfo) => push(<KeyForm profile={profile} />, () => void reload()),
    [push, reload],
  );
  const select = useCallback(
    async (id: string) => {
      try {
        await keys.select(id);
        await reload();
      } catch (error) {
        await reportError("Couldn't select API key", error);
      }
    },
    [reload],
  );
  const remove = useCallback(
    async (profile: KeyInfo) => {
      if (
        !(await confirmAlert({
          title: `Remove "${profile.name}" from Raycast?`,
          message: "The key will remain available in your DeepSeek account.",
          primaryAction: { title: "Remove Key", style: Alert.ActionStyle.Destructive },
        }))
      ) {
        return;
      }
      try {
        await keys.remove(profile.id);
        await reload();
      } catch (error) {
        await reportError("Couldn't remove API key", error);
      }
    },
    [reload],
  );
  const add = useCallback(() => edit(), [edit]);
  const rows = useMemo(
    () =>
      profiles?.map((p) => (
        <List.Item
          key={p.id}
          title={p.name}
          icon={p.active ? { source: Icon.Key, tintColor: Color.Green } : keyIcon}
          accessories={p.active ? [{ tag: { value: "Active", color: Color.Green } }] : []}
          actions={
            <ActionPanel>
              <Action title="Use This Key" icon={Icon.CheckCircle} onAction={() => select(p.id)} />
              <Action title="Edit Key" icon={Icon.Pencil} onAction={() => edit(p)} />
              <Action.OpenInBrowser title="Open DeepSeek Key Dashboard" url={portal} />
              <Action
                title="Remove Key"
                icon={Icon.Trash}
                style={Action.Style.Destructive}
                onAction={() => remove(p)}
              />
            </ActionPanel>
          }
        />
      )),
    [profiles, select, edit, remove],
  );
  return (
    <List navigationTitle="DeepSeek API Keys" searchBarPlaceholder="Find a key…" isLoading={profiles === undefined}>
      <List.Section title="Saved Keys">{rows}</List.Section>
      <List.Section>
        <List.Item
          title="Add API Key"
          icon={{ source: Icon.PlusCircle, tintColor: Color.Blue }}
          actions={
            <ActionPanel>
              <Action title="Add API Key" icon={Icon.PlusCircle} onAction={add} />
              <Action.OpenInBrowser title="Create Key on DeepSeek" url={portal} />
            </ActionPanel>
          }
        />
        <List.Item
          title="Create Key on DeepSeek"
          icon={Icon.Globe}
          actions={
            <ActionPanel>
              <Action.OpenInBrowser url={portal} />
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}
