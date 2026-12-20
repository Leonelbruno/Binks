import { useEffect } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
import type { BlockerFunction } from 'react-router-dom'

export function orderNavigationBlocker(isLocked: () => boolean): BlockerFunction {
  return ({ currentLocation, nextLocation }) => isLocked() && currentLocation.pathname !== nextLocation.pathname
}

export function protectOrderUnload(isLocked: () => boolean, event: BeforeUnloadEvent) {
  if (isLocked()) {
    event.preventDefault()
    event.returnValue = ''
  }
}

export function useOrderNavigationGuard(locked: boolean, isLocked: () => boolean) {
  const blocker = useBlocker(orderNavigationBlocker(isLocked))
  useBeforeUnload((event) => protectOrderUnload(isLocked, event))

  useEffect(() => {
    if (!locked && blocker.state === 'blocked') blocker.reset()
  }, [locked, blocker])

  return blocker.state === 'blocked'
}
