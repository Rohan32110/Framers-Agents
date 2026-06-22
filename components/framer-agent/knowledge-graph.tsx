'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import * as d3 from 'd3'
import { Search, ZoomIn, ZoomOut, Maximize2, X, BookOpen, ChevronRight } from 'lucide-react'
import type { CourseProgress } from '@/lib/framedit-api'

// ── Types ─────────────────────────────────────────────────────────────────────

interface GraphNode extends d3.SimulationNodeDatum {
  id: string
  label: string
  type: 'course' | 'chapter' | 'topic'
  courseId: string
  chapterId?: string
  completed?: boolean
  color: string
  radius: number
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode
  target: string | GraphNode
  linkType: 'course-chapter' | 'chapter-topic' | 'sequential' | 'prerequisite'
}

interface NodeDetail {
  node: GraphNode
  connectedTo: GraphNode[]
}

// ── Course palette ────────────────────────────────────────────────────────────

const COURSE_COLORS = [
  '#5B4FE8', '#0EA5E9', '#10B981', '#F59E0B',
  '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6',
]

// ── Build graph data from courses ─────────────────────────────────────────────

function buildGraphData(courses: CourseProgress[]): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []

  // Group topics into pseudo-chapters (every 4 topics = 1 chapter)
  courses.forEach((course, ci) => {
    const color = COURSE_COLORS[ci % COURSE_COLORS.length]

    // Course node
    nodes.push({
      id: course.id,
      label: course.code || course.name,
      type: 'course',
      courseId: course.id,
      color,
      radius: 28,
    })

    // Group topics into chapters of ~4
    const topics = course.topics ?? []
    const chunkSize = 4
    const chapters: typeof topics[] = []
    for (let i = 0; i < topics.length; i += chunkSize) {
      chapters.push(topics.slice(i, i + chunkSize))
    }

    // If no topics, create a placeholder chapter
    if (chapters.length === 0) chapters.push([])

    chapters.forEach((chTopics, chi) => {
      const chapterId = `${course.id}__ch${chi}`
      const chapterLabel = `Ch ${chi + 1}`

      nodes.push({
        id: chapterId,
        label: chapterLabel,
        type: 'chapter',
        courseId: course.id,
        chapterId,
        color,
        radius: 16,
      })

      links.push({
        source: course.id,
        target: chapterId,
        linkType: 'course-chapter',
      })

      chTopics.forEach((topic, ti) => {
        const topicId = `${chapterId}__t${ti}`
        nodes.push({
          id: topicId,
          label: topic.title,
          type: 'topic',
          courseId: course.id,
          chapterId,
          completed: topic.completed,
          color,
          radius: 9,
        })
        links.push({ source: chapterId, target: topicId, linkType: 'chapter-topic' })

        // Sequential links between consecutive topics
        if (ti > 0) {
          const prevId = `${chapterId}__t${ti - 1}`
          links.push({ source: prevId, target: topicId, linkType: 'sequential' })
        }

        // Prerequisite: infer from topic name similarity
        if (ti > 0) {
          const prev = chTopics[ti - 1]
          const words = topic.title.toLowerCase().split(/\s+/)
          const prevWords = prev.title.toLowerCase().split(/\s+/)
          const shared = words.filter((w) => w.length > 4 && prevWords.includes(w))
          if (shared.length > 0) {
            links.push({ source: `${chapterId}__t${ti - 1}`, target: topicId, linkType: 'prerequisite' })
          }
        }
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
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null)
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null)

  const resetZoom = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return
    d3.select(svgRef.current)
      .transition()
      .duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(0, 0).scale(0.85))
  }, [])

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || courses.length === 0) return

    const { nodes, links } = buildGraphData(courses)
    const el = svgRef.current
    const container = containerRef.current
    const W = container.clientWidth || 900
    const H = container.clientHeight || 600

    d3.select(el).selectAll('*').remove()

    const svg = d3.select(el)
      .attr('width', W)
      .attr('height', H)

    // Defs: arrowhead markers
    const defs = svg.append('defs')
    const mkArrow = (id: string, color: string) => {
      defs.append('marker')
        .attr('id', id)
        .attr('viewBox', '0 -4 8 8')
        .attr('refX', 8).attr('refY', 0)
        .attr('markerWidth', 6).attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-4L8,0L0,4')
        .attr('fill', color)
    }
    mkArrow('arrow-seq', '#CBD5E1')
    mkArrow('arrow-prereq', '#A78BFA')

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 3])
      .on('zoom', (event) => g.attr('transform', event.transform))
    svg.call(zoom)
    zoomRef.current = zoom

    const g = svg.append('g')

    // Filter nodes
    const visibleNodes = nodes.filter((n) => {
      if (activeCourse && n.courseId !== activeCourse) return false
      if (filter === 'incomplete' && n.type === 'topic' && n.completed) return false
      if (filter === 'complete' && n.type === 'topic' && !n.completed) return false
      return true
    })
    const visibleIds = new Set(visibleNodes.map((n) => n.id))
    const visibleLinks = links.filter(
      (l) => visibleIds.has(l.source as string) && visibleIds.has(l.target as string)
    )

    // Simulation
    const sim = d3.forceSimulation<GraphNode>(visibleNodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(visibleLinks)
        .id((d) => d.id)
        .distance((l) => l.linkType === 'course-chapter' ? 90 : l.linkType === 'chapter-topic' ? 50 : 30)
        .strength(0.4))
      .force('charge', d3.forceManyBody().strength((d) => d.type === 'course' ? -600 : d.type === 'chapter' ? -200 : -60))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide<GraphNode>((d) => d.radius + 6))
    simulationRef.current = sim

    // Links
    const link = g.append('g').selectAll('line')
      .data(visibleLinks)
      .join('line')
      .attr('stroke', (d) => d.linkType === 'prerequisite' ? '#A78BFA' : '#E2E8F0')
      .attr('stroke-width', (d) => d.linkType === 'course-chapter' ? 2 : 1)
      .attr('stroke-dasharray', (d) => d.linkType === 'prerequisite' ? '4,3' : 'none')
      .attr('marker-end', (d) =>
        d.linkType === 'sequential' ? 'url(#arrow-seq)' :
        d.linkType === 'prerequisite' ? 'url(#arrow-prereq)' : null)
      .attr('opacity', 0.7)

    // Node groups
    const node = g.append('g').selectAll<SVGGElement, GraphNode>('g')
      .data(visibleNodes)
      .join('g')
      .attr('cursor', 'pointer')
      .on('click', (_, d) => {
        const connected = visibleLinks
          .filter((l) => {
            const s = typeof l.source === 'object' ? (l.source as GraphNode).id : l.source
            const t = typeof l.target === 'object' ? (l.target as GraphNode).id : l.target
            return s === d.id || t === d.id
          })
          .map((l) => {
            const s = typeof l.source === 'object' ? (l.source as GraphNode).id : l.source
            const t = typeof l.target === 'object' ? (l.target as GraphNode).id : l.target
            const otherId = s === d.id ? t : s
            return visibleNodes.find((n) => n.id === otherId)!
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

    // Node circles
    node.append('circle')
      .attr('r', (d) => d.radius)
      .attr('fill', (d) => {
        if (d.type === 'topic') return d.completed ? d.color : '#FFFFFF'
        if (d.type === 'chapter') return d.color + '22'
        return d.color
      })
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) => d.type === 'course' ? 0 : 1.5)
      .attr('filter', (d) => d.type === 'course' ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.12))' : 'none')

    // Completed checkmark
    node.filter((d) => d.type === 'topic' && !!d.completed)
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-size', '8')
      .attr('fill', 'white')
      .text('✓')

    // Labels
    node.filter((d) => d.type !== 'topic')
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => d.type === 'course' ? 4 : 4)
      .attr('font-size', (d) => d.type === 'course' ? '11' : '9')
      .attr('font-weight', (d) => d.type === 'course' ? '700' : '500')
      .attr('fill', (d) => d.type === 'course' ? '#FFFFFF' : d.color)
      .text((d) => d.label)

    node.filter((d) => d.type === 'topic')
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => d.radius + 11)
      .attr('font-size', '7.5')
      .attr('fill', '#6B7280')
      .text((d) => d.label.length > 18 ? d.label.slice(0, 17) + '…' : d.label)

    sim.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x!)
        .attr('y1', (d) => (d.source as GraphNode).y!)
        .attr('x2', (d) => (d.target as GraphNode).x!)
        .attr('y2', (d) => (d.target as GraphNode).y!)
      node.attr('transform', (d) => `translate(${d.x},${d.y})`)
    })

    // Initial zoom
    svg.call(zoom.transform, d3.zoomIdentity.translate(W * 0.08, H * 0.08).scale(0.85))

    return () => { sim.stop() }
  }, [courses, filter, activeCourse])

  // Search highlight
  useEffect(() => {
    if (!svgRef.current) return
    d3.select(svgRef.current).selectAll<SVGGElement, GraphNode>('g g')
      .attr('opacity', (d) => {
        if (!search) return 1
        return d.label.toLowerCase().includes(search.toLowerCase()) ? 1 : 0.15
      })
  }, [search])

  const uniqueCourses = courses.map((c, i) => ({
    id: c.id,
    name: c.code || c.name,
    color: COURSE_COLORS[i % COURSE_COLORS.length],
    pct: c.progressPercent ?? 0,
  }))

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left controls */}
      <aside className="w-56 shrink-0 border-r border-border bg-white flex flex-col gap-4 p-4 overflow-y-auto">
        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-2">Courses</p>
          <div className="flex flex-col gap-1">
            <button
              onClick={() => setActiveCourse(null)}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                !activeCourse ? 'bg-primary/8 text-primary' : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              All courses
            </button>
            {uniqueCourses.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCourse(activeCourse === c.id ? null : c.id)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeCourse === c.id ? 'bg-primary/8 text-primary' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span className="truncate">{c.name}</span>
                <span className="ml-auto text-[10px]">{c.pct}%</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-2">Filter</p>
          <div className="flex flex-col gap-1">
            {(['all', 'incomplete', 'complete'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors text-left ${
                  filter === f ? 'bg-primary/8 text-primary' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {f === 'all' ? 'All topics' : f === 'incomplete' ? 'Incomplete only' : 'Completed only'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-2">Legend</p>
          <div className="flex flex-col gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-primary" />
              <span>Course root</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full border-2 border-primary bg-primary/10" />
              <span>Chapter</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full border border-primary bg-white" />
              <span>Topic (incomplete)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-primary" />
              <span>Topic (done)</span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-5 h-0.5 bg-border" />
              <span>Sequential</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-5 h-0.5 bg-violet-400 border-dashed" style={{borderTop:'1.5px dashed #A78BFA',height:0}} />
              <span>Prerequisite</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Canvas */}
      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden bg-[#F7F8FC]">
        {/* Toolbar */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-white">
          <div className="relative flex-1 max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search topics..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex items-center gap-1 ml-auto">
            <button
              onClick={() => {
                if (!svgRef.current || !zoomRef.current) return
                d3.select(svgRef.current).transition().duration(300)
                  .call(zoomRef.current.scaleBy, 1.3)
              }}
              className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
            <button
              onClick={() => {
                if (!svgRef.current || !zoomRef.current) return
                d3.select(svgRef.current).transition().duration(300)
                  .call(zoomRef.current.scaleBy, 0.75)
              }}
              className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <button
              onClick={resetZoom}
              className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Reset zoom"
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        {/* SVG canvas */}
        <div ref={containerRef} className="flex-1 relative overflow-hidden">
          <svg ref={svgRef} className="w-full h-full" />

          {courses.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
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
          <div className="absolute right-4 top-16 w-72 bg-white border border-border rounded-2xl card-shadow-md overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: detail.node.color }} />
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {detail.node.type}
                </span>
              </div>
              <button onClick={() => setDetail(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={14} />
              </button>
            </div>
            <div className="p-4">
              <p className="text-foreground font-semibold text-sm mb-1">{detail.node.label}</p>
              {detail.node.type === 'topic' && (
                <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full mb-3 ${
                  detail.node.completed
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}>
                  {detail.node.completed ? 'Completed' : 'Incomplete'}
                </span>
              )}
              {detail.connectedTo.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-muted-foreground mb-2">Connected to</p>
                  <ul className="flex flex-col gap-1">
                    {detail.connectedTo.slice(0, 6).map((n) => (
                      <li key={n.id} className="flex items-center gap-2 text-xs text-foreground">
                        <ChevronRight size={11} className="text-muted-foreground shrink-0" />
                        <span className="truncate">{n.label}</span>
                        <span className="ml-auto shrink-0 text-[10px] text-muted-foreground capitalize">{n.type}</span>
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
