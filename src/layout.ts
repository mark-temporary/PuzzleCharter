import type { NodeMap, Layout, NodeRect, GatePos } from './types'

// ─── Constants ───────────────────────────────────────────────────────────────

export const NODE_W = 132
export const NODE_H = 34
const H_GAP         = 28     // min horizontal gap between node edges
const V_GAP         = 64     // vertical gap between layer bottom and next layer top
const V_GATE_EXTRA  = 44     // extra space reserved when a gate diamond sits between layers
const WIN_GAME_H    = 60     // extra space below goal layers that have end_state=positive
export const GATE_R = 14
const MARGIN_X      = 60
const MARGIN_Y      = 18     // gap between START diamond bottom and layer-0 top
const START_CY      = 28
const START_HH      = 16
const SLOT          = NODE_W + H_GAP

// ─── Layout ───────────────────────────────────────────────────────────────────
//
// DIRECTION  (matches Puzzlon reference):
//   Layer 0  = top of canvas  = prerequisite leaves (at_*, conditions with no deps)
//   Layer N  = bottom         = goals / outcomes
//   START diamond sits above layer 0, connected to all layer-0 nodes.
//   WIN GAME diamond sits below every goal node with end_state = positive.
//   Arrows point DOWNWARD: dep (layer N) → arrow → consumer (layer N+1).
//
// Layer assignment:
//   layer(node) = 0                            if node has no deps
//   layer(node) = 1 + max(layer(dep))          for each dep in depends_on

