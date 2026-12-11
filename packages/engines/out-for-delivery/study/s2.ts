// Study S2, "Fixed is not shipped": merged fixes in well known projects, and the days from the merge to the first full
// release that holds the fix, and to the registry. Every route is found by the app's own engine (the same code that runs
// in Jira), so this study also runs the engine on 300 real cases. Read only.
//   npx esbuild study/s2.ts --bundle --platform=node --format=esm --outfile=<scratch>/s2.mjs && node <scratch>/s2.mjs <cacheDir> <outDir>
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, type Route } from '../src/index';
import { reader, quantile, days, pct, writeJson, csv } from './common';

const [cacheDir, outDir] = process.argv.slice(2);
const NOW = new Date();
const PER_PROJECT = 5;
const WINDOW = '2026-05-01..2026-09-30';
const logFile = join(outDir, 's2-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };

type Pkg = { system: 'npm' | 'pypi'; name: string };
const npm = (name: string): Pkg => ({ system: 'npm', name });
const pypi = (name: string): Pkg => ({ system: 'pypi', name });
const PROJECTS: [string, Pkg][] = [
  ['vitejs/vite', npm('vite')], ['vercel/next.js', npm('next')], ['facebook/react', npm('react')], ['vuejs/core', npm('vue')],
  ['sveltejs/svelte', npm('svelte')], ['webpack/webpack', npm('webpack')], ['eslint/eslint', npm('eslint')], ['prettier/prettier', npm('prettier')],
  ['axios/axios', npm('axios')], ['expressjs/express', npm('express')], ['TanStack/query', npm('@tanstack/query-core')], ['tailwindlabs/tailwindcss', npm('tailwindcss')],
  ['pnpm/pnpm', npm('pnpm')], ['microsoft/TypeScript', npm('typescript')], ['nestjs/nest', npm('@nestjs/core')], ['angular/angular', npm('@angular/core')],
  ['remix-run/react-router', npm('react-router')], ['vitest-dev/vitest', npm('vitest')], ['jestjs/jest', npm('jest')], ['babel/babel', npm('@babel/core')],
  ['rollup/rollup', npm('rollup')], ['evanw/esbuild', npm('esbuild')], ['mui/material-ui', npm('@mui/material')], ['storybookjs/storybook', npm('storybook')],
  ['prisma/prisma', npm('prisma')], ['trpc/trpc', npm('@trpc/server')], ['colinhacks/zod', npm('zod')], ['date-fns/date-fns', npm('date-fns')],
  ['socketio/socket.io', npm('socket.io')], ['fastify/fastify', npm('fastify')], ['nuxt/nuxt', npm('nuxt')], ['withastro/astro', npm('astro')],
  ['apollographql/apollo-client', npm('@apollo/client')], ['mswjs/msw', npm('msw')], ['microsoft/playwright', npm('playwright')], ['puppeteer/puppeteer', npm('puppeteer')],
  ['nodejs/undici', npm('undici')], ['chartjs/Chart.js', npm('chart.js')],
  ['pydantic/pydantic', pypi('pydantic')], ['fastapi/fastapi', pypi('fastapi')], ['pallets/flask', pypi('flask')], ['psf/requests', pypi('requests')],
  ['pytest-dev/pytest', pypi('pytest')], ['astral-sh/ruff', pypi('ruff')], ['astral-sh/uv', pypi('uv')], ['django/django', pypi('django')],
  ['encode/httpx', pypi('httpx')], ['numpy/numpy', pypi('numpy')], ['pandas-dev/pandas', pypi('pandas')], ['scikit-learn/scikit-learn', pypi('scikit-learn')],
  ['matplotlib/matplotlib', pypi('matplotlib')], ['fastapi/typer', pypi('typer')], ['python-poetry/poetry', pypi('poetry')], ['celery/celery', pypi('celery')],
  ['pallets/click', pypi('click')], ['aio-libs/aiohttp', pypi('aiohttp')], ['scrapy/scrapy', pypi('scrapy')], ['streamlit/streamlit', pypi('streamlit')],
  ['huggingface/transformers', pypi('transformers')], ['pypa/pip', pypi('pip')], ['psf/black', pypi('black')], ['python/mypy', pypi('mypy')],
];

interface Case {
  project: string; link: string; title: string; mergedAt: string | null; stop: string; end: string | null;
  release: string | null; releasedAt: string | null; releaseHow: string | null; firstRelease: boolean | null;
  registryVersion: string | null; registryAt: string | null; registryNote: string | null;
  daysToRelease: number | null; daysToRegistry: number | null; couldNotRead: string | null;
  baseBranch: string | null; capped: boolean; notes: string;
}

async function main() {
  const r = reader(cacheDir, log);
  const cases: Case[] = [];
  for (const [repo, pkg] of PROJECTS) {
    const q = encodeURIComponent(`repo:${repo} is:pr is:merged merged:${WINDOW} fix in:title`);
    const s = await r.raw(`https://api.github.com/search/issues?q=${q}&per_page=${PER_PROJECT}`);
    const items = (s.json?.items ?? []) as any[];
    log(`${repo}: ${items.length} merged fixes (of ${s.json?.total_count ?? '?'})`);
    for (const it of items) {
      const t = parseLink(String(it.html_url));
      if (!t) continue;
      let route: Route;
      try {
        route = await resolve(r, t, { now: NOW, pkg, maxCompares: 15, maxReleasePages: 10 });
      } catch (e) {
        cases.push({ project: repo, link: it.html_url, title: String(it.title).slice(0, 120), mergedAt: null, stop: 'not read', end: null, release: null, releasedAt: null, releaseHow: null, firstRelease: null, registryVersion: null, registryAt: null, registryNote: null, daysToRelease: null, daysToRegistry: null, couldNotRead: (e as Error).message.slice(0, 160), baseBranch: null, capped: false, notes: '' });
        continue;
      }
      const merged = route.fixed?.at ?? null;
      cases.push({
        project: repo, link: route.url, title: route.title.slice(0, 120), mergedAt: merged, stop: route.stop, end: route.end,
        release: route.released?.tag ?? null, releasedAt: route.released?.at ?? null, releaseHow: route.released?.how ?? null, firstRelease: route.released?.first ?? null,
        registryVersion: route.registry?.version ?? null, registryAt: route.registry?.at ?? null, registryNote: route.registryNote,
        daysToRelease: merged && route.released ? Math.max(0, days(merged, route.released.at)) : null,
        daysToRegistry: merged && route.registry?.at ? Math.max(0, days(merged, route.registry.at)) : null,
        couldNotRead: route.couldNotRead,
        baseBranch: String((await r.get(`https://api.github.com/repos/${repo}/pulls/${it.number}`)).json?.base?.ref ?? '') || null,
        capped: route.notes.some((n) => /checked so far/.test(n)), notes: route.notes.join(' ').slice(0, 300),
      });
    }
    log(`  reads so far ${r.reads}, from cache ${r.cached}`);
    writeJson(join(outDir, 'S2-cases.json'), { readAt: NOW.toISOString(), window: WINDOW, perProject: PER_PROJECT, cases });
  }
  const rel = cases.map((c) => c.daysToRelease).filter((x): x is number => x !== null);
  const reg = cases.map((c) => c.daysToRegistry).filter((x): x is number => x !== null);
  const summary = {
    readAt: NOW.toISOString(), projects: PROJECTS.length, projectsWithFixes: new Set(cases.map((c) => c.project)).size, cases: cases.length,
    released: rel.length, notReleased: cases.filter((c) => c.stop === 'fixed' && !c.end && !c.capped).length,
    notReleasedByBranch: cases.filter((c) => c.stop === 'fixed' && !c.end && !c.capped).reduce((m, c) => { const b = /^(main|master|develop|trunk)$/.test(c.baseBranch ?? '') ? 'default' : /^dependabot\//.test(c.baseBranch ?? '') ? 'bot branch' : 'other line'; m[b] = (m[b] ?? 0) + 1; return m; }, {} as Record<string, number>),
    stoppedAtLimit: cases.filter((c) => c.capped).length, noReleasesPublished: cases.filter((c) => /publishes no releases/.test(c.notes)).length, untraced: cases.filter((c) => c.end === 'untraced').length,
    notRead: cases.filter((c) => c.stop === 'not read').length, byNotes: cases.filter((c) => c.releaseHow === 'notes').length,
    daysToRelease: { median: quantile(rel, 0.5), q1: quantile(rel, 0.25), q3: quantile(rel, 0.75), p90: quantile(rel, 0.9), max: rel.length ? Math.max(...rel) : null, over7: rel.filter((d) => d > 7).length, over30: rel.filter((d) => d > 30).length },
    onRegistry: reg.length,
    daysToRegistry: { median: quantile(reg, 0.5), q1: quantile(reg, 0.25), q3: quantile(reg, 0.75), p90: quantile(reg, 0.9) },
    releaseToRegistrySameDay: cases.filter((c) => c.releasedAt && c.registryAt && Math.abs(days(c.releasedAt, c.registryAt)) <= 1).length,
    share: { released: pct(rel.length, cases.length) },
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, 'S2-summary.json'), summary);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(outDir, 'S2-cases.csv'), csv(cases as unknown as Record<string, unknown>[]));
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
