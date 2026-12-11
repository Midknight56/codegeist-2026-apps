export declare class CouldNotRead {
    private readonly entries;
    add(source: string, reason: string): void;
    list(): {
        source: string;
        reason: string;
    }[];
    line(): string | null;
}
