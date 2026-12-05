# Datetime Format

A small Raycast extension for converting timestamps and date strings. Type or paste a value to see Unix timestamps, ISO dates, SQL/log dates, and readable dates in your timezones. Everything runs locally.

For a bare number, use **⌘K → Interpret Numbers As** to choose Unix seconds, Unix milliseconds, or a compact date (`YYYYMMDD`). Automatic mode guesses seconds or milliseconds by magnitude. An explicit `s` or `ms` suffix always takes precedence.

## Install locally

Requires Raycast on macOS, Node.js 22.22.2+ (22.x), 24.x, or 26+, and pnpm 10.33.0 (pinned in `package.json`).

```sh
pnpm i --frozen-lockfile
pnpm dev
```

Open **Format Timestamp** in Raycast. Development mode imports the extension and watches for changes; after stopping the watcher, the command remains installed. See [Raycast's local development guide](https://developers.raycast.com/basics/create-your-first-extension).
