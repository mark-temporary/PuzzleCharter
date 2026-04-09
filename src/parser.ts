import type { NodeMap, PuzzleNode, GateType, NodeType } from './types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toLabel(id: string): string {
  return id
    .replace(/^at_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function inferType(id: string, declared: NodeType): NodeType {
  if (id.startsWith('at_')) return 'at'
  return declared
}

// ─── Parser ──────────────────────────────────────────────────────────────────

export interface ParseResult {
  nodes:  NodeMap
  errors: string[]
}

/**
 * Parses a Puzzlon DSL source string into a map of PuzzleNodes.
 *
 * Supported syntax:
 *
 *   // comment
 *
 *   // Inline (no body):
 *   node_name : action
 *   at_place   : condition
 *
 *   // Block (with body):
 *   node_name : action {
 *     depends_on      = [ dep1, dep2 ]
 *     logic_gate_type = or         // or | and
 *   }
 *
 *   node_name : goal {
 *     depends_on = [ dep1 ]
 *     end_state  = positive        // positive | negative
 *   }
 */
export function parseDSL(src: string): ParseResult {
  const nodes: NodeMap = {}
  const errors: string[] = []
  const seen = new Set<string>()

  // Strip single-line comments, then join for multi-line regex matching
  const stripped = src
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n')

  // ── Block declarations ────────────────────────────────────────────────────
  const blockRe =
    /([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(action|goal|condition)\s*\{([^}]*)\}/g

  let m: RegExpExecArray | null
  while ((m = blockRe.exec(stripped)) !== null) {
    const [, rawName, rawType, body] = m
    if (seen.has(rawName)) {
      errors.push(`Duplicate declaration: "${rawName}"`)
      continue
    }
    seen.add(rawName)

    const type = inferType(rawName, rawType as NodeType)

    // depends_on = [ a, b, c ]
    const depMatch = body.match(/depends_on\s*=\s*\[([^\]]*)\]/)
    const deps: string[] = depMatch
      ? depMatch[1].split(',').map((d) => d.trim()).filter(Boolean)
      : []

    // logic_gate_type = or | and
    const gateMatch = body.match(/logic_gate_type\s*=\s*(\w+)/)
    const gate = (gateMatch?.[1]?.toLowerCase() ?? 'none') as GateType

    // end_state = positive | negative  (goals only)
    const endStateMatch = body.match(/end_state\s*=\s*(\w+)/)
    const endState = endStateMatch
      ? (endStateMatch[1] as PuzzleNode['endState'])
      : undefined

    nodes[rawName] = { id: rawName, type, label: toLabel(rawName), deps, gate, endState }
  }

  // ── Inline declarations (no body) ────────────────────────────────────────
  // Must run after blockRe so we don't double-match block heads
  const inlineRe =
    /([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(action|goal|condition)(?!\s*\{)/g

  while ((m = inlineRe.exec(stripped)) !== null) {
    const [, rawName, rawType] = m
    if (seen.has(rawName)) continue
    seen.add(rawName)

    const type = inferType(rawName, rawType as NodeType)
    nodes[rawName] = { id: rawName, type, label: toLabel(rawName), deps: [], gate: 'none' }
  }

  // ── Auto-create any referenced-but-undeclared nodes ───────────────────────
  Object.values(nodes).forEach((n) => {
    n.deps.forEach((dep) => {
      if (!nodes[dep]) {
        const type: NodeType = dep.startsWith('at_') ? 'at' : 'action'
        nodes[dep] = { id: dep, type, label: toLabel(dep), deps: [], gate: 'none' }
      }
    })
  })

  return { nodes, errors }
}
