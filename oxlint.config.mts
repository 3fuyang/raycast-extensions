import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "**/dist/**",
    "**/.raycast-build-*/**",
    "**/assets/oxfmt/**",
    "**/raycast-env.d.ts",
  ],
  options: { typeAware: true },
  categories: { correctness: "error" },
  rules: {
    "react/rules-of-hooks": "error",
    "react/exhaustive-deps": "error",
  },
  overrides: [
    {
      files: ["**/*.tsx"],
      rules: {
        // Raycast forms focus their primary input and actions can run async handlers.
        "jsx-a11y/no-autofocus": ["error", { ignoreNonDOM: true }],
        "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      },
    },
  ],
});