export function computeLayout(nodes: NodeMap): Layout {
  const ids = Object.keys(nodes)
  if (ids.length === 0) {
    return { positions: {}, gatePositions: {}, width: 480, height: 200 }
  }

  // ── 1. Layer assignment ───────────────────────────────────────────────────

  const layer: Record<string, number> = {}
  const inStack = new Set<string>()

  function getLayer(id: string): number {
    if (layer[id] !== undefined) return layer[id]
    if (inStack.has(id)) { layer[id] = 0; return 0 }
    inStack.add(id)
    const deps = (nodes[id]?.deps ?? []).filter(d => nodes[d])
    layer[id] = deps.length === 0 ? 0 : 1 + Math.max(...deps.map(d => getLayer(d)))
    inStack.delete(id)
    return layer[id]
  }
  ids.forEach(id => getLayer(id))

  const maxLayer = Math.max(...ids.map(id => layer[id]))
  const byLayer: string[][] = Array.from({ length: maxLayer + 1 }, () => [])
  ids.forEach(id => byLayer[layer[id]].push(id))

  // ── 2. Virtual node insertion ─────────────────────────────────────────────
  // Edge direction: [dep (upper/smaller layer), consumer (lower/larger layer)]

  type LEdge = [string, string]
  const allEdges: LEdge[] = []
  const virt = new Set<string>()
  let vc = 0

  ids.forEach(id => {
    nodes[id].deps.forEach(dep => {
      if (!nodes[dep]) return
      const lDep = layer[dep]     // upper (smaller layer number)
      const lCon = layer[id]      // lower (larger layer number)
      if (lDep >= lCon) return    // cycle or same layer — skip

      if (lCon === lDep + 1) {
        allEdges.push([dep, id])
        return
      }
      // Insert dummy nodes at intermediate layers
      let prev = dep
      for (let l = lDep + 1; l < lCon; l++) {
        const vid = `__v${vc++}__${dep}__${id}`
        layer[vid] = l
        byLayer[l].push(vid)
        virt.add(vid)
        allEdges.push([prev, vid])
        prev = vid
      }
      allEdges.push([prev, id])
    })
  })

  // ── 3. Barycentric crossing minimisation ─────────────────────────────────

  const up: Record<string, string[]> = {}  // upper neighbours (smaller layer)
  const dn: Record<string, string[]> = {}  // lower neighbours (larger layer)
  allEdges.forEach(([u, l]) => {
    ;(dn[u] ??= []).push(l)
    ;(up[l] ??= []).push(u)
  })

  function bary(id: string, nbrs: string[], pos: Record<string, number>): number {
    const v = nbrs.filter(n => pos[n] !== undefined)
    if (!v.length) return pos[id] ?? 0
    return v.reduce((s, n) => s + pos[n], 0) / v.length
  }

  const pos: Record<string, number> = {}
  byLayer.forEach((row, l) => row.forEach((id, i) => { pos[id] = l * 1000 + i }))

  for (let pass = 0; pass < 4; pass++) {
    for (let l = 1; l <= maxLayer; l++) {
      byLayer[l].sort((a, b) => bary(a, up[a] ?? [], pos) - bary(b, up[b] ?? [], pos))
      byLayer[l].forEach((id, i) => { pos[id] = l * 1000 + i })
    }
    for (let l = maxLayer - 1; l >= 0; l--) {
      byLayer[l].sort((a, b) => bary(a, dn[a] ?? [], pos) - bary(b, dn[b] ?? [], pos))
      byLayer[l].forEach((id, i) => { pos[id] = l * 1000 + i })
    }
  }

  // ── 4. X-coordinate assignment with median compaction ────────────────────

  const xc: Record<string, number> = {}
  byLayer.forEach(row => {
    const w = row.length * SLOT - H_GAP
    row.forEach((id, i) => { xc[id] = -w / 2 + i * SLOT + NODE_W / 2 })
  })

  const adj: Record<string, string[]> = {}
  allEdges.forEach(([a, b]) => {
    ;(adj[a] ??= []).push(b)
    ;(adj[b] ??= []).push(a)
  })

  function medX(id: string): number | null {
    const ns = (adj[id] ?? []).filter(n => xc[n] !== undefined)
    if (!ns.length) return null
    const xs = ns.map(n => xc[n]).sort((a, b) => a - b)
    const m = Math.floor(xs.length / 2)
    return xs.length % 2 === 0 ? (xs[m-1] + xs[m]) / 2 : xs[m]
  }

  for (let iter = 0; iter < 6; iter++) {
    byLayer.forEach(row => {
      row.forEach(id => {
        const mx = medX(id)
        if (mx !== null) xc[id] += (mx - xc[id]) * 0.5
      })
    })
    byLayer.forEach(row => {
      if (row.length <= 1) return
      row.sort((a, b) => xc[a] - xc[b])
      for (let i = 1; i < row.length; i++)
        if (xc[row[i]] < xc[row[i-1]] + SLOT) xc[row[i]] = xc[row[i-1]] + SLOT
      for (let i = row.length - 2; i >= 0; i--)
        if (xc[row[i]] > xc[row[i+1]] - SLOT) xc[row[i]] = xc[row[i+1]] - SLOT
    })
  }

  const minXc = Math.min(...Object.values(xc))
  const shiftX = MARGIN_X + NODE_W / 2 - minXc
  Object.keys(xc).forEach(id => { xc[id] += shiftX })
  const svgW = Math.max(480, Math.max(...Object.values(xc)) + NODE_W / 2 + MARGIN_X)

  // ── 5. Y-coordinate assignment ────────────────────────────────────────────
  //
  // Extra space ABOVE layer L  when a gate diamond sits between L-1 and L.
  // Extra space BELOW layer L  when a win-game terminal sits below a goal at L.

  const layerNeedsGateAbove = new Set<number>()
  ids.forEach(id => {
    const n = nodes[id]
    if ((n.gate === 'or' || n.gate === 'and') && n.deps.length > 1) {
      layerNeedsGateAbove.add(layer[id])
    }
  })

  const layerNeedsWinBelow = new Set<number>()
  ids.forEach(id => {
    if (nodes[id].endState === 'positive') layerNeedsWinBelow.add(layer[id])
  })

  const layerY: number[] = []
  let curY = START_CY + START_HH + MARGIN_Y
  for (let l = 0; l <= maxLayer; l++) {
    if (l > 0) {
      const gateExtra = layerNeedsGateAbove.has(l) ? V_GATE_EXTRA : 0
      const winExtra  = layerNeedsWinBelow.has(l - 1) ? WIN_GAME_H : 0
      curY += NODE_H + V_GAP + gateExtra + winExtra
    }
    layerY[l] = curY
  }

  // ── 6. Node positions ─────────────────────────────────────────────────────

  const positions: Record<string, NodeRect> = {}
  byLayer.forEach((row, l) => {
    const yTop = layerY[l]
    row.forEach(id => {
      const cx = xc[id]
      if (virt.has(id)) {
        const yMid = l > 0 ? (layerY[l-1] + NODE_H + layerY[l]) / 2 : yTop
        positions[id] = { x: cx - 1, y: yMid, w: 2, h: 0 }
      } else {
        positions[id] = { x: cx - NODE_W / 2, y: yTop, w: NODE_W, h: NODE_H }
      }
    })
  })

  // ── 7. Gate diamond positions ─────────────────────────────────────────────
  // Gate sits between the layer above (containing the deps) and this node's layer.
  // Deps are ABOVE the gate (smaller y), consumer node is BELOW the gate (larger y).

  const gatePositions: Record<string, GatePos> = {}
  ids.forEach(id => {
    const n = nodes[id]
    if (!(n.gate === 'or' || n.gate === 'and') || n.deps.length <= 1) return
    const p = positions[id]
    if (!p) return
    const l = layer[id]
    // Layer above = l-1; but if l=0 use START diamond bottom
    const yAbove = l > 0 ? layerY[l-1] + NODE_H : START_CY + START_HH
    const gcy = yAbove + (p.y - yAbove) / 2
    gatePositions[id] = { cx: p.x + p.w / 2, cy: gcy, type: n.gate as 'or' | 'and' }
  })

  // ── 8. Canvas height ──────────────────────────────────────────────────────

  const svgH = ids
    .map(id => positions[id]).filter(Boolean)
    .reduce((acc, p) => Math.max(acc, p.y + p.h), 0) + 80

  return { positions, gatePositions, width: svgW, height: svgH }
}

