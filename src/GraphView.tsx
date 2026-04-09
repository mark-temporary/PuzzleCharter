import { useState } from 'react'
import type { NodeMap, Layout } from './types'
import { buildEdges, GATE_HALF } from './layout'
import { NODE_COLORS } from './constants'

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  nodes:  NodeMap
  layout: Layout
}

// ─── Colours ─────────────────────────────────────────────────────────────────

const EDGE_COLOR  = '#94a3b8'
const START_FILL  = '#1e293b'
const START_TEXT  = '#e2e8f0'
const GATE_AND    = { fill: '#374151', stroke: '#6b7280' }
const GATE_OR     = { fill: '#6b7280', stroke: '#9ca3af' }

// ─── Component ───────────────────────────────────────────────────────────────

export default function GraphView({ nodes, layout }: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  const { positions, gatePositions, width, height } = layout
  const ids    = Object.keys(nodes)
  const edges  = buildEdges(nodes, positions, gatePositions)
  const goals  = ids.filter((id) => nodes[id].type === 'goal')
  const startX = width / 2
  const startY = 30

  if (ids.length === 0) {
    return (
      <svg width="100%" viewBox="0 0 480 200">
        <text x="240" y="100" textAnchor="middle" fontSize={13} fill="#94a3b8">
          No nodes parsed yet — start typing in the editor
        </text>
      </svg>
    )
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: 'block', minWidth: width }}
    >
      <defs>
        <marker
          id="arr"
          viewBox="0 0 10 10"
          refX={8} refY={5}
          markerWidth={5} markerHeight={5}
          orient="auto-start-reverse"
        >
          <path
            d="M2 1L8 5L2 9"
            fill="none"
            stroke={EDGE_COLOR}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>

      {/* ── Edges ─────────────────────────────────────────────────────────── */}
      {edges.map((e) => {
        const my = (e.y1 + e.y2) / 2
        return (
          <path
            key={e.id}
            d={`M${e.x1} ${e.y1} C${e.x1} ${my},${e.x2} ${my},${e.x2} ${e.y2}`}
            fill="none"
            stroke={EDGE_COLOR}
            strokeWidth={1}
            markerEnd="url(#arr)"
            opacity={0.55}
          />
        )
      })}

      {/* ── START diamond ─────────────────────────────────────────────────── */}
      <g>
        <polygon
          points={`${startX},${startY - 16} ${startX + 36},${startY} ${startX},${startY + 16} ${startX - 36},${startY}`}
          fill={START_FILL}
          stroke="#475569"
          strokeWidth={0.5}
        />
        <text
          x={startX} y={startY}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={10} fontWeight={500}
          fill={START_TEXT}
          fontFamily="var(--font-sans, sans-serif)"
        >
          START
        </text>
        {goals.map((gid) => {
          const tp = positions[gid]
          if (!tp) return null
          const tx = tp.x + tp.w / 2
          const ty = tp.y
          const my = (startY + 16 + ty) / 2
          return (
            <path
              key={`start->${gid}`}
              d={`M${startX} ${startY + 16} C${startX} ${my},${tx} ${my},${tx} ${ty}`}
              fill="none"
              stroke={EDGE_COLOR}
              strokeWidth={1}
              markerEnd="url(#arr)"
              opacity={0.4}
            />
          )
        })}
      </g>

      {/* ── Gate diamonds ─────────────────────────────────────────────────── */}
      {Object.entries(gatePositions).map(([id, gp]) => {
        const gc  = gp.type === 'or' ? GATE_OR : GATE_AND
        const gs  = GATE_HALF
        const lbl = gp.type === 'or' ? 'Or' : 'And'
        return (
          <g key={`gate-${id}`}>
            <polygon
              points={`${gp.cx},${gp.cy - gs} ${gp.cx + gs},${gp.cy} ${gp.cx},${gp.cy + gs} ${gp.cx - gs},${gp.cy}`}
              fill={gc.fill}
              stroke={gc.stroke}
              strokeWidth={0.5}
            />
            <text
              x={gp.cx} y={gp.cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={9} fontWeight={600}
              fill="#f9fafb"
              fontFamily="var(--font-sans, sans-serif)"
            >
              {lbl}
            </text>
          </g>
        )
      })}

      {/* ── Nodes ─────────────────────────────────────────────────────────── */}
      {ids.map((id) => {
        const p = positions[id]
        if (!p) return null
        const n   = nodes[id]
        const col = NODE_COLORS[n.type]
        const rx  = n.type === 'at' ? 17 : 5
        const lbl = n.label.length > 17 ? n.label.slice(0, 16) + '…' : n.label
        const hot = hovered === id

        return (
          <g
            key={id}
            onMouseEnter={() => setHovered(id)}
            onMouseLeave={() => setHovered(null)}
            style={{ cursor: 'default' }}
          >
            <rect
              x={p.x} y={p.y}
              width={p.w} height={p.h}
              rx={rx}
              fill={col.fill}
              stroke={hot ? '#ffffff' : col.stroke}
              strokeWidth={hot ? 1.5 : 0.5}
              opacity={hot ? 1 : 0.95}
            />
            <text
              x={p.x + p.w / 2}
              y={p.y + p.h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={11} fontWeight={500}
              fill={col.text}
              fontFamily="var(--font-sans, sans-serif)"
            >
              {lbl}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
