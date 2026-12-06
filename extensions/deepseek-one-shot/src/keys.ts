import { randomUUID } from "node:crypto";

import { isList, isRecord } from "./records";

interface Profile {
  id: string;
  name: string;
  secret: string;
}
interface Keyring {
  activeId: string | null;
  profiles: Array<Profile>;
}
export interface KeyInfo {
  id: string;
  name: string;
  active: boolean;
}

function isProfile(value: unknown): value is Profile {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.secret === "string"
  );
}

export class Keys {
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly read: () => Promise<string | undefined>,
    private readonly write: (json: string) => Promise<void>,
  ) {}

  private async load(): Promise<Keyring> {
    const raw = await this.read();
    if (raw === undefined) {
      return { activeId: null, profiles: [] };
    }
    const ring: unknown = JSON.parse(raw);
    if (
      !isRecord(ring) ||
      !(ring.activeId === null || typeof ring.activeId === "string") ||
      !isList(ring.profiles) ||
      !ring.profiles.every(isProfile)
    ) {
      throw new Error("Could not read saved API key profiles.");
    }
    return { activeId: ring.activeId, profiles: ring.profiles };
  }

  private update(change: (ring: Keyring) => void) {
    const next = this.pending.then(async () => {
      const ring = await this.load();
      change(ring);
      await this.write(JSON.stringify(ring));
    });
    this.pending = next.catch(() => {});
    return next;
  }

  async list(): Promise<Array<KeyInfo>> {
    await this.pending;
    const ring = await this.load();
    return ring.profiles.map(({ id, name }) => ({ id, name, active: id === ring.activeId }));
  }

  async active(): Promise<Profile | undefined> {
    await this.pending;
    const ring = await this.load();
    return ring.profiles.find((p) => p.id === ring.activeId);
  }

  /** A blank replacement on edit keeps the stored secret out of the form. */
  save(id: string | undefined, label: string, replacement: string) {
    return this.update((ring) => {
      const name = label.trim();
      const secret = replacement.trim();
      if (!name) {
        throw new Error("Enter a name for this key.");
      }
      if ((!id && !secret) || /\s/.test(secret)) {
        throw new Error("Enter an API key without spaces.");
      }
      if (ring.profiles.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("Choose a different key name.");
      }
      if (id) {
        const profile = ring.profiles.find((p) => p.id === id);
        if (!profile) {
          throw new Error("This key no longer exists.");
        }
        profile.name = name;
        if (secret) {
          profile.secret = secret;
        }
      } else {
        const profile = { id: randomUUID(), name, secret };
        ring.profiles.push(profile);
        ring.activeId ??= profile.id;
      }
    });
  }

  select(id: string) {
    return this.update((ring) => {
      if (!ring.profiles.some((p) => p.id === id)) {
        throw new Error("This key no longer exists.");
      }
      ring.activeId = id;
    });
  }

  remove(id: string) {
    return this.update((ring) => {
      ring.profiles = ring.profiles.filter((p) => p.id !== id);
      if (ring.activeId === id) {
        ring.activeId = ring.profiles[0]?.id ?? null;
      }
    });
  }
}
