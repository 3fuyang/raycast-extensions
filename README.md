# Raycast extensions

> Pure slop.

| Raycast command | Extension |
| --- | --- |
| Format Timestamp | [Datetime Format](extensions/datetime-fmt/README.md) converts timestamps and dates across timezones. |
| Oxfmt | [Oxfmt](extensions/oxfmt/README.md) formats code and text snippets locally. |

## Local development

Use Raycast on macOS, pnpm ^10.33.0, and Node.js 22.22.2+ (22.x), 24.x, or 26+. From the repository root, install the dependencies for both extensions.

```bash
pnpm install --frozen-lockfile
```

Start the watcher for the extension you want to use. Raycast imports that extension and keeps the command installed after you stop the watcher.

```bash
# i.e.
pnpm --filter datetime-fmt dev
```
