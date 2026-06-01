# Custom ACP agents cannot reliably join teams

## Summary

Custom ACP agents such as `pi-acp` or `grok --no-auto-update agent stdio` can be configured as standalone agents, but the current team creation and team-spawn pipeline appears to lose the custom agent row identity before the request reaches the backend. As a result, a Codex leader may be unable to spawn these agents as teammates even when the same custom agent works in single-chat mode.

Follow-up investigation found two adjacent custom-agent bugs:

- GUI-launched Windows builds may start `aioncore` with a PATH that cannot resolve user-installed CLIs such as `grok`, so an existing custom row can become unavailable after restart.
- ACP model preferences were keyed by shared slots such as `custom` or `acp` instead of the custom agent row id, so Pi and Grok could overwrite each other's remembered model.

## User-visible symptom

- User creates a custom ACP agent with a command and arguments.
- The agent is expected to be team-compatible because its ACP handshake exposes MCP stdio capability.
- A team is created with Codex or another ACP leader.
- The leader is asked to add the custom agent as a teammate.
- The teammate is not spawned, is spawned with the wrong backend, or falls back to a generic ACP/backend identity instead of the configured custom command.

## Affected examples

- `pi-acp`
- `grok --no-auto-update agent stdio`
- Any user-defined ACP command whose runtime identity must be resolved from the `agent_metadata` row rather than from a built-in backend key.

## Code evidence

Single-chat custom agent flow preserves the row identity:

- `packages/desktop/src/renderer/pages/conversation/utils/createConversationParams.ts`
  - `buildCliAgentParams()` sends `agent_id: agent.id`.
- `packages/desktop/src/renderer/pages/guid/hooks/useGuidSend.ts`
  - ACP conversation creation passes `agent_id: acpAgentInfo?.id`.
- `packages/desktop/src/common/utils/buildAgentConversationParams.ts`
  - ACP conversations store `extra.agent_id` and optionally `extra.custom_agent_id`.

Team flow drops that identity:

- `packages/desktop/src/renderer/pages/team/components/agentSelectUtils.tsx`
  - `cliAgentToOption()` keeps `id`, `name`, `backend`, `icon`, and `team_capable`.
  - It does not preserve `agent_id`, `agent_source`, `command`, `args`, or `env`.
- `packages/desktop/src/renderer/pages/team/components/TeamCreateModal.tsx`
  - Team leader creation writes `custom_agent_id: dispatchAgent?.id`.
  - It does not write a distinct `agent_id`.
- `packages/desktop/src/common/types/team/teamTypes.ts`
  - `TeamAgent` has `custom_agent_id` but no `agent_id`.
- `packages/desktop/src/common/adapter/teamMapper.ts`
  - `toBackendAgent()` sends only `name`, `role`, `backend`, `model`, and optional `custom_agent_id`.
  - The backend receives no explicit custom ACP metadata row id.

This means preset assistants and custom ACP execution rows are both represented with `custom_agent_id`, even though they are different concepts:

- Preset assistant id: resolves assistant rules, skills, and preset backend.
- Custom ACP agent row id: resolves command, args, env, handshake, and runtime capability.

## Why this can break team spawn

The team backend needs enough information to resolve the actual process to launch. For built-in backends, `backend: "codex"` or `backend: "claude"` is sufficient. For user-defined ACP agents, the backend likely needs the `agent_metadata.id` row so it can load the configured command, arguments, environment, and cached handshake.

The single-chat path provides that via `agent_id`; the team path currently does not.

## Existing test gap

There is a useful deterministic E2E test at:

- `tests/e2e/specs/team-describe-assistant.e2e.ts`

It validates `team_describe_assistant` and `team_spawn_agent` through the real Team MCP TCP bridge, but it covers preset assistants using `custom_agent_id`. It does not cover user-defined ACP agent rows such as `pi-acp` or `grok`.

There are also older team E2E tests under:

- `tests/e2e/cases/teams/`

Several of these still reference stale selectors such as `team-create-leader-select`, while the current `TeamCreateModal` renders agent options differently. They should not be treated as reliable coverage until refreshed.

## Suggested headless regression test

Add a deterministic E2E or integration test that avoids natural-language uncertainty:

