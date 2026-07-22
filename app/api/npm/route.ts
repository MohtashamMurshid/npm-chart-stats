import { NextResponse } from "next/server"

import {
  NPM_DOWNLOADS_EPOCH,
  type DownloadPoint,
  type NpmStatsResponse,
  type PackageMetadata,
  type PackagePerson,
  shiftUtcDay,
  todayUtc,
} from "@/lib/npm-stats"

const PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i
const ISO_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DOWNLOAD_CHUNK_DAYS = 500

type RegistryPerson = {
  name?: string
  username?: string
  email?: string
  url?: string
}

type RegistryVersion = {
  name?: string
  version?: string
  description?: string
  license?: string | { type?: string }
  deprecated?: string
  homepage?: string
  repository?: string | { url?: string }
  bugs?: string | { url?: string }
  author?: RegistryPerson | string
  maintainers?: RegistryPerson[]
  keywords?: string[] | string
  engines?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  dist?: { unpackedSize?: number; fileCount?: number }
  _npmUser?: RegistryPerson
  _npmVersion?: string
  _nodeVersion?: string
}

type AbbreviatedPackument = {
  name: string
  modified?: string
  "dist-tags"?: Record<string, string>
  versions?: Record<string, RegistryVersion>
}

type SearchResponse = {
  objects?: Array<{
    package?: { name?: string; date?: string }
    score?: {
      final?: number
      detail?: {
        quality?: number
        popularity?: number
        maintenance?: number
      }
    }
  }>
}

type RangeResponse = {
  downloads?: DownloadPoint[]
  error?: string
}

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

function dayToTime(day: string) {
  return new Date(`${day}T00:00:00.000Z`).getTime()
}

function validDay(value: string | null) {
  if (!value || !ISO_DAY_PATTERN.test(value)) return false
  return !Number.isNaN(dayToTime(value))
}

function laterDay(...days: Array<string | undefined>) {
  return days.filter(Boolean).sort().at(-1) as string
}

function earlierDay(...days: Array<string | undefined>) {
  return days.filter(Boolean).sort().at(0) as string
}

function normalizeUrl(value?: string | { url?: string }) {
  const raw = typeof value === "string" ? value : value?.url
  if (!raw) return undefined
  return raw
    .replace(/^git\+/, "")
    .replace(/^git:\/\/github\.com\//, "https://github.com/")
    .replace(/\.git$/, "")
}

function normalizeLicense(value?: string | { type?: string }) {
  return typeof value === "string" ? value : value?.type ?? "Not provided"
}

function normalizePerson(value?: RegistryPerson | string): PackagePerson | undefined {
  if (!value) return undefined
  if (typeof value === "string") return { name: value }
  const name = value.name ?? value.username ?? value.email
  if (!name) return undefined
  return { name, email: value.email, url: value.url }
}

function normalizeKeywords(value?: string[] | string) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (!value) return []
  return value.split(/[ ,]+/).filter(Boolean)
}

function buildMetadata(
  packument: AbbreviatedPackument,
  latest: RegistryVersion,
  lastPublished?: string
): PackageMetadata {
  const distTags = packument["dist-tags"] ?? {}
  const version = latest.version ?? distTags.latest ?? Object.keys(packument.versions ?? {}).at(-1) ?? "Unknown"
  const people = latest.maintainers ?? []
  const recentVersions = Object.keys(packument.versions ?? {})
    .slice(-12)
    .reverse()
    .slice(0, 12)
    .map((publishedVersion) => ({
      version: publishedVersion,
      published: publishedVersion === version ? lastPublished : undefined,
    }))

  return {
    name: packument.name,
    version,
    description: latest.description ?? "No description provided.",
    license: normalizeLicense(latest.license),
    deprecated: latest.deprecated,
    homepage: latest.homepage,
    repository: normalizeUrl(latest.repository),
    bugs: normalizeUrl(latest.bugs),
    author: normalizePerson(latest.author),
    publisher: normalizePerson(latest._npmUser),
    maintainers: people.map(normalizePerson).filter((person): person is PackagePerson => Boolean(person)),
    keywords: normalizeKeywords(latest.keywords),
    modified: packument.modified,
    lastPublished,
    versionCount: Object.keys(packument.versions ?? {}).length,
    recentVersions,
    distTags,
    engines: latest.engines ?? {},
    dependencies: latest.dependencies ?? {},
    devDependencies: latest.devDependencies ?? {},
    peerDependencies: latest.peerDependencies ?? {},
    optionalDependencies: latest.optionalDependencies ?? {},
    unpackedSize: latest.dist?.unpackedSize,
    fileCount: latest.dist?.fileCount,
    npmVersion: latest._npmVersion,
    nodeVersion: latest._nodeVersion,
  }
}

