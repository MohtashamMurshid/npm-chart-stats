"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { BAYER } from "@/components/dither-kit/dither-paint"
import { rgb, seedOfColor, type DitherColor } from "@/components/dither-kit/palette"
import { formatCompact, formatDate, formatNumber, type ChartDownloadPoint, type DownloadPoint } from "@/lib/npm-stats"

type Size = { width: number; height: number }
type Hover = { x: number; y: number; title: string; value: string } | null

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const
const BAR_PLOT = { left: 56, right: 12, top: 22, bottom: 42 } as const

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => {
      const rect = element.getBoundingClientRect()
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return { ref, size }
}

function prepareCanvas(canvas: HTMLCanvasElement, size: Size) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.max(1, Math.round(size.width * ratio))
  const height = Math.max(1, Math.round(size.height * ratio))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return null
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, size.width, size.height)
  context.imageSmoothingEnabled = false
  return context
}

function TooltipCard({ hover, width }: { hover: Hover; width: number }) {
  if (!hover) return null
  const left = Math.min(Math.max(hover.x, 90), Math.max(90, width - 90))
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-20 -translate-x-1/2 border border-zinc-700 bg-zinc-950/95 px-3 py-2 shadow-xl"
      style={{ left, top: Math.max(8, hover.y - 68) }}
    >
      <p className="whitespace-nowrap font-mono text-[10px] text-zinc-500">{hover.title}</p>
      <p className="mt-1 whitespace-nowrap font-mono text-xs text-zinc-100">{hover.value}</p>
    </div>
  )
}

function drawDitherRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: DitherColor,
  density: number
) {
  const seed = seedOfColor(color)
  const step = width < 5 ? 1 : 2
  for (let py = Math.floor(y); py < y + height; py += step) {
    for (let px = Math.floor(x); px < x + width; px += step) {
      const threshold = BAYER[Math.abs(py) & 3][Math.abs(px) & 3]
      context.fillStyle = rgb(seed.fill, 1, threshold <= density ? 0.9 : 0.18)
      context.fillRect(px, py, Math.min(step, x + width - px), Math.min(step, y + height - py))
    }
  }
}

function drawDitherPromotion(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: DitherColor
) {
  const seed = seedOfColor(color)
  const step = width < 5 ? 1 : 2
  const promotedAlpha = (0.9 - 0.18) / (1 - 0.18)
  context.fillStyle = rgb(seed.fill, 1, promotedAlpha)
  for (let py = Math.floor(y); py < y + height; py += step) {
    for (let px = Math.floor(x); px < x + width; px += step) {
      const threshold = BAYER[Math.abs(py) & 3][Math.abs(px) & 3]
      if (threshold <= 0.68 || threshold > 0.95) continue
      context.fillRect(px, py, Math.min(step, x + width - px), Math.min(step, y + height - py))
    }
  }
}

export function DitherBars({ data, color }: { data: ChartDownloadPoint[]; color: DitherColor }) {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hoverCanvasRef = useRef<HTMLCanvasElement>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [hover, setHover] = useState<Hover>(null)
  const plot = BAR_PLOT
  const max = Math.max(1, ...data.map((point) => point.downloads))
  const bars = useMemo(() => {
    const plotWidth = Math.max(1, size.width - plot.left - plot.right)
    const plotHeight = Math.max(1, size.height - plot.top - plot.bottom)
    const slot = plotWidth / Math.max(data.length, 1)
    const width = Math.max(1, Math.min(slot * 0.72, 22))
    return data.map((point, index) => {
      const height = (point.downloads / max) * plotHeight
      return {
        x: plot.left + slot * index + (slot - width) / 2,
        y: plot.top + plotHeight - height,
        width,
        height,
      }
    })
  }, [data, max, plot.bottom, plot.left, plot.right, plot.top, size.height, size.width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.width || !size.height) return
    const context = prepareCanvas(canvas, size)
    if (!context) return
    const plotHeight = Math.max(1, size.height - plot.top - plot.bottom)
    context.strokeStyle = "#27272a"
    context.lineWidth = 1
    for (let line = 0; line <= 4; line += 1) {
      const y = plot.top + (plotHeight * line) / 4
      context.beginPath()
      context.moveTo(plot.left, y + 0.5)
      context.lineTo(size.width - plot.right, y + 0.5)
      context.stroke()
    }
    bars.forEach((bar) => {
      drawDitherRect(context, bar.x, bar.y, bar.width, bar.height, color, 0.68)
    })
  }, [bars, color, plot.bottom, plot.left, plot.right, plot.top, size])

  useEffect(() => {
    const canvas = hoverCanvasRef.current
    if (!canvas || !size.width || !size.height) return
    const context = prepareCanvas(canvas, size)
    if (!context || hoverIndex === null) return
    const bar = bars[hoverIndex]
    if (bar) drawDitherPromotion(context, bar.x, bar.y, bar.width, bar.height, color)
  }, [bars, color, hoverIndex, size])

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!data.length) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const plotWidth = size.width - plot.left - plot.right
    if (x < plot.left || x > size.width - plot.right || y < plot.top || y > size.height - plot.bottom) {
      setHoverIndex(null)
      setHover(null)
      return
    }
    const index = Math.min(data.length - 1, Math.max(0, Math.floor(((x - plot.left) / plotWidth) * data.length)))
    const point = data[index]
    setHoverIndex(index)
    setHover({ x, y, title: point.label, value: `${formatNumber(point.downloads)} downloads` })
  }

  const labels = data.length ? [data[0], data[Math.floor((data.length - 1) / 2)], data.at(-1)!] : []
  return (
    <div ref={ref} className="relative h-[360px] sm:h-[520px]" onPointerMove={move} onPointerLeave={() => { setHover(null); setHoverIndex(null) }}>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <canvas ref={hoverCanvasRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
      <svg className="absolute inset-0 size-full overflow-visible" role="img" aria-label={`Bar chart of ${data.length} grouped download periods`}>
        {[0, 0.5, 1].map((fraction) => (
          <text key={fraction} x={plot.left - 8} y={plot.top + (size.height - plot.top - plot.bottom) * fraction} textAnchor="end" dominantBaseline="middle" className="fill-zinc-600 font-mono text-[10px]">{formatCompact(max * (1 - fraction))}</text>
        ))}
        {labels.map((point, index) => (
          <text key={`${point.day}-${index}`} x={plot.left + ((size.width - plot.left - plot.right) * index) / 2} y={size.height - 15} textAnchor={index === 0 ? "start" : index === 2 ? "end" : "middle"} className="fill-zinc-600 font-mono text-[10px]">{point.label}</text>
        ))}
        <text x={plot.left} y={14} className="fill-zinc-400 font-mono text-[10px] uppercase tracking-wider">Downloads</text>
      </svg>
      <TooltipCard hover={hover} width={size.width} />
    </div>
  )
}

