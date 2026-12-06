import type { LaunchProps } from "@raycast/api";

import { CodecForm } from "./codec-form";
import type { CodecOperation } from "./codec-form";
import { decodeUrlValue, encodeUrlValue } from "./codecs/url";

const operations: Array<CodecOperation> = [
  { value: "encode", title: "Encode URL Component", previewTitle: "Encoded URL Component", run: encodeUrlValue },
  { value: "decode", title: "Decode URL Component", previewTitle: "Decoded URL Component", run: decodeUrlValue },
  {
    value: "encode-form",
    title: "Encode Form Value",
    previewTitle: "Encoded Form Value",
    run: (text) => encodeUrlValue(text, "form"),
  },
  {
    value: "decode-form",
    title: "Decode Form Value",
    previewTitle: "Decoded Form Value",
    run: (text) => decodeUrlValue(text, "form"),
  },
];

export default function Command(props: LaunchProps<{ arguments: Arguments.Url }>) {
  return <CodecForm initialInput={props.arguments.input} operations={operations} />;
}
