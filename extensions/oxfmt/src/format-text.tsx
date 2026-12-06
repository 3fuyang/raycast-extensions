import {
  Action,
  ActionPanel,
  Detail,
  environment,
  Form,
  getSelectedText,
  Icon,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import type { LaunchProps } from "@raycast/api";
import { useCallback, useRef, useState } from "react";

import { formatSnippet, LANGUAGES } from "./formatter";
import type { Language } from "./formatter";

export default function Command(props: LaunchProps<{ arguments: Arguments.FormatText }>) {
  const [text, setText] = useState(props.arguments.input ?? "");
  const [isFormatting, setIsFormatting] = useState(false);
  const previewInFlight = useRef(false);
  const { push } = useNavigation();

  const preview = useCallback(
    async ({ language, source }: { language: Language; source: string }) => {
      if (previewInFlight.current) {
        return;
      }

      previewInFlight.current = true;
      setIsFormatting(true);
      try {
        const formatted = await formatSnippet(environment.assetsPath, language, source);
        push(
          <Detail
            navigationTitle={`Formatted ${LANGUAGES[language]}`}
            markdown={formatted.replaceAll(/^/gm, "    ")}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Formatted Text" content={formatted} />
                <Action.Paste
                  title="Paste Formatted Text"
                  content={formatted}
                  shortcut={{ modifiers: ["cmd"], key: "return" }}
                />
              </ActionPanel>
            }
          />,
        );
      } catch (error) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Couldn’t format text",
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        previewInFlight.current = false;
        setIsFormatting(false);
      }
    },
    [push],
  );

  const loadSelection = useCallback(async () => {
    try {
      setText(await getSelectedText());
    } catch {
      await showToast({
        style: Toast.Style.Failure,
        title: "Couldn’t read the selection",
        message: "Select text in the frontmost app or paste it here.",
      });
    }
  }, []);

  return (
    <Form
      isLoading={isFormatting}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Preview Formatted Text" icon={Icon.Code} onSubmit={preview} />
          <Action title="Use Selected Text" icon={Icon.TextSelection} onAction={loadSelection} />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="source"
        title="Text"
        placeholder="Type or paste a snippet"
        autoFocus
        value={text}
        onChange={setText}
      />
      <Form.Dropdown id="language" title="Language" defaultValue="json" storeValue>
        {Object.entries(LANGUAGES).map(([extension, title]) => (
          <Form.Dropdown.Item key={extension} value={extension} title={title} />
        ))}
      </Form.Dropdown>
    </Form>
  );
}
