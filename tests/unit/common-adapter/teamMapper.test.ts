import { describe, expect, it } from 'vitest';

import { fromBackendAgent, toBackendAgent } from '@/common/adapter/teamMapper';

describe('teamMapper', () => {
  it('forwards custom ACP agent_id so team spawn can resolve the configured command', () => {
    const customAcpAgent = {
      role: 'teammate',
      agent_type: 'acp',
      agent_name: 'Pi ACP',
      conversation_type: 'acp',
      status: 'idle',
      model: 'default',
      agent_id: 'custom-pi-acp-row',
    } as Parameters<typeof toBackendAgent>[0] & { agent_id: string };

    expect(toBackendAgent(customAcpAgent)).toMatchObject({
      name: 'Pi ACP',
      role: 'teammate',
      backend: 'acp',
      model: 'default',
      agent_id: 'custom-pi-acp-row',
    });
  });

  it('continues forwarding preset assistant custom_agent_id separately from agent_id', () => {
    expect(
      toBackendAgent({
        role: 'leader',
        agent_type: 'codex',
        agent_name: 'Leader',
        conversation_type: 'acp',
        status: 'pending',
        model: 'default',
        custom_agent_id: 'assistant-preset-id',
      })
    ).toMatchObject({
      name: 'Leader',
      role: 'lead',
      backend: 'codex',
      model: 'default',
      custom_agent_id: 'assistant-preset-id',
    });
  });

  it('preserves agent_id when reading team agents back from the backend', () => {
    expect(
      fromBackendAgent({
        slot_id: 'slot-1',
        conversation_id: 'conversation-1',
        role: 'teammate',
        backend: 'acp',
        name: 'Pi ACP',
        status: 'idle',
        agent_id: 'custom-pi-acp-row',
      }).agent_id
    ).toBe('custom-pi-acp-row');
  });
});
