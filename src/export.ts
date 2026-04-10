import type { NodeMap, Layout, DragOffsets } from './types'
import { buildEdges, GATE_HALF } from './layout'
import { NODE_COLORS } from './constants'

function applyOffset(
  p: { x: number; y: number; w: number; h: number },
  offsets: DragOffsets,
  id: string,
) {
  const o = offsets[id]
  return o ? { ...p, x: p.x + o.dx, y: p.y + o.dy } : p
}

function diamondPts(cx: number, cy: number, hw: number, hh: number) {
  return `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`
}

export function renderToSVG(
  nodes:       NodeMap,
  layout:      Layout,
  dragOffsets: DragOffsets = {},
): string {
  const ids    = Object.keys(nodes)

  // Apply drag offsets first — positions must exist before startTargets filter uses them
  const positions: typeof layout.positions = {}
  for (const [id, p] of Object.entries(layout.positions)) {
    positions[id] = applyOffset(p, dragOffsets, id)
  }
  const gatePositions: typeof layout.gatePositions = {}
  for (const [id, gp] of Object.entries(layout.gatePositions)) {
    const p = layout.positions[id]
    if (!p) { gatePositions[id] = gp; continue }
    const ep = applyOffset(p, dragOffsets, id)
    gatePositions[id] = { ...gp, cx: ep.x + ep.w / 2, cy: ep.y - (p.y - gp.cy) }
  }

  // START connects to leaf nodes (no deps) — same logic as GraphView
  const startTargets = ids.filter(id => {
    const n = nodes[id]
    const p = positions[id]
    if (p && p.w <= 2 && p.h === 0) return false
    return n.deps.length === 0 || n.deps.every(d => !nodes[d])
  })
  const endNodes = ids.filter(id => nodes[id].type === 'goal' && nodes[id].endState === 'positive')

  const allX  = Object.values(positions).map(p => p.x + p.w)
  const allY  = Object.values(positions).map(p => p.y + p.h)
  // Add space for END diamonds below goal nodes
  const endExtra = endNodes.length > 0 ? 80 : 0
  const W = Math.max(layout.width,  ...allX) + 40
  const H = Math.max(layout.height, ...allY) + endExtra + 20

  const edges    = buildEdges(nodes, positions, gatePositions)
  const startX   = W / 2
  const startY   = 32
  const EDGE_COL = '#94a3b8'
  const TERM     = { fill: '#1e293b', stroke: '#475569', text: '#e2e8f0' }
  const GATE_AND = { fill: '#374151', stroke: '#6b7280' }
  const GATE_OR  = { fill: '#6b7280', stroke: '#9ca3af' }

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<style>text { font-family: 'Inter', system-ui, sans-serif; }</style>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#f4f4f0"/>`,
    `<defs>`,
    `  <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">`,
    `    <path d="M0 1L9 5L0 9L2.5 5Z" fill="${EDGE_COL}" stroke="none"/>`,
    `  </marker>`,
    `</defs>`,
  ]

  function exportSCurve(x1: number, y1: number, x2: number, y2: number) {
    const cy = (y2 - y1) * 0.45
    return `M${x1} ${y1} C${x1} ${y1+cy},${x2} ${y2-cy},${x2} ${y2}`
  }

  // Edges
  for (const e of edges) {
    lines.push(`<path d="${e.d}" fill="none" stroke="${EDGE_COL}" stroke-width="1.25" marker-end="url(#arr)"/>`)
  }

  // START diamond
  lines.push(
    `<polygon points="${diamondPts(startX, startY, 40, 18)}" fill="${TERM.fill}" stroke="${TERM.stroke}" stroke-width="0.5"/>`,
    `<text x="${startX}" y="${startY}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="${TERM.text}">START</text>`,
  )
  for (const gid of startTargets) {
    const tp = positions[gid]
    if (!tp) continue
    const tx = tp.x + tp.w / 2, ty = tp.y
    lines.push(`<path d="${exportSCurve(startX, startY + 18, tx, ty)}" fill="none" stroke="${EDGE_COL}" stroke-width="1.25" marker-end="url(#arr)"/>`)
  }

  // END terminal diamonds
  for (const id of endNodes) {
    const p = positions[id]
    if (!p) continue
    const cx    = p.x + p.w / 2
    const endCy = p.y + p.h + 48
    lines.push(
      `<path d="${exportSCurve(cx, p.y + p.h, cx, endCy - 18)}" fill="none" stroke="${EDGE_COL}" stroke-width="1.25" marker-end="url(#arr)"/>`,
      `<polygon points="${diamondPts(cx, endCy, 40, 18)}" fill="${TERM.fill}" stroke="${TERM.stroke}" stroke-width="0.5"/>`,
      `<text x="${cx}" y="${endCy}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="${TERM.text}">WIN GAME</text>`,
    )
  }

  // Gate diamonds
  for (const [id, gp] of Object.entries(gatePositions)) {
    const gc  = gp.type === 'or' ? GATE_OR : GATE_AND
    const gs  = GATE_HALF
    const lbl = gp.type === 'or' ? 'Or' : 'And'
    lines.push(
      `<polygon points="${diamondPts(gp.cx, gp.cy, gs, gs)}" fill="${gc.fill}" stroke="${gc.stroke}" stroke-width="0.5"/>`,
      `<text x="${gp.cx}" y="${gp.cy}" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" fill="#f9fafb">${lbl}</text>`,
    )
    void id
  }

  // Nodes
  for (const id of ids) {
    const p = positions[id]
    if (!p || (p.w === 2 && p.h === 0)) continue  // skip virtual nodes
    const n   = nodes[id]
    const col = NODE_COLORS[n.type]
    const rx  = n.type === 'at' ? 17 : 5
    const lbl = escXml(n.label.length > 17 ? n.label.slice(0, 16) + '…' : n.label)
    lines.push(
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${rx}" fill="${col.fill}" stroke="${col.stroke}" stroke-width="0.5"/>`,
      `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="500" fill="${col.text}">${lbl}</text>`,
    )
  }

  lines.push('</svg>')
  return lines.join('\n')
}

function escXml(s: string): string {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}

export function downloadSVG(
  nodes:       NodeMap,
  layout:      Layout,
  filename    = 'puzzle-chart.svg',
  dragOffsets: DragOffsets = {},
): void {
  const svg  = renderToSVG(nodes, layout, dragOffsets)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}
