import { useEffect, useId, useRef, useState, type ComponentType } from "react"
import { Check, ChevronDown } from "lucide-react"
import {
  AE,
  AU,
  BD,
  CA,
  GB,
  ID,
  IN,
  KW,
  LK,
  MY,
  NP,
  PH,
  PK,
  QA,
  SA,
  SG,
  TR,
  US,
} from "country-flag-icons/react/3x2"

type FlagComponent = ComponentType<{ className?: string; title?: string }>

export type CountryOption = {
  code: string
  name: string
  dialCode: string
  Flag: FlagComponent
}

/**
 * Countries offered in the demo form. Kept intentionally small and ordered
 * with the home market first so the picker stays fast to scan.
 */
export const COUNTRY_OPTIONS: readonly CountryOption[] = [
  { code: "BD", name: "Bangladesh", dialCode: "+880", Flag: BD },
  { code: "IN", name: "India", dialCode: "+91", Flag: IN },
  { code: "PK", name: "Pakistan", dialCode: "+92", Flag: PK },
  { code: "AE", name: "United Arab Emirates", dialCode: "+971", Flag: AE },
  { code: "SA", name: "Saudi Arabia", dialCode: "+966", Flag: SA },
  { code: "QA", name: "Qatar", dialCode: "+974", Flag: QA },
  { code: "KW", name: "Kuwait", dialCode: "+965", Flag: KW },
  { code: "MY", name: "Malaysia", dialCode: "+60", Flag: MY },
  { code: "SG", name: "Singapore", dialCode: "+65", Flag: SG },
  { code: "US", name: "United States", dialCode: "+1", Flag: US },
  { code: "CA", name: "Canada", dialCode: "+1", Flag: CA },
  { code: "GB", name: "United Kingdom", dialCode: "+44", Flag: GB },
  { code: "AU", name: "Australia", dialCode: "+61", Flag: AU },
  { code: "NP", name: "Nepal", dialCode: "+977", Flag: NP },
  { code: "LK", name: "Sri Lanka", dialCode: "+94", Flag: LK },
  { code: "PH", name: "Philippines", dialCode: "+63", Flag: PH },
  { code: "ID", name: "Indonesia", dialCode: "+62", Flag: ID },
  { code: "TR", name: "Turkey", dialCode: "+90", Flag: TR },
]

export const DEFAULT_COUNTRY_CODE = "BD"

export function getCountryByCode(code: string): CountryOption {
  return (
    COUNTRY_OPTIONS.find((country) => country.code === code) ??
    COUNTRY_OPTIONS[0]
  )
}

type CountrySelectorProps = {
  value: string
  onChange: (country: CountryOption) => void
  ariaLabel: string
  disabled?: boolean
}

export default function CountrySelector({
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: CountrySelectorProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()
  const selected = getCountryByCode(value)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }

    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative flex">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-label={`${ariaLabel}: ${selected.name} ${selected.dialCode}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        className="flex items-center gap-1.5 rounded-l-xl px-3 text-sm font-medium text-(--home-text-primary) transition-colors hover:bg-(--home-surface-soft) disabled:cursor-not-allowed disabled:opacity-60"
      >
        <selected.Flag
          className="h-3.5 w-5 shrink-0 rounded-xs"
          aria-hidden="true"
        />
        <span className="tabular-nums">{selected.dialCode}</span>
        <ChevronDown
          className={`size-3.5 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute top-full left-0 z-30 mt-1 max-h-64 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10"
        >
          {COUNTRY_OPTIONS.map((country) => {
            const isSelected = country.code === selected.code
            return (
              <li key={country.code} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(country)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? "bg-(--home-primary-soft) text-(--home-primary)"
                      : "text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                  }`}
                >
                  <country.Flag
                    className="h-3.5 w-5 shrink-0 rounded-xs"
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{country.name}</span>
                  <span className="text-xs text-(--home-text-muted) tabular-nums">
                    {country.dialCode}
                  </span>
                  {isSelected ? (
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
