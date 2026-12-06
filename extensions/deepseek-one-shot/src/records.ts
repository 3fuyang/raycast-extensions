// oxlint-disable-next-line quality/no-unsafe-dictionary-type -- Decoded JSON fields stay unknown until their consumers validate them.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isList(value: unknown): value is Array<unknown> {
  return Array.isArray(value);
}
