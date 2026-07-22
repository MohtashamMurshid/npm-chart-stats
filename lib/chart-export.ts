import type { ChartDownloadPoint, DownloadGrouping } from "@/lib/npm-stats"

export type ChartExportStat = {
  label: string
  value: string
  detail: string
}

type CsvExportOptions = {
  packageName: string
  start: string
  end: string
  grouping: DownloadGrouping
  points: ChartDownloadPoint[]
  total: number
}

type PngExportOptions = {
  chartRoot: HTMLElement
  packageName: string
  rangeLabel: string
  groupingLabel: string
  accent: string
  stats: ChartExportStat[]
}

const SVG_STYLE_PROPERTIES = [
  "color",
  "fill",
  "fill-opacity",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "letter-spacing",
  "opacity",
  "stroke",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "stroke-width",
  "text-transform",
] as const

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function exportFilename(
  packageName: string,
  start: string,
  end: string,
  grouping: DownloadGrouping,
  extension: "csv" | "png"
) {
  const safePackageName = packageName
    .replace(/^@/, "")
    .replaceAll("/", "-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
  return `${safePackageName}-${start}-to-${end}-${grouping}.${extension}`
}

export function buildDownloadsCsv({
  packageName,
  start,
  end,
  grouping,
  points,
  total,
}: CsvExportOptions) {
  const metadata = [
    `# Package: ${packageName}`,
    `# Range: ${start} to ${end}`,
    `# Grouping: ${grouping}`,
    `# Generated at: ${new Date().toISOString()}`,
    `# Total downloads: ${total}`,
  ]
  const rows = [
    "period,downloads",
    ...points.map((point) => `${csvCell(point.day)},${csvCell(point.downloads)}`),
  ]

  return new Blob([`\uFEFF${[...metadata, ...rows].join("\r\n")}\r\n`], {
    type: "text/csv;charset=utf-8",
  })
}

export function downloadFile(source: Blob | string, filename: string) {
  const objectUrl = source instanceof Blob ? URL.createObjectURL(source) : null
  const href = typeof source === "string" ? source : objectUrl
  if (!href) {
    throw new Error("The download file could not be created.")
  }
  const link = document.createElement("a")
  link.href = href
  link.download = filename
  link.style.display = "none"
  document.body.append(link)
  link.click()
  link.remove()

  if (objectUrl) {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
  }
}

function cloneSvgWithInlineStyles(source: SVGSVGElement) {
  const clone = source.cloneNode(true) as SVGSVGElement
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")

  const sourceElements = [source, ...source.querySelectorAll<SVGElement>("*")]
  const cloneElements = [clone, ...clone.querySelectorAll<SVGElement>("*")]

  sourceElements.forEach((sourceElement, index) => {
    const cloneElement = cloneElements[index]
    if (!cloneElement) return
    const computed = window.getComputedStyle(sourceElement)
    for (const property of SVG_STYLE_PROPERTIES) {
      cloneElement.style.setProperty(property, computed.getPropertyValue(property))
    }
  })

  const xAxisLabels = clone.querySelectorAll<SVGTextElement>(
    'text[dominant-baseline="hanging"]'
  )
  xAxisLabels.item(0)?.setAttribute("text-anchor", "start")
  xAxisLabels.item(xAxisLabels.length - 1)?.setAttribute("text-anchor", "end")

  return clone
}

async function svgToImage(source: SVGSVGElement) {
  const serialized = new XMLSerializer().serializeToString(cloneSvgWithInlineStyles(source))
  const url = URL.createObjectURL(new Blob([serialized], { type: "image/svg+xml;charset=utf-8" }))

  try {
    const image = new Image()
    image.decoding = "async"
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    color: string
    font: string
    align?: CanvasTextAlign
  }
) {
  context.fillStyle = options.color
  context.font = options.font
  context.textAlign = options.align ?? "left"
  context.fillText(text, x, y)
}

export async function composeBrandedChartPng({
  chartRoot,
  packageName,
  rangeLabel,
  groupingLabel,
  accent,
  stats,
}: PngExportOptions) {
  const seriesCanvas = chartRoot.querySelector("canvas")
  const svgLayers = Array.from(chartRoot.querySelectorAll<SVGSVGElement>("svg"))
  const frontSvg =
    chartRoot.querySelector<SVGSVGElement>('svg[role="img"]') ?? svgLayers.at(-1)
  if (!frontSvg) {
    throw new Error("The chart is not ready to export.")
  }

  const rootRect = chartRoot.getBoundingClientRect()
  if (rootRect.width <= 0 || rootRect.height <= 0) {
    throw new Error("The chart has no visible dimensions.")
  }

  const logicalWidth = Math.max(960, Math.min(1440, Math.round(rootRect.width)))
  const horizontalPadding = 48
  const headerHeight = 132
  const chartWidth = logicalWidth - horizontalPadding * 2
  const chartHeight = Math.round(chartWidth * (rootRect.height / rootRect.width))
  const statsHeight = 126
  const footerHeight = 54
  const logicalHeight = headerHeight + chartHeight + statsHeight + footerHeight
  const pixelRatio = 2
  const output = document.createElement("canvas")
  output.width = logicalWidth * pixelRatio
  output.height = logicalHeight * pixelRatio

  const context = output.getContext("2d")
  if (!context) {
    throw new Error("Your browser could not create the export image.")
  }

  context.scale(pixelRatio, pixelRatio)
  context.fillStyle = "#090909"
  context.fillRect(0, 0, logicalWidth, logicalHeight)

  const bodyFont = window.getComputedStyle(document.body).fontFamily
  const monoFont =
    window.getComputedStyle(chartRoot).getPropertyValue("--font-geist-mono").trim() ||
    "ui-monospace, SFMono-Regular, Menlo, monospace"

  context.fillStyle = accent
  context.fillRect(horizontalPadding, 32, 6, 52)
  drawText(context, packageName, horizontalPadding + 22, 60, {
    color: "#fafafa",
    font: `600 32px ${monoFont}`,
  })
  drawText(context, `${rangeLabel} · grouped by ${groupingLabel.toLowerCase()}`, horizontalPadding + 22, 88, {
    color: "#71717a",
    font: `14px ${bodyFont}`,
  })

  const chartX = horizontalPadding
  const chartY = headerHeight
  const chartScale = chartWidth / rootRect.width
  context.save()
  context.beginPath()
  context.rect(chartX, chartY, chartWidth, chartHeight)
  context.clip()

  const images = await Promise.all(svgLayers.map(svgToImage))
  for (let index = 0; index < svgLayers.length; index += 1) {
    const layer = svgLayers[index]
    if (layer === frontSvg) continue
    context.drawImage(images[index], chartX, chartY, chartWidth, chartHeight)
  }

  if (seriesCanvas) {
    const seriesRect = seriesCanvas.getBoundingClientRect()
    context.imageSmoothingEnabled = false
    context.drawImage(
      seriesCanvas,
      chartX + (seriesRect.left - rootRect.left) * chartScale,
      chartY + (seriesRect.top - rootRect.top) * chartScale,
      seriesRect.width * chartScale,
      seriesRect.height * chartScale
    )
    context.imageSmoothingEnabled = true
  }

  const frontIndex = svgLayers.indexOf(frontSvg)
  context.drawImage(images[frontIndex], chartX, chartY, chartWidth, chartHeight)
  context.restore()

  const statsY = headerHeight + chartHeight
  context.strokeStyle = "#27272a"
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(horizontalPadding, statsY + 14)
  context.lineTo(logicalWidth - horizontalPadding, statsY + 14)
  context.stroke()

  const statWidth = chartWidth / stats.length
  stats.forEach((stat, index) => {
    const x = horizontalPadding + index * statWidth
    if (index > 0) {
      context.beginPath()
      context.moveTo(x, statsY + 34)
      context.lineTo(x, statsY + 106)
      context.stroke()
    }
    drawText(context, stat.label.toUpperCase(), x + (index > 0 ? 20 : 0), statsY + 44, {
      color: "#71717a",
      font: `10px ${monoFont}`,
    })
    drawText(context, stat.value, x + (index > 0 ? 20 : 0), statsY + 75, {
      color: "#f4f4f5",
      font: `600 22px ${monoFont}`,
    })
    drawText(context, stat.detail, x + (index > 0 ? 20 : 0), statsY + 99, {
      color: "#52525b",
      font: `11px ${bodyFont}`,
    })
  })

  const footerY = logicalHeight - footerHeight
  context.strokeStyle = "#27272a"
  context.beginPath()
  context.moveTo(horizontalPadding, footerY)
  context.lineTo(logicalWidth - horizontalPadding, footerY)
  context.stroke()
  drawText(context, "▰  npm chart stats", horizontalPadding, footerY + 32, {
    color: accent,
    font: `12px ${monoFont}`,
  })
  drawText(context, "Data from npm", logicalWidth - horizontalPadding, footerY + 32, {
    color: "#52525b",
    font: `11px ${bodyFont}`,
    align: "right",
  })

  return output.toDataURL("image/png")
}
