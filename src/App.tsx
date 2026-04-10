import { useMemo, useState, useRef, useEffect, useCallback } from 'react'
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
      {tabs.map(tab => {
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
                onChange={e => setEditValue(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={handleKeyDown}
                onClick={e => e.stopPropagation()}
              />
            ) : (
              <span className={styles.tabLabel}>{tab.name}</span>
            )}
            {tabs.length > 1 && (
              <button
                className={styles.tabClose}
                onClick={e => { e.stopPropagation(); onClose(tab.id) }}
                title="Close tab"
              >
                ×
              </button>
            )}
          </div>
        )
      })}
      <button className={styles.tabAdd} onClick={onAdd} title="New chart">+</button>
    </div>
  )
}

// ─── Template snippets ────────────────────────────────────────────────────────

interface Template {
  label:   string
  type:    string
  snippet: (name: string) => string
}

// Pick a unique name by checking what's already in the source
function uniqueName(base: string, source: string): string {
  if (!source.includes(`${base} `)) return base
  for (let i = 2; i < 99; i++) {
    const candidate = `${base}_${i}`
    if (!source.includes(`${candidate} `)) return candidate
  }
  return `${base}_new`
}

const TEMPLATES: Template[] = [
  {
    label: 'At location',
    type:  'at',
    snippet: name => `at_${name} : condition\n`,
  },
  {
    label: 'Condition',
    type:  'condition',
    snippet: name => `${name} : condition\n`,
  },
  {
    label: 'Action',
    type:  'action',
    snippet: name =>
      `${name} : action {\n  depends_on = [ ]\n}\n`,
  },
  {
    label: 'Goal',
    type:  'goal',
    snippet: name =>
      `${name} : goal {\n  depends_on = [ ]\n  end_state  = positive\n}\n`,
  },
]

// ─── InsertMenu ───────────────────────────────────────────────────────────────

interface InsertMenuProps {
  source:      string
  onInsert:    (snippet: string) => void
}

function InsertMenu({ source, onInsert }: InsertMenuProps) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  function insert(t: Template) {
    const baseName = t.type === 'at' ? 'place' : t.type === 'condition' ? 'condition' : t.type === 'goal' ? 'goal' : 'action'
    const name = uniqueName(baseName, source)
    onInsert('\n' + t.snippet(name))
    setOpen(false)
  }

  return (
    <div className={styles.insertWrap} ref={menuRef}>
      <button
        className={styles.tbtn}
        onClick={() => setOpen(o => !o)}
        title="Insert node template"
      >
        + Insert
      </button>
      {open && (
        <div className={styles.insertMenu}>
          {TEMPLATES.map(t => (
            <button
              key={t.type}
              className={styles.insertItem}
              onClick={() => insert(t)}
            >
              <span className={`${styles.insertDot} ${styles[`dot_${t.type}`]}`} />
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Jump-to-node ─────────────────────────────────────────────────────────────

function jumpToNode(textarea: HTMLTextAreaElement, source: string, nodeId: string) {
  const escaped = nodeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^[ \\t]*${escaped}[ \\t]*:[ \\t]*(action|goal|condition)`, 'm')
  const match = re.exec(source)
  if (!match) return

  const matchStart  = match.index
  const matchEnd    = matchStart + match[0].length
  const lineStart   = source.lastIndexOf('\n', matchStart - 1) + 1
  const linesBefore = source.slice(0, matchStart).split('\n').length - 1
  const lineHeight  = parseFloat(getComputedStyle(textarea).lineHeight) || 20
  const paddingTop  = parseFloat(getComputedStyle(textarea).paddingTop)  || 12

  textarea.focus()
  textarea.setSelectionRange(lineStart, matchEnd)
  textarea.scrollTop = Math.max(0, linesBefore * lineHeight + paddingTop - 80)
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const {
    ready,
    tabs,
    activeId,
    activeTab,
    dragOffsets,
    setSource,
    addTab,
    closeTab,
    renameTab,
    selectTab,
    setDragOffset,
    clearDragOffsets,
  } = usePersistedTabs()

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const { nodes, errors } = useMemo(() => parseDSL(activeTab.source), [activeTab.source])
  const layout             = useMemo(() => computeLayout(nodes), [nodes])
  const nodeCount          = Object.keys(nodes).length

  // ── Tab key support ────────────────────────────────────────────────────────
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return
    e.preventDefault()

    const ta    = e.currentTarget
    const start = ta.selectionStart
    const end   = ta.selectionEnd

    if (start === end) {
      // No selection — insert 2 spaces at cursor
      const before = activeTab.source.slice(0, start)
      const after  = activeTab.source.slice(end)
      const next   = before + '  ' + after
      setSource(next)
      // Restore cursor after React re-render
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2
      })
    } else {
      // Selection spans multiple characters — indent each line by 2 spaces
      const before        = activeTab.source.slice(0, start)
      const selected      = activeTab.source.slice(start, end)
      const after         = activeTab.source.slice(end)
      const indented      = selected.replace(/^/gm, '  ')
      const addedChars    = indented.length - selected.length
      setSource(before + indented + after)
      requestAnimationFrame(() => {
        ta.selectionStart = start
        ta.selectionEnd   = end + addedChars
      })
    }
  }, [activeTab.source, setSource])

  // ── Insert template ────────────────────────────────────────────────────────
  const handleInsert = useCallback((snippet: string) => {
    const ta = textareaRef.current
    if (!ta) {
      setSource(activeTab.source + snippet)
      return
    }
    const cursor  = ta.selectionEnd
    const before  = activeTab.source.slice(0, cursor)
    const after   = activeTab.source.slice(cursor)
    // Ensure there's a blank line before the snippet
    const sep     = before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    const next    = before + sep + snippet + after
    setSource(next)
    const newPos  = before.length + sep.length + snippet.length
    requestAnimationFrame(() => {
      ta.focus()
      ta.selectionStart = ta.selectionEnd = newPos
      ta.scrollTop = ta.scrollHeight
    })
  }, [activeTab.source, setSource])

  // ── Double-click jump ──────────────────────────────────────────────────────
  const handleNodeDoubleClick = useCallback((nodeId: string) => {
    if (!textareaRef.current) return
    jumpToNode(textareaRef.current, activeTab.source, nodeId)
  }, [activeTab.source])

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
          ref={textareaRef}
          key={activeTab.id}
          className={styles.textarea}
          value={activeTab.source}
          onChange={e => setSource(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />
        <div className={styles.editorFooter}>
          <InsertMenu source={activeTab.source} onInsert={handleInsert} />
          <div className={styles.footerSpacer} />
          <button
            className={`${styles.tbtn} ${styles.export}`}
            onClick={() => downloadSVG(nodes, layout, `${activeTab.name}.svg`, dragOffsets)}
            title="Export graph as SVG"
          >
            ↓ Export SVG
          </button>
        </div>
        {errors.length > 0 && (
          <div className={styles.errorBar}>{errors.join(' · ')}</div>
        )}
      </div>

      <div className={styles.graphPane}>
        <GraphView
          nodes={nodes}
          layout={layout}
          dragOffsets={dragOffsets}
          onDragOffset={setDragOffset}
          onResetOffsets={clearDragOffsets}
          onNodeDoubleClick={handleNodeDoubleClick}
        />
        <Legend />
      </div>
    </div>
  )
}
