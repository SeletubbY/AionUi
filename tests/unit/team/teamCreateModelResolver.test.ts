import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveDefaultTeamAgentModel } from '@/renderer/pages/team/components/teamCreateModelResolver';

const { configGetMock, getAgentsMock } = vi.hoisted(() => ({
  configGetMock: vi.fn(),
  getAgentsMock: vi.fn(),
}));

vi.mock('@/common/config/configService', () => ({
  configService: {
    get: configGetMock,
  },
}));

vi.mock('@/renderer/hooks/agent/useAgents', () => ({
  getAgents: getAgentsMock,
}));

describe('teamCreateModelResolver', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configGetMock.mockReturnValue(undefined);
    getAgentsMock.mockResolvedValue([]);
  });

  it('uses the custom agent row id when resolving the team default model', async () => {
    configGetMock.mockImplementation((key: string) => {
      if (key !== 'acp.config') return undefined;
      return {
        acp: { preferredModelId: 'wrong-acp-model' },
        custom: { preferredModelId: 'wrong-shared-custom-model' },
        'custom-grok-row': { preferredModelId: 'grok-build-console' },
      };
    });

    const model = await resolveDefaultTeamAgentModel({
      agent_type: 'acp',
      conversation_type: 'acp',
      agent_id: 'custom-grok-row',
    });

    expect(model).toBe('grok-build-console');
    expect(getAgentsMock).not.toHaveBeenCalled();
  });

  it('falls back to the matching custom row handshake for agents sharing agent_type=acp', async () => {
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
            current_model_label: 'Pi Model',
            available_models: [{ id: 'pi-model', label: 'Pi Model' }],
          },
        },
      },
      {
        id: 'custom-grok-row',
        name: 'Grok Build Cli',
        agent_type: 'acp',
        agent_source: 'custom',
        enabled: true,
        available: true,
        handshake: {
          available_models: {
            current_model_id: 'grok-build-console',
            current_model_label: 'Grok Build Console',
            available_models: [{ id: 'grok-build-console', label: 'Grok Build Console' }],
          },
        },
      },
    ]);

    const model = await resolveDefaultTeamAgentModel({
      agent_type: 'acp',
      conversation_type: 'acp',
      agent_id: 'custom-grok-row',
    });

    expect(model).toBe('grok-build-console');
  });
});
