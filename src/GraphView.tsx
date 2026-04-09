import { useState, useRef } from 'react'
import type { NodeMap, Layout, DragOffsets } from './types'
import { buildEdges, GATE_HALF } from './layout'
import { NODE_COLORS } from './constants'

interface Props {
  nodes:             NodeMap
  layout:            Layout
  dragOffsets:       DragOffsets
  onDragOffset:      (nodeId: string, dx: number, dy: number) => void
  onResetOffsets:    () => void
  onNodeDoubleClick: (nodeId: string) => void
}

// ─── Colours ──────────────────────────────────────────────────────────────────
const EDGE_COLOR = '#8896aa'
const TERMINAL   = { fill: '#1e293b', stroke: '#475569', text: '#e2e8f0' }
const GATE_AND   = { fill: '#374151', stroke: '#6b7280' }
const GATE_OR    = { fill: '#6b7280', stroke: '#9ca3af' }

// ─── Offset helpers ───────────────────────────────────────────────────────────
function applyOff<T extends { x: number; y: number }>(p: T, o: DragOffsets, id: string): T {
  const off = o[id]
  return off ? { ...p, x: p.x + off.dx, y: p.y + off.dy } : p
}

function effPositions(
  positions: Record<string, { x: number; y: number; w: number; h: number }>,
  offsets: DragOffsets,
) {
  const out: typeof positions = {}
  for (const [id, p] of Object.entries(positions)) out[id] = applyOff(p, offsets, id)
  return out
}

function effGates(
  gates:     Record<string, { cx: number; cy: number; type: 'and' | 'or' }>,
  basePos:   Record<string, { x: number; y: number; w: number; h: number }>,
  offsets:   DragOffsets,
) {
  const out: typeof gates = {}
  for (const [id, gp] of Object.entries(gates)) {
    const base = basePos[id]
    if (!base) { out[id] = gp; continue }
    const ep  = applyOff(base, offsets, id)
    const gcy = ep.y - (base.y - gp.cy)    // preserve gate-to-node distance
    out[id]   = { ...gp, cx: ep.x + ep.w / 2, cy: gcy }
  }
  return out
}

function diamondPoints(cx: number, cy: number, hw: number, hh: number) {
  return `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`
}

