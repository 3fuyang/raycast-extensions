import { describe, expect, it } from "vitest";

import { Keys } from "../src/keys";

function profileStore() {
  let json: string | undefined;
  return () =>
    new Keys(
      async () => json,
      async (value) => {
        json = value;
      },
    );
}

describe.concurrent("API key profiles", () => {
  it("rejects a malformed stored profile before a new key can overwrite it", async () => {
    const original = JSON.stringify({ activeId: "old", profiles: [{ id: "old", name: "Old" }] });
    let stored = original;
    const keys = new Keys(
      async () => stored,
      async (value) => {
        stored = value;
      },
    );
    await expect(keys.save(undefined, "New", "dummy")).rejects.toThrow(/read saved API key profiles/);
    expect(stored).toBe(original);
  });
  it("persists edits and the active selection without returning secrets to the list", async () => {
    const open = profileStore();
    const keys = open();
    await Promise.all([keys.save(undefined, "Personal", "dummy-one"), keys.save(undefined, "Work", "dummy-two")]);
    const [personal, work] = await keys.list();
    expect(personal).toEqual({ id: personal.id, name: "Personal", active: true });
    await keys.select(work.id);
    await keys.save(work.id, "Office", "");
    expect(await open().active()).toEqual({ id: work.id, name: "Office", secret: "dummy-two" });
    await keys.save(work.id, "Office", "new-dummy");
    expect((await keys.active())?.secret).toBe("new-dummy");
    await keys.remove(work.id);
    expect((await keys.active())?.id).toBe(personal.id);
    await keys.remove(personal.id);
    expect(await keys.active()).toBeUndefined();
  });
  it("preserves existing profiles after invalid edits and accepts the next operation", async () => {
    const keys = profileStore()();
    await expect(keys.save(undefined, "Work", " ")).rejects.toThrow(/enter an API key/i);
    await keys.save(undefined, "Work", "dummy");
    await expect(keys.save(undefined, "work", "dummy2")).rejects.toThrow(/different key name/);
    await expect(keys.select("missing")).rejects.toThrow(/no longer exists/);
    const [key] = await keys.list();
    await keys.save(key.id, "Renamed", "");
    expect(await keys.active()).toEqual({ id: key.id, name: "Renamed", secret: "dummy" });
  });
});
