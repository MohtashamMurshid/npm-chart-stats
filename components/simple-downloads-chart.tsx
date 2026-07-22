"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { formatCompact, formatNumber, type ChartDownloadPoint } from "@/lib/npm-stats"

export function SimpleDownloadsChart({ data }: { data: ChartDownloadPoint[] }) {
  return (
    <div
      className="h-[280px] w-full sm:h-[340px]"
      data-simple-chart="true"
      role="img"
      aria-label="Downloads over time"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart
          data={data}
          margin={{ top: 12, right: 12, bottom: 4, left: 0 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke="#27272a"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            minTickGap={48}
            tick={{ fill: "#71717a", fontSize: 11 }}
            tickMargin={12}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={formatCompact}
            tick={{ fill: "#71717a", fontSize: 11 }}
            tickMargin={8}
            width={56}
          />
          <Tooltip
            animationDuration={0}
            cursor={{ stroke: "#52525b", strokeWidth: 1 }}
            formatter={(value) => [formatNumber(Number(value)), "Downloads"]}
            contentStyle={{
              background: "#18181b",
              border: "1px solid #3f3f46",
              borderRadius: 6,
              color: "#f4f4f5",
              fontSize: 12,
            }}
            itemStyle={{ color: "var(--chart-accent)" }}
            labelStyle={{ color: "#a1a1aa", marginBottom: 4 }}
          />
          <Line
            type="linear"
            dataKey="downloads"
            name="Downloads"
            stroke="var(--chart-accent)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: "var(--chart-accent)", stroke: "#09090b", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