// S-curve path between two points (for START→goal lines)
function sCurve(x1: number, y1: number, x2: number, y2: number) {
  const cy = (y2 - y1) * 0.45
  return `M${x1} ${y1} C${x1} ${y1 + cy},${x2} ${y2 - cy},${x2} ${y2}`
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function GraphView({ nodes, layout, dragOffsets, onDragOffset, onResetOffsets, onNodeDoubleClick }: Props) {
  const { positions: basePos, gatePositions: baseGates, width, height } = layout
  const svgRef = useRef<SVGSVGElement>(null)

  const dragging = useRef<{
    nodeId:  string
    startX:  number
    startY:  number
    baseDx:  number
    baseDy:  number
  } | null>(null)

  const [hovered, setHovered] = useState<string | null>(null)

  const positions     = effPositions(basePos, dragOffsets)
  const gatePositions = effGates(baseGates, basePos, dragOffsets)

  const ids       = Object.keys(nodes)
  // START connects to the topmost nodes — those with no deps (leaves/prerequisites).
  // These are the first things the player needs, sitting at the top of the chart.
  const startTargets = ids.filter(id => {
    const n = nodes[id]
    // Skip virtual waypoints
    const p = positions[id]
    if (p && p.w <= 2 && p.h === 0) return false
    return n.deps.length === 0 || n.deps.every(d => !nodes[d])
  })
  // WIN GAME terminals sit below goal nodes with end_state = positive
  const endNodes  = ids.filter(id => nodes[id].type === 'goal' && nodes[id].endState === 'positive')

  const startX = width / 2
  const startY = 28

  const edges = buildEdges(nodes, positions, gatePositions)

  // Canvas expansion for dragged nodes
  const allX = Object.values(positions).filter(p => p.w > 2).map(p => p.x + p.w)
  const allY = Object.values(positions).filter(p => p.w > 2).map(p => p.y + p.h)
  const effW = Math.max(width,  ...allX) + 48
  const effH = Math.max(height, ...allY) + (endNodes.length > 0 ? 80 : 40)

  if (ids.length === 0) {
    return (
      <svg width="100%" viewBox="0 0 480 200">
        <text x="240" y="100" textAnchor="middle" fontSize={13} fill="#94a3b8">
          No nodes parsed yet — start typing in the editor
        </text>
      </svg>
    )
  }

  // SVG coordinate conversion
  function toSvgPt(cx: number, cy: number) {
    const svg = svgRef.current
    if (!svg) return { x: cx, y: cy }
    const pt = svg.createSVGPoint()
    pt.x = cx; pt.y = cy
    const m = svg.getScreenCTM()
    return m ? pt.matrixTransform(m.inverse()) : { x: cx, y: cy }
  }

  function onPointerDown(e: React.PointerEvent, nodeId: string) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = toSvgPt(e.clientX, e.clientY)
    const cur = dragOffsets[nodeId] ?? { dx: 0, dy: 0 }
    dragging.current = { nodeId, startX: x, startY: y, baseDx: cur.dx, baseDy: cur.dy }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!dragging.current) return
    const { x, y } = toSvgPt(e.clientX, e.clientY)
    onDragOffset(
      dragging.current.nodeId,
      dragging.current.baseDx + (x - dragging.current.startX),
      dragging.current.baseDy + (y - dragging.current.startY),
    )
  }

  function onPointerUp() { dragging.current = null }

  const hasDrag = Object.keys(dragOffsets).length > 0

  return (
    <div style={{ position: 'relative' }}>
      {hasDrag && (
        <button onClick={onResetOffsets} title="Reset all node positions"
          style={{
            position: 'absolute', top: 10, right: 10, zIndex: 10,
            fontFamily: 'var(--font-sans, sans-serif)', fontSize: 11,
            padding: '3px 9px', cursor: 'pointer',
            border: '0.5px solid #3a3a5a', borderRadius: 4,
            background: '#252540', color: '#a9b1d6',
          }}>
          ↺ Reset positions
        </button>
      )}

      <svg ref={svgRef}
        width={effW} height={effH} viewBox={`0 0 ${effW} ${effH}`}
        style={{ display: 'block', minWidth: effW }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          {/* Arrow marker — filled triangle, same colour as edge */}
          <marker id="arrowhead" viewBox="0 0 10 10" refX={9} refY={5}
            markerWidth={6} markerHeight={6} orient="auto-start-reverse">
            <path d="M0 1L9 5L0 9L2.5 5Z"
              fill={EDGE_COLOR} stroke="none"/>
          </marker>
        </defs>

        {/* ── Edges (drawn first, behind everything) ─────────────────────── */}
        {edges.map(e => (
          <path key={e.id} d={e.d}
            fill="none" stroke={EDGE_COLOR} strokeWidth={1.25}
            markerEnd="url(#arrowhead)"
            style={{ pointerEvents: 'none' }}
          />
        ))}

        {/* ── START → first nodes (layer-0 leaves) ──────────────────────── */}
        {startTargets.map(gid => {
          const tp = positions[gid]
          if (!tp) return null
          return (
            <path key={`start→${gid}`}
              d={sCurve(startX, startY + 16, tp.x + tp.w / 2, tp.y)}
              fill="none" stroke={EDGE_COLOR} strokeWidth={1.25}
              markerEnd="url(#arrowhead)"
              style={{ pointerEvents: 'none' }}
            />
          )
        })}

        {/* ── END terminal → WIN GAME diamond ─────────────────────────────── */}
        {endNodes.map(id => {
          const p = positions[id]
          if (!p) return null
          const cx    = p.x + p.w / 2
          const endCy = p.y + p.h + 48
          return (
            <g key={`end-${id}`}>
              <path
                d={sCurve(cx, p.y + p.h, cx, endCy - 16)}
                fill="none" stroke={EDGE_COLOR} strokeWidth={1.25}
                markerEnd="url(#arrowhead)"
                style={{ pointerEvents: 'none' }}
              />
              <polygon points={diamondPoints(cx, endCy, 40, 18)}
                fill={TERMINAL.fill} stroke={TERMINAL.stroke} strokeWidth={0.5}/>
              <text x={cx} y={endCy} textAnchor="middle" dominantBaseline="central"
                fontSize={10} fontWeight={600} fill={TERMINAL.text}
                fontFamily="var(--font-sans, sans-serif)">
                WIN GAME
              </text>
            </g>
          )
        })}

        {/* ── Gate diamonds ───────────────────────────────────────────────── */}
        {Object.entries(gatePositions).map(([id, gp]) => {
          const gc  = gp.type === 'or' ? GATE_OR : GATE_AND
          const lbl = gp.type === 'or' ? 'Or' : 'And'
          return (
            <g key={`gate-${id}`} style={{ pointerEvents: 'none' }}>
              <polygon points={diamondPoints(gp.cx, gp.cy, GATE_HALF, GATE_HALF)}
                fill={gc.fill} stroke={gc.stroke} strokeWidth={0.5}/>
              <text x={gp.cx} y={gp.cy} textAnchor="middle" dominantBaseline="central"
                fontSize={9} fontWeight={600} fill="#f9fafb"
                fontFamily="var(--font-sans, sans-serif)">{lbl}</text>
            </g>
          )
        })}

        {/* ── START diamond (drawn after edges so it's on top) ────────────── */}
        <polygon points={diamondPoints(startX, startY, 40, 18)}
          fill={TERMINAL.fill} stroke={TERMINAL.stroke} strokeWidth={0.5}/>
        <text x={startX} y={startY} textAnchor="middle" dominantBaseline="central"
          fontSize={10} fontWeight={600} fill={TERMINAL.text}
          fontFamily="var(--font-sans, sans-serif)">
          START
        </text>

        {/* ── Nodes ───────────────────────────────────────────────────────── */}
        {ids.map(id => {
          const p = positions[id]
          // Skip virtual waypoint nodes
          if (!p || (p.w <= 2 && p.h === 0)) return null
          const n      = nodes[id]
          const col    = NODE_COLORS[n.type]
          const rx     = n.type === 'at' ? 17 : 6
          const lbl    = n.label.length > 17 ? n.label.slice(0, 16) + '…' : n.label
          const hot    = hovered === id
          const isDrag = !!dragOffsets[id]

          return (
            <g key={id}
              onMouseEnter={() => setHovered(id)}
              onMouseLeave={() => setHovered(null)}
              onPointerDown={e => onPointerDown(e, id)}
              onDoubleClick={e => { e.stopPropagation(); onNodeDoubleClick(id) }}
              style={{ cursor: isDrag ? 'grabbing' : 'grab', userSelect: 'none' }}
            >
              <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={rx}
                fill={col.fill}
                stroke={hot ? '#fff' : col.stroke}
                strokeWidth={hot ? 1.5 : 0.5}
                style={{ filter: isDrag ? 'drop-shadow(0 3px 8px rgba(0,0,0,0.45))' : 'none' }}
              />
              <text x={p.x + p.w / 2} y={p.y + p.h / 2}
                textAnchor="middle" dominantBaseline="central"
                fontSize={11} fontWeight={500} fill={col.text}
                fontFamily="var(--font-sans, sans-serif)"
                style={{ pointerEvents: 'none' }}>
                {lbl}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
