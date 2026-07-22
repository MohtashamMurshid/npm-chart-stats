"use client"

import { useMemo } from "react"

import { Area } from "@/components/dither-kit/area"
import { AreaChart } from "@/components/dither-kit/area-chart"
import type { ChartConfig } from "@/components/dither-kit/chart-context"
import { Grid } from "@/components/dither-kit/grid"
import { Legend } from "@/components/dither-kit/legend"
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

const config = {
  downloads: {
    label: "Downloads",
    color: "purple",
  },
} satisfies ChartConfig

export function DownloadsChart({
  points,
  grouping,
}: {
  points: DownloadPoint[]
  grouping: DownloadGrouping
}) {
  const downloads = useMemo(() => aggregateDownloads(points, grouping), [grouping, points])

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