// ─── Edge builder ─────────────────────────────────────────────────────────────

export const GATE_HALF = GATE_R

export interface BuiltEdge {
  id: string
  d:  string
}

// Virtual node ids encode their origin as __v<n>__<dep>__<consumer>
// Chain key = "dep→consumer" (upper→lower, same as edge direction)

export function buildEdges(
  nodes:         NodeMap,
  positions:     Record<string, NodeRect>,
  gatePositions: Record<string, GatePos>,
): BuiltEdge[] {
  const result: BuiltEdge[] = []

  // Rebuild virtual chains: key = "dep→consumer", sorted top→bottom
  const virtChain: Record<string, string[]> = {}
  for (const id of Object.keys(positions)) {
    const p = positions[id]
    if (p.w > 2 || p.h !== 0) continue
    const m = id.match(/^__v\d+__(.+)__(.+)$/)
    if (!m) continue
    ;(virtChain[`${m[1]}→${m[2]}`] ??= []).push(id)
  }
  for (const chain of Object.values(virtChain)) {
    chain.sort((a, b) => (positions[a]?.y ?? 0) - (positions[b]?.y ?? 0))
  }

  for (const n of Object.values(nodes)) {
    const np = positions[n.id]
    if (!np) continue
    const gp = gatePositions[n.id]

    if (gp) {
      // Gate node: deps are ABOVE, consumer node is BELOW the gate.
      // Each dep.bottom → gate.top  (downward into gate from above)
      for (const dep of n.deps) {
        const dp = positions[dep]
        if (!dp) continue
        result.push({
          id: `${dep}->gate:${n.id}`,
          d: sCurve(dp.x + dp.w / 2, dp.y + dp.h, gp.cx, gp.cy - GATE_HALF),
        })
      }
      // gate.bottom → consumer.top  (downward out of gate into consumer)
      result.push({
        id: `gate:${n.id}->${n.id}`,
        d: sCurve(gp.cx, gp.cy + GATE_HALF, np.x + np.w / 2, np.y),
      })
      continue
    }

    for (const dep of n.deps) {
      if (!nodes[dep]) continue
      const dp = positions[dep]
      if (!dp) continue

      // dep is ABOVE (smaller y), consumer n is BELOW (larger y).
      // Arrow: dep.bottom → consumer.top  (downward, markerEnd at consumer.top)
      const chain = virtChain[`${dep}→${n.id}`]

      if (chain && chain.length > 0) {
        // Path through virtual waypoints, sorted top→bottom
        const pts = [
          { x: dp.x + dp.w / 2, y: dp.y + dp.h },     // dep bottom
          ...chain.map(vid => positions[vid]).map(wp => ({ x: wp.x + wp.w / 2, y: wp.y })),
          { x: np.x + np.w / 2, y: np.y },              // consumer top
        ]
        result.push({ id: `${dep}->${n.id}`, d: orthoPath(pts) })
      } else {
        // dep.bottom → consumer.top
        result.push({
          id: `${dep}->${n.id}`,
          d: sCurve(dp.x + dp.w / 2, dp.y + dp.h, np.x + np.w / 2, np.y),
        })
      }
    }
  }

  return result
}

// ── Path helpers ──────────────────────────────────────────────────────────────

function sCurve(x1: number, y1: number, x2: number, y2: number): string {
  const cy = (y2 - y1) * 0.45
  return `M${f(x1)} ${f(y1)} C${f(x1)} ${f(y1+cy)},${f(x2)} ${f(y2-cy)},${f(x2)} ${f(y2)}`
}

function orthoPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return ''
  if (pts.length === 2) return sCurve(pts[0].x, pts[0].y, pts[1].x, pts[1].y)
  const CR = 10
  const d: string[] = [`M${f(pts[0].x)} ${f(pts[0].y)}`]
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i], p1 = pts[i+1]
    if (Math.abs(p0.x - p1.x) < 2) {
      d.push(`L${f(p1.x)} ${f(p1.y)}`)
    } else {
      const midY = (p0.y + p1.y) / 2
      const cr1 = Math.min(CR, Math.abs(midY - p0.y) / 2)
      const cr2 = Math.min(CR, Math.abs(p1.x - p0.x) / 2)
      const sx  = Math.sign(p1.x - p0.x)
      d.push(`L${f(p0.x)} ${f(midY - cr1)}`)
      d.push(`Q${f(p0.x)} ${f(midY)} ${f(p0.x + sx*cr1)} ${f(midY)}`)
      d.push(`L${f(p1.x - sx*cr2)} ${f(midY)}`)
      d.push(`Q${f(p1.x)} ${f(midY)} ${f(p1.x)} ${f(midY + cr2)}`)
      d.push(`L${f(p1.x)} ${f(p1.y)}`)
    }
  }
  return d.join(' ')
}

function f(n: number): number { return Math.round(n * 10) / 10 }

export function edgePath(e: BuiltEdge): string { return e.d }
