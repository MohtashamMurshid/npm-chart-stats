import { NpmStatsDashboard } from "@/components/npm-stats-dashboard"
import {
  isChartColor,
  isChartRange,
  isDownloadGrouping,
  isValidIsoDay,
  type ChartColor,
} from "@/lib/chart-options"
import { shiftUtcDay, todayUtc } from "@/lib/npm-stats"

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const packageName = typeof params.package === "string" ? params.package : "react"
  const requestedRange = typeof params.range === "string" ? params.range : "all"
  const range = isChartRange(requestedRange) ? requestedRange : "all"
  const currentDay = todayUtc()
  const requestedEnd = typeof params.end === "string" ? params.end : undefined
  const end =
    isValidIsoDay(requestedEnd) && requestedEnd <= currentDay
      ? requestedEnd
      : currentDay
  const requestedStart = typeof params.start === "string" ? params.start : undefined
  const start =
    isValidIsoDay(requestedStart) && requestedStart <= end
      ? requestedStart
      : shiftUtcDay(end, -29)
  const requestedGrouping = typeof params.group === "string" ? params.group : undefined
  const grouping = isDownloadGrouping(requestedGrouping) ? requestedGrouping : "day"
  const requestedColor = typeof params.color === "string" ? params.color : undefined
  const initialColor: ChartColor | undefined = isChartColor(requestedColor)
    ? requestedColor
    : undefined

  return (
    <NpmStatsDashboard
      initialPackage={packageName}
      initialRange={range}
      initialStart={start}
      initialEnd={end}
      initialGrouping={grouping}
      initialColor={initialColor}
    />
  )
}
