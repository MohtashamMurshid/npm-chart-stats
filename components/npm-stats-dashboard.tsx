"use client"

import { type CSSProperties, type FormEvent, useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clipboard,
  FileDown,
  ImageDown,
  LoaderCircle,
  PackageSearch,
  Search,
  Share2,
  X,
} from "lucide-react"

import { DownloadsChart, type ChartMode } from "@/components/downloads-chart"
import { PackageMetadata } from "@/components/package-metadata"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  CHART_COLORS,
  CHART_RANGES as RANGES,
  colorOption,
  datesForRange,
  isChartColor,
  type ChartColor,
  type ChartRangePreset as RangePreset,
} from "@/lib/chart-options"
import {
  buildDownloadsCsv,
  composeBrandedChartPng,
  downloadFile,
  exportFilename,
  type ChartExportStat,
} from "@/lib/chart-export"
import {
  npmStatsQueryOptions,
  packageSearchQueryOptions,
} from "@/lib/npm-queries"
import {
  aggregateDownloads,
  formatCompact,
  formatDate,
  formatNumber,
  todayUtc,
  type DownloadGrouping,
} from "@/lib/npm-stats"
import { cn } from "@/lib/utils"

type ExportStatus = "idle" | "saving" | "saved-csv" | "saved-png" | "error"
type ShareStatus = "idle" | "copied" | "error"

type StatsRequest = {
  packageName: string
  range: RangePreset
  customStart: string
  customEnd: string
}

const GROUPINGS: Array<{ value: DownloadGrouping; label: string }> = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
]

const CHART_MODES: Array<{ value: ChartMode; label: string }> = [
  { value: "area", label: "Area" },
  { value: "bars", label: "Bars" },
  { value: "heatmap", label: "Heatmap" },
  { value: "radar", label: "Radar" },
]

const CHART_COLOR_KEY = "npm-chart-stats:chart-color"
const SIMPLIFIED_KEY = "npm-chart-stats:simplified"
const README_SHARE_PANEL_ID = "readme-share-panel"

function useDebouncedValue<T>(value: T, delay: number) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delay)
    return () => window.clearTimeout(timeout)
  }, [delay, value])

  return debouncedValue
}

function Stat({ label, value, detail, simplified }: { label: string; value: string; detail: string; simplified: boolean }) {
  return (
    <div className="min-w-0 border-t border-zinc-800 py-4 lg:border-t-0 lg:border-l lg:px-5 lg:first:border-l-0 lg:first:pl-0">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-mono text-xl font-medium tracking-tight text-zinc-100">{value}</p>
      {!simplified ? <p className="mt-1 truncate text-xs text-zinc-600">{detail}</p> : null}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="border-y border-zinc-800 py-6" aria-label="Loading npm package statistics" role="status">
      <div className="mb-5 h-8 w-48 animate-pulse rounded bg-zinc-900" />
      <div className="h-[420px] animate-pulse rounded bg-zinc-900/70 sm:h-[520px]" />
    </div>
  )
}

const controlClass = (active: boolean) =>
  `rounded-md px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
    active ? "bg-zinc-200 text-zinc-950" : "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
  }`

