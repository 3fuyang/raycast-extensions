import assert from "node:assert/strict";

import { describe, it } from "vitest";

import { decodeUrlValue, encodeUrlValue } from "../src/codecs/url";

describe.concurrent("URL text codec", () => {
  it("round-trips a UTF-8 component containing reserved characters", () => {
    const text = "C++ & café/日?";
    const encoded = "C%2B%2B%20%26%20caf%C3%A9%2F%E6%97%A5%3F";
    assert.equal(encodeUrlValue(text), encoded);
    assert.equal(decodeUrlValue(encoded), text);
  });

  it("treats literal plus signs as spaces only in form mode", () => {
    assert.equal(decodeUrlValue("a+b%2Bc"), "a+b+c");
    assert.equal(decodeUrlValue("a+b%2Bc", "form"), "a b+c");
    assert.equal(encodeUrlValue("a b+c", "form"), "a+b%2Bc");
  });

  it("uses the form alphabet and handles a single value containing query delimiters", () => {
    const text = "~!*'()=&";
    assert.equal(encodeUrlValue(text), "~!*'()%3D%26");
    assert.equal(encodeUrlValue(text, "form"), "%7E%21*%27%28%29%3D%26");
    assert.equal(decodeUrlValue("x=y&z+w", "form"), "x=y&z w");
  });

  it("decodes one layer and rejects malformed escapes or invalid UTF-8", () => {
    for (const mode of ["component", "form"] as const) {
      assert.equal(decodeUrlValue("%252B", mode), "%2B");
      for (const invalid of ["%", "%2", "%GG", "%C0%AF", "%F0%9F"]) {
        assert.throws(() => decodeUrlValue(invalid, mode), /invalid URL encoding/i);
      }
      const text = " \r\n📎 ";
      assert.equal(decodeUrlValue(encodeUrlValue(text, mode), mode), text);
    }
  });
});
