import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getState, callRuntimeRpc, tryRuntimeTargetForWorktreeOwner, buildAgentSessionForkPrompt } =
  vi.hoisted(() => ({
    getState: vi.fn(),
    callRuntimeRpc: vi.fn(),
    tryRuntimeTargetForWorktreeOwner: vi.fn(() => ({ kind: 'local' })),
    buildAgentSessionForkPrompt: vi.fn((args: Record<string, unknown>) => JSON.stringify(args))
  }))

vi.mock('@/store/index', () => ({ useAppStore: { getState } }))
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({ callRuntimeRpc }))
vi.mock('@/store/slices/worktrees/listing/worktree-owner-target', () => ({
  tryRuntimeTargetForWorktreeOwner
}))
vi.mock('@/lib/agent-session/context/terminal-context-text', () => ({
  readTerminalContextText: () => 'captured'
}))
vi.mock('#shared/agent-session/conversation-context/agent-session-fork-context', () => ({
  buildAgentSessionForkPrompt
}))

import { prepareAgentSessionForkFromPane } from './terminal-agent-session-fork'

const leafId = '00000000-0000-4000-8000-000000000001'
const pane = { leafId, terminal: { focus: vi.fn() } } as never

describe('prepareAgentSessionForkFromPane', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('resolves a pending Orca session ID for the same provider session', async () => {
    const status = {
      agentType: 'codex',
      orcaSessionId: null,
      providerSession: { key: 'codex', id: 'provider-1' }
    }
    getState.mockReturnValue({
      agentStatusByPaneKey: new Map([[`tab:${leafId}`, status]]),
      tabsByWorktree: { worktree: [] }
    })
    callRuntimeRpc.mockResolvedValue({ orcaSessionId: 'orca-1' })

    await prepareAgentSessionForkFromPane({
      pane,
      tabId: 'tab',
      worktreeId: 'worktree',
      groupId: null
    })

    expect(callRuntimeRpc).toHaveBeenCalledWith(
      { kind: 'local' },
      'terminal.agentId',
      expect.objectContaining({ paneKey: expect.any(String), worktreeId: 'worktree' })
    )
    expect(buildAgentSessionForkPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ parentSessionId: 'orca-1' })
    )
  })

  it('drops a lookup result when the pane changes provider session', async () => {
    const first = {
      agentType: 'codex',
      orcaSessionId: null,
      providerSession: { key: 'codex', id: 'provider-1' }
    }
    const second = { ...first, providerSession: { key: 'codex', id: 'provider-2' } }
    getState.mockReturnValueOnce({
      agentStatusByPaneKey: new Map([[`tab:${leafId}`, first]]),
      tabsByWorktree: { worktree: [] }
    })
    getState.mockReturnValueOnce({ agentStatusByPaneKey: new Map([[`tab:${leafId}`, second]]) })
    callRuntimeRpc.mockResolvedValue({ orcaSessionId: 'stale' })

    await prepareAgentSessionForkFromPane({
      pane,
      tabId: 'tab',
      worktreeId: 'worktree',
      groupId: null
    })

    expect(buildAgentSessionForkPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ parentSessionId: undefined })
    )
  })
})
