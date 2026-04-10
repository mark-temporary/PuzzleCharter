import type { NodeType } from './types'

// ─── Node colour palette ─────────────────────────────────────────────────────

export const NODE_COLORS: Record<NodeType, { fill: string; stroke: string; text: string }> = {
  action:    { fill: '#3b82f6', stroke: '#2563eb', text: '#ffffff' },
  at:        { fill: '#22c55e', stroke: '#16a34a', text: '#ffffff' },
  condition: { fill: '#8b5cf6', stroke: '#7c3aed', text: '#ffffff' },
  goal:      { fill: '#9f1239', stroke: '#881337', text: '#ffffff' },
}

// ─── Example sources ─────────────────────────────────────────────────────────

export const EXAMPLE_FOREST = `// Cave of Magic (Puzzlon quick-start)
at_forest       : condition
at_outside_cave : condition

examine_trees : action {
  depends_on = [ at_forest ]
}

pick_apple : action {
  depends_on = [ examine_trees ]
}

talk_troll : action {
  depends_on = [ at_outside_cave ]
}

give_apple : action {
  depends_on      = [ pick_apple, talk_troll ]
  logic_gate_type = and
}

troll_is_asleep : condition {
  depends_on = [ give_apple ]
}

at_cave_of_magic : condition {
  depends_on = [ troll_is_asleep ]
}

find_treasure : goal {
  depends_on = [ at_cave_of_magic ]
  end_state  = positive
}
`
