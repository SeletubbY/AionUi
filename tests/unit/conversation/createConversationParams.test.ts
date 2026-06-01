import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AgentMetadata } from '@/renderer/utils/model/agentTypes';
import { buildCliAgentParams } from '@/renderer/pages/conversation/utils/createConversationParams';

const { configGetMock, getAgentsMock } = vi.hoisted(() => ({
  configGetMock: vi.fn(),
  getAgentsMock: vi.fn(),
}));

vi.mock('@/common/config/configService', () => ({
  configService: {
    get: configGetMock,
  },
}));

vi.mock('@/common', () => ({
  ipcBridge: {
    mode: {
      listProviders: { invoke: vi.fn() },
    },
  },
}));

vi.mock('@/renderer/hooks/agent/useAgents', () => ({
  getAgents: getAgentsMock,
}));

const customGrokAgent = {
  id: 'custom-grok-row',
  name: 'Grok Build Cli',
  agent_type: 'acp',
  agent_source: 'custom',
  enabled: true,
  available: true,
} satisfies AgentMetadata;

describe('createConversationParams', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configGetMock.mockReturnValue(undefined);
    getAgentsMock.mockResolvedValue([]);
  });

  it('uses the custom agent row id for preferred ACP model lookup', async () => {
    configGetMock.mockImplementation((key: string) => {
      if (key !== 'acp.config') return undefined;
      return {
        acp: { preferredModelId: 'wrong-acp-model' },
        custom: { preferredModelId: 'wrong-shared-custom-model' },
        'custom-grok-row': { preferredModelId: 'grok-build-console' },
      };
    });

    const params = await buildCliAgentParams(customGrokAgent, 'E:\\workspace');

    expect(params.type).toBe('acp');
    expect(params.extra.backend).toBe('custom');
    expect(params.extra.agent_id).toBe('custom-grok-row');
    expect(params.extra.current_model_id).toBe('grok-build-console');
    expect(getAgentsMock).not.toHaveBeenCalled();
  });

  it('falls back to the matching custom row handshake instead of the first acp row', async () => {
    configGetMock.mockImplementation((key: string) => (key === 'acp.config' ? {} : undefined));
    getAgentsMock.mockResolvedValue([
      {
        id: 'custom-pi-row',
        name: 'Pi',
        agent_type: 'acp',
        agent_source: 'custom',
        enabled: true,
        available: true,
        handshake: {
          available_models: {
            current_model_id: 'pi-model',
            available_models: [{ id: 'pi-model', label: 'Pi Model' }],
          },
        },
      },
      {
        ...customGrokAgent,
        handshake: {
          available_models: {
            current_model_id: 'grok-build-console',
            available_models: [{ id: 'grok-build-console', label: 'Grok Build Console' }],
          },
        },
      },
    ]);

    const params = await buildCliAgentParams(customGrokAgent, 'E:\\workspace');

    expect(params.extra.current_model_id).toBe('grok-build-console');
  });
});
