import { formatBytes, formatDate, formatNumber, type PackageMetadata as PackageMetadataType, type PackageScores } from "@/lib/npm-stats"

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-zinc-800 py-6 sm:py-8">
      <div className="grid gap-5 lg:grid-cols-[220px_1fr] lg:gap-10">
        <div>
          <h3 className="text-sm font-medium text-zinc-200">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-zinc-600">{description}</p>
        </div>
        {children}
      </div>
    </section>
  )
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border-t border-zinc-900 py-3 first:border-t-0 first:pt-0 sm:[&:nth-child(2)]:border-t-0 sm:[&:nth-child(2)]:pt-0">
      <dt className="text-xs text-zinc-600">{label}</dt>
      <dd className="mt-1 break-words text-sm text-zinc-300">{value}</dd>
    </div>
  )
}

function DependencyList({ title, dependencies, defaultOpen = false }: { title: string; dependencies: Record<string, string>; defaultOpen?: boolean }) {
  const entries = Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b))
  return (
    <details open={defaultOpen && entries.length > 0} className="group border-t border-zinc-800 first:border-t-0">
      <summary className="flex cursor-pointer list-none items-center justify-between py-3 text-sm text-zinc-300 marker:content-none">
        <span>{title}</span>
        <span className="font-mono text-[11px] tabular-nums text-zinc-600">{entries.length}</span>
      </summary>
      {entries.length ? (
        <div className="max-h-64 overflow-y-auto border-t border-zinc-900 py-1">
          {entries.map(([name, version]) => (
            <div key={name} className="flex items-baseline justify-between gap-3 py-2">
              <a href={`https://www.npmjs.com/package/${encodeURIComponent(name)}`} target="_blank" rel="noreferrer" className="truncate font-mono text-xs text-[var(--chart-accent)] hover:text-[var(--chart-accent-hover)]">{name}</a>
              <span className="shrink-0 font-mono text-[11px] text-zinc-600">{version}</span>
            </div>
          ))}
        </div>
      ) : null}
    </details>
  )
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const percentage = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-500">{label}</span>
        <span className="font-mono text-xs tabular-nums text-zinc-300">{percentage}</span>
      </div>
      <div className="h-px bg-zinc-800">
        <div className="h-px bg-[var(--chart-accent)]" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  )
}

export function PackageMetadata({ metadata, scores }: { metadata: PackageMetadataType; scores?: PackageScores }) {
  const people = metadata.maintainers
  const distTags = Object.entries(metadata.distTags)
  const engines = Object.entries(metadata.engines)

  return (
    <div className="mt-8">
      <div className="pb-4">
        <h2 className="text-lg font-medium">Package metadata</h2>
        <p className="mt-1 text-sm text-zinc-600">Registry details, dependencies, and release information.</p>
      </div>

      <Section title="Package details" description="Information from the latest registry manifest.">
        <dl className="grid gap-x-10 sm:grid-cols-2">
          <Detail label="Latest version" value={metadata.version} />
          <Detail label="License" value={metadata.license} />
          <Detail label="Registry modified" value={formatDate(metadata.modified)} />
          <Detail label="Last published" value={formatDate(metadata.lastPublished)} />
          <Detail label="Versions" value={formatNumber(metadata.versionCount)} />
          <Detail label="Unpacked size" value={formatBytes(metadata.unpackedSize)} />
          <Detail label="Files" value={metadata.fileCount == null ? "Not provided" : formatNumber(metadata.fileCount)} />
          <Detail label="npm used to publish" value={metadata.npmVersion ?? "Not provided"} />
        </dl>
      </Section>

      <Section title="Health signals" description="npm search scores, not a security rating.">
        {scores ? (
          <div className="grid gap-6 sm:grid-cols-2">
            <ScoreBar label="Composite" value={scores.final} />
            <ScoreBar label="Quality" value={scores.quality} />
            <ScoreBar label="Popularity" value={scores.popularity} />
            <ScoreBar label="Maintenance" value={scores.maintenance} />
          </div>
        ) : <p className="text-sm text-zinc-600">npm did not return search scores for this package.</p>}
      </Section>

      <Section title="Dependencies" description="Packages declared by the latest release.">
        <div>
          <DependencyList title="Dependencies" dependencies={metadata.dependencies} defaultOpen />
          <DependencyList title="Peer dependencies" dependencies={metadata.peerDependencies} />
          <DependencyList title="Optional dependencies" dependencies={metadata.optionalDependencies} />
          <DependencyList title="Development dependencies" dependencies={metadata.devDependencies} />
        </div>
      </Section>

      <Section title="People" description="Package authorship and maintenance.">
        <dl className="grid gap-x-10 sm:grid-cols-2">
          <Detail label="Author" value={metadata.author?.name ?? "Not provided"} />
          <Detail label="Latest publisher" value={metadata.publisher?.name ?? "Not provided"} />
          <Detail label={`Maintainers (${people.length})`} value={people.length ? people.map((person) => person.name).join(" · ") : "Not provided"} />
        </dl>
      </Section>

      <Section title="Tags & runtime" description="Distribution labels and engine requirements.">
        <dl className="grid gap-x-10 sm:grid-cols-2">
          <Detail label="Distribution tags" value={distTags.length ? distTags.map(([tag, version]) => `${tag}: ${version}`).join(" · ") : "Not provided"} />
          <Detail label="Engines" value={engines.length ? engines.map(([engine, value]) => `${engine} ${value}`).join(" · ") : "Not provided"} />
          <Detail label={`Keywords (${metadata.keywords.length})`} value={metadata.keywords.length ? metadata.keywords.join(" · ") : "Not provided"} />
        </dl>
      </Section>

      <Section title="Recent releases" description="The latest published package versions.">
        <div className="max-h-72 overflow-y-auto">
          {metadata.recentVersions.map((release, index) => (
            <div key={release.version} className="flex items-center justify-between gap-4 border-t border-zinc-900 py-2.5 first:border-t-0 first:pt-0">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`size-1 shrink-0 ${index === 0 ? "bg-[var(--chart-accent)]" : "bg-zinc-700"}`} />
                <span className="truncate font-mono text-xs text-zinc-300">{release.version}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-zinc-600">{release.published ? formatDate(release.published) : "Date unavailable"}</span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
