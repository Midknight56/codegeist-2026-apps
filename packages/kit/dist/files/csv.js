const CANDIDATE_DELIMITERS = [',', ';', '\t'];
const MAX_SAMPLE_LINES = 100;
function splitCsvRow(line, delimiter) {
    const fields = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"') {
                if (line[i + 1] === '"') {
                    current += '"';
                    i++;
                }
                else {
                    inQuotes = false;
                }
            }
            else {
                current += ch;
            }
        }
        else if (ch === '"' && current.length === 0) {
            inQuotes = true;
        }
        else if (ch === delimiter) {
            fields.push(current.trim());
            current = '';
        }
        else {
            current += ch;
        }
    }
    fields.push(current.trim());
    return fields;
}
export function sniffCsv(text) {
    const cleaned = text.startsWith('\uFEFF') ? text.slice(1) : text;
    const lines = cleaned.split(/\r?\n/).slice(0, MAX_SAMPLE_LINES);
    const candidates = [];
    for (const delimiter of CANDIDATE_DELIMITERS) {
        let runStart = -1;
        let runCols = [];
        let runCount = 0;
        let runWidth = 0;
        const flush = () => {
            if (runStart !== -1 && runWidth >= 2) {
                candidates.push({
                    delimiter,
                    headerRow: runStart,
                    columns: runCols,
                    colCount: runWidth,
                    runLen: runCount,
                });
            }
            runStart = -1;
            runCols = [];
            runCount = 0;
            runWidth = 0;
        };
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.trim().length === 0) {
                flush();
                continue;
            }
            const cols = splitCsvRow(line, delimiter);
            if (cols.length < 2) {
                flush();
                continue;
            }
            if (runStart !== -1 && cols.length === runWidth) {
                runCount++;
            }
            else {
                flush();
                runStart = i;
                runCols = cols;
                runWidth = cols.length;
                runCount = 1;
            }
        }
        flush();
    }
    if (candidates.length === 0) {
        const firstNonEmpty = lines.findIndex((line) => line.trim().length > 0);
        if (firstNonEmpty === -1) {
            return { delimiter: ',', headerRow: 0, columns: [] };
        }
        return {
            delimiter: ',',
            headerRow: firstNonEmpty,
            columns: [lines[firstNonEmpty].trim()],
        };
    }
    const multiRow = candidates.filter((c) => c.runLen >= 2);
    const pool = multiRow.length > 0 ? multiRow : candidates;
    let best = pool[0];
    let bestScore = best.runLen * best.colCount * best.colCount;
    for (let i = 1; i < pool.length; i++) {
        const candidate = pool[i];
        const score = candidate.runLen * candidate.colCount * candidate.colCount;
        if (score > bestScore ||
            (score === bestScore && candidate.colCount > best.colCount)) {
            best = candidate;
            bestScore = score;
        }
    }
    return {
        delimiter: best.delimiter,
        headerRow: best.headerRow,
        columns: best.columns,
    };
}
