# DeepSeek One-Shot

Open **DeepSeek One-Shot** in Raycast to ask a single question or use **Summarize**, **Explain**, or **Fact Check** on selected text. Each new session holds only one prompt and one response.

## Connect an account

Open **Manage API Keys**. **Create Key on DeepSeek** opens the provider's [key dashboard](https://platform.deepseek.com/api_keys). Use **Add API Key** to paste the issued key and give it a name. The first saved key becomes active. Select another key with Return, or use its action menu to rename it, replace its secret, or remove the local profile. Removing a profile leaves the provider key active until you revoke it on DeepSeek.

Profiles are stored in [Raycast's encrypted local storage](https://developers.raycast.com/api-reference/storage). The selected key authenticates requests directly to DeepSeek.

## Chat

Choose **New Chat** or a quick action. Quick actions prefill the selection from your frontmost app when available. With **Thinking for New Chats → By Model**, Flash starts with **High** thinking effort and Pro starts with thinking off. Use the composer switch for a single request, or choose **Off**, **Low**, **High**, or **Max** in Raycast preferences for a persistent override.

**Fact Check** takes a claim or a yes/no question, such as "You are not Claude, are you?" It asks for a direct verdict, the evidence or counterexample behind it, and any conditions that change the answer.

For current evidence, choose **DeepSeek Flash** and enable **Live Sources → Search public sources** before sending. [DeepSeek web tools](https://api-docs.deepseek.com/guides/web_tools/)

History lives in a local SQLite database in the extension's support directory. Each request sends the selected action's instructions in the system message and your exact input in the user message.

## Session token usage

Open **⌘K → View Token Usage** on a saved exchange for the input and output tokens DeepSeek reported. Cached input and reasoning output appear when available. An interrupted stream can have unknown usage. Older conversations retain their recorded totals, including partial reports.

## Local development

From the repository root, run `pnpm install --frozen-lockfile` and `pnpm --filter deepseek-one-shot dev`.

Run `pnpm --filter deepseek-one-shot check` for lint, formatting, tests, and a production build. The tests use temporary databases and simulated API responses.

The extension icon uses the [one from DeepSeek's API documentation](https://api-docs.deepseek.com/img/favicon.svg) but does not represent the company.
