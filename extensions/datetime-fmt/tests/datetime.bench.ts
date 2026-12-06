import { expect, it } from "vitest";

import { formatDate, parseDate } from "../src/datetime";
import type { FormatSection } from "../src/datetime";

const timezones = ["Asia/Singapore", "UTC", "America/Los_Angeles"];
const inputs = [
  ["Unix seconds", "1700000000.123"],
  ["Unix milliseconds", "1700000000123"],
  ["ISO with offset", "2026-11-07T12:34:56.789Z"],
  ["Timezone-free date", "2026-11-07 12:34:56.789"],
];
const parse = parseDate;
const format = formatDate;

it("parse and format in three timezones", async ({ bench }) => {
  let result: Array<FormatSection> = [];

  await bench.compare(
    ...inputs.map(([name, input]) =>
      bench(name, () => {
        result = format(parse(input, timezones[0]).date, timezones);
      }),
    ),
    { time: 500, warmupTime: 100 },
  );

  expect(result.map((section) => section.title)).toEqual(["Timestamps", ...timezones]);
});
