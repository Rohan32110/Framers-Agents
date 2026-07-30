'use client'
export const dynamic = 'force-dynamic'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { AppShell } from '@/components/framer-agent/app-shell'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { nodeTypes } from '@/components/framer-agent/workflow/nodes'
import { useStudentData } from '@/hooks/use-student-data'
import { useStudySettings } from '@/components/framer-agent/study-settings-provider'
import { useGoogleAuth } from '@/lib/google-auth'
import { GROQ_MODELS } from '@/lib/groq'
import { Play, Loader2 } from 'lucide-react'

export default function WorkflowsPage() {
  const { accessToken } = useStudentData()
  // Shared with Settings — toggles here and there stay in sync.
  const {
    settings,
    googleConnected,
    setLocal: setSettings,
    save,
    refresh: loadSettings,
  } = useStudySettings()
  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)


  // Persist a single setting, optimistically updating local state.
  const patchSetting = useCallback(async (
    key: 'morningEmailEnabled' | 'calendarAutoPushEnabled' | 'preferredModel',
    value: boolean | string | null
  ) => {
    if (!accessToken) return
    setBusy(key)
    // Remember the prior value so a failed save can roll the toggle back.
    let prev: boolean | string | null = null
    setSettings((s) => {
      prev = s[key] as boolean | string | null
      return { ...s, [key]: value }
    })
    try {
      // The provider merges this patch into the full settings object before
      // POSTing, so a single toggle can never clobber the other fields.
      const ok = await save({ [key]: value })
      if (!ok) throw new Error('save failed')
    } catch {
      // Roll back the optimistic toggle so the UI reflects reality.
      setSettings((s) => ({ ...s, [key]: prev }))
      setTestResult({ ok: false, msg: "Couldn't save that change — please try again." })
      setTimeout(() => setTestResult(null), 5000)
    } finally {
      setBusy(null)
    }
  }, [accessToken, save, setSettings])

  // After a successful Google connect, mark connected AND turn auto-push on —
  // connecting IS the user's intent to activate, so don't make them click twice.
  const onGoogleConnected = useCallback(async () => {
    setSettings({ calendarAutoPushEnabled: true })
    await patchSetting('calendarAutoPushEnabled', true)
    // Refresh so `googleConnected` (server-derived, not part of settings)
    // reflects the new connection.
    await loadSettings()
  }, [patchSetting, loadSettings, setSettings])

  const { connect } = useGoogleAuth(accessToken, onGoogleConnected)

  // The effective primary model = the user's chosen one, else the default first.
  const primaryModel = settings.preferredModel ?? GROQ_MODELS[0]

  // ── Build nodes ────────────────────────────────────────────────────────────
  const initialNodes: Node[] = useMemo(() => {
    const nodes: Node[] = [
      { id: 'trigger', type: 'trigger', position: { x: 0, y: 180 }, data: { label: 'Daily 6:00 AM', sublabel: 'Schedule trigger' } },
      { id: 'agent', type: 'agent', position: { x: 250, y: 175 }, data: { models: GROQ_MODELS.length } },
    ]
    // Groq model cluster (right of agent). The chosen primary is highlighted;
    // click any model to make it the agent's primary (fallback still applies).
    GROQ_MODELS.forEach((m, i) => {
      nodes.push({
        id: `model-${i}`,
        type: 'model',
        position: { x: 520, y: i * 62 },
        data: { model: m, primary: m === primaryModel, selectable: true },
      })
    })
    // Tool nodes (below, fed by agent)
    nodes.push(
      {
        id: 'calendar',
        type: 'tool',
        position: { x: 250, y: 360 },
        data: {
          label: 'Google Calendar', sublabel: 'Auto-push study plan',
          logo: '/tools/calendar.png', accent: 'var(--accent-sky)',
          connected: googleConnected && settings.calendarAutoPushEnabled,
        },
      },
      {
        id: 'gmail',
        type: 'tool',
        position: { x: 250, y: 460 },
        data: {
          label: 'Gmail', sublabel: 'Morning briefing email',
          logo: '/tools/gmail.png', accent: '#EA4335',
          connected: settings.morningEmailEnabled,
        },
      },
      { id: 'drive', type: 'tool', position: { x: 520, y: 380 }, data: { label: 'Google Drive', comingSoon: true } },
      { id: 'sheets', type: 'tool', position: { x: 520, y: 470 }, data: { label: 'Sheets', comingSoon: true } },
    )
    return nodes
  }, [settings, googleConnected, primaryModel])

  const initialEdges: Edge[] = useMemo(() => {
    const e = (id: string, source: string, target: string, active: boolean, color = 'var(--accent-sky)'): Edge => ({
      id, source, target,
      animated: active && running ? true : active,
      style: { stroke: active ? color : 'var(--border)', strokeWidth: active ? 2 : 1.4 },
    })
    return [
      e('t-a', 'trigger', 'agent', true, 'var(--accent-sky)'),
      ...GROQ_MODELS.map((m, i) => e(`a-m${i}`, 'agent', `model-${i}`, m === primaryModel, 'var(--accent-sky)')),
      e('a-cal', 'agent', 'calendar', googleConnected && settings.calendarAutoPushEnabled, 'var(--accent-sky)'),
      e('a-gmail', 'agent', 'gmail', settings.morningEmailEnabled, '#EA4335'),
      e('a-drive', 'agent', 'drive', false),
      e('a-sheets', 'agent', 'sheets', false),
    ]
  }, [settings, googleConnected, running, primaryModel])

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)

  // Keep nodes/edges in sync when settings change.
  useEffect(() => { setNodes(initialNodes) }, [initialNodes, setNodes])
  useEffect(() => { setEdges(initialEdges) }, [initialEdges, setEdges])

  // Click handler: tool nodes toggle automations; model nodes set the primary.
  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.id === 'calendar') {
      if (!googleConnected) { connect(); return }
      patchSetting('calendarAutoPushEnabled', !settings.calendarAutoPushEnabled)
    } else if (node.id === 'gmail') {
      patchSetting('morningEmailEnabled', !settings.morningEmailEnabled)
    } else if (node.id.startsWith('model-')) {
      const model = (node.data as { model?: string })?.model
      if (model) patchSetting('preferredModel', model)
    }
  }, [settings, googleConnected, connect, patchSetting])

  async function testRun() {
    if (!accessToken) return
    setRunning(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/agent/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({}),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setTestResult({ ok: true, msg: `Sent to ${data.to ?? 'your inbox'}` })
      } else {
        setTestResult({ ok: false, msg: data.error ?? data.detail ?? `Failed (${res.status})` })
      }
    } catch (err) {
      setTestResult({ ok: false, msg: err instanceof Error ? err.message : 'Network error' })
    } finally {
      setRunning(false)
      setTimeout(() => setTestResult(null), 8000)
    }
  }

  const activeCount =
    (googleConnected && settings.calendarAutoPushEnabled ? 1 : 0) +
    (settings.morningEmailEnabled ? 1 : 0)

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        <div className="p-4 md:p-5 shrink-0">
          <PageHero
            Icon={Play}
            eyebrow="Automation"
            title="Workflows"
            description="Connect tools to your agent. Click a tool to wire it up, or a model to make it primary."
            accentColor="violet"
            stats={
              <>
                <StatPill value={GROQ_MODELS.length} label="Models" valueColor="var(--accent-sky)" />
                <StatPill value={activeCount} label="Active" valueColor="var(--accent-sky)" />
              </>
            }
          />
        </div>

        {/* Toolbar */}
        <div className="px-4 md:px-5 pb-3 flex items-center justify-between shrink-0">
          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
            {googleConnected
              ? 'Google connected — toggle Calendar/Gmail. '
              : 'Click Google Calendar to connect. '}
            <span style={{ color: 'var(--accent-sky)' }}>Primary model: {primaryModel}</span>
            {busy === 'preferredModel' && ' · saving…'}
          </p>
          <div className="flex items-center gap-3 shrink-0">
            {testResult && (
              <span
                className="text-[11px] font-medium px-2.5 py-1 rounded-md max-w-65 truncate"
                style={
                  testResult.ok
                    ? { color: 'var(--accent-sky)', background: 'var(--muted)' }
                    : { color: 'var(--accent-sky)', background: 'var(--muted)' }
                }
                title={testResult.msg}
              >
                {testResult.ok ? '✓ ' : '✕ '}{testResult.msg}
              </span>
            )}
            <button
              onClick={testRun}
              disabled={running || !accessToken}
              className="flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-lg transition-all disabled:opacity-50"
              style={{ background: 'var(--accent-sky)', color: '#fff' }}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {running ? 'Sending…' : 'Test run'}
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 min-h-115 mx-4 md:mx-5 mb-5 rounded-xl overflow-hidden"
          style={{ border: '1px solid var(--border)', background: 'var(--background)' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            proOptions={{ hideAttribution: true }}
            nodesConnectable={false}
            className="framer-flow"
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.6} color="var(--border)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>
    </AppShell>
  )
}
