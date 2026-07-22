export const NPM_DOWNLOADS_EPOCH = "2015-01-10"

export type DownloadPoint = {
  day: string
  downloads: number
}

export type DownloadGrouping = "day" | "week" | "month" | "year"

export type ChartDownloadPoint = DownloadPoint & {
  label: string
}

export type PackagePerson = {
  name: string
  email?: string
  url?: string
}

export type PackageScores = {
  final: number
  quality: number
  popularity: number
  maintenance: number
}

export type PackageMetadata = {
  name: string
  version: string
  description: string
  license: string
  deprecated?: string
  homepage?: string
  repository?: string
  bugs?: string
  author?: PackagePerson
  publisher?: PackagePerson
  maintainers: PackagePerson[]
  keywords: string[]
  created?: string
  modified?: string
  lastPublished?: string
  versionCount: number
  recentVersions: Array<{ version: string; published?: string }>
  distTags: Record<string, string>
  engines: Record<string, string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  peerDependencies: Record<string, string>
  optionalDependencies: Record<string, string>
  unpackedSize?: number
  fileCount?: number
  npmVersion?: string
  nodeVersion?: string
}

export type NpmStatsResponse = {
  metadata: PackageMetadata
  scores?: PackageScores
  downloads: {
    start: string
    end: string
    points: DownloadPoint[]
    total: number
    average: number
    peak: DownloadPoint | null
  }
}

const utcDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const utcMonthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

function parseUtcDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`)
}

function toIsoDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

function startOfUtcWeek(day: string) {
  const date = parseUtcDate(day)
  const distanceFromMonday = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - distanceFromMonday)
  return toIsoDay(date)
}

function groupKey(day: string, grouping: DownloadGrouping) {
  if (grouping === "day") return day
  if (grouping === "week") return startOfUtcWeek(day)
  if (grouping === "month") return day.slice(0, 7)
  return day.slice(0, 4)
}

function groupLabel(key: string, grouping: DownloadGrouping) {
  if (grouping === "day") return utcDateFormatter.format(parseUtcDate(key))
  if (grouping === "week") {
    return `Week of ${utcDateFormatter.format(parseUtcDate(key))}`
  }
  if (grouping === "month") {
    return utcMonthFormatter.format(parseUtcDate(`${key}-01`))
  }
  return key
}

export function aggregateDownloads(
  points: DownloadPoint[],
  grouping: DownloadGrouping
): ChartDownloadPoint[] {
  if (grouping === "day") {
    return points.map((point) => ({
      ...point,
      label: groupLabel(point.day, grouping),
    }))
  }

  const grouped = new Map<string, number>()
  for (const point of points) {
    const key = groupKey(point.day, grouping)
    grouped.set(key, (grouped.get(key) ?? 0) + point.downloads)
  }

  return Array.from(grouped, ([day, downloads]) => ({
    day,
    downloads,
    label: groupLabel(day, grouping),
  }))
}

export function shiftUtcDay(day: string, amount: number) {
  const date = parseUtcDate(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return toIsoDay(date)
}

export function todayUtc() {
  return toIsoDay(new Date())
}

export function formatDate(value?: string, includeYear = true) {
  if (!value) return "Not provided"
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00.000Z`)
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: includeYear ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(date)
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en").format(value)
}

export function formatBytes(value?: number) {
  if (value == null) return "Not provided"
  if (value === 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const unitIndex = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1
  )
  const scaled = value / 1024 ** unitIndex
  return `${scaled.toFixed(scaled >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}
