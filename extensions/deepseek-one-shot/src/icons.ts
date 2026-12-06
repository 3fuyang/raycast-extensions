import { Color, Icon } from "@raycast/api";
import type { Image } from "@raycast/api";

import type { Intent } from "./conversation";

export const intentIcons = {
  chat: { source: Icon.SpeechBubbleActive, tintColor: Color.Blue },
  summarize: { source: Icon.ShortParagraph, tintColor: Color.Purple },
  explain: { source: Icon.LightBulb, tintColor: Color.Orange },
  validate: { source: Icon.MagnifyingGlass, tintColor: Color.Green },
} satisfies Record<Intent, Image.ImageLike>;

export const keyIcon = { source: Icon.Key, tintColor: Color.SecondaryText };
