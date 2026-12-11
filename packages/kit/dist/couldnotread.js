export class CouldNotRead {
    entries = [];
    add(source, reason) {
        const exists = this.entries.some((entry) => entry.source === source && entry.reason === reason);
        if (!exists) {
            this.entries.push({ source, reason });
        }
    }
    list() {
        return this.entries.map((entry) => ({ ...entry }));
    }
    line() {
        if (this.entries.length === 0)
            return null;
        const parts = this.entries.map((entry) => `${entry.source} (${entry.reason})`);
        return `Could not read: ${parts.join(', ')}.`;
    }
}
