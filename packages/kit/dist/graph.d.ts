import type { CouldNotRead } from './couldnotread';
export declare function graphOrFallback<T>(graph: () => Promise<T | null | undefined>, fallback: () => Promise<T>, cnr: CouldNotRead, source: string): Promise<{
    data: T;
    from: 'graph' | 'fallback';
}>;
