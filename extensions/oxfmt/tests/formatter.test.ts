import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { formatSnippet } from "../src/formatter";

const assets = fileURLToPath(new URL("../dist/assets/", import.meta.url));

describe.concurrent("formatSnippet", () => {
  it("formats TypeScript with the packaged native binding", async () => {
    await expect(formatSnippet(assets, "ts", "const n:number=1")).resolves.toBe("const n: number = 1;\n");
  });

  it("formats code embedded in Markdown", async () => {
    const input = ["# Example", "", "```js", "const n=1", "```"].join("\n");
    await expect(formatSnippet(assets, "md", input)).resolves.toBe(input.replace("n=1", "n = 1;") + "\n");
  });

  it("loads the bundled JavaScript formatter for MDX", async () => {
    await expect(formatSnippet(assets, "mdx", "# Example\n\n<Foo   prop={1}   />")).resolves.toBe(
      "# Example\n\n<Foo prop={1} />\n",
    );
  });

  it("reports the line and character column of a syntax error", async () => {
    const invalid = '{\r\n  "one": 1,\r\n  "two": ,\r\n}';
    await expect(formatSnippet(assets, "json", invalid)).rejects.toThrow("Unexpected token (line 3, column 10)");
    await expect(formatSnippet(assets, "json", '{"é🐈": }')).rejects.toThrow("Unexpected token (line 1, column 8)");
  });

  it("rejects empty input", async () => {
    await expect(formatSnippet(assets, "json", " \n")).rejects.toThrow("Enter some text");
  });
});
