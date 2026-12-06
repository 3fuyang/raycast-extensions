import { Buffer, isUtf8 } from "node:buffer";

export type Alphabet = "base64" | "base64url";

/** Encodes the exact UTF-8 text, including leading spaces and trailing newlines. */
export function encodeText(text: string, alphabet: Alphabet = "base64") {
  return Buffer.from(text, "utf8").toString(alphabet);
}

/** Accepts either alphabet, optional padding, and ASCII whitespace around or within the input. */
export function decodeText(input: string) {
  const encoded = input.replaceAll(/[\t\n\f\r ]/g, "");
  const standard = encoded.replaceAll("-", "+").replaceAll("_", "/");
  const bytes = Buffer.from(standard, "base64");

  // Buffer silently skips invalid characters. A canonical round trip also checks padding and trailing bits.
  const padded = bytes.toString("base64");
  const mixedAlphabets = /[-_]/.test(encoded) && /[+/]/.test(encoded);
  if (mixedAlphabets || (standard !== padded && standard !== padded.replace(/=+$/, ""))) {
    throw new Error("Invalid Base64. Check the alphabet and padding.");
  }
  if (!isUtf8(bytes)) {
    throw new Error("The decoded data contains binary bytes that cannot be displayed as UTF-8 text.");
  }
  return bytes.toString("utf8");
}
