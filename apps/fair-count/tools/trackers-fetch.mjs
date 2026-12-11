// Reads the bugs of many Apache projects from the foundation's public Jira, read only: key, the versions a bug affects,
// its components and the versions that fixed it. No text and no person. One file per project, kept for the analysis.
// Usage: node tools/trackers-fetch.mjs <cache folder> [PROJECT ...]   (with names, only those projects)
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cache = process.argv[2];
mkdirSync(cache, { recursive: true });
const API = 'https://issues.apache.org/jira/rest/api/2';
const HEAD = { headers: { Accept: 'application/json', 'User-Agent': 'public-data-check' } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ALL = [
  'AMBARI', 'AMQ', 'ARTEMIS', 'ATLAS', 'AVRO', 'CALCITE', 'CAMEL', 'CASSANDRA', 'CXF', 'DRILL', 'FELIX', 'FLINK', 'GEODE', 'GROOVY',
  'HADOOP', 'HBASE', 'HDDS', 'HDFS', 'HIVE', 'HUDI', 'IGNITE', 'IMPALA', 'IOTDB', 'JCR', 'JENA', 'KAFKA', 'KARAF', 'KUDU', 'KYLIN',
  'LOG4J2', 'MAPREDUCE', 'MNG', 'NIFI', 'OAK', 'OFBIZ', 'OOZIE', 'ORC', 'PARQUET', 'PHOENIX', 'PROTON', 'QPID', 'RANGER', 'SLING',
  'SOLR', 'SPARK', 'STORM', 'TEZ', 'THRIFT', 'TIKA', 'TOMEE', 'UIMA', 'WICKET', 'WW', 'YARN', 'ZEPPELIN', 'ZOOKEEPER',
];
const PROJECTS = process.argv.length > 3 ? process.argv.slice(3) : ALL;

async function get(url) {
  for (let t = 0; t < 4; t++) {
    const r = await fetch(url, HEAD);
    if (r.ok) return r.json();
    if (r.status === 400 || r.status === 404) return null;
    await sleep(5000 * (t + 1));
  }
  throw new Error(`no answer for ${url}`);
}

for (const project of PROJECTS) {
  const file = join(cache, `${project}.json`);
  if (existsSync(file)) continue;
  const jql = `project = ${project} AND issuetype = Bug AND created >= "2022-12-08" AND created < "2026-12-08" ORDER BY key`;
  const issues = [];
  let total = 0;
  for (let startAt = 0; startAt < 30000; startAt += 1000) {
    const body = await get(`${API}/search?jql=${encodeURIComponent(jql)}&fields=versions,components,fixVersions,created&startAt=${startAt}&maxResults=1000`);
    if (!body) break;
    total = body.total;
    for (const i of body.issues) issues.push({ key: i.key, affects: (i.fields.versions ?? []).map((v) => v.name), components: (i.fields.components ?? []).map((c) => c.name), fixed: (i.fields.fixVersions ?? []).map((v) => v.name), created: String(i.fields.created).slice(0, 10) });
    await sleep(1500);
    if (issues.length >= total || !body.issues.length) break;
  }
  const versions = (await get(`${API}/project/${project}/versions`)) ?? [];
  await sleep(1000);
  writeFileSync(file, JSON.stringify({ project, readAt: new Date().toISOString(), total, released: versions.filter((v) => v.released).map((v) => v.name), releasedOn: Object.fromEntries(versions.filter((v) => v.released && v.releaseDate).map((v) => [v.name, v.releaseDate])), issues }));
  console.log(project, issues.length);
}
console.log('done');
