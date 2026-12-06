import type { Icon } from "@raycast/api";

export interface ParsedDate {
  date: Date;
  source: string;
}

export type NumberFormat = "auto" | "s" | "ms" | "compact";

export interface FormatRow {
  id: string;
  icon: keyof typeof Icon;
  label: string;
  value: string;
  subtitle?: string;
}

export interface FormatSection {
  title: string;
  rows: Array<FormatRow>;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const numericInput = /^([+-]?\d+)(?:\.(\d+))?\s*(ms|s)?$/i;
const calendarInput =
  /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:\s*(Z|[+-]\d{2}:?\d{2}(?::\d{2})?))?)?$/i;
const rfcInput =
  /^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d{2}:\d{2}:\d{2})\s+(GMT|UTC|[+-]\d{2}:?\d{2})$/i;
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fullWeekdays = new Map([
  ["Sun", "Sunday"],
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
]);
const DAY = 86_400_000;

function formatter(timeZone: string) {
  let cached = formatters.get(timeZone);
  if (!cached) {
    cached = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      year: "numeric",
      era: "short",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
      weekday: "short",
      timeZoneName: "longOffset",
      hourCycle: "h23",
    });
    formatters.set(timeZone, cached);
  }
  return cached;
}

/** A blank setting or `local` uses the Mac's current timezone. */
export function resolveTimezone(value: string) {
  const name = value.trim();
  if (!name || name.toLowerCase() === "local") {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  try {
    return formatter(name).resolvedOptions().timeZone;
  } catch {
    throw new Error(`Unknown timezone “${name}”. Use UTC or an IANA name such as Asia/Shanghai.`);
  }
}

/** Reads the comma-separated display order, keeping the first occurrence of each zone. */
export function readTimezones(value = "local, UTC") {
  const names = value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set((names.length ? names : ["local", "UTC"]).map(resolveTimezone))];
}

function partsAt(date: Date, timeZone: string) {
  const parts: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(date)) {
    if (part.type !== "literal") {
      parts[part.type] = part.value;
    }
  }
  if (parts.timeZoneName === "GMT+00:00") {
    parts.timeZoneName = "GMT";
  }
  return parts;
}

/** Builds a UTC timestamp while keeping years 1–99 literal. */
function utcMillis(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, millisecond = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millisecond);
  return date.getTime();
}

/** Milliseconds to add to UTC to get the local clock reading at this instant. */
function offsetAt(epoch: number, timeZone: string) {
  const p = partsAt(new Date(epoch), timeZone);
  return (
    utcMillis(
      p.era === "BC" ? 1 - +p.year : +p.year,
      +p.month,
      +p.day,
      +p.hour,
      +p.minute,
      +p.second,
      +p.fractionalSecond,
    ) - epoch
  );
}

/** Resolves a local clock reading to one instant. Skipped or repeated times need an explicit offset. */
function inTimezone(wallTime: number, timeZone: string) {
  if (timeZone === "UTC") {
    return wallTime;
  }
  // Probe both sides of a transition, then round-trip each candidate to detect gaps and overlaps.
  const offsets = new Set([-2, 0, 2].map((days) => offsetAt(wallTime + days * DAY, timeZone)));
  const matches = [...offsets].flatMap((offset) => {
    const epoch = wallTime - offset;
    return epoch + offsetAt(epoch, timeZone) === wallTime ? [epoch] : [];
  });
  if (matches.length === 0) {
    throw new Error(`This local time does not exist in ${timeZone} because the clocks moved forward.`);
  }
  if (matches.length > 1) {
    throw new Error(`This local time occurs twice in ${timeZone}. Add an explicit offset, such as -04:00 or -05:00.`);
  }
  return matches[0];
}

function result(epoch: number, source: string) {
  const date = new Date(epoch);
  if (
    !Number.isFinite(epoch) ||
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.getUTCFullYear() > 9999
  ) {
    throw new Error("Date is out of range. Use a date between years 0001 and 9999.");
  }
  return { date, source };
}

