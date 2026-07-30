'use client'

import { Handle, Position, type NodeProps } from '@xyflow/react'
import Image from 'next/image'
import { Clock, Sparkles, Cpu, Check, Lock } from 'lucide-react'

// Shared node shell — consistent card styling for every workflow node.
function NodeShell({
  children,
  accent = 'var(--accent-sky)',
  active = false,
  className = '',
}: {
  children: React.ReactNode
  accent?: string
  active?: boolean
  className?: string
}) {
  return (
    <div
      className={`rounded-xl px-3.5 py-3 min-w-42.5 transition-all ${className}`}
      style={{
        background: 'var(--card)',
        border: `1px solid ${active ? accent : 'var(--border)'}`,
        boxShadow: active
          ? `0 0 0 1px ${accent}, 0 6px 22px -8px ${accent}`
          : '0 2px 10px rgba(0,0,0,0.10)',
      }}
    >
      {children}
    </div>
  )
}

const handleStyle = {
  width: 9,
  height: 9,
  border: '2px solid var(--card)',
  background: 'var(--accent-sky)',
}

// ── Trigger (schedule) ──────────────────────────────────────────────────────
export function TriggerNode({ data }: NodeProps) {
  const d = data as { label?: string; sublabel?: string }
  return (
    <NodeShell accent="var(--accent-sky)" active className="">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
          <Clock size={15} style={{ color: 'var(--accent-sky)' }} />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--foreground)' }}>
            {d.label ?? 'Trigger'}
          </p>
          <p className="text-[10px] leading-tight" style={{ color: 'var(--muted-foreground)' }}>
            {d.sublabel ?? 'Daily schedule'}
          </p>
        </div>
      </div>
      <Handle type="source" position={Position.Right} style={handleStyle} />
    </NodeShell>
  )
}

// ── Framer agent (brain) ────────────────────────────────────────────────────
export function AgentNode({ data }: NodeProps) {
  const d = data as { models?: number }
  return (
    <NodeShell accent="var(--accent-sky)" active>
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
          <Sparkles size={15} style={{ color: 'var(--accent-sky)' }} />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--foreground)' }}>
            Framer Agent
          </p>
          <p className="text-[10px] leading-tight" style={{ color: 'var(--muted-foreground)' }}>
            {d.models ?? 6} models · auto-fallback
          </p>
        </div>
      </div>
      <Handle type="target" position={Position.Left} style={handleStyle} />
      <Handle type="source" position={Position.Right} style={handleStyle} />
    </NodeShell>
  )
}

// ── Groq model node ─────────────────────────────────────────────────────────
export function ModelNode({ data }: NodeProps) {
  const d = data as { model: string; primary?: boolean; selectable?: boolean }
  return (
    <NodeShell
      accent="var(--accent-sky)"
      active={!!d.primary}
      className={`min-w-37.5! py-2! group ${d.selectable ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-center gap-2">
        <Cpu size={13} style={{ color: d.primary ? 'var(--accent-sky)' : 'var(--muted-foreground)' }} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium font-mono leading-tight truncate" style={{ color: 'var(--foreground)' }}>
            {d.model}
          </p>
          {d.primary ? (
            <p className="text-[9px] font-semibold uppercase tracking-wide leading-tight" style={{ color: 'var(--accent-sky)' }}>
              Primary
            </p>
          ) : d.selectable ? (
            <p className="text-[9px] font-medium uppercase tracking-wide leading-tight opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ color: 'var(--muted-foreground)' }}>
              Set primary
            </p>
          ) : null}
        </div>
      </div>
      <Handle type="target" position={Position.Left} style={{ ...handleStyle, background: 'var(--accent-sky)' }} />
    </NodeShell>
  )
}

// ── Tool node (Calendar / Gmail — real; or placeholder) ─────────────────────
export function ToolNode({ data }: NodeProps) {
  const d = data as {
    label: string
    sublabel?: string
    logo?: string
    icon?: 'calendar' | 'mail' | 'drive' | 'sheets'
    connected?: boolean
    comingSoon?: boolean
    accent?: string
    onToggle?: () => void
  }
  const accent = d.accent ?? 'var(--accent-sky)'
  return (
    <NodeShell accent={accent} active={!!d.connected}>
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden"
          style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
          {d.logo
            ? <Image src={d.logo} alt="" width={20} height={20} className="object-contain" />
            : <Lock size={13} style={{ color: 'var(--muted-foreground)' }} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--foreground)' }}>
            {d.label}
          </p>
          <p className="text-[10px] leading-tight" style={{ color: 'var(--muted-foreground)' }}>
            {d.comingSoon ? 'Coming soon' : (d.sublabel ?? '')}
          </p>
        </div>
        {!d.comingSoon && (
          <span className="shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded"
            style={d.connected
              ? { color: 'var(--accent-sky)', background: 'var(--muted)' }
              : { color: 'var(--muted-foreground)', background: 'var(--muted)' }}>
            {d.connected ? <><Check size={9} /> On</> : 'Off'}
          </span>
        )}
      </div>
      <Handle type="target" position={Position.Left} style={{ ...handleStyle, background: accent }} />
    </NodeShell>
  )
}

export const nodeTypes = {
  trigger: TriggerNode,
  agent: AgentNode,
  model: ModelNode,
  tool: ToolNode,
}
