import { URL } from "node:url";

import { isRecord } from "./records";

/** DeepSeek's citation offsets count Unicode code points in the completed answer. */
export function withLiveSources(answer: string, annotations: ReadonlyArray<unknown>) {
  const chars = Array.from(answer);
  const sources = new Map<string, { number: number; link: string }>();
  const markers = new Map<number, Set<string>>();
  for (const annotation of annotations) {
    if (!isRecord(annotation) || annotation.type !== "url_citation") {
      continue;
    }
    const citation = annotation.url_citation;
    if (!isRecord(citation) || typeof citation.url !== "string") {
      continue;
    }
    const url = URL.parse(citation.url);
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      continue;
    }
    const destination = `<${url.href.replaceAll("\\", "%5C").replaceAll("&", "&amp;")}>`;
    let source = sources.get(url.href);
    if (!source) {
      const title = typeof citation.title === "string" ? citation.title.trim() : "";
      const label = (title && title !== citation.url ? title : url.hostname)
        .replaceAll(/\s+/g, " ")
        .replaceAll(/[\\[\]*_`<>!&]/g, String.raw`\$&`);
      source = { number: sources.size + 1, link: `[${label}](${destination})` };
      sources.set(url.href, source);
    }
    const { start_index: start, end_index: end } = citation;
    if (
      typeof start !== "number" ||
      !Number.isInteger(start) ||
      start < 0 ||
      typeof end !== "number" ||
      !Number.isInteger(end) ||
      end <= start ||
      end > chars.length
    ) {
      continue;
    }
    const atEnd = markers.get(end) ?? new Set<string>();
    atEnd.add(`[\\[${source.number}\\]](${destination})`);
    markers.set(end, atEnd);
  }
  if (!sources.size) {
    return `${answer}\n\n_DeepSeek returned no live source citations._`;
  }
  const body: Array<string> = [];
  let previous = 0;
  for (const [end, links] of [...markers].sort(([a], [b]) => a - b)) {
    body.push(chars.slice(previous, end).join(""), " ", [...links].join(" "));
    previous = end;
  }
  body.push(chars.slice(previous).join(""));
  const list = [...sources.values()].map(({ number, link }) => `${number}. ${link}`).join("\n");
  return `${body.join("")}\n\n### Sources\n\n${list}`;
}
