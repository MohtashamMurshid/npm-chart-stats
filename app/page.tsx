import { NpmStatsDashboard } from "@/components/npm-stats-dashboard"
import { shiftUtcDay, todayUtc } from "@/lib/npm-stats"

type RangePreset = "all" | "7d" | "30d" | "1y" | "custom"

const VALID_RANGES = new Set<RangePreset>(["all", "7d", "30d", "1y", "custom"])

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const packageName = typeof params.package === "string" ? params.package : "react"
  const requestedRange = typeof params.range === "string" ? params.range : "all"
  const range = VALID_RANGES.has(requestedRange as RangePreset)
    ? (requestedRange as RangePreset)
    : "all"
  const end = typeof params.end === "string" ? params.end : todayUtc()
  const start = typeof params.start === "string" ? params.start : shiftUtcDay(end, -29)

  return (
    <NpmStatsDashboard
      initialPackage={packageName}
      initialRange={range}
      initialStart={start}
      initialEnd={end}
    />
  )
}
