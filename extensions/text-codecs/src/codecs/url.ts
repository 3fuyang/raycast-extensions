import { URLSearchParams } from "node:url";

type UrlMode = "component" | "form";

/** Encodes a single path segment, query value, or form value. */
export function encodeUrlValue(text: string, mode: UrlMode = "component") {
  if (mode === "component") {
    return encodeURIComponent(text);
  }
  // Serializing an empty field name gives "=value", with the standard form escaping rules.
  return new URLSearchParams([["", text]]).toString().slice(1);
}

/** Only form values use a literal plus for a space. A percent-encoded plus stays a plus. */
export function decodeUrlValue(text: string, mode: UrlMode = "component") {
  try {
    return decodeURIComponent(mode === "form" ? text.replaceAll("+", " ") : text);
  } catch (error) {
    if (error instanceof URIError) {
      throw new Error("Invalid URL encoding. Check the percent escapes and UTF-8 bytes.", { cause: error });
    }
    throw error;
  }
}
