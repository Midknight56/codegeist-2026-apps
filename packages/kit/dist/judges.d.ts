export declare function judgesMarkdown(spec: {
    app: string;
    install: string[];
    sample: {
        step: string;
        expect: string;
    }[];
    admin?: string[];
    remove: string;
}): string;
