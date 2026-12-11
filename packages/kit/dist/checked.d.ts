export type Check<T> = (input: T) => string | null;
export declare function runChecks<T>(input: T, checks: Check<T>[]): {
    ok: true;
} | {
    ok: false;
    reasons: string[];
};
export declare function refusal(reasons: string[]): string;
export declare function numbersIn(text: string): number[];
export declare function unknownNumbers(text: string, allowed: number[], tolerance?: number): number[];
