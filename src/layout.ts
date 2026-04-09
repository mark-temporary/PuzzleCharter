import type { NodeMap, Layout, NodeRect, GatePos } from './types'

// ─── Constants ───────────────────────────────────────────────────────────────

export const NODE_W  = 132
export const NODE_H  = 34
const H_GAP          = 20   // minimum horizontal gap between node edges
const V_GAP          = 70   // vertical gap between layer tops
export const GATE_R  = 14   // gate diamond half-size
const MARGIN_X       = 60
const START_CY       = 28   // y-centre of START diamond
const START_HH       = 16   // half-height of START diamond

// ─── Sugiyama layout ─────────────────────────────────────────────────────────
//
//  1. Longest-path layering  – goals at layer 0, each dep one deeper
//  2. Virtual node insertion – dummy nodes for edges that skip layers
//  3. Barycentric sweep      – 4 down+up passes to minimise crossings
//  4. Median x-compaction    – pull each node's x toward the median x of its
//                              neighbours so chains align vertically
//  5. Gate diamond placement
//  6. Canvas sizing

export function computeLayout(nodes: NodeMap): Layout {
  const ids = Object.keys(nodes)
  if (ids.length === 0) {
    return { positions: {}, gatePositions: {}, width: 480, height: 200 }
  }

  // ── 1. Layer assignment ───────────────────────────────────────────────────
  const memo: Record<string, number> = {}

  function depth(id: string, stack = new Set<string>()): number {
    if (memo[id] !== undefined) return memo[id]
    if (stack.has(id)) { memo[id] = 0; return 0 }
    stack.add(id)
    const valid = (nodes[id]?.deps ?? []).filter(d => nodes[d])
    const d = valid.length === 0 ? 0 : 1 + Math.max(...valid.map(dep => depth(dep, stack)))
    memo[id] = d
    return d
  }
  ids.forEach(id => depth(id))

  // ── Fix: condition/at nodes default to depth 0 (no deps), but they should
  // sit one layer above the shallowest node that depends on them so that edges
  // flow downward rather than upward (which would be silently culled as cycles).
  //
  // Build a reverse map: for each node, which nodes reference it as a dep?
  const consumers: Record<string, string[]> = {}
  ids.forEach(id => {
    nodes[id].deps.forEach(dep => {
      if (nodes[dep]) (consumers[dep] ??= []).push(id)
    })
  })

  // For every node at layer 0 that has consumers (i.e. other nodes depend on it),
  // push it to one layer below the shallowest consumer.
  ids.forEach(id => {
    if (memo[id] !== 0) return              // already has natural depth
    const cs = consumers[id]
    if (!cs || cs.length === 0) return      // no consumers — genuinely a root
    const shallowest = Math.min(...cs.map(c => memo[c]))
    if (shallowest > 0) memo[id] = shallowest + 1
  })

  const maxLayer = Math.max(...ids.map(id => memo[id]))
  const byLayer: string[][] = Array.from({ length: maxLayer + 1 }, () => [])
  ids.forEach(id => byLayer[memo[id]].push(id))

  // ── 2. Virtual node insertion ─────────────────────────────────────────────
  type LEdge = [string, string] // [upper-node, lower-node]
  const allEdges: LEdge[] = []
  const virt: Set<string> = new Set()
  let vc = 0

  // virtLayer[id] = layer of that node (real or virtual)
  const virtLayer: Record<string, number> = { ...Object.fromEntries(ids.map(id => [id, memo[id]])) }

  ids.forEach(id => {
    nodes[id].deps.forEach(dep => {
      if (!nodes[dep]) return
      const fl = memo[id]  // shallower (goal-side)
      const tl = memo[dep] // deeper (dep-side)
      if (tl <= fl) return  // cycle guard

      if (tl === fl + 1) {
        allEdges.push([id, dep])
      } else {
        // insert dummy nodes in layers fl+1 … tl-1, plus connect to dep at tl
        let prev = id
        for (let l = fl + 1; l <= tl; l++) {
          const vid = `__v${vc++}__${id}__${dep}`
          virtLayer[vid] = l
          byLayer[l].push(vid)
          virt.add(vid)
          allEdges.push([prev, vid])
          prev = vid
        }
        // The last push above connected prev→vid at layer tl, but that vid IS the
        // final dummy. We need one more edge from that dummy to dep.
        // Actually: loop runs l=fl+1..tl, the final vid is at layer tl and is a
        // dummy that sits IN the same layer as dep. That's a collision.
        // Fix: loop runs fl+1..tl-1 for dummies, then push [prev, dep] at tl.
      }
    })
  })

  // Redo virtual insertion correctly:
  // Clear what we built above and redo
  allEdges.length = 0
  virt.forEach(v => {
    const l = virtLayer[v]
    byLayer[l] = byLayer[l].filter(x => x !== v)
  })
  virt.clear()
  vc = 0
  Object.keys(virtLayer).forEach(k => { if (k.startsWith('__v')) delete virtLayer[k] })

  ids.forEach(id => {
    nodes[id].deps.forEach(dep => {
      if (!nodes[dep]) return
      const fl = memo[id]
      const tl = memo[dep]
      if (tl <= fl) return

      if (tl === fl + 1) {
        allEdges.push([id, dep])
        return
      }
      // dummies at fl+1 … tl-1
      let prev = id
      for (let l = fl + 1; l < tl; l++) {
        const vid = `__v${vc++}__${id}__${dep}`
        virtLayer[vid] = l
        byLayer[l].push(vid)
        virt.add(vid)
        allEdges.push([prev, vid])
        prev = vid
      }
      allEdges.push([prev, dep])
    })
  })

  // ── 3. Barycentric crossing minimisation ─────────────────────────────────

  // Build upper/lower neighbour maps from allEdges
  function buildAdj(edges: LEdge[]) {
    const up: Record<string, string[]>  = {}
    const dn: Record<string, string[]>  = {}
    edges.forEach(([a, b]) => {
      ;(dn[a] ??= []).push(b)
      ;(up[b] ??= []).push(a)
    })
    return { up, dn }
  }

  function bary(id: string, nbrs: string[], rank: Record<string, number>): number {
    const valid = nbrs.filter(n => rank[n] !== undefined)
    if (!valid.length) return rank[id] ?? 0
    return valid.reduce((s, n) => s + rank[n], 0) / valid.length
  }

  function sortLayer(layer: string[], adj: Record<string, string[]>, rank: Record<string, number>) {
    return [...layer].sort((a, b) => bary(a, adj[a] ?? [], rank) - bary(b, adj[b] ?? [], rank))
  }

  let rank: Record<string, number> = {}
  byLayer.forEach((row, l) => row.forEach((id, i) => { rank[id] = l * 1000 + i }))

  const { up, dn } = buildAdj(allEdges)

  for (let pass = 0; pass < 4; pass++) {
    // Down sweep: sort by upper neighbours
    for (let l = 1; l <= maxLayer; l++) {
      byLayer[l] = sortLayer(byLayer[l], up, rank)
      byLayer[l].forEach((id, i) => { rank[id] = l * 1000 + i })
    }
    // Up sweep: sort by lower neighbours
    for (let l = maxLayer - 1; l >= 0; l--) {
      byLayer[l] = sortLayer(byLayer[l], dn, rank)
      byLayer[l].forEach((id, i) => { rank[id] = l * 1000 + i })
    }
  }

  // ── 4. X-coordinate assignment with median compaction ────────────────────
  //
  // Phase A: assign provisional x using even spacing
  // Phase B: for each node, nudge x toward the median x of its neighbours
  //          (repeat 3 times, respecting min-gap constraints)

  const SLOT = NODE_W + H_GAP   // full slot width per node

  // Provisional: centre each layer
  const xPos: Record<string, number> = {}   // x of node centre

  function assignProvisional() {
    byLayer.forEach(row => {
      const n   = row.length
      const totalW = n * SLOT - H_GAP
      const left   = -totalW / 2
      row.forEach((id, i) => {
        xPos[id] = left + i * SLOT + NODE_W / 2
      })
    })
  }
  assignProvisional()

  // Compaction: pull toward median of neighbours, then re-space to avoid overlap
  function medianX(id: string, adj: Record<string, string[]>): number | null {
    const nbrs = (adj[id] ?? []).filter(n => xPos[n] !== undefined)
    if (!nbrs.length) return null
    const xs = nbrs.map(n => xPos[n]).sort((a, b) => a - b)
    const mid = Math.floor(xs.length / 2)
    return xs.length % 2 === 0 ? (xs[mid - 1] + xs[mid]) / 2 : xs[mid]
  }

  // Combined adj (both up and down) for compaction
  const allAdj: Record<string, string[]> = {}
  allEdges.forEach(([a, b]) => {
    ;(allAdj[a] ??= []).push(b)
    ;(allAdj[b] ??= []).push(a)
  })

  for (let iter = 0; iter < 5; iter++) {
    // Move each node toward its median neighbour x
    byLayer.forEach(row => {
      row.forEach(id => {
        const mx = medianX(id, allAdj)
        if (mx === null) return
        // Move halfway toward median
        xPos[id] = xPos[id] + (mx - xPos[id]) * 0.5
      })
    })

    // Re-space each layer to enforce minimum gap (preserve sorted order)
    byLayer.forEach(row => {
      if (row.length <= 1) return
      // Sort by current x
      row.sort((a, b) => xPos[a] - xPos[b])
      // Forward pass: push right if too close
      for (let i = 1; i < row.length; i++) {
        const minX = xPos[row[i - 1]] + SLOT
        if (xPos[row[i]] < minX) xPos[row[i]] = minX
      }
      // Backward pass: push left
      for (let i = row.length - 2; i >= 0; i--) {
        const maxX = xPos[row[i + 1]] - SLOT
        if (xPos[row[i]] > maxX) xPos[row[i]] = maxX
      }
    })
  }

  // Normalise: shift everything so min-x = MARGIN_X + NODE_W/2
  const allX  = Object.values(xPos)
  const minX  = Math.min(...allX)
  const shift = MARGIN_X + NODE_W / 2 - minX
  Object.keys(xPos).forEach(id => { xPos[id] += shift })

  const svgW  = Math.max(480, Math.max(...Object.values(xPos)) + NODE_W / 2 + MARGIN_X)

  // Assign final NodeRect positions
  const positions: Record<string, NodeRect> = {}

  byLayer.forEach((row, l) => {
    const y = START_CY + START_HH + 14 + l * (NODE_H + V_GAP)
    row.forEach(id => {
      const cx = xPos[id]
      if (virt.has(id)) {
        // Virtual node: zero-height waypoint
        positions[id] = { x: cx - 1, y: y + NODE_H / 2, w: 2, h: 0 }
      } else {
        positions[id] = { x: cx - NODE_W / 2, y, w: NODE_W, h: NODE_H }
      }
    })
  })

  // ── 5. Gate diamond positions ─────────────────────────────────────────────
  const gatePositions: Record<string, GatePos> = {}

  ids.forEach(id => {
    const n = nodes[id]
    const showGate = (n.gate === 'or' || n.gate === 'and') && n.deps.length > 1
    if (!showGate) return
    const p = positions[id]
    if (!p) return
    gatePositions[id] = {
      cx:   p.x + p.w / 2,
      cy:   p.y - V_GAP * 0.44,
      type: n.gate as 'or' | 'and',
    }
  })

  // ── 6. Canvas height ──────────────────────────────────────────────────────
  const svgH = ids
    .map(id => positions[id])
    .filter(Boolean)
    .reduce((acc, p) => Math.max(acc, p.y + p.h), 0) + 80

  return { positions, gatePositions, width: svgW, height: svgH }
}

