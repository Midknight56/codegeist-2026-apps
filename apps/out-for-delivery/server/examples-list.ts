// The live examples on the first screen, in order. Shared by the app and the picture copy, so both name the same four.
export interface Example { link: string; plain: string; why: string }
/** One that arrived, a security advisory, one that is merged and waits for a release, one long open. Their stops move as the world moves. */
export const EXAMPLES: Example[] = [
  { link: 'https://github.com/pydantic/pydantic/issues/13993', plain: 'a data checking library', why: 'An issue fixed by a pull request that was copied into a patch release.' },
  { link: 'https://github.com/advisories/GHSA-fmp2-7mgr-gp5h', plain: 'a file locking library', why: 'A security advisory: the fixed version it names, found on the registry.' },
  { link: 'https://github.com/vitejs/vite/pull/24322', plain: 'a build tool', why: 'A merged fix in a project that releases about once a week.' },
  { link: 'https://github.com/microsoft/TypeScript/issues/63769', plain: 'a typed language', why: 'A much wanted issue: 151 reactions on GitHub.' },
];
