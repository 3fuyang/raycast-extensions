import { describe, expect, it } from "vitest";

import { withLiveSources } from "../src/citations";

const citation = (url: string, end_index: number, title?: string) => ({
  type: "url_citation",
  url_citation: { url, title, start_index: 0, end_index },
});

describe.concurrent("live source links", () => {
  it("deduplicates references and lists sources with unusable offsets", () => {
    const first = citation("https://example.org/a", 1, "First");
    const second = citation("https://example.org/b", 1, "Second");
    const result = withLiveSources("A. B.", [
      first,
      first,
      second,
      { ...first, url_citation: { ...first.url_citation, end_index: 4 } },
      citation("https://third.example/c", 100),
    ]);
    expect(result.split("\n\n### Sources\n\n")).toEqual([
      String.raw`A [\[1\]](<https://example.org/a>) [\[2\]](<https://example.org/b>). B [\[1\]](<https://example.org/a>).`,
      "1. [First](<https://example.org/a>)\n2. [Second](<https://example.org/b>)\n3. [third.example](<https://third.example/c>)",
    ]);
  });
  it("preserves the answer and only links to public web URL schemes", () => {
    const answer = "No supporting evidence.";
    const sources = [
      citation("file:///local", 0),
      citation("javascript:alert(1)", 0),
      citation("relative/page", 0),
      citation("https://user@host.example", 0),
    ];
    expect(withLiveSources(answer, sources)).toBe(answer + "\n\n_DeepSeek returned no live source citations._");
    expect(withLiveSources("A", [citation("https://example.com/(x)?a=1&b=2", 1, "a]\n[b")])).toContain(
      String.raw`[a\] \[b](<https://example.com/(x)?a=1&amp;b=2>)`,
    );
  });
});