/** Applies the chosen format to bare numbers and the input timezone to dates without an offset. */
export function parseDate(
  input: string,
  timeZone: string,
  now = Date.now(),
  numberFormat: NumberFormat = "auto",
): ParsedDate {
  const text = input.trim();
  if (!text || text.toLowerCase() === "now") {
    return result(now, "Current time · ⌘R to refresh");
  }

  const numeric = numericInput.exec(text);
  if (numeric) {
    const [, integer, fraction = "", suffix] = numeric;
    let unit = suffix?.toLowerCase() ?? numberFormat;
    if (unit === "compact") {
      const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
      if (!compact) {
        throw new Error("Enter a compact date as eight digits (YYYYMMDD).");
      }
      const [, year, month, day] = compact;
      const { date } = parseDate(`${year}-${month}-${day}`, timeZone, now);
      return { date, source: `Compact date · ${timeZone}` };
    }
    if (unit === "auto") {
      unit = Math.abs(Number(integer)) >= 100_000_000_000 ? "ms" : "s";
    }
    const precision = unit === "s" ? 3 : 0;
    if (fraction.slice(precision).replaceAll("0", "")) {
      throw new Error("Use millisecond precision: up to 3 decimal places for seconds, or whole milliseconds.");
    }
    const sign = integer.startsWith("-") ? -1n : 1n;
    const milliseconds =
      BigInt(integer) * (unit === "s" ? 1000n : 1n) +
      sign * BigInt(fraction.slice(0, precision).padEnd(precision, "0") || "0");
    return result(Number(milliseconds), unit === "s" ? "Unix seconds" : "Unix milliseconds");
  }

  const rfc = rfcInput.exec(text);
  if (rfc) {
    const [, weekday, day, month, year, time, zone] = rfc;
    const monthNumber = months.findIndex((name) => name.toLowerCase() === month.toLowerCase()) + 1;
    const datePart = `${year}-${String(monthNumber).padStart(2, "0")}-${day.padStart(2, "0")}`;
    if (weekday && weekdays[new Date(`${datePart}T00:00:00Z`).getUTCDay()]?.toLowerCase() !== weekday.toLowerCase()) {
      throw new Error("Weekday does not match the calendar date.");
    }
    const parsed = parseDate(`${datePart}T${time}${/^(GMT|UTC)$/i.test(zone) ? "Z" : zone}`, timeZone, now);
    return { ...parsed, source: "RFC 2822 / HTTP date" };
  }

  const calendar = calendarInput.exec(text);
  if (!calendar) {
    throw new Error("Enter Unix seconds/ms, an ISO date, YYYY-MM-DD HH:mm:ss, an RFC date, or now.");
  }

  const [, y, mo, d, h = "00", mi = "00", s = "00", fraction = "", zone] = calendar;
  const [year, month, day, hour, minute, second] = [y, mo, d, h, mi, s].map(Number);
  const wallTime = utcMillis(year, month, day, hour, minute, second, Number(fraction.padEnd(3, "0")));
  const wallDate = new Date(wallTime);
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    wallDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new Error("Invalid calendar date or time. Check the day, month, and time fields.");
  }

  if (zone) {
    const compact = zone.replaceAll(":", "");
    const offsetHours = zone.toUpperCase() === "Z" ? 0 : Number(compact.slice(1, 3));
    const offsetMinutes = zone.toUpperCase() === "Z" ? 0 : Number(compact.slice(3, 5));
    const offsetSeconds = Number(compact.slice(5, 7));
    if (offsetHours > 23 || offsetMinutes > 59 || offsetSeconds > 59) {
      throw new Error("Invalid UTC offset.");
    }
    const offset = (offsetHours * 3600 + offsetMinutes * 60 + offsetSeconds) * 1000 * (zone.startsWith("-") ? -1 : 1);
    return result(wallTime - offset, `Explicit offset · ${zone.toUpperCase()}`);
  }
  return result(inTimezone(wallTime, timeZone), `Input timezone · ${timeZone}`);
}

/** Builds the copyable timestamp rows and one section per timezone, in display order. */
export function formatDate(date: Date, timezones: Array<string>, timezonesFirst = false) {
  const sections: Array<FormatSection> = [
    {
      title: "Timestamps",
      rows: [
        {
          id: "seconds",
          icon: "Hourglass",
          label: "Unix seconds",
          value: String(Math.floor(date.getTime() / 1000)),
        },
        {
          id: "milliseconds",
          icon: "Stopwatch",
          label: "Unix milliseconds",
          value: String(date.getTime()),
        },
        { id: "http", icon: "Globe", label: "HTTP / RFC 2822", value: date.toUTCString() },
      ],
    },
  ];
  for (const timeZone of timezones) {
    const p = partsAt(date, timeZone);
    if (p.era === "BC" || +p.year > 9999) {
      throw new Error(`The date in ${timeZone} falls outside years 0001–9999.`);
    }
    const day = `${p.year.padStart(4, "0")}-${p.month}-${p.day}`;
    const time = `${p.hour}:${p.minute}:${p.second}.${p.fractionalSecond}`;
    const offset = p.timeZoneName === "GMT" ? "Z" : p.timeZoneName.replace("GMT", "");
    sections.push({
      title: timeZone,
      rows: [
        { id: `${timeZone}/date`, icon: "Calendar", label: "Date", value: day, subtitle: fullWeekdays.get(p.weekday) },
        { id: `${timeZone}/compact-date`, icon: "BarCode", label: "Compact date", value: day.replaceAll("-", "") },
        {
          id: `${timeZone}/iso`,
          icon: "Code",
          label: offset.length > 6 ? "Zoned date (historical offset)" : "ISO 8601",
          value: `${day}T${time}${offset}`,
        },
        { id: `${timeZone}/sql`, icon: "Terminal", label: "SQL / log", value: `${day} ${time}` },
        {
          id: `${timeZone}/readable`,
          icon: "Text",
          label: "Readable",
          value: `${p.weekday}, ${Number(p.day)} ${months[Number(p.month) - 1]} ${p.year}, ${p.hour}:${p.minute}:${p.second} ${p.timeZoneName}`,
        },
      ],
    });
  }
  return timezonesFirst ? [...sections.slice(1), sections[0]] : sections;
}
