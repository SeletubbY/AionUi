/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { configService } from '@/common/config/configService';
import type { AgentMetadata, AgentSource } from '@/renderer/utils/model/agentTypes';

type AgentIdentity = {
  agent_type?: string;
  agent_source?: AgentSource;
  backend?: string;
  id?: string;
  custom_agent_id?: string;
  is_preset?: boolean;
};

/** Save preferred mode to the agent's own config key */
export async function savePreferredMode(agentKey: string, mode: string): Promise<void> {
  try {
    if (agentKey === 'aionrs') {
      const config = configService.get('aionrs.config');
      await configService.set('aionrs.config', { ...config, preferredMode: mode });
    } else if (agentKey !== 'custom') {
      const config = configService.get('acp.config');
      const backendConfig = config?.[agentKey as string] || {};
      await configService.set('acp.config', { ...config, [agentKey]: { ...backendConfig, preferredMode: mode } });
    }
  } catch {
    /* silent */
  }
}

/** Save preferred model ID to the agent's acp.config key */
export async function savePreferredModelId(agentKey: string, model_id: string): Promise<void> {
  try {
    const config = configService.get('acp.config');
    const backendConfig = config?.[agentKey as string] || {};
    await configService.set('acp.config', { ...config, [agentKey]: { ...backendConfig, preferredModelId: model_id } });
  } catch {
    /* silent */
  }
}

/** Save default aionrs provider/model so the Guid page restores it next session. */
export async function saveAionrsDefaultModel(provider_id: string, use_model: string): Promise<void> {
  try {
    await configService.set('aionrs.defaultModel', { id: provider_id, use_model });
  } catch {
    /* silent */
  }
}

function isRowScopedAgent(agent: AgentIdentity | undefined): boolean {
  return Boolean(agent && (agent.agent_type === 'remote' || agent.agent_source === 'custom'));
}

/** Backend/runtime slot used to create a conversation. Custom ACP rows keep
 *  the legacy `custom` slot while `agent_id` selects the actual row. */
export function getAgentRuntimeBackend(agent: AgentIdentity | undefined, fallbackKey?: string): string {
  if (!agent) return fallbackKey || '';
  if (agent.agent_source === 'custom') return agent.backend || 'custom';
  return agent.backend || agent.agent_type || fallbackKey || '';
}

/** Config key for user preferences. Row-scoped agents must use their row id so
 *  two custom ACP agents do not share `acp.config.custom` or `acp.config.acp`. */
export function getAgentPreferenceKey(agent: AgentIdentity | undefined, fallbackKey?: string): string {
  if (isRowScopedAgent(agent)) {
    return agent?.id || agent?.custom_agent_id || fallbackKey || '';
  }
  return agent?.backend || agent?.agent_type || fallbackKey || '';
}

/** Match cached `/api/agents` metadata by row id first, then by backend/type. */
export function findAgentByPreferenceKey(
  agents: AgentMetadata[] | undefined,
  preferenceKey: string | undefined
): AgentMetadata | undefined {
  if (!agents || !preferenceKey) return undefined;
  return (
    agents.find((a) => a.id === preferenceKey) || agents.find((a) => (a.backend ?? a.agent_type) === preferenceKey)
  );
}

/**
 * Get agent key for selection.
 *
 * Rows that are row-scoped (custom ACP / remote agents) use `agent.id` directly
 * as the key — no namespace prefix. Builtin / internal agents keep `backend` or
 * `agent_type` as the key since there is only one row per type.
 *
 * Note: preset *assistants* (not agents) still use a `custom:<assistantId>`
 * form produced inline by `AssistantSelectionArea`. That is a separate
 * selection path that points at the backend-merged assistant catalog, not
 * `AgentRegistry`.
 */
export const getAgentKey = (agent: {
  agent_type: string;
  agent_source?: AgentSource;
  backend?: string;
  id?: string;
  is_preset?: boolean;
}): string => {
  const rowScoped = agent.agent_type === 'remote' || agent.agent_source === 'custom';
  if (rowScoped && agent.id) return agent.id;
  return agent.backend || agent.agent_type;
};
