export function formatFixed(
  value: unknown,
  digits = 2,
  fallback = 0
): string {
  if (value === null || value === undefined || value === "") {
    return fallback.toFixed(digits)
  }
  const num = typeof value === "number" ? value : Number(value)
  return (Number.isFinite(num) ? num : fallback).toFixed(digits)
}
