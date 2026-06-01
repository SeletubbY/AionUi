import { describe, expect, it } from 'vitest';

import {
  getAgentPreferenceKey,
  getAgentRuntimeBackend,
} from '@/renderer/pages/guid/hooks/agentSelectionUtils';
import { assistantToOption, cliAgentToOption } from '@/renderer/pages/team/components/agentSelectUtils';
import type { Assistant } from '@/common/types/agent/assistantTypes';
import type { AgentMetadata } from '@/renderer/utils/model/agentTypes';

describe('team agent select utils', () => {
  it('uses agent_id for custom CLI agents that must resolve command configuration', () => {
    const option = cliAgentToOption({
      id: 'custom-pi-acp-row',
      name: 'Pi ACP',
      agent_type: 'acp',
      agent_source: 'custom',
      backend: 'acp',
      enabled: true,
      available: true,
      team_capable: true,
    } satisfies AgentMetadata);

    expect(option).toMatchObject({
      id: 'custom-pi-acp-row',
      source: 'cli',
      agent_id: 'custom-pi-acp-row',
    });
    expect(option.custom_agent_id).toBeUndefined();
  });

  it('does not add agent_id for built-in backend rows', () => {
    const option = cliAgentToOption({
      id: 'codex',
      name: 'Codex',
      agent_type: 'acp',
      agent_source: 'builtin',
      backend: 'codex',
      enabled: true,
      available: true,
      team_capable: true,
    } satisfies AgentMetadata);

    expect(option.agent_id).toBeUndefined();
    expect(option.backend).toBe('codex');
  });

  it('uses custom_agent_id for preset assistants', () => {
    const option = assistantToOption(
      {
        id: 'assistant-preset-id',
        name: 'Preset Assistant',
        preset_agent_type: 'codex',
        avatar: 'robot',
      } as Assistant,
      new Set(['codex'])
    );

    expect(option).toMatchObject({
      id: 'assistant-preset-id',
      source: 'preset',
      custom_agent_id: 'assistant-preset-id',
      team_capable: true,
    });
    expect(option.agent_id).toBeUndefined();
  });

  it('uses row id as the custom ACP preference key while keeping the runtime custom slot', () => {
    const customAgent = {
      id: 'custom-grok-row',
      name: 'Grok Build Cli',
      agent_type: 'acp',
      agent_source: 'custom',
      enabled: true,
      available: true,
    } satisfies AgentMetadata;

    expect(getAgentPreferenceKey(customAgent)).toBe('custom-grok-row');
    expect(getAgentRuntimeBackend(customAgent)).toBe('custom');
  });
});
