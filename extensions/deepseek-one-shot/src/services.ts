import { chmodSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { environment, LocalStorage, showToast, Toast } from "@raycast/api";

import { Keys } from "./keys";
import { Sessions } from "./sessions";

export const keys = new Keys(
  () => LocalStorage.getItem<string>("keyring-v1"),
  (value) => LocalStorage.setItem("keyring-v1", value),
);

let store: Sessions | undefined;
export function sessions() {
  if (!store) {
    mkdirSync(environment.supportPath, { recursive: true, mode: 0o700 });
    const path = join(environment.supportPath, "chats.sqlite");
    const database = new Sessions(path);
    chmodSync(path, 0o600);
    store = database;
  }
  return store;
}

export function reportError(title: string, error: unknown) {
  return showToast({
    style: Toast.Style.Failure,
    title,
    message: error instanceof Error ? error.message : String(error),
  });
}
