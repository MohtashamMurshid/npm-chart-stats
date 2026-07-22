import { NextResponse } from "next/server"

type RegistrySearchResponse = {
  objects?: Array<{
    package?: {
      name?: string
      version?: string
      description?: string
    }
  }>
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? ""
  if (query.length < 2) return NextResponse.json({ results: [] })

  try {
    const response = await fetch(
      `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=7`,
      { next: { revalidate: 3600 } }
    )
    if (!response.ok) throw new Error("Search failed")
    const data = (await response.json()) as RegistrySearchResponse
    const results = (data.objects ?? []).flatMap((result) => {
      const item = result.package
      if (!item?.name) return []
      return [{ name: item.name, version: item.version, description: item.description }]
    })
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } }
    )
  } catch {
    return NextResponse.json({ results: [] })
  }
}
