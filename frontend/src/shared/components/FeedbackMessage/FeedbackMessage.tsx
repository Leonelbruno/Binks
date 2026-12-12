import type { ReactNode } from 'react'
import styles from './FeedbackMessage.module.css'

type Props = {
  children: ReactNode
  error?: boolean
  onRetry?: () => void
  className?: string
  ariaLive?: 'polite'
}

export default function FeedbackMessage({ children, error = false, onRetry, className, ariaLive }: Props) {
  const classNames = [styles.feedback, className].filter(Boolean).join(' ')

  return (
    <div className={classNames} role={error ? 'alert' : 'status'} aria-live={ariaLive}>
      <p>{children}</p>
      {onRetry && <button type="button" onClick={onRetry}>Reintentar</button>}
    </div>
  )
}
