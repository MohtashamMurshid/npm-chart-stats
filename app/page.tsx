import { DownloadsChart } from "@/components/downloads-chart"

export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-950 px-5 py-16 text-zinc-50 sm:px-8">
      <section className="mx-auto w-full max-w-3xl" aria-labelledby="chart-title">
        <div className="mb-8">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.24em] text-purple-300">
            npm chart stats
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 id="chart-title" className="text-3xl font-semibold tracking-tight">
                Downloads over time
              </h1>
              <p className="mt-2 text-sm text-zinc-400">
                A seven-day view of package activity.
              </p>
            </div>
            <p className="font-mono text-xs text-zinc-500">Last 7 days</p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4 shadow-2xl shadow-purple-950/30 sm:p-6">
          <DownloadsChart />
        </div>
      </section>
    </main>
  )
}
