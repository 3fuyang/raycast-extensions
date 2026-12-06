import { Detail } from "@raycast/api";

import { sessionTokensLabel } from "./usage";
import type { SessionUsage } from "./usage";

function breakdown(tokens: number, included: number, reports: number) {
  const count = tokens.toLocaleString();
  return included === reports ? count : `${count} (${included} of ${reports} reports)`;
}

interface Props {
  stats: SessionUsage;
}

export function UsageMetadata({ stats }: Props) {
  return (
    <Detail.Metadata>
      <Detail.Metadata.Label title="Session Total" text={sessionTokensLabel(stats)} />
      <Detail.Metadata.Label title="Usage Reports" text={`${stats.reports} of ${stats.requests} requests`} />
      {stats.reports > 0 && <Detail.Metadata.Separator />}
      {stats.reports > 0 && <Detail.Metadata.Label title="Input Tokens" text={stats.inputTokens.toLocaleString()} />}
      {stats.cachedInputTokens !== null && (
        <Detail.Metadata.Label
          title="Of Which Cached"
          text={breakdown(stats.cachedInputTokens, stats.cacheReports, stats.reports)}
        />
      )}
      {stats.reports > 0 && <Detail.Metadata.Label title="Output Tokens" text={stats.outputTokens.toLocaleString()} />}
      {stats.reasoningTokens !== null && (
        <Detail.Metadata.Label
          title="Of Which Reasoning"
          text={breakdown(stats.reasoningTokens, stats.reasoningReports, stats.reports)}
        />
      )}
    </Detail.Metadata>
  );
}
