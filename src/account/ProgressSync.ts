import type { SaveData } from "../model/saveGame";
import type { AccountApi } from "./AccountApi";

// One write at a time keeps rapid purchases from saving in the wrong order.
export class ProgressSync {
  private pending: SaveData | null = null;
  private running: Promise<void> | null = null;
  constructor(
    private api: Pick<AccountApi, "save">,
    private revision: number,
    private report: (message: string) => void,
  ) {}

  save(data: SaveData): void {
    this.pending = structuredClone(data);
    void this.flush().catch((error: Error) => this.report(error.message));
  }

  hasPendingSave(): boolean {
    return this.pending !== null || this.running !== null;
  }

  flush(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async drain(): Promise<void> {
    while (this.pending) {
      const next = this.pending;
      this.pending = null;
      this.report("Saving…");
      try {
        const result = await this.api.save(next, this.revision);
        this.revision = result.revision;
      } catch (error) {
        this.pending ??= next;
        throw error;
      }
    }
    this.report("Progress saved");
  }
}
