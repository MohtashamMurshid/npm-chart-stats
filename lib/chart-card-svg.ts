import "server-only"

import {
  CHART_RANGES,
  colorOption,
  type ChartColor,
  type ChartRangePreset,
} from "@/lib/chart-options"
import {
  aggregateDownloads,
  formatCompact,
  formatDate,
  formatNumber,
  type DownloadGrouping,
  type NpmStatsResponse,
} from "@/lib/npm-stats"

const CARD_WIDTH = 1200
const CARD_HEIGHT = 630
const PLOT = {
  left: 100,
  top: 154,
  width: 1018,
  height: 258,
}
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace"
const SANS_FONT =
  "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"

type ChartCardOptions = {
  data: NpmStatsResponse
  range: ChartRangePreset
  grouping: DownloadGrouping
  color: ChartColor
}

function escapeXml(value: string | number) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

function coordinate(value: number) {
  return Number.isFinite(value) ? value.toFixed(1) : "0"
}

function truncateText(value: string, maximumLength: number) {
  return value.length > maximumLength
    ? `${value.slice(0, maximumLength - 1).trimEnd()}…`
    : value
}

function niceMaximum(value: number) {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / magnitude) * magnitude
}

function dayDistance(start: string, end: string) {
  const startTime = new Date(`${start}T00:00:00.000Z`).getTime()
  const endTime = new Date(`${end}T00:00:00.000Z`).getTime()
  return Math.max(0, Math.round((endTime - startTime) / 86_400_000))
}

function tickDate(day: string, includeYear: boolean) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: includeYear ? undefined : "numeric",
    year: includeYear ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`))
}

function buildPaths(
  points: ReturnType<typeof aggregateDownloads>,
  yMaximum: number
) {
  const bottom = PLOT.top + PLOT.height
  if (points.length === 0) {
    return { area: "", line: "" }
  }

  const pointY = (downloads: number) =>
    bottom - (Math.max(0, downloads) / yMaximum) * PLOT.height
  const coordinates =
    points.length === 1
      ? [
          { x: PLOT.left, y: pointY(points[0].downloads) },
          { x: PLOT.left + PLOT.width, y: pointY(points[0].downloads) },
        ]
      : points.map((point, index) => ({
          x: PLOT.left + (index / (points.length - 1)) * PLOT.width,
          y: pointY(point.downloads),
        }))
  const line = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"}${coordinate(point.x)} ${coordinate(point.y)}`)
    .join(" ")
  const first = coordinates[0]
  const last = coordinates.at(-1) ?? first
  const area = `M${coordinate(first.x)} ${coordinate(bottom)} ${line.replace(/^M/, "L")} L${coordinate(last.x)} ${coordinate(bottom)} Z`

  return { area, line }
}

function xAxisTicks(points: ReturnType<typeof aggregateDownloads>, includeYear: boolean) {
  if (points.length === 0) return ""
  const tickCount = Math.min(6, points.length)
  const indexes = Array.from({ length: tickCount }, (_, index) =>
    Math.round((index / Math.max(tickCount - 1, 1)) * (points.length - 1))
  )

  return indexes
    .map((pointIndex, tickIndex) => {
      const point = points[pointIndex]
      const progress = points.length === 1 ? 0.5 : pointIndex / (points.length - 1)
      const x = PLOT.left + progress * PLOT.width
      const anchor =
        tickIndex === 0 ? "start" : tickIndex === indexes.length - 1 ? "end" : "middle"
      return `<text x="${coordinate(x)}" y="438" fill="#71717a" font-family="${MONO_FONT}" font-size="11" text-anchor="${anchor}">${escapeXml(tickDate(point.day, includeYear))}</text>`
    })
    .join("")
}

function gridLines(yMaximum: number) {
  return Array.from({ length: 5 }, (_, index) => {
    const progress = index / 4
    const y = PLOT.top + progress * PLOT.height
    const value = Math.round(yMaximum * (1 - progress))
    return `<g>
      <line x1="${PLOT.left}" y1="${coordinate(y)}" x2="${PLOT.left + PLOT.width}" y2="${coordinate(y)}" stroke="#27272a" stroke-width="1" stroke-dasharray="${index === 4 ? "0" : "4 7"}" />
      <text x="${PLOT.left - 14}" y="${coordinate(y + 4)}" fill="#71717a" font-family="${MONO_FONT}" font-size="11" text-anchor="end">${escapeXml(formatCompact(value))}</text>
    </g>`
  }).join("")
}

