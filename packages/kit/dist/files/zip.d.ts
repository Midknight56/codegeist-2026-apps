export declare function zipEntries(file: Blob | Uint8Array): Promise<{
    name: string;
    size: number;
    compressedSize: number;
    offset: number;
}[]>;
export declare function zipEntry(file: Blob | Uint8Array, name: string, maxBytes: number): Promise<Uint8Array | null>;
