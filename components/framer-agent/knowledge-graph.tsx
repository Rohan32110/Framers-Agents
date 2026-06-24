'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import * as d3 from 'd3'
import { Search, ZoomIn, ZoomOut, Maximize2, X, BookOpen, ChevronRight } from 'lucide-react'
import type { CourseProgress } from '@/lib/framedit-api'

// ── Types ─────────────────────────────────────────────────────────────────────

interface GraphNode extends d3.SimulationNodeDatum {
  id: string
  label: string
  shortLabel: string
  type: 'course' | 'segment' | 'subtopic'
  courseId: string
  segmentId?: string
  segmentIndex?: number
  subtopicIndex?: number
  completed?: boolean
  color: string
  radius: number
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode
  target: string | GraphNode
  linkType: 'course-segment' | 'segment-subtopic' | 'sequential'
  strength?: number
}

interface NodeDetail {
  node: GraphNode
  connectedTo: GraphNode[]
}

// ── Course colour palette ─────────────────────────────────────────────────────

const COURSE_COLORS = [
  '#5B4FE8', '#0EA5E9', '#10B981', '#F59E0B',
  '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6',
  '#F97316', '#06B6D4', '#84CC16', '#A855F7',
]

// ── Distribute N topics across exactly 8 segments ────────────────────────────
// If Framedit already gives us grouped topics (topic.groupIndex or topic.segment),
// use that. Otherwise distribute evenly. Each course always has exactly 8 segments.

function distributeInto8Segments(
  topics: CourseProgress['topics']
): Array<{ label: string; subtopics: CourseProgress['topics'] }> {
  const segments: Array<{ label: string; subtopics: CourseProgress['topics'] }> = []
  const n = topics.length

  if (n === 0) {
    // No topic data yet — create 8 empty placeholder segments
    for (let i = 0; i < 8; i++) {
      segments.push({ label: `Segment ${i + 1}`, subtopics: [] })
    }
    return segments
  }

  // Distribute topics as evenly as possible across 8 segments
  const perSegment = Math.ceil(n / 8)
  for (let i = 0; i < 8; i++) {
    const start = i * perSegment
    const slice = topics.slice(start, start + perSegment)
    // Label: "Segment N" — if first subtopic has a recognisable heading, use it
    const firstTitle = slice[0]?.title ?? ''
    // Detect if the topic title starts with a number like "1. something"
    const heading = /^\d+\.?\s+(.+)/.exec(firstTitle)?.[1] ?? firstTitle
    const label = heading && heading.length > 0 && heading.length < 40
      ? heading
      : `Segment ${i + 1}`
    segments.push({ label, subtopics: slice })
  }
  return segments
}

// ── Build graph data ──────────────────────────────────────────────────────────

function buildGraphData(
  courses: CourseProgress[],
  activeCourse: string | null,
  filter: 'all' | 'incomplete' | 'complete'
): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []

  const visibleCourses = activeCourse
    ? courses.filter((c) => c.id === activeCourse)
    : courses

  visibleCourses.forEach((course) => {
    const color = COURSE_COLORS[courses.indexOf(course) % COURSE_COLORS.length]
    const topics = course.topics ?? []

    // Course node
    nodes.push({
      id: course.id,
      label: course.name,
      shortLabel: course.code || course.name.slice(0, 8),
      type: 'course',
      courseId: course.id,
      color,
      radius: 30,
    })

    const segments = distributeInto8Segments(topics)

    segments.forEach((seg, si) => {
      const segId = `${course.id}__seg${si}`

      nodes.push({
        id: segId,
        label: seg.label,
        shortLabel: `S${si + 1}`,
        type: 'segment',
        courseId: course.id,
        segmentId: segId,
        segmentIndex: si,
        color,
        radius: 18,
      })

      links.push({ source: course.id, target: segId, linkType: 'course-segment', strength: 0.5 })

      // Sequential links between segments
      if (si > 0) {
        links.push({
          source: `${course.id}__seg${si - 1}`,
          target: segId,
          linkType: 'sequential',
          strength: 0.2,
        })
      }

      // Subtopics
      seg.subtopics.forEach((subtopic, ti) => {
        // Apply completion filter
        if (filter === 'complete' && !subtopic.completed) return
        if (filter === 'incomplete' && subtopic.completed) return

        const stId = `${segId}__st${ti}`
        nodes.push({
          id: stId,
          label: subtopic.title,
          shortLabel: subtopic.title.slice(0, 20),
          type: 'subtopic',
          courseId: course.id,
          segmentId: segId,
          segmentIndex: si,
          subtopicIndex: ti,
          completed: subtopic.completed,
          color,
          radius: 8,
        })
        links.push({ source: segId, target: stId, linkType: 'segment-subtopic', strength: 0.6 })
      })
    })
  })

  return { nodes, links }
}