1. Register a fake custom ACP agent through `/api/agents/custom`.
2. Use `tests/fixtures/fake-acp-cli/index.js` as the command target.
3. Make the fake ACP handshake advertise MCP stdio capability in the same shape consumed by `AgentMetadata.handshake.agent_capabilities.mcp_capabilities.stdio`.
4. Create a team with a Codex or fake ACP leader.
5. Call `team.ensureSession`.
6. Read `TEAM_MCP_PORT` and `TEAM_MCP_TOKEN` from the leader conversation's Team MCP config.
7. Invoke the Team MCP TCP bridge directly with `team_spawn_agent`, passing the custom ACP agent row id.
8. Assert that the spawned teammate preserves the custom row identity and resolves to the expected backend/command configuration.

## Suggested fix direction

- Add `agent_id?: string` to `TeamAgent`.
- Preserve the custom ACP row id from `AgentMetadata.id` through `TeamAgentOption`.
- Send `agent_id` through `toBackendAgent()` for ACP/custom rows.
- Reserve `custom_agent_id` for preset assistant ids, or explicitly document and normalize any backwards-compatible aliasing.
- Update Team MCP `team_spawn_agent` docs/schema so leaders can spawn either:
  - built-in backend agents by backend key;
  - preset assistants by `custom_agent_id`;
  - custom ACP agents by `agent_id`.
- Before starting `aioncore`, supplement GUI PATH with common user CLI bin directories such as `%USERPROFILE%\.grok\bin`.
- Use the custom ACP row id as the preference/model-cache key across Guid, conversation, and team model resolution.

## Current status

Fixed in the renderer/Electron layer:

- Team creation now preserves `agent_id` separately from preset `custom_agent_id`.
- Team default model resolution accepts `agent_id` and prefers row-specific ACP model preferences/cached handshake data.
- Guid and conversation ACP model selection now persist custom agent models under the row id.
- Windows GUI PATH is supplemented before backend startup, covering the observed `grok` restart disappearance when the CLI lives under `%USERPROFILE%\.grok\bin`.

Fixed in AionCore:

- Team API request DTOs now accept `agent_id` for team creation and `add_agent`.
- Team conversation extras now preserve `agent_id`, `agent_source`, and `agent_name` so custom ACP rows survive restart and warmup.
- Team member JSON/responses now also carry `agent_id`, so the UI does not collapse a custom teammate back to generic `acp` after reload.
- Team MCP now exposes `team_list_agents`, which returns spawnable catalog rows and the exact `agent_id` to use for custom ACP agents.
- The `aioncore mcp-team-stdio` wrapper now registers and forwards `team_list_agents` as well. This is the tool surface Codex leaders actually see, so adding the TCP tool alone is not sufficient.
- `team_spawn_agent` now accepts `agent_id`; dynamic teammate spawn resolves the catalog row, keeps its model, and writes the ACP row identity into the spawned conversation.
- The `mcp-team-stdio` wrapper also forwards `agent_id` in `team_spawn_agent`, so leaders can use the exact id returned by `team_list_agents`.
- Compatibility fallback: `team_list_models` now also includes `agent_id`/`spawn_with` metadata, and `team_spawn_agent` accepts a custom ACP row id through the legacy `agent_type` field. This covers MCP clients that cached an older tool schema and cannot see `team_list_agents` or `agent_id` immediately.
- The packaged `out/win-unpacked` runtime has been updated with the locally rebuilt x64 `aioncore.exe`.

Validated with focused unit tests and TypeScript. Full unit suite still has unrelated preview import timeout failures.

## Live validation note

On 2026-06-01, a leader invoked:

```json
{"name":"team_spawn_agent","arguments":{"name":"Grok","agent_type":"fb417593","model":"grok-build-console"}}
```

The backend accepted the legacy `agent_type` value as the custom Grok ACP row id and persisted the spawned teammate with `agent_id: "fb417593"`. After rebuilding and replacing bundled `aioncore.exe`, `GET /api/teams` also returns that `agent_id` in the Grok teammate response.

The created Grok teammate then failed during model execution with:

```text
USER_LLM_PROVIDER_PERMISSION_DENIED
SuperGrok Heavy subscription required
Request URL: https://cli-chat-proxy.grok.com/v1/chat/completions
```

That is a different failure layer: AionUi resolved and launched the custom ACP agent, but the Grok CLI/provider rejected the selected model for the current account. AionUi should surface this clearly, but it cannot bypass the provider entitlement check. Workarounds are to spawn the same custom row with a model available to the current Grok account, or use another configured ACP agent such as Pi.
