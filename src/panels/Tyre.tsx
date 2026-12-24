import type { Compound } from '../data/types.ts'
import { COMPOUND_COLOUR, COMPOUND_LETTER, COMPOUND_NAME } from '../engine/format.ts'
import styles from './Tyre.module.css'

/** A tyre compound as a coloured ring with its letter, so it reads without colour too. */
export function Tyre({ compound }: { compound: Compound }) {
  return (
    <span
      className={styles.tyre}
      style={{ borderColor: COMPOUND_COLOUR[compound] }}
      role="img"
      aria-label={COMPOUND_NAME[compound]}
      title={COMPOUND_NAME[compound]}
    >
      {COMPOUND_LETTER[compound]}
    </span>
  )
}
