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
import { useGoogleAuth } from '@/lib/google-auth'
import { GROQ_MODELS } from '@/lib/groq'
import { Play, Loader2 } from 'lucide-react'

interface SettingsState {
  morningEmailEnabled: boolean
  calendarAutoPushEnabled: boolean
  googleConnected: boolean
  preferredModel: string | null
}

export default function WorkflowsPage() {
  const { accessToken } = useStudentData()
  const [settings, setSettings] = useState<SettingsState>({
    morningEmailEnabled: false,
    calendarAutoPushEnabled: false,
    googleConnected: false,
    preferredModel: null,
  })
  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const loadSettings = useCallback(async () => {
    if (!accessToken) return
    const res = await fetch('/api/study-settings', { headers: { Authorization: `Bearer ${accessToken}` } })
    if (res.ok) {
      const d = await res.json()
      setSettings({
        morningEmailEnabled: !!d.morningEmailEnabled,
        calendarAutoPushEnabled: !!d.calendarAutoPushEnabled,
        googleConnected: !!d.googleConnected,
        preferredModel: d.preferredModel ?? null,
      })
    }
  }, [accessToken])

  useEffect(() => { loadSettings() }, [loadSettings])

  // Persist a single setting, optimistically updating local state.
  const patchSetting = useCallback(async (
    key: 'morningEmailEnabled' | 'calendarAutoPushEnabled' | 'preferredModel',
    value: boolean | string | null
  ) => {
    if (!accessToken) return
    setBusy(key)
    setSettings((s) => ({ ...s, [key]: value }))
    try {
      // Read current, then write back with the one field changed.
      const cur = await fetch('/api/study-settings', { headers: { Authorization: `Bearer ${accessToken}` } }).then((r) => r.json())
      await fetch('/api/study-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ ...cur, [key]: value }),
      })
    } finally {
      setBusy(null)
    }
  }, [accessToken])

  // After a successful Google connect, mark connected AND turn auto-push on —
  // connecting IS the user's intent to activate, so don't make them click twice.
  const onGoogleConnected = useCallback(async () => {
    setSettings((s) => ({ ...s, googleConnected: true, calendarAutoPushEnabled: true }))
    await patchSetting('calendarAutoPushEnabled', true)
    await loadSettings()
  }, [patchSetting, loadSettings])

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
          logo: '/tools/calendar.png', accent: '#4F8EF7',
          connected: settings.googleConnected && settings.calendarAutoPushEnabled,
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
  }, [settings, primaryModel])

  const initialEdges: Edge[] = useMemo(() => {
    const e = (id: string, source: string, target: string, active: boolean, color = 'var(--accent-violet)'): Edge => ({
      id, source, target,
      animated: active && running ? true : active,
      style: { stroke: active ? color : 'var(--border-mid)', strokeWidth: active ? 2 : 1.4 },
    })
    return [
      e('t-a', 'trigger', 'agent', true, '#8B5CF6'),
      ...GROQ_MODELS.map((m, i) => e(`a-m${i}`, 'agent', `model-${i}`, m === primaryModel, '#22D3EE')),
      e('a-cal', 'agent', 'calendar', settings.googleConnected && settings.calendarAutoPushEnabled, '#4F8EF7'),
      e('a-gmail', 'agent', 'gmail', settings.morningEmailEnabled, '#EA4335'),
      e('a-drive', 'agent', 'drive', false),
      e('a-sheets', 'agent', 'sheets', false),
    ]
  }, [settings, running, primaryModel])

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)

  // Keep nodes/edges in sync when settings change.
  useEffect(() => { setNodes(initialNodes) }, [initialNodes, setNodes])
  useEffect(() => { setEdges(initialEdges) }, [initialEdges, setEdges])

  // Click handler: tool nodes toggle automations; model nodes set the primary.
  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.id === 'calendar') {
      if (!settings.googleConnected) { connect(); return }
      patchSetting('calendarAutoPushEnabled', !settings.calendarAutoPushEnabled)
    } else if (node.id === 'gmail') {
      patchSetting('morningEmailEnabled', !settings.morningEmailEnabled)
    } else if (node.id.startsWith('model-')) {
      const model = (node.data as { model?: string })?.model
      if (model) patchSetting('preferredModel', model)
    }
  }, [settings, connect, patchSetting])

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
    (settings.googleConnected && settings.calendarAutoPushEnabled ? 1 : 0) +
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
                <StatPill value={GROQ_MODELS.length} label="Models" valueColor="#22D3EE" />
                <StatPill value={activeCount} label="Active" valueColor="#34D399" />
              </>
            }
          />
        </div>

        {/* Toolbar */}
        <div className="px-4 md:px-5 pb-3 flex items-center justify-between shrink-0">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {settings.googleConnected
              ? 'Google connected — toggle Calendar/Gmail. '
              : 'Click Google Calendar to connect. '}
            <span style={{ color: 'var(--accent-violet)' }}>Primary model: {primaryModel}</span>
            {busy === 'preferredModel' && ' · saving…'}
          </p>
          <div className="flex items-center gap-3 shrink-0">
            {testResult && (
              <span
                className="text-[11px] font-medium px-2.5 py-1 rounded-md max-w-65 truncate"
                style={
                  testResult.ok
                    ? { color: '#34D399', background: 'rgba(52,211,153,0.12)' }
                    : { color: '#F87171', background: 'rgba(248,113,113,0.12)' }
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
              style={{ background: 'var(--accent-violet)', color: '#fff' }}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {running ? 'Sending…' : 'Test run'}
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 min-h-115 mx-4 md:mx-5 mb-5 rounded-xl overflow-hidden"
          style={{ border: '1px solid var(--border-subtle)', background: 'var(--bg-base)' }}>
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
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.6} color="rgba(124,92,252,0.28)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>
    </AppShell>
  )
}
