"use client"

import { Area } from "@/components/dither-kit/area"
import { AreaChart } from "@/components/dither-kit/area-chart"
import type { ChartConfig } from "@/components/dither-kit/chart-context"
import { Legend } from "@/components/dither-kit/legend"
import { Tooltip } from "@/components/dither-kit/tooltip"
import { XAxis } from "@/components/dither-kit/x-axis"
import { YAxis } from "@/components/dither-kit/y-axis"

const downloads = [
  { day: "Mon", weeklyDownloads: 184_200 },
  { day: "Tue", weeklyDownloads: 221_800 },
  { day: "Wed", weeklyDownloads: 208_400 },
  { day: "Thu", weeklyDownloads: 264_100 },
  { day: "Fri", weeklyDownloads: 291_600 },
  { day: "Sat", weeklyDownloads: 247_300 },
  { day: "Sun", weeklyDownloads: 318_900 },
]

const config = {
  weeklyDownloads: {
    label: "Downloads",
    color: "purple",
  },
} satisfies ChartConfig

const formatCompact = (value: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)

const formatDownloads = (value: number) =>
  new Intl.NumberFormat("en").format(value)

export function DownloadsChart() {
  return (
    <AreaChart
      data={downloads}
      config={config}
      bloom="aura"
      className="h-72"
    >
      <XAxis dataKey="day" />
      <YAxis tickFormatter={formatCompact} />
      <Legend />
      <Tooltip labelKey="day" valueFormatter={formatDownloads} />
      <Area dataKey="weeklyDownloads" variant="gradient" />
    </AreaChart>
  )
}
