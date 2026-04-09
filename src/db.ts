// ─── IndexedDB persistence ────────────────────────────────────────────────────
//
// DB name : "puzzlon"  |  version : 1  |  store : "state"  (keyPath: "key")
//
// Records:
//   { key: "tabs",        value: PersistedTab[]             }
//   { key: "activeId",    value: string                     }
//   { key: "dragOffsets", value: Record<tabId, DragOffsets> }

import type { DragOffsets } from './types'

export interface PersistedTab {
  id:     string
  name:   string
  source: string
}

export interface PersistedState {
  tabs:        PersistedTab[]
  activeId:    string
  dragOffsets: Record<string, DragOffsets>  // keyed by tab id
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
      _db.onclose = () => { _db = null }
      resolve(_db)
    }
    req.onerror = () => reject(req.error)
  })
}

// ─── Read ─────────────────────────────────────────────────────────────────────

export async function loadState(): Promise<PersistedState | null> {
  try {
    const db    = await openDB()
    const tx    = db.transaction(STORE, 'readonly')
    const store = tx.objectStore(STORE)
    const [tabsRec, activeIdRec, dragRec] = await Promise.all([
      idbGet<{ key: string; value: PersistedTab[] }>(store, 'tabs'),
      idbGet<{ key: string; value: string }>(store, 'activeId'),
      idbGet<{ key: string; value: Record<string, DragOffsets> }>(store, 'dragOffsets'),
    ])
    if (!tabsRec || !activeIdRec) return null
    return {
      tabs:        tabsRec.value,
      activeId:    activeIdRec.value,
      dragOffsets: dragRec?.value ?? {},
    }
  } catch {
    return null
  }
}

// ─── Write ────────────────────────────────────────────────────────────────────

export async function saveState(state: PersistedState): Promise<void> {
  try {
    const db    = await openDB()
    const tx    = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.put({ key: 'tabs',        value: state.tabs        })
    store.put({ key: 'activeId',    value: state.activeId    })
    store.put({ key: 'dragOffsets', value: state.dragOffsets })
    await idbDone(tx)
  } catch {
    // Non-fatal
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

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
