import { createRequire } from "node:module";
import { join } from "node:path";

/** @see https://oxc.rs/docs/guide/usage/formatter/language-support.html */
export const LANGUAGES = {
  json: "JSON",
  jsonc: "JSON with Comments",
  json5: "JSON5",
  js: "JavaScript",
  jsx: "JSX",
  ts: "TypeScript",
  tsx: "TSX",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  less: "Less",
  md: "Markdown",
  mdx: "MDX",
  yaml: "YAML",
  toml: "TOML",
  graphql: "GraphQL",
  vue: "Vue",
} as const;

export type Language = keyof typeof LANGUAGES;

/** Formats text in memory with the bundled Oxfmt. The filename extension selects the parser. */
export async function formatSnippet(assetsPath: string, language: Language, text: string) {
  if (!text.trim()) {
    throw new Error("Enter some text to format.");
  }
  const requireFromAssets = createRequire(join(assetsPath, "oxfmt", "package.json"));
  const { format }: typeof import("oxfmt") = requireFromAssets("./dist/index.js");
  const { code, errors } = await format(`snippet.${language}`, text);
  const [error] = errors;
  if (error) {
    const [label] = error.labels;
    if (!label) throw new Error(error.message);
    // Oxfmt reports UTF-8 byte offsets. Count characters for the column shown in Raycast.
    const lines = Buffer.from(text)
      .subarray(0, label.start)
      .toString("utf8")
      .split(/\r\n|[\r\n]/);
    const column = Array.from(lines[lines.length - 1]).length + 1;
    throw new Error(`${error.message} (line ${lines.length}, column ${column})`);
  }
  return code;
}
