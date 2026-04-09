import { useState, useEffect, useRef, useCallback } from 'react'
import { loadState, saveState } from './db'
import { EXAMPLE_FOREST, EXAMPLE_MANSION, EXAMPLE_CLOAK_OF_DARKNESS } from './constants'
import type { DragOffsets } from './types'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Tab {
  id:     string
  name:   string
  source: string
}

let _nextId = 4
function makeId() { return String(_nextId++) }

const SEED_TABS: Tab[] = [
  { id: '1', name: 'Mansion',          source: EXAMPLE_MANSION           },
  { id: '2', name: 'Forest',           source: EXAMPLE_FOREST            },
  { id: '3', name: 'Cloak of Darkness', source: EXAMPLE_CLOAK_OF_DARKNESS },
]

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UsePersistedTabsReturn {
  ready:          boolean
  tabs:           Tab[]
  activeId:       string
  activeTab:      Tab
  dragOffsets:    DragOffsets            // offsets for the active tab
  allDragOffsets: Record<string, DragOffsets>
  setSource:      (source: string) => void
  addTab:         () => void
  closeTab:       (id: string) => void
  renameTab:      (id: string, name: string) => void
  selectTab:      (id: string) => void
  setDragOffset:  (nodeId: string, dx: number, dy: number) => void
  clearDragOffsets: () => void
}

export function usePersistedTabs(): UsePersistedTabsReturn {
  const [ready,       setReady]       = useState(false)
  const [tabs,        setTabsRaw]     = useState<Tab[]>(SEED_TABS)
  const [activeId,    setActiveIdRaw] = useState<string>(SEED_TABS[0].id)
  const [allDragOffsets, setAllDragOffsets] = useState<Record<string, DragOffsets>>({})

  // ── Refs for sync access inside callbacks ───────────────────────────────────
  const activeIdRef       = useRef(activeId)
  const tabsRef           = useRef(tabs)
  const allDragOffsetsRef = useRef(allDragOffsets)

  useEffect(() => { activeIdRef.current = activeId },             [activeId])
  useEffect(() => { tabsRef.current = tabs },                     [tabs])
  useEffect(() => { allDragOffsetsRef.current = allDragOffsets }, [allDragOffsets])

  // ── Debounced save ──────────────────────────────────────────────────────────
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function scheduleSave() {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void saveState({
        tabs:        tabsRef.current,
        activeId:    activeIdRef.current,
        dragOffsets: allDragOffsetsRef.current,
      })
    }, 300)
  }

  const setTabs = useCallback((updater: Tab[] | ((prev: Tab[]) => Tab[])) => {
    setTabsRaw(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      return next
    })
  }, [])

  const setActiveId = useCallback((id: string) => {
    setActiveIdRaw(id)
    activeIdRef.current = id
  }, [])

  // ── Trigger save on any state change ───────────────────────────────────────
  useEffect(() => {
    if (!ready) return
    scheduleSave()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs, activeId, allDragOffsets, ready])

  // ── Load from IDB on mount ──────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    loadState().then(saved => {
      if (cancelled) return
      if (saved && saved.tabs.length > 0) {
        saved.tabs.forEach(t => {
          const n = parseInt(t.id, 10)
          if (!isNaN(n) && n >= _nextId) _nextId = n + 1
        })
        setTabsRaw(saved.tabs)
        setActiveIdRaw(saved.activeId)
        activeIdRef.current = saved.activeId
        setAllDragOffsets(saved.dragOffsets ?? {})
        allDragOffsetsRef.current = saved.dragOffsets ?? {}
      }
      setReady(true)
    })
    return () => { cancelled = true }
  }, [])

  // ── Derived ──────────────────────────────────────────────────────────────────
  const activeTab   = tabs.find(t => t.id === activeId) ?? tabs[0]
  const dragOffsets = allDragOffsets[activeId] ?? {}

  // ── Mutations ────────────────────────────────────────────────────────────────

  const setSource = useCallback((source: string) => {
    setTabs(prev =>
      prev.map(t => t.id === activeIdRef.current ? { ...t, source } : t)
    )
  }, [setTabs])

  const addTab = useCallback(() => {
    const id  = makeId()
    const tab: Tab = { id, name: 'Untitled', source: '// New puzzle chart\n' }
    setTabs(prev => [...prev, tab])
    setActiveId(id)
  }, [setTabs, setActiveId])

  const closeTab = useCallback((id: string) => {
    setTabs(prev => {
      const next = prev.filter(t => t.id !== id)
      if (activeIdRef.current === id) {
        setActiveId(next[next.length - 1]?.id ?? '')
      }
      return next
    })
    // Clean up drag offsets for closed tab
    setAllDragOffsets(prev => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [setTabs, setActiveId])

  const renameTab = useCallback((id: string, name: string) => {
    setTabs(prev => prev.map(t => t.id === id ? { ...t, name } : t))
  }, [setTabs])

  const selectTab = useCallback((id: string) => {
    setActiveId(id)
  }, [setActiveId])

  const setDragOffset = useCallback((nodeId: string, dx: number, dy: number) => {
    const tabId = activeIdRef.current
    setAllDragOffsets(prev => ({
      ...prev,
      [tabId]: { ...(prev[tabId] ?? {}), [nodeId]: { dx, dy } },
    }))
  }, [])

  const clearDragOffsets = useCallback(() => {
    const tabId = activeIdRef.current
    setAllDragOffsets(prev => {
      const next = { ...prev }
      delete next[tabId]
      return next
    })
  }, [])

  return {
    ready,
    tabs,
    activeId,
    activeTab,
    dragOffsets,
    allDragOffsets,
    setSource,
    addTab,
    closeTab,
    renameTab,
    selectTab,
    setDragOffset,
    clearDragOffsets,
  }
}