export function DownloadHeatmap({ data, color }: { data: DownloadPoint[]; color: DitherColor }) {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<Hover>(null)
  const max = Math.max(1, ...data.map((point) => point.downloads))
  const startWeekday = data.length ? new Date(`${data[0].day}T00:00:00Z`).getUTCDay() : 0
  const weeks = Math.max(1, Math.ceil((startWeekday + data.length) / 7))
  const left = 36
  const top = 50
  const availableWidth = Math.max(1, size.width - left - 8)
  const availableHeight = Math.max(1, size.height - top - 34)
  const gap = weeks > 180 ? 0 : Math.min(2, availableWidth / (weeks * 2))
  const cellWidth = (availableWidth - gap * (weeks - 1)) / weeks
  const columnWidth = cellWidth + gap
  const cellHeight = Math.max(3, Math.min(22, (availableHeight - gap * 6) / 7))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.width || !size.height) return
    const context = prepareCanvas(canvas, size)
    if (!context) return
    data.forEach((point, index) => {
      const offset = startWeekday + index
      const column = Math.floor(offset / 7)
      const row = offset % 7
      const density = point.downloads === 0 ? 0.05 : 0.22 + 0.78 * Math.sqrt(point.downloads / max)
      drawDitherRect(context, left + column * columnWidth, top + row * (cellHeight + gap), cellWidth, cellHeight, color, density)
    })
  }, [cellHeight, cellWidth, color, columnWidth, data, gap, max, size, startWeekday])

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!data.length) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (x < left || x >= left + availableWidth || y < top || y >= top + 7 * (cellHeight + gap)) return setHover(null)
    // Use the full grid width for dense all-time views so subpixel cells still
    // resolve to the exact calendar week under the pointer.
    const column = gap === 0
      ? Math.min(weeks - 1, Math.floor(((x - left) / availableWidth) * weeks))
      : Math.floor((x - left) / columnWidth)
    const row = Math.floor((y - top) / (cellHeight + gap))
    const index = column * 7 + row - startWeekday
    const point = data[index]
    if (!point || row < 0 || row > 6) return setHover(null)
    setHover({ x, y, title: formatDate(point.day), value: `${formatNumber(point.downloads)} downloads` })
  }

  const yearLabels = data.reduce<Array<{ year: string; x: number }>>((labels, point, index) => {
    const year = point.day.slice(0, 4)
    if (labels.at(-1)?.year === year) return labels
    const column = Math.floor((startWeekday + index) / 7)
    labels.push({ year, x: left + column * columnWidth })
    return labels
  }, []).reduce<Array<{ year: string; x: number }>>((retained, label, index, labels) => {
    if (!retained.length || label.x - retained.at(-1)!.x >= 28) retained.push(label)
    else if (index === labels.length - 1) retained.splice(-1, 1, label)
    return retained
  }, [])
  return (
    <div ref={ref} className="relative h-[360px] sm:h-[520px]" onPointerMove={move} onPointerLeave={() => setHover(null)}>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <svg className="absolute inset-0 size-full" role="img" aria-label={`Daily download calendar heatmap from ${data[0]?.day ?? "the selected start"} to ${data.at(-1)?.day ?? "the selected end"}`}>
        <text x={left} y={18} className="fill-zinc-300 font-mono text-[10px] uppercase tracking-wider">Daily downloads · UTC</text>
        <text x={left} y={34} className="fill-zinc-600 font-mono text-[10px]">Every cell is one daily data point</text>
        {["Sun", "Tue", "Thu", "Sat"].map((day, index) => <text key={day} x={left - 8} y={top + index * 2 * (cellHeight + gap) + cellHeight / 2} textAnchor="end" dominantBaseline="middle" className="fill-zinc-600 font-mono text-[9px]">{day}</text>)}
        {yearLabels.map(({ year, x }) => <text key={year} x={x} y={size.height - 10} className="fill-zinc-600 font-mono text-[9px]">{year}</text>)}
      </svg>
      <TooltipCard hover={hover} width={size.width} />
    </div>
  )
}

