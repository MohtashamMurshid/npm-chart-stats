# npm chart stats

An interactive dashboard for exploring npm package download history, release metadata, dependencies, maintainers, and registry health signals.

[Open the live app](https://npm-chart-stats.vercel.app) · [View the source](https://github.com/MohtashamMurshid/npm-chart-stats)

## Features

- Search npm packages with autocomplete suggestions.
- Explore all-time, yearly, monthly, weekly, or custom download ranges.
- Group download data by day, week, month, or year.
- Switch chart colors or enable a simplified line-chart view.
- Inspect versions, maintainers, dependencies, package size, and npm quality scores.
- Export the current chart as CSV or PNG and share searches through the URL.
- Embed a live, branded download graph in any GitHub README.

## Embed a chart in a GitHub README

Choose a package, range, grouping, and color in the dashboard, then select the
share button beside the CSV and PNG controls. The share panel previews the card
and copies ready-to-paste Markdown.

```md
[![react npm download statistics](https://npm-chart-stats.vercel.app/api/chart?package=react&range=30d&group=day&color=green)](https://npm-chart-stats.vercel.app/?package=react&range=30d&group=day&color=green)
```

The public card endpoint is `GET /api/chart` and returns a 1200 × 630 SVG:

| Parameter | Values | Default |
| --- | --- | --- |
| `package` | Any valid npm package name, including scoped packages | Required |
| `range` | `7d`, `30d`, `1y`, `all`, or `custom` | `30d` |
| `group` | `day`, `week`, `month`, or `year` | `day` |
| `color` | `green`, `blue`, `orange`, `red`, `pink`, or `purple` | `green` |
| `start` | `YYYY-MM-DD`; required with `range=custom` | — |
| `end` | `YYYY-MM-DD`; required with `range=custom` | — |

Preset ranges roll forward automatically. Custom ranges remain fixed, and cards
refresh their npm data hourly. GitHub proxies README images and may continue to
show an older cached copy for a while after this app has refreshed it.

## Tech stack

- [Next.js 16](https://nextjs.org/) with the App Router
- [React 19](https://react.dev/) and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- A custom canvas-based dither chart renderer using D3 scales and shapes
- A server-rendered SVG card endpoint for GitHub README embeds
- [Base UI](https://base-ui.com/) primitives and [Lucide](https://lucide.dev/) icons

## Run locally

Requirements: Node.js 20 or newer and [pnpm](https://pnpm.io/).

```bash
git clone https://github.com/MohtashamMurshid/npm-chart-stats.git
cd npm-chart-stats
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). No environment variables are required.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local development server |
| `pnpm lint` | Run ESLint |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |

## How it works

The app exposes three server routes:

- `GET /api/search?q=react` returns npm package suggestions.
- `GET /api/npm?package=react&start=2026-01-01&end=2026-01-31` combines registry metadata, npm search scores, and download history.
- `GET /api/chart?package=react&range=30d` renders a cached README card from the same normalized data.

Long download ranges are split into smaller upstream requests, then merged into one response. The dashboard aggregates those daily points for its week and month views. Data comes from the public [npm registry](https://registry.npmjs.org/) and [npm downloads API](https://github.com/npm/registry/blob/main/docs/download-counts.md).

## Project structure

```text
app/
  api/                  npm data proxy and normalization routes
  page.tsx              dashboard entry point
components/
  dither-kit/           custom chart primitives and canvas renderer
  npm-stats-dashboard.tsx
lib/
  npm-stats.ts          shared types, formatting, and aggregation
```

## Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/MohtashamMurshid/npm-chart-stats)

The app needs no environment variables for a standard Vercel deployment.
