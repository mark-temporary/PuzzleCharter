// ─── IndexedDB persistence ────────────────────────────────────────────────────
//
// Schema (single object store):
//
//   DB name : "puzzlon"
//   version : 1
//   store   : "state"   (keyPath: "key")
//
// We store exactly two records:
//   { key: "tabs",     value: Tab[]   }
//   { key: "activeId", value: string  }
//
// The module exposes three functions:
//   openDB()       → Promise<IDBDatabase>   (opens/upgrades once, then caches)
//   loadState()    → Promise<PersistedState | null>
//   saveState(...) → Promise<void>          (fire-and-forget safe)

export interface PersistedTab {
  id:     string
  name:   string
  source: string
}

export interface PersistedState {
  tabs:     PersistedTab[]
  activeId: string
}

// ─── DB singleton ─────────────────────────────────────────────────────────────

const DB_NAME    = 'puzzlon'
const DB_VERSION = 1
const STORE      = 'state'

let _db: IDBDatabase | null = null

export function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db)

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)

    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' })
      }
    }

    req.onsuccess = (e) => {
      _db = (e.target as IDBOpenDBRequest).result
      // Re-open cleanly if the browser closes the connection (e.g. tab eviction)
      _db.onclose = () => { _db = null }
      resolve(_db)
    }

    req.onerror = () => reject(req.error)
  })
}

// ─── Read ─────────────────────────────────────────────────────────────────────

export async function loadState(): Promise<PersistedState | null> {
  try {
    const db   = await openDB()
    const tx   = db.transaction(STORE, 'readonly')
    const store = tx.objectStore(STORE)

    const [tabsRec, activeIdRec] = await Promise.all([
      idbGet<{ key: string; value: PersistedTab[] }>(store, 'tabs'),
      idbGet<{ key: string; value: string }>(store, 'activeId'),
    ])

    if (!tabsRec || !activeIdRec) return null

    return {
      tabs:     tabsRec.value,
      activeId: activeIdRec.value,
    }
  } catch {
    // Silently fall back to defaults if IDB is unavailable (private browsing
    // in some browsers, storage quota exceeded, etc.)
    return null
  }
}

// ─── Write ────────────────────────────────────────────────────────────────────

export async function saveState(state: PersistedState): Promise<void> {
  try {
    const db    = await openDB()
    const tx    = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)

    store.put({ key: 'tabs',     value: state.tabs     })
    store.put({ key: 'activeId', value: state.activeId })

    await idbDone(tx)
  } catch {
    // Non-fatal: the app still works, it just won't persist this write.
  }
}

// ─── Tiny IDB promise helpers ─────────────────────────────────────────────────

function idbGet<T>(store: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const req = store.get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror   = () => reject(req.error)
  })
}

function idbDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror    = () => reject(tx.error)
    tx.onabort    = () => reject(new Error('IDB transaction aborted'))
  })
}