export function NpmStatsDashboard({
  initialPackage,
  initialRange,
  initialStart,
  initialEnd,
  initialGrouping,
  initialColor,
}: {
  initialPackage: string
  initialRange: RangePreset
  initialStart: string
  initialEnd: string
  initialGrouping: DownloadGrouping
  initialColor?: ChartColor
}) {
  const [query, setQuery] = useState(initialPackage)
  const [range, setRange] = useState<RangePreset>(initialRange)
  const [customStart, setCustomStart] = useState(initialStart)
  const [customEnd, setCustomEnd] = useState(initialEnd)
  const [grouping, setGrouping] = useState<DownloadGrouping>(initialGrouping)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [copied, setCopied] = useState(false)
  const [chartColor, setChartColor] = useState<ChartColor>(initialColor ?? "green")
  const [chartMode, setChartMode] = useState<ChartMode>("area")
  const [simplified, setSimplified] = useState(false)
  const [exportStatus, setExportStatus] = useState<ExportStatus>("idle")
  const [shareOpen, setShareOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle")
  const [chartExportElement, setChartExportElement] = useState<HTMLDivElement | null>(null)
  const [statsRequest, setStatsRequest] = useState<StatsRequest>({
    packageName: initialPackage,
    range: initialRange,
    customStart: initialStart,
    customEnd: initialEnd,
  })
  const exportStatusTimeoutRef = useRef<number | null>(null)
  const shareStatusTimeoutRef = useRef<number | null>(null)

  const requestedDates = datesForRange(
    statsRequest.range,
    statsRequest.customStart,
    statsRequest.customEnd
  )
  const statsOptions = npmStatsQueryOptions(statsRequest.packageName, requestedDates)
  const statsQuery = useQuery({
    ...statsOptions,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === statsOptions.queryKey[1] ? previousData : undefined,
  })
  const data = statsQuery.data
  const loading = statsQuery.isPending
  const fetching = statsQuery.isFetching
  const error = statsQuery.error instanceof Error ? statsQuery.error.message : ""
  const selectedPackage =
    data && !statsQuery.isPlaceholderData ? data.metadata.name : statsRequest.packageName
  const normalizedSearch = query.trim()
  const debouncedSearch = useDebouncedValue(normalizedSearch, 250)
  const canSearchSuggestions =
    showSuggestions &&
    debouncedSearch.length >= 2 &&
    debouncedSearch.toLowerCase() !== selectedPackage.toLowerCase()
  const suggestionsQuery = useQuery({
    ...packageSearchQueryOptions(debouncedSearch),
    enabled: canSearchSuggestions,
  })
  const suggestions =
    canSearchSuggestions && debouncedSearch === normalizedSearch
      ? (suggestionsQuery.data ?? [])
      : []

  const selectedChartColor = colorOption(chartColor)
  const renderedChartMode = simplified ? "area" : chartMode
  const groupingDisabled = renderedChartMode === "heatmap" || renderedChartMode === "radar"
  const shareDetails = useMemo(() => {
    if (
      typeof window === "undefined" ||
      !data ||
      statsQuery.isPlaceholderData
    ) {
      return null
    }

    const imageParams = new URLSearchParams({
      package: data.metadata.name,
      range: statsRequest.range,
      group: grouping,
      color: chartColor,
    })
    const dashboardParams = new URLSearchParams(imageParams)
    if (statsRequest.range === "custom") {
      imageParams.set("start", statsRequest.customStart)
      imageParams.set("end", statsRequest.customEnd)
      dashboardParams.set("start", statsRequest.customStart)
      dashboardParams.set("end", statsRequest.customEnd)
    }
    const appOrigin = window.location.origin
    const imageUrl = `${appOrigin}/api/chart?${imageParams}`
    const dashboardUrl = `${appOrigin}/?${dashboardParams}`
    const markdown = `[![${data.metadata.name} npm download statistics](${imageUrl})](${dashboardUrl})`

    return { imageUrl, dashboardUrl, markdown }
  }, [
    chartColor,
    data,
    grouping,
    statsQuery.isPlaceholderData,
    statsRequest,
  ])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const storedColor = window.localStorage.getItem(CHART_COLOR_KEY)
      const storedSimplified = window.localStorage.getItem(SIMPLIFIED_KEY)
      if (!initialColor && isChartColor(storedColor)) setChartColor(storedColor)
      if (storedSimplified === "true") {
        setChartMode("area")
        setSimplified(true)
      }
    }, 0)

    return () => window.clearTimeout(timeout)
  }, [initialColor])

  useEffect(() => {
    if (!data || statsQuery.isPlaceholderData) return

    const browserParams = new URLSearchParams({
      package: data.metadata.name,
      range: statsRequest.range,
      group: grouping,
      color: chartColor,
    })
    if (statsRequest.range === "custom") {
      browserParams.set("start", statsRequest.customStart)
      browserParams.set("end", statsRequest.customEnd)
    }
    window.history.replaceState(null, "", `?${browserParams}`)
  }, [chartColor, data, grouping, statsQuery.isPlaceholderData, statsRequest])

  useEffect(() => {
    return () => {
      if (exportStatusTimeoutRef.current !== null) {
        window.clearTimeout(exportStatusTimeoutRef.current)
      }
      if (shareStatusTimeoutRef.current !== null) {
        window.clearTimeout(shareStatusTimeoutRef.current)
      }
    }
  }, [])

  const chartPoints = useMemo(
    () => (data ? aggregateDownloads(data.downloads.points, grouping) : []),
    [data, grouping]
  )

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!query.trim()) return
    requestStats(query, range, customStart, customEnd)
  }

  function requestStats(
    packageName: string,
    nextRange: RangePreset,
    nextCustomStart: string,
    nextCustomEnd: string
  ) {
    const nextRequest: StatsRequest = {
      packageName: packageName.trim(),
      range: nextRange,
      customStart: nextCustomStart,
      customEnd: nextCustomEnd,
    }
    const isSameRequest =
      nextRequest.packageName === statsRequest.packageName &&
      nextRequest.range === statsRequest.range &&
      nextRequest.customStart === statsRequest.customStart &&
      nextRequest.customEnd === statsRequest.customEnd

    setShowSuggestions(false)
    setRange(nextRange)
    if (isSameRequest) {
      void statsQuery.refetch()
    } else {
      setStatsRequest(nextRequest)
    }
  }

  function selectRange(nextRange: RangePreset) {
    if (nextRange === "custom") {
      setRange(nextRange)
    } else {
      requestStats(selectedPackage, nextRange, customStart, customEnd)
    }
  }

  function showTemporaryExportStatus(status: Exclude<ExportStatus, "idle" | "saving">) {
    if (exportStatusTimeoutRef.current !== null) {
      window.clearTimeout(exportStatusTimeoutRef.current)
    }
    setExportStatus(status)
    exportStatusTimeoutRef.current = window.setTimeout(() => {
      setExportStatus("idle")
      exportStatusTimeoutRef.current = null
    }, 2400)
  }

  function exportCsv() {
    if (!data) return
    setExportStatus("saving")
    try {
      const blob = buildDownloadsCsv({
        packageName: data.metadata.name,
        start: data.downloads.start,
        end: data.downloads.end,
        grouping,
        points: chartPoints,
        total: data.downloads.total,
      })
      downloadFile(
        blob,
        exportFilename(
          data.metadata.name,
          data.downloads.start,
          data.downloads.end,
          grouping,
          "csv"
        )
      )
      showTemporaryExportStatus("saved-csv")
    } catch {
      showTemporaryExportStatus("error")
    }
  }

  async function exportPng() {
    const chartRoot = chartExportElement
    if (!data || !chartRoot) {
      showTemporaryExportStatus("error")
      return
    }

    setExportStatus("saving")
    const activeRangeLabel =
      statsRequest.range === "custom"
        ? `${formatDate(data.downloads.start)} — ${formatDate(data.downloads.end)}`
        : (RANGES.find((item) => item.value === statsRequest.range)?.label ?? "Selected range")
    const groupingLabel = GROUPINGS.find((item) => item.value === grouping)?.label ?? grouping
    const chartDetail =
      renderedChartMode === "heatmap"
        ? "daily calendar heatmap"
        : renderedChartMode === "radar"
          ? "downloads by UTC weekday"
          : `grouped by ${groupingLabel.toLowerCase()}`
    const stats: ChartExportStat[] = [
      {
        label: "Total downloads",
        value: formatCompact(data.downloads.total),
        detail: `${formatNumber(data.downloads.total)} in range`,
      },
      {
        label: "Daily average",
        value: formatCompact(Math.round(data.downloads.average)),
        detail: `${formatNumber(data.downloads.points.length)} tracked days`,
      },
      {
        label: "Peak day",
        value: formatCompact(data.downloads.peak?.downloads ?? 0),
        detail: data.downloads.peak
          ? formatDate(data.downloads.peak.day)
          : "No recorded downloads",
      },
      {
        label: "Versions",
        value: formatNumber(data.metadata.versionCount),
        detail: `Latest v${data.metadata.version}`,
      },
    ]

    try {
      await new Promise((resolve) => {
        window.setTimeout(resolve, simplified ? 500 : 950)
      })
      const png = await composeBrandedChartPng({
        chartRoot,
        packageName: data.metadata.name,
        rangeLabel: activeRangeLabel,
        chartDetail,
        accent: selectedChartColor.accent,
        stats,
      })
      downloadFile(
        png,
        exportFilename(
          data.metadata.name,
          data.downloads.start,
          data.downloads.end,
          grouping,
          "png"
        )
      )
      showTemporaryExportStatus("saved-png")
    } catch {
      showTemporaryExportStatus("error")
    }
  }

  async function copyInstallCommand() {
    if (!data) return
    await navigator.clipboard.writeText(`npm install ${data.metadata.name}`)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  function showTemporaryShareStatus(status: Exclude<ShareStatus, "idle">) {
    if (shareStatusTimeoutRef.current !== null) {
      window.clearTimeout(shareStatusTimeoutRef.current)
    }
    setShareStatus(status)
    shareStatusTimeoutRef.current = window.setTimeout(() => {
      setShareStatus("idle")
      shareStatusTimeoutRef.current = null
    }, 2400)
  }

  async function copyReadmeMarkdown() {
    if (!shareDetails) {
      showTemporaryShareStatus("error")
      return
    }

    try {
      await navigator.clipboard.writeText(shareDetails.markdown)
      showTemporaryShareStatus("copied")
    } catch {
      showTemporaryShareStatus("error")
    }
  }

  function selectChartColor(color: ChartColor) {
    setChartColor(color)
    window.localStorage.setItem(CHART_COLOR_KEY, color)
  }

  function setSimplifiedMode(checked: boolean) {
    if (checked) setChartMode("area")
    setSimplified(checked)
    window.localStorage.setItem(SIMPLIFIED_KEY, String(checked))
  }

  return (
    <main
      data-simplified={simplified}
      style={{
        "--chart-accent": selectedChartColor.accent,
        "--chart-accent-hover": selectedChartColor.hover,
      } as CSSProperties}
      className={cn("min-h-screen text-zinc-100", simplified ? "bg-zinc-950" : "bg-[#090909]")}
    >
      <div className={cn("mx-auto w-full px-4 sm:px-6", simplified ? "max-w-6xl lg:px-8" : "max-w-[1440px] lg:px-10")}>
        <header className={cn("flex items-center justify-between border-b border-zinc-800", simplified ? "h-12" : "h-16")}>
          <Link href="/" className="flex items-center gap-2 font-mono text-sm font-medium" aria-label="npm chart stats home">
            <span className="text-[var(--chart-accent)]">▰</span>
            npm chart stats
          </Link>
          {!simplified ? <a
            href="https://github.com/npm/registry"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 text-xs text-zinc-600 transition-colors hover:text-zinc-300 sm:flex"
          >
            npm public data <ArrowUpRight className="size-3" />
          </a> : null}
        </header>

        <section className={simplified ? "py-5" : "py-8 sm:py-10"}>
          <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className={cn("font-medium tracking-tight", simplified ? "text-xl" : "text-2xl sm:text-3xl")}>npm download history</h1>
              {!simplified ? <p className="mt-1 text-sm text-zinc-500">Search a package. See how its downloads change over time.</p> : null}
            </div>
          </div>

          <form onSubmit={submitSearch} className="relative max-w-3xl">
            <div className="flex border border-zinc-700 bg-zinc-950 focus-within:border-zinc-500">
              <div className="flex min-w-0 flex-1 items-center gap-3 px-4">
                <Search className="size-4 shrink-0 text-zinc-600" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setShowSuggestions(true)
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  aria-label="npm package name"
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="react, vite, @types/node…"
                  className={cn("min-w-0 flex-1 bg-transparent font-mono text-sm text-zinc-100 outline-none placeholder:text-zinc-700", simplified ? "h-10" : "h-12")}
                />
              </div>
              <Button
                type="submit"
                disabled={fetching || !query.trim()}
                className={cn("rounded-none border-l border-zinc-700 bg-zinc-100 px-5 text-zinc-950 hover:bg-white", simplified ? "h-10" : "h-12")}
              >
                {fetching ? <LoaderCircle className="animate-spin" /> : <Search />}
                <span className="hidden sm:inline">Search package</span>
                <span className="sm:hidden">Search</span>
              </Button>
            </div>

            {showSuggestions && suggestions.length > 0 ? (
              <div className="absolute z-30 mt-1 w-full border border-zinc-700 bg-zinc-950 p-1 shadow-2xl shadow-black">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.name}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setQuery(suggestion.name)
                      setShowSuggestions(false)
                      requestStats(suggestion.name, range, customStart, customEnd)
                    }}
                    className="flex w-full items-start justify-between gap-4 px-3 py-2.5 text-left hover:bg-zinc-900 focus-visible:bg-zinc-900 focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-xs text-zinc-100">{suggestion.name}</span>
                      <span className="mt-1 block truncate text-[11px] text-zinc-600">{suggestion.description ?? "No description"}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-700">{suggestion.version}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </form>
        </section>

        <section aria-busy={fetching} aria-live="polite">
          {loading ? <LoadingState /> : null}

          {!loading && error && !data ? (
            <div className="border-y border-red-950 py-12 text-center">
              <PackageSearch className="mx-auto size-7 text-red-400" />
              <h2 className="mt-3 text-base font-medium">Package data could not be loaded</h2>
              <p className="mt-2 text-sm text-zinc-500">{error}</p>
              <Button className="mt-5" variant="outline" onClick={() => void statsQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : null}

          {!loading && data ? (
            <div>
              <div className={cn("flex flex-col border-t border-zinc-800 sm:flex-row sm:items-start sm:justify-between", simplified ? "gap-3 py-4" : "gap-5 py-6")}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="break-all font-mono text-xl font-medium text-zinc-50 sm:text-2xl">{data.metadata.name}</h2>
                    <span className="font-mono text-xs text-zinc-600">v{data.metadata.version}</span>
                    {data.metadata.deprecated ? <span className="border border-amber-800 px-2 py-0.5 font-mono text-[10px] text-amber-300">Deprecated</span> : null}
                  </div>
                  {!simplified ? <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">{data.metadata.description}</p> : null}
                  {data.metadata.deprecated ? <p className="mt-2 text-xs text-amber-300">{data.metadata.deprecated}</p> : null}
                  {!simplified ? <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                    <a className="inline-flex items-center gap-1 text-[var(--chart-accent)] hover:text-[var(--chart-accent-hover)]" href={`https://www.npmjs.com/package/${encodeURIComponent(data.metadata.name)}`} target="_blank" rel="noreferrer">npm <ArrowUpRight className="size-3" /></a>
                    {data.metadata.repository ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.repository} target="_blank" rel="noreferrer">Repository <ArrowUpRight className="size-3" /></a> : null}
                    {data.metadata.homepage ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.homepage} target="_blank" rel="noreferrer">Homepage <ArrowUpRight className="size-3" /></a> : null}
                    {data.metadata.bugs ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.bugs} target="_blank" rel="noreferrer">Issues <ArrowUpRight className="size-3" /></a> : null}
                  </div> : null}
                </div>
                <button
                  type="button"
                  onClick={() => void copyInstallCommand()}
                  className="flex shrink-0 items-center gap-2 border border-zinc-800 px-3 py-2 font-mono text-xs text-zinc-400 transition-colors hover:border-zinc-600 hover:text-white"
                >
                  <span className="text-zinc-700">$</span> npm i {data.metadata.name}
                  {copied ? <Check className="size-3.5 text-emerald-400" /> : <Clipboard className="size-3.5 text-zinc-600" />}
                </button>
              </div>

              <section className={cn("border-y border-zinc-800", simplified ? "py-4" : "py-5 sm:py-7")}>
                <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                  <div>
                    <h2 className="text-base font-medium">Downloads over time</h2>
                    <p className="mt-1 font-mono text-[11px] text-zinc-600">{formatDate(data.downloads.start)} — {formatDate(data.downloads.end)} · UTC</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <fieldset className="flex items-center gap-1 border border-zinc-800 p-1" aria-label="Chart type">
                        <legend className="sr-only">Chart type</legend>
                        {CHART_MODES.map((mode) => (
                          <button
                            key={mode.value}
                            type="button"
                            aria-pressed={chartMode === mode.value}
                            disabled={simplified && mode.value !== "area"}
                            onClick={() => setChartMode(mode.value)}
                            className={cn(
                              controlClass(chartMode === mode.value),
                              "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-500"
                            )}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </fieldset>
                      <fieldset className="flex items-center gap-2" aria-label="Chart color">
                        <legend className="sr-only">Chart color</legend>
                        <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-600">Color</span>
                        <div className="flex items-center gap-1.5">
                          {CHART_COLORS.map((color) => (
                            <button
                              key={color.value}
                              type="button"
                              aria-label={`Use ${color.label} chart color`}
                              aria-pressed={chartColor === color.value}
                              title={color.label}
                              onClick={() => selectChartColor(color.value)}
                              className="grid size-5 place-items-center rounded-full outline-none ring-offset-2 ring-offset-[#090909] transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-zinc-400"
                            >
                              <span
                                className={cn("size-2.5 rounded-full transition-all", chartColor === color.value && "ring-2 ring-zinc-100 ring-offset-2 ring-offset-[#090909]")}
                                style={{ backgroundColor: color.accent }}
                              />
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                        <Switch checked={simplified} onCheckedChange={setSimplifiedMode} aria-label="Simplify dashboard" />
                        Simplify
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1 border border-zinc-800 p-1">
                      {RANGES.map((item) => (
                        <button key={item.value} type="button" onClick={() => selectRange(item.value)} className={controlClass(range === item.value)}>
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 min-w-0 text-right font-mono text-[10px] text-zinc-600" aria-live="polite">
                        {exportStatus === "saving" ? "Preparing…" : null}
                        {exportStatus === "saved-csv" ? "Downloaded CSV" : null}
                        {exportStatus === "saved-png" ? "Downloaded PNG" : null}
                        {exportStatus === "error" ? "Download failed — try again" : null}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="border-zinc-800 bg-transparent text-zinc-500 hover:bg-zinc-900 hover:text-white"
                        onClick={exportCsv}
                        disabled={fetching || exportStatus === "saving" || !data}
                        title="Download CSV"
                        aria-label="Download CSV"
                      >
                        {exportStatus === "saving" ? <LoaderCircle className="animate-spin" /> : <FileDown />}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="border-zinc-800 bg-transparent text-zinc-500 hover:bg-zinc-900 hover:text-white"
                        onClick={() => void exportPng()}
                        disabled={fetching || exportStatus === "saving" || !data}
                        title="Download PNG image"
                        aria-label="Download PNG image"
                      >
                        {exportStatus === "saving" ? <LoaderCircle className="animate-spin" /> : <ImageDown />}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className={cn(
                          "border-zinc-800 bg-transparent text-zinc-500 hover:bg-zinc-900 hover:text-white",
                          shareOpen && "border-zinc-600 bg-zinc-900 text-white"
                        )}
                        onClick={() => {
                          setShareOpen((open) => !open)
                          setShareStatus("idle")
                        }}
                        disabled={fetching || !data || statsQuery.isPlaceholderData}
                        title="Embed in a GitHub README"
                        aria-label="Embed chart in a GitHub README"
                        aria-expanded={shareOpen}
                        aria-controls={README_SHARE_PANEL_ID}
                      >
                        <Share2 />
                      </Button>
                    </div>
                    </div>
                  </div>
                </div>

                {range === "custom" ? (
                  <div className="mb-5 flex flex-col gap-3 border border-zinc-800 p-3 sm:flex-row sm:items-end">
                    <label className="flex-1 font-mono text-[10px] uppercase tracking-wide text-zinc-600">Start date<input type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} className="mt-1.5 h-9 w-full border border-zinc-800 bg-black px-3 font-mono text-xs text-zinc-300 outline-none focus:border-zinc-600" /></label>
                    <label className="flex-1 font-mono text-[10px] uppercase tracking-wide text-zinc-600">End date<input type="date" value={customEnd} min={customStart} max={todayUtc()} onChange={(event) => setCustomEnd(event.target.value)} className="mt-1.5 h-9 w-full border border-zinc-800 bg-black px-3 font-mono text-xs text-zinc-300 outline-none focus:border-zinc-600" /></label>
                    <Button type="button" className="h-9 bg-zinc-100 text-zinc-950 hover:bg-white" onClick={() => requestStats(selectedPackage, "custom", customStart, customEnd)}><CalendarDays /> Apply dates</Button>
                  </div>
                ) : null}

                {shareOpen && shareDetails ? (
                  <section
                    id={README_SHARE_PANEL_ID}
                    aria-labelledby={`${README_SHARE_PANEL_ID}-title`}
                    className="mb-6 border border-zinc-700 bg-zinc-950 p-4 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3
                          id={`${README_SHARE_PANEL_ID}-title`}
                          className="text-sm font-medium text-zinc-100"
                        >
                          Embed this chart in a GitHub README
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-zinc-500">
                          The card uses the selected range, grouping, and color.
                          README cards use the Area chart and refresh their npm data hourly.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-zinc-600 hover:text-white"
                        onClick={() => {
                          setShareOpen(false)
                          setShareStatus("idle")
                        }}
                        aria-label="Close README sharing panel"
                      >
                        <X />
                      </Button>
                    </div>

                    <a
                      href={shareDetails.dashboardUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 block overflow-hidden rounded-lg border border-zinc-800 bg-[#090909] transition-colors hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                      title="Open the matching interactive dashboard"
                    >
                      <Image
                        src={shareDetails.imageUrl}
                        alt={`${data.metadata.name} npm download statistics README card preview`}
                        width={1200}
                        height={630}
                        unoptimized
                        className="h-auto w-full"
                      />
                    </a>

                    <label className="mt-4 block font-mono text-[10px] uppercase tracking-wide text-zinc-600">
                      README Markdown
                      <textarea
                        readOnly
                        rows={4}
                        value={shareDetails.markdown}
                        onFocus={(event) => event.currentTarget.select()}
                        className="mt-1.5 w-full resize-none border border-zinc-800 bg-black p-3 font-mono text-[11px] normal-case leading-5 tracking-normal text-zinc-400 outline-none focus:border-zinc-600"
                      />
                    </label>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        className="bg-zinc-100 text-zinc-950 hover:bg-white"
                        onClick={() => void copyReadmeMarkdown()}
                      >
                        {shareStatus === "copied" ? <Check /> : <Clipboard />}
                        {shareStatus === "copied" ? "Copied Markdown" : "Copy Markdown"}
                      </Button>
                      <span
                        className="text-xs text-zinc-500"
                        role="status"
                        aria-live="polite"
                      >
                        {shareStatus === "copied" ? "Paste it directly into your README.md." : null}
                        {shareStatus === "error" ? "Could not copy. Select the Markdown above instead." : null}
                      </span>
                    </div>
                  </section>
                ) : null}

                <div className="mb-2 flex items-center justify-between gap-4">
                  <div className="flex gap-1" role="tablist" aria-label="Download grouping">
                    {GROUPINGS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={grouping === item.value}
                        disabled={groupingDisabled}
                        onClick={() => setGrouping(item.value)}
                        className={cn(
                          controlClass(grouping === item.value),
                          "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-500"
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="hidden font-mono text-[10px] text-zinc-700 sm:block">
                    {renderedChartMode === "heatmap"
                      ? `${formatNumber(data.downloads.points.length)} daily points`
                      : renderedChartMode === "radar"
                        ? "7 UTC weekday totals"
                        : `${formatNumber(chartPoints.length)} ${grouping === "day" ? "points" : `${grouping}s`}`}
                  </p>
                </div>

                <div ref={setChartExportElement} className="overflow-hidden">
                  <DownloadsChart points={data.downloads.points} grouping={grouping} color={chartColor} simplified={simplified} mode={chartMode} />
                </div>
                {!simplified && range === "all" && data.downloads.start === "2015-01-10" ? (
                  <p className="mt-2 text-[11px] leading-5 text-zinc-700">“All time” begins January 10, 2015, the earliest daily download date exposed by npm’s public API.</p>
                ) : null}
              </section>

              <div className="grid py-2 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Total downloads" value={formatCompact(data.downloads.total)} detail={`${formatNumber(data.downloads.total)} in range`} simplified={simplified} />
                <Stat label="Daily average" value={formatCompact(Math.round(data.downloads.average))} detail={`Across ${formatNumber(data.downloads.points.length)} tracked days`} simplified={simplified} />
                <Stat label="Peak day" value={formatCompact(data.downloads.peak?.downloads ?? 0)} detail={data.downloads.peak ? formatDate(data.downloads.peak.day) : "No recorded downloads"} simplified={simplified} />
                <Stat label="Versions" value={formatNumber(data.metadata.versionCount)} detail={`Latest v${data.metadata.version}`} simplified={simplified} />
              </div>

              {!simplified ? <PackageMetadata metadata={data.metadata} scores={data.scores} /> : null}
            </div>
          ) : null}
        </section>

        <footer className={cn("items-center justify-between border-t border-zinc-800 py-6 text-xs text-zinc-700", simplified ? "hidden" : "mt-16 flex")}>
          <span>npm chart stats</span>
          <span>Data from npm</span>
        </footer>
      </div>
    </main>
  )
}
