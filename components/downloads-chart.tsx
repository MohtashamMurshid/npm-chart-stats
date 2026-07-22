"use client"

import { useMemo } from "react"

import { Area, Line } from "@/components/dither-kit/area"
import { AreaChart, LineChart } from "@/components/dither-kit/area-chart"
import type { ChartConfig } from "@/components/dither-kit/chart-context"
import { Grid } from "@/components/dither-kit/grid"
import { Legend } from "@/components/dither-kit/legend"
import type { DitherColor } from "@/components/dither-kit/palette"
import { Tooltip } from "@/components/dither-kit/tooltip"
import { XAxis } from "@/components/dither-kit/x-axis"
import { YAxis } from "@/components/dither-kit/y-axis"
import {
  aggregateDownloads,
  formatCompact,
  formatNumber,
  type DownloadGrouping,
  type DownloadPoint,
} from "@/lib/npm-stats"

export function DownloadsChart({
  points,
  grouping,
  color,
  simplified,
}: {
  points: DownloadPoint[]
  grouping: DownloadGrouping
  color: DitherColor
  simplified: boolean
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
    return (
      <LineChart
        data={downloads}
        config={config}
        bloom="off"
        showSparkles={false}
        animationDuration={450}
        className="h-[280px] sm:h-[340px]"
      >
        <Grid horizontal strokeDasharray="1 0" />
        <XAxis dataKey="label" maxTicks={6} />
        <YAxis tickFormatter={formatCompact} />
        <Tooltip labelKey="label" valueFormatter={formatNumber} />
        <Line dataKey="downloads" variant="solid" />
      </LineChart>
    )
  }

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
