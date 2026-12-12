import type { ReactNode } from 'react'
import styles from './OrdersFeedback.module.css'

type Props = {
  children: ReactNode
  error?: boolean
  onRetry?: () => void
}

export default function OrdersFeedback({ children, error = false, onRetry }: Props) {
  return (
    <div className={styles.feedback} role={error ? 'alert' : 'status'} aria-live="polite">
      <p>{children}</p>
      {onRetry && <button type="button" onClick={onRetry}>Reintentar</button>}
    </div>
  )
}
