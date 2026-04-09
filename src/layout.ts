import type { NodeMap, Layout, NodeRect, GatePos } from './types'

// ─── Constants ───────────────────────────────────────────────────────────────

const NODE_W   = 130
const NODE_H   = 34
const H_GAP    = 18   // horizontal gap between nodes in same row
const V_GAP    = 72   // vertical gap between rows
const GATE_R   = 14   // gate diamond half-size
const MARGIN_X = 48   // left/right canvas margin
const START_Y  = 30   // y centre of START diamond

// ─── Layout engine ───────────────────────────────────────────────────────────

/**
 * Assigns each node a row using longest-path-from-root layering:
 *   - Goals / nodes with no dependents → row 0 (top)
 *   - Each node's row = 1 + max(row of its dependents)
 *
 * Within each row nodes are evenly spaced and centred horizontally.
 * Gate diamonds are placed halfway between a node's top edge and the row above.
 */
export function computeLayout(nodes: NodeMap): Layout {
  const ids = Object.keys(nodes)
  if (ids.length === 0) {
    return { positions: {}, gatePositions: {}, width: 480, height: 200 }
  }

  // ── Step 1: assign levels via memoised depth-first ───────────────────────
  const memo: Record<string, number> = {}

  function depth(id: string, stack = new Set<string>()): number {
    if (memo[id] !== undefined) return memo[id]
    if (stack.has(id)) return 0   // cycle guard
    stack.add(id)
    const deps = (nodes[id]?.deps ?? []).filter((d) => nodes[d])
    const d = deps.length === 0 ? 0 : 1 + Math.max(...deps.map((dep) => depth(dep, stack)))
    memo[id] = d
    return d
  }

  ids.forEach((id) => depth(id))

  // ── Step 2: group by level ────────────────────────────────────────────────
  const byLevel: Record<number, string[]> = {}
  ids.forEach((id) => {
    const l = memo[id]
    if (!byLevel[l]) byLevel[l] = []
    byLevel[l].push(id)
  })

  const maxLevel = Math.max(...ids.map((id) => memo[id]))
  const levels   = Array.from({ length: maxLevel + 1 }, (_, i) => i)

  // ── Step 3: compute canvas width ─────────────────────────────────────────
  const maxRowCount = Math.max(...Object.values(byLevel).map((r) => r.length))
  const svgW = Math.max(520, maxRowCount * (NODE_W + H_GAP) - H_GAP + MARGIN_X * 2)

  // ── Step 4: place nodes ───────────────────────────────────────────────────
  const positions: Record<string, NodeRect> = {}

  levels.forEach((l) => {
    const row   = byLevel[l] ?? []
    const rowW  = row.length * (NODE_W + H_GAP) - H_GAP
    const startX = (svgW - rowW) / 2
    // row 0 sits just below the START diamond
    const y = START_Y + 30 + l * (NODE_H + V_GAP)

    row.forEach((id, i) => {
      positions[id] = {
        x: startX + i * (NODE_W + H_GAP),
        y,
        w: NODE_W,
        h: NODE_H,
      }
    })
  })

  // ── Step 5: gate diamond positions ───────────────────────────────────────
  const gatePositions: Record<string, GatePos> = {}

  ids.forEach((id) => {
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

  // ── Step 6: total height ──────────────────────────────────────────────────
  const svgH =
    Object.values(positions).reduce((acc, p) => Math.max(acc, p.y + p.h), 0) + 56

  return { positions, gatePositions, width: svgW, height: svgH }
}

// ─── Edge builder ─────────────────────────────────────────────────────────────

export const GATE_HALF = GATE_R

export interface BuiltEdge {
  id:  string
  x1:  number
  y1:  number
  x2:  number
  y2:  number
}

export function buildEdges(
  nodes:         NodeMap,
  positions:     Record<string, NodeRect>,
  gatePositions: Record<string, GatePos>,
): BuiltEdge[] {
  const edges: BuiltEdge[] = []

  Object.values(nodes).forEach((n) => {
    const tp = positions[n.id]
    if (!tp) return

    const gp = gatePositions[n.id]
    const hasGate = !!gp

    if (hasGate) {
      // each dep → bottom of gate diamond
      n.deps.forEach((dep) => {
        const sp = positions[dep]
        if (!sp) return
        edges.push({
          id: `${dep}->gate:${n.id}`,
          x1: sp.x + sp.w / 2,
          y1: sp.y + sp.h,
          x2: gp.cx,
          y2: gp.cy + GATE_HALF,
        })
      })
      // top of gate diamond → node top
      edges.push({
        id: `gate:${n.id}->${n.id}`,
        x1: gp.cx,
        y1: gp.cy - GATE_HALF,
        x2: tp.x + tp.w / 2,
        y2: tp.y,
      })
    } else {
      // direct dep → node
      n.deps.forEach((dep) => {
        const sp = positions[dep]
        if (!sp) return
        edges.push({
          id: `${dep}->${n.id}`,
          x1: sp.x + sp.w / 2,
          y1: sp.y + sp.h,
          x2: tp.x + tp.w / 2,
          y2: tp.y,
        })
      })
    }
  })

  return edges
}
