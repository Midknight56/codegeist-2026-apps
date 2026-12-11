export declare const SAMPLE_LABEL = "cg-sample";
export declare const SAMPLE_PROPERTY = "cg.sample";
export type SampleItemKind = 'issue' | 'page' | 'project' | 'version' | 'other';
export interface SampleLedger {
    app: string;
    items: {
        kind: SampleItemKind;
        id: string;
    }[];
}
export declare function summarizeRemoval(ledger: SampleLedger, removed: string[], failed: string[]): string;