// ─── Edge builder ─────────────────────────────────────────────────────────────

export const GATE_HALF = GATE_R

export interface BuiltEdge {
  id:   string
  d:    string   // pre-computed SVG path data
}

const isVirtWaypoint = (p: NodeRect) => p.w <= 2 && p.h === 0

/**
 * Orthogonal-with-curve routing:
 *
 *  - Same-layer-adjacent edges (span 1): cubic S-curve directly between centres
 *  - Wider horizontal spread: drop vertically from source bottom, horizontal
 *    jog at the midpoint Y between the two layers, then rise to target top —
 *    giving clean L/Z paths with rounded corners via SVG cubic beziers
 *  - Gate edges: straight diagonal lines (fan into diamond)
 *  - Edges routed through virtual nodes: follow the waypoints
 */
export function buildEdges(
  nodes:         NodeMap,
  positions:     Record<string, NodeRect>,
  gatePositions: Record<string, GatePos>,
): BuiltEdge[] {
  const result: BuiltEdge[] = []

  // Build a map from (realSrc, realTgt) → virtual waypoint chain
  const virtChain: Record<string, string[]> = {}
  Object.keys(positions).forEach(id => {
    if (!isVirtWaypoint(positions[id])) return
    // id looks like __v<n>__<src>__<tgt>
    const m = id.match(/^__v\d+__(.+)__(.+)$/)
    if (!m) return
    const key = `${m[1]}→${m[2]}`
    ;(virtChain[key] ??= []).push(id)
  })

  // Sort each chain by y (top to bottom)
  Object.values(virtChain).forEach(chain =>
    chain.sort((a, b) => (positions[a]?.y ?? 0) - (positions[b]?.y ?? 0))
  )

  Object.values(nodes).forEach(n => {
    const tp = positions[n.id]
    if (!tp) return

    const gp      = gatePositions[n.id]
    const hasGate = !!gp

    if (hasGate) {
      // Dep → gate bottom: straight angled lines (fan)
      n.deps.forEach(dep => {
        const sp = positions[dep]
        if (!sp) return
        const x1 = sp.x + sp.w / 2, y1 = sp.y + sp.h
        const x2 = gp.cx,            y2 = gp.cy + GATE_HALF
        result.push({ id: `${dep}->gate:${n.id}`, d: sCurve(x1, y1, x2, y2) })
      })
      // Gate top → node top
      const x1 = gp.cx, y1 = gp.cy - GATE_HALF
      const x2 = tp.x + tp.w / 2, y2 = tp.y
      result.push({ id: `gate:${n.id}->${n.id}`, d: sCurve(x1, y1, x2, y2) })
      return
    }

    n.deps.forEach(dep => {
      if (!nodes[dep]) return
      const sp = positions[dep]
      if (!sp) return

      // Check for a virtual-node chain for this edge
      const key   = `${n.id}→${dep}`
      const chain = virtChain[key]

      if (chain && chain.length > 0) {
        // Route through virtual waypoints
        const waypoints = chain.map(vid => positions[vid])
        const allPts = [
          { x: tp.x + tp.w / 2, y: tp.y + tp.h },   // source bottom (upper node)
          ...waypoints.map(wp => ({ x: wp.x + wp.w / 2, y: wp.y })),
          { x: sp.x + sp.w / 2, y: sp.y },             // target top (lower node)
        ]
        result.push({ id: `${dep}->${n.id}`, d: multiSegmentPath(allPts) })
      } else {
        // Direct edge
        const x1 = tp.x + tp.w / 2, y1 = tp.y + tp.h  // source bottom
        const x2 = sp.x + sp.w / 2, y2 = sp.y           // target top
        result.push({ id: `${dep}->${n.id}`, d: sCurve(x1, y1, x2, y2) })
      }
    })
  })

  // START → goal edges are rendered in GraphView directly, not here
  return result
}

