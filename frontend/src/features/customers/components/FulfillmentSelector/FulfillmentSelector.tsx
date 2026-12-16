import type { FulfillmentType } from '../../../orders/types/order.types'
import styles from './FulfillmentSelector.module.css'

type Props = {
  value: FulfillmentType
  onChange: (value: FulfillmentType) => void
}

const FULFILLMENT_OPTIONS: readonly { value: FulfillmentType; label: string }[] = [
  { value: 'PICKUP', label: 'Retiro' },
  { value: 'DELIVERY', label: 'Delivery' },
]

// Solo muestra las opciones y avisa cuál se tocó: la modalidad elegida la guarda quien lo usa.
export default function FulfillmentSelector({ value, onChange }: Props) {
  return (
    <div className={styles.selector} role="group" aria-label="Modalidad de entrega">
      {FULFILLMENT_OPTIONS.map((option) => {
        const isSelected = option.value === value

        return (
          <button
            key={option.value}
            type="button"
            className={isSelected ? `${styles.option} ${styles.selected}` : styles.option}
            aria-pressed={isSelected}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
