import { useMemo, useState, useRef, useEffect } from 'react'
import GraphView from './GraphView'
import Legend from './Legend'
import { parseDSL } from './parser'
import { computeLayout } from './layout'
import { downloadSVG } from './export'
import { usePersistedTabs } from './usePersistedTabs'
import type { Tab } from './usePersistedTabs'
import styles from './App.module.css'

// ─── TabBar ───────────────────────────────────────────────────────────────────

interface TabBarProps {
  tabs:     Tab[]
  activeId: string
  onSelect: (id: string) => void
  onRename: (id: string, name: string) => void
  onAdd:    () => void
  onClose:  (id: string) => void
}

function TabBar({ tabs, activeId, onSelect, onRename, onAdd, onClose }: TabBarProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingId) inputRef.current?.select()
  }, [editingId])

  function startEdit(tab: Tab) {
    setEditingId(tab.id)
    setEditValue(tab.name)
  }

  function commitEdit() {
    if (editingId) {
      onRename(editingId, editValue.trim() || 'Untitled')
      setEditingId(null)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter')  { e.preventDefault(); commitEdit() }
    if (e.key === 'Escape') { setEditingId(null) }
  }

  return (
    <div className={styles.tabBar}>
      {tabs.map((tab) => {
        const active = tab.id === activeId
        return (
          <div
            key={tab.id}
            className={`${styles.tab} ${active ? styles.tabActive : ''}`}
            onClick={() => onSelect(tab.id)}
            onDoubleClick={() => startEdit(tab)}
            title="Double-click to rename"
          >
            {editingId === tab.id ? (
              <input
                ref={inputRef}
                className={styles.tabInput}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={handleKeyDown}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className={styles.tabLabel}>{tab.name}</span>
            )}
            {tabs.length > 1 && (
              <button
                className={styles.tabClose}
                onClick={(e) => { e.stopPropagation(); onClose(tab.id) }}
                title="Close tab"
              >
                ×
              </button>
            )}
          </div>
        )
      })}
      <button className={styles.tabAdd} onClick={onAdd} title="New chart">
        +
      </button>
    </div>
  )
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const {
    ready,
    tabs,
    activeId,
    activeTab,
    setSource,
    addTab,
    closeTab,
    renameTab,
    selectTab,
  } = usePersistedTabs()

  const { nodes, errors } = useMemo(() => parseDSL(activeTab.source), [activeTab.source])
  const layout             = useMemo(() => computeLayout(nodes), [nodes])
  const nodeCount          = Object.keys(nodes).length

  // ── Loading screen (IDB read in flight) ──────────────────────────────────
  if (!ready) {
    return (
      <div className={styles.loading}>
        <span className={styles.loadingDot} />
        <span className={styles.loadingDot} />
        <span className={styles.loadingDot} />
      </div>
    )
  }

  return (
    <div className={styles.app}>
      {/* ── Left: editor ──────────────────────────────────────────────────── */}
      <div className={styles.editorPane}>

        <TabBar
          tabs={tabs}
          activeId={activeId}
          onSelect={selectTab}
          onRename={renameTab}
          onAdd={addTab}
          onClose={closeTab}
        />

        <div className={styles.editorHeader}>
          <span className={styles.editorTitle}>Puzzle DSL</span>
          <span className={styles.nodeCount}>
            {nodeCount} node{nodeCount !== 1 ? 's' : ''}
          </span>
        </div>

        <textarea
          key={activeTab.id}
          className={styles.textarea}
          value={activeTab.source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />

        <div className={styles.editorFooter}>
          <button
            className={`${styles.tbtn} ${styles.export}`}
            onClick={() => downloadSVG(nodes, layout, `${activeTab.name}.svg`)}
            title="Export graph as SVG"
          >
            ↓ Export SVG
          </button>
        </div>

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
