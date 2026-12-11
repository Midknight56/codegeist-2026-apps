export interface MeterStore {
    get(key: string): Promise<number | undefined>;
    set(key: string, v: number): Promise<void>;
    /**
     * Optional: set and return the value that was there just before. With it, a charge that wrote over another charge
     * made at the same moment sees it and adds the lost amount back, so no charge is lost (rule 94).
     */
    swap?(key: string, v: number): Promise<number | undefined>;
}
export interface MeterCaps {
    gbSecondsPerMonth: number;
    runsPerMonth?: number;
}
export declare function monthKey(d: Date): string;
export declare function gbSeconds(memoryMb: number, ms: number): number;
export declare function createMeter(store: MeterStore, caps?: MeterCaps, now?: () => Date): {
    charge(gbSeconds: number, runs?: number): Promise<void>;
    check(): Promise<{
        ok: boolean;
        usedGbSeconds: number;
        usedRuns: number;
        caps: MeterCaps;
        month: string;
    }>;
};
