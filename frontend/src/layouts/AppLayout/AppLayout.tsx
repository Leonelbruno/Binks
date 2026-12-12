import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import type { OrderStatus } from '../../features/orders/types/order-status.types'
import { navItems } from './navItems'
import styles from './AppLayout.module.css'

function AppLayout() {
  const [selectedOrderStatus, setSelectedOrderStatus] = useState<OrderStatus>('IN_PROGRESS')

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <span className={styles.brand}>Binks</span>

        <nav className={styles.nav} aria-label="Principal">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                isActive ? `${styles.link} ${styles.linkActive}` : styles.link
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className={styles.content}>
        <Outlet context={{ selectedOrderStatus, setSelectedOrderStatus }} />
      </main>
    </div>
  )
}

export default AppLayout
