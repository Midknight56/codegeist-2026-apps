/// <reference types="node" />
// The address a build system calls. It is off until a Jira admin turns it on.
// The key is shown once and only its fingerprint (SHA-256) is kept. Every reply is one of the fixed replies in the
// manifest, so an answer carries no data of the site. Nothing personal is read from a call, and the app keeps the last five calls.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { webTrigger } from '@forge/api';

const MODULE = 'build-intake';
const KEY = 'mb:intake';
const LOG = 'mb:intakeLog';
export const STRICT = 'mb:intakeStrict';
export const MAX_BODY = 2_000_000;

export type Answer = 'clear' | 'amber' | 'checkfail' | 'stop' | 'refused' | 'bad' | 'busy';
export interface IntakeCall { at: string; build: string; answer: Answer; files: number }
export interface IntakeStatus { on: boolean; url: string; madeAt: string; calls: IntakeCall[] }
interface Stored { hash: string; madeAt: string }

const print = (s: string) => createHash('sha256').update(s).digest();
const stored = async () => (await kvs.get(KEY)) as Stored | undefined;
const calls = async () => ((await kvs.get(LOG)) as IntakeCall[] | undefined) ?? [];

export async function intakeStatus(): Promise<IntakeStatus> {
  const s = await stored();
  return { on: !!s, url: s ? await webTrigger.getUrl(MODULE) : '', madeAt: s?.madeAt ?? '', calls: await calls() };
}

/** Turns the address on, or replaces its key. The key is returned to this one call and kept nowhere. */
export async function newIntakeKey(): Promise<string> {
  const key = randomBytes(32).toString('base64url');
  await webTrigger.getUrl(MODULE);
  await kvs.set(KEY, { hash: print(key).toString('hex'), madeAt: new Date().toISOString() });
  return key;
}

export async function intakeOff(): Promise<void> {
  if (!(await stored())) return;
  const url = await webTrigger.getUrl(MODULE);
  await kvs.delete(KEY);
  await kvs.delete(LOG);
  await webTrigger.deleteUrl(url);
}

/** Header names come as the caller wrote them. */
const header = (headers: Record<string, string[]> | undefined, name: string): string =>
  Object.entries(headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1]?.[0] ?? '';

/** True only when the call carries the current key. The two fingerprints are compared in constant time. */
export async function holdsKey(headers: Record<string, string[]> | undefined): Promise<boolean> {
  const s = await stored();
  const given = /^Bearer\s+(\S{1,200})$/i.exec(header(headers, 'authorization').trim())?.[1];
  return !!s && !!given && timingSafeEqual(print(given), Buffer.from(s.hash, 'hex'));
}

/** The call's JSON: a game name (when the site holds several), a build name and the file list. Nothing else is read. */
export function readBody(body: unknown): { game: string; build: string; files: string[] | string } | null {
  if (typeof body !== 'string' || body.length > MAX_BODY) return null;
  try {
    const x = JSON.parse(body) as { game?: unknown; build?: unknown; files?: unknown };
    const files = typeof x.files === 'string' || Array.isArray(x.files) ? (x.files as string | string[]) : null;
    if (typeof x.build !== 'string' || !files) return null;
    return { game: typeof x.game === 'string' ? x.game : '', build: x.build, files };
  } catch {
    return null;
  }
}

export async function logCall(entry: IntakeCall): Promise<void> {
  await kvs.set(LOG, [entry, ...(await calls())].slice(0, 5));
}
