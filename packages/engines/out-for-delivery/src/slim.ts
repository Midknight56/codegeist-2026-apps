// Keeps only the fields the engine reads from each outside answer. The app stores slim answers (a storage value has a size
// limit) and the saved test answers are slim too, so the tests read exactly what the app reads.
const pick = (o: any, keys: string[]) => {
  if (!o || typeof o !== 'object') return o;
  const out: any = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
};

/** The issue and pull request numbers a release's notes name ("#13997" or a link to it), at most 400. */
export function refsIn(body: string): number[] {
  const out = new Set<number>();
  for (const m of body.matchAll(/(?:^|[^\w&])#(\d{1,7})(?!\d)|\/(?:pull|issues)\/(\d{1,7})(?!\d)/g)) { out.add(Number(m[1] ?? m[2])); if (out.size >= 400) break; }
  return [...out];
}

export function slim(url: string, json: any): any {
  if (json == null || typeof json !== 'object') return json;
  const u = new URL(url);
  const p = u.pathname;
  if (u.hostname === 'api.github.com') {
    if (/\/issues\/\d+\/timeline$/.test(p)) {
      return (json as any[]).filter((e) => ['closed', 'reopened', 'cross-referenced'].includes(e?.event)).map((e) => ({
        event: e.event, commit_id: e.commit_id ?? null, commit_url: e.commit_url ?? null, created_at: e.created_at,
        source: e.source?.issue ? { issue: { number: e.source.issue.number, state: e.source.issue.state, pull_request: e.source.issue.pull_request ? { merged_at: e.source.issue.pull_request.merged_at ?? null } : undefined, repository: e.source.issue.repository ? { full_name: e.source.issue.repository.full_name } : undefined } } : undefined,
        // the count of every event is kept, so paging still knows when a page was full
      })).concat([{ event: '_page', count: (json as any[]).length } as any]);
    }
    if (/\/issues\/\d+$/.test(p)) return { ...pick(json, ['number', 'state', 'state_reason', 'html_url', 'title', 'created_at', 'closed_at', 'comments']), pull_request: json.pull_request ? { merged_at: json.pull_request.merged_at ?? null } : undefined, reactions: json.reactions ? { total_count: json.reactions.total_count } : undefined };
    if (/\/pulls\/\d+$/.test(p)) return { ...pick(json, ['number', 'state', 'merged', 'merged_at', 'merge_commit_sha', 'html_url', 'title', 'created_at', 'closed_at']), base: json.base ? { ref: json.base.ref } : undefined };
    if (/\/releases$/.test(p)) return (json as any[]).map((r) => ({ ...pick(r, ['tag_name', 'name', 'draft', 'prerelease', 'published_at', 'created_at', 'html_url']), refs: refsIn(String(r.body ?? '')) }));
    if (/\/compare\//.test(p)) return pick(json, ['status', 'ahead_by', 'behind_by']);
    if (/^\/search\/issues$/.test(p)) return { total_count: json.total_count, items: (json.items ?? []).map((i: any) => ({ ...pick(i, ['created_at', 'closed_at', 'state_reason']), pull_request: i.pull_request ? {} : undefined })) };
    if (/^\/repos\/[^/]+\/[^/]+$/.test(p)) return pick(json, ['full_name', 'archived', 'html_url', 'description', 'private']);
    // a project's go.mod: only the module path of its first "module" line
    if (/\/contents\/go\.mod$/.test(p)) {
      const text = typeof json.content === 'string' ? Buffer.from(json.content, 'base64').toString('utf8') : '';
      return { module: /^\s*module\s+(\S+)/m.exec(text)?.[1] ?? null };
    }
    return json;
  }
  if (u.hostname === 'gitlab.com') {
    const mr = (m: any) => pick(m, ['iid', 'state', 'title', 'web_url', 'created_at', 'closed_at', 'merged_at', 'merge_commit_sha', 'squash_commit_sha', 'sha']);
    if (/\/issues\/\d+\/closed_by$/.test(p)) return (json as any[]).map(mr);
    if (/\/merge_requests\/\d+$/.test(p)) return mr(json);
    if (/\/issues\/\d+$/.test(p)) return pick(json, ['iid', 'state', 'title', 'web_url', 'created_at', 'closed_at']);
    if (/\/repository\/commits\/[^/]+\/refs$/.test(p)) return (json as any[]).map((x) => pick(x, ['type', 'name']));
    if (/\/releases$/.test(p)) return (json as any[]).map((x) => pick(x, ['tag_name', 'released_at', 'upcoming_release']));
    // rule 57: a project's issue list, for the odds of an open issue of this age
    if (/\/projects\/[^/]+\/issues$/.test(p)) return (json as any[]).map((x) => pick(x, ['created_at', 'closed_at']));
    const tag = (x: any) => ({ ...pick(x, ['name', 'created_at']), commit: x?.commit ? { created_at: x.commit.created_at } : undefined });
    if (/\/repository\/tags$/.test(p)) return (json as any[]).map(tag);
    if (/\/repository\/tags\/[^/]+$/.test(p)) return tag(json);
    return json;
  }
  if (u.hostname === 'registry.npmjs.org') return { ...pick(json, ['name', 'version', 'deprecated']), repository: typeof json.repository === 'string' ? json.repository : json.repository ? { url: json.repository.url } : undefined };
  if (u.hostname === 'pypi.org') {
    return {
      info: pick(json.info ?? {}, ['name', 'version', 'yanked', 'yanked_reason', 'home_page', 'project_url', 'project_urls']),
      urls: (json.urls ?? []).map((f: any) => pick(f, ['upload_time_iso_8601', 'yanked', 'yanked_reason'])),
    };
  }
  if (u.hostname === 'api.deps.dev') {
    // a project's package list: each package built from it, once (the list repeats every version)
    if (/:packageversions$/.test(p) && Array.isArray(json.versions)) {
      const seen = new Set<string>();
      const versions = json.versions.filter((v: any) => v.relationType === 'SOURCE_REPO' && v.versionKey?.system !== 'GO').map((v: any) => ({ versionKey: { system: v.versionKey.system, name: v.versionKey.name }, relationType: v.relationType }))
        .filter((v: any) => { const k = `${v.versionKey.system}:${v.versionKey.name}`; if (seen.has(k)) return false; seen.add(k); return true; });
      return { versions };
    }
    if (Array.isArray(json.versions)) return { versions: json.versions.map((v: any) => ({ versionKey: { version: v.versionKey?.version }, publishedAt: v.publishedAt, isDeprecated: v.isDeprecated })) };
    return { ...pick(json, ['versionKey', 'publishedAt', 'isDeprecated', 'deprecatedReason']), links: (json.links ?? []).filter((l: any) => l?.label === 'SOURCE_REPO').map((l: any) => ({ label: l.label, url: l.url })) };
  }
  if (u.hostname === 'api.osv.dev') {
    return { ...pick(json, ['id', 'summary', 'published', 'modified', 'withdrawn', 'aliases']), affected: (json.affected ?? []).slice(0, 10).map((a: any) => ({ package: a.package, ranges: (a.ranges ?? []).map((r: any) => ({ type: r.type, events: r.events })) })) };
  }
  return json;
}
