import { copyFileSync, cpSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Raycast copies assets to the installed extension. Keep Oxfmt's lazy-loaded parsers beside its native binding.
const manifest = fileURLToPath(import.meta.resolve("oxfmt/package.json"));
const binding = createRequire(manifest).resolve(`@oxfmt/binding-${process.platform}-${process.arch}`);
const destination = fileURLToPath(new URL("../assets/oxfmt/", import.meta.url));

const ASSETS = ["dist", "package.json", "LICENSE"];

rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const file of ASSETS) {
  cpSync(join(dirname(manifest), file), join(destination, file), { recursive: true });
}
copyFileSync(binding, join(destination, "dist", basename(binding)));
