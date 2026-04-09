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

export const EXAMPLE_CLOAK_OF_DARKNESS = `// ─── Cloak of Darkness ────────────────────────────────────────────────────────
// Puzzle dependency chart for the classic IF specification.
// Three rooms: Foyer, Cloakroom, Bar.
// Two outcomes: win (cloak deposited before reading message) or
//               lose (sawdust disturbed in the dark).

// ── Locations ─────────────────────────────────────────────────────────────────

at_foyer      : condition
at_cloakroom  : condition
at_bar        : condition

// ── Starting inventory ────────────────────────────────────────────────────────
// The player begins wearing the cloak; examining it is optional flavour.

examine_cloak : action {
  depends_on = [ at_foyer ]
}

// ── Getting to the Cloakroom ──────────────────────────────────────────────────

go_west_to_cloakroom : action {
  depends_on = [ at_foyer ]
}

// ── Depositing the cloak (hook is better, floor is acceptable — OR gate) ──────

hang_cloak_on_hook : action {
  depends_on = [ go_west_to_cloakroom ]
}

drop_cloak_on_floor : action {
  depends_on = [ go_west_to_cloakroom ]
}

cloak_deposited : action {
  depends_on      = [ hang_cloak_on_hook, drop_cloak_on_floor ]
  logic_gate_type = or
}

// ── Bar lit (only once cloak is out of the way) ───────────────────────────────

bar_is_lit : condition

return_to_foyer : action {
  depends_on = [ cloak_deposited ]
}

go_south_to_bar_lit : action {
  depends_on = [ return_to_foyer, bar_is_lit ]
}

// ── WIN path ──────────────────────────────────────────────────────────────────
// Player deposits cloak, returns through foyer, enters lit bar, reads message.

read_message_win : action {
  depends_on = [ go_south_to_bar_lit ]
}

win_game : goal {
  depends_on = [ read_message_win ]
  end_state  = positive
}

// ── LOSE path ─────────────────────────────────────────────────────────────────
// Player enters dark bar while still wearing the cloak and disturbs the sawdust.

go_south_to_bar_dark : action {
  depends_on = [ at_foyer ]
}

disturb_sawdust_in_dark : action {
  depends_on = [ go_south_to_bar_dark ]
}

read_message_lose : action {
  depends_on = [ disturb_sawdust_in_dark, cloak_deposited ]
}

lose_game : goal {
  depends_on = [ read_message_lose ]
  end_state  = negative
}
`
