# Text Codecs

Open either command in Raycast, type or paste text, and choose an operation. To import a selection from another app, use **⌘K → Use Selected Text**.

**Base64** encodes UTF-8 text as Base64 or Base64URL. Decoding accepts either alphabet, with or without padding.

**URL Encode / Decode** converts a single URL component or form value. For example, `C++ & café` encodes as `C%2B%2B%20%26%20caf%C3%A9` in component mode. Form mode writes spaces as `+`, so `a+b%2Bc` decodes to `a b+c`. Component mode decodes that same input to `a+b+c`.

Conversion runs locally. Press **⌘Return** to preview, then **Return** to copy or **⌘Return** to paste.

From the monorepo root, run `pnpm --filter text-codecs dev` to import the extension into Raycast.
