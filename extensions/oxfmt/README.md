# Oxfmt Raycast

Open **Oxfmt** in Raycast, type or paste a snippet, and choose its language. For text selected in another app, use **⌘K → Use Selected Text**. The language picker starts with JSON and remembers your last choice.

Press **⌘Return** to preview the result. From the preview, press **Return** to copy, **⌘Return** to paste into the active app, or **Esc** to edit the input. Formatting runs locally with Oxfmt's default settings.

## Install locally

Requires Raycast on macOS, Node.js 22.22.2+ (22.x), 24.x or 26+, and pnpm 10.33.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

This extension wraps Oxfmt under the hood, but by no means does it represent the official Oxfmt project.