function dateChunks(start: string, end: string) {
  const chunks: Array<{ start: string; end: string }> = []
  let cursor = start

  while (cursor <= end) {
    const chunkEnd = earlierDay(shiftUtcDay(cursor, DOWNLOAD_CHUNK_DAYS - 1), end)
    chunks.push({ start: cursor, end: chunkEnd })
    cursor = shiftUtcDay(chunkEnd, 1)
  }

  return chunks
}

async function fetchJson<T>(url: string, notFoundMessage: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  })

  if (response.status === 404) throw new ApiError(notFoundMessage, 404)
  if (!response.ok) {
    throw new ApiError("npm is temporarily unavailable. Please try again.", 502)
  }

  return response.json() as Promise<T>
}

async function fetchAbbreviatedPackument(packageName: string) {
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`, {
    cache: "no-store",
    headers: {
      Accept: "application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8",
    },
  })
  if (response.status === 404) {
    throw new ApiError(`The package “${packageName}” was not found on npm.`, 404)
  }
  if (!response.ok) {
    throw new ApiError("npm is temporarily unavailable. Please try again.", 502)
  }
  return response.json() as Promise<AbbreviatedPackument>
}

async function fetchDownloadRange(packageName: string, start: string, end: string) {
  const encodedName = encodeURIComponent(packageName)
  const range = await fetchJson<RangeResponse>(
    `https://api.npmjs.org/downloads/range/${start}:${end}/${encodedName}`,
    `No download history was found for ${packageName}.`
  )
  if (range.error) throw new ApiError(range.error, 502)
  return range.downloads ?? []
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const packageName = url.searchParams.get("package")?.trim() ?? ""
    const requestedStart = url.searchParams.get("start")
    const requestedEnd = url.searchParams.get("end")

    if (!packageName || packageName.length > 214 || !PACKAGE_NAME_PATTERN.test(packageName)) {
      throw new ApiError("Enter a valid npm package name.", 400)
    }
    if (requestedStart && !validDay(requestedStart)) {
      throw new ApiError("The start date is invalid.", 400)
    }
    if (requestedEnd && !validDay(requestedEnd)) {
      throw new ApiError("The end date is invalid.", 400)
    }

    const encodedName = encodeURIComponent(packageName)
    const [packument, latest, search] = await Promise.all([
      fetchAbbreviatedPackument(packageName),
      fetchJson<RegistryVersion>(
        `https://registry.npmjs.org/${encodedName}/latest`,
        `The package “${packageName}” was not found on npm.`
      ),
      fetchJson<SearchResponse>(
        `https://registry.npmjs.org/-/v1/search?text=${encodedName}&size=20`,
        "Package score data was not found."
      ).catch(() => ({ objects: [] })),
    ])

    const exactSearchResult = search.objects?.find(
      (result) => result.package?.name?.toLowerCase() === packageName.toLowerCase()
    )
    const metadata = buildMetadata(packument, latest, exactSearchResult?.package?.date)
    const today = todayUtc()
    const createdDay = metadata.created?.slice(0, 10)
    const start = laterDay(requestedStart ?? createdDay, NPM_DOWNLOADS_EPOCH)
    const end = earlierDay(requestedEnd ?? today, today)

    if (start > end) {
      throw new ApiError("The start date must be before the end date.", 400)
    }

    const chunkResults = await Promise.all(
      dateChunks(start, end).map((chunk) =>
        fetchDownloadRange(packageName, chunk.start, chunk.end)
      )
    )
    const pointMap = new Map<string, number>()
    for (const point of chunkResults.flat()) {
      pointMap.set(point.day, point.downloads)
    }
    const allPoints = Array.from(pointMap, ([day, downloads]) => ({ day, downloads })).sort((a, b) =>
      a.day.localeCompare(b.day)
    )
    const firstActiveDay = allPoints.findIndex((point) => point.downloads > 0)
    const points = !requestedStart && firstActiveDay > 0 ? allPoints.slice(firstActiveDay) : allPoints

    let total = 0
    let peak: DownloadPoint | null = null
    for (const point of points) {
      total += point.downloads
      if (!peak || point.downloads > peak.downloads) peak = point
    }

    const detail = exactSearchResult?.score?.detail
    const scores = detail
      ? {
          final:
            ((detail.quality ?? 0) + (detail.popularity ?? 0) + (detail.maintenance ?? 0)) /
            3,
          quality: detail.quality ?? 0,
          popularity: detail.popularity ?? 0,
          maintenance: detail.maintenance ?? 0,
        }
      : undefined

    const response: NpmStatsResponse = {
      metadata,
      scores,
      downloads: {
        start: points[0]?.day ?? start,
        end: points.at(-1)?.day ?? end,
        points,
        total,
        average: points.length ? total / points.length : 0,
        peak,
      },
    }

    return NextResponse.json(response, {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    })
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500
    const message = error instanceof Error ? error.message : "An unexpected error occurred."
    return NextResponse.json({ error: message }, { status })
  }
}
