import { NextResponse } from "next/server"

import { getNpmStats, NpmStatsError } from "@/lib/npm-stats-server"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const response = await getNpmStats({
      packageName: url.searchParams.get("package") ?? "",
      start: url.searchParams.get("start") ?? undefined,
      end: url.searchParams.get("end") ?? undefined,
    })

    return NextResponse.json(response, {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    })
  } catch (error) {
    const status = error instanceof NpmStatsError ? error.status : 500
    const message = error instanceof Error ? error.message : "An unexpected error occurred."
    return NextResponse.json({ error: message }, { status })
  }
}
