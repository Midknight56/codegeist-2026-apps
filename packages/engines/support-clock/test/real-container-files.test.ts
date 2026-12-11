// Cases taken from container files of widely used public projects (see tools/public-repos.ts in the app).
import { describe, expect, it } from 'vitest';
import { readDockerfile, readCompose, releaseFor } from '../src';
import type { Product } from '../src';

const pairs = (text: string) => readDockerfile(text).map((p) => [p.product ?? p.productText, p.version]);

describe('a line that is not a FROM line', () => {
  it('does not read a Python import inside a heredoc as an image', () => {
    const text = ['FROM python:3.12-slim', 'RUN <<EOF python', 'from pathlib import Path', 'from huggingface_hub import snapshot_download', 'EOF', 'FROM nginx:1.27'].join('\n');
    expect(pairs(text)).toEqual([['python', '3.12'], ['nginx', '1.27']]);
  });
  it('does not read a Python import in a command that runs over several lines', () => {
    expect(pairs('FROM python:3.12\nRUN python -c "\\\nfrom transformers import AutoModel\\\n"')).toEqual([['python', '3.12']]);
  });
});

describe('a version set by a variable with a default', () => {
  it('takes the default given by ARG before the first FROM', () => {
    const p = readDockerfile('ARG NODE_VERSION=18.20\nARG DEBIAN="bookworm"\nFROM node:${NODE_VERSION}-${DEBIAN}-slim AS build\nFROM node:$NODE_VERSION');
    expect(p.map((x) => [x.product, x.version])).toEqual([['nodejs', '18.20'], ['nodejs', '18.20']]);
    expect(p[0].where).toBe('Dockerfile line 3: FROM node:${NODE_VERSION}-${DEBIAN}-slim');
    expect(p[0].note).toBe('The version comes from ARG NODE_VERSION in this file.');
  });
  it('takes a default written in the line itself', () => {
    expect(pairs('FROM ${REGISTRY:-docker.io}/redis:${REDIS_VERSION:-6.2}')).toEqual([['redis', '6.2']]);
    expect(readCompose('compose.yml', 'services:\n  db:\n    image: postgres:${PG:-13}').map((p) => p.version)).toEqual(['13']);
  });
  it('says so when no default is written anywhere', () => {
    expect(readDockerfile('ARG V\nFROM node:${V}')[0]).toMatchObject({ product: 'nodejs', version: '' });
    expect(readDockerfile('ARG V\nFROM node:${V}')[0].note).toContain('variable');
  });
  it('does not take an ARG declared after the first FROM', () => {
    expect(pairs('FROM alpine:3.20\nARG V=18\nFROM node:${V}')[1]).toEqual(['nodejs', '']);
  });
});

describe('a system named by its release word', () => {
  it.each([
    ['debian:bookworm-slim', 'debian', '12'], ['debian:bullseye', 'debian', '11'], ['debian:trixie-20261020', 'debian', '13'],
    ['ubuntu:focal', 'ubuntu', '20.04'], ['ubuntu:jammy', 'ubuntu', '22.04'], ['ubuntu:trusty', 'ubuntu', '14.04'],
    ['gcr.io/distroless/static-debian12', 'debian', '12'],
  ])('%s', (image, product, version) => expect(pairs(`FROM ${image}`)).toEqual([[product, version]]));
});

describe('more images the public list covers', () => {
  it.each([
    ['rust:1.82-slim', 'rust', '1.82'], ['httpd:2.4', 'apache-http-server', '2.4'], ['traefik:v2.11', 'traefik', '2.11'],
    ['mcr.microsoft.com/dotnet/sdk:6.0', 'dotnet', '6.0'], ['mcr.microsoft.com/dotnet/aspnet:8.0-alpine', 'dotnet', '8.0'],
    ['valkey/valkey:7.2', 'valkey', '7.2'], ['memcached:1.6', 'memcached', '1.6'], ['quay.io/keycloak/keycloak:24.0', 'keycloak', '24.0'],
    ['clickhouse/clickhouse-server:24.3', 'clickhouse', '24.3'], ['prom/prometheus:v2.53.0', 'prometheus', '2.53.0'],
    ['pgvector/pgvector:pg16', 'postgresql', '16'], ['ghcr.io/astral-sh/uv:python3.9-bookworm-slim', 'python', '3.9'],
  ])('%s', (image, product, version) => expect(pairs(`FROM ${image}`)).toEqual([[product, version]]));
});

describe('a tag that names only the first number', () => {
  const redis = { name: 'redis', label: 'Redis', releases: [{ name: '8.2', label: '8.2' }, { name: '7.4', label: '7.4' }, { name: '7.2', label: '7.2' }] } as unknown as Product;
  it('follows the newest release with that number, as the tag itself does', () => {
    const [p] = readDockerfile('FROM redis:7-alpine');
    expect(releaseFor(redis, p)?.name).toBe('7.4');
  });
  it('does not do this for a version range in a project file', () => {
    expect(releaseFor(redis, { product: 'redis', version: '7', where: 'package.json' })).toBeUndefined();
  });
});
