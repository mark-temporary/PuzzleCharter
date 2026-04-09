import { useMemo, useState } from 'react'
import GraphView from './GraphView'
import Legend from './Legend'
import { parseDSL } from './parser'
import { computeLayout } from './layout'
import { downloadSVG } from './export'
import { EXAMPLE_FOREST, EXAMPLE_MANSION } from './constants'
import styles from './App.module.css'

export default function App() {
  const [source, setSource] = useState(EXAMPLE_MANSION)

  const { nodes, errors } = useMemo(() => parseDSL(source), [source])
  const layout             = useMemo(() => computeLayout(nodes), [nodes])
  const nodeCount          = Object.keys(nodes).length

  return (
    <div className={styles.app}>
      {/* ── Left: editor ──────────────────────────────────────────────────── */}
      <div className={styles.editorPane}>
        <div className={styles.editorHeader}>
          <span className={styles.editorTitle}>Puzzle DSL</span>
          <span className={styles.nodeCount}>{nodeCount} node{nodeCount !== 1 ? 's' : ''}</span>
        </div>

        <div className={styles.toolbar}>
          <button
            className={styles.tbtn}
            onClick={() => setSource(EXAMPLE_FOREST)}
            title="Load the simple forest puzzle"
          >
            Forest
          </button>
          <button
            className={styles.tbtn}
            onClick={() => setSource(EXAMPLE_MANSION)}
            title="Load the full mansion puzzle"
          >
            Mansion
          </button>
          <div className={styles.spacer} />
          <button
            className={`${styles.tbtn} ${styles.export}`}
            onClick={() => downloadSVG(nodes, layout)}
            title="Export graph as SVG"
          >
            ↓ Export SVG
          </button>
        </div>

        <textarea
          className={styles.textarea}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />

        {errors.length > 0 && (
          <div className={styles.errorBar}>
            {errors.join(' · ')}
          </div>
        )}
      </div>

      {/* ── Right: graph ──────────────────────────────────────────────────── */}
      <div className={styles.graphPane}>
        <GraphView nodes={nodes} layout={layout} />
        <Legend />
      </div>
    </div>
  )
}