// ── Component ─────────────────────────────────────────────────────────────────

interface KnowledgeGraphProps {
  courses: CourseProgress[]
}

export function KnowledgeGraph({ courses }: KnowledgeGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState<NodeDetail | null>(null)
  const [filter, setFilter] = useState<'all' | 'incomplete' | 'complete'>('all')
  const [activeCourse, setActiveCourse] = useState<string | null>(null)
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const simRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null)

  const resetZoom = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return
    const W = containerRef.current?.clientWidth ?? 900
    const H = containerRef.current?.clientHeight ?? 600
    d3.select(svgRef.current)
      .transition().duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(0.7))
  }, [])

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || courses.length === 0) return

    const { nodes, links } = buildGraphData(courses, activeCourse, filter)
    const el = svgRef.current
    const container = containerRef.current
    const W = container.clientWidth || 900
    const H = container.clientHeight || 600

    d3.select(el).selectAll('*').remove()

    const svg = d3.select(el).attr('width', W).attr('height', H)

    // Transparent background — the container div provides the bg color
    const defs = svg.append('defs')
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent')

    // Arrow markers
    const mkArrow = (id: string, color: string, opacity = 1) => {
      defs.append('marker')
        .attr('id', id)
        .attr('viewBox', '0 -4 8 8')
        .attr('refX', 8).attr('refY', 0)
        .attr('markerWidth', 5).attr('markerHeight', 5)
        .attr('orient', 'auto')
        .append('path').attr('d', 'M0,-4L8,0L0,4')
        .attr('fill', color).attr('opacity', opacity)
    }
    // Zoom — subtopic labels only shown when zoomed enough to be readable.
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform)
        const k = event.transform.k
        // Show subtopic labels at zoom >= 0.6; segment labels always visible
        g.selectAll('.node-label-subtopic').attr('opacity', k >= 0.6 ? 1 : 0)
      })
    svg.call(zoom)
    zoomRef.current = zoom

    const g = svg.append('g')

    // Force simulation
    const sim = d3.forceSimulation<GraphNode>(nodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(links)
        .id((d) => d.id)
        .distance((l) =>
          l.linkType === 'course-segment' ? 110 :
          l.linkType === 'segment-subtopic' ? 55 : 75
        )
        .strength((l) => l.strength ?? 0.4))
      .force('charge', d3.forceManyBody<GraphNode>().strength((d) =>
        d.type === 'course' ? -800 :
        d.type === 'segment' ? -250 : -50
      ))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide<GraphNode>((d) => d.radius + 8))
    simRef.current = sim

    // Detect dark mode for D3 colors
    const isDark = document.documentElement.classList.contains('dark')
    const linkColorSeg = isDark ? '#C7C4F7' : '#8B6CF8'
    const linkColorCourse = isDark ? '#E2E8F0' : '#CBD5E1'
    const linkColorSub = isDark ? '#EDE9FE' : '#C4B5FD'
    const labelStroke = isDark ? '#0F1120' : '#ffffff'
    const labelFill = isDark ? '#C4C8E8' : '#334155'
    const labelFillCompleted = isDark ? '#6B7494' : '#94A3B8'
    const labelFillIncomplete = isDark ? '#94A0C4' : '#475569'
    const subtopicFill = isDark ? '#1A1D32' : '#FFFFFF'
    mkArrow('arrow-seg', isDark ? '#CBD5E1' : '#94A3B8', 0.7)
    mkArrow('arrow-seq', isDark ? '#C7C4F7' : '#8B6CF8', 0.5)

    // Links
    const link = g.append('g').selectAll('line')
      .data(links).join('line')
      .attr('stroke', (d) =>
        d.linkType === 'sequential' ? linkColorSeg :
        d.linkType === 'course-segment' ? linkColorCourse : linkColorSub)
      .attr('stroke-width', (d) =>
        d.linkType === 'course-segment' ? 2 :
        d.linkType === 'sequential' ? 1.5 : 1)
      .attr('stroke-dasharray', (d) => d.linkType === 'sequential' ? '5,3' : 'none')
      .attr('opacity', (d) => d.linkType === 'segment-subtopic' ? 0.5 : 0.8)
      .attr('marker-end', (d) =>
        d.linkType === 'segment-subtopic' ? 'url(#arrow-seg)' :
        d.linkType === 'sequential' ? 'url(#arrow-seq)' : null)

    // Node groups
    const node = g.append('g')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(nodes).join('g')
      .attr('cursor', 'pointer')
      .on('click', (_, d) => {
        const connected = links
          .filter((l) => {
            const s = typeof l.source === 'object' ? (l.source as GraphNode).id : l.source
            const t = typeof l.target === 'object' ? (l.target as GraphNode).id : l.target
            return s === d.id || t === d.id
          })
          .map((l) => {
            const s = typeof l.source === 'object' ? (l.source as GraphNode).id : l.source
            const t = typeof l.target === 'object' ? (l.target as GraphNode).id : l.target
            const otherId = s === d.id ? t : s
            return nodes.find((n) => n.id === otherId)!
          })
          .filter(Boolean)
        setDetail({ node: d, connectedTo: connected })
      })
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on('start', (event, d) => {
            if (!event.active) sim.alphaTarget(0.3).restart()
            d.fx = d.x; d.fy = d.y
          })
          .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y })
          .on('end', (event, d) => {
            if (!event.active) sim.alphaTarget(0)
            d.fx = null; d.fy = null
          })
      )

    // ── Course nodes: large filled circles ──────────────────────────────────
    node.filter((d) => d.type === 'course').each(function (d) {
      const g2 = d3.select(this)
      // Glow ring
      g2.append('circle').attr('r', d.radius + 6)
        .attr('fill', d.color).attr('opacity', 0.12)
      // Main circle
      g2.append('circle').attr('r', d.radius)
        .attr('fill', d.color)
        .attr('filter', 'drop-shadow(0 3px 8px rgba(91,79,232,0.25))')
      // Label
      g2.append('text')
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', '10').attr('font-weight', '700')
        .attr('fill', '#FFFFFF')
        .text(d.shortLabel)
    })

    // Truncate helper for external labels
    const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

    // ── Segment nodes: outlined circles + always-visible name ────────────────
    node.filter((d) => d.type === 'segment').each(function (d) {
      const g2 = d3.select(this)
      g2.append('circle').attr('r', d.radius)
        .attr('fill', d.color + '18').attr('stroke', d.color)
        .attr('stroke-width', 2)
      g2.append('text')
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', '8').attr('font-weight', '600').attr('fill', d.color)
        .text(d.shortLabel)
      // Halo then fill
      g2.append('text')
        .attr('class', 'node-label node-label-segment')
        .attr('text-anchor', 'middle')
        .attr('y', d.radius + 13)
        .attr('font-size', '8').attr('font-weight', '600')
        .attr('fill', 'none')
        .attr('stroke', labelStroke).attr('stroke-width', 4)
        .attr('stroke-linejoin', 'round')
        .text(trunc(d.label, 20))
      g2.append('text')
        .attr('class', 'node-label node-label-segment')
        .attr('text-anchor', 'middle')
        .attr('y', d.radius + 13)
        .attr('font-size', '8').attr('font-weight', '600')
        .attr('fill', labelFill)
        .text(trunc(d.label, 20))
    })

    // ── Subtopic nodes: small dots + label (shown when zoomed in) ─────────────
    node.filter((d) => d.type === 'subtopic').each(function (d) {
      const g2 = d3.select(this)
      g2.append('circle').attr('r', d.radius)
        .attr('fill', d.completed ? d.color : subtopicFill)
        .attr('stroke', d.color).attr('stroke-width', 1.5)
        .attr('opacity', d.completed ? 1 : 0.85)
      if (d.completed) {
        g2.append('text')
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-size', '6').attr('fill', '#FFFFFF').text('✓')
      }
      // Halo then fill — toggled by zoom
      g2.append('text')
        .attr('class', 'node-label node-label-subtopic')
        .attr('x', d.radius + 5)
        .attr('dominant-baseline', 'central')
        .attr('font-size', '7').attr('font-weight', '500')
        .attr('fill', 'none')
        .attr('stroke', labelStroke).attr('stroke-width', 3)
        .attr('stroke-linejoin', 'round')
        .text(trunc(d.label, 22))
      g2.append('text')
        .attr('class', 'node-label node-label-subtopic')
        .attr('x', d.radius + 5)
        .attr('dominant-baseline', 'central')
        .attr('font-size', '7').attr('font-weight', '500')
        .attr('fill', d.completed ? labelFillCompleted : labelFillIncomplete)
        .text(trunc(d.label, 22))
    })

    sim.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x!)
        .attr('y1', (d) => (d.source as GraphNode).y!)
        .attr('x2', (d) => (d.target as GraphNode).x!)
        .attr('y2', (d) => (d.target as GraphNode).y!)
      node.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`)
    })

    // Initial zoom — apply transform and set label visibility to match initial scale
    const initialScale = activeCourse ? 0.9 : 0.65
    svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(initialScale))
    g.selectAll('.node-label-subtopic').attr('opacity', initialScale >= 0.6 ? 1 : 0)

    return () => { sim.stop() }
  }, [courses, filter, activeCourse])

  // Search highlight — dim non-matching nodes
  useEffect(() => {
    if (!svgRef.current) return
    d3.select(svgRef.current).selectAll<SVGGElement, GraphNode>('g g')
      .attr('opacity', (d) => {
        if (!search.trim()) return 1
        const term = search.toLowerCase()
        const hit = d.label.toLowerCase().includes(term) || d.shortLabel.toLowerCase().includes(term)
        return hit ? 1 : 0.1
      })
  }, [search])

  const courseList = courses.map((c, i) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    color: COURSE_COLORS[i % COURSE_COLORS.length],
    pct: c.progressPercent ?? 0,
    completed: c.completedTopics ?? 0,
    total: c.totalTopics ?? 0,
  }))

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left sidebar */}
      <aside className="w-60 shrink-0 border-r border-border flex flex-col overflow-hidden" style={{ background: 'var(--bg-surface)' }}>
        <div className="p-4 border-b border-border">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search topics..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none"
              style={{ background: 'var(--bg-input)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {/* Courses */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest mb-2">Courses</p>
            <div className="flex flex-col gap-0.5">
              <button
                onClick={() => setActiveCourse(null)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
                style={!activeCourse
                  ? { background: 'rgba(108,79,248,0.1)', color: 'var(--accent-violet)' }
                  : { color: 'var(--text-secondary)' }}
              >
                All courses
                <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>{courses.length}</span>
              </button>
              {courseList.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCourse(activeCourse === c.id ? null : c.id)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  style={activeCourse === c.id
                    ? { background: 'rgba(108,79,248,0.1)', color: 'var(--accent-violet)' }
                    : { color: 'var(--text-secondary)' }}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <span className="truncate flex-1 text-left">{c.code || c.name}</span>
                  <span className="shrink-0 text-[10px]">{c.pct}%</span>
                </button>
              ))}
            </div>
          </div>

          {/* Filter */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest mb-2">Show subtopics</p>
            <div className="flex flex-col gap-0.5">
              {(['all', 'incomplete', 'complete'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors text-left"
                  style={filter === f
                    ? { background: 'rgba(108,79,248,0.1)', color: 'var(--accent-violet)' }
                    : { color: 'var(--text-secondary)' }}
                >
                  {f === 'all' ? 'All subtopics' : f === 'incomplete' ? 'Incomplete only' : 'Completed only'}
                </button>
              ))}
            </div>
          </div>

          {/* Legend */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--text-muted)' }}>Legend</p>
            <div className="flex flex-col gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full shrink-0" style={{ background: 'var(--accent-violet)' }} />
                <span>Course</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full border-2 shrink-0" style={{ borderColor: 'var(--accent-violet)', background: 'rgba(108,79,248,0.1)' }} />
                <span>Segment (1–8)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full border-2 shrink-0" style={{ borderColor: 'var(--accent-violet)', background: 'var(--bg-card)' }} />
                <span>Subtopic (incomplete)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full shrink-0" style={{ background: 'var(--accent-violet)' }} />
                <span>Subtopic (done)</span>
              </div>
              <div className="flex items-center gap-2 mt-1 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <div className="w-5 h-0 border-t-2 shrink-0" style={{ borderColor: 'var(--border-mid)' }} />
                <span>Course → Segment</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-5 h-0 border-t-2 border-dashed shrink-0" style={{ borderColor: 'var(--accent-violet)', opacity: 0.5 }} />
                <span>Segment sequence</span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Canvas area */}
      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border shrink-0" style={{ background: 'var(--bg-surface)' }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {activeCourse
              ? (courses.find((c) => c.id === activeCourse)?.name ?? 'Course')
              : 'All Courses — Knowledge Graph'}
          </span>
          <span className="text-xs text-muted-foreground ml-1">
            {activeCourse ? '8 segments' : `${courses.length} courses · ${courses.length * 8} segments`}
          </span>
          <div className="flex items-center gap-1 ml-auto">
            <button
              onClick={() => {
                if (!svgRef.current || !zoomRef.current) return
                d3.select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, 1.3)
              }}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Zoom in"
            ><ZoomIn size={14} /></button>
            <button
              onClick={() => {
                if (!svgRef.current || !zoomRef.current) return
                d3.select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, 0.75)
              }}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Zoom out"
            ><ZoomOut size={14} /></button>
            <button
              onClick={resetZoom}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Reset zoom"
            ><Maximize2 size={14} /></button>
          </div>
        </div>

        {/* SVG canvas */}
        <div ref={containerRef} className="flex-1 relative overflow-hidden" style={{ background: 'var(--bg-base)' }}>
          <svg ref={svgRef} className="w-full h-full" />

          {courses.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <BookOpen size={32} className="text-muted-foreground mx-auto mb-3" />
                <p className="text-foreground font-medium text-sm">No course data yet</p>
                <p className="text-muted-foreground text-xs mt-1">Your syllabus will appear here once loaded</p>
              </div>
            </div>
          )}
        </div>

        {/* Node detail panel */}
        {detail && (
          <div className="absolute right-4 top-16 w-80 border border-border rounded-lg overflow-hidden z-10 card-shadow" style={{ background: 'var(--bg-card)' }}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-border" style={{ background: 'var(--bg-elevated)' }}>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: detail.node.color }} />
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {detail.node.type === 'subtopic' ? 'Subtopic' :
                   detail.node.type === 'segment' ? 'Segment' : 'Course'}
                </span>
              </div>
              <button onClick={() => setDetail(null)} className="text-muted-foreground hover:text-foreground transition-colors p-0.5">
                <X size={14} />
              </button>
            </div>
            <div className="p-4">
              <p className="text-foreground font-semibold text-sm mb-2 text-pretty">{detail.node.label}</p>
              {detail.node.type === 'subtopic' && (
                <span
                  className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full mb-3"
                  style={detail.node.completed
                    ? { background: 'rgba(16,185,129,0.1)', color: 'var(--status-green)', border: '1px solid rgba(16,185,129,0.2)' }
                    : { background: 'rgba(245,158,11,0.1)', color: 'var(--status-amber)', border: '1px solid rgba(245,158,11,0.2)' }
                  }
                >
                  {detail.node.completed ? 'Completed' : 'Not yet completed'}
                </span>
              )}
              {detail.node.type === 'segment' && (
                <p className="text-xs text-muted-foreground mb-3">
                  Segment {(detail.node.segmentIndex ?? 0) + 1} of 8
                </p>
              )}
              {detail.connectedTo.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Connected nodes</p>
                  <ul className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                    {detail.connectedTo.slice(0, 10).map((n) => (
                      <li key={n.id} className="flex items-center gap-2 text-xs text-foreground py-0.5">
                        <ChevronRight size={10} className="text-muted-foreground shrink-0" />
                        <span className="truncate flex-1">{n.label}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground capitalize">{n.type}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
