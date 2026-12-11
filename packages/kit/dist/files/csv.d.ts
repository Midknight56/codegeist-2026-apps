export type CsvDelimiter = ',' | ';' | '\t';
export declare function sniffCsv(text: string): {
    delimiter: ',' | ';' | '\t';
    headerRow: number;
    columns: string[];
};
