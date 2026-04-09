// ─── usePersistedTabs ─────────────────────────────────────────────────────────
//
// Wraps the tab + activeId state with IndexedDB persistence:
//   - On first render, loads from IDB (async). Until loaded, returns
//     `ready: false` so App can show a lightweight "restoring…" state.
//   - Every time tabs or activeId changes, debounces a write to IDB
//     (300 ms) so we don't hammer the DB on every keystroke.
//   - Exposes the same mutation surface that App.tsx already uses, so
//     the call-site diff is minimal.

import { useState, useEffect, useRef, useCallback } from 'react'
import { loadState, saveState } from './db'
import { EXAMPLE_FOREST, EXAMPLE_MANSION } from './constants'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Tab {
  id:     string
  name:   string
  source: string
}

// Monotonic counter used for new-tab IDs.  Starts at 3 to avoid colliding with
// the two seed tabs (id "1" and "2") that are written to IDB on first launch.
let _nextId = 3
function makeId() { return String(_nextId++) }

const SEED_TABS: Tab[] = [
  { id: '1', name: 'Mansion', source: EXAMPLE_MANSION },
  { id: '2', name: 'Forest',  source: EXAMPLE_FOREST  },
]

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UsePersistedTabsReturn {
  /** False while the initial IDB read is in flight — render a loading state. */
  ready:     boolean
  tabs:      Tab[]
  activeId:  string
  activeTab: Tab
  setSource: (source: string) => void
  addTab:    () => void
  closeTab:  (id: string) => void
  renameTab: (id: string, name: string) => void
  selectTab: (id: string) => void
}

export function usePersistedTabs(): UsePersistedTabsReturn {
  const [ready,    setReady]    = useState(false)
  const [tabs,     setTabsRaw]  = useState<Tab[]>(SEED_TABS)
  const [activeId, setActiveIdRaw] = useState<string>(SEED_TABS[0].id)

  // ── Debounced save ──────────────────────────────────────────────────────────
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function scheduleSave(nextTabs: Tab[], nextActiveId: string) {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void saveState({ tabs: nextTabs, activeId: nextActiveId })
    }, 300)
  }

  // Wrap raw setters so every mutation also schedules a save
  const setTabs = useCallback((updater: Tab[] | ((prev: Tab[]) => Tab[])) => {
    setTabsRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      // activeId is read from state asynchronously here, so we schedule using a
      // ref snapshot instead (see activeIdRef below)
      return next
    })
  }, [])

  // Keep a ref so scheduleSave can read the latest activeId synchronously
  const activeIdRef = useRef(activeId)
  useEffect(() => { activeIdRef.current = activeId }, [activeId])

  const setActiveId = useCallback((id: string) => {
    setActiveIdRaw(id)
    activeIdRef.current = id
  }, [])

  // After every tabs/activeId change, schedule a save
  useEffect(() => {
    if (!ready) return  // don't save the seed state before we've loaded
    scheduleSave(tabs, activeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs, activeId, ready])

  // ── Load from IDB on mount ──────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    loadState().then((saved) => {
      if (cancelled) return
      if (saved && saved.tabs.length > 0) {
        // Advance the ID counter past whatever IDs are stored
        saved.tabs.forEach((t) => {
          const n = parseInt(t.id, 10)
          if (!isNaN(n) && n >= _nextId) _nextId = n + 1
        })
        setTabsRaw(saved.tabs)
        setActiveIdRaw(saved.activeId)
        activeIdRef.current = saved.activeId
      }
      setReady(true)
    })
    return () => { cancelled = true }
  }, [])

  // ── Derived ─────────────────────────────────────────────────────────────────
  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0]

  // ── Mutations ────────────────────────────────────────────────────────────────

  const setSource = useCallback((source: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === activeIdRef.current ? { ...t, source } : t))
    )
  }, [setTabs])

  const addTab = useCallback(() => {
    const id   = makeId()
    const tab: Tab = { id, name: 'Untitled', source: '// New puzzle chart\n' }
    setTabs((prev) => [...prev, tab])
    setActiveId(id)
  }, [setTabs, setActiveId])

  const closeTab = useCallback((id: string) => {
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== id)
      if (activeIdRef.current === id) {
        const fallback = next[next.length - 1]?.id ?? ''
        setActiveId(fallback)
      }
      return next
    })
  }, [setTabs, setActiveId])

  const renameTab = useCallback((id: string, name: string) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, name } : t)))
  }, [setTabs])

  const selectTab = useCallback((id: string) => {
    setActiveId(id)
  }, [setActiveId])

  return {
    ready,
    tabs,
    activeId,
    activeTab,
    setSource,
    addTab,
    closeTab,
    renameTab,
    selectTab,
  }
}
