import type { LaunchProps } from "@raycast/api";
import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  List,
  getPreferenceValues,
  openExtensionPreferences,
} from "@raycast/api";
import { useCallback, useMemo, useState } from "react";

import { formatDate, parseDate, readTimezones, resolveTimezone } from "./datetime";
import type { NumberFormat } from "./datetime";

const numberFormats = [
  { value: "auto", title: "Automatic" },
  { value: "s", title: "Unix Seconds" },
  { value: "ms", title: "Unix Milliseconds" },
  { value: "compact", title: "Compact Date (YYYYMMDD)" },
] as const;

function readSettings() {
  try {
    const preferences = getPreferenceValues<Preferences>();
    const timezones = readTimezones(preferences.timezones);
    const inputTimezone = resolveTimezone(preferences.inputTimezone ?? "local");
    return { timezones, inputTimezone, timezonesFirst: preferences.sectionOrder === "timezones-first", error: "" };
  } catch (error) {
    return {
      timezones: [],
      inputTimezone: "UTC",
      timezonesFirst: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export default function Command(props: LaunchProps<{ arguments: Arguments.Convert }>) {
  const [settings] = useState(readSettings);
  const [searchText, setSearchText] = useState(props.arguments.input ?? "");
  const [inputTimezone, setInputTimezone] = useState(settings.inputTimezone);
  const [numberFormat, setNumberFormat] = useState<NumberFormat>("auto");
  const [now, setNow] = useState(Date.now);
  const inputTimezones = useMemo(
    () => [...new Set([settings.inputTimezone, ...settings.timezones, "UTC"])],
    [settings],
  );
  const conversion = useMemo(() => {
    try {
      const parsed = parseDate(searchText, inputTimezone, now, numberFormat);
      return {
        sections: formatDate(parsed.date, settings.timezones, settings.timezonesFirst),
        source: parsed.source,
        error: "",
      };
    } catch (error) {
      return { sections: [], source: "", error: error instanceof Error ? error.message : String(error) };
    }
  }, [searchText, inputTimezone, now, settings, numberFormat]);

  const refreshCurrentTime = useCallback(() => {
    setNow(Date.now());
    setSearchText("");
  }, []);

  const commonActions = useMemo(
    () => (
      <ActionPanel.Section>
        <ActionPanel.Submenu title="Interpret Numbers As" icon={Icon.NumberList}>
          {numberFormats.map(({ value, title }) => (
            <Action
              key={value}
              title={title}
              icon={numberFormat === value ? Icon.Checkmark : undefined}
              onAction={() => setNumberFormat(value)}
            />
          ))}
        </ActionPanel.Submenu>
        <Action
          title="Use Current Time"
          icon={Icon.Clock}
          shortcut={Keyboard.Shortcut.Common.Refresh}
          onAction={refreshCurrentTime}
        />
        <Action
          title="Configure Display"
          icon={Icon.Gear}
          shortcut={{ modifiers: ["cmd", "shift"], key: "," }}
          onAction={openExtensionPreferences}
        />
      </ActionPanel.Section>
    ),
    [refreshCurrentTime, numberFormat],
  );

  return (
    <List
      navigationTitle="Format Timestamp"
      searchBarPlaceholder="Timestamp, ISO date, YYYY-MM-DD HH:mm:ss, or now"
      searchText={searchText}
      onSearchTextChange={(text) => {
        setSearchText(text);
        setNow(Date.now());
      }}
      filtering={false}
      throttle={false}
      actions={<ActionPanel>{commonActions}</ActionPanel>}
      searchBarAccessory={
        <List.Dropdown tooltip="Timezone for input without an offset" value={inputTimezone} onChange={setInputTimezone}>
          <List.Dropdown.Section title="Input Timezone">
            {inputTimezones.map((zone) => (
              <List.Dropdown.Item key={zone} title={zone} value={zone} />
            ))}
          </List.Dropdown.Section>
        </List.Dropdown>
      }
    >
      {settings.error || conversion.error ? (
        <List.EmptyView
          icon={settings.error ? Icon.Gear : Icon.Calendar}
          title={settings.error ? "Check Timezone Settings" : "Enter a Timestamp or Date"}
          description={settings.error || conversion.error}
        />
      ) : (
        conversion.sections.map((section, index) => (
          <List.Section
            key={section.title}
            title={section.title}
            subtitle={index === 0 ? conversion.source : undefined}
          >
            {section.rows.map((row) => (
              <List.Item
                key={row.id}
                id={row.id}
                title={row.value}
                subtitle={row.subtitle}
                icon={{ source: Icon[row.icon], tintColor: section.title === "Timestamps" ? Color.Orange : Color.Blue }}
                accessories={[{ text: row.label }]}
                actions={
                  <ActionPanel>
                    <ActionPanel.Section>
                      <Action.CopyToClipboard title="Copy Value" content={row.value} />
                      <Action.Paste
                        title="Paste Value"
                        content={row.value}
                        shortcut={{ modifiers: ["cmd"], key: "return" }}
                      />
                    </ActionPanel.Section>
                    {commonActions}
                  </ActionPanel>
                }
              />
            ))}
          </List.Section>
        ))
      )}
    </List>
  );
}
