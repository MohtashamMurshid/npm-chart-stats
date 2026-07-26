import {
  datesForRange,
  isChartColor,
  isChartRange,
  isDownloadGrouping,
  isValidIsoDay,
} from "@/lib/chart-options"
import { renderChartCard, renderChartError } from "@/lib/chart-card-svg"
import { todayUtc } from "@/lib/npm-stats"
import { getNpmStats, NpmStatsError } from "@/lib/npm-stats-server"

const SVG_HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "X-Content-Type-Options": "nosniff",
}

function chartError(message: string) {
  return new NpmStatsError(message, 400)
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const packageName = url.searchParams.get("package") ?? ""
    const requestedRange = url.searchParams.get("range") ?? "30d"
    const requestedGrouping = url.searchParams.get("group") ?? "day"
    const requestedColor = url.searchParams.get("color") ?? "green"
    const customStart = url.searchParams.get("start") ?? ""
    const customEnd = url.searchParams.get("end") ?? ""

    if (!isChartRange(requestedRange)) throw chartError("The chart range is invalid.")
    if (!isDownloadGrouping(requestedGrouping)) {
      throw chartError("The chart grouping is invalid.")
    }
    if (!isChartColor(requestedColor)) throw chartError("The chart color is invalid.")
    if (
      requestedRange === "custom" &&
      (!isValidIsoDay(customStart) || !isValidIsoDay(customEnd))
    ) {
      throw chartError("Custom charts require valid start and end dates.")
    }
    if (requestedRange === "custom" && customStart > customEnd) {
      throw chartError("The custom start date must be before the end date.")
    }
    if (requestedRange === "custom" && customEnd > todayUtc()) {
      throw chartError("The custom end date cannot be in the future.")
    }

    const dates = datesForRange(requestedRange, customStart, customEnd)
    const data = await getNpmStats({
      packageName,
      start: dates.start,
      end: dates.end,
    })
    const svg = renderChartCard({
      data,
      range: requestedRange,
      grouping: requestedGrouping,
      color: requestedColor,
    })

    return new Response(svg, {
      headers: {
        ...SVG_HEADERS,
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
        "X-Chart-Status": "ok",
      },
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred."
    const status = error instanceof NpmStatsError ? error.status : 500
    const requestUrl = new URL(request.url)
    const context = {
      status,
      package: requestUrl.searchParams.get("package")?.slice(0, 214) ?? "",
      range: requestUrl.searchParams.get("range") ?? "30d",
      group: requestUrl.searchParams.get("group") ?? "day",
      color: requestUrl.searchParams.get("color") ?? "green",
      error: message,
    }
    if (status >= 500) {
      console.error("Chart card request failed", context)
    } else {
      console.warn("Chart card request rejected", context)
    }
    return new Response(renderChartError(message), {
      headers: {
        ...SVG_HEADERS,
        "Cache-Control": "no-store",
        "X-Chart-Status": "error",
      },
    })
  }
}
