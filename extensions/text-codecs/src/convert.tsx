import type { LaunchProps } from "@raycast/api";

import { CodecForm } from "./codec-form";
import type { CodecOperation } from "./codec-form";
import { decodeText, encodeText } from "./codecs/base64";

const operations: Array<CodecOperation> = [
  { value: "base64", title: "Encode to Base64", previewTitle: "Base64", run: encodeText },
  { value: "decode", title: "Decode to Text", previewTitle: "Decoded Text", run: decodeText },
  {
    value: "base64url",
    title: "Encode to Base64URL",
    previewTitle: "Base64URL",
    run: (text) => encodeText(text, "base64url"),
  },
];

export default function Command(props: LaunchProps<{ arguments: Arguments.Convert }>) {
  return <CodecForm initialInput={props.arguments.input} operations={operations} />;
}
