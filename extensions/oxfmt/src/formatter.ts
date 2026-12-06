import { createRequire } from "node:module";
import { join } from "node:path";

import type { format as formatCode } from "oxfmt";

function isFormatter(module: unknown): module is { format: typeof formatCode } {
  return typeof module === "object" && module !== null && "format" in module && typeof module.format === "function";
}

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
  const formatter: unknown = requireFromAssets("./dist/index.js");
  if (!isFormatter(formatter)) {
    throw new Error("The bundled Oxfmt formatter could not be loaded.");
  }
  const { code, errors } = await formatter.format(`snippet.${language}`, text);
  const [error] = errors;
  if (error) {
    const [label] = error.labels;
    if (!label) {
      throw new Error(error.message);
    }
    // Oxfmt reports UTF-8 byte offsets. Count characters for the column shown in Raycast.
    const lines = Buffer.from(text)
      .subarray(0, label.start)
      .toString("utf8")
      .split(/\r\n|[\r\n]/);
    const column = Array.from(lines.at(-1) ?? "").length + 1;
    throw new Error(`${error.message} (line ${lines.length}, column ${column})`);
  }
  return code;
}
