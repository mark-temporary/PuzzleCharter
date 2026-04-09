import { NODE_COLORS } from './constants'
import type { NodeType } from './types'
import styles from './Legend.module.css'

const NODE_ENTRIES: [NodeType, string, boolean][] = [
  ['action',    'Action',      false],
  ['at',        'At location', true ],
  ['condition', 'Condition',   false],
  ['goal',      'Goal',        false],
]

export default function Legend() {
  return (
    <div className={styles.legend}>
      {NODE_ENTRIES.map(([type, label, pill]) => (
        <div key={type} className={styles.item}>
          <span
            className={styles.swatch}
            style={{
              background:   NODE_COLORS[type].fill,
              borderRadius: pill ? 8 : 3,
            }}
          />
          {label}
        </div>
      ))}
      <div className={styles.item}>
        <span className={styles.diamond} style={{ background: '#374151' }} />
        And gate
      </div>
      <div className={styles.item}>
        <span className={styles.diamond} style={{ background: '#6b7280' }} />
        Or gate
      </div>
    </div>
  )
}