export function WeekdayRadar({ data, color }: { data: DownloadPoint[]; color: DitherColor }) {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<Hover>(null)
  const totals = useMemo(() => {
    const values = Array(7).fill(0) as number[]
    data.forEach((point) => { values[new Date(`${point.day}T00:00:00Z`).getUTCDay()] += point.downloads })
    return values
  }, [data])
  const max = Math.max(1, ...totals)
  const center = { x: size.width / 2, y: size.height / 2 + 8 }
  const radius = Math.max(20, Math.min(size.width * 0.31, size.height * 0.36))
  const axisPoint = useCallback((index: number, scale = 1) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 7
    return { x: center.x + Math.cos(angle) * radius * scale, y: center.y + Math.sin(angle) * radius * scale }
  }, [center.x, center.y, radius])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.width || !size.height) return
    const context = prepareCanvas(canvas, size)
    if (!context) return
    context.strokeStyle = "#3f3f46"
    context.lineWidth = 1
    ;[0.25, 0.5, 0.75, 1].forEach((scale) => {
      context.beginPath()
      WEEKDAYS.forEach((_, index) => {
        const point = axisPoint(index, scale)
        if (index === 0) context.moveTo(point.x, point.y)
        else context.lineTo(point.x, point.y)
      })
      context.closePath()
      context.stroke()
    })
    WEEKDAYS.forEach((_, index) => {
      const point = axisPoint(index)
      context.beginPath()
      context.moveTo(center.x, center.y)
      context.lineTo(point.x, point.y)
      context.stroke()
    })
    const vertices = totals.map((value, index) => axisPoint(index, value / max))
    context.save()
    context.beginPath()
    vertices.forEach((point, index) => index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y))
    context.closePath()
    context.clip()
    drawDitherRect(context, center.x - radius, center.y - radius, radius * 2, radius * 2, color, 0.62)
    context.restore()
    context.strokeStyle = rgb(seedOfColor(color).line, 1, 0.9)
    context.lineWidth = 2
    context.beginPath()
    vertices.forEach((point, index) => index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y))
    context.closePath()
    context.stroke()
  }, [axisPoint, center.x, center.y, color, max, radius, size, totals])

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let nearest = 0
    let distance = Infinity
    WEEKDAYS.forEach((_, index) => {
      const point = axisPoint(index)
      const next = Math.hypot(x - point.x, y - point.y)
      if (next < distance) { distance = next; nearest = index }
    })
    if (distance > 70) return setHover(null)
    setHover({ x, y, title: `${WEEKDAYS[nearest]} · UTC`, value: `${formatNumber(totals[nearest])} downloads` })
  }

  return (
    <div ref={ref} className="relative h-[360px] sm:h-[520px]" onPointerMove={move} onPointerLeave={() => setHover(null)}>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <svg className="absolute inset-0 size-full overflow-visible" role="img" aria-label="Radar chart of downloads aggregated by UTC weekday, Sunday through Saturday">
        <text x={16} y={20} className="fill-zinc-300 font-mono text-[10px] uppercase tracking-wider">Downloads by UTC weekday</text>
        <circle cx={26} cy={39} r={4} fill="var(--chart-accent)" />
        <text x={38} y={42} className="fill-zinc-500 font-mono text-[10px]">Total downloads in selected range</text>
        {WEEKDAYS.map((day, index) => { const point = axisPoint(index, 1.14); return <text key={day} x={point.x} y={point.y} textAnchor="middle" dominantBaseline="middle" className="fill-zinc-400 font-mono text-[11px]">{day}<tspan x={point.x} dy="13" className="fill-zinc-600 text-[9px]">{formatCompact(totals[index])}</tspan></text> })}
      </svg>
      <TooltipCard hover={hover} width={size.width} />
    </div>
  )
}
