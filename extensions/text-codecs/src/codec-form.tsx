import {
  Action,
  ActionPanel,
  Detail,
  Form,
  getSelectedText,
  Icon,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { useCallback, useState } from "react";

export interface CodecOperation {
  value: string;
  title: string;
  previewTitle: string;
  run: (input: string) => string;
}

export function CodecForm({ initialInput, operations }: { initialInput?: string; operations: Array<CodecOperation> }) {
  const [input, setInput] = useState(initialInput ?? "");
  const { push } = useNavigation();

  const convert = useCallback(
    async ({ source, operation }: { source: string; operation: string }) => {
      try {
        const selected = operations.find((item) => item.value === operation);
        if (!selected) {
          throw new Error("Choose an operation.");
        }
        const result = selected.run(source);
        if (!result.length) {
          throw new Error("Enter some text first.");
        }
        push(
          <Detail
            navigationTitle={selected.previewTitle}
            markdown={result.replaceAll(/^/gm, "    ")}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Result" content={result} />
                <Action.Paste title="Paste Result" content={result} shortcut={{ modifiers: ["cmd"], key: "return" }} />
              </ActionPanel>
            }
          />,
        );
      } catch (error) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Couldn’t convert text",
          message: error instanceof Error ? error.message : String(error),
        });
        return false;
      }
    },
    [operations, push],
  );

  const loadSelection = useCallback(async () => {
    try {
      setInput(await getSelectedText());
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
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Convert" icon={Icon.Switch} onSubmit={convert} />
          <Action title="Use Selected Text" icon={Icon.TextSelection} onAction={loadSelection} />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="source"
        title="Input"
        placeholder="Type or paste text"
        autoFocus
        value={input}
        onChange={setInput}
      />
      <Form.Dropdown id="operation" title="Operation" defaultValue={operations[0].value} storeValue>
        {operations.map(({ value, title }) => (
          <Form.Dropdown.Item key={value} value={value} title={title} />
        ))}
      </Form.Dropdown>
    </Form>
  );
}
