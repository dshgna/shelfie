// Fill my shelves' web layout (design, 8 Dec 2026): from 768px wide, Choose a method is a tick
// box grid (two columns up to 1023px, three from 1024px) and each import method has its own web
// screen. Below 768px the phone layout is unchanged. Review and Done keep their own switch at
// 1024px (useWide).

import { useSyncExternalStore } from 'react'

export const WEB_QUERY = '(min-width: 768px)'

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const query = window.matchMedia(WEB_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function isWeb(): boolean {
  return (
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(WEB_QUERY).matches
  )
}

/** True at 768px and wider. */
export function useWebLayout(): boolean {
  return useSyncExternalStore(subscribe, isWeb, () => false)
}
