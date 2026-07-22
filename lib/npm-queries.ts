import { queryOptions } from "@tanstack/react-query"

import type { NpmStatsResponse } from "@/lib/npm-stats"

export type SearchSuggestion = {
  name: string
  version?: string
  description?: string
}

class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  const result = (await response.json()) as T | { error?: string }

  if (!response.ok) {
    const possibleError = (result as { error?: unknown }).error
    const message =
      typeof possibleError === "string" ? possibleError : "Unable to load data from npm."
    throw new ApiRequestError(message, response.status)
  }

  return result as T
}

function retryServerErrors(failureCount: number, error: Error) {
  const isRetryable = !(error instanceof ApiRequestError) || error.status >= 500
  return isRetryable && failureCount < 2
}

export function npmStatsQueryOptions(
  packageName: string,
  dates: { start?: string; end?: string }
) {
  const normalizedPackage = packageName.trim()
  const params = new URLSearchParams({ package: normalizedPackage })
  if (dates.start) params.set("start", dates.start)
  if (dates.end) params.set("end", dates.end)

  return queryOptions({
    queryKey: ["npm-stats", normalizedPackage.toLowerCase(), dates.start ?? null, dates.end ?? null] as const,
    queryFn: ({ signal }) => fetchJson<NpmStatsResponse>(`/api/npm?${params}`, signal),
    retry: retryServerErrors,
  })
}

export function packageSearchQueryOptions(searchTerm: string) {
  const normalizedSearch = searchTerm.trim()

  return queryOptions({
    queryKey: ["package-search", normalizedSearch.toLowerCase()] as const,
    queryFn: async ({ signal }) => {
      const result = await fetchJson<{ results?: SearchSuggestion[] }>(
        `/api/search?q=${encodeURIComponent(normalizedSearch)}`,
        signal
      )
      return result.results ?? []
    },
    retry: retryServerErrors,
    staleTime: 60 * 60 * 1000,
  })
}
