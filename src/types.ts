// ─── Node types ──────────────────────────────────────────────────────────────

export type NodeType = 'action' | 'at' | 'condition' | 'goal'
export type GateType = 'and' | 'or' | 'none'

export interface PuzzleNode {
  id:    string
  type:  NodeType
  label: string
  deps:  string[]
  /** 'none' = direct edges (single dep or no gate), 'and' | 'or' = show gate diamond */
  gate:  GateType
  /** only on goal nodes */
  endState?: 'positive' | 'negative'
}

export type NodeMap = Record<string, PuzzleNode>

// ─── Layout types ────────────────────────────────────────────────────────────

export interface NodeRect {
  x: number
  y: number
  w: number
  h: number
}

export interface GatePos {
  cx:   number
  cy:   number
  type: 'and' | 'or'
}

export interface Layout {
  positions:     Record<string, NodeRect>
  gatePositions: Record<string, GatePos>
  width:         number
  height:        number
}

// ─── Edge types ──────────────────────────────────────────────────────────────

export interface Edge {
  id:       string
  x1:       number
  y1:       number
  x2:       number
  y2:       number
}
