import { useCallback, useMemo, useState } from "react"

export type CrossPageSelection<T extends { id: number }> = {
  selectedItems: T[]
  selectedCount: number
  isSelected: (id: number) => boolean
  toggleRow: (item: T) => void
  areAllCurrentSelected: boolean
  areSomeCurrentSelected: boolean
  toggleCurrentPageAll: () => void
  clearSelection: () => void
}

/**
 * Row selection keyed by id so it survives server-side pagination.
 * "Select all" only ever touches the rows on the current page; rows picked on
 * other pages stay selected even when React Data Table resets its own state.
 */
export function useCrossPageSelection<T extends { id: number }>(
  currentItems: readonly T[]
): CrossPageSelection<T> {
  const [selectedById, setSelectedById] = useState<Record<number, T>>({})

  const selectedItems = useMemo(
    () => Object.values(selectedById),
    [selectedById]
  )
  const selectedCount = selectedItems.length

  const isSelected = useCallback(
    (id: number) => Object.prototype.hasOwnProperty.call(selectedById, id),
    [selectedById]
  )

  const toggleRow = useCallback((item: T) => {
    setSelectedById((previous) => {
      const next = { ...previous }
      if (Object.prototype.hasOwnProperty.call(next, item.id)) {
        delete next[item.id]
      } else {
        next[item.id] = item
      }
      return next
    })
  }, [])

  const areAllCurrentSelected =
    currentItems.length > 0 && currentItems.every((item) => isSelected(item.id))
  const areSomeCurrentSelected =
    currentItems.some((item) => isSelected(item.id)) && !areAllCurrentSelected

  const toggleCurrentPageAll = useCallback(() => {
    setSelectedById((previous) => {
      const next = { ...previous }
      const allSelected =
        currentItems.length > 0 &&
        currentItems.every((item) =>
          Object.prototype.hasOwnProperty.call(next, item.id)
        )

      for (const item of currentItems) {
        if (allSelected) delete next[item.id]
        else next[item.id] = item
      }
      return next
    })
  }, [currentItems])

  const clearSelection = useCallback(() => setSelectedById({}), [])

  return useMemo(
    () => ({
      selectedItems,
      selectedCount,
      isSelected,
      toggleRow,
      areAllCurrentSelected,
      areSomeCurrentSelected,
      toggleCurrentPageAll,
      clearSelection,
    }),
    [
      selectedItems,
      selectedCount,
      isSelected,
      toggleRow,
      areAllCurrentSelected,
      areSomeCurrentSelected,
      toggleCurrentPageAll,
      clearSelection,
    ]
  )
}
