import { describe, expect, it } from 'vitest';
import { readPackageJson, readNvmrc, readDockerfile, readRuntimeTxt, readForgeManifestRuntime, readFile, parseComponentTable, resolveProposal, lowestVersion } from '../src';
import { SAVED_INDEX, savedProduct } from '../src/fixtures';

describe('lowestVersion', () => {
  it.each([['>=20', '20'], ['^20 || ^22', '20'], ['20.x', '20'], ['>=18.17.0 <23', '18.17.0'], ['22', '22'], ['*', undefined]])('%s -> %s', (c, v) => expect(lowestVersion(c)).toBe(v));
});

describe('package.json', () => {
  const pkg = JSON.stringify({ engines: { node: '>=20' }, dependencies: { react: '^18.3.1', express: '~4.19.2', lodash: '^4.0.0' }, devDependencies: { '@angular/core': '^17.1.0' } });
  it('finds node, known frameworks, and ignores the rest', () => {
    const p = readPackageJson(pkg);
    expect(p.map((x) => [x.product, x.version])).toEqual([['nodejs', '20'], ['react', '18.3.1'], ['express', '4.19.2'], ['angular', '17.1.0']]);
    expect(p[0].where).toContain('engines.node ">=20"');
  });
  it('has no node line when engines are not set', () => expect(readPackageJson('{"dependencies":{}}')).toEqual([]));
});

describe('.nvmrc', () => {
  it('reads v20.11.1 and 20', () => {
    expect(readNvmrc('v20.11.1\n')[0]).toMatchObject({ product: 'nodejs', version: '20.11.1' });
    expect(readNvmrc('20')[0].version).toBe('20');
  });
  it('resolves an lts name with the release list when it has the name, else asks the person; skips lts/*', () => {
    const rels = savedProduct('nodejs')!.releases;
    expect(readNvmrc('lts/iron', [{ name: '20', codename: 'Iron' }])[0]).toMatchObject({ version: '20' });
    // the saved list has no codename for release 20, so the reader does not guess
    expect(readNvmrc('lts/iron', rels)[0]).toMatchObject({ version: '', note: expect.stringContaining('Pick the release') });
    expect(readNvmrc('lts/*', rels)).toEqual([]);
    expect(readNvmrc('node')).toEqual([]);
  });
});

describe('Dockerfile', () => {
  const df = [
    'FROM --platform=linux/amd64 node:20-alpine AS build',
    'RUN npm ci',
    'FROM nginx:1.27.2',
    'FROM build AS final',
    'FROM postgres:13.4-bullseye',
    'FROM python:${PY}',
    'FROM ubuntu:latest',
    'FROM scratch',
    'FROM someone/custom-thing:1.0',
    'FROM node@sha256:abcdef',
  ].join('\n');
  const p = readDockerfile(df);
  it('reads the image and the tag of each FROM line', () => {
    expect(p.slice(0, 3).map((x) => [x.product, x.version])).toEqual([['nodejs', '20'], ['nginx', '1.27.2'], ['postgresql', '13.4']]);
    expect(p[0].where).toBe('Dockerfile line 1: FROM node:20-alpine');
  });
  it('skips scratch and earlier stages, and says what it cannot read', () => {
    expect(p.find((x) => x.where.includes('FROM build'))).toBeUndefined();
    expect(p.find((x) => x.where.includes('scratch'))).toBeUndefined();
    expect(p.find((x) => x.where.includes('python'))?.note).toContain('variable');
    expect(p.find((x) => x.where.includes('ubuntu'))?.note).toContain('not a fixed version');
    expect(p.find((x) => x.productText === 'someone/custom-thing')?.note).toContain('Pick the product');
    expect(p.find((x) => x.where.includes('sha256'))).toMatchObject({ product: 'nodejs', version: '' });
  });
});

describe('runtime.txt and the Forge manifest', () => {
  it('reads python-3.11.4', () => expect(readRuntimeTxt('python-3.11.4\n')).toEqual([expect.objectContaining({ product: 'python', version: '3.11.4' })]));
  it('reads nodejs24.x from a manifest', () => expect(readForgeManifestRuntime('app:\n  runtime:\n    name: nodejs24.x\n')[0]).toMatchObject({ product: 'nodejs', version: '24' }));
  it('readFile picks by name and refuses other files in a plain sentence', () => {
    expect(readFile('services/api/Dockerfile', 'FROM node:22')[0].version).toBe('22');
    expect(() => readFile('notes.docx', 'x')).toThrow('Cannot read "notes.docx". We read package.json');
  });
});

describe('pasted table', () => {
  it('reads a tab table with product and version columns', () => {
    const t = 'Component\tProduct\tVersion\tOwner\tMatters\nBilling\tnode\t20.11\tPlatform\thigh\nReports\tpostgres\t13\tData\tlow';
    const { proposals, problems } = parseComponentTable(t);
    expect(problems).toEqual([]);
    expect(proposals).toHaveLength(2);
    expect(proposals[0]).toMatchObject({ productText: 'node', version: '20.11', name: 'Billing', owner: 'Platform', matters: 'high' });
    expect(proposals[1].matters).toBe('low');
  });
  it('reads a CSV with one typed column like "postgres 13"', () => {
    const { proposals } = parseComponentTable('Component,Owner\npostgres 13,Data\nk8s 1.35,Platform');
    expect(proposals.map((p) => [p.productText, p.version])).toEqual([['postgres', '13'], ['k8s', '1.35']]);
  });
  it('says what is wrong when no column names the software', () => {
    expect(parseComponentTable('Owner,Where\nA,B').problems[0]).toContain('No column says what the software is');
  });
});

describe('proposals and the public list', () => {
  it('an unknown product is refused, with a suggestion when there is a near one', () => {
    const r = resolveProposal({ productText: 'Nod', version: '20', where: 'x' }, SAVED_INDEX);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe('No product matches "Nod". Did you mean Node.js?');
    const none = resolveProposal({ productText: 'Quarterly bonus plan', version: '', where: 'x' }, SAVED_INDEX);
    expect(!none.ok && none.suggestions).toEqual([]);
    expect(resolveProposal({ productText: 'pg', version: '13', where: 'x' }, SAVED_INDEX)).toMatchObject({ ok: true, product: { name: 'postgresql' } });
  });
});
