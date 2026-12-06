import assert from "node:assert/strict";

import { describe, it } from "vitest";

import { formatDate, parseDate, readTimezones, resolveTimezone } from "../src/datetime";

const iso = (input: string, zone = "UTC") => parseDate(input, zone).date.toISOString();

describe.concurrent("datetime", () => {
  it("Unix seconds, milliseconds, and explicit units preserve millisecond precision", () => {
    for (const input of [
      "1700000000.123",
      "1700000000123",
      "1700000000.123s",
      "1700000000123 ms",
      "  +1700000000123MS  ",
    ]) {
      assert.equal(iso(input), "2023-11-14T22:13:20.123Z");
    }
  });

  it("blank input and now capture the supplied instant", () => {
    for (const input of ["", "  ", "now", "NOW"]) {
      assert.equal(parseDate(input, "UTC", 123).date.getTime(), 123);
    }
  });

  it("reads copied seconds, milliseconds, and compact dates in the chosen format", () => {
    const epochDay = new Date("1970-01-02T00:00:00Z");
    const milliseconds = formatDate(epochDay, ["UTC"])[0].rows[1].value;
    assert.equal(parseDate(milliseconds, "UTC", undefined, "ms").date.getTime(), epochDay.getTime());

    const future = new Date("6000-01-01T00:00:00Z");
    const seconds = formatDate(future, ["UTC"])[0].rows[0].value;
    assert.equal(parseDate(seconds, "UTC", undefined, "s").date.getTime(), future.getTime());

    const shanghai = "Asia/Shanghai";
    const midnight = new Date("2026-12-04T16:00:00Z");
    const compact = formatDate(midnight, [shanghai])[1].rows[1].value;
    assert.equal(compact, "20261205");
    assert.equal(parseDate(compact, shanghai, undefined, "compact").date.getTime(), midnight.getTime());
    assert.equal(parseDate(compact, "UTC").date.getTime(), Number(compact) * 1000);
    assert.throws(() => parseDate("20260230", "UTC", undefined, "compact"), /invalid calendar/i);
    assert.throws(() => parseDate("202612", "UTC", undefined, "compact"), /eight digits/i);
  });

  it("honors explicit units, offsets, and now in every number format", () => {
    for (const format of ["auto", "s", "ms", "compact"] as const) {
      assert.equal(parseDate("86400000 ms", "Asia/Shanghai", 123, format).date.getTime(), 86_400_000);
      assert.equal(parseDate("-0.5s", "Asia/Shanghai", 123, format).date.getTime(), -500);
      assert.equal(parseDate("1970-01-01T00:00:00Z", "Asia/Shanghai", 123, format).date.getTime(), 0);
      assert.equal(parseDate("now", "Asia/Shanghai", 123, format).date.getTime(), 123);
    }
  });

  it("ISO and log dates use the input zone only when the offset is absent", () => {
    assert.equal(iso("2026-11-07 12:34:56.789", "Asia/Shanghai"), "2026-11-07T04:34:56.789Z");
    assert.equal(iso("2026-11-07", "Asia/Singapore"), "2026-11-06T16:00:00.000Z");
    assert.equal(iso("2026-11-07T12:34"), "2026-11-07T12:34:00.000Z");
    assert.equal(iso("2026-11-07t12:34:56.1z", "America/New_York"), "2026-11-07T12:34:56.100Z");
    assert.equal(iso("2026-11-07 12:34:56 +0800", "America/New_York"), "2026-11-07T04:34:56.000Z");
    assert.equal(iso("2026-11-07T12:34:56-03:30"), "2026-11-07T16:04:56.000Z");
    assert.equal(iso("2026-11-07 12:34", "Asia/Kathmandu"), "2026-11-07T06:49:00.000Z");
    assert.equal(iso("0099-01-01"), "0099-01-01T00:00:00.000Z");
    assert.equal(iso("2000-02-29"), "2000-02-29T00:00:00.000Z");
  });

  it("calendar validation rejects rollover, incomplete dates, and ambiguous formats", () => {
    for (const input of [
      "2025-02-29",
      "2026-02-30",
      "2026-04-31",
      "1900-02-29",
      "2026-00-01",
      "2026-13-01",
      "2026-01-00",
      "0000-01-01",
      "2026-01-01T24:00",
      "2026-01-01T00:60",
      "2026-01-01T00:00:60",
      "2026-01-01T00:00+24:00",
      "2026-01-01T00:00+01:60",
      "2026-11-",
      "11/07/2026",
      "tomorrow",
      "2026-01-01T00:00:00.0001Z",
    ]) {
      assert.throws(() => parseDate(input, "UTC"), input);
    }
  });

  it("RFC / HTTP dates round-trip and validate their weekday", () => {
    assert.equal(iso("Tue, 14 Nov 2023 22:13:20 GMT"), "2023-11-14T22:13:20.000Z");
    assert.equal(iso("15 Nov 2023 06:13:20 +0800"), "2023-11-14T22:13:20.000Z");
    assert.throws(() => iso("Mon, 14 Nov 2023 22:13:20 GMT"), /Weekday/);
    assert.throws(() => iso("30 Feb 2023 22:13:20 GMT"), /Invalid calendar/);
  });

  it("DST gaps and overlaps require an explicit offset", () => {
    assert.throws(() => iso("2024-03-10 02:30", "America/New_York"), /does not exist/);
    assert.throws(() => iso("2024-11-03 01:30", "America/New_York"), /occurs twice/);
    assert.equal(iso("2024-11-03T01:30:00-04:00", "America/New_York"), "2024-11-03T05:30:00.000Z");
    assert.equal(iso("2024-11-03T01:30:00-05:00", "America/New_York"), "2024-11-03T06:30:00.000Z");
    assert.equal(iso("2024-03-10 03:00", "America/New_York"), "2024-03-10T07:00:00.000Z");
    assert.equal(iso("2024-01-01 12:00", "America/New_York"), "2024-01-01T17:00:00.000Z");
    assert.equal(iso("2024-07-01 12:00", "America/New_York"), "2024-07-01T16:00:00.000Z");
    assert.throws(() => iso("2024-04-07 01:45", "Australia/Lord_Howe"), /occurs twice/);
    assert.throws(() => iso("2024-10-06 02:15", "Australia/Lord_Howe"), /does not exist/);
    assert.throws(() => iso("2011-12-30 12:00", "Pacific/Apia"), /does not exist/);
  });

  it("timezone settings preserve order, remove duplicates, and reject typos", () => {
    assert.deepEqual(readTimezones("Asia/Shanghai, UTC, Asia/Shanghai, , Etc/UTC"), ["Asia/Shanghai", "UTC"]);
    assert.equal(resolveTimezone("local"), new Intl.DateTimeFormat().resolvedOptions().timeZone);
    assert.deepEqual(readTimezones(""), readTimezones("local, UTC"));
    assert.throws(() => readTimezones("UTC, Asia/Typo"), /Unknown timezone/);
  });

  it("formatting keeps copyable values, offsets, and precision consistent", () => {
    const date = new Date("2023-11-14T22:13:20.123Z");
    const sections = formatDate(date, ["UTC", "Asia/Shanghai", "America/New_York"]);
    assert.deepEqual(
      sections[0].rows.map((row) => row.value),
      ["1700000000", "1700000000123", "Tue, 14 Nov 2023 22:13:20 GMT"],
    );
    assert.deepEqual(
      sections[1].rows.map((row) => row.value),
      [
        "2023-11-14",
        "20231114",
        "2023-11-14T22:13:20.123Z",
        "2023-11-14 22:13:20.123",
        "Tue, 14 Nov 2023, 22:13:20 GMT",
      ],
    );
    assert.equal(sections[1].rows[0].subtitle, "Tuesday");
    assert.equal(sections[2].rows[0].value, "2023-11-15");
    assert.equal(sections[2].rows[0].subtitle, "Wednesday");
    assert.equal(sections[2].rows[1].value, "20231115");
    assert.equal(sections[2].rows[2].value, "2023-11-15T06:13:20.123+08:00");
    assert.equal(sections[3].rows[2].value, "2023-11-14T17:13:20.123-05:00");
    for (const section of sections.slice(1)) {
      assert.equal(iso(section.rows[2].value), date.toISOString());
      assert.equal(iso(section.rows[3].value, section.title), date.toISOString());
    }
    assert.equal(formatDate(new Date(-1), ["UTC"])[0].rows[0].value, "-1");
    assert.equal(formatDate(new Date(1_700_000_000_499), ["UTC"])[0].rows[0].value, "1700000000");
    assert.equal(formatDate(new Date(1_700_000_000_500), ["UTC"])[0].rows[0].value, "1700000000");
    assert.equal(formatDate(new Date(-501), ["UTC"])[0].rows[0].value, "-1");
    assert.equal(formatDate(new Date(-500), ["UTC"])[0].rows[0].value, "-1");
    assert.equal(formatDate(new Date("2026-12-05T23:59:59.999Z"), ["UTC"])[0].rows[0].value, "1796515199");
    assert.equal(formatDate(new Date("2026-11-07T00:00:00Z"), ["UTC"])[1].rows[2].value, "2026-11-07T00:00:00.000Z");
    assert.equal(formatDate(new Date("0099-01-02T00:00:00Z"), ["UTC"])[1].rows[1].value, "00990102");
    const timezonesFirst = formatDate(date, ["UTC", "Asia/Shanghai", "America/New_York"], true);
    assert.deepEqual(
      timezonesFirst.map((section) => section.title),
      ["UTC", "Asia/Shanghai", "America/New_York", "Timestamps"],
    );
    assert.deepEqual(timezonesFirst[0].rows, sections[1].rows);
    assert.deepEqual(timezonesFirst[3].rows, sections[0].rows);
  });

  it("historical offsets retain seconds and year boundaries never wrap into another era", () => {
    const date = new Date("1900-01-01T00:00:00.123Z");
    const historical = formatDate(date, ["Europe/Paris"])[1].rows[2];
    assert.equal(historical.value, "1900-01-01T00:09:21.123+00:09:21");
    assert.equal(historical.label, "Zoned date (historical offset)");
    assert.equal(iso(historical.value), date.toISOString());
    assert.equal(iso("1900-01-01 00:09:21.123", "Europe/Paris"), date.toISOString());
    assert.equal(iso("0001-01-01 00:00", "America/New_York"), "0001-01-01T04:56:02.000Z");
    assert.throws(() => formatDate(new Date("0001-01-01T00:00:00Z"), ["America/New_York"]), /outside years/);
    assert.throws(() => formatDate(new Date("9999-12-31T23:59:59Z"), ["Asia/Shanghai"]), /outside years/);
    assert.throws(() => iso("1900-01-01T00:09:21+00:09:60"), /Invalid UTC offset/);
  });
});
