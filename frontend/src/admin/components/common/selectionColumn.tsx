import { useEffect, useRef } from "react"
import type { TableColumn } from "react-data-table-component"
import type { CrossPageSelection } from "../../hooks/useCrossPageSelection"

type SelectionColumnOptions<T extends { id: number }> = {
  selection: CrossPageSelection<T>
  getRowLabel?: (row: T) => string
}

function SelectAllCheckbox<T extends { id: number }>({
  selection,
}: {
  selection: CrossPageSelection<T>
}) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = selection.areSomeCurrentSelected
  }, [selection.areSomeCurrentSelected])

  return (
    <input
      ref={ref}
      type="checkbox"
      className="size-3.5 cursor-pointer"
      aria-label="Select all rows on this page"
      title="Select all rows on this page"
      checked={selection.areAllCurrentSelected}
      onChange={() => selection.toggleCurrentPageAll()}
      onClick={(event) => event.stopPropagation()}
    />
  )
}

/**
 * Replaces react-data-table-component's internal selectableRows checkbox so
 * page changes and "select all" cannot wipe selections made on other pages.
 */
export function createSelectionColumn<T extends { id: number }>({
  selection,
  getRowLabel,
}: SelectionColumnOptions<T>): TableColumn<T> {
  return {
    id: "selection",
    name: <SelectAllCheckbox selection={selection} />,
    width: "48px",
    ignoreRowClick: true,
    button: true,
    cell: (row) => (
      <input
        type="checkbox"
        className="size-3.5 cursor-pointer"
        aria-label={`Select ${getRowLabel?.(row) ?? `row ${row.id}`}`}
        checked={selection.isSelected(row.id)}
        onChange={() => selection.toggleRow(row)}
        onClick={(event) => event.stopPropagation()}
      />
    ),
  }
}
