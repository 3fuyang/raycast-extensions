import assert from "node:assert/strict";

import { describe, it } from "vitest";

import { decodeText, encodeText } from "../src/codecs/base64";

describe.concurrent("Base64 text codec", () => {
  it("round-trips the RFC 4648 examples", () => {
    for (const [plain, encoded] of [
      ["", ""],
      ["f", "Zg=="],
      ["fo", "Zm8="],
      ["foo", "Zm9v"],
      ["foob", "Zm9vYg=="],
      ["fooba", "Zm9vYmE="],
      ["foobar", "Zm9vYmFy"],
    ]) {
      assert.equal(encodeText(plain), encoded);
      assert.equal(decodeText(encoded), plain);
    }
  });

  it("preserves Unicode, a leading BOM, and whitespace", () => {
    const text = "\uFEFF  🤝 日\r\n";
    assert.equal(decodeText(encodeText(text)), text);
    assert.equal(encodeText("🤝 日\r\n"), "8J+knSDml6UNCg==");
  });

  it("supports both alphabets and wrapped, padded or unpadded input", () => {
    const text = "\uFFFF?";
    assert.equal(encodeText(text), "77+/Pw==");
    assert.equal(encodeText(text, "base64url"), "77-_Pw");
    for (const input of ["77+/Pw", "77-_Pw", "77-_Pw==", " 77+/\r\nPw==\t"]) {
      assert.equal(decodeText(input), text);
    }
  });

  it("rejects invalid characters, mixed alphabets, and malformed final groups", () => {
    for (const input of ["Z!g==", "77+_Pw==", "A", "Zg=", "Zg===", "=Zg=", "Zg==AA", "Zh=="]) {
      assert.throws(() => decodeText(input), /invalid base64/i, input);
    }
  });

  it("reports binary data instead of replacing invalid UTF-8 bytes", () => {
    assert.throws(() => decodeText("/w=="), /UTF-8/);
  });
});
