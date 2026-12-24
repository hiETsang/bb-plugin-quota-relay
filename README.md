# Quota Relay

A headless plugin for bb 0.52+ (SDK 0.6.255+). Based on the quota notice detection and history handoff approach of [Limit Handoff](https://github.com/iL4897/bb-plugin-limit-handoff), used under the [MIT license](LICENSE). No account proxy, private API or background polling.

## Run

Install Quota Relay in bb-community or run `bb plugin install https://github.com/hiETsang/bb-plugin-quota-relay`. Use Settings → Installed plugins → Quota Relay, or run the following from a trusted terminal. Replace the example ID with one visible, independent root thread. Use a new thread for a new task.

```sh
bb plugin config quota-relay set enabled false
bb plugin config quota-relay set thread thr_REPLACE_ME
bb plugin config quota-relay set order 'claude-code,acp-antigravity,acp-grok'
bb quota-relay status
bb plugin config quota-relay set enabled true
```

Choose up to eight distinct provider IDs. A bare ID uses bb's model selection. To pin a model, use a pair such as `claude-code/your-model-id` from `bb provider models claude-code`. Unavailable targets and providers without accept-edits support are skipped. A catalog check cannot confirm authentication, spend policy or quota. Check those separately before you leave. Keep the machine awake.

## Safety and recovery

- Enable only for a workspace and history you authorize **every** candidate to access. A new thread has edit access and may request approvals. Your existing provider charges apply. The plugin does not check billing or turn on paid overages. Use low-risk, reversible tasks. Do not leave deployments, purchases or other irreversible actions unattended.
- The agent is instructed to read earlier threads with bb and verify actual progress. A prompt is not a transaction. Reading history consumes tokens and provider tools may differ. A failed turn can have partial effects. No guarantee of seamless continuation.
- Only a blocked subscription window with a rate-limit classification or no classification qualifies. Antigravity can also trigger on a standalone English quota notice with a reset interval. Text recognition may miss changed wording or misidentify model output. Spend controls, credits, authentication errors and generic HTTP 429s do not trigger relay.
- Keep Provider retry enabled for Codex and Claude Code. Avoid other retry plugins. A matching future retry is cancelled before creating a successor. Imminent or ambiguous retries, user queues, background agents, extra work environments and child threads block takeover. With no eligible backup the normal retry stays intact.
- The settings select one chain at a time. Disable with `bb plugin config quota-relay set enabled false`. This does not interrupt active work. The status command shows the current thread and prior IDs. An order change pauses an existing chain. Use a fresh root ID to start over. The plugin stores IDs, order and progress in bb plugin storage, not transcripts or credentials.
- If status stays at `dispatching`, check bb's queue and recent threads. An interrupted handoff may already have sent the task or cancelled the old retry. Disable relay, inspect the files, and resume just one thread manually. Never blindly retry both.

## Development

Use Node 22.18+ and npm. Run `npm ci`, `npm run check`, `npm test`, `bb plugin build`, and `bb plugin publish --check`. Tests use the official fake host with synthetic provider events. They do not exhaust subscriptions or verify real provider error formats.
