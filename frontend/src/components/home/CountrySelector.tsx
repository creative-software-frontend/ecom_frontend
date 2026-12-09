import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { Check, ChevronDown } from "lucide-react"
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js"
import * as FlagIcons from "country-flag-icons/react/3x2"

type FlagIcon = (typeof FlagIcons)["BD"]

/**
 * `country-flag-icons/react/3x2` is a flat module of SVG components. Runtime
 * includes a `default` namespace too, so only keep the callable exports.
 */
const FLAG_ICONS: Record<string, FlagIcon> = Object.fromEntries(
  Object.entries(FlagIcons as unknown as Record<string, FlagIcon>).filter(
    ([, Icon]) => typeof Icon === "function"
  )
)

const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" })

export type CountryOption = {
  code: CountryCode
  name: string
  dialCode: string
  flag: FlagIcon | null
}

function resolveCountryName(iso: string): string {
  try {
    return REGION_NAMES.of(iso) ?? iso
  } catch {
    return iso
  }
}

/** Every dialable country, sorted alphabetically by its English name. */
function buildCountryOptions(): CountryOption[] {
  return getCountries()
    .map((iso) => ({
      code: iso,
      name: resolveCountryName(iso),
      dialCode: `+${getCountryCallingCode(iso)}`,
      flag: FLAG_ICONS[iso] ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

const ALL_COUNTRIES = buildCountryOptions()

export const DEFAULT_COUNTRY_CODE = "BD"

export const DEFAULT_COUNTRY: CountryOption =
  ALL_COUNTRIES.find((country) => country.code === DEFAULT_COUNTRY_CODE) ?? {
    code: "BD",
    name: "Bangladesh",
    dialCode: "+880",
    flag: FLAG_ICONS.BD ?? null,
  }

/** Bangladesh stays pinned first; every other country follows alphabetically. */
export const COUNTRY_OPTIONS: readonly CountryOption[] = [
  DEFAULT_COUNTRY,
  ...ALL_COUNTRIES.filter((country) => country.code !== DEFAULT_COUNTRY.code),
]

export function getCountryByCode(code: string): CountryOption {
  return (
    COUNTRY_OPTIONS.find((country) => country.code === code) ?? DEFAULT_COUNTRY
  )
}

export function findCountryByDialCode(
  dialCode: string
): CountryOption | undefined {
  const digits = dialCode.replace(/\D/g, "")
  if (!digits) return undefined

  return COUNTRY_OPTIONS.find(
    (country) => country.dialCode.replace(/\D/g, "") === digits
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
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const selected = getCountryByCode(value)
  const SelectedFlag = selected.flag

  const filteredCountries = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return COUNTRY_OPTIONS

    const digits = term.replace(/\D/g, "")
    return COUNTRY_OPTIONS.filter((country) => {
      if (country.name.toLowerCase().includes(term)) return true
      if (country.code.toLowerCase().includes(term)) return true
      if (country.dialCode.includes(term)) return true
      return (
        digits.length > 0 &&
        country.dialCode.replace(/\D/g, "").startsWith(digits)
      )
    })
  }, [query])

  const closeMenu = () => {
    setOpen(false)
    setQuery("")
    setActiveIndex(0)
  }

  const openMenu = () => {
    if (disabled) return
    setQuery("")
    setActiveIndex(0)
    setOpen(true)
  }

  const selectCountry = (country: CountryOption) => {
    onChange(country)
    closeMenu()
  }

  useEffect(() => {
    if (!open) return
    searchRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu()
      }
    }

    document.addEventListener("mousedown", handlePointerDown)
    return () => document.removeEventListener("mousedown", handlePointerDown)
  }, [open])

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((index) =>
        Math.min(index + 1, filteredCountries.length - 1)
      )
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === "Enter") {
      event.preventDefault()
      const option = filteredCountries[activeIndex] ?? filteredCountries[0]
      if (option) selectCountry(option)
    } else if (event.key === "Escape") {
      event.preventDefault()
      closeMenu()
    }
  }

  return (
    <div ref={containerRef} className="relative flex">
      <button
        type="button"
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault()
            openMenu()
          }
        }}
        disabled={disabled}
        aria-label={`${ariaLabel}: ${selected.name} ${selected.dialCode}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        className="flex items-center gap-1.5 rounded-l-xl px-3 text-sm font-medium text-(--home-text-primary) transition-colors hover:bg-(--home-surface-soft) disabled:cursor-not-allowed disabled:opacity-60"
      >
        {SelectedFlag ? (
          <SelectedFlag
            className="h-3.5 w-5 shrink-0 rounded-xs"
            aria-hidden="true"
          />
        ) : (
          <span
            className="flex h-3.5 w-5 shrink-0 items-center justify-center rounded-xs bg-(--home-surface-soft) text-[9px] font-semibold text-(--home-text-muted)"
            aria-hidden="true"
          >
            {selected.code}
          </span>
        )}
        <span className="tabular-nums">{selected.dialCode}</span>
        <ChevronDown
          className={`size-3.5 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <div className="border-b border-slate-100 p-2">
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-label="Search countries"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                filteredCountries[activeIndex]
                  ? `${listboxId}-option-${activeIndex}`
                  : undefined
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search country or +code..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm text-(--home-text-primary) outline-none placeholder:text-slate-400 focus:border-(--home-primary) focus:ring-2 focus:ring-(--home-primary-soft)"
            />
          </div>

          <ul
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="max-h-64 overflow-y-auto p-1"
          >
            {filteredCountries.length === 0 ? (
              <li
                role="presentation"
                className="px-2.5 py-2 text-sm text-(--home-text-muted)"
              >
                No countries found
              </li>
            ) : (
              filteredCountries.map((country, index) => {
                const isSelected = country.code === selected.code
                const isActive = index === activeIndex
                const Flag = country.flag
                return (
                  <li key={country.code} role="presentation">
                    <button
                      id={`${listboxId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectCountry(country)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                        isSelected
                          ? "bg-(--home-primary-soft) text-(--home-primary)"
                          : isActive
                            ? "bg-(--home-surface-soft) text-(--home-text-primary)"
                            : "text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                      }`}
                    >
                      {Flag ? (
                        <Flag
                          className="h-3.5 w-5 shrink-0 rounded-xs"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="flex h-3.5 w-5 shrink-0 items-center justify-center rounded-xs bg-(--home-surface-soft) text-[9px] font-semibold text-(--home-text-muted)"
                          aria-hidden="true"
                        >
                          {country.code}
                        </span>
                      )}
                      <span className="flex-1 truncate">{country.name}</span>
                      <span className="text-xs text-(--home-text-muted) tabular-nums">
                        {country.dialCode}
                      </span>
                      {isSelected ? (
                        <Check
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
