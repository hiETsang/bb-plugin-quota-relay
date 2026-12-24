## Continue a task across providers

Choose one root thread and an ordered list of backups. When BB reports a blocked subscription window, Quota Relay can start a new thread in the same workspace. It asks the next agent to read the previous threads and check the files before continuing. Each provider gets at most one place in the chain.

## Set up

- Install and sign in to the providers you want. Keep BB's built-in Provider retry enabled for Codex and Claude Code.
- In the plugin settings, enter a root thread ID and a comma-separated list such as `claude-code,acp-antigravity,acp-grok`. Use `provider/model` to pin a model.
- Run `bb quota-relay status` to check availability, then enable automatic handoffs. It starts off disabled.

## Limits and privacy

The next provider can read conversation history and workspace files and can edit files. Your provider plans, credits or paid API usage apply. Availability does not guarantee login, quota or price.

Only structured subscription limits and a specific English Antigravity reset notice qualify. Other providers may not report a usable signal. A conflicting queue stops the handoff. A matching scheduled retry is removed before dispatch to avoid duplicate work. If dispatch is uncertain, inspect both threads before restarting. The chain never loops.
