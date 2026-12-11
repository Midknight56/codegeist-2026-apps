export class CouldNotRead {
  private readonly entries: { source: string; reason: string }[] = [];

  add(source: string, reason: string): void {
    const exists = this.entries.some(
      (entry) => entry.source === source && entry.reason === reason,
    );
    if (!exists) {
      this.entries.push({ source, reason });
    }
  }

  list(): { source: string; reason: string }[] {
    return this.entries.map((entry) => ({ ...entry }));
  }

  line(): string | null {
    if (this.entries.length === 0) return null;
    const parts = this.entries.map((entry) => `${entry.source} (${entry.reason})`);
    return `Could not read: ${parts.join(', ')}.`;
  }
}
