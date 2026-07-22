"use client"

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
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
} from "lucide-react"

import { DownloadsChart } from "@/components/downloads-chart"
import { PackageMetadata } from "@/components/package-metadata"
import { Button } from "@/components/ui/button"
import {
  aggregateDownloads,
  formatCompact,
  formatDate,
  formatNumber,
  shiftUtcDay,
  todayUtc,
  type DownloadGrouping,
  type NpmStatsResponse,
} from "@/lib/npm-stats"

type RangePreset = "all" | "7d" | "30d" | "1y" | "custom"

type SearchSuggestion = {
  name: string
  version?: string
  description?: string
}

const GROUPINGS: Array<{ value: DownloadGrouping; label: string }> = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
]

const RANGES: Array<{ value: RangePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "1y", label: "1 year" },
  { value: "custom", label: "Custom" },
]

function datesForPreset(preset: RangePreset, customStart: string, customEnd: string) {
  const end = preset === "custom" ? customEnd : todayUtc()
  if (preset === "all") return {}
  if (preset === "custom") return { start: customStart, end }
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 365
  return { start: shiftUtcDay(end, -(days - 1)), end }
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="min-w-0 border-t border-zinc-800 py-4 lg:border-t-0 lg:border-l lg:px-5 lg:first:border-l-0 lg:first:pl-0">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-mono text-xl font-medium tracking-tight text-zinc-100">{value}</p>
      <p className="mt-1 truncate text-xs text-zinc-600">{detail}</p>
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
}: {
  initialPackage: string
  initialRange: RangePreset
  initialStart: string
  initialEnd: string
}) {
  const [query, setQuery] = useState(initialPackage)
  const [selectedPackage, setSelectedPackage] = useState(initialPackage)
  const [range, setRange] = useState<RangePreset>(initialRange)
  const [customStart, setCustomStart] = useState(initialStart)
  const [customEnd, setCustomEnd] = useState(initialEnd)
  const [grouping, setGrouping] = useState<DownloadGrouping>("day")
  const [data, setData] = useState<NpmStatsResponse | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [copied, setCopied] = useState(false)
  const statsAbortRef = useRef<AbortController | null>(null)
  const chartExportRef = useRef<HTMLDivElement>(null)

  const loadStats = useCallback(
    async (
      packageName: string,
      nextRange: RangePreset,
      nextCustomStart: string,
      nextCustomEnd: string
    ) => {
      statsAbortRef.current?.abort()
      const controller = new AbortController()
      statsAbortRef.current = controller
      setLoading(true)
      setError("")
      setShowSuggestions(false)

      const params = new URLSearchParams({ package: packageName.trim() })
      const dates = datesForPreset(nextRange, nextCustomStart, nextCustomEnd)
      if (dates.start) params.set("start", dates.start)
      if (dates.end) params.set("end", dates.end)

      try {
        const response = await fetch(`/api/npm?${params}`, { signal: controller.signal })
        const result = (await response.json()) as NpmStatsResponse | { error?: string }
        if (!response.ok || !("metadata" in result)) {
          throw new Error("error" in result ? result.error : "Unable to load this package.")
        }

        setData(result)
        setSelectedPackage(result.metadata.name)
        setQuery(result.metadata.name)
        setRange(nextRange)

        const browserParams = new URLSearchParams({ package: result.metadata.name, range: nextRange })
        if (nextRange === "custom") {
          browserParams.set("start", nextCustomStart)
          browserParams.set("end", nextCustomEnd)
        }
        window.history.replaceState(null, "", `?${browserParams}`)
      } catch (caughtError) {
        if (caughtError instanceof DOMException && caughtError.name === "AbortError") return
        setError(caughtError instanceof Error ? caughtError.message : "Unable to load this package.")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    const controller = new AbortController()
    statsAbortRef.current = controller
    const params = new URLSearchParams({ package: initialPackage })
    const dates = datesForPreset(initialRange, initialStart, initialEnd)
    if (dates.start) params.set("start", dates.start)
    if (dates.end) params.set("end", dates.end)

    void fetch(`/api/npm?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as NpmStatsResponse | { error?: string }
        if (!response.ok || !("metadata" in result)) {
          throw new Error("error" in result ? result.error : "Unable to load this package.")
        }
        return result
      })
      .then((result) => {
        setData(result)
        setSelectedPackage(result.metadata.name)
        setQuery(result.metadata.name)
      })
      .catch((caughtError: unknown) => {
        if (caughtError instanceof DOMException && caughtError.name === "AbortError") return
        setError(caughtError instanceof Error ? caughtError.message : "Unable to load this package.")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [initialEnd, initialPackage, initialRange, initialStart])

  useEffect(() => {
    if (!showSuggestions || query.trim().length < 2 || query === selectedPackage) return

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        })
        const result = (await response.json()) as { results?: SearchSuggestion[] }
        setSuggestions(result.results ?? [])
      } catch (caughtError) {
        if (!(caughtError instanceof DOMException && caughtError.name === "AbortError")) {
          setSuggestions([])
        }
      }
    }, 250)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [query, selectedPackage, showSuggestions])

  const chartPoints = useMemo(
    () => (data ? aggregateDownloads(data.downloads.points, grouping) : []),
    [data, grouping]
  )

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!query.trim()) return
    void loadStats(query, range, customStart, customEnd)
  }

  function selectRange(nextRange: RangePreset) {
    setRange(nextRange)
    if (nextRange !== "custom") void loadStats(selectedPackage, nextRange, customStart, customEnd)
  }

  function exportCsv() {
    if (!data) return
    const rows = ["period,downloads", ...chartPoints.map((point) => `${point.day},${point.downloads}`)]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${data.metadata.name.replace("/", "-")}-${grouping}-downloads.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function exportPng() {
    if (!data) return
    const canvas = chartExportRef.current?.querySelector("canvas")
    if (!canvas) return
    const link = document.createElement("a")
    link.href = canvas.toDataURL("image/png")
    link.download = `${data.metadata.name.replace("/", "-")}-${grouping}-downloads.png`
    link.click()
  }

  async function copyInstallCommand() {
    if (!data) return
    await navigator.clipboard.writeText(`npm install ${data.metadata.name}`)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <main className="min-h-screen bg-[#090909] text-zinc-100">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <header className="flex h-16 items-center justify-between border-b border-zinc-800">
          <Link href="/" className="flex items-center gap-2 font-mono text-sm font-medium" aria-label="npm chart stats home">
            <span className="text-violet-400">▰</span>
            npm chart stats
          </Link>
          <a
            href="https://github.com/npm/registry"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 text-xs text-zinc-600 transition-colors hover:text-zinc-300 sm:flex"
          >
            npm public data <ArrowUpRight className="size-3" />
          </a>
        </header>

        <section className="py-8 sm:py-10">
          <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">npm download history</h1>
              <p className="mt-1 text-sm text-zinc-500">Search a package. See how its downloads change over time.</p>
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
                    setSuggestions([])
                    setShowSuggestions(true)
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  aria-label="npm package name"
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="react, vite, @types/node…"
                  className="h-12 min-w-0 flex-1 bg-transparent font-mono text-sm text-zinc-100 outline-none placeholder:text-zinc-700"
                />
              </div>
              <Button
                type="submit"
                disabled={loading || !query.trim()}
                className="h-12 rounded-none border-l border-zinc-700 bg-zinc-100 px-5 text-zinc-950 hover:bg-white"
              >
                {loading ? <LoaderCircle className="animate-spin" /> : <Search />}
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
                      void loadStats(suggestion.name, range, customStart, customEnd)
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

        <section aria-live="polite">
          {loading ? <LoadingState /> : null}

          {!loading && error ? (
            <div className="border-y border-red-950 py-12 text-center">
              <PackageSearch className="mx-auto size-7 text-red-400" />
              <h2 className="mt-3 text-base font-medium">Package data could not be loaded</h2>
              <p className="mt-2 text-sm text-zinc-500">{error}</p>
              <Button className="mt-5" variant="outline" onClick={() => void loadStats(query, range, customStart, customEnd)}>
                Try again
              </Button>
            </div>
          ) : null}

          {!loading && data ? (
            <div>
              <div className="flex flex-col gap-5 border-t border-zinc-800 py-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="break-all font-mono text-xl font-medium text-zinc-50 sm:text-2xl">{data.metadata.name}</h2>
                    <span className="font-mono text-xs text-zinc-600">v{data.metadata.version}</span>
                    {data.metadata.deprecated ? <span className="border border-amber-800 px-2 py-0.5 font-mono text-[10px] text-amber-300">Deprecated</span> : null}
                  </div>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">{data.metadata.description}</p>
                  {data.metadata.deprecated ? <p className="mt-2 text-xs text-amber-300">{data.metadata.deprecated}</p> : null}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                    <a className="inline-flex items-center gap-1 text-violet-400 hover:text-violet-300" href={`https://www.npmjs.com/package/${encodeURIComponent(data.metadata.name)}`} target="_blank" rel="noreferrer">npm <ArrowUpRight className="size-3" /></a>
                    {data.metadata.repository ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.repository} target="_blank" rel="noreferrer">Repository <ArrowUpRight className="size-3" /></a> : null}
                    {data.metadata.homepage ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.homepage} target="_blank" rel="noreferrer">Homepage <ArrowUpRight className="size-3" /></a> : null}
                    {data.metadata.bugs ? <a className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200" href={data.metadata.bugs} target="_blank" rel="noreferrer">Issues <ArrowUpRight className="size-3" /></a> : null}
                  </div>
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

              <section className="border-y border-zinc-800 py-5 sm:py-7">
                <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                  <div>
                    <h2 className="text-base font-medium">Downloads over time</h2>
                    <p className="mt-1 font-mono text-[11px] text-zinc-600">{formatDate(data.downloads.start)} — {formatDate(data.downloads.end)} · UTC</p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap gap-1 border border-zinc-800 p-1">
                      {RANGES.map((item) => (
                        <button key={item.value} type="button" onClick={() => selectRange(item.value)} className={controlClass(range === item.value)}>
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" size="icon" className="border-zinc-800 bg-transparent text-zinc-500 hover:bg-zinc-900 hover:text-white" onClick={exportCsv} title="Download CSV" aria-label="Download CSV"><FileDown /></Button>
                      <Button type="button" variant="outline" size="icon" className="border-zinc-800 bg-transparent text-zinc-500 hover:bg-zinc-900 hover:text-white" onClick={exportPng} title="Download PNG" aria-label="Download PNG"><ImageDown /></Button>
                    </div>
                  </div>
                </div>

                {range === "custom" ? (
                  <div className="mb-5 flex flex-col gap-3 border border-zinc-800 p-3 sm:flex-row sm:items-end">
                    <label className="flex-1 font-mono text-[10px] uppercase tracking-wide text-zinc-600">Start date<input type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} className="mt-1.5 h-9 w-full border border-zinc-800 bg-black px-3 font-mono text-xs text-zinc-300 outline-none focus:border-zinc-600" /></label>
                    <label className="flex-1 font-mono text-[10px] uppercase tracking-wide text-zinc-600">End date<input type="date" value={customEnd} min={customStart} max={todayUtc()} onChange={(event) => setCustomEnd(event.target.value)} className="mt-1.5 h-9 w-full border border-zinc-800 bg-black px-3 font-mono text-xs text-zinc-300 outline-none focus:border-zinc-600" /></label>
                    <Button type="button" className="h-9 bg-zinc-100 text-zinc-950 hover:bg-white" onClick={() => void loadStats(selectedPackage, "custom", customStart, customEnd)}><CalendarDays /> Apply dates</Button>
                  </div>
                ) : null}

                <div className="mb-2 flex items-center justify-between gap-4">
                  <div className="flex gap-1" role="tablist" aria-label="Download grouping">
                    {GROUPINGS.map((item) => (
                      <button key={item.value} type="button" role="tab" aria-selected={grouping === item.value} onClick={() => setGrouping(item.value)} className={controlClass(grouping === item.value)}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="hidden font-mono text-[10px] text-zinc-700 sm:block">{formatNumber(chartPoints.length)} {grouping === "day" ? "points" : `${grouping}s`}</p>
                </div>

                <div ref={chartExportRef} className="overflow-hidden">
                  <DownloadsChart points={data.downloads.points} grouping={grouping} />
                </div>
                {range === "all" && data.downloads.start === "2015-01-10" ? (
                  <p className="mt-2 text-[11px] leading-5 text-zinc-700">“All time” begins January 10, 2015, the earliest daily download date exposed by npm’s public API.</p>
                ) : null}
              </section>

              <div className="grid py-2 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Total downloads" value={formatCompact(data.downloads.total)} detail={`${formatNumber(data.downloads.total)} in range`} />
                <Stat label="Daily average" value={formatCompact(Math.round(data.downloads.average))} detail={`Across ${formatNumber(data.downloads.points.length)} tracked days`} />
                <Stat label="Peak day" value={formatCompact(data.downloads.peak?.downloads ?? 0)} detail={data.downloads.peak ? formatDate(data.downloads.peak.day) : "No recorded downloads"} />
                <Stat label="Versions" value={formatNumber(data.metadata.versionCount)} detail={`Latest v${data.metadata.version}`} />
              </div>

              <PackageMetadata metadata={data.metadata} scores={data.scores} />
            </div>
          ) : null}
        </section>

        <footer className="mt-16 flex items-center justify-between border-t border-zinc-800 py-6 text-xs text-zinc-700">
          <span>npm chart stats</span>
          <span>Data from npm</span>
        </footer>
      </div>
    </main>
  )
}
