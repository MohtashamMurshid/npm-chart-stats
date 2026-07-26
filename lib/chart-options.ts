import {
  shiftUtcDay,
  todayUtc,
  type DownloadGrouping,
} from "@/lib/npm-stats"

export type ChartRangePreset = "all" | "7d" | "30d" | "1y" | "custom"
export type ChartColor = "green" | "blue" | "orange" | "red" | "pink" | "purple"

const ISO_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const CHART_RANGES = [
  { value: "all", label: "All time" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "1y", label: "1 year" },
  { value: "custom", label: "Custom" },
] as const satisfies ReadonlyArray<{ value: ChartRangePreset; label: string }>

export const CHART_COLORS = [
  { value: "green", label: "Teal", accent: "#2dd4bf", hover: "#5eead4" },
  { value: "blue", label: "Sky", accent: "#60a5fa", hover: "#93c5fd" },
  { value: "orange", label: "Amber", accent: "#f59e0b", hover: "#fbbf24" },
  { value: "red", label: "Coral", accent: "#fb7185", hover: "#fda4af" },
  { value: "pink", label: "Rose", accent: "#f472b6", hover: "#f9a8d4" },
  { value: "purple", label: "Violet", accent: "#a78bfa", hover: "#c4b5fd" },
] as const satisfies ReadonlyArray<{
  value: ChartColor
  label: string
  accent: string
  hover: string
}>

const VALID_RANGES = new Set<string>(CHART_RANGES.map((range) => range.value))
const VALID_COLORS = new Set<string>(CHART_COLORS.map((color) => color.value))
const VALID_GROUPINGS = new Set<DownloadGrouping>(["day", "week", "month", "year"])

export function isChartRange(value: string | null | undefined): value is ChartRangePreset {
  return typeof value === "string" && VALID_RANGES.has(value)
}

export function isChartColor(value: string | null | undefined): value is ChartColor {
  return typeof value === "string" && VALID_COLORS.has(value)
}

export function isDownloadGrouping(
  value: string | null | undefined
): value is DownloadGrouping {
  return typeof value === "string" && VALID_GROUPINGS.has(value as DownloadGrouping)
}

export function isValidIsoDay(value: string | null | undefined): value is string {
  if (!value || !ISO_DAY_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function colorOption(value: ChartColor) {
  return CHART_COLORS.find((color) => color.value === value) ?? CHART_COLORS[0]
}

export function datesForRange(
  preset: ChartRangePreset,
  customStart: string,
  customEnd: string,
  currentDay = todayUtc()
) {
  const end = preset === "custom" ? customEnd : currentDay
  if (preset === "all") return {}
  if (preset === "custom") return { start: customStart, end }
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 365
  return { start: shiftUtcDay(end, -(days - 1)), end }
}
