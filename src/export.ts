import type { NodeMap, Layout } from './types'
import { buildEdges, GATE_HALF } from './layout'
import { NODE_COLORS } from './constants'

/**
 * Renders the graph to a standalone SVG string that can be saved as a file.
 * Uses hard-coded colours (no CSS variables) so it's self-contained.
 */
export function renderToSVG(nodes: NodeMap, layout: Layout): string {
  const { positions, gatePositions, width, height } = layout
  const ids = Object.keys(nodes)
  const edges = buildEdges(nodes, positions, gatePositions)
  const goals = ids.filter((id) => nodes[id].type === 'goal')
  const startX = width / 2
  const startY = 30

  const EDGE_COLOR  = '#94a3b8'
  const BG_COLOR    = '#f4f4f0'
  const START_FILL  = '#1e293b'
  const START_LABEL = '#e2e8f0'
  const GATE_AND    = { fill: '#374151', stroke: '#6b7280' }
  const GATE_OR     = { fill: '#6b7280', stroke: '#9ca3af' }

  const lines: string[] = []

  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<style>text { font-family: 'Inter', system-ui, sans-serif; }</style>`,
    // Background
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${BG_COLOR}" />`,
    // Arrow marker
    `<defs>`,
    `  <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">`,
    `    <path d="M2 1L8 5L2 9" fill="none" stroke="${EDGE_COLOR}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    `  </marker>`,
    `</defs>`,
  )

  // ── Edges ────────────────────────────────────────────────────────────────
  for (const e of edges) {
    const mx = (e.x1 + e.x2) / 2
    lines.push(
      `<path d="M${e.x1} ${e.y1} C${e.x1} ${mx > e.x1 ? e.y1 + 20 : e.y1},${e.x2} ${e.y2 - 20},${e.x2} ${e.y2}" ` +
      `fill="none" stroke="${EDGE_COLOR}" stroke-width="1" marker-end="url(#arr)" opacity="0.6"/>`,
    )
  }

  // ── START diamond → goals ────────────────────────────────────────────────
  lines.push(
    `<polygon points="${startX},${startY - 16} ${startX + 36},${startY} ${startX},${startY + 16} ${startX - 36},${startY}" ` +
    `fill="${START_FILL}" stroke="#475569" stroke-width="0.5"/>`,
    `<text x="${startX}" y="${startY}" text-anchor="middle" dominant-baseline="central" ` +
    `font-size="10" font-weight="500" fill="${START_LABEL}">START</text>`,
  )

  for (const gid of goals) {
    const tp = positions[gid]
    if (!tp) continue
    const tx = tp.x + tp.w / 2
    const ty = tp.y
    const my = (startY + 16 + ty) / 2
    lines.push(
      `<path d="M${startX} ${startY + 16} C${startX} ${my},${tx} ${my},${tx} ${ty}" ` +
      `fill="none" stroke="${EDGE_COLOR}" stroke-width="1" marker-end="url(#arr)" opacity="0.4"/>`,
    )
  }

  // ── Gate diamonds ────────────────────────────────────────────────────────
  for (const [id, gp] of Object.entries(gatePositions)) {
    const gc   = gp.type === 'or' ? GATE_OR : GATE_AND
    const gs   = GATE_HALF
    const cx   = gp.cx
    const cy   = gp.cy
    const lbl  = gp.type === 'or' ? 'Or' : 'And'
    lines.push(
      `<polygon points="${cx},${cy - gs} ${cx + gs},${cy} ${cx},${cy + gs} ${cx - gs},${cy}" ` +
      `fill="${gc.fill}" stroke="${gc.stroke}" stroke-width="0.5"/>`,
      `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" ` +
      `font-size="9" font-weight="600" fill="#f9fafb">${lbl}</text>`,
    )
    void id
  }

  // ── Nodes ────────────────────────────────────────────────────────────────
  for (const id of ids) {
    const p = positions[id]
    if (!p) continue
    const n   = nodes[id]
    const col = NODE_COLORS[n.type]
    const rx  = n.type === 'at' ? 17 : 5
    const lbl = n.label.length > 17 ? n.label.slice(0, 16) + '…' : n.label
    lines.push(
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${rx}" ` +
      `fill="${col.fill}" stroke="${col.stroke}" stroke-width="0.5"/>`,
      `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" text-anchor="middle" dominant-baseline="central" ` +
      `font-size="11" font-weight="500" fill="${col.text}">${escapeXml(lbl)}</text>`,
    )
  }

  lines.push('</svg>')
  return lines.join('\n')
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function downloadSVG(nodes: NodeMap, layout: Layout, filename = 'puzzle-chart.svg'): void {
  const svg  = renderToSVG(nodes, layout)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
