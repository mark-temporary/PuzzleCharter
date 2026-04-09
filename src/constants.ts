import type { NodeType } from './types'

// ─── Node colour palette ─────────────────────────────────────────────────────

export const NODE_COLORS: Record<NodeType, { fill: string; stroke: string; text: string }> = {
  action:    { fill: '#3b82f6', stroke: '#2563eb', text: '#ffffff' },
  at:        { fill: '#22c55e', stroke: '#16a34a', text: '#ffffff' },
  condition: { fill: '#8b5cf6', stroke: '#7c3aed', text: '#ffffff' },
  goal:      { fill: '#9f1239', stroke: '#881337', text: '#ffffff' },
}

// ─── Example sources ─────────────────────────────────────────────────────────

export const EXAMPLE_FOREST = `// Simple forest puzzle (Puzzlon quick-start)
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

at_cave_of_magic : condition

find_treasure : goal {
  depends_on = [ give_apple, at_cave_of_magic ]
  end_state  = positive
}
`

export const EXAMPLE_MANSION = `// Part One — gain access to the mansion
// Based on the Puzzlon example graph

at_quarry       : condition
at_tavern       : condition
at_foot_of_tree : condition

burn_bushes : action {
  depends_on = [ create_torch ]
}

calm_dog : action {
  depends_on      = [ learn_dogs_name, get_steak ]
  logic_gate_type = or
}

climb_tree : action {
  depends_on = [ at_foot_of_tree ]
}

climb_wall : action {
  depends_on = [ shirt_tears_and_makes_cloth ]
}

create_torch : action {
  depends_on      = [ shirt_tears_and_makes_cloth, light_furnace, get_branch, get_paraffin ]
  logic_gate_type = and
}

end_of_part_one : goal {
  depends_on = [ gain_access_to_mansion ]
  end_state  = positive
}

gain_access_to_mansion : goal {
  depends_on = [ smash_lock_on_gate, calm_dog ]
}

get_beer_mat : action {
  depends_on = [ talk_to_man, at_tavern ]
}

get_branch : action {
  depends_on = [ climb_tree ]
}

get_emblem : action {
  depends_on = [ talk_to_man ]
}

get_flint : action {
  depends_on = [ at_quarry ]
}

get_flour : action {
  depends_on = [ visit_shack_in_woods ]
}

get_hammer : action {
  depends_on      = [ get_stamp, get_sawdust ]
  logic_gate_type = or
}

get_iron_filings : action {
  depends_on = [ negotiate_maze ]
}

get_paintbrush : action {
  depends_on = [ negotiate_maze ]
}

get_paraffin : action {
  depends_on = [ climb_wall ]
}

get_small_pouch : action {
  depends_on = [ talk_to_man ]
}

get_stamp : action {
  depends_on = [ talk_to_lord_edwin ]
}

get_sawdust : action {
  depends_on = [ visit_shack_in_woods ]
}

get_steak : action {
  depends_on = [ visit_shack_in_woods ]
}

get_water : action {
  depends_on = [ negotiate_maze ]
}

learn_dogs_name : action {
  depends_on = [ talk_to_lord_edwin ]
}

light_furnace : action {
  depends_on = [ get_flint ]
}

make_glue : action {
  depends_on = [ get_iron_filings, get_paintbrush, get_water ]
}

make_sandpaper : action {
  depends_on = [ make_glue, get_sawdust ]
}

negotiate_maze : action {
  depends_on = [ get_beer_mat ]
}

sand_hammer_handle : action {
  depends_on = [ make_sandpaper, get_hammer ]
}

shirt_tears_and_makes_cloth : action {
  depends_on      = [ climb_wall ]
  logic_gate_type = or
}

smash_lock_on_gate : action {
  depends_on = [ sand_hammer_handle ]
}

solve_riddles : action {
  depends_on = [ get_emblem, get_flour, get_small_pouch, get_paintbrush ]
}

talk_to_lord_edwin : action {
  depends_on = [ solve_riddles ]
}

talk_to_man : action {
  depends_on = [ at_tavern ]
}

visit_shack_in_woods : action {
  depends_on = [ negotiate_maze ]
}
`