// ── Path helpers ──────────────────────────────────────────────────────────────

/**
 * Smooth S-curve between two points.
 * If x1 ≈ x2: pure vertical S (identical to old behaviour, looks great).
 * If x differs: the horizontal component is absorbed by the control points,
 * giving a smooth diagonal without any straight jog — avoids the abrupt
 * elbows that look bad at small spreads.
 */
function sCurve(x1: number, y1: number, x2: number, y2: number): string {
  const dy = y2 - y1
  const cy = dy * 0.45            // control point offset along Y
  return `M${x1} ${y1} C${x1} ${y1 + cy},${x2} ${y2 - cy},${x2} ${y2}`
}

/**
 * Multi-segment path through an array of {x,y} waypoints.
 * Uses short cubic bezier blends at each interior point for smooth corners.
 */
function multiSegmentPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return ''
  if (pts.length === 2) return sCurve(pts[0].x, pts[0].y, pts[1].x, pts[1].y)

  const R = 8 // corner blend radius
  const d: string[] = [`M${pts[0].x} ${pts[0].y}`]

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const p2 = i + 2 < pts.length ? pts[i + 2] : null

    if (!p2) {
      // Last segment: straight line to destination
      d.push(`L${p1.x} ${p1.y}`)
    } else {
      // Blend: stop short of p1, curve toward p2
      const dx01 = p1.x - p0.x, dy01 = p1.y - p0.y
      const len01 = Math.sqrt(dx01 * dx01 + dy01 * dy01) || 1
      const r1 = Math.min(R, len01 / 2)
      const bx = p1.x - (dx01 / len01) * r1
      const by = p1.y - (dy01 / len01) * r1

      const dx12 = p2.x - p1.x, dy12 = p2.y - p1.y
      const len12 = Math.sqrt(dx12 * dx12 + dy12 * dy12) || 1
      const r2 = Math.min(R, len12 / 2)
      const ax = p1.x + (dx12 / len12) * r2
      const ay = p1.y + (dy12 / len12) * r2

      d.push(`L${bx} ${by} Q${p1.x} ${p1.y} ${ax} ${ay}`)
    }
  }
  return d.join(' ')
}

/** Pre-compute the path string for export / render use */
export function edgePath(e: BuiltEdge): string {
  return e.d
}
