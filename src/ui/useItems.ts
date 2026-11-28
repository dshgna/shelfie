import { useEffect, useState } from 'react'
import type { Item } from '../domain/item'
import type { ItemRepository } from '../storage/repository'

/**
 * The household's items, reloaded after every change saved through `repository`. `loaded` is false
 * until the first list arrives, so an empty `items` can be told apart from "not loaded yet" (the
 * first-run check, which opens Fill my shelves on empty shelves, waits for it).
 */
export function useItems(
  repository: ItemRepository,
  householdId: string,
): { items: Item[]; loaded: boolean } {
  const [state, setState] = useState<{ items: Item[]; loaded: boolean }>({
    items: [],
    loaded: false,
  })

  useEffect(() => {
    let active = true
    const load = () => {
      void repository.list(householdId).then((list) => {
        if (active) setState({ items: list, loaded: true })
      })
    }
    load()
    const stop = repository.subscribe(load)
    return () => {
      active = false
      stop()
    }
  }, [repository, householdId])

  return state
}
