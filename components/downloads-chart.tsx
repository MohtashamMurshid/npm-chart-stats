"use client"

import { useMemo } from "react"
import dynamic from "next/dynamic"

import { Area } from "@/components/dither-kit/area"
import { AreaChart } from "@/components/dither-kit/area-chart"
import type { ChartConfig } from "@/components/dither-kit/chart-context"
import { Grid } from "@/components/dither-kit/grid"
import { Legend } from "@/components/dither-kit/legend"
import type { DitherColor } from "@/components/dither-kit/palette"
import { Tooltip } from "@/components/dither-kit/tooltip"
import { XAxis } from "@/components/dither-kit/x-axis"
import { YAxis } from "@/components/dither-kit/y-axis"
import { DitherBars, DownloadHeatmap, WeekdayRadar } from "@/components/chart-lab-modes"
import {
  aggregateDownloads,
  formatCompact,
  formatNumber,
  type DownloadGrouping,
  type DownloadPoint,
} from "@/lib/npm-stats"

const SimpleDownloadsChart = dynamic(
  () =>
    import("@/components/simple-downloads-chart").then(
      (module) => module.SimpleDownloadsChart
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-[280px] animate-pulse bg-zinc-900/50 sm:h-[340px]"
        role="status"
        aria-label="Loading simplified chart"
      />
    ),
  }
)

export function DownloadsChart({
  points,
  grouping,
  color,
  simplified,
  mode = "area",
}: {
  points: DownloadPoint[]
  grouping: DownloadGrouping
  color: DitherColor
  simplified: boolean
  mode?: ChartMode
}) {
  const downloads = useMemo(() => aggregateDownloads(points, grouping), [grouping, points])
  const config = useMemo(
    () =>
      ({
        downloads: {
          label: "Downloads",
          color,
        },
      }) satisfies ChartConfig,
    [color]
  )

  if (simplified) {
    return <SimpleDownloadsChart data={downloads} />
  }

  if (mode === "bars") return <DitherBars data={downloads} color={color} />
  if (mode === "heatmap") return <DownloadHeatmap data={points} color={color} />
  if (mode === "radar") return <WeekdayRadar data={points} color={color} />

  return (
    <AreaChart
      data={downloads}
      config={config}
      bloom="off"
      className="h-[360px] sm:h-[520px]"
    >
      <Grid horizontal />
      <XAxis dataKey="label" maxTicks={6} />
      <YAxis tickFormatter={formatCompact} />
      <Legend />
      <Tooltip labelKey="label" valueFormatter={formatNumber} />
      <Area dataKey="downloads" variant="solid" />
    </AreaChart>
  )
}

export type ChartMode = "area" | "bars" | "heatmap" | "radar"
