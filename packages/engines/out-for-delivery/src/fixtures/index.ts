// Saved real answers for the tests. Each case file holds the link asked, the day it was read, and every outside answer the
// engine asked for, slimmed to the fields it reads (src/slim.ts). Recorded by test/record.test.ts (RECORD=1). Node only.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Answer, Source } from '../types';

export const CASE_LINKS: Record<string, string> = {
  'trimesh-2488': 'https://github.com/mikedh/trimesh/issues/2488',
  'pydantic-13993': 'https://github.com/pydantic/pydantic/issues/13993',
  'sdl-10202': 'https://github.com/libsdl-org/SDL/pull/10202',
  'rails-58875': 'https://github.com/rails/rails/pull/58875',
  'vite-24146': 'https://github.com/vitejs/vite/pull/24146',
  'vite-24330': 'https://github.com/vitejs/vite/issues/24330',
  'vite-24153': 'https://github.com/vitejs/vite/issues/24153',
  'vite-21276': 'https://github.com/vitejs/vite/issues/21276',
  'typescript-19573': 'https://github.com/microsoft/TypeScript/issues/19573',
  'typescript-63769': 'https://github.com/microsoft/TypeScript/issues/63769',
  'nextjs-moved': 'https://github.com/zeit/next.js/issues/1000',
  'missing-repo': 'https://github.com/nobody-xyz-missing-owner/none/issues/1',
  'cobra-2228': 'https://github.com/spf13/cobra/pull/2228',
  'clap-6454': 'https://github.com/clap-rs/clap/pull/6454',
  'mockito-3819': 'https://github.com/mockito/mockito/pull/3819',
  // a Maven project whose plain artifact name stopped in 2023 while its release is on Maven Central as other artifacts (rule 68)
  'kroxylicious-5289': 'https://github.com/kroxylicious/kroxylicious/pull/5289',
  'osv-pydantic-redos': 'https://osv.dev/vulnerability/GHSA-mr82-8j83-vxmv',
  'vite-24322': 'https://github.com/vitejs/vite/pull/24322',
  // a security advisory in a widely used package, read 9 Dec 2026 (rule 40)
  'filelock-ghsa': 'https://github.com/advisories/GHSA-fmp2-7mgr-gp5h',
  'gitlab-ase-2056': 'https://gitlab.com/ase/ase/-/issues/2056',
  'gitlab-ase-mr-4378': 'https://gitlab.com/ase/ase/-/merge_requests/4378',
  'gitlab-ase-2073': 'https://gitlab.com/ase/ase/-/issues/2073',
  // the headline case of the write-up: merged on master (4.0), shipped only as a copy in 3.14.4 (read 9 Dec 2026)
  'aiohttp-13830': 'https://github.com/aio-libs/aiohttp/pull/13830',
};
export const SAVED_CASES = Object.keys(CASE_LINKS);

export interface SavedFile { asked: string; readAt: string; answers: Record<string, Answer> }
export const savedDir = join(dirname(fileURLToPath(import.meta.url)), 'saved');

export function savedCase(name: string) {
  const file = join(savedDir, `${name}.json`);
  if (!existsSync(file)) throw new Error(`No saved answers for ${name}. Run: RECORD=1 npx vitest run packages/engines/out-for-delivery/test/record.test.ts`);
  const f = JSON.parse(readFileSync(file, 'utf8')) as SavedFile;
  const source: Source = {
    async get(url: string) {
      const a = f.answers[url];
      if (!a) throw new Error(`not saved: ${url}`);
      return { ...a, json: a.json === undefined ? null : JSON.parse(JSON.stringify(a.json)) };
    },
  };
  const releases = () => Object.entries(f.answers).filter(([u]) => /\/releases\?per_page=100&page=\d+$/.test(u)).sort().flatMap(([, a]) => (a.json ?? []) as any[])
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)));
  return { asked: f.asked, readAt: f.readAt, source, releases, answers: f.answers };
}