function statBlock(
  label: string,
  value: string,
  detail: string,
  index: number
) {
  const width = 1104 / 4
  const x = 48 + index * width
  const padding = index === 0 ? 0 : 24
  return `<g>
    ${index > 0 ? `<line x1="${coordinate(x)}" y1="478" x2="${coordinate(x)}" y2="552" stroke="#27272a" />` : ""}
    <text x="${coordinate(x + padding)}" y="494" fill="#71717a" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.2">${escapeXml(label.toUpperCase())}</text>
    <text x="${coordinate(x + padding)}" y="526" fill="#f4f4f5" font-family="${MONO_FONT}" font-size="23" font-weight="600">${escapeXml(value)}</text>
    <text x="${coordinate(x + padding)}" y="548" fill="#52525b" font-family="${SANS_FONT}" font-size="11">${escapeXml(detail)}</text>
  </g>`
}

export function renderChartCard({
  data,
  range,
  grouping,
  color,
}: ChartCardOptions) {
  const accent = colorOption(color).accent
  const points = aggregateDownloads(data.downloads.points, grouping)
  const yMaximum = niceMaximum(
    points.reduce((maximum, point) => Math.max(maximum, point.downloads), 0)
  )
  const paths = buildPaths(points, yMaximum)
  const includeYear = dayDistance(data.downloads.start, data.downloads.end) > 370
  const rangeLabel =
    CHART_RANGES.find((option) => option.value === range)?.label ?? "Selected range"
  const groupingLabel = grouping === "day" ? "daily" : `${grouping}ly`
  const peak = data.downloads.peak
  const displayedPackageName = truncateText(data.metadata.name, 42)
  const displayedVersion = truncateText(data.metadata.version, 28)
  const stats = [
    statBlock(
      "Total downloads",
      formatCompact(data.downloads.total),
      `${formatNumber(data.downloads.total)} in range`,
      0
    ),
    statBlock(
      "Daily average",
      formatCompact(Math.round(data.downloads.average)),
      `Across ${formatNumber(data.downloads.points.length)} tracked days`,
      1
    ),
    statBlock(
      "Peak day",
      formatCompact(peak?.downloads ?? 0),
      peak ? formatDate(peak.day) : "No recorded downloads",
      2
    ),
    statBlock(
      "Versions",
      formatNumber(data.metadata.versionCount),
      `Latest v${truncateText(data.metadata.version, 26)}`,
      3
    ),
  ].join("")

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" role="img" aria-labelledby="title description">
  <title id="title">${escapeXml(data.metadata.name)} npm download statistics</title>
  <desc id="description">${escapeXml(`${rangeLabel} npm downloads from ${data.downloads.start} through ${data.downloads.end}`)}</desc>
  <defs>
    <pattern id="dither" width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="2" height="2" x="0" y="0" fill="${accent}" fill-opacity="0.78" />
      <rect width="2" height="2" x="4" y="4" fill="${accent}" fill-opacity="0.48" />
      <rect width="1" height="1" x="6" y="1" fill="${accent}" fill-opacity="0.28" />
      <rect width="1" height="1" x="1" y="6" fill="${accent}" fill-opacity="0.22" />
    </pattern>
    <linearGradient id="area-tint" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.04" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.18" />
    </linearGradient>
    <filter id="line-glow" x="-10%" y="-20%" width="120%" height="140%">
      <feGaussianBlur stdDeviation="5" />
    </filter>
    <clipPath id="plot-clip">
      <rect x="${PLOT.left}" y="${PLOT.top}" width="${PLOT.width}" height="${PLOT.height}" />
    </clipPath>
  </defs>

  <rect width="1200" height="630" rx="18" fill="#090909" />
  <rect x="0.5" y="0.5" width="1199" height="629" rx="17.5" fill="none" stroke="#27272a" />

  <rect x="48" y="34" width="6" height="54" rx="3" fill="${accent}" />
  <text x="72" y="61" fill="#fafafa" font-family="${MONO_FONT}" font-size="30" font-weight="600">${escapeXml(displayedPackageName)}</text>
  <text x="72" y="86" fill="#71717a" font-family="${SANS_FONT}" font-size="13">${escapeXml(`${formatDate(data.downloads.start)} — ${formatDate(data.downloads.end)} · ${rangeLabel} · ${groupingLabel}`)}</text>
  <text x="1152" y="59" fill="#52525b" font-family="${MONO_FONT}" font-size="11" text-anchor="end">NPM DOWNLOAD HISTORY</text>
  <text x="1152" y="82" fill="${accent}" font-family="${MONO_FONT}" font-size="12" text-anchor="end">v${escapeXml(displayedVersion)}</text>

  <line x1="48" y1="118" x2="1152" y2="118" stroke="#27272a" />
  ${gridLines(yMaximum)}
  <g clip-path="url(#plot-clip)">
    ${paths.area ? `<path d="${paths.area}" fill="url(#area-tint)" />` : ""}
    ${paths.area ? `<path d="${paths.area}" fill="url(#dither)" opacity="0.82" />` : ""}
    ${paths.line ? `<path d="${paths.line}" fill="none" stroke="${accent}" stroke-width="10" stroke-opacity="0.16" filter="url(#line-glow)" />` : ""}
    ${paths.line ? `<path d="${paths.line}" fill="none" stroke="${accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" stroke-opacity="0.92" />` : ""}
  </g>
  ${xAxisTicks(points, includeYear)}

  <line x1="48" y1="462" x2="1152" y2="462" stroke="#27272a" />
  ${stats}

  <line x1="48" y1="578" x2="1152" y2="578" stroke="#27272a" />
  <text x="48" y="608" fill="${accent}" font-family="${MONO_FONT}" font-size="12">▰  npm chart stats</text>
  <text x="1152" y="608" fill="#52525b" font-family="${SANS_FONT}" font-size="11" text-anchor="end">Live data from npm · refreshed hourly</text>
</svg>`
}

export function renderChartError(message: string) {
  const safeMessage =
    message.length > 120 ? `${message.slice(0, 117).trimEnd()}…` : message

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" role="img" aria-labelledby="error-title error-description">
  <title id="error-title">npm chart unavailable</title>
  <desc id="error-description">${escapeXml(safeMessage)}</desc>
  <rect width="1200" height="630" rx="18" fill="#090909" />
  <rect x="0.5" y="0.5" width="1199" height="629" rx="17.5" fill="none" stroke="#27272a" />
  <rect x="48" y="48" width="6" height="54" rx="3" fill="#fb7185" />
  <text x="72" y="78" fill="#fafafa" font-family="${MONO_FONT}" font-size="30" font-weight="600">Chart unavailable</text>
  <text x="72" y="103" fill="#71717a" font-family="${SANS_FONT}" font-size="13">The README card could not load its npm data.</text>
  <line x1="48" y1="138" x2="1152" y2="138" stroke="#27272a" />
  <rect x="48" y="180" width="1104" height="286" rx="12" fill="#111111" stroke="#27272a" />
  <text x="84" y="258" fill="#fb7185" font-family="${MONO_FONT}" font-size="13">REQUEST ERROR</text>
  <text x="84" y="306" fill="#e4e4e7" font-family="${SANS_FONT}" font-size="20">${escapeXml(safeMessage)}</text>
  <text x="84" y="354" fill="#52525b" font-family="${SANS_FONT}" font-size="13">Check the package name and card URL, then try again.</text>
  <line x1="48" y1="550" x2="1152" y2="550" stroke="#27272a" />
  <text x="48" y="590" fill="#fb7185" font-family="${MONO_FONT}" font-size="12">▰  npm chart stats</text>
  <text x="1152" y="590" fill="#52525b" font-family="${SANS_FONT}" font-size="11" text-anchor="end">Data from npm</text>
</svg>`
}
